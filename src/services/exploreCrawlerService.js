/**
 * Client for the Explore crawler Cloud Functions (functions-explore/).
 *
 * - Places: OpenStreetMap data (via Geoapify or Overpass) per ~3 km grid cell,
 *   cached 30 days on the server and on this device.
 * - Deals: chain promotions from brand websites (refreshed daily on the
 *   server) plus approved community suggestions near the search point.
 *
 * If the functions are unreachable (not deployed, offline, first crawl still
 * running) places fall back to a direct Overpass request from the browser.
 */

import { db, collection, addDoc } from '../firebase.js';
import { normalizeOsmElement, fetchRealNearbyBusinesses } from './osmOverpassService.js';
import { calculateDistanceKm, isExcludedMapPlace, resolveMapCategory, ALLOWED_MAP_CATEGORIES } from './exploreService.js';
import { getCellKey } from '../utils/geoCell.js';

const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};

export function getExploreApiBase() {
  if (env.VITE_EXPLORE_API_BASE) return String(env.VITE_EXPLORE_API_BASE).replace(/\/$/, '');
  const projectId = env.VITE_FIREBASE_PROJECT_ID;
  return projectId ? `https://asia-southeast1-${projectId}.cloudfunctions.net` : null;
}

async function getJsonWithTimeout(url, token, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: controller.signal
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * GETs a crawler endpoint. While another request is already crawling the same
 * area (state "busy"), polls every few seconds until data is ready or time runs out.
 */
async function getFromCrawler(path, { latitude, longitude, getIdToken, timeoutMs, pollMs = 4000 }) {
  const base = getExploreApiBase();
  if (!base || typeof getIdToken !== 'function') throw new Error('Crawler API not configured');
  const token = await getIdToken();
  const url = `${base}/${path}?lat=${latitude.toFixed(5)}&lon=${longitude.toFixed(5)}`;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`${path} timed out`);
    const result = await getJsonWithTimeout(url, token, remaining);
    if (result.body?.state !== 'busy' || Date.now() + pollMs >= deadline) return result;
    await sleep(pollMs);
  }
}

// ---------------------------------------------------------------------------
// On-device cache: the last few areas and the deal list, so revisits render
// instantly while a background request checks for newer data.
// ---------------------------------------------------------------------------
const DEVICE_CACHE_KEY = 'kk_explore_cache_v2';
const LEGACY_DEVICE_CACHE_KEY = 'kk_explore_cache_v1';
const MAX_CACHED_CELLS = 6;
const DEVICE_PLACES_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const DEVICE_DEALS_MAX_AGE_MS = 3 * 24 * 3600 * 1000;

function readDeviceCache() {
  try {
    // Clear legacy v1 cache that may still contain supermarket/convenience/dessert entries
    localStorage.removeItem(LEGACY_DEVICE_CACHE_KEY);
    const parsed = JSON.parse(localStorage.getItem(DEVICE_CACHE_KEY) || 'null');
    if (parsed && typeof parsed === 'object') {
      return { places: parsed.places || {}, deals: parsed.deals || null };
    }
  } catch {
    // unavailable or corrupt; start fresh
  }
  return { places: {}, deals: null };
}

