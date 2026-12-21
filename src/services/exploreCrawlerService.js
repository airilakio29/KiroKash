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
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  const explicitBase = env.VITE_EXPLORE_API_BASE || procEnv.VITE_EXPLORE_API_BASE;
  if (explicitBase) return String(explicitBase).replace(/\/$/, '');
  const projectId = env.VITE_FIREBASE_PROJECT_ID || procEnv.VITE_FIREBASE_PROJECT_ID;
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

export const EXPLORE_PAGE_SIZE = 15;
const SESSION_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes within the active session
const sessionPlacesCache = new Map(); // cellKey -> { places, elements, fetchedAt, dataSource, totalCount, hasMore, nextOffset, syncedAt }
const sessionDealsCache = new Map(); // cellKey -> { deals, chain, community, fetchedAt, totalDeals, hasMore, nextOffset, syncedAt }

export function clearExploreSessionCache() {
  sessionPlacesCache.clear();
  sessionDealsCache.clear();
}

/**
 * GETs a crawler endpoint with optional pagination (limit, offset) and delta (since) params.
 * While another request is already crawling the same area (state "busy"), polls every few seconds
 * until data is ready or time runs out.
 */
async function getFromCrawler(path, { latitude, longitude, getIdToken, timeoutMs, pollMs = 4000, limit, offset, since }) {
  const base = getExploreApiBase();
  if (!base || typeof getIdToken !== 'function') throw new Error('Crawler API not configured');
  const token = await getIdToken();
  const params = new URLSearchParams({
    lat: latitude.toFixed(5),
    lon: longitude.toFixed(5)
  });
  if (Number.isFinite(limit) && limit > 0) params.set('limit', String(Math.floor(limit)));
  if (Number.isFinite(offset) && offset > 0) params.set('offset', String(Math.floor(offset)));
  if (since) params.set('since', String(since));
  const url = `${base}/${path}?${params.toString()}`;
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

function mergeUniqueById(existing = [], incoming = []) {
  const map = new Map();
  for (const item of existing) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (item && item.id) map.set(item.id, item);
  }
  return Array.from(map.values());
}

async function fetchPlacesFromCrawler({
  latitude,
  longitude,
  getIdToken,
  timeoutMs,
  limit = EXPLORE_PAGE_SIZE,
  offset = 0,
  since = null
}) {
  const { status, body } = await getFromCrawler('explorePlaces', {
    latitude,
    longitude,
    getIdToken,
    timeoutMs,
    limit,
    offset,
    since
  });
  if (status !== 200) {
    throw new Error(`Crawler places unavailable (HTTP ${status}${body.state ? `, ${body.state}` : ''})`);
  }
  const cellKey = body.cellKey || getCellKey(latitude, longitude);
  if (body.notModified) {
    return {
      notModified: true,
      cellKey,
      fetchedAt: body.fetchedAt || since || null,
      dataSource: body.source || 'overpass',
      totalCount: Number(body.totalCount || 0),
      hasMore: Boolean(body.hasMore),
      nextOffset: body.nextOffset ?? null,
      elements: [],
      places: []
    };
  }
  if (!Array.isArray(body.elements) || (offset === 0 && body.elements.length === 0)) {
    throw new Error(`Crawler places unavailable (HTTP ${status}${body.state ? `, ${body.state}` : ''})`);
  }
  const dataSource = body.source || 'overpass';
  const fetchedAt = body.fetchedAt || null;
  const places = toPlaces(body.elements, dataSource, latitude, longitude);
  const totalCount = Number.isFinite(body.totalCount) ? body.totalCount : offset + body.elements.length;
  const hasMore = typeof body.hasMore === 'boolean' ? body.hasMore : (offset + body.elements.length < totalCount);
  const nextOffset = hasMore ? (body.nextOffset ?? offset + body.elements.length) : null;

  const prevCached = readDeviceCache().places[cellKey];
  const mergedElements = offset > 0 && Array.isArray(prevCached?.elements)
    ? mergeUniqueById(
        prevCached.elements.map((e) => ({ ...e, id: e.id })),
        body.elements
      )
    : body.elements;

  const entry = {
    fetchedAt,
    dataSource,
    totalCount,
    hasMore,
    nextOffset,
    elements: mergedElements
  };
  saveCellToDevice(cellKey, entry);
  return { notModified: false, cellKey, entry, places, totalCount, hasMore, nextOffset };
}

