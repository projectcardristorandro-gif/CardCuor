/* Modifica del layout dei tasti, fatta sulla cassa stessa: si trascina, si allarga, si cambia la scritta */
var Layout = (function () {
  var C, P, L, sel = null, cambiato = false;
  var CAMPI = ['scritta', 'largh', 'alt', 'testo_dim', 'testo_colore', 'colore'];
  function copia(l) { return l.map(function (x) { return JSON.parse(JSON.stringify(x)); }); }
  function apri() {
    C = copia(Cassa.categorie()); P = copia(Cassa.prodotti()); L = JSON.parse(JSON.stringify(Cassa.layout())); sel = null; cambiato = false;
    $('#app').classList.add('modificaLayout'); var b = document.createElement('div'); b.id = 'barraLayout'; b.innerHTML = '<b>Modifica layout</b><span>Trascina i tasti per spostarli, tira l’angolo per ingrandirli, toccali per cambiarli.</span><button class="btn chiaro" id="lAnn">Annulla</button><button class="btn verde" id="lSal">Salva layout</button>'; $('#app').appendChild(b);
    var p = document.createElement('aside'); p.id = 'pannLayout'; p.className = 'pannello'; $('#app').appendChild(p);
    $('#lAnn').onclick = async function () { if (cambiato && !await chiedi('Lasciare senza salvare?', 'Le modifiche al layout andranno perse.', 'Non salvare', true)) return; esci(); }; $('#lSal').onclick = function () { conBlocco(this, salva); };
    $('#cat').addEventListener('pointerdown', afferra); $('#prod').addEventListener('pointerdown', afferra); $('#app').addEventListener('click', ferma, true); disegna(); pannello();
  }
  function esci() { $('#app').classList.remove('modificaLayout'); $('#cat').removeEventListener('pointerdown', afferra); $('#prod').removeEventListener('pointerdown', afferra); $('#app').removeEventListener('click', ferma, true); $('#barraLayout').remove(); $('#pannLayout').remove(); conBlocco(null, Cassa.ricarica); }
  /* In modifica i tasti non devono vendere */
  function ferma(e) { if (e.target.closest('#cat,#prod')) { e.stopPropagation(); e.preventDefault(); } }
  async function salva() {
    function riga(x, i) { var o = { id: x.id, ordine: i }; CAMPI.forEach(function (k) { o[k] = x[k] === undefined ? null : x[k]; }); o.largh = x.largh || 1; o.alt = x.alt || 1; return o; }
    var pp = []; C.forEach(function (c) { P.filter(function (p) { return p.categoria_id === c.id; }).forEach(function (p, i) { pp.push(riga(p, i)); }); });
    await rpc('layout_salva', { p_layout: L, p_categorie: C.map(riga), p_prodotti: pp }); avviso('Layout salvato: vale per tutte le casse'); esci();
  }
  function lista(tipo) { return tipo === 'c' ? C : P.filter(function (p) { return p.categoria_id === Cassa.categoria(); }); }
  function oggetto() { return sel && (sel.t === 'c' ? C : P).filter(function (x) { return x.id === sel.id; })[0]; }
  function disegna() {
    Cassa.layout(L); var g = Cassa.griglie(), c = C.filter(function (x) { return x.id === Cassa.categoria(); })[0], l = lista('p');
    $('#cat').innerHTML = C.map(function (x) { return Cassa.tastoCat(x, g.cat); }).join(''); $('#prod').innerHTML = l.map(function (x) { return Cassa.tastoProd(x, c, g.prod); }).join('') || '<p class="vuoto">Questa categoria non ha prodotti.</p>';
    $$('#cat button,#prod button').forEach(function (b) { b.insertAdjacentHTML('beforeend', '<i class="maniglia"></i>'); if (sel && (b.dataset.c === sel.id || b.dataset.p === sel.id)) b.classList.add('scelto'); });
  }
  /* I tasti scivolano al nuovo posto invece di saltare */
  function anima(f) {
    var q = {}; $$('#cat button,#prod button').forEach(function (b) { q[b.dataset.c || b.dataset.p] = b.getBoundingClientRect(); }); f();
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    $$('#cat button,#prod button').forEach(function (b) { var a = q[b.dataset.c || b.dataset.p]; if (!a) return; var z = b.getBoundingClientRect(), dx = a.left - z.left, dy = a.top - z.top; if (!dx && !dy) return; b.style.transition = 'none'; b.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; void b.offsetWidth; b.style.transition = 'transform .18s ease-out'; b.style.transform = ''; });
  }
  function afferra(e) {
    var el = e.target.closest('[data-c],[data-p]'); if (!el) { if (e.target.closest('#prod')) { sel = null; disegna(); pannello(); } return; } e.preventDefault();
    var tipo = el.dataset.c ? 'c' : 'p', id = el.dataset.c || el.dataset.p, ridim = e.target.className === 'maniglia', x0 = e.clientX, y0 = e.clientY, mosso = false, ombra = null, cubo = el.getBoundingClientRect(), dove = $(tipo === 'c' ? '#cat' : '#prod'); sel = { t: tipo, id: id }; var x = oggetto(), l0 = x.largh || 1, a0 = x.alt || 1, g = Cassa.griglie()[tipo === 'c' ? 'cat' : 'prod'];
    var cella = (dove.clientWidth - 14) / g, alta = (tipo === 'c' ? Number(L.cat_alt) || 64 : Number(L.prod_alt) || 96) + 10;
    function muovi(m) {
      var dx = m.clientX - x0, dy = m.clientY - y0; if (!mosso && Math.abs(dx) + Math.abs(dy) < 7) return; mosso = true; cambiato = true;
      if (ridim) { var nl = Math.max(1, Math.min(6, g, Math.round((cubo.width + dx) / cella))), na = Math.max(1, Math.min(6, Math.round((cubo.height + dy + 10) / alta))); if (nl !== x.largh || na !== x.alt) { x.largh = nl; x.alt = na; anima(disegna); } return; }
      if (!ombra) { ombra = el.cloneNode(true); ombra.className += ' trascinato'; ombra.style.width = cubo.width + 'px'; ombra.style.height = cubo.height + 'px'; ombra.style.left = cubo.left + 'px'; ombra.style.top = cubo.top + 'px'; document.body.appendChild(ombra); }
      ombra.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)';
      var s = document.elementFromPoint(m.clientX, m.clientY), t = s && s.closest(tipo === 'c' ? '#cat [data-c]' : '#prod [data-p]'); segnaPosto();
      var k = t && (t.dataset.c || t.dataset.p); if (!k || k === id || m.timeStamp - (muovi.ult || 0) < 160) return; muovi.ult = m.timeStamp;
      var tutto = tipo === 'c' ? C : P, i = tutto.indexOf(x), j = tutto.findIndex(function (y) { return y.id === k; }); tutto.splice(i, 1); tutto.splice(j, 0, x); anima(disegna); segnaPosto();
    }
    function segnaPosto() { var b = $('[data-' + tipo + '="' + id + '"]', dove); if (b) b.classList.add('segnaposto'); }
    function lascia() {
      document.removeEventListener('pointermove', muovi); document.removeEventListener('pointerup', lascia); document.removeEventListener('pointercancel', lascia); if (ombra) ombra.remove();
      if (!mosso && tipo === 'c') Cassa.categoria(id); disegna(); pannello(); x.largh = x.largh || l0; x.alt = x.alt || a0;
    }
    document.addEventListener('pointermove', muovi); document.addEventListener('pointerup', lascia); document.addEventListener('pointercancel', lascia);
  }
  function passo(n, t, v) { return '<div class="passi riga"><span>' + t + '</span><button type="button" data-n="' + n + '" data-d="-1" aria-label="' + t + ': meno">−</button><b>' + v + '</b><button type="button" data-n="' + n + '" data-d="1" aria-label="' + t + ': più">+</button></div>'; }
  function segmenti(n, v, o) { return '<div class="segmenti" data-seg="' + n + '">' + o.map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (String(v) === String(x[0])) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function pannello() {
    var p = $('#pannLayout'), x = oggetto(); if (!p) return;
    if (x) {
      var prod = sel.t === 'p', cat = prod && C.filter(function (c) { return c.id === x.categoria_id; })[0], col = x.colore || cat.colore;
      p.innerHTML = '<h3>' + (prod ? 'Prodotto' : 'Categoria') + '</h3><p class="nota">' + esc(x.nome) + '</p><label>Scritta sul tasto<textarea name="scritta" rows="2" maxlength="80" placeholder="' + esc(x.nome) + '">' + esc(x.scritta || '') + '</textarea></label>' + passo('testo_dim', 'Grandezza scritta', x.testo_dim ? x.testo_dim : 'auto') + passo('largh', 'Larghezza', x.largh || 1) + passo('alt', 'Altezza', x.alt || 1) +
        '<div class="due"><label>Colore tasto<input type="color" name="colore" value="' + esc(col) + '"></label><label>Colore scritta<input type="color" name="testo_colore" value="' + esc(x.testo_colore || testoSu(col)) + '"></label></div><button class="btn chiaro largo" id="lAuto">Torna all’aspetto normale</button><button class="testo" id="lGen">Impostazioni generali</button>';
      $('[name=scritta]', p).oninput = function () { x.scritta = this.value.trim() ? this.value : null; cambiato = true; disegna(); };
      $('[name=colore]', p).oninput = function () { x.colore = this.value; cambiato = true; disegna(); }; $('[name=testo_colore]', p).oninput = function () { x.testo_colore = this.value; cambiato = true; disegna(); };
      $('#lAuto').onclick = function () { x.scritta = x.testo_dim = x.testo_colore = null; if (prod) x.colore = null; x.largh = x.alt = 1; cambiato = true; anima(disegna); pannello(); }; $('#lGen').onclick = function () { sel = null; disegna(); pannello(); };
    } else {
      var lato = L.cat_pos !== 'su' && L.cat_pos !== 'giu';
      p.innerHTML = '<h3>Categorie</h3><label>Posizione</label>' + segmenti('cat_pos', L.cat_pos || 'sx', [['sx', 'Sinistra'], ['dx', 'Destra'], ['su', 'Sopra'], ['giu', 'Sotto']]) + (lato ? passo('cat_largh', 'Larghezza barra', Number(L.cat_largh) || 158) : '') + passo('cat_col', 'Colonne', Number(L.cat_col) || (lato ? 1 : 'auto')) + passo('cat_alt', 'Altezza tasti', Number(L.cat_alt) || 64) +
        '<h3>Prodotti</h3>' + passo('prod_col', 'Colonne', Number(L.prod_col) || 'auto') + passo('prod_alt', 'Altezza tasti', Number(L.prod_alt) || 96) + '<h3>Scritte</h3>' + segmenti('centro', !!L.centro, [['false', 'A sinistra'], ['true', 'Al centro']]) + segmenti('senza_prezzo', !!L.senza_prezzo, [['false', 'Con prezzo'], ['true', 'Senza prezzo']]) + '<button class="btn chiaro largo" id="lZero">Ripristina le misure</button>';
      $('#lZero').onclick = function () { L = {}; cambiato = true; anima(disegna); pannello(); };
    }
    p.onclick = function (e) {
      var b = e.target.closest('[data-n],[data-v]'); if (!b) return; cambiato = true;
      if (b.dataset.v) { var n = b.parentNode.dataset.seg; L[n] = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v; if (n === 'cat_pos') delete L.cat_col; }
      else { var d = Number(b.dataset.d), k = b.dataset.n, M = { testo_dim: [10, 60, 2, 18], largh: [1, 6, 1, 1], alt: [1, 6, 1, 1], cat_largh: [110, 460, 20, 158], cat_col: [1, 10, 1, lato ? 1 : Cassa.griglie().cat], cat_alt: [44, 200, 8, 64], prod_col: [1, 12, 1, Cassa.griglie().prod], prod_alt: [56, 240, 8, 96] }[k], o = x && k in { testo_dim: 1, largh: 1, alt: 1 } ? x : L; if (k === 'cat_col' && lato) M[1] = 4; o[k] = Math.max(M[0], Math.min(M[1], (Number(o[k]) || M[3]) + d * M[2])); }
      anima(disegna); pannello();
    };
  }
  return { apri: apri };
})();
