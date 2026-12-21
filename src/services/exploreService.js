/**
 * KampusKash Explore Service
 * Manages fetching partner cafes, real OpenStreetMap businesses,
 * student vouchers, saved vouchers, and filtering logic.
 */

import { MOCK_CAFES, MOCK_VOUCHERS } from '../data/exploreMock.js';
import { db, doc, setDoc } from '../firebase.js';
import { fetchRealNearbyBusinesses } from './osmOverpassService.js';
import { DEFAULT_LOCATION, DEFAULT_SEARCH_RADIUS_METERS } from '../config/mapConfig.js';

export const SAVED_VOUCHERS_KEY_PREFIX = 'student_tracker_saved_vouchers_';

export const ALLOWED_MAP_CATEGORIES = ['Coffee/Cafe', 'Restaurant', 'Mamak'];
const ALLOWED_MAP_CATEGORY_SET = new Set(ALLOWED_MAP_CATEGORIES);

const EXCLUDED_CATEGORY_PATTERN = /\b(convenience|supermarket|hypermarket|grocer|groceries|minimart|mini[\s_-]*mart|7-eleven|familymart|kk[\s_-]*mart|99[\s_-]*speedmart|mynews|dessert|desserts|ice[\s_-]*cream|gelato|confectionery|pastry|sweet[\s_-]*shop|candy|bakery|donut|doughnut|bubble[\s_-]*tea)\b/i;
const EXCLUDED_SHOP_TAGS = new Set([
  'convenience',
  'supermarket',
  'general',
  'department_store',
  'kiosk',
  'mall',
  'bakery',
  'pastry',
  'confectionery',
  'ice_cream',
  'chocolate'
]);
const EXCLUDED_CUISINE_ONLY_PATTERN = /^(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya)(;(\s)*(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya))*$/i;
const MAMAK_PLACE_PATTERN = /\b(mamak|nasi[\s_-]*kandar|indian[\s_-]*muslim|roti[\s_-]*canai|pelita|q[\s_-]*bistro|vanggey|bismillah|khulafa|syed[\s_-]*bistro|nasi[\s_-]*ganja)\b/i;

/**
 * Returns true if a place entry represents an excluded category (such as a convenience store,
 * supermarket, dessert shop, or bakery) or is malformed, so it can be safely hidden without crashing.
 */
export function isExcludedMapPlace(place) {
  if (!place || typeof place !== 'object') return true;
  const rawCat = String(place.category || '').trim();
  const rawShop = String(place.tags?.shop || place.shop || '').toLowerCase();
  const rawAmenity = String(place.tags?.amenity || place.amenity || '').toLowerCase();
  const rawCuisine = String(place.tags?.cuisine || place.cuisine || '').trim();
  if (EXCLUDED_SHOP_TAGS.has(rawShop)) return true;
  if (rawAmenity === 'ice_cream') return true;
  if (rawCuisine && EXCLUDED_CUISINE_ONLY_PATTERN.test(rawCuisine)) return true;
  if (rawCat && EXCLUDED_CATEGORY_PATTERN.test(rawCat)) return true;
  if (!rawCat && EXCLUDED_CATEGORY_PATTERN.test(String(place.name || ''))) return true;
  return false;
}

/**
 * Normalizes any place's category into one of the three supported campus map categories:
 * 'Coffee/Cafe', 'Restaurant', or 'Mamak'. Returns null for excluded or unrecognized places.
 */
export function resolveMapCategory(place) {
  if (isExcludedMapPlace(place)) return null;
  const rawCat = String(place.category || '').trim();
  const rawCatLower = rawCat.toLowerCase();
  const text = `${place.name || ''} ${place.cuisine || ''} ${rawCat}`;

  if (rawCatLower === 'mamak' || MAMAK_PLACE_PATTERN.test(text)) {
    return 'Mamak';
  }
  if (
    rawCatLower === 'coffee/cafe' ||
    rawCatLower.includes('coffee') ||
    rawCatLower.includes('cafe') ||
    rawCatLower.includes('kopitiam') ||
    rawCatLower.includes('study')
  ) {
    return 'Coffee/Cafe';
  }
  if (
    rawCatLower === 'restaurant' ||
    rawCatLower.includes('restaurant') ||
    rawCatLower.includes('local food') ||
    rawCatLower.includes('hawker') ||
    rawCatLower.includes('fast food') ||
    rawCatLower.includes('food court') ||
    rawCatLower.includes('halal') ||
    rawCatLower.includes('dining')
  ) {
    return 'Restaurant';
  }
  if (ALLOWED_MAP_CATEGORY_SET.has(rawCat)) {
    return rawCat;
  }
  return null;
}

