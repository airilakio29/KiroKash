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
export const DEALS_TTL_MS = 24 * 3600 * 1000; // promotions: re-crawl at most daily
const DEALS_CACHE_KEY = 'deals_chains';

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

export async function handleExplorePlaces(req, res, deps) {
  try {
    if (!guardMethod(req, res)) return;
    if (!(await authenticate(req, res, deps))) return;
    const coords = readCoordinates(req);
    if (!coords) {
      res.status(400).json({ error: 'Valid lat and lon query parameters are required.' });
      return;
    }

    const cellKey = getCellKey(coords.lat, coords.lon);
    const center = getCellCenter(coords.lat, coords.lon);
    const box = getCellCrawlBox(coords.lat, coords.lon);
    const result = await getOrRefresh({
      store: deps.store,
      key: `places_${cellKey}`,
      ttlMs: PLACES_TTL_MS,
      leaseMs: 150_000,
      now: deps.now,
      fetcher: async () => {
        const { elements } = await crawlPlaces({
          latitude: center.latitude,
          longitude: center.longitude,
          box,
          fetchImpl: deps.fetchImpl
        });
        return { cellKey, center, box, elements };
      }
    });

    if (!result.data) {
      // Another request is crawling this cell right now.
      res.status(202).json({ cellKey, state: 'busy', elements: [] });
      return;
    }

    res.set?.('Cache-Control', 'private, max-age=600');
    res.status(200).json({
      cellKey,
      center,
      box,
      fetchedAt: new Date(result.data.fetchedAt).toISOString(),
      state: result.state,
      elements: Array.isArray(result.data.elements) ? result.data.elements : []
    });
  } catch (err) {
    console.error('[explorePlaces] failed', err);
    res.status(502).json({ error: 'Could not crawl places for this area right now.' });
  }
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
      const result = await getOrRefresh({
        store: deps.store,
        key: DEALS_CACHE_KEY,
        ttlMs: DEALS_TTL_MS,
        leaseMs: 5 * 60_000,
        now: deps.now,
        fetcher: async (previous) => {
          const http = deps.createHttp ? deps.createHttp() : createPoliteFetcher({ fetchImpl: deps.fetchImpl });
          return crawlAllDealSources({ http, sources: deps.dealSources || DEAL_SOURCES, previous, now: nowDate });
        }
      });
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

    const deals = chain.deals
      .map((d) => ({ ...d, status: computeDealStatus(d.expiryDate, nowDate) }))
      .filter((d) => d.status !== 'expired');

    let communityDeals = [];
    if (coords && deps.listApprovedSubmissions) {
      try {
        const rows = await deps.listApprovedSubmissions(getNeighbourCellKeys(coords.lat, coords.lon));
        communityDeals = rows
          .map(({ id, data }) => toCommunityDeal(id, data, nowDate))
          .filter((d) => d.status !== 'expired' && d.cafeId && d.title);
      } catch (err) {
        console.error('[exploreDeals] community deals failed', err);
      }
    }

    res.set?.('Cache-Control', 'private, max-age=600');
    res.status(200).json({
      fetchedAt: chain.fetchedAt,
      state: chain.state,
      deals,
      communityDeals,
      sources: chain.sources.map(({ id, ok, count, lastSuccessAt }) => ({ id, ok, count, lastSuccessAt }))
    });
  } catch (err) {
    console.error('[exploreDeals] failed', err);
    res.status(502).json({ error: 'Could not load deals right now.' });
  }
}
