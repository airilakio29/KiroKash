/**
 * KampusKash Explore — on-demand crawler (separate "explore" functions codebase).
 *
 * No scheduler, so idle areas cost nothing.
 * Places: OpenStreetMap/Overpass, cached per ~3 km grid cell for 30 days.
 * Deals: chain promotion pages (robots.txt respected), cached for 24 hours,
 * plus community deal suggestions approved in Firestore (dealSubmissions).
 *
 * Deploy: npx firebase deploy --only functions:explore --project kampuskash-82b7c
 */

import { onRequest } from 'firebase-functions/v2/https';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { handleExplorePlaces, handleExploreDeals } from './src/exploreHandlers.js';
import { createFirestoreStore } from './src/crawlCache.js';

let deps = null;
function getExploreDeps() {
  if (deps) return deps;
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  deps = {
    store: createFirestoreStore(db, 'exploreCache'),
    verifyIdToken: (token) => getAuth().verifyIdToken(token),
    listApprovedSubmissions: async (cellKeys) => {
      const snap = await db
        .collection('dealSubmissions')
        .where('status', '==', 'approved')
        .where('cellKey', 'in', cellKeys.slice(0, 30))
        .limit(100)
        .get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    }
  };
  return deps;
}

const options = {
  cors: true,
  region: 'asia-southeast1',
  memory: '256MiB',
  timeoutSeconds: 150,
  maxInstances: 3,
  concurrency: 40
};

export const explorePlaces = onRequest(options, async (req, res) => {
  await handleExplorePlaces(req, res, getExploreDeps());
});

export const exploreDeals = onRequest(options, async (req, res) => {
  await handleExploreDeals(req, res, getExploreDeps());
});