// Ipoh Reference Center (Default location)
export const IPOH_CENTER = {
  latitude: DEFAULT_LOCATION.latitude,
  longitude: DEFAULT_LOCATION.longitude,
  name: DEFAULT_LOCATION.name
};

/**
 * Fetch list of verified KampusKash partner cafes.
 * Guaranteed 100% backward compatible for tests and partner deals.
 * Demo mode only: the partner cafés and MOCK_VOUCHERS are fictional. Real users
 * get crawled places/deals via exploreCrawlerService.js.
 */
export async function getCafes(options = {}) {
  const {
    includeOsm = false,
    latitude = IPOH_CENTER.latitude,
    longitude = IPOH_CENTER.longitude,
    radiusMeters = DEFAULT_SEARCH_RADIUS_METERS
  } = options;

  // Partner cafes with verified vouchers, ratings, and student budget ranges
  const partnerCafes = MOCK_CAFES
    .filter((c) => !isExcludedMapPlace(c))
    .map((c) => ({
      ...c,
      category: resolveMapCategory(c) || c.category,
      isPartner: true,
      source: 'kampuskash_partner'
    }));

  if (!includeOsm) {
    return [...partnerCafes];
  }

  // Combined mode: Partner cafes + Real OpenStreetMap businesses
  try {
    const realOsmBusinesses = (await fetchRealNearbyBusinesses({
      latitude,
      longitude,
      radiusMeters
    })).filter((b) => !isExcludedMapPlace(b));

    const partnerNames = new Set(partnerCafes.map((p) => p.name.trim().toLowerCase()));
    const nonDuplicateOsm = realOsmBusinesses.filter(
      (b) => !partnerNames.has(b.name.trim().toLowerCase())
    );

    return [...partnerCafes, ...nonDuplicateOsm];
  } catch (err) {
    console.warn('Failed to load live OSM businesses, falling back to partner cafes', err);
    return [...partnerCafes];
  }
}

// Session cache for demo/OSM Explore places so revisits don't refetch on every tab switch
const explorePlacesSessionCache = new Map();
let vouchersSessionCache = null;

export function clearExplorePlacesSessionCache() {
  explorePlacesSessionCache.clear();
  vouchersSessionCache = null;
}

/**
 * Fetch all venues for Explore page (verified partners + real OSM businesses).
 * Cached in memory for the active session unless forceRefresh is true.
 */
export async function getExplorePlaces(options = {}) {
  const {
    latitude = IPOH_CENTER.latitude,
    longitude = IPOH_CENTER.longitude,
    radiusMeters = DEFAULT_SEARCH_RADIUS_METERS,
    forceRefresh = false
  } = options;
  const cacheKey = `${Number(latitude).toFixed(3)}_${Number(longitude).toFixed(3)}_${radiusMeters}`;
  if (!forceRefresh && explorePlacesSessionCache.has(cacheKey)) {
    return [...explorePlacesSessionCache.get(cacheKey)];
  }
  const places = await getCafes({ ...options, includeOsm: true });
  explorePlacesSessionCache.set(cacheKey, places);
  return [...places];
}

/**
 * Fetch list of campus vouchers asynchronously (cached for the session).
 */
export async function getVouchers({ forceRefresh = false } = {}) {
  if (!forceRefresh && Array.isArray(vouchersSessionCache)) {
    return [...vouchersSessionCache];
  }
  await new Promise((resolve) => setTimeout(resolve, 80));
  vouchersSessionCache = [...MOCK_VOUCHERS];
  return [...vouchersSessionCache];
}

