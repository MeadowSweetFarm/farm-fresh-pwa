// Farm Fresh Montana - Service Worker
// Caches static assets for faster loading
// Zero risk - fails silently if broken

const CACHE_NAME = 'ffm-v3';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/admin.html',
  '/producer.html',
  '/checkout.html',
  '/location-admin.html',
  '/customer.html',
  '/signup.html',
  '/marketing.html',
  '/icon.png'
];

// Install - cache static assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => {}) // Fail silently
  );
});

// Activate - clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

// Fetch - serve from cache, fallback to network
self.addEventListener('fetch', event => {
  // Only cache GET requests for HTML/static
  if (event.request.method !== 'GET') return;
  if (event.request.url.includes('supabase')) return; // Don't cache API calls
  
  event.respondWith(
    caches.match(event.request)
      .then(cached => cached || fetch(event.request))
      .catch(() => fetch(event.request))
  );
});
