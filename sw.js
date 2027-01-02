/* Renko Card: tiene una copia della cassa sul dispositivo, cosi' si apre anche senza rete.
   Con la rete si usa sempre la pagina del sito: la copia serve solo quando il sito non risponde. */
var V = '3.1.0', NOME = 'renko-cassa-' + V;
var FILE = ['cassa.html', 'config.js', 'lib/librerie.js', 'icona.svg'].concat(['style.css', 'comune.js', 'archivio.js', 'dispositivi.js', 'locale.js', 'rete.js', 'escpos.js', 'comande.js', 'archivi.js', 'statistiche.js', 'sala.js', 'layout.js', 'fatture.js', 'backup.js', 'lettore.js', 'dati.js', 'admin.js', 'temi.js', 'barre.js', 'cassa.js'].map(function (f) { return f + '?v=' + V; }));
function chiave(f) { return new URL(f, self.registration.scope).href; }
/* Cloudflare gira cassa.html su /cassa: una risposta "girata" non si puo' riusare per aprire una pagina, quindi si ricrea */
function pulita(r) { return r.blob().then(function (b) { return new Response(b, { status: 200, headers: { 'content-type': r.headers.get('content-type') || 'text/plain' } }); }); }
function prendi(c, f) { return fetch(new Request(chiave(f), { cache: 'reload' })).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); return pulita(r); }).then(function (r) { return c.put(chiave(f), r); }); }
self.addEventListener('install', function (e) { e.waitUntil(caches.open(NOME).then(function (c) { return Promise.all(FILE.map(function (f) { var p = prendi(c, f); return f === 'config.js' || f === 'icona.svg' ? p.catch(function () { /* si puo' farne a meno */ }) : p; })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (l) { return Promise.all(l.filter(function (n) { return n.indexOf('renko-cassa-') === 0 && n !== NOME; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
function copia(f) { return caches.open(NOME).then(function (c) { return c.match(chiave(f)); }); }
function reteOppure(req, f) {
  return new Promise(function (si) {
    var fatto = false; function usa() { if (fatto) return; copia(f).then(function (r) { if (r && !fatto) { fatto = true; si(r); } }); }
    var t = setTimeout(usa, 5000);
    fetch(req).then(function (r) { clearTimeout(t); if (r.status >= 500) return usa(), setTimeout(function () { if (!fatto) { fatto = true; si(r); } }, 300); if (!fatto) { fatto = true; si(r); } }, function () { clearTimeout(t); copia(f).then(function (r) { if (!fatto) { fatto = true; si(r || Response.error()); } }); });
  });
}
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), base = new URL(self.registration.scope); if (e.request.method !== 'GET' || u.origin !== base.origin || u.pathname.indexOf(base.pathname) !== 0) return;
  var f = u.pathname.slice(base.pathname.length);
  if (e.request.mode === 'navigate') { if (f === 'cassa.html' || f === 'cassa') e.respondWith(reteOppure(e.request, 'cassa.html')); return; }
  if (f === 'config.js') { e.respondWith(reteOppure(e.request, 'config.js')); return; }
  if (FILE.indexOf(f + u.search) >= 0) e.respondWith(copia(f + u.search).then(function (r) { return r || fetch(e.request); }));
});
