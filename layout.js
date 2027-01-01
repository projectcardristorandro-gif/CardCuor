/* Modifica del layout dei tasti, fatta sulla cassa stessa: si trascina, si allarga, si cambia la scritta */
var Layout = (function () {
  var C, P, L, sel = null, cambiato = false;
  var CAMPI = ['scritta', 'largh', 'alt', 'testo_dim', 'testo_colore', 'colore'];
  function copia(l) { return l.map(function (x) { return JSON.parse(JSON.stringify(x)); }); }
  function apri() {
    C = copia(Cassa.categorie()); P = copia(Cassa.prodotti()); L = JSON.parse(JSON.stringify(Cassa.layout())); sel = null; cambiato = false;
    $('#app').classList.add('modificaLayout'); var b = document.createElement('div'); b.id = 'barraLayout'; b.innerHTML = '<b>Modifica layout</b><span>Trascina i tasti per spostarli, tira l’angolo per ingrandirli, toccali per cambiarli. Il + aggiunge pagamenti, funzioni e sale.</span><button class="btn chiaro" id="lAnn">Annulla</button><button class="btn verde" id="lSal">Salva layout</button>'; $('#app').appendChild(b);
    var p = document.createElement('aside'); p.id = 'pannLayout'; p.className = 'pannello'; $('#app').appendChild(p);
    $('#lAnn').onclick = async function () { if (cambiato && !await chiedi('Lasciare senza salvare?', 'Le modifiche al layout andranno perse.', 'Non salvare', true)) return; esci(); }; $('#lSal').onclick = function () { conBlocco(this, salva); };
    $('#cat').addEventListener('pointerdown', afferra); $('#sottoCat').addEventListener('pointerdown', afferra); $('#prod').addEventListener('pointerdown', afferraP); $('#tast').addEventListener('pointerdown', afferraZ); $('#app').addEventListener('click', ferma, true); disegna(); pannello();
  }
  function esci() { $('#app').classList.remove('modificaLayout'); $('#cat').removeEventListener('pointerdown', afferra); $('#sottoCat').removeEventListener('pointerdown', afferra); $('#prod').removeEventListener('pointerdown', afferraP); $('#tast').removeEventListener('pointerdown', afferraZ); $('#app').removeEventListener('click', ferma, true); $('#barraLayout').remove(); $('#pannLayout').remove(); conBlocco(null, Cassa.ricarica); }
  /* In modifica i tasti non devono vendere */
  function ferma(e) { if (e.target.closest('#cat,#sottoCat,#prod,#tast')) { e.stopPropagation(); e.preventDefault(); } }
  async function salva() {
    function riga(x, i) { var o = { id: x.id, ordine: i }; CAMPI.forEach(function (k) { o[k] = x[k] === undefined ? null : x[k]; }); o.largh = x.largh || 1; o.alt = x.alt || 1; return o; }
    Object.keys(L.plu || {}).forEach(function (c) { if (!C.some(function (x) { return x.id === c; })) { delete L.plu[c]; return; } var d = L.plu[c]; Object.keys(d.p).forEach(function (k) { if (!P.some(function (p) { return p.id === k && p.categoria_id === c; })) delete d.p[k]; }); });
    var pp = []; C.forEach(function (c) { var d = L.plu && L.plu[c.id]; P.filter(function (p) { return p.categoria_id === c.id; }).sort(function (a, b) { if (!d) return 0; var x = d.p[a.id] || [9999, 0], y = d.p[b.id] || [9999, 0]; return x[0] - y[0] || x[1] - y[1]; }).forEach(function (p, i) { pp.push(riga(p, i)); }); });
    if (L.zona && JSON.stringify(L.zona.basso) === JSON.stringify(Cassa.bassoBase())) delete L.zona.basso;   // non toccata: continua a seguire i pagamenti di Admin
    await rpc('layout_salva', { p_layout: L, p_categorie: C.map(riga), p_prodotti: pp }); avviso('Layout salvato: vale per tutte le casse'); esci();
  }
  function lista(tipo) { return tipo === 'c' ? C : P.filter(function (p) { return p.categoria_id === Cassa.categoria(); }); }
  function oggetto() { if (sel && sel.t === 'z') return trovaZ(sel.id); if (sel && sel.t === 'x') return extraDi(sel.id); return sel && (sel.t === 'c' ? C : P).filter(function (x) { return x.id === sel.id; })[0]; }
  function disegna() {
    Cassa.layout(L); $('#tast').classList.toggle('soloF', !!Z().senza_pag); Cassa.disZona(sel && sel.t === 'z' ? sel.id : -1); var g = Cassa.griglie(), c = C.filter(function (x) { return x.id === Cassa.categoria(); })[0], l = lista('p');
    Cassa.disCateg(C, g.cat, true); disPlu(c, l, g.prod);
    $$('#cat button,#sottoCat button,#prod button:not(.libera)').forEach(function (b) { b.insertAdjacentHTML('beforeend', '<i class="maniglia"></i>'); if (sel && (b.dataset.c === sel.id || b.dataset.p === sel.id || b.dataset.x === sel.id)) b.classList.add('scelto'); });
  }
  function disPlu(c, l, col) {
    var f = $('#prod'), g = Cassa.paginaPlu(c.id, l, col), n = Math.max(g.righe + 1, Math.floor((f.clientHeight - 16) / ((Number(L.prod_alt) || 96) + Temi.passo().y))), h = ''; f.style.gridTemplateColumns = 'repeat(' + g.col + ',minmax(0,1fr))';
    g.v.forEach(function (y) { h += y.x ? Cassa.tastoExtra(y.o, g.col, y, true) : Cassa.tastoProd(y.o, c, g.col, y); });
    for (var r = 0; r < n; r++) for (var k = 0; k < g.col; k++) if (g.entra(r, k, 1, 1)) h += '<button type="button" class="libera" data-pv="' + r + '_' + k + '" aria-label="Casella vuota: aggiungi un tasto" style="grid-area:' + (r + 1) + '/' + (k + 1) + '">+</button>'; f.innerHTML = h;
  }
  /* ---- zona sopra i pagamenti: caselle vuote da riempire, tasti che si spostano da una casella all'altra */
  function Z() { if (!L.zona) L.zona = JSON.parse(JSON.stringify(Cassa.zona())); return L.zona; }
  function B() { if (!Z().basso) Z().basso = JSON.parse(JSON.stringify(Cassa.bassoBase())); return Z().basso; }
  function dove(p) { return p >= Cassa.SOTTO ? B() : Z(); }
  function trovaZ(p) { return dove(p).v.filter(function (x) { return x.p === p; })[0]; }
  function togliZ(x) { var v = dove(x.p).v; v.splice(v.indexOf(x), 1); }
  function mettiZ(x, p) { x.p = p; dove(p).v.push(x); }
  function afferraZ(e) {
    var el = e.target.closest('[data-zp],[data-zv]'); if (!el) return; e.preventDefault(); var vuota = el.dataset.zv !== undefined, p0 = Number(vuota ? el.dataset.zv : el.dataset.zp), x0 = e.clientX, y0 = e.clientY, ombra = null, cubo = el.getBoundingClientRect(), arrivo = null, arrivoP = null;
    function muovi(m) {
      var dx = m.clientX - x0, dy = m.clientY - y0; if (vuota || !ombra && Math.abs(dx) + Math.abs(dy) < 7) return;
      if (!ombra) { ombra = el.cloneNode(true); ombra.className = 'ts tastoZ trascinato'; ombra.style.cssText += ';width:' + cubo.width + 'px;height:' + cubo.height + 'px;left:' + cubo.left + 'px;top:' + cubo.top + 'px'; document.body.appendChild(ombra); el.classList.add('segnaposto'); }
      ombra.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)'; var s = document.elementFromPoint(m.clientX, m.clientY), t = s && s.closest('#tast [data-zp],#tast [data-zv]'); $$('#tast .arrivo').forEach(function (b) { b.classList.remove('arrivo'); }); arrivo = t ? Number(t.dataset.zv !== undefined ? t.dataset.zv : t.dataset.zp) : null; if (t && arrivo !== p0) t.classList.add('arrivo'); arrivoP = !t && suProd(m) ? casella({ x: m.clientX - 40, y: m.clientY - 40 }, pg().col, 1) : null; mostraArrivo(arrivoP, 1, 1);
    }
    function lascia(m) {
      document.removeEventListener('pointermove', muovi); document.removeEventListener('pointerup', lascia); document.removeEventListener('pointercancel', lascia); if (ombra) ombra.remove(); mostraArrivo(null); if (m.type === 'pointercancel') { disegna(); return; }
      if (ombra && arrivoP) { var xp = trovaZ(p0), np = pulito(xp); np.k = nuovaK(); togliZ(xp); var gp = G(), cp = pg().col; np.r = 9999; np.c = 0; gp.x.push(np); posa(np, arrivoP.r, arrivoP.c, cp); sel = { t: 'x', id: np.k }; cambiato = true; disegna(); pannello(); return; }
      if (vuota) return aggiungiZ(p0); if (ombra && arrivo !== null && arrivo !== p0) { var a = trovaZ(p0), b = trovaZ(arrivo); togliZ(a); if (b) { togliZ(b); mettiZ(b, p0); } mettiZ(a, arrivo); cambiato = true; p0 = arrivo; } sel = { t: 'z', id: p0 }; disegna(); pannello();
    }
    document.addEventListener('pointermove', muovi); document.addEventListener('pointerup', lascia); document.addEventListener('pointercancel', lascia);
  }
  function aggiungiZ(p) {
    var T = [['pag', 'Pagamenti', 'Incassa con un tocco, anche con le banconote'], ['fun', 'Funzioni', 'Preconto, sconto, dividi, comanda, movimenti…'], ['sala', 'Sale', 'Apre direttamente la sala scelta']], v = finestra('Cosa metto in questa casella?', T.map(function (t) { return '<button class="scelta" data-t="' + t[0] + '"><span><b>' + t[1] + '</b><small>' + t[2] + '</small></span></button>'; }).join(''), [{ t: 'Annulla' }]);
    $('.corpo', v).onclick = function (e) { var b = e.target.closest('[data-t]'); if (!b) return; v.chiudi(); scegliZ(p, b.dataset.t, T.filter(function (t) { return t[0] === b.dataset.t; })[0][1]); };
  }
  function scegliZ(p, tipo, titolo) {
    var l = Cassa.scelteZona(tipo), ord = [], v = finestra(titolo, l.length ? '<p class="nota">Toccane uno o più: vanno nelle caselle libere partendo da quella che hai scelto.</p><div class="zScelte">' + l.map(function (x, i) { var d = Cassa.datiZona(x); return d ? '<button type="button" data-i="' + i + '" aria-pressed="false" style="background:' + esc(d.colore) + ';color:' + testoSu(d.colore) + '">' + esc(d.nome) + '</button>' : ''; }).join('') + '</div>' : '<p class="vuoto">' + (tipo === 'sala' ? 'Non ci sono ancora sale: creale da Sala, Modifica sala.' : 'Niente da scegliere.') + '</p>', [{ t: 'Indietro', f: function () { setTimeout(function () { aggiungiZ(p); }, 0); } }, { t: 'Metti', c: '', f: function () {
      if (!ord.length) { avviso('Tocca almeno un tasto.', 'errore'); return false; } if (p.r !== undefined) { var gx = pg(), rr = p.r, cc = p.c, primo = null, dd = G(); ord.forEach(function (i) { while (!gx.entra(rr, cc, 1, 1)) { cc++; if (cc >= gx.col) { cc = 0; rr++; } } var nx = { k: nuovaK(), t: l[i].t, id: l[i].id, r: rr, c: cc }; dd.x.push(nx); primo = primo || nx.k; cc++; if (cc >= gx.col) { cc = 0; rr++; } }); sel = { t: 'x', id: primo }; disegna(); pannello(); return; }
      var z = dove(p), da = p >= Cassa.SOTTO ? Cassa.SOTTO : 0, n = z.col * z.rig, libere = [], k; for (k = 0; k < n; k++) { var q = da + (p - da + k) % n; if (!z.v.some(function (x) { return x.p === q; })) libere.push(q); }
      if (ord.length > libere.length) { avviso('Le caselle libere sono ' + libere.length + ': togli qualche scelta o aggiungi una fila.', 'errore'); return false; } ord.forEach(function (i, j) { z.v.push({ p: libere[j], t: l[i].t, id: l[i].id }); }); cambiato = true; sel = { t: 'z', id: p }; disegna(); pannello(); } }], 'larga');
    if ($('.zScelte', v)) $('.zScelte', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (!b) return; var i = Number(b.dataset.i), j = ord.indexOf(i); if (j < 0) ord.push(i); else ord.splice(j, 1); b.setAttribute('aria-pressed', String(j < 0)); $$('.azioni .btn', v)[1].textContent = ord.length > 1 ? 'Metti ' + ord.length + ' tasti' : 'Metti'; };
  }
  /* Cambia colonne o file senza perdere tasti: ognuno resta nella sua colonna e fila */
  function misuraZ(k, d) {
    var sotto = k.charAt(0) === 'b', z = sotto ? B() : Z(), da = sotto ? Cassa.SOTTO : 0, col = z.col, rig = z.rig, perCol = k.slice(2) === 'col'; if (perCol) col = Math.max(3, Math.min(10, col + d)); else rig = Math.max(1, Math.min(4, rig + d)); if (z.v.some(function (x) { return (x.p - da) % z.col >= col || Math.floor((x.p - da) / z.col) >= rig; })) return avviso('Prima sposta o togli i tasti dell’ultima ' + (perCol ? 'colonna' : 'fila') + '.', 'errore');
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
    var c = Cassa.categoria(), v = pg().v; if (!L.plu) L.plu = {}; var d = L.plu[c] || (L.plu[c] = { p: {}, x: [] }); d.p = {}; v.forEach(function (y) { if (!y.x) d.p[y.o.id] = [y.r, y.c]; }); cambiato = true; Cassa.layout(L); return d;
  }
  function sulPosto(o, r, c) { var d = L.plu[Cassa.categoria()]; if (o.k) { o.r = r; o.c = c; } else d.p[o.id] = [r, c]; }
  function qui(o) { var q = o.k ? [o.r, o.c] : L.plu[Cassa.categoria()].p[o.id]; return { r: q[0], c: q[1], l: o.largh || 1, a: o.alt || 1 }; }
  function sopra(a, b) { return a.r < b.r + b.a && b.r < a.r + a.a && a.c < b.c + b.l && b.c < a.c + a.l; }
  function altri(o) { return L.plu[Cassa.categoria()].x.concat(lista('p')).filter(function (y) { return y !== o; }); }
  /* Mette un tasto in una casella: chi c'era prende il posto lasciato libero, se ci sta, altrimenti la casella vuota piu' vicina */
  function posa(o, r, c, col) {
    G(); var prima = qui(o); sulPosto(o, r, c); var io = qui(o), spostati = altri(o).filter(function (y) { return sopra(qui(y), io); }), fermi = altri(o).filter(function (y) { return spostati.indexOf(y) < 0; });
    spostati.forEach(function (y) {
      var q = qui(y); function libera(r1, c1) { var n = { r: r1, c: c1, l: q.l, a: q.a }; return c1 + q.l <= col && !sopra(n, io) && !fermi.some(function (z) { return sopra(qui(z), n); }); }
      var best = null; if (libera(prima.r, prima.c)) best = { r: prima.r, c: prima.c }; else for (var r2 = Math.max(0, q.r - 12); r2 < q.r + 40; r2++) for (var c2 = 0; c2 < col; c2++) { var dist = Math.abs(r2 - q.r) * 1.5 + Math.abs(c2 - q.c); if ((!best || dist < best.d) && libera(r2, c2)) best = { r: r2, c: c2, d: dist }; }
      sulPosto(y, best.r, best.c); fermi.push(y);
    });
  }
  function casella(m, col, l) { var f = $('#prod'), b = f.getBoundingClientRect(), w = (f.clientWidth - 21 + Temi.passo().x) / col, h = (Number(L.prod_alt) || 96) + Temi.passo().y; return { c: Math.max(0, Math.min(col - l, Math.round((m.x - b.left - 12) / w))), r: Math.max(0, Math.round((m.y - b.top - 12 + f.scrollTop) / h)), w: w, h: h }; }
  function mostraArrivo(q, l, a) { var i = $('#prod .arrivoP'); if (!q) { if (i) i.remove(); return; } if (!i) { i = document.createElement('i'); i.className = 'arrivoP'; $('#prod').appendChild(i); } i.style.gridArea = (q.r + 1) + '/' + (q.c + 1) + '/span ' + a + '/span ' + l; }
  function suProd(m) { var s = document.elementFromPoint(m.clientX, m.clientY); return s && s.closest('#prod'); }
  function extraDi(k) { return ((L.plu && L.plu[Cassa.categoria()] || { x: [] }).x).filter(function (y) { return y.k === k; })[0]; }
  function pulito(x) { var o = {}; ['t', 'id', 'scritta', 'colore', 'testo_colore', 'testo_dim'].forEach(function (k) { if (x[k] !== undefined) o[k] = x[k]; }); return o; }
  function nuovaK() { return 'k' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }
  function afferraP(e) {
    var el = e.target.closest('[data-p],[data-x],[data-pv]'), x0 = e.clientX, y0 = e.clientY; if (!el) { sel = null; disegna(); pannello(); return; }
    if (el.dataset.pv) { var q0 = el.dataset.pv.split('_').map(Number), via = false; return segui(function (m) { if (Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) > 9) via = true; }, function (m) { if (!via && m.type === 'pointerup') aggiungiZ({ r: q0[0], c: q0[1] }); }); }
    e.preventDefault(); var ex = !!el.dataset.x, id = el.dataset.x || el.dataset.p, ridim = e.target.className === 'maniglia', cubo = el.getBoundingClientRect(), ombra = null, arrivo = null, zona = null, col = pg().col, mosso = false, foto = null; sel = { t: ex ? 'x' : 'p', id: id }; var x = oggetto(), l0 = Math.min(x.largh || 1, col), a0 = x.alt || 1;
    function muovi(m) {
      var dx = m.clientX - x0, dy = m.clientY - y0; if (!mosso && Math.abs(dx) + Math.abs(dy) < 7) return; if (!mosso) { mosso = true; G(); foto = JSON.stringify(L.plu[Cassa.categoria()].p) + '\n' + JSON.stringify(L.plu[Cassa.categoria()].x.map(function (y) { return [y.k, y.r, y.c]; })); }
      if (ridim) {
        var k = casella({ x: 0, y: 0 }, col, 1), io = qui(x), nl = Math.max(1, Math.min(6, col - io.c, Math.round((cubo.width + dx + Temi.passo().x) / k.w))), na = Math.max(1, Math.min(6, Math.round((cubo.height + dy + Temi.passo().y) / k.h))); if (nl === (x.largh || 1) && na === (x.alt || 1)) return;
        var d = L.plu[Cassa.categoria()], f = foto.split('\n'); d.p = JSON.parse(f[0]); JSON.parse(f[1]).forEach(function (z) { var y = extraDi(z[0]); y.r = z[1]; y.c = z[2]; }); x.largh = nl; x.alt = na; io = qui(x); posa(x, io.r, io.c, col); anima(disegna); return;
      }
      if (!ombra) { ombra = solleva(el, cubo); el.classList.add('segnaposto'); } ombra.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)'; $$('#tast .arrivo').forEach(function (b) { b.classList.remove('arrivo'); });
      zona = null; arrivo = null; if (suProd(m)) { var b = $('#prod').getBoundingClientRect(); if (m.clientY > b.bottom - 34) $('#prod').scrollTop += 14; else if (m.clientY < b.top + 26) $('#prod').scrollTop -= 14; arrivo = casella({ x: cubo.left + dx, y: cubo.top + dy }, col, l0); }
      else { var s = document.elementFromPoint(m.clientX, m.clientY), t = s && s.closest('#tast [data-zv]'); if (t) { t.classList.add('arrivo'); zona = Number(t.dataset.zv); } } mostraArrivo(arrivo, l0, a0);
    }
    segui(muovi, function (m) {
      if (ombra) ombra.remove(); mostraArrivo(null); if (m.type === 'pointercancel' || ridim || !mosso) { disegna(); pannello(); return; }
      if (zona !== null) { if (!ex) avviso('I prodotti restano nella loro categoria: qui sotto vanno pagamenti, funzioni e sale.', 'errore'); else { togliX(x); var n = pulito(x); mettiZ(n, zona); sel = { t: 'z', id: zona }; } }
      else if (arrivo) posa(x, arrivo.r, arrivo.c, col); cambiato = true; anima(disegna); pannello();
    });
  }
  function togliX(x) { var l = L.plu[Cassa.categoria()].x; l.splice(l.indexOf(x), 1); }
  function passo(n, t, v) { return '<div class="passi riga"><span>' + t + '</span><button type="button" data-n="' + n + '" data-d="-1" aria-label="' + t + ': meno">−</button><b>' + v + '</b><button type="button" data-n="' + n + '" data-d="1" aria-label="' + t + ': più">+</button></div>'; }
  function segmenti(n, v, o) { return '<div class="segmenti" data-seg="' + n + '">' + o.map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (String(v) === String(x[0])) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function pannello() {
    var p = $('#pannLayout'), x = oggetto(); if (!p) return;
    if (x && (sel.t === 'z' || sel.t === 'x')) { var inPlu = sel.t === 'x';
      var dz = Cassa.datiZona(x) || { nome: 'Non più disponibile', colore: '#8a9a9f' }, cz = x.colore || dz.colore;
      p.innerHTML = '<h3>' + { pag: 'Pagamento', cont: 'Contanti ricevuti', sala: 'Sala', fun: 'Funzione' }[x.t] + '</h3><p class="nota">' + esc(dz.nome) + '. Trascinalo per spostarlo: se la casella è occupata si scambiano.</p><label>Scritta sul tasto<textarea name="scritta" rows="2" maxlength="40" placeholder="' + esc(dz.nome) + '">' + esc(x.scritta || '') + '</textarea></label>' + passo('testo_dim', 'Grandezza scritta', x.testo_dim ? x.testo_dim : 'auto') + (inPlu ? passo('largh', 'Larghezza', x.largh || 1) + passo('alt', 'Altezza', x.alt || 1) : '') + '<div class="due"><label>Colore tasto<input type="color" name="colore" value="' + esc(cz) + '"></label><label>Colore scritta<input type="color" name="testo_colore" value="' + esc(x.testo_colore || testoSu(cz)) + '"></label></div><button class="btn rosso largo" id="lVia">Togli questo tasto</button><button class="testo" id="lGen">Impostazioni generali</button>';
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
        '<h3>Prodotti</h3>' + passo('prod_col', 'Colonne', Number(L.prod_col) || 'auto') + passo('prod_alt', 'Altezza tasti', Number(L.prod_alt) || 96) + '<p class="nota">Il + mette pagamenti, funzioni e sale anche in mezzo ai prodotti di questa categoria.</p>' + (L.plu && L.plu[Cassa.categoria()] ? '<button class="btn chiaro largo" id="lPlu">Rimetti i prodotti di questa pagina in fila</button>' : '') + '<h3>Tasti accanto alla tastiera</h3><p class="nota">Tocca una casella con il + per metterci pagamenti, funzioni o sale. Ogni tasto si trascina dove vuoi, anche da una zona all’altra.</p><label>Zona sopra</label>' + passo('z_col', 'Colonne', Z().col) + passo('z_rig', 'File', Z().rig) + '<label>Zona sotto (si vede anche senza tastiera)</label>' + passo('b_col', 'Colonne', B().col) + passo('b_rig', 'File', B().rig) + '<label>Zona sopra, a tastiera chiusa</label>' + segmenti('z_su', !!Z().su_chiusa, [['false', 'Nascosta'], ['true', 'Visibile']]) + '<label>Pagamenti della zona sotto</label>' + segmenti('z_pag', !!Z().senza_pag, [['false', 'Sempre'], ['true', 'Solo senza tastiera']]) + '<button class="btn chiaro largo" id="lZona">Rimetti questi tasti come all’inizio</button><h3>Scritte</h3>' + segmenti('centro', !!L.centro, [['false', 'A sinistra'], ['true', 'Al centro']]) + segmenti('senza_prezzo', !!L.senza_prezzo, [['false', 'Con prezzo'], ['true', 'Senza prezzo']]) + '<button class="btn chiaro largo" id="lZero">Ripristina le misure</button>';
      if ($('#lPlu')) $('#lPlu').onclick = function () { delete L.plu[Cassa.categoria()]; cambiato = true; disegna(); pannello(); };
      $('#lBarre').onclick = function () { Barre.togli(); disegna(); avviso('Barre rimesse come all’inizio su questo dispositivo'); };
      $('#lZona').onclick = function () { delete L.zona; cambiato = true; disegna(); pannello(); };
      $('#lZero').onclick = function () { var st = {}; ['tema', 'tavolozza', 'angoli', 'ombre', 'sfum', 'spazio', 'barre'].forEach(function (k) { if (L[k] !== undefined) st[k] = L[k]; }); L = Object.assign({ zona: Z(), plu: L.plu || {} }, st); cambiato = true; anima(disegna); pannello(); };
    }
    p.onclick = function (e) {
      var b = e.target.closest('[data-n],[data-v]'); if (!b) return; cambiato = true;
      if (/^[zb]_(col|rig)$/.test(b.dataset.n || '')) { misuraZ(b.dataset.n, Number(b.dataset.d)); disegna(); pannello(); return; } if (b.dataset.v && b.parentNode.dataset.seg === 'z_su') { Z().su_chiusa = b.dataset.v === 'true'; disegna(); pannello(); return; } if (b.dataset.v && b.parentNode.dataset.seg === 'z_pag') { Z().senza_pag = b.dataset.v === 'true'; disegna(); pannello(); return; }
      if (b.dataset.v) { var n = b.parentNode.dataset.seg; L[n] = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v; if (n === 'cat_pos') delete L.cat_col; if (L.tavolozza === 'miei') delete L.tavolozza; if (n === 'tema') { delete L.angoli; delete L.ombre; delete L.sfum; } }
      else { var d = Number(b.dataset.d), k = b.dataset.n, M = { spazio: [0, 16, 1, 4], testo_dim: [10, 60, 2, 18], largh: [1, 6, 1, 1], alt: [1, 6, 1, 1], cat_largh: [110, 460, 20, 158], cat_col: [1, 10, 1, lato ? 1 : Cassa.griglie().cat], cat_alt: [44, 200, 8, 64], prod_col: [1, 12, 1, Cassa.griglie().prod], prod_alt: [56, 240, 8, 96] }[k], o = x && k in { testo_dim: 1, largh: 1, alt: 1 } ? x : L; if (k === 'cat_col' && lato) M[1] = 4; if (k === 'cat_largh') Barre.togli('cat'); o[k] = Math.max(M[0], Math.min(M[1], (k === 'spazio' ? Temi.spazio(L) : Number(o[k]) || M[3]) + d * M[2])); if (k === 'prod_col' && L.plu) { var serve = 0; Object.keys(L.plu).forEach(function (c) { var q = L.plu[c]; P.forEach(function (y) { if (q.p[y.id] && y.categoria_id === c) serve = Math.max(serve, q.p[y.id][1] + (y.largh || 1)); }); q.x.forEach(function (y) { serve = Math.max(serve, y.c + (y.largh || 1)); }); }); if (L.prod_col < serve) { L.prod_col = serve; avviso('Ci sono tasti fino alla colonna ' + serve + ': spostali prima di toglierla.', 'errore'); } }
        if (x && (sel.t === 'p' || sel.t === 'x') && (k === 'largh' || k === 'alt') && L.plu && L.plu[Cassa.categoria()]) { var cq = pg().col, qx = qui(x); if (qx.c + qx.l > cq) sulPosto(x, qx.r, Math.max(0, cq - qx.l)); qx = qui(x); posa(x, qx.r, qx.c, cq); } }
      anima(disegna); pannello();
    };
  }
  return { apri: apri };
})();
