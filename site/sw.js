// Offline cache: after one visit the whole app works with no connection.
const CACHE = "sunopaper-v3";
const FILES = [
  "./", "index.html", "exam.html", "check.html", "css/style.css",
  "js/paper.js", "js/engine.js", "js/mathspeech.js", "js/render.js", "js/speech.js", "js/store.js", "js/exam.js", "js/checker.js", "js/check.js", "js/home.js",
  "fonts/atkinson-hyperlegible-next-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-next-latin-400-italic.woff2", "fonts/atkinson-hyperlegible-next-latin-700-normal.woff2", "fonts/atkinson-hyperlegible-next-latin-800-normal.woff2", "fonts/atkinson-hyperlegible-mono-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-mono-latin-700-normal.woff2", "fonts/instrument-serif-latin-400-normal.woff2", "fonts/instrument-serif-latin-400-italic.woff2",
  "vendor/temml.mjs", "vendor/mammoth.browser.min.js",
  "papers/aptitude-1.txt", "papers/law-basics-1.txt", "papers/messy-paper.txt", "manifest.webmanifest", "icon.svg",
];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), but give up after 4 seconds on a slow
// connection and use the saved copy. Only good responses are saved.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cached = () => caches.match(e.request, { ignoreSearch: true });
    try {
      const res = await Promise.race([
        fetch(e.request),
        new Promise((_, no) => setTimeout(() => no(new Error("slow")), 4000)),
      ]);
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}); }
      return res;
    } catch {
      return (await cached()) || fetch(e.request);
    }
  })());
});
