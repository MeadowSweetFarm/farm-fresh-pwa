const CACHE = "ffm-v144";
const FILES = ["/", "/index.html", "/ffm-ui.css", "/shared/ffm-auth.js",
  "/shared/category-icons.js", "/shared/voice-help.js", "/shared/social-share.js", "/market.html", "/login.html", "/producer.html", "/producer-drops.html", "/producer-public.html", "/admin.html", "/marketing.html", "/producer_campaigns.html", "/location-promotions.html", "/marketing-templates.js", "/customer.html", "/checkout.html", "/account.html", "/system-files.html", "/quick-launch.html"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
