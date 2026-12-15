/* Planify · service worker
   Estrategia: "red primero". Si hay internet, siempre baja la versión nueva
   (así tus actualizaciones de GitHub se ven al recargar). Si no hay internet,
   usa la copia guardada. Solo toca archivos de la propia página: nunca
   intercepta Supabase, correos ni nada de otros dominios. */
const CACHE = 'planify-v2';
const ARCHIVOS = [
  './', 'index.html', 'styles.css', 'app.js', 'pwa.js', 'manifest.json',
  'instalar.html', 'instalar.js', 'planify-logo.png', 'planify-icon.png', 'favicon.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(ARCHIVOS.map(a => c.add(a).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase y CDN: directo a la red
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then(c => c.put(req, copia));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
      )
  );
});