/**
 * Calculate distance between two coordinates in kilometers using Haversine formula.
 */
export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 0;
  const R = 6371; // Radius of Earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

/**
 * Retrieve saved voucher IDs for a user from LocalStorage.
 */
export function getSavedVoucherIds(userId) {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`${SAVED_VOUCHERS_KEY_PREFIX}${userId}`);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn('Failed to parse saved vouchers from localStorage', err);
    return [];
  }
}

/**
 * Persist saved voucher IDs to LocalStorage and Firestore.
 */
export async function persistSavedVoucherIds(userId, voucherIds) {
  if (!userId) return;
  try {
    localStorage.setItem(`${SAVED_VOUCHERS_KEY_PREFIX}${userId}`, JSON.stringify(voucherIds));
  } catch (err) {
    console.warn('Failed to save vouchers to localStorage', err);
  }

  if (db) {
    try {
      const userDocRef = doc(db, 'users', userId);
      await setDoc(userDocRef, {
        savedVouchers: voucherIds,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.warn('Failed to sync saved vouchers to Firestore', err);
    }
  }
}

/**
 * Toggle saving a voucher. Returns updated array of saved voucher IDs.
 */
export async function toggleSaveVoucherId(userId, voucherId) {
  const current = getSavedVoucherIds(userId);
  const exists = current.includes(voucherId);
  const updated = exists ? current.filter((id) => id !== voucherId) : [...current, voucherId];
  await persistSavedVoucherIds(userId, updated);
  return updated;
}

/**
 * Filter and sort venues based on user filters and search options.
 */
export function filterAndSortCafes(cafes = [], options = {}, vouchers = []) {
  const {
    searchQuery = '',
    category = 'all',
    budgetPreset = 'all', // 'all', 'under10', '10to20', 'over20'
    hasVoucher = false,
    studyFriendly = false,
    sortBy = 'rating', // 'rating', 'cheapest', 'nearest'
    userLat = IPOH_CENTER.latitude,
    userLng = IPOH_CENTER.longitude
  } = options;

  // Chain deals list every matching outlet in cafeIds; place deals use cafeId.
  const voucherCafeIdSet = new Set(
    vouchers
      .filter((v) => v.status !== 'expired')
      .flatMap((v) => [v.cafeId, ...(Array.isArray(v.cafeIds) ? v.cafeIds : [])])
      .filter(Boolean)
  );

  const query = searchQuery.trim().toLowerCase();

  let result = cafes.filter((cafe) => {
    // 0. Hide excluded categories (e.g., legacy convenience store entries) safely without crashing
    const resolvedCategory = resolveMapCategory(cafe);
    if (!resolvedCategory) {
      return false;
    }

    // 1. Search Query (Matches name, area, specialty, description, address, cuisine)
    if (query) {
      const matchName = (cafe.name || '').toLowerCase().includes(query);
      const matchArea = (cafe.area || '').toLowerCase().includes(query);
      const matchCat = resolvedCategory.toLowerCase().includes(query) || (cafe.category || '').toLowerCase().includes(query);
      const matchDesc = (cafe.shortDescription || '').toLowerCase().includes(query);
      const matchSpec = (cafe.featuredSpecialty || '').toLowerCase().includes(query);
      const matchAddr = (cafe.address || '').toLowerCase().includes(query);
      const matchCuisine = (cafe.cuisine || '').toLowerCase().includes(query);
      if (!matchName && !matchArea && !matchCat && !matchDesc && !matchSpec && !matchAddr && !matchCuisine) {
        return false;
      }
    }

    // 2. Category Filter (Coffee/Cafe, Restaurant, Mamak — default 'all' shows all three)
    if (Array.isArray(category)) {
      if (category.length > 0 && !category.includes('all')) {
        const normalizedAllowed = category.map((c) => String(c).toLowerCase());
        if (!normalizedAllowed.includes(resolvedCategory.toLowerCase())) {
          return false;
        }
      }
    } else if (category && category !== 'all') {
      const catLower = String(category).toLowerCase();
      let matchesCat = false;
      if (catLower === 'coffee/cafe' || catLower === 'cafe' || catLower === 'coffee') {
        matchesCat = resolvedCategory === 'Coffee/Cafe';
      } else if (catLower === 'restaurant') {
        matchesCat = resolvedCategory === 'Restaurant';
      } else if (catLower === 'mamak') {
        matchesCat = resolvedCategory === 'Mamak';
      } else {
        matchesCat = resolvedCategory.toLowerCase() === catLower;
      }
      if (!matchesCat) return false;
    }

    // 3. Budget Preset Filter
    if (budgetPreset !== 'all') {
      // If cafe does not have listed budget, omit on strict budget filter
      if (cafe.minBudget == null) {
        return false;
      }
      if (budgetPreset === 'under10') {
        if (cafe.minBudget > 10) return false;
      } else if (budgetPreset === '10to20') {
        if (cafe.minBudget > 20 || (cafe.maxBudget != null && cafe.maxBudget < 10)) return false;
      } else if (budgetPreset === 'over20') {
        if (cafe.maxBudget != null ? cafe.maxBudget < 20 : cafe.minBudget < 20) return false;
      }
    }

    // 4. Has Voucher Filter
    if (hasVoucher && !voucherCafeIdSet.has(cafe.id)) {
      return false;
    }

    // 5. Study Friendly Filter
    if (studyFriendly && (!cafe.hasWifi || !cafe.hasStudySeating)) {
      return false;
    }

    return true;
  });

  // Calculate distance for each venue & ensure category is normalized
  result = result.map((cafe) => ({
    ...cafe,
    category: resolveMapCategory(cafe) || cafe.category,
    distanceKm: calculateDistanceKm(userLat, userLng, cafe.latitude, cafe.longitude)
  }));

  // Sorting
  result.sort((a, b) => {
    if (sortBy === 'cheapest') {
      const budgetA = a.minBudget != null ? a.minBudget : 999;
      const budgetB = b.minBudget != null ? b.minBudget : 999;
      return budgetA - budgetB;
    }
    if (sortBy === 'nearest') {
      return (a.distanceKm || 0) - (b.distanceKm || 0);
    }
    // Default: Top Rated (Venues with verified rating first, then by review count / name)
    const ratingA = a.rating != null ? a.rating : 0;
    const ratingB = b.rating != null ? b.rating : 0;
    if (ratingB !== ratingA) {
      return ratingB - ratingA;
    }
    const reviewsA = a.reviewCount || 0;
    const reviewsB = b.reviewCount || 0;
    if (reviewsB !== reviewsA) {
      return reviewsB - reviewsA;
    }
    return (a.distanceKm || 0) - (b.distanceKm || 0);
  });

  return result;
}

/**
 * Check how a venue fits into the user's remaining food budget.
 */
export function evaluateBudgetFit(cafe, foodBudgetStatus) {
  if (!foodBudgetStatus || !foodBudgetStatus.hasBudget) {
    return {
      status: 'no_budget',
      label: 'No Food Budget Set',
      message: 'Set a Food budget to track affordability'
    };
  }

  const remaining = Number(foodBudgetStatus.remaining) || 0;

  if (cafe.minBudget == null) {
    return {
      status: 'unspecified',
      label: 'Budget not listed',
      message: `RM ${remaining.toFixed(2)} remaining in Food budget`
    };
  }

  const maxB = cafe.maxBudget != null ? cafe.maxBudget : cafe.minBudget;

  if (remaining >= maxB) {
    return {
      status: 'fits',
      label: 'Fits your budget',
      message: `RM ${remaining.toFixed(2)} remaining in Food budget`
    };
  }

  if (remaining >= cafe.minBudget) {
    return {
      status: 'tight',
      label: 'Fits minimum budget',
      message: `RM ${remaining.toFixed(2)} remaining in Food budget`
    };
  }

  return {
    status: 'over',
    label: 'Over your budget',
    message: `Exceeds current Food budget (RM ${remaining.toFixed(2)} left)`
  };
}
