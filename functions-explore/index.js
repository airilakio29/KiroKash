/**
 * KampusKash Explore — crawler functions (separate "explore" functions codebase).
 *
 * Places: Geoapify Places API when GEOAPIFY_API_KEY is set (about 1 s), else
 *   OpenStreetMap/Overpass. Cached per ~3 km grid cell for 30 days.
 * Deals: chain promotion pages (robots.txt respected), refreshed daily by a
 *   scheduled job so users never wait for the crawl.
 * Popular campus areas are pre-crawled daily (only stale cells are refreshed).
 *
 * Deploy: npx firebase deploy --only functions:explore --project kampuskash-82b7c
 * Geoapify key: npx firebase functions:secrets:set GEOAPIFY_API_KEY --project kampuskash-82b7c
 *   (the value "unset" disables Geoapify; redeploy after changing it)
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { handleExplorePlaces, handleExploreDeals, refreshDeals, prewarmPlaces, DEALS_TTL_MS } from './src/exploreHandlers.js';
import { createFirestoreStore } from './src/crawlCache.js';
import { CAMPUS_AREAS } from './src/campusAreas.js';

const geoapifyApiKey = defineSecret('GEOAPIFY_API_KEY');

function readGeoapifyKey() {
  try {
    const value = String(geoapifyApiKey.value() || '').trim();
    return value.length >= 16 && value !== 'unset' ? value : null;
  } catch {
    return null;
  }
}

let deps = null;
const APPROVED_SUBMISSIONS_CACHE = new Map();
const APPROVED_SUBMISSIONS_TTL_MS = 5 * 60 * 1000;

function getExploreDeps() {
  if (deps) return deps;
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  deps = {
    store: createFirestoreStore(db, 'exploreCache'),
    geoapifyKey: readGeoapifyKey,
    verifyIdToken: (token) => getAuth().verifyIdToken(token),
    listApprovedSubmissions: async (cellKeys, { limit = 15, offset = 0, since = null } = {}) => {
      const safeCells = cellKeys.slice(0, 30);
      const safeLimit = Math.min(Math.max(1, Number(limit) || 15), 50);
      const safeOffset = Math.max(0, Number(offset) || 0);
      const cacheKey = `${[...safeCells].sort().join('|')}:${safeLimit}:${safeOffset}`;
      const cached = APPROVED_SUBMISSIONS_CACHE.get(cacheKey);
      if (cached && Date.now() - cached.savedAt < APPROVED_SUBMISSIONS_TTL_MS) {
        if (since) {
          return cached.rows.filter(({ data }) => {
            const ts = data?.updatedAt || data?.createdAt || '';
            return ts && ts > since;
          });
        }
        return cached.rows;
      }

      let q = db
        .collection('dealSubmissions')
        .where('status', '==', 'approved')
        .where('cellKey', 'in', safeCells);
      if (safeOffset > 0 && typeof q.offset === 'function') {
        q = q.offset(safeOffset);
      }
      const snap = await q.limit(safeLimit).get();
      const rows = snap.docs
        .map((d) => ({ id: d.id, data: d.data() }))
        .filter(({ data }) => !/\b(convenience|supermarket|grocer)\b/i.test(String(data?.category || data?.placeCategory || '')));

      if (APPROVED_SUBMISSIONS_CACHE.size > 100) APPROVED_SUBMISSIONS_CACHE.clear();
      APPROVED_SUBMISSIONS_CACHE.set(cacheKey, { rows, savedAt: Date.now() });

      if (since) {
        return rows.filter(({ data }) => {
          const ts = data?.updatedAt || data?.createdAt || '';
          return ts && ts > since;
        });
      }
      return rows;
    }
  };
  return deps;
}

const region = 'asia-southeast1';

const httpOptions = {
  cors: true,
  region,
  memory: '256MiB',
  timeoutSeconds: 150,
  maxInstances: 3,
  // One warm instance avoids a few seconds of cold start on the first visit
  // after a quiet period. This is the only part of Explore with a fixed
  // monthly cost; set to 0 to remove it.
  minInstances: 1,
  concurrency: 40,
  secrets: [geoapifyApiKey]
};

export const explorePlaces = onRequest(httpOptions, async (req, res) => {
  await handleExplorePlaces(req, res, getExploreDeps());
});

export const exploreDeals = onRequest({ ...httpOptions, secrets: [] }, async (req, res) => {
  await handleExploreDeals(req, res, getExploreDeps());
});

/** Daily deal refresh, so no user ever waits for the deal crawl. */
export const refreshExploreDeals = onSchedule(
  {
    schedule: 'every day 05:00',
    timeZone: 'Asia/Kuala_Lumpur',
    region,
    memory: '256MiB',
    timeoutSeconds: 300,
    retryCount: 1
  },
  async () => {
    const result = await refreshDeals(getExploreDeps(), { ttlMs: DEALS_TTL_MS });
    console.log(`[refreshExploreDeals] state=${result.state} deals=${result.data?.deals?.length ?? 0}`,
      JSON.stringify(result.data?.sources || []));
  }
);

/** Daily pre-crawl of popular campus areas; only missing/stale cells are fetched. */
export const prewarmExplorePlaces = onSchedule(
  {
    schedule: 'every day 04:00',
    timeZone: 'Asia/Kuala_Lumpur',
    region,
    memory: '256MiB',
    timeoutSeconds: 540,
    secrets: [geoapifyApiKey]
  },
  async () => {
    const report = await prewarmPlaces(getExploreDeps(), CAMPUS_AREAS, { budgetMs: 420_000 });
    console.log('[prewarmExplorePlaces]', JSON.stringify(report));
  }
);
