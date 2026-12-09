/**
 * KampusKash Progressive Web App Service Worker
 * Secure App-Shell Caching with Zero-Cache for Sensitive Financial Endpoints
 */

const CACHE_NAME = 'kampuskash-appshell-v6';
const OFFLINE_URL = '/offline.html';

// Core static assets for initial App Shell
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/manifest.json',
  '/favicon.ico',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/maskable-icon-192x192.png',
  '/icons/maskable-icon-512x512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32x32.png',
  '/icons/favicon-16x16.png'
];

/**
 * Determine if a request must NEVER be cached by the service worker.
 * Sensitive items strictly bypassed:
 * - Internal /api/* endpoints (Gemini AI chat, insights, backend logic)
 * - Firebase Authentication endpoints (tokens, refresh, sign-in)
 * - Firestore REST / streaming databases
 * - Non-GET requests (mutations, action execution, approvals)
 */
function isSensitiveOrBypass(request) {
  if (request.method !== 'GET') return true;

  const url = new URL(request.url);

  // Exclude chrome-extension and unsupported schemes
  if (!['http:', 'https:'].includes(url.protocol)) return true;

  // Never cache backend /api routes
  if (url.pathname.startsWith('/api')) return true;

  // Never cache Firebase Auth, Google APIs, Firestore, Storage, or Realtime DB
  const bypassHosts = [
    'identitytoolkit.googleapis.com',
    'securetoken.googleapis.com',
    'firestore.googleapis.com',
    'firebasestorage.googleapis.com',
    'firebasedatabase.app',
    'firebaseio.com',
    'firebaseinstallations.googleapis.com',
    'fcmregistrations.googleapis.com',
    'accounts.google.com',
    'apis.google.com'
  ];

  if (bypassHosts.some(host => url.hostname.includes(host))) {
    return true;
  }

  // Never cache authentication or token-bearing query params
  if (url.searchParams.has('key') || url.searchParams.has('token') || url.searchParams.has('oobCode')) {
    return true;
  }

  return false;
}

// Service Worker Installation: Pre-cache App Shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        await cache.addAll(STATIC_ASSETS);
      } catch (err) {
        console.warn('[SW] Pre-caching completed with partial assets:', err);
      }
    })
  );
  self.skipWaiting();
});

// Service Worker Activation: Purge Outdated Caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[SW] Purging outdated cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event Handler: Secure Strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 1. If sensitive or mutation: completely bypass service worker caching
  if (isSensitiveOrBypass(request)) {
    return; // Browser performs default direct network request
  }

  const url = new URL(request.url);

  // 2. Navigation requests (HTML document loads / SPA route changes)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          // If offline, attempt cached document first, then branded offline page
          const cachedDoc = await caches.match(request);
          if (cachedDoc) return cachedDoc;

          const cachedRoot = await caches.match('/index.html');
          if (cachedRoot) return cachedRoot;

          const offlineFallback = await caches.match(OFFLINE_URL);
          if (offlineFallback) return offlineFallback;

          return new Response('Network offline. Please check connection.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain' }
          });
        })
    );
    return;
  }

  // 3. Static Assets: JS, CSS, fonts, images
  // Strategy: Stale-While-Revalidate for local assets and Google Fonts
  const isStatic =
    url.origin === self.location.origin ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com');

  if (isStatic) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseToCache = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, responseToCache);
              });
            }
            return networkResponse;
          })
          .catch(() => null);

        // Return cached asset immediately if available; fetch update in background
        return cachedResponse || fetchPromise;
      })
    );
  }
});

// Message listener to trigger immediate skipWaiting when new version is available
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// KampusKash Connect Messenger: Web Push / FCM Background Notification Handler
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const data = payload.data || payload;
  const senderName = data.senderName || 'A friend';
  const showPreview = data.showPreviewText === true || data.showPreviewText === 'true';
  // Lock-screen privacy: never expose private message text unless explicitly enabled
  const body = showPreview && data.previewText
    ? `${senderName}: ${data.previewText}`
    : (data.lockScreenBody || `New message from ${senderName} on KampusKash Connect`);
  const messageId = data.messageId || `msg_${Date.now()}`;
  const conversationId = data.conversationId || '';

  event.waitUntil(
    self.registration.showNotification('KampusKash Connect', {
      body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/favicon-32x32.png',
      tag: `kk_msg_${messageId}`, // Deduplicates repeat push deliveries for the same messageId
      renotify: false,
      data: {
        url: conversationId ? `/messages?c=${encodeURIComponent(conversationId)}` : '/messages',
        conversationId,
        messageId
      }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/messages';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});

