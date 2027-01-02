/* Modifica del layout dei tasti, fatta sulla cassa stessa: si trascina, si allarga, si cambia la scritta */
var Layout = (function () {
  var C, P, L, sel = null, cambiato = false, qualeC = 'cb', ZP = '#tast [data-zp],#zcMod [data-zp]', ZV = '#tast [data-zv],#zcMod [data-zv]';
  var CAMPI = ['scritta', 'largh', 'alt', 'testo_dim', 'testo_colore', 'colore'];
  function copia(l) { return l.map(function (x) { return JSON.parse(JSON.stringify(x)); }); }
  function apri() {
    C = copia(Cassa.categorie()); P = copia(Cassa.prodotti()); L = JSON.parse(JSON.stringify(Cassa.layout())); sel = null; cambiato = false;
    $('#app').classList.add('modificaLayout'); var b = document.createElement('div'); b.id = 'barraLayout'; b.innerHTML = '<b>Modifica layout</b><span>Trascina i tasti per spostarli, tira l’angolo per ingrandirli, toccali per cambiarli. Il + aggiunge pagamenti, funzioni e sale.</span><button class="btn chiaro" id="lAnn">Annulla</button><button class="btn verde" id="lSal">Salva layout</button>'; $('#app').appendChild(b);
    var p = document.createElement('aside'); p.id = 'pannLayout'; p.className = 'pannello'; $('#app').appendChild(p); var zc = document.createElement('div'); zc.id = 'zcMod'; zc.innerHTML = '<div class="zcT"><b>Tasti del conto</b><div class="segmenti" id="zcS"></div></div><div id="zcG"></div>'; $('#app').appendChild(zc);
    $('#zcS').onclick = function (e) { var b = e.target.closest('[data-q]'); if (!b) return; qualeC = b.dataset.q; sel = null; disegna(); pannello(); };
    $('#lAnn').onclick = async function () { if (cambiato && !await chiedi('Lasciare senza salvare?', 'Le modifiche al layout andranno perse.', 'Non salvare', true)) return; esci(); }; $('#lSal').onclick = function () { conBlocco(this, salva); };
    $('#cat').addEventListener('pointerdown', afferra); $('#sottoCat').addEventListener('pointerdown', afferra); $('#prod').addEventListener('pointerdown', afferraP); $('#tast').addEventListener('pointerdown', afferraZ); $('#zcG').addEventListener('pointerdown', afferraZ); $('#app').addEventListener('click', ferma, true); legami(); disegna(); pannello();
  }
  function esci() { $('#app').classList.remove('modificaLayout'); $('#cat').removeEventListener('pointerdown', afferra); $('#sottoCat').removeEventListener('pointerdown', afferra); $('#prod').removeEventListener('pointerdown', afferraP); $('#tast').removeEventListener('pointerdown', afferraZ); $('#app').removeEventListener('click', ferma, true); $('#barraLayout').remove(); $('#pannLayout').remove(); $('#zcMod').remove(); conBlocco(null, Cassa.ricarica); }
  /* In modifica i tasti non devono vendere */
  function ferma(e) { if (e.target.closest('#cat,#sottoCat,#prod,#tast,#zcG')) { e.stopPropagation(); e.preventDefault(); } }
  async function salva() {
    function riga(x, i) { var o = { id: x.id, ordine: i }; CAMPI.forEach(function (k) { o[k] = x[k] === undefined ? null : x[k]; }); o.largh = x.largh || 1; o.alt = x.alt || 1; return o; }
    Object.keys(L.plu || {}).forEach(function (c) { if (!C.some(function (x) { return x.id === c; })) { delete L.plu[c]; return; } var d = L.plu[c]; Object.keys(d.p).forEach(function (k) { if (!P.some(function (p) { return p.id === k && p.categoria_id === c; })) delete d.p[k]; }); });
    var pp = []; C.forEach(function (c) { var d = L.plu && L.plu[c.id]; P.filter(function (p) { return p.categoria_id === c.id; }).sort(function (a, b) { if (!d) return 0; var x = d.p[a.id] || [9999, 0], y = d.p[b.id] || [9999, 0]; return x[0] - y[0] || x[1] - y[1]; }).forEach(function (p, i) { pp.push(riga(p, i)); }); });
    if (L.zona && JSON.stringify(L.zona.basso) === JSON.stringify(Cassa.bassoBase())) delete L.zona.basso;   // non toccata: continua a seguire i pagamenti di Admin
    ['cb', 'ct'].forEach(function (k) { if (L.zona && JSON.stringify(L.zona[k]) === JSON.stringify(Cassa.contoBase(k === 'ct'))) delete L.zona[k]; });
    await rpc('layout_salva', { p_layout: L, p_categorie: C.map(riga), p_prodotti: pp }); avviso('Layout salvato: vale per tutte le casse'); esci();
  }
  function lista(tipo) { return tipo === 'c' ? C : P.filter(function (p) { return p.categoria_id === Cassa.categoria(); }); }
  function oggetto() { if (sel && sel.t === 'z') return trovaZ(sel.id); if (sel && sel.t === 'x') return extraDi(sel.id); return sel && (sel.t === 'c' ? C : P).filter(function (x) { return x.id === sel.id; })[0]; }
  /* Un tasto aggiunto che tocca il bordo destro, da solo o in fila con altri, ci resta legato anche se cambia il numero di colonne */
  function bordo(l, col) {
    var su = [], altro = true; while (altro) { altro = false; l.forEach(function (y) { if (su.indexOf(y) >= 0) return; var q = y.c + y.l; if (q >= col || su.some(function (z) { return z.c === q && z.r < y.r + y.a && y.r < z.r + z.a; })) { su.push(y); altro = true; } }); }
    l.forEach(function (y) { if (su.indexOf(y) >= 0) y.o.dd = Math.max(0, col - y.c - y.l); else delete y.o.dd; });
  }
  /* Layout salvati prima della 3.1.1: il legame si ricava da dove stanno adesso i tasti */
  function legami() {
    var gp = Cassa.griglie().prod; function voci(l) { return l.map(function (o) { return { o: o, r: o.r, c: o.c, l: o.largh || 1, a: o.alt || 1 }; }); } function col(l, p) { return Math.max.apply(null, [gp].concat(l.map(function (y) { return y.c + y.l; }), Object.keys(p || {}).map(function (k) { return p[k][1] + 1; }))); }
    Object.keys(L.plu || {}).forEach(function (c) { var d = L.plu[c], v = voci(d.x.concat(L.fissi || [])); if (d.x.length && !d.x.some(function (o) { return 'dd' in o; })) bordo(v, col(v, d.p)); });
    var f = voci(L.fissi || []); if (f.length && !f.some(function (y) { return 'dd' in y.o; })) bordo(f, col(f));
  }
  function disegna() {
    Cassa.layout(L); $('#tast').classList.toggle('soloF', !!Z().senza_pag); Cassa.disZona(sel && sel.t === 'z' ? sel.id : -1); disConto(); var g = Cassa.griglie(), c = C.filter(function (x) { return x.id === Cassa.categoria(); })[0], l = lista('p');
    Cassa.disCateg(C, g.cat, true); disPlu(c, l, g.prod);
    $$('#cat button,#sottoCat button,#prod button:not(.libera)').forEach(function (b) { b.insertAdjacentHTML('beforeend', '<i class="maniglia"></i>'); if (sel && (b.dataset.c === sel.id || b.dataset.p === sel.id || b.dataset.x === sel.id)) b.classList.add('scelto'); });
  }
  function disPlu(c, l, col) {
    var f = $('#prod'), g = Cassa.paginaPlu(c.id, l, col), n0 = bordo(g.v.filter(function (y) { if (y.x && typeof y.o.dd === 'number' && y.r === y.o.r) y.o.c = y.c; return y.x && y.r === y.o.r && y.c === y.o.c; }), g.col), n = Math.max(g.righe + 1, Math.floor((f.clientHeight - 16) / ((Number(L.prod_alt) || 96) + Temi.passo().y))), h = ''; f.style.gridTemplateColumns = 'repeat(' + g.col + ',minmax(0,1fr))';
    g.v.forEach(function (y) { h += y.x ? Cassa.tastoExtra(y.o, g.col, y, true) : Cassa.tastoProd(y.o, c, g.col, y); });
    for (var r = 0; r < n; r++) for (var k = 0; k < g.col; k++) if (g.entra(r, k, 1, 1)) h += '<button type="button" class="libera" data-pv="' + r + '_' + k + '" aria-label="Casella vuota: aggiungi un tasto" style="grid-area:' + (r + 1) + '/' + (k + 1) + '">+</button>'; f.innerHTML = h;
  }
  /* ---- zona sopra i pagamenti: caselle vuote da riempire, tasti che si spostano da una casella all'altra */
  function Z() { if (!L.zona || !L.zona.nt) L.zona = JSON.parse(JSON.stringify(Cassa.zona())); return L.zona; }
  function B() { if (!Z().basso) Z().basso = JSON.parse(JSON.stringify(Cassa.bassoBase())); return Z().basso; }
  function K(k) { if (!Z()[k]) Z()[k] = JSON.parse(JSON.stringify(Cassa.contoBase(k === 'ct'))); return Z()[k]; }
  /* I tasti del conto si sistemano in fondo alla colonna, dove staranno in vendita; il pannello si accorcia per lasciarli sempre in vista */
  function disConto() {
    $('#zcS').innerHTML = [['cb', 'Al banco'], ['ct', 'Al tavolo']].map(function (x) { return '<button type="button" data-q="' + x[0] + '" aria-pressed="' + (qualeC === x[0]) + '">' + x[1] + '</button>'; }).join('');
    Cassa.disGriglia($('#zcG'), K(qualeC), qualeC === 'ct' ? Cassa.TAVOLO : Cassa.BANCO, sel && sel.t === 'z' ? sel.id : -1); var p = $('#pannLayout'); if (p) p.style.marginBottom = $('#zcMod').offsetHeight + 'px';
  }
  function base(p) { return Math.floor(p / 1000) * 1000; }
  function dove(p) { return p >= Cassa.TAVOLO ? K('ct') : p >= Cassa.BANCO ? K('cb') : p >= Cassa.SOTTO ? B() : Z(); }
  /* Un tasto puo' prendere piu' caselle: qui si guarda se ci sta, senza contare quelli in "via" */
  function ciSta(x, p, via) {
    var z = dove(p), da = base(p), c = (p - da) % z.col, r = Math.floor((p - da) / z.col), l = x.largh || 1, a = x.alt || 1; if (c + l > z.col || r + a > z.rig) return false;
    return !z.v.some(function (y) { if (y === x || (via || []).indexOf(y) >= 0) return false; var yc = (y.p - da) % z.col, yr = Math.floor((y.p - da) / z.col); return c < yc + (y.largh || 1) && yc < c + l && r < yr + (y.alt || 1) && yr < r + a; });
  }
  function libera(x, p0) { var z = dove(p0), da = base(p0), n = z.col * z.rig, k; for (k = 0; k < n; k++) { var q = da + (p0 - da + k) % n; if (ciSta(x, q)) return q; } return null; }
  /* Mette x (gia' tolto da dove stava, p0) in p: chi c'era prende il posto lasciato, o la prima casella libera. Se non si puo' torna tutto com'era */
  function posaZ(x, p, p0) {
    var foto = JSON.stringify(L.zona), z = dove(p), da = base(p), l, a, c, r, via, bene = true, mio = JSON.stringify(x); x.largh = l = Math.min(x.largh || 1, z.col); x.alt = a = Math.min(x.alt || 1, z.rig); if (l === 1) delete x.largh; if (a === 1) delete x.alt;
    c = Math.min((p - da) % z.col, z.col - l); r = Math.min(Math.floor((p - da) / z.col), z.rig - a); x.p = da + r * z.col + c;
    via = z.v.filter(function (y) { var t = { p: x.p, largh: l, alt: a }, yc = (y.p - da) % z.col, yr = Math.floor((y.p - da) / z.col); return c < yc + (y.largh || 1) && yc < c + t.largh && r < yr + (y.alt || 1) && yr < r + t.alt; }); via.forEach(function (y) { z.v.splice(z.v.indexOf(y), 1); }); z.v.push(x);
    via.forEach(function (y) { if (!bene) return; var q = p0 !== null && p0 !== undefined && p0 !== x.p && ciSta(y, p0) ? p0 : libera(y, x.p); if (q === null) { bene = false; return; } y.p = q; dove(q).v.push(y); });
    if (!bene) { L.zona = JSON.parse(foto); var m = JSON.parse(mio); Object.keys(x).forEach(function (k) { delete x[k]; }); Object.assign(x, m); avviso('Non c’è posto: togli un tasto o aggiungi una fila.', 'errore'); } return bene;
  }
  function misura(x, l, a) {
    var foto = JSON.stringify(L.zona), p = x.p, z = dove(p), da = base(p); l = Math.max(1, Math.min(z.col, l)); a = Math.max(1, Math.min(z.rig, a)); togliZ(x); var y = JSON.parse(JSON.stringify(x)); y.largh = l; y.alt = a; if (!posaZ(y, p, null)) { L.zona = JSON.parse(foto); return trovaZ(p); } cambiato = true; sel = { t: 'z', id: y.p }; return y;
  }
  function trovaZ(p) { return dove(p).v.filter(function (x) { return x.p === p; })[0]; }
  function togliZ(x) { var v = dove(x.p).v; v.splice(v.indexOf(x), 1); }
  function mettiZ(x, p) { x.p = p; dove(p).v.push(x); }
  function afferraZ(e) {
    var el = e.target.closest('[data-zp],[data-zv]'); if (!el) return; e.preventDefault(); var vuota = el.dataset.zv !== undefined, p0 = Number(vuota ? el.dataset.zv : el.dataset.zp), x0 = e.clientX, y0 = e.clientY, ombra = null, cubo = el.getBoundingClientRect(), arrivo = null, arrivoP = null, ridim = e.target.className === 'maniglia', mosso = false, fotoZ = ridim ? JSON.stringify(L.zona) : '', orig = ridim ? JSON.parse(JSON.stringify(trovaZ(p0))) : null;
    function muovi(m) {
      var dx = m.clientX - x0, dy = m.clientY - y0; if (ridim) { var gp0 = Temi.passo(), ol = orig.largh || 1, oa = orig.alt || 1, zz = dove(p0), nl = Math.max(1, Math.min(zz.col - (p0 - base(p0)) % zz.col, Math.round((cubo.width + dx + gp0.x) / ((cubo.width + gp0.x) / ol)))), na = Math.max(1, Math.min(zz.rig - Math.floor((p0 - base(p0)) / zz.col), Math.round((cubo.height + dy + gp0.y) / ((cubo.height + gp0.y) / oa)))), ad = trovaZ(p0); if (Math.abs(dx) + Math.abs(dy) > 7) mosso = true; if (!ad || nl === (ad.largh || 1) && na === (ad.alt || 1)) return; L.zona = JSON.parse(fotoZ); misura(trovaZ(p0), nl, na); disegna(); return; }
      if (vuota || !ombra && Math.abs(dx) + Math.abs(dy) < 7) return;
      if (!ombra) { ombra = el.cloneNode(true); ombra.className = 'ts tastoZ trascinato'; ombra.style.cssText += ';width:' + cubo.width + 'px;height:' + cubo.height + 'px;left:' + cubo.left + 'px;top:' + cubo.top + 'px'; document.body.appendChild(ombra); el.classList.add('segnaposto'); }
      ombra.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)'; var s = document.elementFromPoint(m.clientX, m.clientY), t = s && s.closest(ZP + ',' + ZV); $$('#tast .arrivo,#zcMod .arrivo').forEach(function (b) { b.classList.remove('arrivo'); }); arrivo = t ? Number(t.dataset.zv !== undefined ? t.dataset.zv : t.dataset.zp) : null; if (t && arrivo !== p0) t.classList.add('arrivo'); arrivoP = !t && suProd(m) ? casella({ x: m.clientX - 40, y: m.clientY - 40 }, pg().col, 1) : null; mostraArrivo(arrivoP, 1, 1);
    }
    function lascia(m) {
      document.removeEventListener('pointermove', muovi); document.removeEventListener('pointerup', lascia); document.removeEventListener('pointercancel', lascia); if (ombra) ombra.remove(); mostraArrivo(null); if (m.type === 'pointercancel') { disegna(); return; } if (ridim && mosso) { sel = { t: 'z', id: p0 }; disegna(); pannello(); return; }
      if (ombra && arrivoP) { var xp = trovaZ(p0), np = pulito(xp); np.k = nuovaK(); togliZ(xp); var gp = G(), cp = pg().col; np.r = 9999; np.c = 0; gp.x.push(np); posa(np, arrivoP.r, arrivoP.c, cp); sel = { t: 'x', id: np.k }; cambiato = true; disegna(); pannello(); return; }
      if (vuota) return aggiungiZ(p0); if (ombra && arrivo !== null && arrivo !== p0) { var fz = JSON.stringify(L.zona), a = trovaZ(p0); togliZ(a); if (posaZ(a, arrivo, p0)) { cambiato = true; p0 = a.p; } else L.zona = JSON.parse(fz); } sel = { t: 'z', id: p0 }; disegna(); pannello();
    }
    document.addEventListener('pointermove', muovi); document.addEventListener('pointerup', lascia); document.addEventListener('pointercancel', lascia);
  }
  function aggiungiZ(p) {
    var T = [['pag', 'Pagamenti', 'Incassa con un tocco, anche con le banconote'], ['fun', 'Funzioni', 'Preconto, sconto, dividi, comanda, movimenti…'], ['sala', 'Sale', 'Apre direttamente la sala scelta']], v = finestra('Cosa metto in questa casella?', T.map(function (t) { return '<button class="scelta" data-t="' + t[0] + '"><span><b>' + t[1] + '</b><small>' + t[2] + '</small></span></button>'; }).join(''), [{ t: 'Annulla' }]);
    $('.corpo', v).onclick = function (e) { var b = e.target.closest('[data-t]'); if (!b) return; v.chiudi(); scegliZ(p, b.dataset.t, T.filter(function (t) { return t[0] === b.dataset.t; })[0][1]); };
  }
  function scegliZ(p, tipo, titolo) {
    var l = Cassa.scelteZona(tipo, p.r === undefined ? base(p) : 0), ord = [], v = finestra(titolo, l.length ? '<p class="nota">Toccane uno o più: vanno nelle caselle libere partendo da quella che hai scelto.</p><div class="zScelte">' + l.map(function (x, i) { var d = Cassa.datiZona(x); return d ? '<button type="button" data-i="' + i + '" aria-pressed="false" style="background:' + esc(d.colore) + ';color:' + testoSu(d.colore) + '">' + esc(d.nome) + '</button>' : ''; }).join('') + '</div>' + (p.r !== undefined ? spunta('Copia su tutte le pagine<small>Nella stessa casella di ogni categoria, anche di quelle che creerai dopo</small>', 'ovunque', false) : '') : '<p class="vuoto">' + (tipo === 'sala' ? 'Non ci sono ancora sale: creale da Sala, Modifica sala.' : 'Niente da scegliere.') + '</p>', [{ t: 'Indietro', f: function () { setTimeout(function () { aggiungiZ(p); }, 0); } }, { t: 'Metti', c: '', f: function () {
      if (!ord.length) { avviso('Tocca almeno un tasto.', 'errore'); return false; } if (p.r !== undefined) { var gx = pg(), rr = p.r, cc = p.c, primo = null, dd = G(), tutte = flag(v, 'ovunque'), nuovi = []; ord.forEach(function (i) { while (!gx.entra(rr, cc, 1, 1)) { cc++; if (cc >= gx.col) { cc = 0; rr++; } } var nx = { k: nuovaK(), t: l[i].t, id: l[i].id, r: rr, c: cc }; dd.x.push(nx); nuovi.push(nx); primo = primo || nx.k; cc++; if (cc >= gx.col) { cc = 0; rr++; } }); if (tutte) nuovi.forEach(function (y) { fissa(y, true); }); sel = { t: 'x', id: primo }; disegna(); pannello(); return; }
      var z = dove(p), da = base(p), n = z.col * z.rig, libere = [], k; for (k = 0; k < n; k++) { var q = da + (p - da + k) % n; if (ciSta({}, q)) libere.push(q); }
      if (ord.length > libere.length) { avviso('Le caselle libere sono ' + libere.length + ': togli qualche scelta o aggiungi una fila.', 'errore'); return false; } ord.forEach(function (i, j) { z.v.push({ p: libere[j], t: l[i].t, id: l[i].id }); }); cambiato = true; sel = { t: 'z', id: p }; disegna(); pannello(); } }], 'larga');
    if ($('.zScelte', v)) $('.zScelte', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (!b) return; var i = Number(b.dataset.i), j = ord.indexOf(i); if (j < 0) ord.push(i); else ord.splice(j, 1); b.setAttribute('aria-pressed', String(j < 0)); $$('.azioni .btn', v)[1].textContent = ord.length > 1 ? 'Metti ' + ord.length + ' tasti' : 'Metti'; };
  }
  /* Cambia colonne o file senza perdere tasti: ognuno resta nella sua colonna e fila */
  function misuraZ(k, d) {
    var lett = k.charAt(0), z = lett === 'c' ? K(qualeC) : lett === 'b' ? B() : Z(), da = lett === 'c' ? qualeC === 'ct' ? Cassa.TAVOLO : Cassa.BANCO : lett === 'b' ? Cassa.SOTTO : 0, col = z.col, rig = z.rig, perCol = k.slice(2) === 'col'; if (perCol) col = Math.max(lett === 'c' ? 1 : 3, Math.min(lett === 'c' ? 6 : 10, col + d)); else rig = Math.max(1, Math.min(lett === 'c' ? 8 : 4, rig + d)); if (z.v.some(function (x) { return (x.p - da) % z.col + (x.largh || 1) > col || Math.floor((x.p - da) / z.col) + (x.alt || 1) > rig; })) return avviso('Prima sposta o togli i tasti dell’ultima ' + (perCol ? 'colonna' : 'fila') + '.', 'errore');
    z.v.forEach(function (x) { x.p = da + Math.floor((x.p - da) / z.col) * col + (x.p - da) % z.col; }); z.col = col; z.rig = rig; cambiato = true;
  }
  /* I tasti scivolano al nuovo posto invece di saltare */
  function anima(f) {
    var q = {}; $$('#cat button,#sottoCat button,#prod button').forEach(function (b) { q[b.parentNode.id + (b.dataset.c || b.dataset.p || b.dataset.x || b.dataset.pv)] = b.getBoundingClientRect(); }); f();
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    $$('#cat button,#sottoCat button,#prod button').forEach(function (b) { var a = q[b.parentNode.id + (b.dataset.c || b.dataset.p || b.dataset.x || b.dataset.pv)]; if (!a) return; var z = b.getBoundingClientRect(), dx = a.left - z.left, dy = a.top - z.top; if (!dx && !dy) return; b.style.transition = 'none'; b.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; void b.offsetWidth; b.style.transition = 'transform .18s ease-out'; b.style.transform = ''; });
  }
  function afferra(e) {
    var el = e.target.closest('[data-c]'); if (!el) return; e.preventDefault();
    var id = el.dataset.c, ridim = e.target.className === 'maniglia', x0 = e.clientX, y0 = e.clientY, mosso = false, ombra = null, cubo = el.getBoundingClientRect(), dove = el.closest('#cat,#sottoCat'), giu = dove.id === 'sottoCat'; sel = { t: 'c', id: id }; var x = oggetto(), fermo = giu && !x.padre_id, g = giu ? 4 : Cassa.griglie().cat, cella = giu ? cubo.width + Temi.passo().x : (dove.clientWidth - 14) / g, alta = (giu ? 46 : Number(L.cat_alt) || 64) + Temi.passo().y;
    function muovi(m) {
      var dx = m.clientX - x0, dy = m.clientY - y0; if (fermo || !mosso && Math.abs(dx) + Math.abs(dy) < 7) return; mosso = true; cambiato = true;      // nella riga delle sottocategorie la principale resta prima
      if (ridim) { var nl = Math.max(1, Math.min(6, g, Math.round((cubo.width + dx) / cella))), na = Math.max(1, Math.min(6, Math.round((cubo.height + dy + Temi.passo().y) / alta))); if (nl !== x.largh || na !== x.alt) { x.largh = nl; x.alt = na; anima(disegna); } return; }
      if (!ombra) ombra = solleva(el, cubo); ombra.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)';
      var s = document.elementFromPoint(m.clientX, m.clientY), t = s && s.closest('#' + dove.id + ' [data-c]'); segnaPosto(); var k = t && t.dataset.c; if (!k || k === id || giu && !C.some(function (y) { return y.id === k && y.padre_id; }) || m.timeStamp - (muovi.ult || 0) < 160) return; muovi.ult = m.timeStamp;
      var i = C.indexOf(x), j = C.findIndex(function (y) { return y.id === k; }); C.splice(i, 1); C.splice(j, 0, x); C = albero(C); anima(disegna); segnaPosto();
    }
    function segnaPosto() { var b = $('[data-c="' + id + '"]', dove); if (b) b.classList.add('segnaposto'); }
    segui(muovi, function () { if (ombra) ombra.remove(); if (!mosso) Cassa.categoria(id); disegna(); pannello(); });
  }
  function solleva(el, cubo) { var o = el.cloneNode(true); o.className += ' trascinato'; o.style.width = cubo.width + 'px'; o.style.height = cubo.height + 'px'; o.style.left = cubo.left + 'px'; o.style.top = cubo.top + 'px'; document.body.appendChild(o); return o; }
  function segui(muovi, fine) { function lascia(m) { document.removeEventListener('pointermove', muovi); document.removeEventListener('pointerup', lascia); document.removeEventListener('pointercancel', lascia); fine(m); } document.addEventListener('pointermove', muovi); document.addEventListener('pointerup', lascia); document.addEventListener('pointercancel', lascia); }
  /* ---- pagina dei prodotti: ogni tasto ha la sua casella. pg() la calcola, G() la fissa nel layout alla prima modifica */
  function pg() { return Cassa.paginaPlu(Cassa.categoria(), lista('p'), Cassa.griglie().prod); }
  function G() {
    var c = Cassa.categoria(), v = pg().v; if (!L.plu) L.plu = {}; var d = L.plu[c] || (L.plu[c] = { p: {}, x: [] }); d.p = {}; v.forEach(function (y) { if (!y.x) d.p[y.o.id] = [y.r, y.c]; else { y.o.r = y.r; y.o.c = y.c; } }); cambiato = true; Cassa.layout(L); return d;
  }
  function sulPosto(o, r, c) { var d = L.plu[Cassa.categoria()]; if (o.k) { o.r = r; o.c = c; delete o.dd; } else d.p[o.id] = [r, c]; }
  function qui(o) { var q = o.k ? [o.r, o.c] : L.plu[Cassa.categoria()].p[o.id]; return { r: q[0], c: q[1], l: o.largh || 1, a: o.alt || 1 }; }
  function sopra(a, b) { return a.r < b.r + b.a && b.r < a.r + a.a && a.c < b.c + b.l && b.c < a.c + a.l; }
  function altri(o) { return extraQui().concat(lista('p')).filter(function (y) { return y !== o; }); }
  /* Mette un tasto in una casella: chi c'era prende il posto lasciato libero, se ci sta, altrimenti la casella vuota piu' vicina */
  function posa(o, r, c, col, gia) {      // gia: i posti sono stati fissati prima di cambiare la misura del tasto
    if (!gia) G(); var prima = qui(o); sulPosto(o, r, c); var io = qui(o), spostati = altri(o).filter(function (y) { return sopra(qui(y), io); }), fermi = altri(o).filter(function (y) { return spostati.indexOf(y) < 0; });
    spostati.forEach(function (y) {
      var q = qui(y); function libera(r1, c1) { var n = { r: r1, c: c1, l: q.l, a: q.a }; return c1 + q.l <= col && !sopra(n, io) && !fermi.some(function (z) { return sopra(qui(z), n); }); }
      var best = null; if (libera(prima.r, prima.c)) best = { r: prima.r, c: prima.c }; else for (var r2 = Math.max(0, q.r - 12); r2 < q.r + 40; r2++) for (var c2 = 0; c2 < col; c2++) { var dist = Math.abs(r2 - q.r) * 1.5 + Math.abs(c2 - q.c); if ((!best || dist < best.d) && libera(r2, c2)) best = { r: r2, c: c2, d: dist }; }
      sulPosto(y, best.r, best.c); fermi.push(y);
    });
  }
  function casella(m, col, l) { var f = $('#prod'), b = f.getBoundingClientRect(), w = (f.clientWidth - 21 + Temi.passo().x) / col, h = (Number(L.prod_alt) || 96) + Temi.passo().y; return { c: Math.max(0, Math.min(col - l, Math.round((m.x - b.left - 12) / w))), r: Math.max(0, Math.round((m.y - b.top - 12 + f.scrollTop) / h)), w: w, h: h }; }
  function mostraArrivo(q, l, a) { var i = $('#prod .arrivoP'); if (!q) { if (i) i.remove(); return; } if (!i) { i = document.createElement('i'); i.className = 'arrivoP'; $('#prod').appendChild(i); } i.style.gridArea = (q.r + 1) + '/' + (q.c + 1) + '/span ' + a + '/span ' + l; }
  function suProd(m) { var s = document.elementFromPoint(m.clientX, m.clientY); return s && s.closest('#prod'); }
  /* Tasti aggiunti che si vedono in questa pagina: i suoi e quelli fissi su tutte */
  function extraQui() { return ((L.plu && L.plu[Cassa.categoria()] || { x: [] }).x).concat(L.fissi || []); }
  function fisso(x) { return (L.fissi || []).indexOf(x) >= 0; }
  /* Su tutte le pagine: gli stessi tasti messi a mano nelle altre si tolgono, altrimenti sarebbero doppi */
  function fissa(x, si) {
    var qui0 = G(); togliX(x); if (!si) { qui0.x.push(x); cambiato = true; return; } Object.keys(L.plu || {}).forEach(function (c) { var d = L.plu[c]; d.x = d.x.filter(function (y) { return !(y.t === x.t && y.id === x.id); }); }); L.fissi = (L.fissi || []).filter(function (y) { return !(y.t === x.t && y.id === x.id); }).concat(x); cambiato = true;
  }
  function extraDi(k) { return extraQui().filter(function (y) { return y.k === k; })[0]; }
  function pulito(x) { var o = {}; ['t', 'id', 'scritta', 'colore', 'testo_colore', 'testo_dim'].forEach(function (k) { if (x[k] !== undefined) o[k] = x[k]; }); return o; }
  function nuovaK() { return 'k' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }
  function afferraP(e) {
    var el = e.target.closest('[data-p],[data-x],[data-pv]'), x0 = e.clientX, y0 = e.clientY; if (!el) { sel = null; disegna(); pannello(); return; }
    if (el.dataset.pv) { var q0 = el.dataset.pv.split('_').map(Number), via = false; return segui(function (m) { if (Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) > 9) via = true; }, function (m) { if (!via && m.type === 'pointerup') aggiungiZ({ r: q0[0], c: q0[1] }); }); }
    e.preventDefault(); var ex = !!el.dataset.x, id = el.dataset.x || el.dataset.p, ridim = e.target.className === 'maniglia', cubo = el.getBoundingClientRect(), ombra = null, arrivo = null, zona = null, col = pg().col, mosso = false, foto = null; sel = { t: ex ? 'x' : 'p', id: id }; var x = oggetto(), l0 = Math.min(x.largh || 1, col), a0 = x.alt || 1;
    function muovi(m) {
      var dx = m.clientX - x0, dy = m.clientY - y0; if (!mosso && Math.abs(dx) + Math.abs(dy) < 7) return; if (!mosso) { mosso = true; G(); foto = JSON.stringify(L.plu[Cassa.categoria()].p) + '\n' + JSON.stringify(extraQui().map(function (y) { return [y.k, y.r, y.c]; })); }
      if (ridim) {
        var k = casella({ x: 0, y: 0 }, col, 1), io = qui(x), nl = Math.max(1, Math.min(6, col - io.c, Math.round((cubo.width + dx + Temi.passo().x) / k.w))), na = Math.max(1, Math.min(6, Math.round((cubo.height + dy + Temi.passo().y) / k.h))); if (nl === (x.largh || 1) && na === (x.alt || 1)) return;
        var d = L.plu[Cassa.categoria()], f = foto.split('\n'); d.p = JSON.parse(f[0]); JSON.parse(f[1]).forEach(function (z) { var y = extraDi(z[0]); y.r = z[1]; y.c = z[2]; delete y.dd; }); x.largh = nl; x.alt = na; io = qui(x); posa(x, io.r, io.c, col, true); anima(disegna); return;
      }
      if (!ombra) { ombra = solleva(el, cubo); el.classList.add('segnaposto'); } ombra.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)'; $$('#tast .arrivo,#zcMod .arrivo').forEach(function (b) { b.classList.remove('arrivo'); });
      zona = null; arrivo = null; if (suProd(m)) { var b = $('#prod').getBoundingClientRect(); if (m.clientY > b.bottom - 34) $('#prod').scrollTop += 14; else if (m.clientY < b.top + 26) $('#prod').scrollTop -= 14; arrivo = casella({ x: cubo.left + dx, y: cubo.top + dy }, col, l0); }
      else { var s = document.elementFromPoint(m.clientX, m.clientY), t = s && s.closest(ZV); if (t) { t.classList.add('arrivo'); zona = Number(t.dataset.zv); } } mostraArrivo(arrivo, l0, a0);
    }
    segui(muovi, function (m) {
      if (ombra) ombra.remove(); mostraArrivo(null); if (m.type === 'pointercancel' || ridim || !mosso) { disegna(); pannello(); return; }
      if (zona !== null) { if (!ex) avviso('I prodotti restano nella loro categoria: qui sotto vanno pagamenti, funzioni e sale.', 'errore'); else { togliX(x); var n = pulito(x); mettiZ(n, zona); sel = { t: 'z', id: zona }; } }
      else if (arrivo) posa(x, arrivo.r, arrivo.c, col); cambiato = true; anima(disegna); pannello();
    });
  }
  function togliX(x) { var l = fisso(x) ? L.fissi : L.plu[Cassa.categoria()].x; l.splice(l.indexOf(x), 1); }
  function passo(n, t, v) { return '<div class="passi riga"><span>' + t + '</span><button type="button" data-n="' + n + '" data-d="-1" aria-label="' + t + ': meno">−</button><b>' + v + '</b><button type="button" data-n="' + n + '" data-d="1" aria-label="' + t + ': più">+</button></div>'; }
  function segmenti(n, v, o) { return '<div class="segmenti" data-seg="' + n + '">' + o.map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (String(v) === String(x[0])) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function pannello() {
    var p = $('#pannLayout'), x = oggetto(); if (!p) return;
    if (x && (sel.t === 'z' || sel.t === 'x')) { var inPlu = sel.t === 'x';
      var dz = Cassa.datiZona(x) || { nome: 'Non più disponibile', colore: '#8a9a9f' }, cz = x.colore || dz.colore;
      p.innerHTML = '<h3>' + { pag: 'Pagamento', cont: 'Contanti ricevuti', sala: 'Sala', fun: 'Funzione' }[x.t] + '</h3><p class="nota">' + esc(dz.nome) + '. Trascinalo per spostarlo: se la casella è occupata si scambiano.</p><label>Scritta sul tasto<textarea name="scritta" rows="2" maxlength="40" placeholder="' + esc(dz.nome) + '">' + esc(x.scritta || '') + '</textarea></label>' + passo('testo_dim', 'Grandezza scritta', x.testo_dim ? x.testo_dim : 'auto') + passo('largh', 'Larghezza', x.largh || 1) + passo('alt', 'Altezza', x.alt || 1) + (inPlu ? '<label>Dove si vede</label>' + segmenti('ovunque', fisso(x), [['false', 'Solo qui'], ['true', 'Tutte le pagine']]) + (fisso(x) ? '<p class="nota">Sta nella stessa casella in ogni categoria: se lo sposti, lo cambi o lo togli qui, vale per tutte.</p>' : '') : '') + '<div class="due"><label>Colore tasto<input type="color" name="colore" value="' + esc(cz) + '"></label><label>Colore scritta<input type="color" name="testo_colore" value="' + esc(x.testo_colore || testoSu(cz)) + '"></label></div><button class="btn rosso largo" id="lVia">' + (inPlu && fisso(x) ? 'Togli da tutte le pagine' : 'Togli questo tasto') + '</button><button class="testo" id="lGen">Impostazioni generali</button>';
      ['scritta', 'colore', 'testo_colore'].forEach(function (n) { $('[name=' + n + ']', p).oninput = function () { if (this.value.trim()) x[n] = this.value; else delete x[n]; cambiato = true; disegna(); }; });
      $('#lVia').onclick = function () { if (inPlu) togliX(x); else togliZ(x); sel = null; cambiato = true; disegna(); pannello(); }; $('#lGen').onclick = function () { sel = null; disegna(); pannello(); };
    } else if (x) {
      var prod = sel.t === 'p', cat = prod && C.filter(function (c) { return c.id === x.categoria_id; })[0], col = x.colore || cat.colore;
      p.innerHTML = '<h3>' + (prod ? 'Prodotto' : x.padre_id ? 'Sottocategoria' : 'Categoria') + '</h3><p class="nota">' + esc(x.nome) + '</p><label>Scritta sul tasto<textarea name="scritta" rows="2" maxlength="80" placeholder="' + esc(x.nome) + '">' + esc(x.scritta || '') + '</textarea></label>' + passo('testo_dim', 'Grandezza scritta', x.testo_dim ? x.testo_dim : 'auto') + passo('largh', 'Larghezza', x.largh || 1) + passo('alt', 'Altezza', x.alt || 1) +
        '<div class="due"><label>Colore tasto<input type="color" name="colore" value="' + esc(col) + '"></label><label>Colore scritta<input type="color" name="testo_colore" value="' + esc(x.testo_colore || testoSu(col)) + '"></label></div>' + (!prod && L.tavolozza ? '<p class="nota">Adesso i colori delle categorie li decide la tavolozza: per usare questi scegli “I miei” nelle impostazioni generali.</p>' : '') + '<button class="btn chiaro largo" id="lAuto">Torna all’aspetto normale</button><button class="testo" id="lGen">Impostazioni generali</button>';
      $('[name=scritta]', p).oninput = function () { x.scritta = this.value.trim() ? this.value : null; cambiato = true; disegna(); };
      $('[name=colore]', p).oninput = function () { x.colore = this.value; cambiato = true; disegna(); }; $('[name=testo_colore]', p).oninput = function () { x.testo_colore = this.value; cambiato = true; disegna(); };
      $('#lAuto').onclick = function () { x.scritta = x.testo_dim = x.testo_colore = null; if (prod) x.colore = null; x.largh = x.alt = 1; cambiato = true; anima(disegna); pannello(); }; $('#lGen').onclick = function () { sel = null; disegna(); pannello(); };
    } else {
      var lato = L.cat_pos !== 'su' && L.cat_pos !== 'giu';
      var ST = ['tema', 'Del tema']; p.innerHTML = '<h3>Stile</h3>' + Temi.galleria(L.tema) + passo('spazio', 'Spazio tra i tasti', Temi.spazio(L)) + '<label>Colori delle categorie</label>' + Temi.tavolozze(L.tavolozza) + '<label>Angoli</label>' + segmenti('angoli', L.angoli || 'tema', [ST, ['q', 'Squadrati'], ['m', 'Morbidi'], ['t', 'Più morbidi']]) + '<label>Ombre</label>' + segmenti('ombre', L.ombre || 'tema', [ST, ['no', 'Nessuna'], ['li', 'Leggere'], ['fo', 'Forti']]) + '<label>Sfumature</label>' + segmenti('sfum', L.sfum || 'tema', [ST, ['no', 'Nessuna'], ['li', 'Leggere'], ['lu', 'Lucide']]) + '<h3>Barre tra le colonne</h3><p class="nota">In vendita si trascinano per allargare o stringere categorie, conto e tastiera. Ogni dispositivo ricorda le sue misure; due tocchi sulla barra rimettono quella di partenza.</p>' + segmenti('barre', L.barre || 'si', [['si', 'Si spostano'], ['no', 'Bloccate']]) + '<button class="btn chiaro largo" id="lBarre">Rimetti le barre come all’inizio</button><h3>Categorie</h3><label>Posizione</label>' + segmenti('cat_pos', L.cat_pos || 'sx', [['sx', 'Sinistra'], ['dx', 'Destra'], ['su', 'Sopra'], ['giu', 'Sotto']]) + (lato ? passo('cat_largh', 'Larghezza barra', Number(L.cat_largh) || 158) : '') + passo('cat_col', 'Colonne', Number(L.cat_col) || (lato ? 1 : 'auto')) + passo('cat_alt', 'Altezza tasti', Number(L.cat_alt) || 64) +
        '<h3>Prodotti</h3>' + passo('prod_col', 'Colonne', Number(L.prod_col) || 'auto') + passo('prod_alt', 'Altezza tasti', Number(L.prod_alt) || 96) + '<p class="nota">Il + mette pagamenti, funzioni e sale anche in mezzo ai prodotti di questa categoria.</p>' + (L.plu && L.plu[Cassa.categoria()] ? '<button class="btn chiaro largo" id="lPlu">Rimetti i prodotti di questa pagina in fila</button>' : '') + '<h3>Tastiera</h3><label>Dove sta</label>' + segmenti('tast_pos', L.tast_pos || 'sx', [['sx', 'Sotto, a sinistra'], ['dx', 'Sotto, a destra'], ['conto', 'Nel conto']]) + '<p class="nota">“Nel conto” la mette sopra il totale e lascia più spazio ai prodotti. Il tasto rosso con la calcolatrice la nasconde e la fa tornare, dovunque sia.</p><h3>Tasti del conto</h3><p class="nota">Sono qui sotto, divisi tra banco e tavolo: toccali per cambiarli o toglierli, trascinali dove vuoi, anche tra i prodotti o accanto alla tastiera. Le file vuote spariscono e il conto si vede più lungo.</p>' + passo('c_col', 'Colonne', K(qualeC).col) + passo('c_rig', 'File', K(qualeC).rig) + '<button class="btn chiaro largo" id="lConto">Rimetti i tasti del conto come all’inizio</button><h3>Tasti accanto alla tastiera</h3><p class="nota">Tocca una casella con il + per metterci pagamenti, funzioni o sale. Ogni tasto si trascina dove vuoi, anche da una zona all’altra, e si ingrandisce tirando l’angolo.</p><label>Zona sopra</label>' + passo('z_col', 'Colonne', Z().col) + passo('z_rig', 'File', Z().rig) + '<label>Zona sotto (si vede anche senza tastiera)</label>' + passo('b_col', 'Colonne', B().col) + passo('b_rig', 'File', B().rig) + '<label>Zona sopra, a tastiera chiusa</label>' + segmenti('z_su', !!Z().su_chiusa, [['false', 'Nascosta'], ['true', 'Visibile']]) + '<label>Pagamenti della zona sotto</label>' + segmenti('z_pag', !!Z().senza_pag, [['false', 'Sempre'], ['true', 'Solo senza tastiera']]) + '<button class="btn chiaro largo" id="lZona">Rimetti questi tasti come all’inizio</button><h3>Scritte</h3>' + segmenti('centro', !!L.centro, [['false', 'A sinistra'], ['true', 'Al centro']]) + segmenti('senza_prezzo', !!L.senza_prezzo, [['false', 'Con prezzo'], ['true', 'Senza prezzo']]) + '<button class="btn chiaro largo" id="lZero">Ripristina le misure</button>';
      if ($('#lPlu')) $('#lPlu').onclick = function () { delete L.plu[Cassa.categoria()]; cambiato = true; disegna(); pannello(); };
      $('#lBarre').onclick = function () { Barre.togli(); disegna(); avviso('Barre rimesse come all’inizio su questo dispositivo'); };
      $('#lConto').onclick = function () { delete Z()[qualeC]; cambiato = true; disegna(); pannello(); };
      $('#lZona').onclick = function () { L.zona = { nt: 1, col: 7, rig: 3, v: [], cb: K('cb'), ct: K('ct') }; cambiato = true; disegna(); pannello(); };
      $('#lZero').onclick = function () { var st = {}; ['tema', 'tavolozza', 'angoli', 'ombre', 'sfum', 'spazio', 'barre', 'tast_pos'].forEach(function (k) { if (L[k] !== undefined) st[k] = L[k]; }); L = Object.assign({ zona: Z(), plu: L.plu || {} }, L.fissi ? { fissi: L.fissi } : {}, st); cambiato = true; anima(disegna); pannello(); };
    }
    p.onclick = function (e) {
      var b = e.target.closest('[data-n],[data-v]'); if (!b) return; cambiato = true;
      if (b.dataset.v && b.parentNode.dataset.seg === 'ovunque') { var vo = b.dataset.v === 'true'; if (vo !== fisso(x)) fissa(x, vo); disegna(); pannello(); return; }
      if (sel && sel.t === 'z' && (b.dataset.n === 'largh' || b.dataset.n === 'alt')) { var dl = Number(b.dataset.d), la = b.dataset.n === 'largh'; misura(x, (x.largh || 1) + (la ? dl : 0), (x.alt || 1) + (la ? 0 : dl)); disegna(); pannello(); return; }
      if (/^[zbc]_(col|rig)$/.test(b.dataset.n || '')) { misuraZ(b.dataset.n, Number(b.dataset.d)); disegna(); pannello(); return; } if (b.dataset.v && b.parentNode.dataset.seg === 'z_su') { Z().su_chiusa = b.dataset.v === 'true'; disegna(); pannello(); return; } if (b.dataset.v && b.parentNode.dataset.seg === 'z_pag') { Z().senza_pag = b.dataset.v === 'true'; disegna(); pannello(); return; }
      if (b.dataset.v) { var n = b.parentNode.dataset.seg; L[n] = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v; if (n === 'cat_pos') delete L.cat_col; if (n === 'tast_pos') { Cassa.layout(L); Cassa.disTast(); } if (L.tavolozza === 'miei') delete L.tavolozza; if (n === 'tema') { delete L.angoli; delete L.ombre; delete L.sfum; } }
      else { var d = Number(b.dataset.d), k = b.dataset.n, M = { spazio: [0, 16, 1, 4], testo_dim: [10, 60, 2, 18], largh: [1, 6, 1, 1], alt: [1, 6, 1, 1], cat_largh: [110, 460, 20, 158], cat_col: [1, 10, 1, lato ? 1 : Cassa.griglie().cat], cat_alt: [44, 200, 8, 64], prod_col: [1, 12, 1, Cassa.griglie().prod], prod_alt: [56, 240, 8, 96] }[k], o = x && k in { testo_dim: 1, largh: 1, alt: 1 } ? x : L; if (k === 'cat_col' && lato) M[1] = 4; if (k === 'cat_largh') Barre.togli('cat'); var cqG = 0; if (x && (sel.t === 'p' || sel.t === 'x') && (k === 'largh' || k === 'alt') && L.plu && L.plu[Cassa.categoria()]) { G(); cqG = pg().col; } o[k] = Math.max(M[0], Math.min(M[1], (k === 'spazio' ? Temi.spazio(L) : Number(o[k]) || M[3]) + d * M[2])); if (k === 'prod_col' && L.plu) { var serve = 0; Object.keys(L.plu).forEach(function (c) { var q = L.plu[c]; P.forEach(function (y) { if (q.p[y.id] && y.categoria_id === c) serve = Math.max(serve, q.p[y.id][1] + (y.largh || 1)); }); q.x.forEach(function (y) { serve = Math.max(serve, (typeof y.dd === 'number' ? y.dd : y.c) + (y.largh || 1)); }); }); if (L.prod_col < serve) { L.prod_col = serve; avviso('Ci sono tasti fino alla colonna ' + serve + ': spostali prima di toglierla.', 'errore'); } }
        if (x && (sel.t === 'p' || sel.t === 'x') && (k === 'largh' || k === 'alt') && L.plu && L.plu[Cassa.categoria()]) { var cq = cqG, qx = qui(x); if (qx.c + qx.l > cq) sulPosto(x, qx.r, Math.max(0, cq - qx.l)); qx = qui(x); posa(x, qx.r, qx.c, cq, true); } }
      anima(disegna); pannello();
    };
  }
  return { apri: apri };
})();
