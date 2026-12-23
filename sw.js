/* Keeps the app itself on the phone so it opens without internet. Your records are not kept here. */
const V = 'crate-1.2.1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'vendor/zxing.js', ...['app', 'ui', 'icons', 'config', 'db', 'store', 'photo', 'covers', 'scan', 'lookup', 'paste', 'screenfit', 'listen', 'mic-worklet', 'player', 'zip', 'backup', 'drive', 'samples', 'screens/shelf', 'screens/add', 'screens/moods', 'screens/record', 'screens/crates', 'screens/safe', 'screens/analyse'].map(f => `js/${f}.js`), ...['inter-latin', 'inter-latin-ext', 'familjen-grotesk-latin', 'familjen-grotesk-latin-ext'].map(f => `fonts/${f}-wght-normal.woff2`), 'icons/crate-logo.svg', 'icons/crate-icon-180.png', 'icons/crate-icon-192.png', 'icons/crate-icon-512.png'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
/* 1.2.1 only: takes over at once, because earlier versions could cut off the bar and hide the way to update */
if (V === 'crate-1.2.1') addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('crate-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
