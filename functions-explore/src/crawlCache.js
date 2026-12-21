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

/** Firestore-backed store with short-lived per-instance memory cache. Clients cannot read or write this collection. */
export function createFirestoreStore(db, collectionName = 'exploreCache', { memoryTtlMs = 5 * 60 * 1000, maxMemoryEntries = 100 } = {}) {
  const ref = (key) => db.collection(collectionName).doc(key);
  const memoryCache = new Map();

  const remember = (key, value) => {
    if (memoryTtlMs <= 0) return;
    if (memoryCache.size >= maxMemoryEntries) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey !== undefined) memoryCache.delete(oldestKey);
    }
    memoryCache.set(key, { value, cachedAt: Date.now() });
  };

  return {
    async get(key) {
      if (memoryTtlMs > 0) {
        const hit = memoryCache.get(key);
        if (hit && Date.now() - hit.cachedAt < memoryTtlMs) {
          return hit.value;
        }
        if (hit) memoryCache.delete(key);
      }
      const snap = await ref(key).get();
      const data = snap.exists ? snap.data() : null;
      if (data && typeof data.fetchedAt === 'number') {
        remember(key, data);
      }
      return data;
    },
    async set(key, doc) {
      await ref(key).set(doc);
      if (doc && typeof doc.fetchedAt === 'number') {
        remember(key, doc);
      } else {
        memoryCache.delete(key);
      }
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
      memoryCache.delete(key);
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
