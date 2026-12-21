/**
 * HTTP handlers for the Explore crawler endpoints.
 *
 *   GET explorePlaces?lat=..&lon=..  -> cached OSM places for the grid cell
 *   GET exploreDeals?lat=..&lon=..   -> chain promotions + approved community deals
 *
 * Both require a Firebase ID token (Authorization: Bearer <token>).
 * Dependencies are injected so the handlers can be tested without Firebase.
 */

import {
  isValidCoordinate,
  getCellKey,
  getCellCenter,
  getCellCrawlBox,
  getNeighbourCellKeys
} from './geoCell.js';
import { crawlPlaces } from './placesCrawler.js';
import { crawlAllDealSources, DEAL_SOURCES } from './dealSources.js';
import { createPoliteFetcher } from './politeFetch.js';
import { getOrRefresh } from './crawlCache.js';
import { computeDealStatus, detectDiscount } from './dealParsing.js';

export const PLACES_TTL_MS = 30 * 24 * 3600 * 1000; // OSM data changes slowly
export const DEALS_TTL_MS = 20 * 3600 * 1000; // scheduled job: refresh if older than 20 h
export const DEALS_INLINE_TTL_MS = 50 * 3600 * 1000; // user request: crawl only if the job stopped
export const DEFAULT_EXPLORE_PAGE_SIZE = 15;
export const MAX_EXPLORE_PAGE_SIZE = 50;
const DEALS_CACHE_KEY = 'deals_chains';

export function readPaginationParams(req) {
  const rawLimit = req.query?.limit;
  const rawOffset = req.query?.offset;
  const rawSince = typeof req.query?.since === 'string' ? req.query.since.trim() : '';
  const hasExplicitLimit = rawLimit !== undefined && rawLimit !== null && rawLimit !== '';
  const parsedLimit = hasExplicitLimit ? Number(rawLimit) : DEFAULT_EXPLORE_PAGE_SIZE;
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(MAX_EXPLORE_PAGE_SIZE, Math.max(1, Math.floor(parsedLimit)))
    : DEFAULT_EXPLORE_PAGE_SIZE;
  const parsedOffset = Number(rawOffset);
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? Math.floor(parsedOffset) : 0;
  let sinceMs = NaN;
  if (rawSince) {
    sinceMs = /^\d+$/.test(rawSince) ? Number(rawSince) : Date.parse(rawSince);
  }
  return {
    limit,
    offset,
    since: Number.isFinite(sinceMs) ? rawSince : null,
    sinceMs: Number.isFinite(sinceMs) ? sinceMs : null
  };
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map();

export function checkExploreRateLimit(uid, now = Date.now()) {
  const bucket = rateBuckets.get(uid) || [];
  const recent = bucket.filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(uid, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(uid, recent);
  if (rateBuckets.size > 5000) rateBuckets.clear();
  return true;
}

async function authenticate(req, res, deps) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in required.' });
    return null;
  }
  try {
    const decoded = await deps.verifyIdToken(header.slice(7).trim());
    if (!decoded?.uid) throw new Error('No uid');
    if (!checkExploreRateLimit(decoded.uid)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      return null;
    }
    return decoded;
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in token.' });
    return null;
  }
}

function readCoordinates(req) {
  const lat = Number(req.query?.lat);
  const lon = Number(req.query?.lon);
  return isValidCoordinate(lat, lon) ? { lat, lon } : null;
}

function guardMethod(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return false;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Use GET.' });
    return false;
  }
  return true;
}

