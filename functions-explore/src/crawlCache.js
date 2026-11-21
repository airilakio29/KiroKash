/**
 * Read-through cache with a refresh lease, so an area or the deal list is
 * crawled at most once per TTL even when many users ask at the same time.
 *
 * There is no scheduler: crawling only happens when someone opens Explore and
 * the cached copy is older than the TTL. Idle areas cost nothing.
 */

export async function getOrRefresh({ store, key, ttlMs, leaseMs = 90_000, fetcher, now = () => Date.now() }) {
  const stored = await store.get(key);
  // A doc holding only a lease (from a failed first crawl) is not cached data.
  const cached = stored && typeof stored.fetchedAt === 'number' ? stored : null;
  const t = now();
  if (cached && t - cached.fetchedAt < ttlMs) {
    return { data: cached, state: 'fresh' };
  }

  const acquired = await store.acquireLease(key, t, leaseMs);
  if (!acquired) {
    return cached ? { data: cached, state: 'stale' } : { data: null, state: 'busy' };
  }

  try {
    const result = await fetcher(cached);
    const doc = { ...result, fetchedAt: t, lockUntil: 0 };
    await store.set(key, doc);
    return { data: doc, state: 'refreshed' };
  } catch (err) {
    await store.releaseLease(key).catch(() => {});
    if (cached) return { data: cached, state: 'stale', error: err?.message || String(err) };
    throw err;
  }
}

/** Firestore-backed store. Clients cannot read or write this collection. */
export function createFirestoreStore(db, collectionName = 'exploreCache') {
  const ref = (key) => db.collection(collectionName).doc(key);
  return {
    async get(key) {
      const snap = await ref(key).get();
      return snap.exists ? snap.data() : null;
    },
    async set(key, doc) {
      await ref(key).set(doc);
    },
    async acquireLease(key, t, leaseMs) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref(key));
        const lockUntil = snap.exists ? Number(snap.data().lockUntil || 0) : 0;
        if (lockUntil > t) return false;
        tx.set(ref(key), { lockUntil: t + leaseMs }, { merge: true });
        return true;
      });
    },
    async releaseLease(key) {
      await ref(key).set({ lockUntil: 0 }, { merge: true });
    }
  };
}

/** In-memory store for tests and local runs. */
export function createMemoryStore() {
  const docs = new Map();
  return {
    docs,
    async get(key) {
      return docs.has(key) ? structuredClone(docs.get(key)) : null;
    },
    async set(key, doc) {
      docs.set(key, structuredClone(doc));
    },
    async acquireLease(key, t, leaseMs) {
      const doc = docs.get(key) || {};
      if (Number(doc.lockUntil || 0) > t) return false;
      docs.set(key, { ...doc, lockUntil: t + leaseMs });
      return true;
    },
    async releaseLease(key) {
      const doc = docs.get(key);
      if (doc) docs.set(key, { ...doc, lockUntil: 0 });
    }
  };
}