function writeDeviceCache(cache) {
  try {
    localStorage.setItem(DEVICE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Quota exceeded: keep only the newest area and try once more.
    try {
      const newest = Object.entries(cache.places).sort((a, b) => b[1].savedAt - a[1].savedAt)[0];
      localStorage.setItem(DEVICE_CACHE_KEY, JSON.stringify({
        places: newest ? { [newest[0]]: newest[1] } : {},
        deals: cache.deals
      }));
    } catch {
      // storage disabled; caching is optional
    }
  }
}

function saveCellToDevice(cellKey, entry) {
  const cache = readDeviceCache();
  cache.places[cellKey] = { ...entry, savedAt: Date.now() };
  const keys = Object.keys(cache.places).sort((a, b) => cache.places[b].savedAt - cache.places[a].savedAt);
  for (const old of keys.slice(MAX_CACHED_CELLS)) delete cache.places[old];
  writeDeviceCache(cache);
}

function toPlaces(elements, dataSource, latitude, longitude) {
  return elements
    .map((el) => normalizeOsmElement(el, latitude, longitude))
    .filter((p) => {
      if (!p || isExcludedMapPlace(p)) return false;
      const cat = resolveMapCategory(p);
      return Boolean(cat && ALLOWED_MAP_CATEGORIES.includes(cat));
    })
    .map((p) => ({
      ...p,
      category: resolveMapCategory(p),
      source: 'openstreetmap',
      crawled: true,
      dataSource
    }));
}

async function fetchPlacesFromCrawler({ latitude, longitude, getIdToken, timeoutMs }) {
  const { status, body } = await getFromCrawler('explorePlaces', { latitude, longitude, getIdToken, timeoutMs });
  if (status !== 200 || !Array.isArray(body.elements) || body.elements.length === 0) {
    throw new Error(`Crawler places unavailable (HTTP ${status}${body.state ? `, ${body.state}` : ''})`);
  }
  const entry = {
    fetchedAt: body.fetchedAt || null,
    dataSource: body.source || 'overpass',
    elements: body.elements
  };
  saveCellToDevice(body.cellKey || getCellKey(latitude, longitude), entry);
  return { entry, places: toPlaces(entry.elements, entry.dataSource, latitude, longitude) };
}

/**
 * Loads real places around any point.
 * - If this device has the area cached, returns it at once and refreshes in
 *   the background, calling `onUpdate(places)` only when the server has newer data.
 * - Otherwise asks the crawler; if it has not answered after
 *   `directFallbackAfterMs`, a direct Overpass request runs in parallel and
 *   whichever returns places first wins.
 */
export async function loadCrawledPlaces({
  latitude,
  longitude,
  getIdToken,
  onUpdate,
  // A first crawl of a new area can take a minute when public Overpass servers are busy.
  crawlerTimeoutMs = 90000,
  directFallbackAfterMs = 8000
}) {
  const cellKey = getCellKey(latitude, longitude);
  const cached = readDeviceCache().places[cellKey];
  if (cached && Array.isArray(cached.elements) && cached.elements.length > 0 &&
      Date.now() - (cached.savedAt || 0) < DEVICE_PLACES_MAX_AGE_MS) {
    fetchPlacesFromCrawler({ latitude, longitude, getIdToken, timeoutMs: crawlerTimeoutMs })
      .then(({ entry, places }) => {
        if (entry.fetchedAt !== cached.fetchedAt && typeof onUpdate === 'function') onUpdate(places);
      })
      .catch(() => {});
    return toPlaces(cached.elements, cached.dataSource, latitude, longitude);
  }

  let crawlerSucceeded = false;
  const crawler = fetchPlacesFromCrawler({ latitude, longitude, getIdToken, timeoutMs: crawlerTimeoutMs })
    .then(({ places }) => {
      crawlerSucceeded = true;
      return places;
    });

  const direct = (async () => {
    // Start the browser fallback early if the crawler fails, or after a delay
    // if it is still crawling a new area.
    await Promise.race([sleep(directFallbackAfterMs), crawler.catch(() => {})]);
    if (crawlerSucceeded) throw new Error('Crawler already answered');
    const places = await fetchRealNearbyBusinesses({ latitude, longitude, allowRegionalFallback: false });
    if (!places.length) throw new Error('No places from direct Overpass');
    return places;
  })();

  try {
    return await Promise.any([crawler, direct]);
  } catch {
    return [];
  }
}

const withStatus = (deals) =>
  deals
    .map((d) => ({ ...d, status: computeDealStatus(d.expiryDate) }))
    .filter((d) => d.status !== 'expired');

async function fetchDealsFromCrawler({ latitude, longitude, getIdToken, timeoutMs }) {
  const { status, body } = await getFromCrawler('exploreDeals', { latitude, longitude, getIdToken, timeoutMs });
  if (status !== 200) throw new Error(`Deals unavailable (HTTP ${status})`);
  const chain = Array.isArray(body.deals) ? body.deals : [];
  const community = Array.isArray(body.communityDeals) ? body.communityDeals : [];
  const cellKey = getCellKey(latitude, longitude);

  const cache = readDeviceCache();
  const prevCommunity = cache.deals?.community || {};
  cache.deals = {
    fetchedAt: body.fetchedAt || null,
    savedAt: Date.now(),
    chain,
    // Community deals are per area; keep the few most recent areas.
    community: Object.fromEntries(
      [[cellKey, community], ...Object.entries(prevCommunity).filter(([k]) => k !== cellKey)].slice(0, MAX_CACHED_CELLS)
    )
  };
  writeDeviceCache(cache);
  return { fetchedAt: body.fetchedAt || null, deals: [...community, ...chain] };
}

/**
 * Fetches chain + community deals. Returns cached deals at once when this
 * device has them (then refreshes in the background and calls `onUpdate`
 * if anything changed). Returns [] when the crawler is unavailable.
 */
export async function loadCrawledDeals({ latitude, longitude, getIdToken, onUpdate, timeoutMs = 60000 }) {
  if (!getExploreApiBase() || typeof getIdToken !== 'function') return [];
  const cellKey = getCellKey(latitude, longitude);
  const cached = readDeviceCache().deals;

  if (cached && Array.isArray(cached.chain) && Date.now() - (cached.savedAt || 0) < DEVICE_DEALS_MAX_AGE_MS) {
    const cachedDeals = [...(cached.community?.[cellKey] || []), ...cached.chain];
    const signature = (list) => list.map((d) => d.id).join('|');
    fetchDealsFromCrawler({ latitude, longitude, getIdToken, timeoutMs })
      .then(({ fetchedAt, deals }) => {
        const changed = fetchedAt !== cached.fetchedAt || signature(deals) !== signature(cachedDeals);
        if (changed && typeof onUpdate === 'function') onUpdate(withStatus(deals));
      })
      .catch(() => {});
    return withStatus(cachedDeals);
  }

  try {
    const { deals } = await fetchDealsFromCrawler({ latitude, longitude, getIdToken, timeoutMs });
    return withStatus(deals);
  } catch (err) {
    console.warn('[Explore] Deals unavailable:', err?.message || err);
    return [];
  }
}

/** Same rules as the server: Malaysia calendar day, "expiring soon" = 3 days. */
export function computeDealStatus(expiryDate, now = new Date()) {
  if (!expiryDate) return 'active';
  const todayMy = new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  if (expiryDate < todayMy) return 'expired';
  const daysLeft = (Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${todayMy}T00:00:00Z`)) / 86400000;
  return daysLeft <= 3 ? 'expiring_soon' : 'active';
}

export function formatDealExpiry(deal) {
  if (deal.expiryCountdown) return deal.expiryCountdown;
  if (!deal.expiryDate) return 'Ongoing';
  const label = new Date(`${deal.expiryDate}T00:00:00`).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  return deal.status === 'expired' ? `Ended ${label}` : `Until ${label}`;
}

const normalizeName = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** True when a deal is linked to this place (directly or as a chain outlet). */
export function dealAppliesToPlace(deal, place) {
  if (!deal || !place) return false;
  if (deal.cafeId && deal.cafeId === place.id) return true;
  return Array.isArray(deal.cafeIds) && deal.cafeIds.includes(place.id);
}

/**
 * Links chain deals to matching nearby outlets (by OSM name or brand tag) and
 * sorts deals with a nearby outlet first.
 */
export function attachDealsToPlaces(deals = [], places = [], origin = null) {
  const lat = origin?.latitude;
  const lon = origin?.longitude;

  const linked = deals.map((deal) => {
    if (deal.scope !== 'chain' || !Array.isArray(deal.brandKeys)) return deal;
    const keys = deal.brandKeys.map(normalizeName).filter(Boolean);
    const outlets = places
      .filter((p) => {
        const name = normalizeName(p.name);
        const brand = normalizeName(p.brand);
        return keys.some((k) => name.includes(k) || (brand && brand.includes(k)));
      })
      .map((p) => ({ place: p, km: lat != null ? calculateDistanceKm(lat, lon, p.latitude, p.longitude) : p.distanceKm ?? 0 }))
      .sort((a, b) => a.km - b.km);

    const nearest = outlets[0] || null;
    return {
      ...deal,
      cafeIds: outlets.map((o) => o.place.id),
      cafeId: nearest ? nearest.place.id : null,
      cafeName: nearest ? nearest.place.name : deal.brand,
      nearestOutletKm: nearest ? nearest.km : null
    };
  });

  const rank = (d) => (d.cafeId ? 0 : 1);
  return linked.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.nearestOutletKm != null && b.nearestOutletKm != null && a.nearestOutletKm !== b.nearestOutletKm) {
      return a.nearestOutletKm - b.nearestOutletKm;
    }
    return (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999');
  });
}

/**
 * Validates a community deal suggestion. Returns an error message or null.
 * Mirrors the dealSubmissions rules in firestore.rules.
 */
export function validateDealSuggestion(form, today = new Date()) {
  const title = (form.title || '').trim();
  const discountValue = (form.discountValue || '').trim();
  const terms = (form.terms || '').trim();
  const code = (form.code || '').trim();
  const sourceUrl = (form.sourceUrl || '').trim();
  const expiryDate = (form.expiryDate || '').trim();

  if (title.length < 3 || title.length > 100) return 'Deal title must be 3–100 characters.';
  if (discountValue.length < 1 || discountValue.length > 40) return 'Describe the discount in up to 40 characters (e.g. "20% OFF").';
  if (terms.length > 600) return 'Terms must be 600 characters or fewer.';
  if (code.length > 30) return 'Promo code must be 30 characters or fewer.';
  if (sourceUrl && (!/^https:\/\//i.test(sourceUrl) || sourceUrl.length > 300)) return 'Source link must start with https:// (max 300 characters).';
  if (expiryDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return 'Pick a valid end date.';
    if (expiryDate < today.toISOString().slice(0, 10)) return 'The end date is already in the past.';
  }
  return null;
}

/** Saves a suggestion as "pending". It appears in Explore only after approval. */
export async function submitDealSuggestion({ userId, place, form }) {
  if (!db) throw new Error('Firebase is not configured.');
  if (!userId) throw new Error('Please sign in to suggest a deal.');
  const error = validateDealSuggestion(form);
  if (error) throw new Error(error);

  const latitude = Number(place.latitude);
  const longitude = Number(place.longitude);
  return addDoc(collection(db, 'dealSubmissions'), {
    submittedBy: userId,
    status: 'pending',
    placeId: String(place.id).slice(0, 80),
    placeName: String(place.name).slice(0, 120),
    latitude,
    longitude,
    cellKey: getCellKey(latitude, longitude),
    title: form.title.trim(),
    discountValue: form.discountValue.trim(),
    terms: (form.terms || '').trim(),
    code: (form.code || '').trim() || null,
    sourceUrl: (form.sourceUrl || '').trim() || null,
    expiryDate: (form.expiryDate || '').trim() || null,
    createdAt: new Date().toISOString()
  });
}
