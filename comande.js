/* Comande: che cosa stampa ogni centro di produzione, come taglia la carta e com'e' fatto il foglio */
var Comande = (function () {
  var GRANDEZZE = ['', 'Normale', 'Alta', 'Larga', 'Grande', 'Molto grande'], TAGLI = [['completa', 'Completa: un foglio solo'], ['turno', 'Taglia a ogni turno'], ['prodotto', 'Taglia a ogni prodotto']], RESO = [['no', 'Nessun resoconto'], ['suo', 'Solo di questo centro'], ['tutti', 'Di tutti i centri'], ['scelti', 'Dei centri che scelgo']];
  /* chiave, nome, grandezza, grassetto, si stampa, spiegazione */
  var VOCI = [
    ['Testata', [['ordinamento', 'Tipo ordinamento della stampa'], ['testata', 'Testata della stampa', 4, 1, 1, 'Il nome del centro di produzione'], ['dicitura', 'Dicitura sala, asporto o tavolo', 4, 1, 1, 'La parola TAVOLO, ASPORTO o CONTO'], ['tavolo', 'Indicazione del tavolo', 4, 1, 1, 'Il nome del tavolo o il numero del conto'], ['pren_numero', 'Numero della prenotazione', 4, 1, 1, 'Il numero dell’asporto'], ['pren_data', 'Data della prenotazione', 4, 1, 1, 'Giorno e ora di ritiro'], ['cliente', 'Dati del cliente', 2, 1, 1, 'Nome, telefono, indirizzo e nota dell’asporto'], ['sala', 'Indicazione della sala', 1, 1, 1], ['numero', 'Numero comanda o coperti', 1, 1, 1], ['operatore', 'Operatore e ora', 1, 0, 1]]],
    ['Turni', [['turno', 'Separatore del turno', 1, 1, 1], ['turno_sala', 'Sala all’interno del turno', 1, 0, 0], ['turno_tavolo', 'Tavolo all’interno del turno', 1, 0, 0], ['da_avanzare', 'Con turni ancora da avanzare', 1, 0, 0, 'L’elenco dei turni che la cucina deve aspettare'], ['avanti', 'Avanti turno', 4, 1, 1], ['riepilogo_turni', 'Riepilogo turni su avanti turno (testata)', 1, 0, 0], ['altra', 'Articolo di altra stampante (gestione turni)', 1, 0, 0, 'Cosa prepara per lo stesso ordine un altro centro']]],
    ['Prodotti', [['articolo', 'Dettaglio articolo', 4, 1, 1], ['importo', 'Articolo con importo', 4, 1, 0, 'Prende il posto del dettaglio e aggiunge il prezzo'], ['reparto', 'Descrizione reparto', 1, 1, 0, 'La categoria, prima dei suoi prodotti'], ['gruppo', 'Descrizione gruppo', 1, 1, 1, 'Il centro di produzione, nei resoconti di più centri'], ['cancellazione', 'Cancellazione articolo', 4, 1, 1], ['ingredienti', 'Ingredienti', 1, 0, 0, 'Quelli scritti nella scheda del prodotto'], ['variazioni', 'Variazioni', 1, 1, 1], ['messaggio', 'Messaggio o menu', 1, 1, 1, 'La nota scritta sulla riga'], ['memo', 'Memo nel piede della comanda', 1, 1, 1]]]
  ], PIATTE = VOCI.reduce(function (a, g) { return a.concat(g[1]); }, []);
  function stile(L, k) { var v = PIATTE.filter(function (x) { return x[0] === k; })[0], s = (L.stili || {})[k] || {}; return { g: s.g || v[2], b: s.b === undefined ? !!v[3] : !!s.b, s: s.s === undefined ? !!v[4] : !!s.s }; }
  function giorno(d) { d = new Date(d); return ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'][d.getDay()] + ' ' + ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + ' ORE ' + ora(d); }
  function ora(d) { d = new Date(d); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function trova(l, id) { return l.filter(function (x) { return x.id === id; })[0]; }
  /* Centri che preparano un prodotto: quello della categoria e, se c'e', il secondo del prodotto */
  function centri(p, A) { var k = p && trova(A.cate, p.categoria_id), l = [k && k.stampante_id, p && p.stampante2_id]; return l.filter(function (x, i) { return x && l.indexOf(x) === i && trova(A.stam, x); }); }

  /* ---- il foglio. o = ordine: { dicitura, tavolo, sala, coperti, comanda, operatore, creato_il, asporto, avviso, copia, attesa } */
  function foglio(o, st, A) {
    var L = A.imp.comande || {}, p = EscPos.crea(Number(st.colonne) || 48), primo = true;
    function s(k, t, centro, altro) { var x = stile(L, k); if (!x.s || !t) return false; if (altro) p.coppia(t, altro, { g: x.g, forte: x.b }); else p.riga(t, { g: x.g, forte: x.b, centro: centro }); return true; }
    /* Pezzi vicini con lo stesso aspetto stanno sulla stessa riga: TAVOLO 5 */
    function insieme(l) { var t = '', u = null; l.forEach(function (y) { var x = stile(L, y[0]); if (!x.s || !y[1]) return; if (u && u.g === x.g && u.b === x.b) t += ' ' + y[1]; else { if (t) p.riga(t, { g: u.g, forte: u.b, centro: true }); t = y[1]; u = x; } }); if (t) p.riga(t, { g: u.g, forte: u.b, centro: true }); }
    function testa(titolo) {
      if (!primo) p.taglia(); primo = false; var a = o.asporto; s('testata', st.nome, true); if (o.copia) p.riga('*** RISTAMPA ***', { centro: true, forte: true }); if (o.avviso) p.riga('*** ' + o.avviso + ' ***', { centro: true, forte: true }); if (titolo) p.riga(titolo, { centro: true, grande: true });
      insieme([['dicitura', o.dicitura], ['tavolo', o.tavolo], ['pren_numero', a && a.numero ? 'N. ' + a.numero : '']]);
      if (a) { s('pren_data', a.ritiro && giorno(a.ritiro), true); s('cliente', a.nome); s('cliente', a.telefono && 'Tel. ' + a.telefono); s('cliente', a.indirizzo); s('cliente', a.nota); }
      s('sala', o.sala); s('numero', [o.comanda ? 'Comanda ' + o.comanda : '', o.coperti ? 'coperti ' + o.coperti : ''].filter(Boolean).join(' - ')); s('operatore', o.operatore || ' ', false, ora(o.creato_il || new Date())); p.linea();
    }
    function piede() { if (L.memo && stile(L, 'memo').s) { p.linea(); s('memo', L.memo); } p.linea(); }
    function voce(r) {
      var n = r.qta + ' x ' + r.nome, g = trova(A.prod, r.prodotto_id);
      if (r.storno) { if (!s('cancellazione', 'ANNULLA ' + n)) return; } else if (stile(L, 'importo').s && r.prezzo !== undefined) s('importo', n, false, num(r.prezzo * r.qta)); else s('articolo', n);
      if (g && !r.storno) s('ingredienti', g.ingredienti && '  (' + g.ingredienti + ')'); s('variazioni', r.varianti && '  + ' + r.varianti); s('messaggio', r.nota && '  ' + r.nota);
    }
    function categoria(r) { var g = trova(A.prod, r.prodotto_id); return g && trova(A.cate, g.categoria_id); }
    /* Annulli in cima, poi i turni; dentro il turno l'ordine scelto */
    function ordina(l) {
      var m = L.ordine || (stile(L, 'reparto').s ? 'categoria' : 'battuta'); function pc(r) { var k = categoria(r); return k ? A.cate.indexOf(k) : 999; }
      return l.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (b.r.storno ? 1 : 0) - (a.r.storno ? 1 : 0) || (a.r.turno || 1) - (b.r.turno || 1) || (m === 'categoria' ? pc(a.r) - pc(b.r) : m === 'nome' ? a.r.nome.localeCompare(b.r.nome) : 0) || a.i - b.i; }).map(function (x) { return x.r; });
    }
    function corpo(l, altre, turni) {
      var ut = 0, uk = null, visti = [];
      function altri(t) { if (!altre || visti.indexOf(t) >= 0) return; visti.push(t); altre.filter(function (r) { return !r.storno && (r.turno || 1) === t; }).forEach(function (r) { s('altra', '(' + r.centro + ') ' + r.qta + ' x ' + r.nome); }); }
      l.forEach(function (r) {
        var t = r.storno ? -1 : r.turno || 1; if (t !== ut) { if (ut > 0) altri(ut); uk = null; if (turni && t > 0) { s('turno', '----- TURNO ' + t + ' -----', true); s('turno_sala', o.sala, true); s('turno_tavolo', o.tavolo && [o.dicitura, o.tavolo].filter(Boolean).join(' '), true); } } ut = t;
        var k = categoria(r); if (k && uk !== k.id && !r.storno) { s('reparto', nomeCat(k, A.cate).replace(FRA_CAT, ' - ').toUpperCase()); uk = k.id; } voce(r);
      }); if (ut > 0) altri(ut);
    }
    return { p: p, s: s, testa: testa, piede: piede, ordina: ordina, corpo: corpo, voce: voce, L: L };
  }
  function copie(st, f) { for (var i = 0; i < (Number(st.copie) || 1); i++) f(); }
  /* Divide le righe tra i centri. Per ognuno: il foglio pronto e le righe che ha in carico */
  function prepara(o, righe, A) {
    var conCentri = righe.map(function (r) { return { r: r, c: centri(trova(A.prod, r.prodotto_id), A) }; }).filter(function (x) { return x.c.length; });
    return A.stam.map(function (st) {
      if (o.asporto && st.asporto === false) return null; var mie = conCentri.filter(function (x) { return x.c.indexOf(st.id) >= 0; }).map(function (x) { return x.r; }), res = o.copia ? [] : resoconto(st, conCentri, A); if (!mie.length && !res.length) return null;
      var F = foglio(o, st, A), altre = conCentri.filter(function (x) { return x.c.indexOf(st.id) < 0; }).map(function (x) { return Object.assign({}, x.r, { centro: trova(A.stam, x.c[0]).nome }); }), turni = righe.some(function (r) { return r.turno > 1; }), l = F.ordina(mie);
      function attesa() { var t = {}; righe.forEach(function (r) { if (!r.storno && (r.turno || 1) > (o.turno || 1)) t[r.turno || 1] = 1; }); t = Object.keys(t); if (t.length) F.s('da_avanzare', 'Turni da avanzare: ' + t.join(', ')); }
      if (l.length) copie(st, function () {
        if (st.taglio === 'prodotto') l.forEach(function (r) { F.testa(); if (turni && !r.storno) F.s('turno', '----- TURNO ' + (r.turno || 1) + ' -----', true); F.voce(r); F.piede(); });
        else if (st.taglio === 'turno') { var g = [], u = null; l.forEach(function (r) { var t = r.storno ? -1 : r.turno || 1; if (t !== u) g.push([]); u = t; g[g.length - 1].push(r); }); g.forEach(function (x) { F.testa(); F.corpo(x, altre, turni); F.piede(); }); }
        else { F.testa(); F.corpo(l, altre, turni); attesa(); F.piede(); }
      });
      if (res.length) stampaResoconto(F, res, st, A); var x = F.p.fine(); return { st: st, righe: mie, byte: x.byte, testo: x.testo, disegno: x.disegno };
    }).filter(Boolean);
  }
  function resoconto(st, l, A) {
    if (!st.resoconto || st.resoconto === 'no') return []; var cat = st.resoconto_categorie || [], pro = st.resoconto_prodotti || [], quali = st.resoconto === 'suo' ? [st.id] : st.resoconto === 'scelti' ? st.resoconto_centri || [] : A.stam.map(function (x) { return x.id; });
    var r = []; quali.forEach(function (c) { l.forEach(function (x) { var p = trova(A.prod, x.r.prodotto_id); if (x.c.indexOf(c) < 0 || r.some(function (y) { return y.r === x.r; }) || (cat.length || pro.length) && cat.indexOf(p.categoria_id) < 0 && cat.indexOf((trova(A.cate, p.categoria_id) || {}).padre_id) < 0 && pro.indexOf(p.id) < 0) return; r.push({ c: c, r: x.r }); }); }); return r;
  }
  /* Un solo foglio senza tagli, con le righe uguali sommate */
  function stampaResoconto(F, res, st, A) {
    F.testa('RESOCONTO'); var uc = null; res = res.reduce(function (a, x) { var k = [x.c, x.r.prodotto_id, x.r.varianti, x.r.nota, !!x.r.storno].join('|'), y = a.filter(function (z) { return z.k === k; })[0]; if (y) y.r.qta += x.r.qta; else a.push({ k: k, c: x.c, r: Object.assign({}, x.r) }); return a; }, []);
    var piu = res.some(function (x) { return x.c !== res[0].c; }) || res[0].c !== st.id; A.stam.forEach(function (c) { F.ordina(res.filter(function (x) { return x.c === c.id; }).map(function (x) { return Object.assign(x.r, { turno: 1 }); })).forEach(function (r) { if (piu && uc !== c.id) F.s('gruppo', '--- ' + c.nome.toUpperCase() + ' ---', true); uc = c.id; F.voce(r); }); });
    F.p.linea(); F.p.riga('Pezzi: ' + res.reduce(function (n, x) { return n + (x.r.storno ? -1 : 1) * x.r.qta; }, 0), { forte: true }); F.piede();
  }
  function avanti(o, n, turni, righe, A) {
    return A.stam.map(function (st) {
      var mie = righe.filter(function (r) { return centri(trova(A.prod, r.prodotto_id), A).indexOf(st.id) >= 0; }); if (!mie.length) return null; var F = foglio(o, st, A), altre = righe.map(function (r) { var c = centri(trova(A.prod, r.prodotto_id), A); return c.length && c.indexOf(st.id) < 0 ? Object.assign({}, r, { centro: trova(A.stam, c[0]).nome }) : null; }).filter(Boolean);
      copie(st, function () { F.testa(); if (!F.s('avanti', 'AVANTI TURNO ' + n, true)) F.p.riga('AVANTI TURNO ' + n, { centro: true, forte: true }); turni.forEach(function (t) { F.s('riepilogo_turni', 'Turno ' + t + ': ' + (t < n ? 'uscito' : t === n ? 'ADESSO' : 'in attesa')); }); F.p.linea(); F.corpo(F.ordina(mie), altre, false); F.piede(); });
      var x = F.p.fine(); return { st: st, righe: mie, byte: x.byte, testo: x.testo };
    }).filter(Boolean);
  }

  /* ---- impostazioni: un centro di produzione */
  function descrivi(x, S) { return [TAGLI.filter(function (t) { return t[0] === (x.taglio || 'completa'); })[0][1].split(':')[0], (x.copie || 1) > 1 ? x.copie + ' copie' : '', x.resoconto && x.resoconto !== 'no' ? 'resoconto ' + { suo: 'suo', tutti: 'di tutti', scelti: 'di ' + ((x.resoconto_centri || []).map(function (i) { var s = trova(S, i); return s && s.nome; }).filter(Boolean).join(', ') || 'nessuno') }[x.resoconto] : '', x.asporto === false ? 'niente asporto' : 'asporto'].filter(Boolean).join(' · '); }
  /* D = { stampanti, categorie, prodotti }; dopo() quando e' cambiato qualcosa */
  function centro(x, D, dopo) {
    var nuovo = !x; x = x || { nome: '', ip: '', porta: 9100, colonne: 48, ordine: D.stampanti.length }; var altri = nuovo ? D.stampanti : D.stampanti.filter(function (s) { return s.id !== x.id; });
    function lista(n, l, scelti) { return '<div class="spunteC" data-l="' + n + '">' + l.map(function (y) { return '<label class="spunta"><input type="checkbox" data-id="' + y.id + '"' + ((scelti || []).indexOf(y.id) >= 0 ? ' checked' : '') + '><span>' + esc(y.nome) + '</span></label>'; }).join('') + '</div>'; }
    function presi(v, n) { return $$('[data-l=' + n + '] input', v).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.id; }); }
    function leggi(v) {
      var d = { nome: val(v, 'nome').trim(), ip: val(v, 'ip').trim(), porta: Number(val(v, 'porta')), colonne: Number(val(v, 'colonne')), ordine: x.ordine, taglio: val(v, 'taglio'), copie: Number(val(v, 'copie')), asporto: flag(v, 'asporto'), resoconto: val(v, 'resoconto'), resoconto_centri: presi(v, 'centri'), resoconto_categorie: presi(v, 'cat'), resoconto_prodotti: presi(v, 'pro') };
      if (!d.nome || !/^\d{1,3}(\.\d{1,3}){3}$/.test(d.ip) || !(d.porta > 0 && d.porta < 65536)) { avviso('Controlla nome, IP e porta.', 'errore'); return null; } if (!(d.copie >= 1 && d.copie <= 9 && d.copie % 1 === 0)) { avviso('Le copie vanno da 1 a 9.', 'errore'); return null; } if (d.resoconto === 'scelti' && !d.resoconto_centri.length) { avviso('Scegli almeno un centro per il resoconto.', 'errore'); return null; } return d;
    }
    var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { var d = leggi(v); if (!d) return false; await ok(nuovo ? sb.from('stampanti').insert(d) : sb.from('stampanti').update(d).eq('id', x.id)); avviso('Centro di produzione salvato'); await dopo(); } }];
    if (window.CassaBridge) az.splice(1, 0, { t: 'Prova stampa', f: async function (v) { var d = leggi(v); if (d) { var s = EscPos.conStampante(d); await EscPos.stampa(EscPos.prova(s).byte, s); avviso('Stampa inviata'); } return false; } });
    if (!nuovo) az.unshift({ t: 'Elimina', c: 'rosso', f: async function () { if (!await chiedi('Eliminare “' + x.nome + '”?', 'Le categorie e i prodotti collegati non stamperanno più qui la comanda.', 'Elimina', true)) return false; await ok(sb.from('stampanti').delete().eq('id', x.id)); await dopo(); } });
    var w = finestra(nuovo ? 'Nuovo centro di produzione' : 'Centro di produzione', campo('Nome', 'nome', x.nome, 'maxlength="20" placeholder="Cucina"') + '<div class="due">' + campo('Indirizzo IP', 'ip', x.ip, 'placeholder="192.168.0.113" inputmode="decimal"') + campo('Porta', 'porta', x.porta, 'type="number"') + scelta('Carta', 'colonne', x.colonne, [[48, '80 mm (48 caratteri)'], [42, '80 mm (42 caratteri)'], [32, '58 mm (32 caratteri)']]) + campo('Copie della comanda', 'copie', x.copie || 1, 'type="number" min="1" max="9" inputmode="numeric"') + scelta('Taglio della carta', 'taglio', x.taglio || 'completa', TAGLI) + scelta('Resoconto', 'resoconto', x.resoconto || 'no', RESO) + '</div>' + spunta('Stampa anche gli asporti', 'asporto', x.asporto !== false) +
      '<div id="rsC"><h3>Centri da mettere nel resoconto</h3>' + (nuovo ? '<p class="nota">Per il resoconto di questo stesso centro, salvalo e poi riaprilo.</p>' : '') + lista('centri', D.stampanti, x.resoconto_centri) + '</div><div id="rsF"><p class="nota">Il resoconto è un foglio in più con le quantità sommate, che esce dopo la comanda. Se scegli qui sotto, comprende solo quelle categorie e quei prodotti; se non scegli niente, comprende tutto.</p><details' + ((x.resoconto_categorie || []).length ? ' open' : '') + '><summary>Solo alcune categorie</summary>' + lista('cat', albero(D.categorie).map(function (c) { return { id: c.id, nome: nomeCat(c, D.categorie) }; }), x.resoconto_categorie) + '</details><details' + ((x.resoconto_prodotti || []).length ? ' open' : '') + '><summary>Solo alcuni prodotti</summary><input id="rsQ" placeholder="Cerca prodotto" autocomplete="off">' + lista('pro', D.prodotti, x.resoconto_prodotti) + '</details></div>', az, 'larga');
    function agg() { var r = val(w, 'resoconto'); $('#rsC', w).hidden = r !== 'scelti'; $('#rsF', w).hidden = r === 'no'; } $('[name=resoconto]', w).onchange = agg; agg();
    $('#rsQ', w).oninput = function () { var t = this.value.trim().toLowerCase(); $$('[data-l=pro] label', w).forEach(function (l) { l.hidden = !!t && l.textContent.toLowerCase().indexOf(t) < 0; }); };
  }
  /* ---- scheda Comande in Admin, Impostazioni */
  function impostazioni(el, imp) {
    var D, L = JSON.parse(JSON.stringify(imp.comande || {})), tipo = 'tavolo'; if (!L.stili) L.stili = {};
    async function carica() { try { var r = await Promise.all(['stampanti', 'categorie', 'prodotti'].map(tutti)); D = { stampanti: r[0], categorie: r[1], prodotti: r[2] }; if (document.body.contains(el)) dis(); } catch (e) { el.innerHTML = '<p>' + esc(traduci(e)) + '</p>'; } }
    async function salva() { await ok(sb.from('impostazioni').update({ comande: L }).eq('id', 1)); imp.comande = JSON.parse(JSON.stringify(L)); }
    function dis() {
      el.innerHTML = '<h3>Centri di produzione</h3>' + (D.stampanti.length ? '<ul class="elenco">' + D.stampanti.map(function (x, i) { return '<li><span><b>' + esc(x.nome) + '</b><small>' + esc(x.ip) + ' · ' + esc(descrivi(x, D.stampanti)) + '</small></span><button type="button" class="btn piccolo chiaro" data-cen="' + i + '">Regole</button></li>'; }).join('') + '</ul>' : '<p class="nota">Non c’è ancora nessuna stampante per le comande.</p>') + '<button type="button" class="btn" data-cen="">Aggiungi centro di produzione</button>' +
        '<h3>Com’è fatta la comanda</h3><p class="nota">Tocca una voce per scegliere grandezza e grassetto, o per non stamparla. Vale per tutti i centri.</p><div class="lComande"><div>' + VOCI.map(function (g) { return '<h4>' + g[0] + '</h4><div class="vComande">' + g[1].map(function (v) { var x = v[0] === 'ordinamento' ? null : stile(L, v[0]); return '<button type="button" data-v="' + v[0] + '"' + (x && !x.s ? ' class="spento"' : '') + '><b>' + esc(v[1]) + '</b><small>' + (x ? x.s ? GRANDEZZE[x.g] + (x.b ? ', grassetto' : '') : 'Non si stampa' : { categoria: 'Per categoria', nome: 'In ordine alfabetico' }[L.ordine] || 'Come battuto') + '</small></button>'; }).join('') + '</div>'; }).join('') + '<button type="button" class="testo" id="lcZero">Torna all’aspetto normale</button></div><div class="aComande"><div class="segmenti">' + [['tavolo', 'Tavolo'], ['asporto', 'Asporto'], ['avanti', 'Avanti turno'], ['resoconto', 'Resoconto']].map(function (t) { return '<button type="button" data-t="' + t[0] + '" aria-pressed="' + (t[0] === tipo) + '">' + t[1] + '</button>'; }).join('') + '</div><div class="carta">' + anteprima() + '</div></div></div>';
      $('#lcZero', el).onclick = function () { conBlocco(this, async function () { L = { stili: {}, memo: L.memo }; await salva(); dis(); avviso('Aspetto normale ripristinato'); }); };
    }
    function anteprima() {
      var A = { imp: { comande: L }, stam: [{ id: 'a', nome: 'Cucina', colonne: 42, taglio: 'completa', copie: 1, resoconto: tipo === 'resoconto' ? 'tutti' : 'no' }, { id: 'b', nome: 'Pizzeria', colonne: 42 }], cate: [{ id: 'k', nome: 'Primi', stampante_id: 'a' }, { id: 'z', nome: 'Pizze', stampante_id: 'b' }], prod: [{ id: '1', categoria_id: 'k', ingredienti: 'pomodoro, basilico' }, { id: '2', categoria_id: 'k', ingredienti: '' }, { id: '3', categoria_id: 'z', ingredienti: '' }] };
      var o = { dicitura: 'TAVOLO', tavolo: '5', sala: 'Interna', coperti: 4, comanda: 1, operatore: 'Luca', creato_il: new Date(), turno: 1 }, r = [{ prodotto_id: '1', nome: 'Spaghetti', qta: 2, prezzo: 9, turno: 1, varianti: 'Poco sale', nota: 'Ben cotti' }, { prodotto_id: '3', nome: 'Margherita', qta: 1, prezzo: 7, turno: 1, varianti: '', nota: '' }, { prodotto_id: '2', nome: 'Risotto', qta: 1, prezzo: 11, turno: 2, varianti: '', nota: '' }, { prodotto_id: '2', nome: 'Risotto', qta: 1, prezzo: 11, storno: true, varianti: '', nota: '' }];
      if (tipo === 'asporto') { o = { dicitura: 'ASPORTO', operatore: 'Luca', creato_il: new Date(), asporto: { numero: 12, ritiro: new Date(new Date().setHours(20, 30, 0, 0)), nome: 'Mario Rossi', telefono: '333 1234567', indirizzo: 'Via Roma 10', nota: 'Suonare due volte' } }; r.forEach(function (x) { x.turno = 1; }); r.pop(); }
      var g = tipo === 'avanti' ? avantiD(o, r, A) : prepara(o, r, A)[0].disegno; if (tipo === 'resoconto') g = g.slice(g.map(function (x) { return !!x.taglio; }).lastIndexOf(true) + 1);
      return g.map(function (x) { return x.taglio ? '<hr>' : '<pre class="g' + x.g + (x.b ? ' b' : '') + (x.c ? ' c' : '') + '">' + (esc(x.t) || ' ') + '</pre>'; }).join('');
    }
    function avantiD(o, r, A) { var F = foglio(o, A.stam[0], A); F.testa(); F.s('avanti', 'AVANTI TURNO 2', true); [1, 2, 3].forEach(function (t) { F.s('riepilogo_turni', 'Turno ' + t + ': ' + ['uscito', 'ADESSO', 'in attesa'][t - 1]); }); F.p.linea(); F.corpo([r[2]], null, false); F.piede(); return F.p.fine().disegno; }
    function modifica(k) {
      var v = PIATTE.filter(function (x) { return x[0] === k; })[0];
      if (k === 'ordinamento') return finestra(v[1], scelta('Dentro ogni turno i prodotti escono', 'ord', L.ordine || '', [['', 'Come sono stati battuti'], ['categoria', 'Per categoria'], ['nome', 'In ordine alfabetico']]), [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (w) { if (val(w, 'ord')) L.ordine = val(w, 'ord'); else delete L.ordine; await salva(); dis(); } }]);
      var x = stile(L, k); finestra(v[1], (v[5] ? '<p class="nota">' + esc(v[5]) + '.</p>' : '') + (k === 'memo' ? '<label>Testo da stampare in fondo<textarea name="memo" rows="2" maxlength="200">' + esc(L.memo || '') + '</textarea></label>' : '') + spunta('Si stampa', 'si', x.s) + scelta('Grandezza', 'g', x.g, [1, 2, 3, 4, 5].map(function (n) { return [n, GRANDEZZE[n]]; })) + spunta('Grassetto', 'b', x.b), [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (w) { L.stili[k] = { g: Number(val(w, 'g')), b: flag(w, 'b'), s: flag(w, 'si') }; if (k === 'memo') L.memo = val(w, 'memo').trim(); await salva(); dis(); } }]);
    }
    el.onclick = function (e) { var b = e.target.closest('[data-cen],[data-v],[data-t]'); if (!b) return; if (b.dataset.v) return modifica(b.dataset.v); if (b.dataset.t) { tipo = b.dataset.t; return dis(); } centro(b.dataset.cen === '' ? null : D.stampanti[b.dataset.cen], D, carica); };
    carica();
  }
  /* ---- clienti: etichette e scheda di quelli dell'asporto, uguali in cassa e in Admin */
  var TIPI = [['', 'Tutti'], ['card', 'Card'], ['asporto', 'Asporto'], ['fattura', 'Fatture']];
  function tipi(t) { return '<div class="segmenti tipiC">' + TIPI.map(function (x) { return '<button type="button" data-tipo="' + x[0] + '" aria-pressed="' + (x[0] === t) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function tipoCliente(t) { return '<span class="tipoC ' + t + '">' + { card: 'Card', asporto: 'Asporto', fattura: 'Fattura' }[t] + '</span>'; }
  function cliente(d, poi, salva, elimina) {
    var nuovo = !d.id, az = [{ t: 'Indietro' }, { t: nuovo ? 'Conferma cliente' : 'Salva', c: '', f: async function (v) { var x = { id: d.id || nuovoId(), nome: val(v, 'nome').trim(), telefono: val(v, 'telefono').trim(), indirizzo: val(v, 'indirizzo').trim(), nota: val(v, 'nota').trim() }; if (!x.nome) { avviso('Scrivi il nome.', 'errore'); return false; } await salva(x); setTimeout(function () { poi(x); }, 0); } }];
    if (!nuovo) az.unshift({ t: 'Elimina', c: 'rosso', f: async function () { if (!await chiedi('Eliminare ' + d.nome + '?', 'Gli asporti già fatti non cambiano.', 'Elimina', true)) return false; await elimina(); poi(null); } });
    finestra(nuovo ? 'Nuovo cliente' : 'Modifica cliente', '<div class="due">' + campo('Nome', 'nome', d.nome || '', 'maxlength="60" autocomplete="off"') + campo('Telefono', 'telefono', d.telefono || '', 'type="tel" maxlength="30" autocomplete="off"') + campo('Indirizzo', 'indirizzo', d.indirizzo || '', 'maxlength="120" autocomplete="off"') + campo('Nota sul cliente', 'nota', d.nota || '', 'maxlength="120" autocomplete="off"') + '</div>', az);
  }
  return { tipi: tipi, tipoCliente: tipoCliente, cliente: cliente, prepara: prepara, avanti: avanti, centri: centri, impostazioni: impostazioni, centro: centro, descrivi: descrivi, giorno: giorno, ora: ora };
})();
