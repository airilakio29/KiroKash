import React, { useState, useEffect, useMemo, useRef, Suspense, lazy } from 'react';
import { useFinance } from '../context/FinanceContext';
import { useAuth } from '../context/AuthContext';
import { calculateBudgetStatus } from '../services/budgetService';
import {
  getExplorePlaces,
  getVouchers,
  getSavedVoucherIds,
  toggleSaveVoucherId,
  filterAndSortCafes
} from '../services/exploreService';
import ExploreSummaryCards from '../components/explore/ExploreSummaryCards';
import ExploreFilters from '../components/explore/ExploreFilters';
import CafeCard from '../components/explore/CafeCard';
import CafeDetailsModal from '../components/explore/CafeDetailsModal';
import VouchersSection from '../components/explore/VouchersSection';
import MapView from '../components/explore/MapView';
import DealSuggestionModal from '../components/explore/DealSuggestionModal';
import ExploreLoader, { SkeletonLine } from '../components/explore/ExploreLoader';
import { useDeferredMount } from '../hooks/useAnimatedPresence';
import { loadExploreMap } from '../utils/viewPreloader';
import { USE_STATIC_MAP, DEFAULT_LOCATION } from '../config/mapConfig';
import { auth } from '../firebase';
import {
  loadCrawledPlacesPage,
  loadCrawledDealsPage,
  attachDealsToPlaces,
  EXPLORE_PAGE_SIZE
} from '../services/exploreCrawlerService';
import { searchLocation } from '../services/geocodeService';
import {
  MapPin,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Coffee,
  Navigation,
  List,
  Map as MapIcon,
  Wallet,
  X,
  ExternalLink
} from 'lucide-react';

const LAST_LOCATION_KEY_PREFIX = 'kk_explore_last_location_';

function readLastLocation(userId) {
  if (!userId || typeof localStorage === 'undefined') return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(`${LAST_LOCATION_KEY_PREFIX}${userId}`) || 'null');
    if (parsed && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude)) return parsed;
  } catch {
    // ignore corrupt entries
  }
  return null;
}

function saveLastLocation(userId, location) {
  if (!userId || !location || typeof localStorage === 'undefined') return;
  try {
    const { id, name, area, latitude, longitude, zoom } = location;
    localStorage.setItem(
      `${LAST_LOCATION_KEY_PREFIX}${userId}`,
      JSON.stringify({ id, name, area, latitude, longitude, zoom })
    );
  } catch {
    // storage full or disabled; not critical
  }
}

// Lazy load Map component via shared preloader to prevent first-click bundle freeze
const ExploreMap = lazy(loadExploreMap);

function MapLoadingSkeleton() {
  return (
    <div className="explore-map-skeleton" aria-busy="true" aria-label="Loading campus map">
      <div className="skeleton-shimmer" style={{ width: '100%', height: '100%', borderRadius: '14px', position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            top: '14px',
            left: '14px',
            width: '112px',
            height: '38px',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.1)'
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '14px',
            left: '14px',
            width: '210px',
            height: '30px',
            borderRadius: '12px',
            background: 'rgba(255, 255, 255, 0.08)'
          }}
        />
      </div>
    </div>
  );
}