const ALLOWED_PLACE_AMENITIES = new Set(['cafe', 'restaurant', 'fast_food', 'food_court']);
const EXCLUDED_PLACE_SHOPS = new Set([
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
const EXCLUDED_CUISINE_ONLY_RE = /^(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya)(;(\s)*(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya))*$/i;
const EXCLUDED_DEAL_CATEGORY_RE = /\b(convenience|supermarket|hypermarket|grocer|groceries|minimart|dessert|desserts|ice[\s_-]*cream|gelato|bakery|pastry|confectionery)\b/i;

export function isAllowedCrawledElement(el) {
  if (!el || typeof el !== 'object' || !el.tags) return false;
  const shop = String(el.tags.shop || '').toLowerCase();
  const amenity = String(el.tags.amenity || '').toLowerCase();
  const cuisine = String(el.tags.cuisine || '').trim().toLowerCase();
  if (EXCLUDED_PLACE_SHOPS.has(shop)) return false;
  if (cuisine && EXCLUDED_CUISINE_ONLY_RE.test(cuisine)) return false;
  return ALLOWED_PLACE_AMENITIES.has(amenity);
}

export function isAllowedCommunitySubmission(data) {
  if (!data || typeof data !== 'object') return false;
  const cat = String(data.category || data.placeCategory || '');
  if (cat && EXCLUDED_DEAL_CATEGORY_RE.test(cat)) return false;
  return true;
}

export async function handleExplorePlaces(req, res, deps) {
  try {
    if (!guardMethod(req, res)) return;
    if (!(await authenticate(req, res, deps))) return;
    const coords = readCoordinates(req);
    if (!coords) {
      res.status(400).json({ error: 'Valid lat and lon query parameters are required.' });
      return;
    }

    const { cellKey, center, box, result } = await getCellPlaces(coords.lat, coords.lon, deps);

    if (!result.data) {
      // Another request is crawling this cell right now.
      res.status(202).json({ cellKey, state: 'busy', elements: [] });
      return;
    }

    const rawElements = Array.isArray(result.data.elements) ? result.data.elements : [];
    const safeElements = rawElements.filter(isAllowedCrawledElement);
    const { limit, offset, sinceMs } = readPaginationParams(req);
    const fetchedAtMs = Number(result.data.fetchedAt || 0);
    const fetchedAtIso = new Date(fetchedAtMs).toISOString();
    const totalCount = safeElements.length;

    // Conditional delta check: if client already has this snapshot for page 0, skip re-sending payload
    if (offset === 0 && sinceMs !== null && fetchedAtMs > 0 && fetchedAtMs <= sinceMs) {
      res.set?.('Cache-Control', 'private, max-age=600');
      res.status(200).json({
        cellKey,
        center,
        box,
        fetchedAt: fetchedAtIso,
        state: 'not_modified',
        notModified: true,
        source: result.data.source || 'overpass',
        totalCount,
        offset: 0,
        limit,
        hasMore: totalCount > limit,
        elements: []
      });
      return;
    }

    const pagedElements = safeElements.slice(offset, offset + limit);
    const hasMore = offset + pagedElements.length < totalCount;

    res.set?.('Cache-Control', 'private, max-age=600');
    res.status(200).json({
      cellKey,
      center,
      box,
      fetchedAt: fetchedAtIso,
      state: result.state,
      notModified: false,
      source: result.data.source || 'overpass',
      totalCount,
      offset,
      limit,
      hasMore,
      nextOffset: hasMore ? offset + pagedElements.length : null,
      elements: pagedElements
    });
  } catch (err) {
    console.error('[explorePlaces] failed', err);
    res.status(502).json({ error: 'Could not crawl places for this area right now.' });
  }
}

/** Cached places for the cell containing (lat, lon); crawls when missing or stale. */
export async function getCellPlaces(lat, lon, deps, { ttlMs = PLACES_TTL_MS } = {}) {
  const cellKey = getCellKey(lat, lon);
  const center = getCellCenter(lat, lon);
  const box = getCellCrawlBox(lat, lon);
  const result = await getOrRefresh({
    store: deps.store,
    key: `places_${cellKey}`,
    ttlMs,
    leaseMs: 150_000,
    now: deps.now,
    fetcher: async () => {
      const { elements, endpoint } = await crawlPlaces({
        latitude: center.latitude,
        longitude: center.longitude,
        box,
        geoapifyKey: deps.geoapifyKey ? deps.geoapifyKey() : null,
        fetchImpl: deps.fetchImpl
      });
      return { cellKey, center, box, elements, source: endpoint === 'geoapify' ? 'geoapify' : 'overpass' };
    }
  });
  return { cellKey, center, box, result };
}

/** Crawls the chain-restaurant deal sources and stores the result. */
export async function refreshDeals(deps, { ttlMs = DEALS_TTL_MS } = {}) {
  const nowDate = new Date(deps.now ? deps.now() : Date.now());
  return getOrRefresh({
    store: deps.store,
    key: DEALS_CACHE_KEY,
    ttlMs,
    leaseMs: 5 * 60_000,
    now: deps.now,
    fetcher: async (previous) => {
      const http = deps.createHttp ? deps.createHttp() : createPoliteFetcher({ fetchImpl: deps.fetchImpl });
      return crawlAllDealSources({ http, sources: deps.dealSources || DEAL_SOURCES, previous, now: nowDate });
    }
  });
}

/**
 * Scheduled pre-crawl of popular student areas. Refreshes cells that are
 * missing or older than `refreshAfterMs`, stalest first, until the time budget
 * runs out; the next run continues where this one stopped.
 */
export async function prewarmPlaces(deps, areas, {
  budgetMs = 420_000,
  refreshAfterMs = PLACES_TTL_MS - 5 * 24 * 3600 * 1000,
  pauseMs = 2000
} = {}) {
  const started = Date.now();
  const now = deps.now ? deps.now() : Date.now();
  const byCell = new Map();
  for (const area of areas) {
    const key = getCellKey(area.latitude, area.longitude);
    if (!byCell.has(key)) byCell.set(key, area);
  }

  const queue = [];
  for (const [key, area] of byCell) {
    const doc = await deps.store.get(`places_${key}`);
    const age = doc && typeof doc.fetchedAt === 'number' ? now - doc.fetchedAt : Infinity;
    if (age >= refreshAfterMs) queue.push({ key, area, age });
  }
  queue.sort((a, b) => b.age - a.age);

  const report = { candidates: byCell.size, stale: queue.length, refreshed: [], failed: [], skipped: 0 };
  for (const item of queue) {
    if (Date.now() - started > budgetMs) {
      report.skipped = queue.length - report.refreshed.length - report.failed.length;
      break;
    }
    try {
      const { result } = await getCellPlaces(item.area.latitude, item.area.longitude, deps, { ttlMs: refreshAfterMs });
      const count = result.data?.elements?.length ?? 0;
      if (result.state === 'refreshed') report.refreshed.push(`${item.area.name} (${count})`);
      else report.failed.push(`${item.area.name}: ${result.state}`);
    } catch (err) {
      report.failed.push(`${item.area.name}: ${err.message}`);
    }
    if (pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return report;
}

export function toCommunityDeal(id, data, now = new Date()) {
  const detected = detectDiscount(data.title || '', data.terms || '');
  return {
    id: `community-${id}`,
    source: 'community',
    sourceName: 'Suggested by a KampusKash user',
    sourceUrl: typeof data.sourceUrl === 'string' && /^https:\/\//i.test(data.sourceUrl) ? data.sourceUrl : null,
    scope: 'place',
    cafeId: data.placeId,
    cafeName: data.placeName,
    title: data.title,
    description: data.terms || '',
    terms: data.terms || '',
    imageUrl: null,
    discountType: detected.discountType,
    discountValue: data.discountValue || detected.discountValue,
    minSpend: null,
    code: data.code || null,
    startDate: null,
    expiryDate: data.expiryDate || null,
    status: computeDealStatus(data.expiryDate || null, now)
  };
}

export async function handleExploreDeals(req, res, deps) {
  try {
    if (!guardMethod(req, res)) return;
    if (!(await authenticate(req, res, deps))) return;
    const coords = readCoordinates(req);
    const nowDate = new Date(deps.now ? deps.now() : Date.now());

    let chain = { deals: [], sources: [], fetchedAt: null, state: 'none' };
    try {
      // The daily scheduled job keeps deals fresh, so users only wait for a
      // crawl when there is no copy at all or the job has missed 2+ days.
      const result = await refreshDeals(deps, { ttlMs: DEALS_INLINE_TTL_MS });
      if (result.data) {
        chain = {
          deals: result.data.deals || [],
          sources: result.data.sources || [],
          fetchedAt: new Date(result.data.fetchedAt).toISOString(),
          state: result.state
        };
      } else {
        chain.state = result.state;
      }
    } catch (err) {
      console.error('[exploreDeals] chain crawl failed', err);
      chain.state = 'error';
    }

    const { limit, offset, since, sinceMs } = readPaginationParams(req);
    const allDeals = chain.deals
      .map((d) => ({ ...d, status: computeDealStatus(d.expiryDate, nowDate) }))
      .filter((d) => d.status !== 'expired');

    let communityDeals = [];
    if (coords && deps.listApprovedSubmissions) {
      try {
        const rows = await deps.listApprovedSubmissions(
          getNeighbourCellKeys(coords.lat, coords.lon),
          { limit, offset, since }
        );
        communityDeals = rows
          .filter(({ data }) => isAllowedCommunitySubmission(data))
          .map(({ id, data }) => toCommunityDeal(id, data, nowDate))
          .filter((d) => d.status !== 'expired' && d.cafeId && d.title);
      } catch (err) {
        console.error('[exploreDeals] community deals failed', err);
      }
    }

    const chainFetchedMs = chain.fetchedAt ? Date.parse(chain.fetchedAt) : NaN;
    if (
      offset === 0 &&
      sinceMs !== null &&
      Number.isFinite(chainFetchedMs) &&
      chainFetchedMs <= sinceMs &&
      communityDeals.length === 0
    ) {
      res.set?.('Cache-Control', 'private, max-age=600');
      res.status(200).json({
        fetchedAt: chain.fetchedAt,
        state: 'not_modified',
        notModified: true,
        totalDeals: allDeals.length,
        offset: 0,
        limit,
        hasMore: allDeals.length > limit,
        deals: [],
        communityDeals: [],
        sources: chain.sources.map(({ id, ok, count, lastSuccessAt }) => ({ id, ok, count, lastSuccessAt }))
      });
      return;
    }

    const pagedDeals = allDeals.slice(offset, offset + limit);
    const hasMore = offset + pagedDeals.length < allDeals.length || communityDeals.length >= limit;

    res.set?.('Cache-Control', 'private, max-age=600');
    res.status(200).json({
      fetchedAt: chain.fetchedAt,
      state: chain.state,
      notModified: false,
      totalDeals: allDeals.length,
      offset,
      limit,
      hasMore,
      nextOffset: hasMore ? offset + limit : null,
      deals: pagedDeals,
      communityDeals,
      sources: chain.sources.map(({ id, ok, count, lastSuccessAt }) => ({ id, ok, count, lastSuccessAt }))
    });
  } catch (err) {
    console.error('[exploreDeals] failed', err);
    res.status(502).json({ error: 'Could not load deals right now.' });
  }
}
