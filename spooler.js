/* Spooler fiscale: resta in ascolto e stampa lo scontrino delle ricariche PayPal. Gira nell'app Windows. */
(function () {
  var imp = {}, io = { permessi: [] }, pronto = false, occupato = false, pausa = false, lista = [], vista = 'eseguite', ultimo = '', letta = 0, fuori = 0;
  var K_PRESA = 'renko_spooler_presa', K_CORSO = 'renko_spooler_in_corso', K_ESITI = 'renko_spooler_esiti', K_CHI = 'renko_spooler_chiusura', chiusa = null, chiLetta = 0;
  window.__spoolerGiro = battito;                               // anche prima dell'accesso l'app sa che la pagina e' viva
  if (!avvia({}, 'spooler')) return;
  window.__spoolerGiro = giro; setInterval(giro, 5000);        // l'app Windows chiama anche lei: a finestra nascosta i timer del browser rallentano
  entra();

  async function entra() {
    try {
      var s = (await sb.auth.getSession()).data.session;
      if (!s) { $('#app').hidden = true; dici('errore', 'Accesso da fare', 'Entra con un account della cassa.'); return moduloAccesso($('#accesso'), 'Spooler fiscale', false, entra); }
      var r = await rpc('mio_profilo'); if (!r) { await sb.auth.signOut(); entra(); return avviso('Account non abilitato alla cassa.', 'errore'); }
      io = r; await leggiImp(); $('#accesso').innerHTML = ''; $('#app').hidden = false;
      $('#bCassa').hidden = !(window.CassaBridge && window.CassaBridge.modo); $('#bPc').hidden = !(window.CassaBridge && window.CassaBridge.impostazioni); $('[data-f=chiusura]').hidden = io.permessi.indexOf('chiusura') < 0; $('[data-f=sblocca]').hidden = io.permessi.indexOf('annulla') < 0;
      pronto = true; elenco(); giro();
    } catch (e) { dici('errore', 'Collegamento assente', traduci(e)); setTimeout(entra, 10000); }
  }
  async function leggiImp() { imp = await impDispositivo(await ok(sb.from('impostazioni').select('*').eq('id', 1).single())); applicaColore(imp.colore); $('#negozio').textContent = imp.nome_negozio + ' · Spooler fiscale'; }

  /* Stato grande in pagina e, nell'app, sull'icona vicino all'orologio */
  function dici(livello, titolo, testo) {
    var s = livello + titolo + testo; $('#stato').className = 'statoSpooler ' + livello; $('#sTit').textContent = titolo; $('#sTxt').textContent = testo || '';
    if (window.CassaBridge && window.CassaBridge.spooler) window.CassaBridge.spooler(livello, titolo, testo || '', s !== ultimo); ultimo = s;
  }
  function battito() { if (window.CassaBridge && window.CassaBridge.spooler) window.CassaBridge.spooler('', '', '', false); }
  function memoria(k) { try { return JSON.parse(leggiLocale(k) || 'null'); } catch (e) { return null; } }
  function tempo(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms); })]); }

  /* Un esito non si perde: resta scritto sul PC finche' il database non lo ha registrato */
  function aggiungiEsito(id, presa, r) { var l = memoria(K_ESITI) || []; l.push({ p_ric: id, p_presa: presa, p_esito: r.esito, p_rif: r.rif || '', p_msg: r.messaggio || '' }); salvaLocale(K_ESITI, JSON.stringify(l)); togliLocale(K_CORSO); togliLocale(K_PRESA); }
  async function inviaEsiti() {
    var l = memoria(K_ESITI) || [];
    while (l.length) { try { await tempo(rpc('spooler_esito', l[0]), 20000); } catch (e) { if (isRete(e) || !e.code || e.code === '42501') throw e; } l.shift(); letta = 0; salvaLocale(K_ESITI, JSON.stringify(l)); }
  }

  async function giro() {
    battito(); if (!pronto || occupato) return; occupato = true; var ancora = false, aRiposo = false;
    try {
      var c = memoria(K_CORSO);                                  // il programma si e' chiuso mentre stampava: decide l'operatore
      if (c) aggiungiEsito(c.id, c.presa, { esito: 'incerto', messaggio: 'Il programma si è chiuso durante la stampa: guarda se lo scontrino è uscito' });
      await inviaEsiti();
      if (pausa) dici('attesa', 'In pausa', 'Gli scontrini restano in coda finché non riprendi.');
      else if (!window.CassaBridge || !window.CassaBridge.fiscale) dici('errore', 'Solo consultazione', 'Gli scontrini escono dall’app Renko Card per Windows in modalità Spooler Fiscale.');
      else {
        var presa = memoria(K_PRESA); if (!presa) { presa = nuovoId(); salvaLocale(K_PRESA, JSON.stringify(presa)); }
        var r = await tempo(rpc('spooler_prendi', { p_presa: presa }), 20000);
        if (!r.attivo) { if (diciChiusura()) { /* gia' mostrato */ } else if (chiusa && chiusa.attiva) dici('ok', 'In attesa della chiusura', 'Chiusura fiscale alle ' + chiusa.ora + '. Lo scontrino delle ricariche PayPal è disattivato in Admin.'); else dici('attesa', 'Disattivato in Admin', 'Attiva lo scontrino delle ricariche in Impostazioni → Scontrino delle ricariche.'); }
        else if (r.lavoro) { await stampa(r, presa); ancora = true; }
        else if (r.errore) dici('errore', 'Manca un’impostazione', r.errore + '.');
        else if (r.attendi) dici('ok', 'In ascolto', 'La cassa sta usando la fiscale: aspetto che finisca.');
        else { aRiposo = true; riposo(); }
        if (!r.lavoro) ancora = await chiusura() || ancora;
      }
      fuori = 0;
    } catch (e) { fuori++; if (fuori > 1) dici('errore', 'Collegamento assente', traduci(e) + ' Riprovo da solo.'); }
    finally { occupato = false; }
    if (ancora || Date.now() - letta > 20000) { await elenco(); if (aRiposo && !occupato) riposo(); }
    if (ancora) setTimeout(giro, 300);
  }
  /* ---- chiusura fiscale automatica: l'ora la decide il database, che la assegna a un solo spooler per giorno */
  async function chiusura() {
    var m = memoria(K_CHI) || {};
    if (m.giorno && !m.esito) { m.esito = 'incerto'; m.messaggio = 'Il programma si è chiuso durante la chiusura: guarda sulla fiscale'; salvaLocale(K_CHI, JSON.stringify(m)); }
    if (m.esito) { await tempo(rpc('spooler_chiusura_esito', { p_giorno: m.giorno, p_presa: m.presa, p_esito: m.esito, p_msg: m.messaggio || '' }), 20000); togliLocale(K_CHI); m = {}; chiLetta = 0; }
    if (Date.now() - chiLetta < 15000) return false; chiLetta = Date.now(); if (!m.presa) { m.presa = nuovoId(); salvaLocale(K_CHI, JSON.stringify(m)); }
    var r = await tempo(rpc('spooler_chiusura', { p_presa: m.presa }), 20000); if (!r.chiudi) { chiusa = r; disChiusura(); return false; }
    m.giorno = r.giorno; salvaLocale(K_CHI, JSON.stringify(m)); dici('lavoro', 'Chiusura fiscale in corso', 'Può durare qualche minuto. Non spegnere la fiscale.');
    var e = await EscPos.fiscale(r.lavoro); m.esito = e.esito; m.messaggio = e.messaggio || ''; salvaLocale(K_CHI, JSON.stringify(m)); return true;
  }
  function dataG(g) { return String(g).split('-').reverse().slice(0, 2).join('/'); }
  function disChiusura() {
    var d = $('#chiAuto'), c = chiusa, u = c.ultima; if (!c.attiva && !c.da_verificare.length) { d.hidden = true; return; } d.hidden = false;
    d.innerHTML = '<p>' + (c.attiva ? '<b>Chiusura fiscale automatica alle ' + esc(c.ora) + '</b>' : '<b>Chiusura automatica disattivata</b>') + (u ? '<span>Ultima, ' + dataG(u.giorno) + ': ' + esc({ fatta: 'fatta', errore: 'non riuscita, riprovo da solo', in_corso: 'in corso', da_verificare: 'da verificare' }[u.stato]) + (u.messaggio && u.stato !== 'fatta' ? '. ' + esc(u.messaggio) : '') + '</span>' : '') + '</p>' + c.da_verificare.map(function (x) { return '<p class="prova ko">Chiusura del ' + dataG(x.giorno) + (x.nome ? ', ' + esc(x.nome) + ',' : '') + ' da verificare. ' + esc(x.messaggio) + '. ' + (io.permessi.indexOf('chiusura') >= 0 ? '<button class="btn piccolo chiaro" data-g="' + x.giorno + '" data-k="' + (x.fiscale || '') + '" data-si="1">È stata fatta</button> <button class="btn piccolo chiaro" data-g="' + x.giorno + '" data-k="' + (x.fiscale || '') + '">Non è stata fatta</button>' : 'Avvisa chi può fare le chiusure.') + '</p>'; }).join('');
  }
  $('#chiAuto').onclick = function (e) { var b = e.target.closest('[data-g]'); if (!b) return; conBlocco(b, async function () { var si = !!b.dataset.si; if (!si && !await chiedi('La chiusura non è stata fatta?', 'Lo segno qui. Poi falla a mano con il pulsante “Chiusura fiscale”.', 'Non è stata fatta', true)) return; await rpc('spooler_chiusura_verificata', Object.assign({ p_giorno: b.dataset.g, p_fatta: si }, b.dataset.k ? { p_fiscale: b.dataset.k } : {})); chiLetta = 0; giro(); }); };
  function diciChiusura() {
    if (chiusa && chiusa.da_verificare.length) dici('errore', 'Chiusura fiscale da verificare', 'Guarda sulla fiscale e conferma qui sotto.');
    else if (chiusa && chiusa.ultima && chiusa.ultima.stato === 'errore') dici('errore', 'Chiusura fiscale non riuscita', maiuscola(chiusa.ultima.messaggio) + '. Riprovo da solo ogni 5 minuti.');
    else return false; return true;
  }
  function riposo() {
    var v = lista.filter(function (x) { return x.scontrino === 'da_verificare'; }).length, e = lista.filter(function (x) { return x.scontrino === 'da_stampare' && x.scontrino_msg; })[0];
    if (diciChiusura()) return;
    if (v) dici('errore', v === 1 ? 'Uno scontrino da verificare' : v + ' scontrini da verificare', 'Guarda sulla fiscale se è uscito e conferma nell’elenco.');
    else if (e) dici('errore', 'La fiscale non stampa', maiuscola(e.scontrino_msg) + '. Riprovo da solo.');
    else dici('ok', 'In ascolto', 'Lo scontrino esce da solo quando arriva un pagamento PayPal.');
  }
  function maiuscola(t) { t = String(t).replace(/\.$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  async function stampa(r, presa) {
    dici('lavoro', 'Stampa in corso', r.cliente + ', badge ' + r.codice + ', ' + eur(r.importo));
    salvaLocale(K_CORSO, JSON.stringify({ id: r.id, presa: presa }));
    var e = await EscPos.fiscale(r.lavoro);
    if (r.prova && e.esito === 'emesso') e.messaggio = 'Prova non fiscale stampata';
    aggiungiEsito(r.id, presa, e); await inviaEsiti();
  }

  async function elenco() {
    letta = Date.now();
    try { lista = await tempo(ok(sb.from('ricariche_paypal').select('*,clienti(nome,cognome,codice)').eq('stato', 'pagata').order('pagata_il', { ascending: false }).limit(200)), 20000); } catch (e) { return; }
    var oggi = giorno(new Date()), di = lista.filter(function (x) { return giorno(new Date(x.pagata_il)) === oggi; }), n = function (l, s) { return l.filter(function (x) { return x.scontrino === s; }).length; };
    $('#nCoda').textContent = n(lista, 'da_stampare') + n(lista, 'in_stampa'); $('#nVer').textContent = n(lista, 'da_verificare'); $('#nOggi').textContent = lista.filter(function (x) { return x.scontrino === 'stampato' && x.scontrino_il && giorno(new Date(x.scontrino_il)) === oggi; }).length;
    $('#nTot').textContent = eur(di.reduce(function (t, x) { return t + Number(x.importo); }, 0));
    disegna();
  }
  function disegna() {
    var st = lista.filter(function (x) { return x.scontrino === 'stampato'; });
    $('[data-vista=eseguite]').textContent = 'Ricariche eseguite (' + lista.length + ')'; $('[data-vista=stampate]').textContent = 'Scontrini stampati (' + st.length + ')';
    if (vista === 'stampate') {
      st.sort(function (a, b) { return new Date(b.scontrino_il || 0) - new Date(a.scontrino_il || 0); });
      $('#lista').innerHTML = tabella(['Stampato il', 'Cliente', '>Importo', 'Scontrino', ''], st.map(function (r) { return '<tr><td>' + (r.scontrino_il ? dataOra(r.scontrino_il) : '—') + '</td>' + riga(r); }), 'Ancora nessuno scontrino stampato.');
      return;
    }
    $('#lista').innerHTML = tabella(['Pagata il', 'Cliente', '>Importo', 'Scontrino', ''], lista.map(function (r) {
      return '<tr><td>' + dataOra(r.pagata_il) + '</td>' + riga(r);
    }), 'Ancora nessuna ricarica PayPal.');
  }
  function riga(r) {
      return '<td>' + esc(nomeCli(r.clienti)) + '<br><small>Badge ' + esc(r.clienti.codice) + '</small></td><td class="num">' + eur(r.importo) + '</td><td>' + statoScontrino(r) + '</td><td class="num">' + azioniScontrino(r, io) + '</td></tr>';
  }
  $('.sezioni').onclick = function (e) { var b = e.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; $$('[data-vista]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); disegna(); };
  $('#lista').onclick = function (e) { var b = e.target.closest('[data-az]'); if (b) scontrinoAzione(b, async function () { await elenco(); riposo(); giro(); }); };

  /* Comandi a mano: passano dalla stessa fila, mai insieme a uno scontrino */
  $$('[data-f]').forEach(function (b) { b.onclick = async function () {
    var a = b.dataset.f;
    if (a === 'chiusura' && !await chiedi('Fare la chiusura fiscale?', 'Azzera la giornata sul registratore e trasmette i corrispettivi. Riguarda tutti gli scontrini fatti su questa fiscale e non si può annullare.', 'Esegui chiusura fiscale', true)) return;
    if (a === 'sblocca' && !await chiedi('Sbloccare la fiscale?', 'Se c’è uno scontrino aperto non ancora pagato, viene annullato.', 'Sblocca', true)) return;
    conBlocco(b, async function () {
      if (!window.CassaBridge) throw new Error('Funziona solo dall’app Renko Card per Windows.');
      for (var k = 0; occupato && k < 400; k++) await new Promise(function (s) { setTimeout(s, 500); });
      if (occupato) throw new Error('La fiscale è occupata: riprova tra poco.'); occupato = true;
      try { await leggiImp(); if (imp.fiscale_protocollo === 'nessuna') throw new Error('Scegli il protocollo in Admin → Impostazioni → Stampante fiscale.'); avviso('Attendi la fiscale…'); var r = await EscPos.fiscaleComando(a, imp); avviso(maiuscola(r.messaggio) + '.', r.esito === 'emesso' ? '' : 'errore'); if (a === 'chiusura' && r.esito === 'emesso') await rpc('fiscale_chiusa'); } finally { occupato = false; }
    });
  }; });
  $('#bPausa').onclick = function () { pausa = !pausa; this.textContent = pausa ? 'Riprendi' : 'Metti in pausa'; if (pausa && !occupato) dici('attesa', 'In pausa', 'Gli scontrini restano in coda finché non riprendi.'); else giro(); };
  Fatture.avviaPec();
  $('#bPc').onclick = function () { window.CassaBridge.impostazioni(); };
  $('#bCassa').onclick = async function () { if (occupato) return avviso('Aspetta la fine della stampa.', 'errore'); if (await chiedi('Tornare alla cassa?', 'Questo PC smette di stampare gli scontrini delle ricariche PayPal: restano in coda finché non riapri lo spooler.', 'Torna alla cassa')) window.CassaBridge.modo('cassa'); };
  $('#bEsci').onclick = async function () { if (occupato) return avviso('Aspetta la fine della stampa.', 'errore'); if (!await chiedi('Cambiare account?', 'Finché nessuno entra, gli scontrini non escono.', 'Esci')) return; pronto = false; await sb.auth.signOut(); entra(); };
})();
