// Çevrimdışı açılış: önce ağ, olmazsa önbellek
const CACHE = "ek-v3";
const SHELL = ["./","index.html","css/app.css","js/config.js","js/ui.js","js/db.js","js/device.js","js/runner.js","js/report.js",
  "js/tests/ekran.js","js/tests/dokunmatik.js","js/tests/ses.js","js/tests/kamera.js","js/tests/sensor.js","js/tests/giris.js",
  "js/tests/guc.js","js/tests/perf.js","js/tests/kontrol.js","js/app.js","assets/icon.svg","assets/icon-192.png","manifest.webmanifest"];
self.addEventListener("install", e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())); });
self.addEventListener("activate", e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener("fetch", e=>{
  const u = new URL(e.request.url);
  if(e.request.method!=="GET" || u.hostname.endsWith("supabase.co") || u.pathname.endsWith("hiz.bin") || u.pathname.includes("/pc/")) return;
  e.respondWith(
    fetch(e.request).then(r=>{
      if(r.ok && (u.origin===location.origin || u.hostname.includes("fonts."))){ const cp = r.clone(); caches.open(CACHE).then(c=>c.put(e.request, cp)); }
      return r;
    }).catch(()=>caches.match(e.request, {ignoreSearch:true}))
  );
});