/**
 * Paginated, session-cached loader for crawled places.
 * - Within the active session, revisits return cached pages with ZERO network / Firestore reads.
 * - First visit with an existing device cache renders immediately and sends one conditional
 *   `?since=<fetchedAt>&limit=15` check; unchanged data returns `notModified: true` (no refetch).
 * - Subsequent pages (`offset > 0`) fetch only the next `limit` (15) places.
 */
export async function loadCrawledPlacesPage({
  latitude,
  longitude,
  getIdToken,
  onUpdate,
  limit = EXPLORE_PAGE_SIZE,
  offset = 0,
  forceRefresh = false,
  crawlerTimeoutMs = 90000,
  directFallbackAfterMs = 8000
}) {
  const cellKey = getCellKey(latitude, longitude);
  const now = Date.now();
  const sessionEntry = sessionPlacesCache.get(cellKey);

  // 1. Session cache hit for initial page: 0 network calls & 0 Firestore reads on revisit
  if (
    offset === 0 &&
    !forceRefresh &&
    sessionEntry &&
    sessionEntry.places.length > 0 &&
    now - sessionEntry.syncedAt < SESSION_CACHE_TTL_MS
  ) {
    return {
      places: sessionEntry.places,
      totalCount: sessionEntry.totalCount,
      hasMore: sessionEntry.hasMore,
      nextOffset: sessionEntry.nextOffset,
      fromCache: true
    };
  }

  // 2. Loading next page (offset > 0)
  if (offset > 0) {
    if (sessionEntry && sessionEntry.places.length > offset && !forceRefresh) {
      return {
        places: sessionEntry.places,
        totalCount: sessionEntry.totalCount,
        hasMore: sessionEntry.hasMore,
        nextOffset: sessionEntry.nextOffset,
        fromCache: true
      };
    }
    try {
      const page = await fetchPlacesFromCrawler({
        latitude,
        longitude,
        getIdToken,
        timeoutMs: crawlerTimeoutMs,
        limit,
        offset
      });
      const mergedPlaces = mergeUniqueById(sessionEntry?.places || [], page.places);
      const updated = {
        places: mergedPlaces,
        fetchedAt: page.entry?.fetchedAt || sessionEntry?.fetchedAt || null,
        dataSource: page.entry?.dataSource || sessionEntry?.dataSource || 'overpass',
        totalCount: Math.max(page.totalCount || 0, mergedPlaces.length),
        hasMore: page.hasMore,
        nextOffset: page.nextOffset,
        syncedAt: Date.now()
      };
      sessionPlacesCache.set(cellKey, updated);
      return {
        places: updated.places,
        totalCount: updated.totalCount,
        hasMore: updated.hasMore,
        nextOffset: updated.nextOffset,
        fromCache: false
      };
    } catch {
      return {
        places: sessionEntry?.places || [],
        totalCount: sessionEntry?.totalCount || sessionEntry?.places?.length || 0,
        hasMore: false,
        nextOffset: null,
        fromCache: true
      };
    }
  }

  // 3. Persistent device cache hit (new session): serve immediately, conditionally check `?since=` once per session
  const cached = !forceRefresh ? readDeviceCache().places[cellKey] : null;
  if (
    cached &&
    Array.isArray(cached.elements) &&
    cached.elements.length > 0 &&
    now - (cached.savedAt || 0) < DEVICE_PLACES_MAX_AGE_MS
  ) {
    const cachedPlaces = toPlaces(cached.elements, cached.dataSource, latitude, longitude);
    const initialTotal = Number.isFinite(cached.totalCount) ? cached.totalCount : cachedPlaces.length;
    const initialHasMore = typeof cached.hasMore === 'boolean' ? cached.hasMore : false;
    const initialNextOffset = initialHasMore ? (cached.nextOffset ?? cachedPlaces.length) : null;
    const seededSession = {
      places: cachedPlaces,
      fetchedAt: cached.fetchedAt || null,
      dataSource: cached.dataSource || 'overpass',
      totalCount: initialTotal,
      hasMore: initialHasMore,
      nextOffset: initialNextOffset,
      syncedAt: now
    };
    sessionPlacesCache.set(cellKey, seededSession);

    // Check once per session whether server has newer data than cached.fetchedAt
    if (getExploreApiBase() && typeof getIdToken === 'function') {
      fetchPlacesFromCrawler({
        latitude,
        longitude,
        getIdToken,
        timeoutMs: crawlerTimeoutMs,
        limit,
        offset: 0,
        since: cached.fetchedAt || null
      })
        .then((res) => {
          if (res.notModified) {
            const current = sessionPlacesCache.get(cellKey);
            if (current) {
              current.syncedAt = Date.now();
              current.totalCount = Math.max(current.totalCount, res.totalCount || 0);
            }
            return;
          }
          if (res.entry?.fetchedAt !== cached.fetchedAt && res.places.length > 0) {
            const updated = {
              places: res.places,
              fetchedAt: res.entry.fetchedAt,
              dataSource: res.entry.dataSource,
              totalCount: res.totalCount,
              hasMore: res.hasMore,
              nextOffset: res.nextOffset,
              syncedAt: Date.now()
            };
            sessionPlacesCache.set(cellKey, updated);
            if (typeof onUpdate === 'function') {
              onUpdate(updated.places, {
                totalCount: updated.totalCount,
                hasMore: updated.hasMore,
                nextOffset: updated.nextOffset
              });
            }
          }
        })
        .catch(() => {});
    }

    return {
      places: cachedPlaces,
      totalCount: initialTotal,
      hasMore: initialHasMore,
      nextOffset: initialNextOffset,
      fromCache: true
    };
  }

  // 4. Cold fetch (first visit for this area): request only page 1 (`limit` items)
  let crawlerSucceeded = false;
  const crawler = fetchPlacesFromCrawler({
    latitude,
    longitude,
    getIdToken,
    timeoutMs: crawlerTimeoutMs,
    limit,
    offset: 0
  }).then((res) => {
    crawlerSucceeded = true;
    const entry = {
      places: res.places,
      fetchedAt: res.entry?.fetchedAt || null,
      dataSource: res.entry?.dataSource || 'overpass',
      totalCount: res.totalCount,
      hasMore: res.hasMore,
      nextOffset: res.nextOffset,
      syncedAt: Date.now()
    };
    sessionPlacesCache.set(cellKey, entry);
    return {
      places: entry.places,
      totalCount: entry.totalCount,
      hasMore: entry.hasMore,
      nextOffset: entry.nextOffset,
      fromCache: false
    };
  });

  const direct = (async () => {
    await Promise.race([sleep(directFallbackAfterMs), crawler.catch(() => {})]);
    if (crawlerSucceeded) throw new Error('Crawler already answered');
    const places = await fetchRealNearbyBusinesses({ latitude, longitude, allowRegionalFallback: false });
    if (!places.length) throw new Error('No places from direct Overpass');
    const entry = {
      places,
      fetchedAt: new Date().toISOString(),
      dataSource: 'overpass',
      totalCount: places.length,
      hasMore: false,
      nextOffset: null,
      syncedAt: Date.now()
    };
    sessionPlacesCache.set(cellKey, entry);
    return {
      places,
      totalCount: places.length,
      hasMore: false,
      nextOffset: null,
      fromCache: false
    };
  })();

  try {
    return await Promise.any([crawler, direct]);
  } catch {
    return { places: [], totalCount: 0, hasMore: false, nextOffset: null, fromCache: false };
  }
}

