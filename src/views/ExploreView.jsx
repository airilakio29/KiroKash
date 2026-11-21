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
import { USE_STATIC_MAP, DEFAULT_LOCATION } from '../config/mapConfig';
import { auth } from '../firebase';
import { loadCrawledPlaces, loadCrawledDeals, attachDealsToPlaces } from '../services/exploreCrawlerService';
import { searchLocation } from '../services/geocodeService';
import { MapPin, CheckCircle2, RotateCcw, AlertTriangle, Coffee, Navigation } from 'lucide-react';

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

// Lazy load Map component to preserve initial page load performance
const ExploreMap = lazy(() => import('../components/explore/ExploreMap'));

function MapLoadingSkeleton() {
  return (
    <div className="explore-map-skeleton">
      <div className="skeleton-spinner"></div>
      <div className="skeleton-text">Loading OpenStreetMap tiles and venues...</div>
    </div>
  );
}

export default function ExploreView({ onOpenAddTransaction, onNavigateToBudgets, onNavigateToCommunity }) {
  const { user } = useAuth();
  const userId = user?.id;
  // Demo/pitch users keep the sample partner cafés and vouchers. Everyone else
  // gets crawled real places and deals for wherever they search.
  const isDemo = Boolean(user?.isDemoUser);
  const { budgets, categories, transactions } = useFinance();

  // Active Search Location. Demo users start in Ipoh (the sample data is there).
  // Real users start at their last searched location, or none until GPS/search.
  const [currentLocation, setCurrentLocation] = useState(() =>
    isDemo ? DEFAULT_LOCATION : readLastLocation(userId)
  );
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Async data states
  const [cafes, setCafes] = useState([]);
  const [rawDeals, setRawDeals] = useState([]);
  const [savedVoucherIds, setSavedVoucherIds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dealsLoading, setDealsLoading] = useState(true);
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

  // Load places and deals for the active location. They load independently so
  // places show up even while the deal crawler is still checking websites.
  useEffect(() => {
    let isMounted = true;
    if (!currentLocation) {
      // Nothing to load until the user picks a place or allows GPS.
      setCafes([]);
      setRawDeals([]);
      setIsLoading(false);
      setDealsLoading(false);
      return undefined;
    }
    if (!isDemo) saveLastLocation(userId, currentLocation);
    const { latitude, longitude } = currentLocation;
    const getIdToken = auth?.currentUser ? () => auth.currentUser.getIdToken(false) : null;

    async function loadPlaces() {
      try {
        setIsLoading(true);
        setFetchError(null);
        const loadedCafes = isDemo
          ? await getExplorePlaces({ latitude, longitude })
          : await loadCrawledPlaces({
            latitude,
            longitude,
            getIdToken,
            // Cached areas show instantly; newer server data replaces them quietly.
            onUpdate: (fresh) => { if (isMounted) setCafes(fresh); }
          });
        if (isMounted) {
          setCafes(loadedCafes);
          if (userId) {
            setSavedVoucherIds(getSavedVoucherIds(userId));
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
        const loadedDeals = isDemo
          ? await getVouchers()
          : await loadCrawledDeals({
            latitude,
            longitude,
            getIdToken,
            onUpdate: (fresh) => { if (isMounted) setRawDeals(fresh); }
          });
        if (isMounted) setRawDeals(loadedDeals);
      } catch (err) {
        console.warn('Explore deals load error', err);
        if (isMounted) setRawDeals([]);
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
          ? 'Location access is blocked. Allow it in your browser settings, or search for an area.'
          : 'Could not get your location. Try again or search for an area.';
        setLocationError(message);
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

  // Food Budget Calculation (Requirement 4 & 7.1)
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

  // Reset Filters Handler
  const handleResetFilters = () => {
    setSearchQuery('');
    setCategory('all');
    setBudgetPreset('all');
    setHasVoucher(false);
    setStudyFriendly(false);
    setSortBy('rating');
    // Real users keep their chosen place; only demo mode resets to Ipoh.
    if (isDemo) setCurrentLocation(DEFAULT_LOCATION);
  };

  // Toggle Save Voucher (Requirement 6.3 & 7)
  const handleToggleSaveVoucher = async (voucherId) => {
    if (!userId) {
      showToast('Please sign in to save vouchers to your wallet.');
      return;
    }
    const updated = await toggleSaveVoucherId(userId, voucherId);
    setSavedVoucherIds(updated);
    if (updated.includes(voucherId)) {
      showToast('Voucher saved to your wallet! ★');
    } else {
      showToast('Voucher removed from saved.');
    }
  };

  // Copy Promo Code Handler (Requirement 6.2)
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

  // Add to Expenses Flow (Requirement 4 & 7.2)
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

  return (
    <div className="explore-page-wrapper view-fade-in">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="explore-floating-toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Compact Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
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

      {/* Top Summary Cards or Loading Skeleton (never flash 0 Places / 0 Deals while loading) */}
      {!currentLocation ? null : isLoading ? (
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
      )}

      {/* Filters & Location Controls */}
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
      ) : (
      <>
      {/* Main Split Area: Interactive Map on one side, Scrollable Venue List on the other */}
      <div className="explore-split-layout">
        {/* Map Column */}
        <div className="explore-map-column">
          <div className="card map-wrapper-card">
            <div className="map-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <MapPin size={17} color="var(--primary-light)" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  Interactive OpenStreetMap
                </h3>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {isLoading ? <><span className="explore-inline-spinner" /> Loading map pins</> : `${filteredCafes.length} markers showing`}
              </span>
            </div>

            {USE_STATIC_MAP ? (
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
                  selectedCafeId={selectedCafeId}
                  onSelectCafe={(cafeId) => setSelectedCafeId(cafeId)}
                  onOpenDetailsModal={(cafe) => setDetailsModalCafe(cafe)}
                  onAddToExpenses={handleAddToExpenses}
                  currentLocation={currentLocation}
                />
              </Suspense>
            )}
          </div>
        </div>

        {/* Venue List Column */}
        <div className="explore-list-column">
          <div className="card cafe-list-card">
            <div className="cafe-list-header">
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Coffee size={17} color="var(--primary-light)" />
                <span>Nearby Food & Dining</span>
              </h3>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {isLoading ? <span className="explore-inline-spinner" aria-label="Loading" /> : `${filteredCafes.length} results`}
              </span>
            </div>

            {/* List Body with Scroll */}
            <div className="cafe-list-scrollable">
              {isLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.5rem 0' }}>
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
                      <SkeletonLine width="65%" height={14} />
                      <SkeletonLine width="45%" />
                      <SkeletonLine width="80%" />
                    </div>
                  ))}
                </div>
              ) : fetchError ? (
                <div className="explore-empty-state" style={{ padding: '2rem 1rem', textAlign: 'center' }}>
                  <AlertTriangle size={30} color="var(--expense)" style={{ marginBottom: '0.5rem' }} />
                  <h4 style={{ margin: '0 0 0.35rem' }}>Couldn&apos;t load nearby places</h4>
                  <p style={{ margin: '0 0 0.85rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>{fetchError}</p>
                  <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: '44px' }} onClick={handleRetryLoad}>
                    <RotateCcw size={14} /> Retry
                  </button>
                </div>
              ) : filteredCafes.length === 0 ? (
                <div className="explore-empty-state">
                  <Coffee size={36} color="var(--primary-light)" style={{ opacity: 0.45, marginBottom: '0.5rem' }} />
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
              ) : (
                filteredCafes.map((cafe) => (
                  <CafeCard
                    key={cafe.id}
                    cafe={cafe}
                    isSelected={cafe.id === selectedCafeId}
                    onSelect={(id) => setSelectedCafeId(id)}
                    onOpenDetails={(c) => setDetailsModalCafe(c)}
                    onAddToExpenses={handleAddToExpenses}
                    vouchers={vouchers}
                    foodBudgetStatus={foodBudgetStatus}
                    onNavigateToBudgets={onNavigateToBudgets}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {cafes.some((c) => c.dataSource === 'geoapify') && (
        <p style={{ fontSize: '0.72rem', color: 'var(--text-light)', margin: '-0.5rem 0 1rem', textAlign: 'right' }}>
          Place data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors ·{' '}
          <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Powered by Geoapify</a>
        </p>
      )}

      {/* Vouchers and Deals Section Below the Map (Requirement 7) */}
      <VouchersSection
        vouchers={vouchers}
        savedVoucherIds={savedVoucherIds}
        onCopyCode={handleCopyCode}
        onToggleSave={handleToggleSaveVoucher}
        onSelectCafe={(cafeId) => {
          setSelectedCafeId(cafeId);
          const scrollTarget = document.querySelector('.main-wrapper') || window;
          scrollTarget.scrollTo({ top: 380, behavior: 'smooth' });
        }}
        copiedCode={copiedCode}
        isLoading={dealsLoading}
        {...(isDemo ? {} : {
          title: 'Deals Near You',
          subtitle: 'Current promotions from restaurant websites, linked to outlets near your search, plus deals suggested by students.'
        })}
      />
      </>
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
          setSelectedCafeId(cafeId);
          const scrollTarget = document.querySelector('.main-wrapper') || window;
          scrollTarget.scrollTo({ top: 380, behavior: 'smooth' });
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
