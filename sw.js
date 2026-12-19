// Farm Fresh Montana - Service Worker
// Network-first so updates come through immediately

const CACHE_NAME = 'ffm-v34x';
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

self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (event.request.url.includes('supabase')) return;
  event.respondWith(
    fetch(event.request)
      .then(res => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