/**
 * Backward-compatible helper returning an array of places using the session cache & pagination.
 */
export async function loadCrawledPlaces(options) {
  const result = await loadCrawledPlacesPage(options);
  return result.places;
}

const withStatus = (deals) =>
  deals
    .map((d) => ({ ...d, status: computeDealStatus(d.expiryDate) }))
    .filter((d) => d.status !== 'expired');

async function fetchDealsFromCrawler({
  latitude,
  longitude,
  getIdToken,
  timeoutMs,
  limit = EXPLORE_PAGE_SIZE,
  offset = 0,
  since = null
}) {
  const { status, body } = await getFromCrawler('exploreDeals', {
    latitude,
    longitude,
    getIdToken,
    timeoutMs,
    limit,
    offset,
    since
  });
  if (status !== 200) throw new Error(`Deals unavailable (HTTP ${status})`);
  if (body.notModified) {
    return {
      notModified: true,
      fetchedAt: body.fetchedAt || since || null,
      totalDeals: Number(body.totalDeals || 0),
      hasMore: Boolean(body.hasMore),
      nextOffset: body.nextOffset ?? null,
      deals: []
    };
  }
  const chain = Array.isArray(body.deals) ? body.deals : [];
  const community = Array.isArray(body.communityDeals) ? body.communityDeals : [];
  const cellKey = getCellKey(latitude, longitude);
  const totalDeals = Number.isFinite(body.totalDeals) ? body.totalDeals : offset + chain.length;
  const hasMore = typeof body.hasMore === 'boolean' ? body.hasMore : false;
  const nextOffset = hasMore ? (body.nextOffset ?? offset + limit) : null;

  const cache = readDeviceCache();
  const prevCommunity = cache.deals?.community || {};
  const mergedChain = offset > 0 && Array.isArray(cache.deals?.chain)
    ? mergeUniqueById(cache.deals.chain, chain)
    : chain;
  const mergedCommunity = offset > 0 && Array.isArray(prevCommunity[cellKey])
    ? mergeUniqueById(prevCommunity[cellKey], community)
    : community;

  cache.deals = {
    fetchedAt: body.fetchedAt || null,
    savedAt: Date.now(),
    totalDeals,
    hasMore,
    nextOffset,
    chain: mergedChain,
    // Community deals are per area; keep the few most recent areas.
    community: Object.fromEntries(
      [[cellKey, mergedCommunity], ...Object.entries(prevCommunity).filter(([k]) => k !== cellKey)].slice(0, MAX_CACHED_CELLS)
    )
  };
  writeDeviceCache(cache);
  return {
    notModified: false,
    fetchedAt: body.fetchedAt || null,
    totalDeals,
    hasMore,
    nextOffset,
    deals: mergeUniqueById(mergedCommunity, mergedChain)
  };
}

