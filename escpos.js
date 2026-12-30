/* Scontrino ESC/POS: crea i byte per la stampante e l'anteprima a video */
var EscPos = (function () {
  var MAPPA = { 'à': 0x85, 'è': 0x8A, 'é': 0x82, 'ì': 0x8D, 'ò': 0x95, 'ù': 0x97, 'À': 0xB7, 'È': 0xD4, 'É': 0x90, 'Ì': 0xDE, 'Ò': 0xE3, 'Ù': 0xEB, 'ç': 0x87, 'ñ': 0xA4, 'ö': 0x94, 'ü': 0x81, 'ä': 0x84, '°': 0xF8 };
  function pulisci(t) { return String(t === null || t === undefined ? '' : t).replace(/€/g, 'EUR').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' '); }
  var piatto = false;                                              // sulla fiscale il testo e' tutto della stessa grandezza
  function crea(col) {
    var b = [0x1B, 0x40, 0x1B, 0x74, 2], testo = [];             // reset, tabella PC850
    function byte(s) { for (var i = 0; i < s.length; i++) { var c = s.charAt(i), n = s.charCodeAt(i); b.push(n < 127 ? n : (MAPPA[c] || 63)); } }
    var o = {
      riga: function (t, op) {
        op = op || {}; var l = op.grande && !piatto ? Math.floor(col / 2) : col;
        pulisci(t).split('\n').forEach(function (p) {
          do { var s = p.slice(0, l); if (p.length > l && s.lastIndexOf(' ') > l / 2) s = s.slice(0, s.lastIndexOf(' ')); p = p.slice(s.length).replace(/^ /, '');
            b.push(0x1B, 0x61, op.centro ? 1 : 0, 0x1B, 0x45, op.forte || op.grande ? 1 : 0, 0x1D, 0x21, op.grande ? 0x11 : 0); byte(s); b.push(10);
            testo.push((op.centro ? new Array(Math.max(0, Math.floor((col - s.length) / 2)) + 1).join(' ') : '') + s);
          } while (p.length);
        }); return o;
      },
      coppia: function (a, z, op) {
        op = op || {}; var l = op.grande && !piatto ? Math.floor(col / 2) : col; a = pulisci(a); z = pulisci(z);
        if (a.length + z.length + 1 > l) { o.riga(a, op); a = ''; }
        return o.riga(a + new Array(Math.max(1, l - a.length - z.length) + 1).join(' ') + z, op);
      },
      linea: function () { return o.riga(new Array(col + 1).join('-')); },
      fine: function () { b.push(0x1B, 0x64, 4, 0x1D, 0x56, 66, 0); return { byte: b, testo: testo.join('\n') }; }
    }; return o;
  }
  function conto(c, i, copia) {
    var p = crea(Number(i.stampante_colonne) || 48);
    p.riga(i.nome_negozio, { centro: true, grande: true });
    if (i.scontrino_testa) p.riga(i.scontrino_testa, { centro: true });
    p.linea(); if (c.fattura) p.riga('Fattura n. ' + c.fattura.numero, { forte: true }); p.coppia('Conto n. ' + c.numero, dataOra(c.creato_il).replace(',', '')); if (c.tavolo) p.riga('Tavolo ' + c.tavolo + (c.sala ? ' - ' + c.sala : '') + (c.coperti ? ' - coperti ' + c.coperti : ''));
    if (docN(c.fiscale_rif)) p.riga(docN(c.fiscale_rif).toUpperCase(), { forte: true });
    if (copia) p.riga('*** COPIA ***', { centro: true, forte: true });
    if (c.stato === 'annullato') p.riga('*** ANNULLATO ***', { centro: true, forte: true });
    p.linea();
    if (c.romana) p.riga(c.romana.toUpperCase(), { centro: true, forte: true });
    c.righe.forEach(function (r) { if (c.romana) return p.coppia(r.nome, num(r.totale)); p.coppia(r.qta + ' x ' + r.nome, num(r.totale)); if (r.qta > 1) p.riga('    ' + num(r.prezzo) + ' cad.'); if (r.varianti) p.riga('    + ' + r.varianti); if (r.nota) p.riga('    ' + r.nota); });
    if (Number(c.sconto) && !c.romana) { p.linea(); p.coppia('Subtotale', num(Number(c.totale) + Number(c.sconto))); p.coppia('Sconto', '-' + num(c.sconto)); }
    p.linea(); p.coppia('TOTALE EUR', num(c.totale), { grande: true }); p.linea();
    c.pagamenti.forEach(function (x) { p.coppia(x.nome + (x.tipo === 'card' ? ' n. ' + c.codice : ''), num(x.ricevuto)); }); if (Number(c.resto)) p.coppia('Resto', num(c.resto), { forte: true });
    if (c.cf) p.riga('C.F./P.IVA ' + c.cf); if (c.cliente) p.riga(c.cliente); if (c.saldo_dopo !== null) p.coppia('Saldo residuo EUR', num(c.saldo_dopo), { forte: true });
    if (c.operatore) p.riga('Operatore: ' + c.operatore);
    if (i.scontrino_piede) { p.linea(); p.riga(i.scontrino_piede, { centro: true }); }
    return p.fine();
  }
  /* Preconto: solo promemoria, prima del pagamento */
  function preconto(righe, sconto, totale, cliente, i, tavolo) {
    var p = crea(Number(i.stampante_colonne) || 48); p.riga(i.nome_negozio, { centro: true, grande: true }); if (i.scontrino_testa) p.riga(i.scontrino_testa, { centro: true });
    p.riga('PRECONTO', { centro: true, forte: true }); if (tavolo) p.riga(tavolo, { centro: true, forte: true }); p.riga(dataOra(new Date()).replace(',', ''), { centro: true }); p.linea();
    righe.forEach(function (r) { p.coppia(r.qta + ' x ' + r.nome, num(r.prezzo * r.qta)); if (r.dett) p.riga('    ' + r.dett); }); p.linea();
    if (sconto) p.coppia('Sconto', '-' + num(sconto)); p.coppia('TOTALE EUR', num(totale), { grande: true }); if (cliente) p.riga(cliente); p.linea(); p.riga('DOCUMENTO NON FISCALE', { centro: true }); return p.fine();
  }
  /* Conto non fiscale finalizzato: si puo' riprendere e fiscalizzare */
  function contoNf(n, i, copia) {
    var p = crea(Number(i.stampante_colonne) || 48); p.riga(i.nome_negozio, { centro: true, grande: true }); if (i.scontrino_testa) p.riga(i.scontrino_testa, { centro: true }); p.linea();
    p.riga('CONTO N. ' + n.numero, { centro: true, grande: true }); if (copia) p.riga('*** COPIA ***', { centro: true, forte: true }); if (n.stato === 'annullato') p.riga('*** ANNULLATO ***', { centro: true, forte: true });
    p.riga(dataOra(n.creato_il).replace(',', ''), { centro: true }); if (n.tavolo) p.riga('Tavolo ' + n.tavolo + (n.sala ? ' - ' + n.sala : '') + (n.coperti ? ' - coperti ' + n.coperti : ''), { centro: true }); p.linea();
    n.voci.forEach(function (r) { p.coppia(r.qta + ' x ' + r.nome, num(r.prezzo * r.qta)); if (r.dett) p.riga('    ' + r.dett); }); p.linea(); if (Number(n.sconto)) p.coppia('Sconto', '-' + num(n.sconto)); p.coppia('TOTALE EUR', num(n.totale), { grande: true }); if (n.cliente) p.riga(n.cliente); if (n.operatore_nome) p.riga('Operatore: ' + n.operatore_nome);
    p.linea(); p.riga('DOCUMENTO NON FISCALE', { centro: true, forte: true }); p.riga('Richiedi lo scontrino fiscale o la fattura', { centro: true }); return p.fine();
  }
  /* Copia di cortesia: la fattura vera e' il file XML */
  function fattura(f, i) {
    var p = crea(Number(i.stampante_colonne) || 48), c = f.cedente, k = f.cliente; function n(x) { return x.denominazione || x.cognome + ' ' + x.nome; }
    p.riga(n(c), { centro: true, forte: true }); p.riga(c.indirizzo + ', ' + c.cap + ' ' + c.comune + ' ' + c.provincia, { centro: true }); p.riga('P.IVA ' + c.piva, { centro: true }); p.linea(); p.riga(f.tipo === 'TD04' ? 'NOTA DI CREDITO' : 'FATTURA', { centro: true, grande: true }); p.coppia('N. ' + f.numero_doc, String(f.data).slice(0, 10).split('-').reverse().join('/'), { forte: true }); p.riga('Copia di cortesia, senza valore fiscale. L\'originale e\' il file inviato a SDI.'); p.linea();
    p.riga(n(k), { forte: true }); p.riga(k.indirizzo + ', ' + k.cap + ' ' + k.comune + ' ' + k.provincia); if (k.piva) p.riga('P.IVA ' + k.piva); if (k.cf) p.riga('C.F. ' + k.cf); p.linea();
    f.righe.forEach(function (r) { p.coppia(r.qta + ' x ' + r.nome, num(r.lordo)); }); p.linea(); f.riepilogo.forEach(function (g) { p.coppia('Imponibile ' + (Number(g.iva) ? num(g.iva) + '%' : g.natura), num(g.imponibile)); p.coppia('IVA', num(g.imposta)); }); p.coppia('TOTALE EUR', num(f.totale), { grande: true }); f.pagamenti.forEach(function (x) { p.coppia(x.nome, num(x.importo)); }); if (f.scontrino) p.riga('Rif. scontrino ' + f.scontrino.testo + ' del ' + f.scontrino.data.split('-').reverse().join('/')); if (f.causale) p.riga(f.causale); return p.fine();
  }
  function comanda(c, righe, st, copia) {
    var p = crea(Number(st.colonne) || 48); p.riga(st.nome, { centro: true, grande: true }); if (copia) p.riga('*** RISTAMPA ***', { centro: true, forte: true });
    if (c.titolo) { p.riga(c.titolo, { centro: true, grande: true }); p.coppia(c.sala + (c.coperti ? ' - coperti ' + c.coperti : ''), dataOra(c.creato_il).slice(-5), { forte: true }); }
    else p.coppia((c.tavolo ? 'Tavolo ' + c.tavolo + ' - ' : '') + 'Conto n. ' + c.numero, dataOra(c.creato_il).slice(-5), { forte: true });
    p.riga([c.cliente, c.operatore].filter(Boolean).join(' - ')); p.linea();
    var turni = righe.some(function (r) { return r.turno > 1; }), ut = 0;
    righe.slice().sort(function (a, b) { return (b.storno ? 1 : 0) - (a.storno ? 1 : 0) || (a.turno || 1) - (b.turno || 1); }).forEach(function (r) { var tr = r.storno ? -1 : r.turno || 1; if (turni && tr > 0 && tr !== ut) p.riga('----- TURNO ' + tr + ' -----', { centro: true, forte: true }); ut = tr; p.riga((r.storno ? 'ANNULLA ' : '') + r.qta + ' x ' + r.nome, { grande: true }); if (r.varianti) p.riga('  + ' + r.varianti, { forte: true }); if (r.nota) p.riga('  ' + r.nota, { forte: true }); }); p.linea(); return p.fine();
  }
  function avanti(t, righe, st) {
    var p = crea(Number(st.colonne) || 48); p.riga(st.nome, { centro: true, forte: true }); p.linea(); p.riga('AVANTI TURNO ' + t.turno, { centro: true, grande: true }); p.riga('TAVOLO ' + t.nome, { centro: true, grande: true }); p.linea();
    righe.forEach(function (r) { p.riga(r.qta + ' x ' + r.nome, { forte: true }); if (r.varianti) p.riga('  + ' + r.varianti); if (r.nota) p.riga('  ' + r.nota); }); p.linea(); p.coppia(t.operatore, dataOra(new Date()).slice(-5)); return p.fine();
  }
  function avvisoCucina(testo, operatore, st) { var p = crea(Number(st.colonne) || 48); p.riga(st.nome, { centro: true, forte: true }); p.linea(); p.riga(testo, { grande: true, centro: true }); p.linea(); p.coppia(operatore, dataOra(new Date()).slice(-5)); return p.fine(); }
  function saldo(c, mov, i) {
    var p = crea(Number(i.stampante_colonne) || 48); p.riga(i.nome_negozio, { centro: true, grande: true }); p.linea(); p.riga(c.nome + ' ' + c.cognome, { forte: true }); p.coppia('Card n. ' + c.codice, dataOra(new Date()).replace(',', ''));
    p.coppia('SALDO EUR', num(c.saldo), { grande: true }); p.linea(); mov.forEach(function (m) { p.coppia(dataOra(m.creato_il).slice(0, 5) + ' ' + NOMI_TIPO[m.tipo], num(m.importo)); }); return p.fine();
  }
  function ricarica(c, i) {
    var p = crea(Number(i.stampante_colonne) || 48); p.riga(i.nome_negozio, { centro: true, grande: true }); if (i.scontrino_testa) p.riga(i.scontrino_testa, { centro: true }); p.linea(); p.riga('RICARICA CARD', { centro: true, forte: true }); p.riga(c.cliente, { forte: true }); p.coppia('Badge n. ' + c.codice, dataOra(c.creato_il).replace(',', '')); p.linea();
    p.coppia('CARICO EUR', num(c.importo), { grande: true }); p.linea(); p.coppia('Contanti', num(c.ricevuto)); if (Number(c.resto)) p.coppia('Resto', num(c.resto), { forte: true }); p.coppia('Saldo card EUR', num(c.saldo_dopo), { forte: true }); if (c.operatore) p.riga('Operatore: ' + c.operatore); p.linea(); p.riga('DOCUMENTO NON FISCALE', { centro: true }); return p.fine();
  }
  function statistiche(d, i, t) {
    var p = crea(Number(i.stampante_colonne) || 48), mv = d.movimenti, k;
    function gruppo(titolo, l, nome) { if (!l.length) return; p.linea(); p.riga(titolo, { forte: true }); l.forEach(function (x) { p.coppia(x.qta + ' ' + nome(x), num(x.totale)); }); }
    p.riga(i.nome_negozio, { centro: true, grande: true }); p.riga(t.titolo, { centro: true, forte: true }); if (t.sotto) p.riga(t.sotto, { centro: true }); p.riga(t.periodo, { centro: true }); p.linea();
    p.coppia('Conti', String(d.conti)); p.coppia('Scontrino medio', num(d.media)); if (d.sconti_n) p.coppia('Sconti (' + d.sconti_n + ')', '-' + num(d.sconti)); if (d.annullati_n) p.coppia('Conti annullati (' + d.annullati_n + ')', num(d.annullati));
    p.coppia('VENDUTO', num(d.totale), { grande: true }); if (Number(d.storni_prec)) { p.coppia('Annulli su conti precedenti', '-' + num(d.storni_prec)); p.coppia('NETTO', num(d.totale - d.storni_prec), { forte: true }); }
    gruppo('PAGAMENTI', d.pagamenti || [], function (x) { return x.nome; }); if ((d.storni_pagamenti || []).length) gruppo('RIMBORSI DI CONTI PRECEDENTI', d.storni_pagamenti, function (x) { return x.nome; });
    if (d.iva.length) { p.linea(); p.riga('RIEPILOGO IVA', { forte: true }); d.iva.forEach(function (x) { p.coppia(x.nome, num(x.totale)); p.coppia('  imponibile ' + num(x.imponibile), 'imposta ' + num(x.imposta)); }); }
    gruppo('CATEGORIE', d.categorie, function (x) { return x.nome; }); if (t.prodotti) gruppo('PRODOTTI', d.prodotti, function (x) { return x.nome; }); if ((d.sale || []).some(function (x) { return x.nome !== 'Banco'; })) { gruppo('SALE (conti)', d.sale, function (x) { return x.nome; }); p.coppia('Coperti', String(d.coperti)); } gruppo('OPERATORI (conti)', d.operatori, function (x) { return x.nome; });
    if ((d.documenti || []).length) gruppo('DOCUMENTI', d.documenti, function (x) { return x.nome; }); if (d.conti_nf && d.conti_nf.n) p.coppia('Conti da fiscalizzare (' + d.conti_nf.n + ')', num(d.conti_nf.totale));
    p.linea(); p.riga('MOVIMENTI CARD', { forte: true }); for (k in NOMI_TIPO) if (mv[k]) p.coppia(NOMI_TIPO[k] + ' (' + mv[k].n + ')', num(mv[k].totale)); p.coppia('Credito totale dei clienti', num(d.credito)); p.linea(); p.riga('DOCUMENTO NON FISCALE', { centro: true }); return p.fine();
  }
  function prova(i) { var p = crea(Number(i.stampante_colonne) || 48); p.riga(i.nome_negozio, { centro: true, grande: true }); p.linea(); p.riga('PROVA DI STAMPA', { centro: true, forte: true }); p.coppia('Accenti: à è é ì ò ù', 'EUR 1,00'); p.linea(); return p.fine(); }
  /* Il ponte con la stampante lo mette l'app: Android oppure Renko Card Cassa per Windows */
  var MANCA = 'Per stampare in ESC/POS apri la cassa dall’app Renko Card Cassa';
  function pronto() { return Promise.resolve(!!window.CassaBridge); }
  /* Stampa tramite l'app Android o Windows. Restituisce una promessa. */
  var attese = {}, n = 0;
  window.__stampaEsito = function (id, bene, msg) { var a = attese[id]; if (!a) return; delete attese[id]; clearTimeout(a.t); if (bene) a.si(); else a.no(new Error(msg || 'Stampa non riuscita')); };
  function stampa(byte, i) {
    if (!window.CassaBridge) return Promise.reject(new Error(MANCA));
    if (!i.stampante_ip && !window.CassaBridge.windows) return Promise.reject(new Error('Imposta l’IP della stampante in Admin → Impostazioni'));
    var s = ''; for (var k = 0; k < byte.length; k++) s += String.fromCharCode(byte[k]);
    return new Promise(function (si, no) { var id = 's' + (++n); attese[id] = { si: si, no: no, t: setTimeout(function () { window.__stampaEsito(id, false, 'La stampante non risponde'); }, 20000) }; if (window.CassaBridge.windows) window.CassaBridge.stampa(id, i.stampante_ip, Number(i.stampante_porta), btoa(s), !i.comanda); else window.CassaBridge.stampa(id, i.stampante_ip, Number(i.stampante_porta), btoa(s)); });
  }
  function conStampante(s) { return { stampante_ip: s.ip, stampante_porta: s.porta, stampante_colonne: s.colonne, nome_negozio: s.nome, comanda: true }; }
  /* Fiscale: l'app parla con il registratore e risponde {esito, messaggio, rif}. Non va mai in errore. */
  var attF = {};
  window.__fiscaleEsito = function (id, r) { var a = attF[id]; if (!a) return; delete attF[id]; clearTimeout(a.t); a.si(r); };
  function fiscale(lavoro) {
    return new Promise(function (si) {
      if (!window.CassaBridge) return si({ esito: 'errore', messaggio: 'la fiscale stampa solo dall’app Renko Card Cassa', rif: '' });
      if (!window.CassaBridge.fiscale) return si({ esito: 'errore', messaggio: 'questa versione dell’app non stampa sulla fiscale: aggiornala', rif: '' });
      if (['scontrino', 'iva', 'annullo', 'gestionale'].indexOf(lavoro.azione) >= 0) { var an = lavoro.azione === 'annullo', nuovo = lavoro.azione === 'gestionale' || !!lavoro.cf, min = window.CassaBridge.windows ? [2, nuovo ? 8 : an ? 5 : 2] : nuovo ? [2, 2] : [1, an ? 4 : 2], ver = String(window.CassaBridge.versione()).split('.').map(Number);
        if (ver[0] < min[0] || ver[0] === min[0] && ver[1] < min[1]) return si({ esito: 'errore', messaggio: 'aggiorna l’app alla versione ' + min.join('.') + '.0 per ' + (nuovo ? lavoro.cf ? 'lo scontrino parlante' : 'stampare i documenti sulla fiscale' : an ? 'stampare gli annulli' : 'usare i nuovi pagamenti'), rif: '' }); }
      if (lavoro.azione === 'cassetto') { var vc = String(window.CassaBridge.versione()).split('.').map(Number), mc = window.CassaBridge.windows ? [2, 10] : [2, 4]; if (vc[0] < mc[0] || vc[0] === mc[0] && vc[1] < mc[1]) return si({ esito: 'errore', messaggio: 'aggiorna l’app alla versione ' + mc.join('.') + '.0 per aprire il cassetto dalla fiscale', rif: '' }); }
      if (!window.CassaBridge.windows && (ver && (ver[0] < 1 || ver[0] === 1 && ver[1] < 3))) (lavoro.righe || []).forEach(function (x) { if (x.breve) x.nome = x.breve; });      // app Android vecchia: tutto nella descrizione
      /* Note sotto il prodotto: le app piu' vecchie le sanno mettere solo sopra */
      var va = String(window.CassaBridge.versione()).split('.').map(Number), mn = window.CassaBridge.windows ? [2, 9] : [2, 3]; if (va[0] < mn[0] || va[0] === mn[0] && va[1] < mn[1]) (lavoro.righe || []).forEach(function (x) { if (x.sotto && x.sotto.length) x.dettagli = (x.dettagli || []).concat(x.sotto); });
      var id = 'f' + (++n); attF[id] = { si: si, t: setTimeout(function () { window.__fiscaleEsito(id, { esito: 'incerto', messaggio: 'La fiscale non ha risposto in tempo. Guarda se il documento è uscito', rif: '' }); }, lavoro.azione === 'chiusura' || lavoro.azione === 'annullo' ? 260000 : 150000) };
      window.CassaBridge.fiscale(id, JSON.stringify(lavoro));
    });
  }
  function fiscaleComando(azione, i) { return fiscale({ azione: azione, protocollo: i.fiscale_protocollo, ip: i.fiscale_ip, porta: i.fiscale_porta, fissa: !!i.fiscale_id }); }
  /* Preconti, conti, copie e letture: ESC/POS oppure documento gestionale sulla fiscale, come scelto in Impostazioni */
  /* Impulso del cassetto collegato alla stampante ESC/POS */
  function cassetto(i) { return stampa([0x1B, 0x70, 0, 25, 250], i); }
  function suFiscale(i) { return i.documenti_su === 'fiscale' && !!i.fiscale_protocollo && i.fiscale_protocollo !== 'nessuna'; }
  function doppio(f) { return function () { var a = Array.prototype.slice.call(arguments), s = f.apply(null, a); s.stretto = function () { piatto = true; try { return f.apply(null, a.map(function (x) { return x && x.nome_negozio !== undefined ? Object.assign({}, x, { stampante_colonne: 32 }) : x; })); } finally { piatto = false; } }; return s; }; }
  async function documento(s, i, forza) {
    if (!(forza || suFiscale(i))) return stampa(s.byte, i); var l = (s.stretto ? s.stretto() : s).testo.split('\n');
    var r = await fiscale({ azione: 'gestionale', protocollo: i.fiscale_protocollo, ip: i.fiscale_ip, porta: i.fiscale_porta, fissa: !!i.fiscale_id, coda: l }); if (r.esito !== 'emesso') throw new Error(r.messaggio);
  }
  preconto = doppio(preconto); conto = doppio(conto); contoNf = doppio(contoNf); fattura = doppio(fattura); saldo = doppio(saldo); statistiche = doppio(statistiche); ricarica = doppio(ricarica);
  return { cassetto: cassetto, fiscale: fiscale, fiscaleComando: fiscaleComando, documento: documento, suFiscale: suFiscale, contoNf: contoNf, fattura: fattura, preconto: preconto, avvisoCucina: avvisoCucina, avanti: avanti, ricarica: ricarica, pronto: pronto, manca: function () { return MANCA; }, comanda: comanda, saldo: saldo, statistiche: statistiche, conStampante: conStampante, conto: conto, prova: prova, stampa: stampa };
})();
