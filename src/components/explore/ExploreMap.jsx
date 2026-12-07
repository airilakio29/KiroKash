import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  LocateFixed,
  X,
  Star,
  ArrowRight,
  PlusCircle,
  MapPin,
  Ticket
} from 'lucide-react';
import {
  TILE_LAYER_URL,
  TILE_ATTRIBUTION,
  DEFAULT_LOCATION
} from '../../config/mapConfig.js';
import { useAnimatedPresence, useCachedValue } from '../../hooks/useAnimatedPresence';
import { dealAppliesToPlace } from '../../services/exploreCrawlerService';

// Fix standard Leaflet bundler image loading issues
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Category-based icon SVG paths for custom marker
function getCategoryIconSvg(category = '') {
  const cat = category.toLowerCase();
  if (cat.includes('coffee') || cat === 'cafe') {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`;
  }
  if (cat.includes('study')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h10"/></svg>`;
  }
  if (cat.includes('bakery')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 4 3 3-9 9-3-3 9-9Z"/><path d="m6 14-3 3 4 4 3-3-4-4Z"/><path d="M14 6l4 4"/></svg>`;
  }
  if (cat.includes('dessert') || cat.includes('ice')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a4 4 0 0 0-4 4v2h8V6a4 4 0 0 0-4-4Z"/><path d="M4 8h16l-2 13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L4 8Z"/></svg>`;
  }
  if (cat.includes('fast food') || cat.includes('burger')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2Z"/><path d="M4 14h16v3a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-3Z"/></svg>`;
  }
  if (cat.includes('supermarket') || cat.includes('convenience') || cat.includes('grocer')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`;
  }
  if (cat.includes('restaurant')) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Z"/></svg>`;
  }
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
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
  const onSelectCafeRef = useRef(onSelectCafe);
  const initialLocationRef = useRef(currentLocation);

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

    // Dark CARTO Matter Tiles with OpenStreetMap attribution (rendered cleanly in page footer)
    L.tileLayer(TILE_LAYER_URL, {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: TILE_ATTRIBUTION
    }).addTo(map);

    // Compact Zoom Control at top-right so it never collides with bottom preview card or top-left pill
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Tapping empty map space dismisses the bottom preview card
    map.on('click', () => {
      if (onSelectCafeRef.current) {
        onSelectCafeRef.current(null);
      }
    });

    mapInstanceRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 220);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      clearTimeout(timer);
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update map center when currentLocation changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !currentLocation) return;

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
      if (cafe.latitude == null || cafe.longitude == null) return;

      const isSelected = cafe.id === selectedCafeId;
      const isPartner = Boolean(cafe.isPartner);
      const iconSvg = getCategoryIconSvg(cafe.category);

      let pinLabel = '';
      if (cafe.minBudget != null) {
        pinLabel = `RM ${cafe.minBudget}`;
      } else if (isPartner) {
        pinLabel = '★ Partner';
      } else {
        pinLabel = cafe.category || 'Food';
      }

      const safeAccentColor = /^#[0-9a-fA-F]{6}$/.test(String(cafe.accentColor || '')) ? cafe.accentColor : '#A78BFA';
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

  const handleRecenter = () => {
    if (onUseCurrentLocation && currentLocation?.id !== 'custom') {
      onUseCurrentLocation();
      return;
    }
    if (!mapInstanceRef.current) return;
    const centerLat = currentLocation?.latitude || DEFAULT_LOCATION.latitude;
    const centerLng = currentLocation?.longitude || DEFAULT_LOCATION.longitude;
    const centerZoom = currentLocation?.zoom || 14;

    mapInstanceRef.current.flyTo([centerLat, centerLng], centerZoom, {
      duration: 0.75
    });
  };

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

      {/* Compact Top-Left Map Control (well-spaced away from Top-Right Zoom +/-) */}
      <div className="map-overlay-controls">
        <button
          type="button"
          onClick={handleRecenter}
          className="map-control-pill-btn pressable"
          disabled={isLocating}
          title={currentLocation?.name ? `Center map on ${currentLocation.name}` : 'My Location'}
          aria-label="My Location"
        >
          <LocateFixed size={15} className={isLocating ? 'spin' : ''} />
          <span>{isLocating ? 'Locating…' : 'My Location'}</span>
        </button>
      </div>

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
