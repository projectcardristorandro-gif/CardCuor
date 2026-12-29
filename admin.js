/* Amministrazione */
(function () {
  var V = $('#vista'), imp = {}, scheda = 'panoramica', giro = 0;
  var SCHEDE = [['panoramica', 'Panoramica'], ['clienti', 'Clienti'], ['movimenti', 'Movimenti'], ['paypal', 'Ricariche PayPal'], ['conti', 'Conti'], ['archivi', 'Archivi'], ['statistiche', 'Statistiche'], ['impostazioni', 'Impostazioni']];
  /* Aperto dalla cassa: se l'operatore e' amministratore entra subito, altrimenti serve un accesso
     amministratore che vale solo per questa visita, senza scollegare la cassa */
  var daCassa = /[?&]da=cassa/.test(location.search), temporanea = false;
  if (!avvia()) return;
  if (daCassa) { $('#versoCassa').textContent = 'Torna alla cassa'; $('#versoCassa').onclick = async function (e) { e.preventDefault(); if (temporanea) await sb.auth.signOut({ scope: 'local' }); location.href = 'cassa.html'; }; }
  entra();
  async function entra() {
    try {
      var s = (await sb.auth.getSession()).data.session; if (!s && daCassa && !temporanea) { visita(); return entra(); } if (!s) return login();
      if (await rpc('mio_ruolo') !== 'admin') {
        if (daCassa && !temporanea) { visita(); return entra(); }
        await sb.auth.signOut({ scope: 'local' }); login(); return avviso('Questo account non è amministratore.', 'errore'); }
      imp = await ok(sb.from('impostazioni').select('*').eq('id', 1).single()); testata(); $('#accesso').innerHTML = ''; $('#app').hidden = false; apri(location.hash.slice(1) in VISTE ? location.hash.slice(1) : 'panoramica');
    } catch (e) { $('#accesso').innerHTML = '<div class="scheda accesso"><h1>Amministrazione</h1><p>' + esc(traduci(e)) + '</p><button class="btn largo">Riprova</button><button class="testo" onclick="finestraCollegamento()">⚙ Collegamento Supabase</button></div>'; $('#accesso .btn').onclick = entra; }
  }
  function visita() { sb.auth.stopAutoRefresh(); avvia({ auth: { storage: window.sessionStorage, storageKey: 'renko-admin-visita' } }); temporanea = true; }
  function login() {
    moduloAccesso($('#accesso'), 'Amministrazione', !daCassa, entra);
    if (daCassa) { var b = document.createElement('a'); b.href = 'cassa.html'; b.className = 'btn chiaro largo'; b.textContent = 'Torna alla cassa'; $('#accesso form').appendChild(b); }
  }
  function testata() { applicaColore(imp.colore); $('#negozio').textContent = imp.nome_negozio; }
  $('#esci').onclick = async function () { await sb.auth.signOut({ scope: 'local' }); location.reload(); };
  $('#nav').onclick = function (e) { var b = e.target.closest('[data-s]'); if (b) apri(b.dataset.s); };
  async function apri(s) {
    scheda = s; var g = ++giro; history.replaceState(null, '', '#' + s);
    $('#nav').innerHTML = SCHEDE.map(function (x) { return '<button role="tab" data-s="' + x[0] + '" aria-selected="' + (x[0] === s) + '">' + x[1] + '</button>'; }).join('');
    V.innerHTML = '<p class="vuoto">Caricamento…</p>'; try { await VISTE[s](function () { return g === giro; }); } catch (e) { if (g === giro) V.innerHTML = '<div class="scheda"><p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button></div>', $('.btn', V).onclick = function () { apri(s); }; }
  }
  function fineGiorno(g) { var d = new Date(g + 'T00:00:00'); d.setDate(d.getDate() + 1); return d.toISOString(); }
  function inizio(g) { return new Date(g + 'T00:00:00').toISOString(); }

  var VISTE = {
    panoramica: async function (vivo, dal, al) {
      dal = dal || giorno(new Date()); al = al || dal; var d = await rpc('admin_riepilogo', { p_dal: dal, p_al: al }); if (!vivo()) return; var t = d.totali;
      V.innerHTML = '<div class="testata"><h1>Panoramica</h1><input type="date" id="dal" aria-label="Dal" value="' + dal + '"><input type="date" id="al" aria-label="Al" value="' + al + '"><button class="btn" id="vai">Mostra</button></div>' +
        (d.in_attesa ? '<div class="scheda testata"><span><b>' + d.in_attesa + '</b> iscrizioni da approvare</span><button class="btn piccolo" id="att">Vedi</button></div>' : '') + (d.paypal_da_vedere ? '<div class="scheda testata"><span><b>' + d.paypal_da_vedere + '</b> ricariche PayPal da controllare</span><button class="btn piccolo" id="pp">Vedi</button></div>' : '') +
        '<div class="numeri">' + [['Speso con card', eur(-(t.spesa || 0) - (t.storno || 0))], ['Conti', d.conti], ['Ricariche PayPal', eur(t.ricarica_paypal)], ['Ricariche contanti', eur(t.ricarica_contanti)], ['Credito totale dei clienti', eur(d.credito_clienti)], ['Clienti attivi', d.clienti_attivi]].map(function (x) { return '<div><span>' + x[0] + '</span><strong>' + x[1] + '</strong></div>'; }).join('') + '</div><h2>Prodotti venduti</h2>' +
        tabella(['Prodotto', '>Quantità', '>Totale'], d.prodotti.map(function (p) { return '<tr><td>' + esc(p.nome) + '</td><td class="num">' + p.qta + '</td><td class="num">' + eur(p.totale) + '</td></tr>'; }), 'Nessuna vendita nel periodo.');
      $('#vai').onclick = function () { conBlocco(this, function () { return VISTE.panoramica(vivo, $('#dal').value, $('#al').value); }); };
      if ($('#att')) $('#att').onclick = function () { filtroClienti = 'in_attesa'; apri('clienti'); }; if ($('#pp')) $('#pp').onclick = function () { apri('paypal'); };
    },
    clienti: async function (vivo) {
      V.innerHTML = '<div class="testata"><h1>Clienti</h1><input id="q" placeholder="Nome, telefono, email, n. card"><select id="st" aria-label="Stato"><option value="">Tutti</option><option value="in_attesa">In attesa</option><option value="attivo">Attivi</option><option value="bloccato">Bloccati</option></select><button class="btn" id="nuovo">Nuovo cliente</button></div><div id="el"></div>';
      $('#st').value = filtroClienti; filtroClienti = ''; var t, n = 0, pag = 0;
      async function carica() {
        var g = ++n, d = await rpc('staff_cerca_clienti', { p_testo: $('#q').value, p_stato: $('#st').value || null, p_limite: 51, p_salta: pag * 50 }); if (g !== n || !vivo()) return; var altri = d.length > 50; d = d.slice(0, 50);
        $('#el').innerHTML = tabella(['Card', 'Cliente', 'Contatti', 'Stato', '>Saldo', ''], d.map(function (c, i) { return '<tr><td>' + c.codice + '</td><td><b>' + esc(c.nome + ' ' + c.cognome) + '</b></td><td>' + esc(c.email) + '<br>' + esc(c.telefono) + '</td><td>' + et(c.stato, NOMI_STATO[c.stato]) + '</td><td class="num">' + eur(c.saldo) + '</td><td class="num">' + (c.stato === 'in_attesa' ? '<button class="btn piccolo verde" data-ok="' + i + '">Approva</button> ' : '') + '<button class="btn piccolo chiaro" data-i="' + i + '">Apri</button></td></tr>'; }), 'Nessun cliente trovato.') +
          (pag || altri ? '<div class="azioni"><button class="btn chiaro" id="pr"' + (pag ? '' : ' disabled') + '>Precedenti</button><button class="btn chiaro" id="su"' + (altri ? '' : ' disabled') + '>Successivi</button></div>' : '');
        if ($('#pr')) { $('#pr').onclick = function () { pag--; agg(); }; $('#su').onclick = function () { pag++; agg(); }; }
        $('#el .tab').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.ok) { var c = d[b.dataset.ok]; conBlocco(b, async function () { await salva(c, 'attivo'); avviso('Card attivata'); await carica(); }); } else cliente(d[b.dataset.i], agg); };
      }
      function agg() { carica().catch(function (e) { avviso(traduci(e), 'errore'); }); }
      $('#q').oninput = function () { clearTimeout(t); t = setTimeout(function () { pag = 0; agg(); }, 250); }; $('#st').onchange = function () { pag = 0; agg(); }; $('#nuovo').onclick = function () { cliente(null, agg); }; await carica();
    },
    movimenti: async function (vivo) {
      await elenco(vivo, 'Movimenti', '<select id="ti" aria-label="Tipo"><option value="">Tutti i tipi</option>' + Object.keys(NOMI_TIPO).map(function (k) { return '<option value="' + k + '">' + NOMI_TIPO[k] + '</option>'; }).join('') + '</select>', function (da) {
        var q = sb.from('movimenti').select('*,clienti(nome,cognome,codice)').order('id', { ascending: false }); return $('#ti').value ? q.eq('tipo', $('#ti').value) : q;
      }, ['Data', 'Cliente', 'Tipo', '>Importo', '>Saldo dopo', 'Nota'], function (m) { return '<tr><td>' + dataOra(m.creato_il) + '</td><td>' + esc(nomeCli(m.clienti, true)) + '</td><td>' + NOMI_TIPO[m.tipo] + '</td><td class="num ' + (m.importo > 0 ? 'piu' : 'meno') + '">' + (m.importo > 0 ? '+' : '') + eur(m.importo) + '</td><td class="num">' + eur(m.saldo_dopo) + '</td><td>' + esc(m.nota) + '</td></tr>'; }, 'creato_il');
    },
    paypal: async function (vivo) {
      await elenco(vivo, 'Ricariche PayPal', '', function () { return sb.from('ricariche_paypal').select('*,clienti(nome,cognome,codice)').order('creata_il', { ascending: false }); },
        ['Data', 'Cliente', '>Importo', 'Stato', 'Transazione PayPal', 'Scontrino', ''], function (r) { return '<tr><td>' + dataOra(r.creata_il) + '</td><td>' + esc(r.clienti.nome + ' ' + r.clienti.cognome) + ' (' + r.clienti.codice + ')</td><td class="num">' + eur(r.importo) + '</td><td>' + et(r.stato, { creata: 'Non completata', in_verifica: 'In verifica', pagata: 'Pagata', errore: 'Da controllare' }[r.stato]) + (r.ambiente === 'sandbox' ? ' ' + et('', 'prova') : '') + (r.errore ? '<br><small>' + esc(r.errore) + '</small>' : '') + '</td><td>' + esc(r.capture_id || '—') + '</td><td>' + statoScontrino(r) + '</td><td>' + azioniScontrino(r, { ruolo: 'admin' }) + (r.stato !== 'pagata' ? '<button class="btn piccolo chiaro" data-v="' + r.id + '">Verifica</button>' : '') + '</td></tr>'; }, 'creata_il',
        function (b, ric) { if (b.dataset.az) scontrinoAzione(b, ric); if (b.dataset.v) conBlocco(b, async function () { var s = await rpc('admin_paypal_verifica', { p_ric: b.dataset.v }); avviso(s === 'pagata' ? 'Pagata: credito accreditato' : 'PayPal non risulta incassato'); await ric(); }); });
    },
    conti: async function (vivo) {
      await elenco(vivo, 'Conti', '', function () { return sb.from('conti').select('*,clienti(nome,cognome,codice)').order('creato_il', { ascending: false }); }, ['N.', 'Data', 'Cliente', 'Operatore', 'Stato', '>Totale', ''], function (c) { return '<tr><td>' + c.numero + '</td><td>' + dataOra(c.creato_il) + '</td><td>' + esc(nomeCli(c.clienti, true)) + '</td><td>' + esc(c.operatore_nome) + '</td><td>' + et(c.stato, c.stato === 'pagato' ? 'Pagato' : 'Annullato') + '</td><td class="num">' + eur(c.totale) + '</td><td><button class="btn piccolo chiaro" data-c="' + c.id + '">Apri</button></td></tr>'; }, 'creato_il',
        function (b, ric) { conBlocco(b, async function () {
          var c = await rpc('staff_conto', { p_conto: b.dataset.c }), az = [{ t: 'Chiudi' }];
          if (c.stato === 'pagato') az.unshift({ t: 'Annulla conto', c: 'rosso', f: function () { setTimeout(function () { annullaConto(c, ric); }, 0); } });
          finestra('Conto n. ' + c.numero, '<p>' + (c.cliente ? esc(c.cliente) + ' · ' : '') + dataOra(c.creato_il) + '</p><ul class="elenco">' + c.righe.map(function (r) { return '<li><span>' + r.qta + ' × ' + esc(r.nome) + (r.varianti || r.nota ? '<small>' + esc([r.varianti, r.nota].filter(Boolean).join(' · ')) + '</small>' : '') + '</span><b>' + eur(r.totale) + '</b></li>'; }).join('') + (Number(c.sconto) ? '<li><span>Sconto</span><b>−' + eur(c.sconto) + '</b></li>' : '') + '<li><b>Totale</b><b>' + eur(c.totale) + '</b></li>' + c.pagamenti.map(function (p) { return '<li><span>' + esc(p.nome) + '</span><span>' + eur(p.importo) + '</span></li>'; }).join('') + '</ul>', az);
        }); });
    },
    archivi: async function () { Archivi.apri(V); },
    statistiche: async function () { Statistiche.apri(V, imp, ['statistiche', 'chiusura']); },
    impostazioni: async function (vivo) {
      var r = await Promise.all([ok(sb.from('impostazioni').select('*').eq('id', 1).single()), ok(sb.from('staff').select('*').order('creato_il')), rpc('admin_paypal_stato'), tutti('aliquote'), tutti('pagamenti')]); if (!vivo()) return; imp = r[0]; var i = imp, staff = r[1], aliq = r[3], paga = r[4];
      function area(l, n, v, k) { return '<label>' + l + '<textarea name="' + n + '" rows="' + (k || 3) + '">' + esc(v) + '</textarea></label>'; }
      V.innerHTML = '<div class="testata"><h1>Impostazioni</h1></div><form class="scheda" data-f="negozio"><h2>Negozio e iscrizioni</h2><div class="due">' + campo('Nome del negozio', 'nome_negozio', i.nome_negozio, 'required maxlength="60"') + campo('Colore', 'colore', i.colore, 'type="color"') + campo('Messaggio nella pagina di accesso', 'messaggio_home', i.messaggio_home, 'maxlength="200"') + campo('Link informativa privacy', 'privacy_url', i.privacy_url, 'type="url" placeholder="https://"') + '</div>' + spunta('Approvo io ogni nuova iscrizione', 'approvazione_manuale', i.approvazione_manuale) + '<button class="btn">Salva</button></form>' +
        '<form class="scheda" data-f="ricariche"><h2>Ricariche e PayPal</h2><div class="due">' + campo('Importi proposti, separati da spazio', 'tagli', i.tagli.join(' ')) + '<div class="due">' + campo('Minimo €', 'ricarica_min', num(i.ricarica_min)) + campo('Massimo €', 'ricarica_max', num(i.ricarica_max)) + '</div>' + scelta('Ambiente PayPal', 'paypal_ambiente', i.paypal_ambiente, [['sandbox', 'Prova (sandbox)'], ['live', 'Reale (live)']]) + campo('Client ID', 'paypal_client_id', i.paypal_client_id, 'autocomplete="off"') + '<label>Secret<input name="segreto" type="password" autocomplete="new-password" placeholder="' + (r[2] ? 'Già salvato: scrivi solo per cambiarlo' : 'Incolla il secret') + '"></label></div>' + spunta('Ricarica PayPal attiva sul sito', 'paypal_attivo', i.paypal_attivo) + '<p class="nota">Il secret resta nel database e non viene più mostrato. Client ID e secret devono essere dello stesso ambiente.</p><button class="btn">Salva</button> <button type="button" class="btn chiaro" id="provapp">Prova collegamento PayPal</button></form>' +
        '<form class="scheda" data-f="fiscale"><h2>Stampante fiscale</h2><div class="due">' + scelta('Protocollo', 'fiscale_protocollo', i.fiscale_protocollo, [['nessuna', 'Nessuna: la cassa stampa solo in ESC/POS'], ['custom', 'Custom'], ['xonxoff', 'XON/XOFF']]) + '<div class="due">' + campo('Indirizzo IP', 'fiscale_ip', i.fiscale_ip, 'placeholder="192.168.0.120" pattern="[0-9.]*"') + campo('Porta', 'fiscale_porta', i.fiscale_porta, 'type="number" min="1" max="65535" required') + '</div>' + scelta('Con Custom vendi per', 'fiscale_iva_modo', i.fiscale_iva_modo, [['reparto', 'Reparto programmato'], ['iva', 'Numero di aliquota programmata']]) + campo('Comando iniziale (solo XON/XOFF)', 'fiscale_inizio', i.fiscale_inizio, 'maxlength="10"') + '</div><button class="btn">Salva</button></form>' +
        '<form class="scheda" id="corr"><h2>IVA e pagamenti sulla cassa fiscale</h2><p class="nota">Scrivi accanto a ogni voce il numero con cui è programmata sul registratore.</p><div class="colonne"><section><h3>IVA</h3>' + tabella(['Aliquota', '>' + (i.fiscale_protocollo === 'custom' && i.fiscale_iva_modo === 'iva' ? 'N. aliquota' : 'Reparto')], aliq.map(function (x) { return '<tr><td><b>' + esc(x.nome) + '</b> · ' + num(x.percentuale) + ' %</td><td class="num"><input class="codice" inputmode="numeric" data-a="' + x.id + '" value="' + esc(x.reparto) + '" aria-label="Numero per ' + esc(x.nome) + '"></td></tr>'; }), 'Nessuna aliquota.') + '</section><section><h3>Pagamenti</h3>' + tabella(['Pagamento', '>Codice'], paga.map(function (x) { return '<tr class="' + (x.attivo ? '' : 'spento') + '"><td><b>' + esc(x.nome) + '</b></td><td class="num"><input class="codice" inputmode="numeric" data-g="' + x.id + '" data-tipo="' + x.tipo + '" value="' + esc(x.codice) + '" placeholder="' + (x.tipo === 'contanti' || x.tipo === 'non_riscosso' && i.fiscale_protocollo !== 'xonxoff' ? 'auto' : '') + '" aria-label="Codice per ' + esc(x.nome) + '"></td></tr>'; }), 'Nessun pagamento.') + '</section></div><p class="nota">Pagamenti: con <b>Custom</b> è il numero della forma di pagamento programmata; vuoto = automatico per contanti e non riscosso. Con <b>XON/XOFF</b> è il numero prima della T. Per aggiungere IVA o pagamenti vai in Archivi.</p><button class="btn">Salva corrispondenze</button> ' + (i.fiscale_protocollo === 'xonxoff' ? '<button type="button" class="btn chiaro" id="epson">Metti i codici Epson</button>' : i.fiscale_protocollo === 'custom' && window.CassaBridge ? '<button type="button" class="btn chiaro" id="leggiIva">Leggi le aliquote dalla fiscale</button>' : '') + '</form>' +
        '<form class="scheda" data-f="ricscontrino"><h2>Scontrino delle ricariche PayPal</h2><p class="nota">Lo emette da solo il PC con l’app Renko Card in modalità Spooler Fiscale. Esce con “Ricarica Card di” nome e cognome e il numero del badge. I numeri di IVA e pagamento sono quelli della tabella qui sopra.</p>' + spunta('Emetti lo scontrino a ogni ricarica PayPal pagata', 'ricarica_scontrino', i.ricarica_scontrino) + '<div class="due">' + scelta('IVA della ricarica', 'ricarica_aliquota_id', i.ricarica_aliquota_id, [['', 'Scegli…']].concat(aliq.map(function (x) { return [x.id, x.nome]; }))) + scelta('Pagamento sulla fiscale', 'ricarica_pagamento_id', i.ricarica_pagamento_id || (paga.filter(function (x) { return x.tipo === 'elettronico' && x.attivo; })[0] || {}).id, paga.filter(function (x) { return x.tipo === 'elettronico' || x.tipo === 'altro' || x.id === i.ricarica_pagamento_id; }).map(function (x) { return [x.id, x.nome]; })) + scelta('Ricariche di prova (sandbox)', 'ricarica_prova_fiscale', i.ricarica_prova_fiscale, [['false', 'Stampa un foglio NON fiscale'], ['true', 'Stampa uno scontrino FISCALE vero']]) + '</div><button class="btn">Salva</button></form>' +
        '<form class="scheda" data-f="stampa"><h2>Stampante ESC/POS per preconti e letture</h2><div class="due">' + campo('Indirizzo IP', 'stampante_ip', i.stampante_ip, 'placeholder="192.168.0.112" pattern="[0-9.]*"') + campo('Porta', 'stampante_porta', i.stampante_porta, 'type="number" min="1" max="65535" required') + scelta('Carta', 'stampante_colonne', i.stampante_colonne, [[48, '80 mm (48 caratteri)'], [42, '80 mm (42 caratteri)'], [32, '58 mm (32 caratteri)']]) + scelta('Copie', 'stampante_copie', i.stampante_copie, [[1, '1'], [2, '2'], [3, '3']]) + area('Intestazione sotto il nome', 'scontrino_testa', i.scontrino_testa) + area('Fondo scontrino', 'scontrino_piede', i.scontrino_piede) + '</div><button class="btn">Salva</button></form>' +
        '<section class="scheda" id="staff"><h2>Accessi</h2><p class="nota">La persona crea prima l’account da questa pagina (“Crea account”) e conferma la mail.</p><ul class="elenco">' + staff.map(function (s, n) { return '<li><span><b>' + esc(s.nome || s.email) + '</b><small>' + esc(s.email) + '</small><small>' + (s.ruolo === 'admin' ? 'Può fare tutto' : esc(s.permessi.length ? 'Vendita, ' + s.permessi.map(function (x) { return PERMESSI[x]; }).join(', ').toLowerCase() : 'Solo vendita')) + '</small></span><span>' + et('', s.ruolo === 'admin' ? 'Amministratore' : 'Cassa') + ' <button class="btn piccolo chiaro" data-mod="' + n + '">Modifica</button></span></li>'; }).join('') + '</ul><button type="button" class="btn" data-mod="">Aggiungi accesso</button></section><p class="nota">Renko Card v' + VERSIONE + ' · <button class="testo" onclick="finestraCollegamento()">⚙ Collegamento Supabase</button></p>';
      var ind = document.createElement('div'); ind.className = 'indice'; $$('.scheda', V).forEach(function (x) { var h = $('h2', x); if (!h) return; var b = document.createElement('button'); b.type = 'button'; b.textContent = h.textContent; b.onclick = function () { var y = x.getBoundingClientRect().top + window.pageYOffset - 74; try { window.scrollTo({ top: y, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, y); } x.classList.remove('arriva'); void x.offsetWidth; x.classList.add('arriva'); }; ind.appendChild(b); }); V.insertBefore(ind, $('.scheda', V));
      $$('form[data-f]', V).forEach(function (f) { f.onsubmit = function (e) { e.preventDefault(); conBlocco($('.btn', f), async function () {
        var d = {}, t = f.dataset.f; $$('input[name],select[name],textarea[name]', f).forEach(function (x) { if (x.name !== 'segreto') d[x.name] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
        if (t === 'ricariche') {
          d.tagli = d.tagli.split(/[\s;]+/).filter(Boolean).map(leggiImporto); d.ricarica_min = leggiImporto(d.ricarica_min); d.ricarica_max = leggiImporto(d.ricarica_max);
          if (!(d.ricarica_min > 0 && d.ricarica_max >= d.ricarica_min && d.ricarica_max <= 5000)) throw new Error('Controlla minimo e massimo (al massimo 5.000 €).');
          if (d.tagli.some(function (x) { return !(x >= d.ricarica_min && x <= d.ricarica_max); })) throw new Error('Gli importi proposti devono stare tra minimo e massimo.');
          if (f.segreto.value) { await rpc('admin_paypal_segreto', { p_segreto: f.segreto.value }); f.segreto.value = ''; f.segreto.placeholder = 'Già salvato: scrivi solo per cambiarlo'; }
        }
        if (t === 'fiscale') d.fiscale_porta = Number(d.fiscale_porta);
        if (t === 'ricscontrino') {
          d.ricarica_aliquota_id = d.ricarica_aliquota_id || null; d.ricarica_pagamento_id = d.ricarica_pagamento_id || null; d.ricarica_prova_fiscale = d.ricarica_prova_fiscale === 'true';
          if (d.ricarica_scontrino && !d.ricarica_aliquota_id) throw new Error('Scegli l’IVA della ricarica.');
          if (d.ricarica_scontrino && !d.ricarica_pagamento_id) throw new Error('Aggiungi in Archivi un pagamento di tipo elettronico.');
          if (d.ricarica_prova_fiscale && !i.ricarica_prova_fiscale && !await chiedi('Scontrini fiscali veri per le prove?', 'Ogni ricarica finta di PayPal sandbox farà uscire uno scontrino vero, che verrà trasmesso con la chiusura.', 'Sì, stampa fiscali', true)) return;
        }
        if (d.privacy_url && !linkSicuro(d.privacy_url)) throw new Error('Il link privacy deve iniziare con https://');
        var n = await ok(sb.from('impostazioni').update(d).eq('id', 1).select().single()); imp = n; testata(); avviso('Impostazioni salvate'); if (t === 'fiscale') apri('impostazioni');
      }); }; });
      var corr = $('#corr');
      corr.onsubmit = function (e) { e.preventDefault(); conBlocco($('.btn', corr), async function () {
        var l = $$('input.codice', corr).map(function (x) { var v = x.value.trim(), n = v === '' ? null : Number(v), iva = !!x.dataset.a, max = iva && i.fiscale_protocollo === 'custom' && i.fiscale_iva_modo === 'iva' ? 9 : 99; if (n !== null && !(n >= (iva ? 1 : 0) && n <= max && n % 1 === 0)) throw new Error('Numero non valido: ' + x.getAttribute('aria-label') + '.'); return { x: x, n: n }; });
        for (var k = 0; k < l.length; k++) { var o = l[k]; if (String(o.n === null ? '' : o.n) === o.x.defaultValue) continue; await ok(o.x.dataset.a ? sb.from('aliquote').update({ reparto: o.n }).eq('id', o.x.dataset.a) : sb.from('pagamenti').update({ codice: o.n }).eq('id', o.x.dataset.g)); o.x.defaultValue = o.n === null ? '' : String(o.n); }
        avviso('Corrispondenze salvate'); }); };
      if ($('#epson')) $('#epson').onclick = function () { var E = { contanti: 1, elettronico: 3, ticket: 5, non_riscosso: 7, sconto: 53, card: 54 }; $$('[data-g]', corr).forEach(function (x) { if (E[x.dataset.tipo]) x.value = E[x.dataset.tipo]; }); avviso('Codici inseriti: controllali e premi Salva.'); };
      if ($('#leggiIva')) $('#leggiIva').onclick = function () { conBlocco(this, async function () {
        var r = await EscPos.fiscaleComando('iva', imp); if (r.esito !== 'emesso') throw new Error(r.messaggio); var t = (r.rif.match(/\d{4}/g) || []).slice(0, 6).map(function (x) { return Number(x) / 100; }); if (!t.length) throw new Error('La fiscale non ha restituito le aliquote.');
        var messi = 0; if (i.fiscale_iva_modo === 'iva') aliq.forEach(function (a) { var k = t.indexOf(Number(a.percentuale)); if (k >= 0 && Number(a.percentuale) > 0) { $('[data-a="' + a.id + '"]', corr).value = k + 1; messi++; } });
        finestra('Aliquote programmate sulla fiscale', '<ul class="elenco">' + t.map(function (x, k) { return '<li><span>Aliquota n. ' + (k + 1) + '</span><b>' + num(x) + ' %</b></li>'; }).join('') + '</ul><p class="nota">' + (i.fiscale_iva_modo === 'iva' ? 'Ho compilato ' + messi + ' corrispondenze: controllale e premi Salva.' : 'Stai vendendo per reparto: nella tabella va il numero del reparto che usa quell’aliquota.') + '</p>', [{ t: 'Chiudi', c: '' }]);
      }); };
      $('#provapp').onclick = function () { conBlocco(this, async function () { await rpc('admin_paypal_prova'); avviso('PayPal risponde: chiavi corrette'); }); };
      $('#staff').onclick = function (e) { var b = e.target.closest('[data-mod]'); if (b) accesso(b.dataset.mod === '' ? null : staff[b.dataset.mod]); };
    }
  }, filtroClienti = '';

  async function elenco(vivo, titolo, filtri, query, colonne, riga, campoData, azione) {
    var oggi = new Date(), d0 = new Date(); d0.setDate(d0.getDate() - 30); var pag = 0;
    V.innerHTML = '<div class="testata"><h1>' + titolo + '</h1>' + filtri + '<input type="date" id="dal" aria-label="Dal" value="' + giorno(d0) + '"><input type="date" id="al" aria-label="Al" value="' + giorno(oggi) + '"></div><div id="el"></div>';
    async function carica() {
      var q = query(); if ($('#dal').value) q = q.gte(campoData, inizio($('#dal').value)); if ($('#al').value) q = q.lt(campoData, fineGiorno($('#al').value));
      var d = await ok(q.range(pag * 100, pag * 100 + 100)); if (!vivo()) return; var altri = d.length > 100; d = d.slice(0, 100);
      $('#el').innerHTML = tabella(colonne, d.map(riga), 'Niente in questo periodo.') + (pag || altri ? '<div class="azioni"><button class="btn chiaro" id="pr"' + (pag ? '' : ' disabled') + '>Precedenti</button><button class="btn chiaro" id="su"' + (altri ? '' : ' disabled') + '>Successivi</button></div>' : '');
      if ($('#pr')) { $('#pr').onclick = function () { pag--; agg(); }; $('#su').onclick = function () { pag++; agg(); }; }
      $('#el .tab').onclick = function (e) { var b = e.target.closest('button'); if (b && azione) azione(b, carica); };
    }
    function agg() { carica().catch(function (e) { avviso(traduci(e), 'errore'); }); }
    $$('.testata select,.testata input', V).forEach(function (x) { x.onchange = function () { pag = 0; agg(); }; }); await carica();
  }
  var PERMESSI = { archivi: 'Archivi', statistiche: 'Statistiche e lettura', chiusura: 'Chiusura giornaliera', sconto: 'Sconti', annulla: 'Annullo conti' };
  function accesso(s) {
    var n = s || { nome: '', email: '', ruolo: 'cassa', permessi: ['sconto', 'statistiche'] }, az = [{ t: 'Chiudi' }, { t: 'Salva', c: '', f: async function (v) {
      await rpc('admin_staff_salva', { p_email: val(v, 'email'), p_nome: val(v, 'nome'), p_ruolo: val(v, 'ruolo'), p_permessi: Object.keys(PERMESSI).filter(function (k) { return flag(v, 'p_' + k); }) }); avviso('Accesso salvato'); apri('impostazioni'); } }];
    if (s) az.unshift({ t: 'Rimuovi', c: 'rosso', f: async function () { if (!await chiedi('Rimuovere l’accesso?', 'Questa persona non potrà più usare cassa e amministrazione.', 'Rimuovi', true)) return false; await rpc('admin_staff_rimuovi', { p_user: s.user_id }); apri('impostazioni'); } });
    var w = finestra(s ? 'Modifica accesso' : 'Nuovo accesso', campo('Nome (stampato sullo scontrino)', 'nome', n.nome, 'maxlength="40"') + campo('Email', 'email', n.email, 'type="email"' + (s ? ' readonly' : '')) + scelta('Ruolo', 'ruolo', n.ruolo, [['cassa', 'Cassa'], ['admin', 'Amministratore: può fare tutto']]) + '<div id="perm"><p class="nota">Oltre alla vendita può usare:</p>' + Object.keys(PERMESSI).map(function (k) { return spunta(PERMESSI[k], 'p_' + k, n.permessi.indexOf(k) >= 0); }).join('') + '</div>', az);
    function agg() { $('#perm', w).hidden = val(w, 'ruolo') === 'admin'; } $('[name=ruolo]', w).onchange = agg; agg();
  }
  function salva(c, stato, d) { d = d || c; return rpc('admin_salva_cliente', { p_id: c && c.id || null, p_nome: d.nome, p_cognome: d.cognome, p_telefono: d.telefono, p_email: d.email, p_note: d.note, p_stato: stato }); }
  function cliente(c, poi) {
    var n = c || { nome: '', cognome: '', telefono: '', email: '', note: '', stato: 'attivo' }, az = [{ t: 'Chiudi' }, { t: 'Salva', c: '', f: async function (v) { await salva(c, val(v, 'stato'), { nome: val(v, 'nome'), cognome: val(v, 'cognome'), telefono: val(v, 'telefono'), email: val(v, 'email'), note: val(v, 'note') }); avviso('Cliente salvato'); poi(); } }];
    if (c) { az.unshift({ t: 'Movimento manuale', f: function () { setTimeout(function () { movimento(c, poi); }, 0); } }); az.unshift({ t: 'Nuovo QR', f: async function () { if (await chiedi('Creare un nuovo QR?', 'Quello attuale smette di funzionare. Il saldo resta.', 'Crea nuovo QR', true)) { await rpc('admin_nuova_card', { p_cliente: c.id }); avviso('Nuovo QR creato'); poi(); } else return false; } }); az.unshift({ t: 'Elimina', c: 'rosso', f: async function () { if (!await chiedi('Eliminare il cliente?', 'È possibile solo se non ha movimenti.', 'Elimina', true)) return false; await rpc('admin_elimina_cliente', { p_cliente: c.id }); poi(); } }); }
    finestra(c ? c.nome + ' ' + c.cognome + ' · card ' + c.codice : 'Nuovo cliente', (c ? '<p>Saldo <b>' + eur(c.saldo) + '</b> · ' + (c.user_id ? 'iscritto dal sito' : 'senza accesso al sito') + '</p>' : '') + '<div class="due">' + campo('Nome', 'nome', n.nome) + campo('Cognome', 'cognome', n.cognome) + campo('Telefono', 'telefono', n.telefono, 'type="tel"') + campo('Email', 'email', n.email, 'type="email"' + (n.user_id ? ' readonly' : '')) + '</div><label>Stato<select name="stato">' + Object.keys(NOMI_STATO).map(function (s) { return '<option value="' + s + '"' + (s === n.stato ? ' selected' : '') + '>' + NOMI_STATO[s] + '</option>'; }).join('') + '</select></label>' + campo('Note interne', 'note', n.note), az, 'larga');
  }
  function movimento(c, poi) {
    var rif = nuovoId();
    finestra('Movimento manuale · ' + c.nome + ' ' + c.cognome, '<p>Saldo attuale <b>' + eur(c.saldo) + '</b></p><label>Tipo<select name="tipo"><option value="ricarica_contanti">Ricarica contanti</option><option value="rettifica">Rettifica (anche in meno, con −)</option></select></label>' + campo('Importo €', 'importo', '', 'inputmode="text"') + campo('Nota', 'nota', '') + '<p class="nota">Quando sarà attivo lo spooler di RistorAndro, le ricariche in contanti fatte lì arriveranno da sole: non inserirle anche qui.</p>', [{ t: 'Annulla' }, { t: 'Registra', c: '', f: async function (v) {
      var z = leggiImporto(val(v, 'importo').replace('−', '-')); if (!z) { avviso('Importo non valido.', 'errore'); return false; } var s = await rpc('admin_movimento', { p_cliente: c.id, p_tipo: val(v, 'tipo'), p_importo: z, p_nota: val(v, 'nota'), p_rif: rif }); avviso('Nuovo saldo: ' + eur(s)); poi(); } }]);
  }
})();
