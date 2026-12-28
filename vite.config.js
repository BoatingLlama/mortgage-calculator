import { createHash } from "node:crypto";

// Writes a service worker that stores every app file on the device.
function offline() {
  return {
    name: "offline",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const files = ["./", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", ...Object.keys(bundle)];
      const content = Object.values(bundle).map(item => item.code ?? item.source).join("");
      const cache = "mortgage-" + createHash("sha256").update(files.join() + content).digest("hex").slice(0, 10);
      this.emitFile({ type: "asset", fileName: "sw.js", source: `
const CACHE = "${cache}";
const FILES = ${JSON.stringify(files)};
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith("mortgage-") && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.open(CACHE).then(c => c.match(event.request, { ignoreSearch: true })).then(hit => hit || fetch(event.request)));
});
` });
    }
  };
}

export default { base: "./", plugins: [offline()] };