export default function ExploreView({ onOpenAddTransaction, onNavigateToBudgets }) {
  const { user } = useAuth();
  const userId = user?.id;
  // Demo/pitch users keep the sample partner cafés and vouchers. Everyone else
  // gets crawled real places and deals for wherever they search.
  const isDemo = Boolean(user?.isDemoUser);
  const { budgets, categories, transactions } = useFinance();
  const isMapMountReady = useDeferredMount(true);

  // Desktop (>= 1025px) keeps the multi-column split layout; mobile/tablet uses segmented tabs
  const [isDesktopLayout, setIsDesktopLayout] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 1025px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 1025px)');
    const handleChange = (e) => setIsDesktopLayout(e.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Mobile Top-Level Segmented Navigation & Nearby View Toggle
  const [activeSectionTab, setActiveSectionTab] = useState('nearby'); // 'nearby' | 'deals'
  const [nearbyViewMode, setNearbyViewMode] = useState('list'); // 'list' | 'map'
  const [isBudgetBannerDismissed, setIsBudgetBannerDismissed] = useState(false);

  // Active Search Location. Default to campus area (DEFAULT_LOCATION) so the map stays
  // immediately usable even if GPS permission is denied or unavailable.
  const [currentLocation, setCurrentLocation] = useState(() =>
    isDemo ? DEFAULT_LOCATION : (readLastLocation(userId) || DEFAULT_LOCATION)
  );
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Async data states & pagination (loads first 15 items, then loads more on demand)
  const [cafes, setCafes] = useState([]);
  const [rawDeals, setRawDeals] = useState([]);
  const [savedVoucherIds, setSavedVoucherIds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [visiblePlacesCount, setVisiblePlacesCount] = useState(EXPLORE_PAGE_SIZE);
  const [hasMoreRemotePlaces, setHasMoreRemotePlaces] = useState(false);
  const [totalRemotePlaces, setTotalRemotePlaces] = useState(0);
  const [isLoadingMorePlaces, setIsLoadingMorePlaces] = useState(false);
  const [hasMoreRemoteDeals, setHasMoreRemoteDeals] = useState(false);
  const [isLoadingMoreDeals, setIsLoadingMoreDeals] = useState(false);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [suggestPlace, setSuggestPlace] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  // Selection & Modal States
  const [selectedCafeId, setSelectedCafeId] = useState(null);
  const [detailsModalCafe, setDetailsModalCafe] = useState(null);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [budgetPreset, setBudgetPreset] = useState('all');
  const [hasVoucher, setHasVoucher] = useState(false);
  const [studyFriendly, setStudyFriendly] = useState(false);
  const [sortBy, setSortBy] = useState('rating');

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Load places and deals for the active location independently
  useEffect(() => {
    let isMounted = true;
    if (!currentLocation) {
      setCafes([]);
      setRawDeals([]);
      setIsLoading(false);
      setDealsLoading(false);
      return undefined;
    }
    if (!isDemo) saveLastLocation(userId, currentLocation);
    const { latitude, longitude } = currentLocation;
    const getIdToken = auth?.currentUser ? () => auth.currentUser.getIdToken(false) : null;

    const forceRefresh = retryCount > 0;
    setVisiblePlacesCount(EXPLORE_PAGE_SIZE);

    async function loadPlaces() {
      try {
        setIsLoading(true);
        setFetchError(null);
        if (isDemo) {
          const loadedCafes = await getExplorePlaces({ latitude, longitude, forceRefresh });
          if (isMounted) {
            setCafes(loadedCafes);
            setHasMoreRemotePlaces(false);
            setTotalRemotePlaces(loadedCafes.length);
            if (userId) {
              setSavedVoucherIds(getSavedVoucherIds(userId));
            }
          }
        } else {
          const page = await loadCrawledPlacesPage({
            latitude,
            longitude,
            getIdToken,
            limit: EXPLORE_PAGE_SIZE,
            offset: 0,
            forceRefresh,
            onUpdate: (fresh, meta) => {
              if (!isMounted) return;
              setCafes(fresh);
              setHasMoreRemotePlaces(Boolean(meta?.hasMore));
              setTotalRemotePlaces(Number(meta?.totalCount || fresh.length));
            }
          });
          if (isMounted) {
            setCafes(page.places);
            setHasMoreRemotePlaces(Boolean(page.hasMore));
            setTotalRemotePlaces(Number(page.totalCount || page.places.length));
            if (userId) {
              setSavedVoucherIds(getSavedVoucherIds(userId));
            }
          }
        }
      } catch (err) {
        if (isMounted) {
          setFetchError('Unable to load nearby places. Please try again.');
          console.error('Explore load error', err);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    async function loadDeals() {
      setDealsLoading(true);
      try {
        if (isDemo) {
          const loadedDeals = await getVouchers({ forceRefresh });
          if (isMounted) {
            setRawDeals(loadedDeals);
            setHasMoreRemoteDeals(false);
          }
        } else {
          const page = await loadCrawledDealsPage({
            latitude,
            longitude,
            getIdToken,
            limit: EXPLORE_PAGE_SIZE,
            offset: 0,
            forceRefresh,
            onUpdate: (fresh, meta) => {
              if (!isMounted) return;
              setRawDeals(fresh);
              setHasMoreRemoteDeals(Boolean(meta?.hasMore));
            }
          });
          if (isMounted) {
            setRawDeals(page.deals);
            setHasMoreRemoteDeals(Boolean(page.hasMore));
          }
        }
      } catch (err) {
        console.warn('Explore deals load error', err);
        if (isMounted) {
          setRawDeals([]);
          setHasMoreRemoteDeals(false);
        }
      } finally {
        if (isMounted) setDealsLoading(false);
      }
    }

    loadPlaces();
    loadDeals();
    return () => {
      isMounted = false;
    };
  }, [userId, isDemo, currentLocation, retryCount]);

  // Chain promotions are linked to matching outlets among the loaded places.
  const vouchers = useMemo(
    () => (isDemo ? rawDeals : attachDealsToPlaces(rawDeals, cafes, currentLocation)),
    [isDemo, rawDeals, cafes, currentLocation]
  );

  const handleSearchLocation = async (queryText) => {
    setIsSearchingLocation(true);
    try {
      const found = await searchLocation(queryText);
      setCurrentLocation(found);
      showToast(`Showing places near ${found.name} 📍`);
    } catch (err) {
      showToast(err?.message || 'Could not find that location.');
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const handleRetryLoad = () => {
    setRetryCount((c) => c + 1);
  };

  // GPS Device Geolocation
  const handleUseCurrentLocation = ({ silent = false } = {}) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Location is not available in this browser. Search for an area instead.');
      if (!silent) showToast('Geolocation is not supported on this browser.');
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        setCurrentLocation({
          id: 'custom',
          name: 'My Device Location',
          area: 'Nearby',
          latitude,
          longitude,
          zoom: 15
        });
        if (!silent) showToast('Updated location to your current GPS coordinates 📍');
      },
      (err) => {
        setIsLocating(false);
        console.warn('Geolocation error', err);
        const message = err?.code === 1
          ? 'Location access is off. Showing the campus map instead.'
          : 'Could not get your GPS location. Showing the campus map instead.';
        setLocationError(message);
        setCurrentLocation((prev) => prev || DEFAULT_LOCATION);
        if (!silent) showToast(message);
      },
      { timeout: 10000, enableHighAccuracy: true, maximumAge: 5 * 60 * 1000 }
    );
  };

  // First visit for a real user: ask for GPS once instead of defaulting to Ipoh.
  const askedForGpsRef = useRef(false);
  useEffect(() => {
    if (isDemo || currentLocation || askedForGpsRef.current) return;
    askedForGpsRef.current = true;
    handleUseCurrentLocation({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, currentLocation]);

  // Food Budget Calculation
  const foodCategory = useMemo(() => {
    return categories.find((c) =>
      c.name.toLowerCase().includes('food') ||
      c.name.toLowerCase().includes('dining') ||
      c.id === 'cat-6'
    );
  }, [categories]);

  const foodBudget = useMemo(() => {
    if (!foodCategory) return null;
    return budgets.find((b) => b.categoryId === foodCategory.id);
  }, [budgets, foodCategory]);

  const foodBudgetStatus = useMemo(() => {
    if (!foodBudget) {
      return { hasBudget: false, spent: 0, limit: 0, remaining: 0 };
    }
    const status = calculateBudgetStatus(foodBudget, transactions);
    return {
      ...status,
      hasBudget: true
    };
  }, [foodBudget, transactions]);

  // Filtered & Sorted Venues
  const filteredCafes = useMemo(() => {
    return filterAndSortCafes(
      cafes,
      {
        searchQuery,
        category,
        budgetPreset,
        hasVoucher,
        studyFriendly,
        sortBy,
        userLat: currentLocation?.latitude,
        userLng: currentLocation?.longitude
      },
      vouchers
    );
  }, [cafes, vouchers, searchQuery, category, budgetPreset, hasVoucher, studyFriendly, sortBy, currentLocation]);

  // Reset visible slice back to first page when filters change
  useEffect(() => {
    setVisiblePlacesCount(EXPLORE_PAGE_SIZE);
  }, [searchQuery, category, budgetPreset, hasVoucher, studyFriendly, sortBy]);

  const paginatedCafes = useMemo(
    () => filteredCafes.slice(0, visiblePlacesCount),
    [filteredCafes, visiblePlacesCount]
  );

  const hasMorePlacesToShow = filteredCafes.length > visiblePlacesCount || (!isDemo && hasMoreRemotePlaces);

  const handleLoadMorePlaces = async () => {
    if (isLoadingMorePlaces) return;
    if (filteredCafes.length > visiblePlacesCount) {
      setVisiblePlacesCount((prev) => prev + EXPLORE_PAGE_SIZE);
      return;
    }
    if (isDemo || !hasMoreRemotePlaces || !currentLocation) return;
    setIsLoadingMorePlaces(true);
    try {
      const getIdToken = auth?.currentUser ? () => auth.currentUser.getIdToken(false) : null;
      const page = await loadCrawledPlacesPage({
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        getIdToken,
        limit: EXPLORE_PAGE_SIZE,
        offset: cafes.length
      });
      setCafes(page.places);
      setHasMoreRemotePlaces(Boolean(page.hasMore));
      setTotalRemotePlaces(Number(page.totalCount || page.places.length));
      setVisiblePlacesCount((prev) => prev + EXPLORE_PAGE_SIZE);
    } catch (err) {
      console.warn('Explore load more places error', err);
    } finally {
      setIsLoadingMorePlaces(false);
    }
  };

  const handleLoadMoreDeals = async () => {
    if (isLoadingMoreDeals || isDemo || !hasMoreRemoteDeals || !currentLocation) return;
    setIsLoadingMoreDeals(true);
    try {
      const getIdToken = auth?.currentUser ? () => auth.currentUser.getIdToken(false) : null;
      const page = await loadCrawledDealsPage({
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        getIdToken,
        limit: EXPLORE_PAGE_SIZE,
        offset: rawDeals.length
      });
      setRawDeals(page.deals);
      setHasMoreRemoteDeals(Boolean(page.hasMore));
    } catch (err) {
      console.warn('Explore load more deals error', err);
    } finally {
      setIsLoadingMoreDeals(false);
    }
  };

  // Reset Filters Handler
  const handleResetFilters = () => {
    setSearchQuery('');
    setCategory('all');
    setBudgetPreset('all');
    setHasVoucher(false);
    setStudyFriendly(false);
    setSortBy('rating');
    if (isDemo) setCurrentLocation(DEFAULT_LOCATION);
  };

  // Toggle Save Voucher
  const handleToggleSaveVoucher = async (voucherId) => {
    if (!userId) {
      showToast('Please sign in to save vouchers to your wallet.');
      return;
    }
    const updated = await toggleSaveVoucherId(userId, voucherId);
    setSavedVoucherIds(updated);
    if (updated.includes(voucherId)) {
      showToast('Deal saved to your wallet! ★');
    } else {
      showToast('Deal removed from saved.');
    }
  };

  // Copy Promo Code Handler
  const handleCopyCode = async (code) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const el = document.createElement('textarea');
        el.value = code;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedCode(code);
      showToast(`Promo code "${code}" copied to clipboard! 📋`);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      showToast(`Code is: ${code}`);
    }
  };

  // Add to Expenses Flow
  const handleAddToExpenses = (cafe) => {
    if (!onOpenAddTransaction) return;

    const typicalAmount = cafe.typicalAmount || cafe.minBudget || 10;
    const expenseCatId = foodCategory
      ? foodCategory.id
      : categories.find((c) => c.type === 'expense')?.id || '';

    onOpenAddTransaction({
      title: cafe.name,
      amount: typicalAmount,
      categoryId: expenseCatId,
      type: 'expense',
      note: cafe.area && cafe.area !== 'Nearby' ? `Visited ${cafe.name} (${cafe.area})` : `Visited ${cafe.name}`
    });
  };

  // Focus a specific venue on the map (switches mobile to Nearby -> Map view seamlessly)
  const handleFocusCafeOnMap = (cafeId) => {
    setSelectedCafeId(cafeId);
    if (!isDesktopLayout) {
      setActiveSectionTab('nearby');
      setNearbyViewMode('map');
      return;
    }
    const scrollTarget = document.querySelector('.main-wrapper') || window;
    scrollTarget.scrollTo({ top: 360, behavior: 'smooth' });
  };

  const showGeoapifyCredit = cafes.some((c) => c.dataSource === 'geoapify');
  const showBudgetBanner = !foodBudgetStatus?.hasBudget && !isBudgetBannerDismissed;

  const renderBudgetBanner = () => {
    if (!showBudgetBanner) return null;
    return (
      <div className="explore-budget-banner" role="note" aria-label="Food budget notice">
        <div className="explore-budget-banner-left">
          <Wallet size={15} className="explore-budget-banner-icon" />
          <span className="explore-budget-banner-text">No Food budget set</span>
        </div>
        <div className="explore-budget-banner-actions">
          {onNavigateToBudgets && (
            <button
              type="button"
              className="explore-budget-banner-cta pressable"
              onClick={onNavigateToBudgets}
            >
              <span>Set in Budgets</span>
              <ExternalLink size={12} />
            </button>
          )}
          <button
            type="button"
            className="explore-budget-banner-dismiss pressable"
            onClick={() => setIsBudgetBannerDismissed(true)}
            aria-label="Dismiss food budget notice"
            title="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    );
  };

  const renderMapBlock = () => (
    !isMapMountReady ? (
      <MapLoadingSkeleton />
    ) : USE_STATIC_MAP ? (
      <MapView
        cafes={filteredCafes}
        selectedCafeId={selectedCafeId}
        onSelectCafe={(cafeId) => setSelectedCafeId(cafeId)}
        onOpenDetailsModal={(cafe) => setDetailsModalCafe(cafe)}
      />
    ) : (
      <Suspense fallback={<MapLoadingSkeleton />}>
        <ExploreMap
          cafes={filteredCafes}
          vouchers={vouchers}
          selectedCafeId={selectedCafeId}
          onSelectCafe={(cafeId) => setSelectedCafeId(cafeId)}
          onOpenDetailsModal={(cafe) => setDetailsModalCafe(cafe)}
          onAddToExpenses={handleAddToExpenses}
          currentLocation={currentLocation}
          onUseCurrentLocation={isDemo ? undefined : handleUseCurrentLocation}
          isLocating={isLocating}
        />
      </Suspense>
    )
  );

  const renderNearbyListBody = () => {
    if (isLoading) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.25rem 0' }}>
          <ExploreLoader
            key={`${currentLocation.latitude},${currentLocation.longitude}`}
            messages={[
              `Finding food places near ${currentLocation.area && currentLocation.area !== 'Nearby' ? currentLocation.area : 'you'}`,
              'Checking cafés, restaurants and stalls on the map',
              'Still working. The first search in a new area takes longer',
              'Almost there'
            ]}
            intervalMs={6000}
            hint="Areas other students have searched load in a second."
          />
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="explore-skeleton-card" style={{ animationDelay: `${idx * 0.12}s` }}>
              <SkeletonLine width="62%" height={14} />
              <SkeletonLine width="46%" />
              <SkeletonLine width="100%" height={36} />
            </div>
          ))}
        </div>
      );
    }

    if (fetchError) {
      return (
        <div className="explore-empty-state" style={{ padding: '2rem 1rem', textAlign: 'center' }}>
          <AlertTriangle size={30} color="var(--expense)" style={{ marginBottom: '0.5rem' }} />
          <h4 style={{ margin: '0 0 0.35rem' }}>Couldn&apos;t load nearby places</h4>
          <p style={{ margin: '0 0 0.85rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>{fetchError}</p>
          <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: '44px' }} onClick={handleRetryLoad}>
            <RotateCcw size={14} /> Retry
          </button>
        </div>
      );
    }

    if (filteredCafes.length === 0) {
      return (
        <div className="explore-empty-state">
          <Coffee size={34} color="var(--primary-light)" style={{ opacity: 0.45, marginBottom: '0.4rem' }} />
          <h4>No places found</h4>
          <p>
            {cafes.length === 0
              ? 'Could not find places for this area right now.'
              : 'No places match your current filters.'}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {cafes.length === 0 ? (
              <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: '44px' }} onClick={handleRetryLoad}>
                <RotateCcw size={14} /> Retry
              </button>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" style={{ minHeight: '44px' }} onClick={handleResetFilters}>
                <RotateCcw size={14} /> Reset Filters
              </button>
            )}
          </div>
        </div>
      );
    }

    const remainingCount = Math.max(
      filteredCafes.length - paginatedCafes.length,
      totalRemotePlaces > cafes.length ? totalRemotePlaces - cafes.length : 0
    );

    return (
      <>
        {paginatedCafes.map((cafe) => (
          <CafeCard
            key={cafe.id}
            cafe={cafe}
            isSelected={cafe.id === selectedCafeId}
            onSelect={(id) => setSelectedCafeId(id)}
            onOpenDetails={(c) => setDetailsModalCafe(c)}
            onAddToExpenses={handleAddToExpenses}
            vouchers={vouchers}
            foodBudgetStatus={foodBudgetStatus}
          />
        ))}
        {hasMorePlacesToShow && (
          <div className="explore-load-more-row" style={{ display: 'flex', justifyContent: 'center', padding: '0.5rem 0 0.25rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm explore-load-more-btn"
              onClick={handleLoadMorePlaces}
              disabled={isLoadingMorePlaces}
              style={{ minHeight: '44px', width: '100%', maxWidth: '320px' }}
            >
              {isLoadingMorePlaces
                ? 'Loading more places...'
                : remainingCount > 0
                  ? `Load more (${remainingCount} more)`
                  : 'Load more places'}
            </button>
          </div>
        )}
      </>
    );
  };

  const renderAttributionFooter = () => (
    <footer className="explore-attribution-footer">
      <span>
        Map &amp; place data ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>{' '}
        contributors
        {showGeoapifyCredit && (
          <>
            {' '}·{' '}
            <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">
              Geoapify
            </a>
          </>
        )}
      </span>
    </footer>
  );

  const renderExploreFilters = () => (
    <ExploreFilters
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      category={category}
      onCategoryChange={setCategory}
      budgetPreset={budgetPreset}
      onBudgetPresetChange={setBudgetPreset}
      hasVoucher={hasVoucher}
      onHasVoucherToggle={() => setHasVoucher((prev) => !prev)}
      studyFriendly={studyFriendly}
      onStudyFriendlyToggle={() => setStudyFriendly((prev) => !prev)}
      sortBy={sortBy}
      onSortByChange={setSortBy}
      onResetFilters={handleResetFilters}
      totalResults={filteredCafes.length}
      currentLocation={currentLocation}
      onLocationChange={setCurrentLocation}
      onUseCurrentLocation={handleUseCurrentLocation}
      isLocating={isLocating}
      onSearchLocation={handleSearchLocation}
      isSearchingLocation={isSearchingLocation}
      resetIncludesLocation={isDemo}
    />
  );

  const isMobileMapMode = !isDesktopLayout && Boolean(currentLocation) && activeSectionTab === 'nearby' && nearbyViewMode === 'map';

  return (
    <div className="explore-page-wrapper">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="explore-floating-toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Compact Page Header */}
      <div className="explore-top-header-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', minWidth: 0 }}>
          <h2 className="explore-main-title" style={{ margin: 0 }}>
            {currentLocation ? `Explore ${currentLocation.area || 'Nearby'}` : 'Explore'}
          </h2>
          <span
            className="explore-sample-badge"
            style={{
              background: 'rgba(16, 185, 129, 0.15)',
              color: '#34D399',
              border: '1px solid rgba(16, 185, 129, 0.3)'
            }}
            title="Live places powered by OpenStreetMap & Overpass API"
          >
            📍 Live Map
          </span>
        </div>
      </div>

      {/* Mobile Top-Level Segmented Tabs directly below page header */}
      {!isDesktopLayout && currentLocation && (
        <div className="explore-mobile-tabs-bar">
          <div className="explore-segmented-tabs" role="tablist" aria-label="Explore sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeSectionTab === 'nearby'}
              className={`explore-seg-tab pressable ${activeSectionTab === 'nearby' ? 'active' : ''}`}
              onClick={() => setActiveSectionTab('nearby')}
            >
              <span>Nearby</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSectionTab === 'deals'}
              className={`explore-seg-tab pressable ${activeSectionTab === 'deals' ? 'active' : ''}`}
              onClick={() => setActiveSectionTab('deals')}
            >
              <span>Deals</span>
              <span className="explore-seg-count">({vouchers.length})</span>
            </button>
          </div>

          {activeSectionTab === 'nearby' && (
            <div className="explore-view-toggle" role="group" aria-label="Nearby view mode">
              <button
                type="button"
                className={`explore-view-toggle-btn pressable ${nearbyViewMode === 'list' ? 'active' : ''}`}
                onClick={() => setNearbyViewMode('list')}
                aria-pressed={nearbyViewMode === 'list'}
                aria-label="List view"
              >
                <List size={15} />
                <span>List</span>
              </button>
              <button
                type="button"
                className={`explore-view-toggle-btn pressable ${nearbyViewMode === 'map' ? 'active' : ''}`}
                onClick={() => setNearbyViewMode('map')}
                aria-pressed={nearbyViewMode === 'map'}
                aria-label="Map view"
              >
                <MapIcon size={15} />
                <span>Map</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Desktop Top Summary Cards or Loading Skeleton */}
      {isDesktopLayout && currentLocation && (
        isLoading ? (
          <div
            aria-label="Loading explore summary"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '0.75rem',
              marginBottom: '1rem'
            }}
          >
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="card"
                style={{ height: '78px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '0.45rem' }}
              >
                <SkeletonLine width="55%" height={12} />
                <SkeletonLine width="40%" height={20} />
              </div>
            ))}
          </div>
        ) : (
          <ExploreSummaryCards cafes={cafes} vouchers={vouchers} />
        )
      )}

      {/* Filters & Location Controls (above content on Desktop/List/Empty; below map on Mobile Map mode so map is immediately visible above the fold) */}
      {(isDesktopLayout || !currentLocation || (activeSectionTab === 'nearby' && !isMobileMapMode)) && renderExploreFilters()}

      {!currentLocation ? (
        <div className="card explore-empty-state" style={{ padding: '2.5rem 1.25rem', textAlign: 'center', marginBottom: '2rem' }}>
          {isLocating || isSearchingLocation ? (
            <ExploreLoader
              icon={Navigation}
              messages={isSearchingLocation ? ['Looking up that area'] : ['Finding your location']}
              hint={isSearchingLocation ? null : 'Allow location access in your browser to see food places and deals near you.'}
            />
          ) : (
            <>
              <Navigation size={34} color="var(--primary-light)" style={{ opacity: 0.6, marginBottom: '0.6rem' }} />
              <h4 style={{ margin: '0 0 0.4rem' }}>Where do you want to explore?</h4>
              <p style={{ margin: '0 auto 1rem', maxWidth: '420px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {locationError || 'Use your location or search for any area above, like a campus, town or mall.'}
              </p>
              <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: '44px' }} onClick={() => handleUseCurrentLocation()}>
                <Navigation size={14} /> Use my location
              </button>
            </>
          )}
        </div>
      ) : isDesktopLayout ? (
        /* DESKTOP MULTI-COLUMN LAYOUT (intact on lg: / >= 1025px) */
        <>
          {renderBudgetBanner()}

          <div className="explore-split-layout">
            {/* Map Column */}
            <div className="explore-map-column">
              <div className="card map-wrapper-card">
                <div className="map-card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <MapPin size={17} color="var(--primary-light)" />
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      Interactive Map
                    </h3>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {isLoading ? <><span className="explore-inline-spinner" /> Loading pins</> : `${filteredCafes.length} places`}
                  </span>
                </div>

                {renderMapBlock()}
              </div>
            </div>

            {/* Venue List Column */}
            <div className="explore-list-column">
              <div className="card cafe-list-card">
                <div className="cafe-list-header">
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Coffee size={17} color="var(--primary-light)" />
                    <span>Nearby Food &amp; Dining</span>
                  </h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {isLoading ? <span className="explore-inline-spinner" aria-label="Loading" /> : `${filteredCafes.length} results`}
                  </span>
                </div>

                <div className="cafe-list-scrollable">
                  {renderNearbyListBody()}
                </div>
              </div>
            </div>
          </div>

          <VouchersSection
            vouchers={vouchers}
            savedVoucherIds={savedVoucherIds}
            onCopyCode={handleCopyCode}
            onToggleSave={handleToggleSaveVoucher}
            onSelectCafe={handleFocusCafeOnMap}
            copiedCode={copiedCode}
            isLoading={dealsLoading}
            hasMoreRemote={hasMoreRemoteDeals}
            isLoadingMore={isLoadingMoreDeals}
            onLoadMore={handleLoadMoreDeals}
            {...(isDemo ? {} : {
              title: 'Deals Near You',
              subtitle: 'Current promotions from restaurant websites, linked to outlets near your search, plus deals suggested by students.'
            })}
          />

          {renderAttributionFooter()}
        </>
      ) : (
        /* MOBILE-FIRST TABBED LAYOUT (zero nested box-in-box clutter) */
        <div key={`${activeSectionTab}-${nearbyViewMode}`} className="explore-tab-panel">
          {activeSectionTab === 'nearby' ? (
            <>
              {renderBudgetBanner()}

              {nearbyViewMode === 'map' ? (
                <>
                  <div className="explore-mobile-map-stage">
                    {renderMapBlock()}
                  </div>
                  {renderExploreFilters()}
                </>
              ) : (
                <div className="explore-mobile-list-stage">
                  {renderNearbyListBody()}
                </div>
              )}

              {renderAttributionFooter()}
            </>
          ) : (
            <>
              <VouchersSection
                vouchers={vouchers}
                savedVoucherIds={savedVoucherIds}
                onCopyCode={handleCopyCode}
                onToggleSave={handleToggleSaveVoucher}
                onSelectCafe={handleFocusCafeOnMap}
                copiedCode={copiedCode}
                isLoading={dealsLoading}
                hasMoreRemote={hasMoreRemoteDeals}
                isLoadingMore={isLoadingMoreDeals}
                onLoadMore={handleLoadMoreDeals}
                hideSectionHeader={true}
                {...(isDemo ? {} : {
                  title: 'Deals Near You',
                  subtitle: 'Current promotions matched to outlets near your search.'
                })}
              />

              {renderAttributionFooter()}
            </>
          )}
        </div>
      )}

      {/* Cafe Details Modal */}
      <CafeDetailsModal
        cafe={detailsModalCafe}
        isOpen={Boolean(detailsModalCafe)}
        onClose={() => setDetailsModalCafe(null)}
        vouchers={vouchers}
        foodBudgetStatus={foodBudgetStatus}
        onAddToExpenses={handleAddToExpenses}
        onLocateOnMap={(cafeId) => {
          setDetailsModalCafe(null);
          handleFocusCafeOnMap(cafeId);
        }}
        onCopyVoucherCode={handleCopyCode}
        onSaveVoucher={handleToggleSaveVoucher}
        isVoucherSaved={(vId) => savedVoucherIds.includes(vId)}
        onNavigateToBudgets={onNavigateToBudgets}
        onSuggestDeal={!isDemo && userId ? (place) => {
          setDetailsModalCafe(null);
          setSuggestPlace(place);
        } : undefined}
      />

      <DealSuggestionModal
        key={suggestPlace?.id || 'none'}
        place={suggestPlace}
        userId={userId}
        isOpen={Boolean(suggestPlace)}
        onClose={() => setSuggestPlace(null)}
        onSubmitted={() => showToast('Thanks! Your deal will appear after review.')}
      />
    </div>
  );
}
