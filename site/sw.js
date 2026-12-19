// Offline cache: after one visit the whole app works with no connection.
const CACHE = "sunopaper-v1";
const FILES = [
  "./", "index.html", "exam.html", "check.html", "css/style.css",
  "js/paper.js", "js/engine.js", "js/mathspeech.js", "js/render.js", "js/speech.js", "js/exam.js", "js/checker.js", "js/check.js",
  "vendor/temml.mjs", "vendor/mammoth.browser.min.js",
  "papers/aptitude-1.txt", "papers/law-basics-1.txt", "papers/messy-paper.txt", "manifest.webmanifest", "icon.svg",
];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), cache when offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
