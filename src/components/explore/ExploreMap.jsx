import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  LocateFixed,
  X,
  Star,
  ArrowRight,
  PlusCircle,
  MapPin,
  Ticket,
  Info
} from 'lucide-react';
import {
  TILE_LAYER_URL,
  TILE_LABELS_URL,
  TILE_LAYER_FALLBACK,
  TILE_ATTRIBUTION,
  USE_CARTO_SPLIT_TILES,
  DEFAULT_LOCATION,
  MAP_CATEGORIES
} from '../../config/mapConfig.js';
import {
  isExcludedMapPlace,
  resolveMapCategory,
  ALLOWED_MAP_CATEGORIES
} from '../../services/exploreService.js';

const ALLOWED_RENDER_CATEGORY_SET = new Set(ALLOWED_MAP_CATEGORIES);
import { useAnimatedPresence, useCachedValue } from '../../hooks/useAnimatedPresence';
import useUserLocation from '../../hooks/useUserLocation';
import { dealAppliesToPlace } from '../../services/exploreCrawlerService';

// Fix standard Leaflet bundler image loading issues
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Category-based icon SVG paths for custom markers (Coffee/Cafe, Restaurant, Mamak only)
function getCategoryIconSvg(category = '') {
  const cat = category.toLowerCase();
  if (cat.includes('coffee') || cat.includes('cafe')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`;
  }
  if (cat.includes('mamak')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1 3 4 5 4 9a4 4 0 1 1-8 0c0-2 1-4 2-5 0 2 1 3 2 3 0-3-1-5 0-7Z"/><path d="M5 19h14"/></svg>`;
  }
  // Restaurant (utensils)
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;
}

function getCategoryPinColor(category = '') {
  const matched = MAP_CATEGORIES.find((c) => c.id.toLowerCase() === String(category).toLowerCase());
  return matched ? matched.color : '#8B5CF6';
}

