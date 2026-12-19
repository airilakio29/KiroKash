/**
 * View & Chunk Preloader for KampusKash
 * Eliminates first-click bundle-fetch freezes on heavy views (Maps/Leaflet, Messages,
 * Pay, Reports, Community, AI Chat, etc.) by warming chunks on browser idle
 * (requestIdleCallback) AND on nav pointer-enter/touch-start.
 */

let exploreMapPromise = null;

export function loadExploreMap() {
  if (!exploreMapPromise) {
    exploreMapPromise = import('../components/explore/ExploreMap');
  }
  return exploreMapPromise;
}

export function preloadExploreMap() {
  return loadExploreMap().catch(() => {
    // Allow retry on next navigation if offline when prefetched
    exploreMapPromise = null;
  });
}

const viewLoaders = {
  dashboard: () => import('../views/DashboardView'),
  transactions: () => import('../views/TransactionsView'),
  budgets: () => import('../views/BudgetsView'),
  savings: () => import('../views/SavingsView'),
  accounts: () => import('../views/AccountsView'),
  reports: () => import('../views/ReportsView'),
  settings: () => import('../views/SettingsView'),
  profile: () => import('../views/SettingsView'),
  explore: () => import('../views/ExploreView'),
  community: () => import('../views/CommunityView'),
  'ai-chat': () => import('../views/AIChatView'),
  pay: () => import('../views/PayView'),
  connect: () => import('../views/ConnectView'),
  messages: () => import('../views/MessagesView')
};

const viewPromises = new Map();

export function loadViewChunk(tabId) {
  const loader = viewLoaders[tabId];
  if (!loader) return null;
  if (!viewPromises.has(tabId)) {
    const p = loader().catch((err) => {
      viewPromises.delete(tabId);
      throw err;
    });
    viewPromises.set(tabId, p);
  }
  return viewPromises.get(tabId);
}

/**
 * Triggered on nav button pointerEnter / touchStart so lazy chunks are already
 * resolved before the user releases the tap/click.
 */
export function preloadTab(tabId) {
  const p = loadViewChunk(tabId);
  if (p) {
    p.catch(() => {});
  }
  if (tabId === 'explore') {
    preloadExploreMap();
  }
}

/**
 * Schedules low-priority idle prefetching after initial app load completes.
 * Returns a cleanup callback suitable for React useEffect.
 */
export function scheduleIdlePreloads() {
  if (typeof window === 'undefined') return () => {};

  const run = () => {
    preloadExploreMap();
  };

  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(run, { timeout: 2500 });
    return () => {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
    };
  }

  const timerId = window.setTimeout(run, 1200);
  return () => window.clearTimeout(timerId);
}