/**
 * Paginated, session-cached loader for chain + community deals.
 * Avoids refetching on every Explore visit within the active session.
 */
export async function loadCrawledDealsPage({
  latitude,
  longitude,
  getIdToken,
  onUpdate,
  limit = EXPLORE_PAGE_SIZE,
  offset = 0,
  forceRefresh = false,
  timeoutMs = 60000
}) {
  if (!getExploreApiBase() || typeof getIdToken !== 'function') {
    return { deals: [], totalDeals: 0, hasMore: false, nextOffset: null, fromCache: true };
  }
  const cellKey = getCellKey(latitude, longitude);
  const now = Date.now();
  const sessionEntry = sessionDealsCache.get(cellKey);

  // 1. Session cache hit for initial page: 0 network calls & 0 Firestore reads on revisit
  if (
    offset === 0 &&
    !forceRefresh &&
    sessionEntry &&
    now - sessionEntry.syncedAt < SESSION_CACHE_TTL_MS
  ) {
    return {
      deals: sessionEntry.deals,
      totalDeals: sessionEntry.totalDeals,
      hasMore: sessionEntry.hasMore,
      nextOffset: sessionEntry.nextOffset,
      fromCache: true
    };
  }

  // 2. Load next page (offset > 0)
  if (offset > 0) {
    try {
      const page = await fetchDealsFromCrawler({
        latitude,
        longitude,
        getIdToken,
        timeoutMs,
        limit,
        offset
      });
      const activeDeals = withStatus(mergeUniqueById(sessionEntry?.deals || [], page.deals));
      const updated = {
        deals: activeDeals,
        fetchedAt: page.fetchedAt || sessionEntry?.fetchedAt || null,
        totalDeals: Math.max(page.totalDeals || 0, activeDeals.length),
        hasMore: page.hasMore,
        nextOffset: page.nextOffset,
        syncedAt: Date.now()
      };
      sessionDealsCache.set(cellKey, updated);
      return {
        deals: updated.deals,
        totalDeals: updated.totalDeals,
        hasMore: updated.hasMore,
        nextOffset: updated.nextOffset,
        fromCache: false
      };
    } catch {
      return {
        deals: sessionEntry?.deals || [],
        totalDeals: sessionEntry?.totalDeals || 0,
        hasMore: false,
        nextOffset: null,
        fromCache: true
      };
    }
  }

  // 3. Persistent device cache hit (new session): serve immediately, conditionally check `?since=` once per session
  const cached = !forceRefresh ? readDeviceCache().deals : null;
  if (cached && Array.isArray(cached.chain) && now - (cached.savedAt || 0) < DEVICE_DEALS_MAX_AGE_MS) {
    const cachedDeals = withStatus([...(cached.community?.[cellKey] || []), ...cached.chain]);
    const seededSession = {
      deals: cachedDeals,
      fetchedAt: cached.fetchedAt || null,
      totalDeals: Number.isFinite(cached.totalDeals) ? cached.totalDeals : cachedDeals.length,
      hasMore: typeof cached.hasMore === 'boolean' ? cached.hasMore : false,
      nextOffset: cached.nextOffset ?? null,
      syncedAt: now
    };
    sessionDealsCache.set(cellKey, seededSession);

    const signature = (list) => list.map((d) => d.id).join('|');
    fetchDealsFromCrawler({
      latitude,
      longitude,
      getIdToken,
      timeoutMs,
      limit,
      offset: 0,
      since: cached.fetchedAt || null
    })
      .then((res) => {
        if (res.notModified) {
          const cur = sessionDealsCache.get(cellKey);
          if (cur) cur.syncedAt = Date.now();
          return;
        }
        const activeFresh = withStatus(res.deals);
        const changed = res.fetchedAt !== cached.fetchedAt || signature(activeFresh) !== signature(cachedDeals);
        const updated = {
          deals: activeFresh,
          fetchedAt: res.fetchedAt,
          totalDeals: res.totalDeals,
          hasMore: res.hasMore,
          nextOffset: res.nextOffset,
          syncedAt: Date.now()
        };
        sessionDealsCache.set(cellKey, updated);
        if (changed && typeof onUpdate === 'function') {
          onUpdate(activeFresh, {
            totalDeals: updated.totalDeals,
            hasMore: updated.hasMore,
            nextOffset: updated.nextOffset
          });
        }
      })
      .catch(() => {});

    return {
      deals: cachedDeals,
      totalDeals: seededSession.totalDeals,
      hasMore: seededSession.hasMore,
      nextOffset: seededSession.nextOffset,
      fromCache: true
    };
  }

  // 4. Cold fetch (page 1 only)
  try {
    const res = await fetchDealsFromCrawler({
      latitude,
      longitude,
      getIdToken,
      timeoutMs,
      limit,
      offset: 0
    });
    const activeDeals = withStatus(res.deals);
    const entry = {
      deals: activeDeals,
      fetchedAt: res.fetchedAt,
      totalDeals: res.totalDeals,
      hasMore: res.hasMore,
      nextOffset: res.nextOffset,
      syncedAt: Date.now()
    };
    sessionDealsCache.set(cellKey, entry);
    return {
      deals: entry.deals,
      totalDeals: entry.totalDeals,
      hasMore: entry.hasMore,
      nextOffset: entry.nextOffset,
      fromCache: false
    };
  } catch (err) {
    console.warn('[Explore] Deals unavailable:', err?.message || err);
    return { deals: [], totalDeals: 0, hasMore: false, nextOffset: null, fromCache: false };
  }
}

/**
 * Backward-compatible helper returning an array of deals using the session cache & pagination.
 */
export async function loadCrawledDeals(options) {
  const result = await loadCrawledDealsPage(options);
  return result.deals;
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