export default function ExploreMap({
  cafes = [],
  vouchers = [],
  selectedCafeId = null,
  onSelectCafe,
  onOpenDetailsModal,
  onAddToExpenses,
  currentLocation = DEFAULT_LOCATION,
  onUseCurrentLocation,
  isLocating = false
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const userMarkerRef = useRef(null);
  const userAccuracyCircleRef = useRef(null);
  const hasCenteredOnUserRef = useRef(false);
  const onSelectCafeRef = useRef(onSelectCafe);
  const initialLocationRef = useRef(currentLocation);
  const [isMapReady, setIsMapReady] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  // Live GPS tracking via navigator.geolocation.watchPosition (enableHighAccuracy)
  // Starts only once the Leaflet map instance has loaded (isMapReady) and clears watch on unmount
  const {
    position: liveUserPosition,
    errorMessage: liveLocationError,
    isRequesting: isRequestingLocation,
    locateNow
  } = useUserLocation({ enabled: isMapReady });

  useEffect(() => {
    if (liveLocationError) {
      setNoticeDismissed(false);
    }
  }, [liveLocationError]);

  useEffect(() => {
    onSelectCafeRef.current = onSelectCafe;
  }, [onSelectCafe]);

  const selectedCafe = cafes.find((c) => c.id === selectedCafeId) || null;
  const { shouldRender: showPreviewCard, state: previewState } = useAnimatedPresence(Boolean(selectedCafe), 220);
  const previewCafe = useCachedValue(selectedCafe, Boolean(selectedCafe));

  // Initialize Map Once
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const initLoc = initialLocationRef.current;
    const initialLat = initLoc?.latitude || DEFAULT_LOCATION.latitude;
    const initialLng = initLoc?.longitude || DEFAULT_LOCATION.longitude;
    const initialZoom = initLoc?.zoom || 13;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false
    });

    // Dedicated panes so map tiles, white street/area labels, accuracy circle, place pins,
    // and the live user blue dot stay strictly ordered without CSS filters leaking onto pins or controls.
    const osmDarkBasePane = map.createPane('osmDarkBasePane');
    osmDarkBasePane.style.zIndex = '200';
    osmDarkBasePane.className += ' explore-map-osm-dark-pane';

    const userAccuracyPane = map.createPane('userAccuracyPane');
    userAccuracyPane.style.zIndex = '430';
    userAccuracyPane.style.pointerEvents = 'none';

    const mapLabelsPane = map.createPane('mapLabelsPane');
    mapLabelsPane.style.zIndex = '460';
    mapLabelsPane.style.pointerEvents = 'none';
    mapLabelsPane.className += ' explore-map-labels-pane';

    const userLocationPane = map.createPane('userLocationPane');
    userLocationPane.style.zIndex = '680';
    userLocationPane.style.pointerEvents = 'none';

    let fallbackAttached = false;
    const attachOsmDarkFallback = () => {
      if (fallbackAttached) return;
      fallbackAttached = true;
      L.tileLayer(TILE_LAYER_FALLBACK, {
        pane: 'osmDarkBasePane',
        maxZoom: 19,
        attribution: TILE_ATTRIBUTION
      }).addTo(map);
    };

    if (USE_CARTO_SPLIT_TILES && TILE_LABELS_URL) {
      const baseLayer = L.tileLayer(TILE_LAYER_URL, {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: TILE_ATTRIBUTION
      }).addTo(map);

      const labelsLayer = L.tileLayer(TILE_LABELS_URL, {
        pane: 'mapLabelsPane',
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: ''
      }).addTo(map);

      baseLayer.on('tileerror', () => {
        map.removeLayer(baseLayer);
        map.removeLayer(labelsLayer);
        attachOsmDarkFallback();
      });
    } else {
      attachOsmDarkFallback();
    }

    // Compact Zoom Control at top-right so it never collides with bottom preview card or top-left pill
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Tapping empty map space dismisses the bottom preview card
    map.on('click', () => {
      if (onSelectCafeRef.current) {
        onSelectCafeRef.current(null);
      }
    });

    mapInstanceRef.current = map;
    map.whenReady(() => {
      if (mapInstanceRef.current === map) {
        setIsMapReady(true);
        map.invalidateSize({ animate: false });
      }
    });

    const handleInvalidateSize = () => {
      if (mapInstanceRef.current === map) {
        map.invalidateSize({ animate: false });
      }
    };

    // Re-measure after initial paint and after mobile tab panel entrance transition (220ms)
    const rafId = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(handleInvalidateSize)
      : null;
    const earlyTimer = setTimeout(handleInvalidateSize, 120);
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 320);

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          map.invalidateSize();
        })
      : null;
    if (resizeObserver && mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    window.addEventListener('resize', handleInvalidateSize, { passive: true });
    window.addEventListener('orientationchange', handleInvalidateSize, { passive: true });

    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      clearTimeout(earlyTimer);
      clearTimeout(timer);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleInvalidateSize);
      window.removeEventListener('orientationchange', handleInvalidateSize);
      setIsMapReady(false);
      hasCenteredOnUserRef.current = false;
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (userAccuracyCircleRef.current) {
        userAccuracyCircleRef.current.remove();
        userAccuracyCircleRef.current = null;
      }
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Render & update live user blue dot (14px #3B82F6 + 2px white border) & pulsing GPS accuracy circle
  // Reuses the existing marker/circle on every update (never recreates) and centers once on first fix
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !isMapReady) return;

    if (!liveUserPosition) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (userAccuracyCircleRef.current) {
        userAccuracyCircleRef.current.remove();
        userAccuracyCircleRef.current = null;
      }
      return;
    }

    // Leaflet expects [latitude, longitude]
    const latLng = [liveUserPosition.latitude, liveUserPosition.longitude];
    const accuracyMeters = Math.max(Number(liveUserPosition.accuracy) || 20, 10);

    if (!userAccuracyCircleRef.current) {
      userAccuracyCircleRef.current = L.circle(latLng, {
        pane: 'userAccuracyPane',
        radius: accuracyMeters,
        color: '#3B82F6',
        weight: 1.5,
        opacity: 0.4,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
        interactive: false,
        className: 'user-location-accuracy-circle'
      }).addTo(map);
    } else {
      userAccuracyCircleRef.current.setLatLng(latLng);
      userAccuracyCircleRef.current.setRadius(accuracyMeters);
    }

    if (!userMarkerRef.current) {
      const userDotIcon = L.divIcon({
        className: 'user-location-dot-wrapper',
        html: `
          <div class="user-location-marker" aria-hidden="true">
            <span class="user-location-pulse-ring"></span>
            <span class="user-location-dot"></span>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      userMarkerRef.current = L.marker(latLng, {
        pane: 'userLocationPane',
        icon: userDotIcon,
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
        title: 'Your current location'
      }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng(latLng);
    }

    // Center the map on the user ONCE on the first GPS fix (zoom ~16); never keep re-centering after that
    if (!hasCenteredOnUserRef.current) {
      hasCenteredOnUserRef.current = true;
      map.flyTo(latLng, 16, { duration: 0.85, easeLinearity: 0.25 });
    }
  }, [liveUserPosition, isMapReady]);

  // Update map center when user explicitly changes search location / preset
  const lastLocationKeyRef = useRef(
    initialLocationRef.current
      ? `${initialLocationRef.current.latitude},${initialLocationRef.current.longitude}`
      : ''
  );
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !currentLocation) return;
    const nextKey = `${currentLocation.latitude},${currentLocation.longitude}`;
    if (nextKey === lastLocationKeyRef.current) return;
    lastLocationKeyRef.current = nextKey;

    map.flyTo(
      [currentLocation.latitude, currentLocation.longitude],
      currentLocation.zoom || 14,
      { duration: 0.9, easeLinearity: 0.25 }
    );
  }, [currentLocation]);

  // Update Markers when `cafes` change or `selectedCafeId` changes (no floating Leaflet popup!)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    Object.values(markersRef.current).forEach((marker) => marker.remove());
    markersRef.current = {};

    cafes.forEach((cafe) => {
      if (!cafe || isExcludedMapPlace(cafe)) return;
      if (cafe.latitude == null || cafe.longitude == null) return;

      const resolvedCategory = resolveMapCategory(cafe);
      if (!resolvedCategory || !ALLOWED_RENDER_CATEGORY_SET.has(resolvedCategory)) return;

      const isSelected = cafe.id === selectedCafeId;
      const isPartner = Boolean(cafe.isPartner);
      const iconSvg = getCategoryIconSvg(resolvedCategory);

      let pinLabel = '';
      if (cafe.minBudget != null) {
        pinLabel = `RM ${cafe.minBudget}`;
      } else if (isPartner) {
        pinLabel = '★ Partner';
      } else {
        pinLabel = resolvedCategory;
      }

      const categoryColor = getCategoryPinColor(resolvedCategory);
      const safeAccentColor = /^#[0-9a-fA-F]{6}$/.test(String(categoryColor || '')) ? categoryColor : '#8B5CF6';
      const escapedPinLabel = String(pinLabel)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

      const customDivIcon = L.divIcon({
        className: 'custom-cafe-marker-wrapper',
        html: `
          <div class="custom-cafe-marker ${isSelected ? 'marker-selected' : ''} ${isPartner ? 'marker-partner' : ''}" style="--accent-color: ${safeAccentColor}">
            <div class="marker-pulse"></div>
            <div class="marker-pin ${isPartner ? 'pin-partner-glow' : ''}">
              <span class="marker-icon">${iconSvg}</span>
              <span class="marker-price">${escapedPinLabel}</span>
            </div>
            <div class="marker-tip"></div>
          </div>
        `,
        iconSize: [48, 50],
        iconAnchor: [24, 48]
      });

      const marker = L.marker([cafe.latitude, cafe.longitude], {
        icon: customDivIcon,
        title: cafe.name,
        zIndexOffset: isSelected ? 600 : 0
      }).addTo(map);

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (onSelectCafeRef.current) {
          onSelectCafeRef.current(cafe.id);
        }
      });

      markersRef.current[cafe.id] = marker;
    });

    // Smoothly center on the selected marker slightly above center so bottom preview card never covers it
    if (selectedCafeId && markersRef.current[selectedCafeId]) {
      const activeCafe = cafes.find((c) => c.id === selectedCafeId);
      if (activeCafe && activeCafe.latitude != null && activeCafe.longitude != null) {
        const targetZoom = Math.max(map.getZoom(), 15);
        const projected = map.project([activeCafe.latitude, activeCafe.longitude], targetZoom);
        const offsetLatLng = map.unproject([projected.x, projected.y + 52], targetZoom);
        map.flyTo(offsetLatLng, targetZoom, {
          duration: 0.7,
          easeLinearity: 0.25
        });
      }
    }
  }, [cafes, selectedCafeId]);

  const handleLocateMe = async () => {
    setNoticeDismissed(false);
    const map = mapInstanceRef.current;

    if (liveUserPosition && map) {
      map.flyTo(
        [liveUserPosition.latitude, liveUserPosition.longitude],
        Math.max(map.getZoom(), 16),
        { duration: 0.75, easeLinearity: 0.25 }
      );
      return;
    }

    const freshCoords = await locateNow();
    if (freshCoords && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(
        [freshCoords.latitude, freshCoords.longitude],
        Math.max(mapInstanceRef.current.getZoom(), 16),
        { duration: 0.75, easeLinearity: 0.25 }
      );
      return;
    }

    // Fallback: keep map usable and centered on campus if location is unavailable/denied
    if (mapInstanceRef.current) {
      const centerLat = currentLocation?.latitude || DEFAULT_LOCATION.latitude;
      const centerLng = currentLocation?.longitude || DEFAULT_LOCATION.longitude;
      const centerZoom = currentLocation?.zoom || 14;
      mapInstanceRef.current.flyTo([centerLat, centerLng], centerZoom, {
        duration: 0.75
      });
    } else if (onUseCurrentLocation) {
      onUseCurrentLocation();
    }
  };

  const locatingNow = Boolean(isLocating || isRequestingLocation);

  const previewDeals = previewCafe
    ? vouchers.filter((v) => dealAppliesToPlace(v, previewCafe) && v.status !== 'expired')
    : [];

  return (
    <div className="explore-map-container">
      <div
        ref={mapContainerRef}
        className="explore-map-element"
        tabIndex={0}
        aria-label="Interactive OpenStreetMap of nearby food and dining venues"
      />

      {/* Round Bottom-Right "Locate Me" Button (#18181B dark bg, #7C3AED violet icon) */}
      <button
        type="button"
        onClick={handleLocateMe}
        className={`map-locate-fab pressable ${liveUserPosition ? 'has-live-location' : ''} ${showPreviewCard ? 'is-shifted' : ''}`}
        disabled={locatingNow}
        title={liveUserPosition ? 'Locate Me — Recenter on My Location' : 'Locate Me — Center on My Location'}
        aria-label="Locate Me"
      >
        <LocateFixed size={20} className={locatingNow ? 'spin' : ''} />
      </button>

      {/* Small dismissible toast when location permission is denied or unavailable */}
      {liveLocationError && !noticeDismissed && (
        <div className="map-location-notice" role="status" aria-live="polite">
          <Info size={14} className="map-location-notice-icon" aria-hidden="true" />
          <span className="map-location-notice-text">{liveLocationError}</span>
          <button
            type="button"
            className="map-location-notice-dismiss"
            onClick={() => setNoticeDismissed(true)}
            aria-label="Dismiss location notice"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Compact Category Legend (Coffee/Cafe, Restaurant, Mamak only) */}
      {!showPreviewCard && (
        <div className="explore-map-legend" role="note" aria-label="Map categories legend">
          {MAP_CATEGORIES.map((cat) => (
            <span key={cat.id} className="explore-map-legend-item">
              <span
                className="explore-category-dot"
                style={{ backgroundColor: cat.color }}
                aria-hidden="true"
              />
              <span>{cat.label}</span>
            </span>
          ))}
        </div>
      )}

      {/* Bottom-Anchored Google Maps / Grab Style Venue Preview Card */}
      {showPreviewCard && previewCafe && (
        <div
          className="explore-map-preview-card"
          data-state={previewState}
          role="region"
          aria-label={`Preview of ${previewCafe.name}`}
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="map-preview-top">
            <div className="map-preview-heading">
              <h4 className="map-preview-title">{previewCafe.name}</h4>
              <div className="map-preview-meta">
                {previewCafe.category && (
                  <span className="cafe-category-tag">{previewCafe.category}</span>
                )}
                {previewCafe.distanceKm != null && (
                  <span className="map-preview-distance">
                    <MapPin size={11} />
                    {previewCafe.distanceKm} km
                  </span>
                )}
                {previewCafe.minBudget != null ? (
                  <span className="map-preview-budget">
                    RM {previewCafe.minBudget}{previewCafe.maxBudget != null ? `–${previewCafe.maxBudget}` : '+'}
                  </span>
                ) : (
                  <span className="map-preview-budget muted">Budget: N/A</span>
                )}
                {previewCafe.rating != null && (
                  <span className="map-preview-rating">
                    <Star size={11} fill="#FBBF24" color="#FBBF24" />
                    {previewCafe.rating.toFixed(1)}
                  </span>
                )}
                {previewDeals.length > 0 && (
                  <span className="cafe-voucher-tag">
                    <Ticket size={11} /> {previewDeals[0].discountValue}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              className="map-preview-close-btn pressable"
              onClick={() => onSelectCafe && onSelectCafe(null)}
              aria-label="Dismiss map preview"
              title="Close preview"
            >
              <X size={16} />
            </button>
          </div>

          <div className="map-preview-actions">
            <button
              type="button"
              className="btn btn-secondary map-preview-action-btn"
              onClick={() => onOpenDetailsModal && onOpenDetailsModal(previewCafe)}
              aria-label={`View details of ${previewCafe.name}`}
            >
              <span>Details</span>
              <ArrowRight size={14} />
            </button>
            <button
              type="button"
              className="btn btn-primary map-preview-action-btn"
              onClick={() => onAddToExpenses && onAddToExpenses(previewCafe)}
              aria-label={`Add expense for ${previewCafe.name}`}
            >
              <PlusCircle size={14} />
              <span>+ Expense</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
