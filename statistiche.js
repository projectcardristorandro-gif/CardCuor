/* Statistiche, lettura e chiusura giornaliera. Stessa pagina in admin e nella cassa. */
var Statistiche = (function () {
  var V, imp, permessi, periodo = 'corso', dal, al, D = null, giro = 0;
  function apri(dove, impostazioni, p) { V = dove; imp = impostazioni; permessi = p; periodo = 'corso'; carica(); }
  function gg(n) { var d = new Date(); d.setDate(d.getDate() + n); return d; }
  var PER = { corso: ['Da chiudere'], oggi: ['Oggi', function () { return [gg(0), gg(0)]; }], ieri: ['Ieri', function () { return [gg(-1), gg(-1)]; }], sette: ['7 giorni', function () { return [gg(-6), gg(0)]; }], mese: ['Questo mese', function () { var o = new Date(); return [new Date(o.getFullYear(), o.getMonth(), 1), o]; }], scelto: ['Scegli date'], chiusure: ['Chiusure fatte'] };
  function data(g) { return g.split('-').reverse().join('/'); }
  function etichetta() { return periodo === 'corso' ? (D.dal ? 'Dal ' + dataOra(D.dal) + ' al ' : 'Fino al ') + dataOra(D.al) : dal === al ? data(dal) : 'Dal ' + data(dal) + ' al ' + data(al); }
  async function carica() {
    var g = ++giro; V.innerHTML = '<div class="sezioni" role="tablist">' + Object.keys(PER).map(function (k) { return '<button role="tab" data-p="' + k + '" aria-selected="' + (k === periodo) + '">' + PER[k][0] + '</button>'; }).join('') + '</div><div id="sta"><p class="vuoto">Caricamento…</p></div>';
    $('.sezioni', V).onclick = function (e) { var b = e.target.closest('[data-p]'); if (b) { periodo = b.dataset.p; carica(); } };
    try {
      if (periodo === 'chiusure') return await chiusure(g);
      if (periodo === 'scelto') { dal = dal || giorno(gg(0)); al = al || dal; } else if (periodo !== 'corso') { var r = PER[periodo][1](); dal = giorno(r[0]); al = giorno(r[1]); }
      var k = periodo + (periodo === 'corso' ? '' : dal + al), M = window.Rete && Rete.preso('stat') || {}, prima = M[k]; if (prima) { D = prima.d; mostra(); $('#sta').insertAdjacentHTML('afterbegin', '<p class="aggiorno">Dati del ' + dataOra(prima.q) + ', aggiorno…</p>'); }
      var d = await rpc('cassa_statistiche', periodo === 'corso' ? {} : { p_dal: dal, p_al: al }); if (g !== giro) return; if (window.Rete) { M[k] = { d: d, q: Date.now() }; Object.keys(M).sort(function (a, b) { return M[b].q - M[a].q; }).slice(6).forEach(function (x) { delete M[x]; }); Rete.tieni('stat', JSON.parse(JSON.stringify(M))); } D = d; mostra();
    } catch (e) { if (g !== giro) return; if (prima) return avviso('Statistiche non aggiornate: ' + traduci(e), 'errore'); $('#sta').innerHTML = '<div class="scheda"><p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button></div>'; $('#sta .btn').onclick = carica; }
  }
  function blocco(t, l, intest, nome) { return '<section><h2>' + t + '</h2>' + tabella([intest[0], '>' + intest[1], '>Totale'], l.map(function (x) { return '<tr' + (x.sotto ? ' class="sottoR"' : '') + '><td>' + esc(nome(x)) + '</td><td class="num">' + x.qta + '</td><td class="num">' + eur(x.totale) + '</td></tr>'; }), 'Niente da mostrare.') + '</section>'; }
  function dettaglio(d) {
    var max = d.ore.reduce(function (m, o) { return Math.max(m, o.totale); }, 0), k = Object.keys(NOMI_TIPO).filter(function (t) { return d.movimenti[t]; });
    return '<div class="numeri">' + [['Venduto', eur(d.totale)], ['Conti', d.conti], ['Scontrino medio', eur(d.media)], ['Sconti', eur(d.sconti)], ['Conti annullati', d.annullati_n + ' · ' + eur(d.annullati)], ['Credito dei clienti', eur(d.credito)]].map(function (x) { return '<div><span>' + x[0] + '</span><strong>' + x[1] + '</strong></div>'; }).join('') + '</div>' +
      (Number(d.storni_prec) ? '<p class="prova">In questo periodo sono stati annullati conti precedenti per ' + eur(d.storni_prec) + '. Venduto netto: <b>' + eur(d.totale - d.storni_prec) + '</b></p>' : '') +
      '<div class="colonne">' + blocco('Pagamenti', d.pagamenti || [], ['Pagamento', 'Conti'], function (x) { return x.nome; }) + ((d.documenti || []).length ? blocco('Documenti', d.documenti, ['Documento', 'Numero'], function (x) { return x.nome; }) : '') + ((d.storni_pagamenti || []).length ? blocco('Rimborsi di conti precedenti', d.storni_pagamenti, ['Pagamento', 'Conti'], function (x) { return x.nome; }) : '') + blocco('Categorie', gruppiCat(d.categorie), ['Categoria', 'Quantità'], function (x) { return x.nome; }) +
      '<section><h2>IVA</h2>' + tabella(['Aliquota', '>Imponibile', '>Imposta', '>Totale'], d.iva.map(function (x) { return '<tr><td>' + esc(x.nome) + '</td><td class="num">' + eur(x.imponibile) + '</td><td class="num">' + eur(x.imposta) + '</td><td class="num">' + eur(x.totale) + '</td></tr>'; }), 'Niente da mostrare.') + '</section>' +
      ((d.sale || []).some(function (x) { return x.nome !== 'Banco'; }) ? blocco('Sale (' + d.coperti + ' coperti)', d.sale, ['Sala', 'Conti'], function (x) { return x.nome; }) : '') + blocco('Prodotti', d.prodotti, ['Prodotto', 'Quantità'], function (x) { return x.nome; }) +
      '<section><h2>Fasce orarie</h2><div class="scheda">' + (d.ore.length ? d.ore.map(function (o) { return '<div class="ora"><span>' + ('0' + o.ora).slice(-2) + ':00</span><i><b style="width:' + Math.max(2, o.totale / max * 100) + '%"></b></i><span class="num">' + eur(o.totale) + '</span></div>'; }).join('') : '<p class="vuoto">Niente da mostrare.</p>') + '</div>' + blocco('Operatori', d.operatori, ['Operatore', 'Conti'], function (x) { return x.nome; }).replace(/<\/?section>/g, '') +
      '<h2>Movimenti card</h2>' + tabella(['Tipo', '>Numero', '>Totale'], k.map(function (t) { return '<tr><td>' + NOMI_TIPO[t] + '</td><td class="num">' + d.movimenti[t].n + '</td><td class="num">' + eur(d.movimenti[t].totale) + '</td></tr>'; }), 'Niente da mostrare.') + '</section></div>';
  }
  function mostra() {
    var corso = periodo === 'corso', puoChiudere = permessi.indexOf('chiusura') >= 0;
    $('#sta').innerHTML = '<div class="testata"><h1>' + (corso ? 'Situazione da chiudere' : PER[periodo][0] === 'Scegli date' ? 'Statistiche' : PER[periodo][0]) + '</h1>' + (periodo === 'scelto' ? '<input type="date" id="dal" aria-label="Dal" value="' + dal + '"><input type="date" id="al" aria-label="Al" value="' + al + '">' : '') + '<button class="btn chiaro" id="stampa">' + (corso ? 'Stampa lettura' : 'Stampa') + '</button>' + (corso && fiscale() ? '<button class="btn chiaro" id="xF">Lettura fiscale</button><button class="btn rosso" id="zF"' + (puoChiudere ? '' : ' disabled') + '>Chiusura fiscale</button>' : '') + (corso ? '<button class="btn rosso" id="chiudi"' + (puoChiudere ? '' : ' disabled title="Account non abilitato"') + '>Chiusura giornaliera</button>' : '') + '</div><p class="nota">' + esc(etichetta()) + '</p>' + (corso ? daFare() : '') + dettaglio(D);
    if ($('#xF')) { $('#xF').onclick = function () { conBlocco(this, function () { return manda('lettura'); }); }; $('#zF').onclick = chiudiFiscale; }
    if ($('#dal')) { $('#dal').onchange = $('#al').onchange = function () { if (!$('#dal').value || !$('#al').value) return; dal = $('#dal').value; al = $('#al').value; if (al < dal) al = dal; carica(); }; }
    $('#stampa').onclick = function () { stampa(D, { titolo: corso ? 'LETTURA' : 'STATISTICHE', sotto: corso ? 'La giornata resta aperta' : '', periodo: etichetta() }); };
    var pie = $('#stampa'), sf = document.createElement('button'); sf.className = 'btn chiaro'; sf.textContent = 'Salva file'; pie.parentNode.insertBefore(sf, pie); sf.onclick = esporta;
    if (corso) $('#chiudi').onclick = chiudi;
  }
  /* Foglio leggibile da Excel: venduto per prodotto, pagamenti e IVA del periodo a video */
  function esporta() {
    function c(x) { return '"' + String(x === null || x === undefined ? '' : x).replace(/"/g, '""').replace(/^([=+@-])/, "'$1") + '"'; } function n(x) { return Number(x || 0).toFixed(2).replace('.', ','); }
    var r = [['Totale venduto', '', '', n(D.totale)], ['Conti', '', D.conti, ''], [], ['Prodotto', 'Categoria', 'Quantità', 'Totale']].concat(D.prodotti.map(function (p) { return [p.nome, p.categoria, p.qta, n(p.totale)]; }), [[], ['Pagamento', '', 'Numero', 'Totale']], D.pagamenti.map(function (p) { return [p.nome, '', p.qta, n(p.totale)]; }), [[], ['IVA', 'Imponibile', 'Imposta', 'Totale']], D.iva.map(function (x) { return [x.nome, n(x.imponibile), n(x.imposta), n(x.totale)]; }));
    salvaFile('statistiche-' + giorno(new Date()) + '.csv', '\ufeff' + r.map(function (x) { return x.map(c).join(';'); }).join('\r\n'), 'text/csv');
  }
  function fiscale() { return imp.fiscale_protocollo && imp.fiscale_protocollo !== 'nessuna' && window.CassaBridge && window.CassaBridge.fiscale; }
  function daFare() { return (D.fiscali_da_fare ? '<p class="prova ko">Ci sono ' + D.fiscali_da_fare + ' documenti fiscali da emettere o da controllare: li trovi in Movimenti.</p>' : '') + (D.conti_nf && D.conti_nf.n ? '<p class="prova">Conti non fiscali ancora da fiscalizzare: <b>' + D.conti_nf.n + '</b> per ' + eur(D.conti_nf.totale) + '. Non sono nel venduto qui sotto.</p>' : '') + (D.fatture_da_fare ? '<p class="prova">Fatture da inviare o da controllare: <b>' + D.fatture_da_fare + '</b>.</p>' : ''); }
  async function manda(a) { avviso('Attendi la fiscale…'); var r = await EscPos.fiscaleComando(a, imp); avviso(r.messaggio, r.esito === 'emesso' ? '' : 'errore'); if (a === 'chiusura' && r.esito === 'emesso') await rpc('fiscale_chiusa'); }
  function chiudiFiscale() {
    finestra('Chiusura fiscale', daFare() + '<p>Azzera la giornata sul registratore e trasmette i corrispettivi. Riguarda <b>tutti</b> gli scontrini fatti su quella fiscale, anche da altre casse, e non si può annullare.</p>', [{ t: 'Indietro' }, { t: 'Esegui chiusura fiscale', c: 'rosso', f: function () { return manda('chiusura'); } }]);
  }
  async function chiudi() {
    var id = nuovoId(), sosp = [], tavA = [];
    try { sosp = await ok(sb.from('sospesi').select('id')); tavA = await ok(sb.from('tavoli_conti').select('id')); } catch (e) { return avviso(traduci(e), 'errore'); }
    finestra('Chiusura giornaliera', '<table class="confronto"><tr><td>Conti</td><td class="num">' + D.conti + '</td></tr><tr><td>Venduto</td><td class="num">' + eur(D.totale) + '</td></tr></table>' + daFare() + (sosp.length ? '<p class="prova">Ci sono ' + sosp.length + ' conti sospesi: non entrano in questa chiusura.</p>' : '') + (tavA.length ? '<p class="prova">' + (tavA.length === 1 ? 'C’è un tavolo ancora aperto' : 'Ci sono ' + tavA.length + ' tavoli ancora aperti') + ': entreranno nella chiusura successiva.</p>' : '') + '<p>È la chiusura del gestionale, non quella fiscale. Azzera i totali da chiudere e non si può annullare. I dati restano in “Chiusure fatte”. I saldi dei clienti non cambiano.</p>' + spunta('Stampa anche i prodotti', 'prod', true), [{ t: 'Indietro' }, { t: 'Chiudi e stampa', c: 'rosso', f: async function (v) {
      var pr = flag(v, 'prod'), z = await rpc('cassa_chiudi', { p_id: id }); if (window.Rete) Rete.tieni('stat', {}); periodo = 'chiusure'; carica(); stampaChiusura(z, false, pr); } }]);
  }
  function testa(z, copia, prod) { return { titolo: 'CHIUSURA N. ' + z.numero, sotto: dataOra(z.creata_il) + ' - ' + z.operatore_nome + (copia ? '\n*** COPIA ***' : ''), periodo: (z.dati.dal ? 'Dal ' + dataOra(z.dati.dal) + ' ' : '') + 'al ' + dataOra(z.dati.al), prodotti: prod }; }
  function stampaChiusura(z, copia, prod) { stampa(z.dati, testa(z, copia, prod), true); }
  async function chiusure(g) {
    var l = await ok(sb.from('chiusure').select('*').order('numero', { ascending: false }).limit(100)); if (g !== giro) return;
    $('#sta').innerHTML = '<div class="testata"><h1>Chiusure fatte</h1></div>' + tabella(['N.', 'Data', 'Operatore', '>Conti', '>Venduto', ''], l.map(function (z, i) { return '<tr><td><b>' + z.numero + '</b></td><td>' + dataOra(z.creata_il) + '</td><td>' + esc(z.operatore_nome) + '</td><td class="num">' + z.dati.conti + '</td><td class="num">' + eur(z.totale) + '</td><td class="num"><button class="btn piccolo chiaro" data-i="' + i + '">Apri</button></td></tr>'; }), 'Ancora nessuna chiusura.');
    $('#sta .tab').onclick = function (e) { var b = e.target.closest('[data-i]'); if (!b) return; var z = l[b.dataset.i]; finestra('Chiusura n. ' + z.numero, '<p class="nota">' + esc(testa(z).periodo) + ' · ' + esc(z.operatore_nome) + '</p>' + dettaglio(z.dati), [{ t: 'Chiudi finestra' }, { t: 'Ristampa', c: '', f: function () { stampaChiusura(z, true, true); return false; } }], 'enorme'); };
  }
  /* Mostra l'anteprima e, dall'app o dal programma Windows, stampa subito */
  function stampa(d, t, fissi) {
    var s, v = finestra(t.titolo.charAt(0) + t.titolo.slice(1).toLowerCase(), (fissi ? '' : spunta('Stampa anche i prodotti', 'pr', false)) + '<p id="stS" class="prova" hidden></p><pre class="ricevuta"></pre>', [{ t: 'Chiudi finestra' }, { t: fissi ? 'Stampa di nuovo' : 'Stampa', c: '', f: async function () { await invia(); return false; } }]);
    function prepara() { if (!fissi) t.prodotti = flag(v, 'pr'); s = EscPos.statistiche(d, imp, t); $('pre', v).textContent = s.testo; }
    async function invia() { var st = $('#stS', v); st.hidden = false; st.textContent = 'Stampa in corso…'; if (!await EscPos.pronto()) { st.textContent = EscPos.manca() + '. Intanto puoi stampare dal browser.'; window.print(); return; } try { await EscPos.documento(s, imp); st.textContent = 'Stampato.'; } catch (e) { st.textContent = 'Stampa non riuscita: ' + e.message + '. Controlla la stampante e riprova.'; } }
    if (!fissi) $('[name=pr]', v).onchange = prepara; prepara(); if (fissi) EscPos.pronto().then(function (si) { if (si) invia(); });
  }
  return { apri: apri };
})();
