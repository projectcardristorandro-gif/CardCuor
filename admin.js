/* Amministrazione */
(function () {
  var V = $('#vista'), imp = {}, cate = [], scheda = 'panoramica', giro = 0;
  var SCHEDE = [['panoramica', 'Panoramica'], ['clienti', 'Clienti'], ['movimenti', 'Movimenti'], ['paypal', 'Ricariche PayPal'], ['conti', 'Conti'], ['categorie', 'Categorie'], ['prodotti', 'Prodotti'], ['impostazioni', 'Impostazioni']];
  if (!avvia()) return;
  entra();
  async function entra() {
    try {
      var s = (await sb.auth.getSession()).data.session; if (!s) return moduloAccesso($('#accesso'), 'Amministrazione', true, entra);
      if (await rpc('mio_ruolo') !== 'admin') { await sb.auth.signOut(); moduloAccesso($('#accesso'), 'Amministrazione', true, entra); return avviso('Questo account non è amministratore.', 'errore'); }
      imp = await ok(sb.from('impostazioni').select('*').eq('id', 1).single()); testata(); $('#accesso').innerHTML = ''; $('#app').hidden = false; apri(location.hash.slice(1) in VISTE ? location.hash.slice(1) : 'panoramica');
    } catch (e) { $('#accesso').innerHTML = '<div class="scheda accesso"><h1>Amministrazione</h1><p>' + esc(traduci(e)) + '</p><button class="btn largo">Riprova</button><button class="testo" onclick="finestraCollegamento()">⚙ Collegamento Supabase</button></div>'; $('#accesso .btn').onclick = entra; }
  }
  function testata() { applicaColore(imp.colore); $('#negozio').textContent = imp.nome_negozio; }
  $('#esci').onclick = async function () { await sb.auth.signOut(); location.reload(); };
  $('#nav').onclick = function (e) { var b = e.target.closest('[data-s]'); if (b) apri(b.dataset.s); };
  async function apri(s) {
    scheda = s; var g = ++giro; history.replaceState(null, '', '#' + s);
    $('#nav').innerHTML = SCHEDE.map(function (x) { return '<button role="tab" data-s="' + x[0] + '" aria-selected="' + (x[0] === s) + '">' + x[1] + '</button>'; }).join('');
    V.innerHTML = '<p class="vuoto">Caricamento…</p>'; try { await VISTE[s](function () { return g === giro; }); } catch (e) { if (g === giro) V.innerHTML = '<div class="scheda"><p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button></div>', $('.btn', V).onclick = function () { apri(s); }; }
  }
  function tabella(t, r, vuoto) { return '<div class="tab"><table><thead><tr>' + t.map(function (x) { return '<th' + (x.charAt(0) === '>' ? ' class="num">' + x.slice(1) : '>' + x) + '</th>'; }).join('') + '</tr></thead><tbody>' + (r.length ? r.join('') : '<tr><td class="vuoto" colspan="' + t.length + '">' + vuoto + '</td></tr>') + '</tbody></table></div>'; }
  function et(s, t) { return '<span class="etichetta ' + s + '">' + esc(t || s) + '</span>'; }
  function campo(l, n, v, a) { return '<label>' + l + '<input name="' + n + '" value="' + esc(v) + '" ' + (a || '') + '></label>'; }
  function val(v, n) { return $('[name="' + n + '"]', v).value; }
  function spunta(l, n, v) { return '<label class="spunta"><input type="checkbox" name="' + n + '"' + (v ? ' checked' : '') + '><span>' + l + '</span></label>'; }
  function flag(v, n) { return $('[name="' + n + '"]', v).checked; }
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
      }, ['Data', 'Cliente', 'Tipo', '>Importo', '>Saldo dopo', 'Nota'], function (m) { return '<tr><td>' + dataOra(m.creato_il) + '</td><td>' + esc(m.clienti.nome + ' ' + m.clienti.cognome) + ' (' + m.clienti.codice + ')</td><td>' + NOMI_TIPO[m.tipo] + '</td><td class="num ' + (m.importo > 0 ? 'piu' : 'meno') + '">' + (m.importo > 0 ? '+' : '') + eur(m.importo) + '</td><td class="num">' + eur(m.saldo_dopo) + '</td><td>' + esc(m.nota) + '</td></tr>'; }, 'creato_il');
    },
    paypal: async function (vivo) {
      await elenco(vivo, 'Ricariche PayPal', '', function () { return sb.from('ricariche_paypal').select('*,clienti(nome,cognome,codice)').order('creata_il', { ascending: false }); },
        ['Data', 'Cliente', '>Importo', 'Stato', 'Transazione PayPal', 'Scontrino', ''], function (r) { return '<tr><td>' + dataOra(r.creata_il) + '</td><td>' + esc(r.clienti.nome + ' ' + r.clienti.cognome) + ' (' + r.clienti.codice + ')</td><td class="num">' + eur(r.importo) + '</td><td>' + et(r.stato, { creata: 'Non completata', in_verifica: 'In verifica', pagata: 'Pagata', errore: 'Da controllare' }[r.stato]) + (r.ambiente === 'sandbox' ? ' ' + et('', 'prova') : '') + (r.errore ? '<br><small>' + esc(r.errore) + '</small>' : '') + '</td><td>' + esc(r.capture_id || '—') + '</td><td>' + (r.scontrino === 'no' ? '—' : esc(r.scontrino.replace('_', ' '))) + '</td><td>' + (r.stato !== 'pagata' ? '<button class="btn piccolo chiaro" data-v="' + r.id + '">Verifica</button>' : '') + '</td></tr>'; }, 'creata_il',
        function (b, ric) { if (b.dataset.v) conBlocco(b, async function () { var s = await rpc('admin_paypal_verifica', { p_ric: b.dataset.v }); avviso(s === 'pagata' ? 'Pagata: credito accreditato' : 'PayPal non risulta incassato'); await ric(); }); });
    },
    conti: async function (vivo) {
      await elenco(vivo, 'Conti', '', function () { return sb.from('conti').select('*,clienti(nome,cognome,codice)').order('creato_il', { ascending: false }); }, ['N.', 'Data', 'Cliente', 'Operatore', 'Stato', '>Totale', ''], function (c) { return '<tr><td>' + c.numero + '</td><td>' + dataOra(c.creato_il) + '</td><td>' + esc(c.clienti.nome + ' ' + c.clienti.cognome) + ' (' + c.clienti.codice + ')</td><td>' + esc(c.operatore_nome) + '</td><td>' + et(c.stato, c.stato === 'pagato' ? 'Pagato' : 'Annullato') + '</td><td class="num">' + eur(c.totale) + '</td><td><button class="btn piccolo chiaro" data-c="' + c.id + '">Apri</button></td></tr>'; }, 'creato_il',
        function (b, ric) { conBlocco(b, async function () {
          var c = await rpc('staff_conto', { p_conto: b.dataset.c }), az = [{ t: 'Chiudi' }];
          if (c.stato === 'pagato') az.unshift({ t: 'Annulla conto', c: 'rosso', f: async function (v) { var m = val(v, 'motivo').trim(); if (!m) { avviso('Scrivi il motivo dell’annullo.', 'errore'); return false; } await rpc('admin_annulla_conto', { p_conto: c.id, p_motivo: m }); avviso('Conto annullato, credito restituito'); await ric(); } });
          finestra('Conto n. ' + c.numero, '<p>' + esc(c.cliente) + ' · ' + dataOra(c.creato_il) + '</p><ul class="elenco">' + c.righe.map(function (r) { return '<li><span>' + r.qta + ' × ' + esc(r.nome) + '</span><b>' + eur(r.totale) + '</b></li>'; }).join('') + '<li><b>Totale</b><b>' + eur(c.totale) + '</b></li></ul>' + (c.stato === 'pagato' ? campo('Motivo (per annullare e restituire il credito)', 'motivo', '') : ''), az);
        }); });
    },
    categorie: async function (vivo) {
      cate = await ok(sb.from('categorie').select('*').order('ordine').order('nome')); if (!vivo()) return;
      V.innerHTML = '<div class="testata"><h1>Categorie</h1><button class="btn" id="nuovo">Nuova categoria</button></div>' + tabella(['Categoria', 'Stato', 'Ordine', ''], cate.map(function (c, i) { return '<tr class="' + (c.attiva ? '' : 'spento') + '"><td><span class="pallino" style="background:' + esc(c.colore) + '"></span><b>' + esc(c.nome) + '</b></td><td>' + (c.attiva ? 'Visibile' : 'Nascosta') + '</td><td>' + frecce(i, cate.length) + '</td><td class="num"><button class="btn piccolo chiaro" data-i="' + i + '">Modifica</button></td></tr>'; }), 'Crea la prima categoria, per esempio “Bar” o “Pizze”.');
      function mod(c) { c = c || { nome: '', colore: imp.colore, attiva: true, ordine: cate.length }; var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { var d = { nome: val(v, 'nome').trim(), colore: val(v, 'colore'), attiva: flag(v, 'attiva'), ordine: c.ordine }; if (!d.nome) { avviso('Scrivi il nome.', 'errore'); return false; } await ok(c.id ? sb.from('categorie').update(d).eq('id', c.id) : sb.from('categorie').insert(d)); apri('categorie'); } }];
        if (c.id) az.unshift({ t: 'Elimina', c: 'rosso', f: async function () { await ok(sb.from('categorie').delete().eq('id', c.id)); apri('categorie'); } });
        finestra(c.id ? 'Modifica categoria' : 'Nuova categoria', campo('Nome', 'nome', c.nome, 'maxlength="40"') + campo('Colore', 'colore', c.colore, 'type="color"') + spunta('Visibile in cassa', 'attiva', c.attiva) + (c.id ? '<p class="nota">Si può eliminare solo se non contiene prodotti.</p>' : ''), az); }
      $('#nuovo').onclick = function () { mod(); }; $('.tab', V).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.i) mod(cate[b.dataset.i]); else sposta(b, 'categorie', cate); };
    },
    prodotti: async function (vivo) {
      cate = await ok(sb.from('categorie').select('*').order('ordine').order('nome')); if (!vivo()) return;
      if (!cate.length) { V.innerHTML = '<div class="scheda"><h1>Prodotti</h1><p>Prima crea almeno una categoria.</p><button class="btn">Vai alle categorie</button></div>'; $('.btn', V).onclick = function () { apri('categorie'); }; return; }
      if (!cate.some(function (c) { return c.id === catProd; })) catProd = cate[0].id;
      var l = await ok(sb.from('prodotti').select('*').eq('categoria_id', catProd).order('ordine').order('nome')); if (!vivo()) return;
      var opz = function (s) { return cate.map(function (c) { return '<option value="' + c.id + '"' + (c.id === s ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join(''); }, cc = cate.filter(function (c) { return c.id === catProd; })[0];
      V.innerHTML = '<div class="testata"><h1>Prodotti</h1><select id="ca" aria-label="Categoria">' + opz(catProd) + '</select><button class="btn chiaro" id="lista">Incolla elenco</button><button class="btn" id="nuovo">Nuovo prodotto</button></div>' + tabella(['Prodotto', '>Prezzo', 'Stato', 'Ordine', ''], l.map(function (p, i) { return '<tr class="' + (p.attivo ? '' : 'spento') + '"><td><span class="pallino" style="background:' + esc(p.colore || cc.colore) + '"></span><b>' + esc(p.nome) + '</b></td><td class="num">' + (p.prezzo_libero ? 'Libero' : eur(p.prezzo)) + '</td><td>' + (p.attivo ? 'Visibile' : 'Nascosto') + '</td><td>' + frecce(i, l.length) + '</td><td class="num"><button class="btn piccolo chiaro" data-i="' + i + '">Modifica</button></td></tr>'; }), 'Nessun prodotto in questa categoria.');
      $('#ca').onchange = function () { catProd = this.value; apri('prodotti'); };
      function mod(p) { p = p || { nome: '', prezzo: '', attivo: true, ordine: l.length, categoria_id: catProd }; var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (v) {
          var lib = flag(v, 'libero'), z = lib ? 0 : leggiImporto(val(v, 'prezzo')), d = { nome: val(v, 'nome').trim(), prezzo: z, prezzo_libero: lib, categoria_id: val(v, 'cat'), colore: flag(v, 'usa') ? val(v, 'colore') : null, attivo: flag(v, 'attivo'), ordine: p.ordine };
          if (!d.nome || !(z >= 0)) { avviso('Controlla nome e prezzo.', 'errore'); return false; } await ok(p.id ? sb.from('prodotti').update(d).eq('id', p.id) : sb.from('prodotti').insert(d)); catProd = d.categoria_id; apri('prodotti'); } }];
        if (p.id) az.unshift({ t: 'Elimina', c: 'rosso', f: async function () { if (!await chiedi('Eliminare ' + p.nome + '?', 'I conti già fatti restano invariati.', 'Elimina', true)) return false; await ok(sb.from('prodotti').delete().eq('id', p.id)); apri('prodotti'); } });
        finestra(p.id ? 'Modifica prodotto' : 'Nuovo prodotto', campo('Nome', 'nome', p.nome, 'maxlength="60"') + '<div class="due">' + campo('Prezzo €', 'prezzo', p.prezzo === '' ? '' : num(p.prezzo), 'inputmode="decimal"') + '<label>Categoria<select name="cat">' + opz(p.categoria_id) + '</select></label></div>' + spunta('Prezzo libero: si digita in cassa', 'libero', p.prezzo_libero) + spunta('Usa un colore diverso dalla categoria', 'usa', p.colore) + campo('Colore', 'colore', p.colore || cc.colore, 'type="color"') + spunta('Visibile in cassa', 'attivo', p.attivo), az); }
      $('#nuovo').onclick = function () { mod(); };
      $('#lista').onclick = function () { finestra('Incolla elenco in ' + cc.nome, '<label>Un prodotto per riga: nome ; prezzo<textarea name="t" rows="10" placeholder="Caffè ; 1,30&#10;Cappuccino ; 1,60"></textarea></label><p class="nota">Va bene anche copiare due colonne da Excel.</p>', [{ t: 'Annulla' }, { t: 'Aggiungi', c: '', f: async function (v) {
        var err = [], d = []; val(v, 't').split('\n').forEach(function (r, i) { if (!r.trim()) return; var m = r.match(/^(.+?)\s*[;\t]\s*([^;\t]+?)\s*$/), z = m ? leggiImporto(m[2]) : NaN; if (!(z >= 0)) err.push(i + 1); else d.push({ nome: m[1].trim().slice(0, 60), prezzo: z, prezzo_libero: false, attivo: true, categoria_id: catProd, ordine: l.length + d.length }); });
        if (err.length || !d.length) { avviso(err.length ? 'Righe da correggere: ' + err.join(', ') : 'Elenco vuoto', 'errore'); return false; } await ok(sb.from('prodotti').insert(d)); avviso(d.length + ' prodotti aggiunti'); apri('prodotti'); } }]); };
      $('.tab', V).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.i) mod(l[b.dataset.i]); else sposta(b, 'prodotti', l); };
    },
    impostazioni: async function (vivo) {
      var r = await Promise.all([ok(sb.from('impostazioni').select('*').eq('id', 1).single()), ok(sb.from('staff').select('*').order('creato_il')), rpc('admin_paypal_stato')]); if (!vivo()) return; imp = r[0]; var i = imp, staff = r[1];
      function area(l, n, v, k) { return '<label>' + l + '<textarea name="' + n + '" rows="' + (k || 3) + '">' + esc(v) + '</textarea></label>'; }
      function sel(l, n, v, o) { return '<label>' + l + '<select name="' + n + '">' + o.map(function (x) { return '<option value="' + x[0] + '"' + (String(x[0]) === String(v) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>'; }
      V.innerHTML = '<div class="testata"><h1>Impostazioni</h1></div><form class="scheda" data-f="negozio"><h2>Negozio e iscrizioni</h2><div class="due">' + campo('Nome del negozio', 'nome_negozio', i.nome_negozio, 'required maxlength="60"') + campo('Colore', 'colore', i.colore, 'type="color"') + campo('Messaggio nella pagina di accesso', 'messaggio_home', i.messaggio_home, 'maxlength="200"') + campo('Link informativa privacy', 'privacy_url', i.privacy_url, 'type="url" placeholder="https://"') + '</div>' + spunta('Approvo io ogni nuova iscrizione', 'approvazione_manuale', i.approvazione_manuale) + '<button class="btn">Salva</button></form>' +
        '<form class="scheda" data-f="ricariche"><h2>Ricariche e PayPal</h2><div class="due">' + campo('Importi proposti, separati da spazio', 'tagli', i.tagli.join(' ')) + '<div class="due">' + campo('Minimo €', 'ricarica_min', num(i.ricarica_min)) + campo('Massimo €', 'ricarica_max', num(i.ricarica_max)) + '</div>' + sel('Ambiente PayPal', 'paypal_ambiente', i.paypal_ambiente, [['sandbox', 'Prova (sandbox)'], ['live', 'Reale (live)']]) + campo('Client ID', 'paypal_client_id', i.paypal_client_id, 'autocomplete="off"') + '<label>Secret<input name="segreto" type="password" autocomplete="new-password" placeholder="' + (r[2] ? 'Già salvato: scrivi solo per cambiarlo' : 'Incolla il secret') + '"></label></div>' + spunta('Ricarica PayPal attiva sul sito', 'paypal_attivo', i.paypal_attivo) + '<p class="nota">Il secret resta nel database e non viene più mostrato. Client ID e secret devono essere dello stesso ambiente.</p><button class="btn">Salva</button> <button type="button" class="btn chiaro" id="provapp">Prova collegamento PayPal</button></form>' +
        '<form class="scheda" data-f="stampa"><h2>Stampante ESC/POS della cassa</h2><div class="due">' + campo('Indirizzo IP', 'stampante_ip', i.stampante_ip, 'placeholder="192.168.0.112" pattern="[0-9.]*"') + campo('Porta', 'stampante_porta', i.stampante_porta, 'type="number" min="1" max="65535" required') + sel('Carta', 'stampante_colonne', i.stampante_colonne, [[48, '80 mm (48 caratteri)'], [42, '80 mm (42 caratteri)'], [32, '58 mm (32 caratteri)']]) + sel('Copie', 'stampante_copie', i.stampante_copie, [[1, '1'], [2, '2'], [3, '3']]) + area('Intestazione sotto il nome', 'scontrino_testa', i.scontrino_testa) + area('Fondo scontrino', 'scontrino_piede', i.scontrino_piede) + '</div><button class="btn">Salva</button></form>' +
        '<section class="scheda" id="staff"><h2>Accessi</h2><p class="nota">La persona crea prima l’account da questa pagina (“Crea account”) e conferma la mail.</p><ul class="elenco">' + staff.map(function (s) { return '<li><span><b>' + esc(s.nome || s.email) + '</b><small>' + esc(s.email) + '</small></span><span>' + et('', s.ruolo === 'admin' ? 'Amministratore' : 'Cassa') + ' <button class="btn piccolo chiaro" data-r="' + s.user_id + '">Rimuovi</button></span></li>'; }).join('') + '</ul><form style="margin-top:18px" class="due">' + campo('Nome (stampato sullo scontrino)', 'nome', '', 'maxlength="40"') + campo('Email', 'email', '', 'type="email" required') + sel('Ruolo', 'ruolo', 'cassa', [['cassa', 'Cassa'], ['admin', 'Amministratore']]) + '<label>&nbsp;<button class="btn largo">Aggiungi accesso</button></label></form></section><p class="nota">Renko Card v' + VERSIONE + ' · <button class="testo" onclick="finestraCollegamento()">⚙ Collegamento Supabase</button></p>';
      $$('form[data-f]', V).forEach(function (f) { f.onsubmit = function (e) { e.preventDefault(); conBlocco($('.btn', f), async function () {
        var d = {}, t = f.dataset.f; $$('input[name],select[name],textarea[name]', f).forEach(function (x) { if (x.name !== 'segreto') d[x.name] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
        if (t === 'ricariche') {
          d.tagli = d.tagli.split(/[\s;]+/).filter(Boolean).map(leggiImporto); d.ricarica_min = leggiImporto(d.ricarica_min); d.ricarica_max = leggiImporto(d.ricarica_max);
          if (!(d.ricarica_min > 0 && d.ricarica_max >= d.ricarica_min && d.ricarica_max <= 5000)) throw new Error('Controlla minimo e massimo (al massimo 5.000 €).');
          if (d.tagli.some(function (x) { return !(x >= d.ricarica_min && x <= d.ricarica_max); })) throw new Error('Gli importi proposti devono stare tra minimo e massimo.');
          if (f.segreto.value) { await rpc('admin_paypal_segreto', { p_segreto: f.segreto.value }); f.segreto.value = ''; f.segreto.placeholder = 'Già salvato: scrivi solo per cambiarlo'; }
        }
        if (d.privacy_url && !linkSicuro(d.privacy_url)) throw new Error('Il link privacy deve iniziare con https://');
        var n = await ok(sb.from('impostazioni').update(d).eq('id', 1).select().single()); imp = n; testata(); avviso('Impostazioni salvate');
      }); }; });
      $('#provapp').onclick = function () { conBlocco(this, async function () { await rpc('admin_paypal_prova'); avviso('PayPal risponde: chiavi corrette'); }); };
      $('#staff').onclick = function (e) { var b = e.target.closest('[data-r]'); if (b) conBlocco(b, async function () { if (!await chiedi('Rimuovere l’accesso?', 'Questa persona non potrà più usare cassa e amministrazione.', 'Rimuovi', true)) return; await rpc('admin_staff_rimuovi', { p_user: b.dataset.r }); apri('impostazioni'); }); };
      var fs = $('#staff form'); fs.onsubmit = function (e) { e.preventDefault(); conBlocco($('.btn', fs), async function () { await rpc('admin_staff_aggiungi', { p_email: val(fs, 'email'), p_nome: val(fs, 'nome'), p_ruolo: val(fs, 'ruolo') }); avviso('Accesso salvato'); apri('impostazioni'); }); };
    }
  }, filtroClienti = '', catProd = null;

  function frecce(i, n) { return '<button class="btn piccolo chiaro" data-su="' + i + '" aria-label="Sposta su"' + (i ? '' : ' disabled') + '>↑</button> <button class="btn piccolo chiaro" data-giu="' + i + '" aria-label="Sposta giù"' + (i < n - 1 ? '' : ' disabled') + '>↓</button>'; }
  function sposta(b, tab, l) { var i = Number(b.dataset.su || b.dataset.giu), j = b.dataset.su ? i - 1 : i + 1; conBlocco(b, async function () { var o = l.slice(), x = o[i]; o[i] = o[j]; o[j] = x; for (var k = 0; k < o.length; k++) if (o[k].ordine !== k) await ok(sb.from(tab).update({ ordine: k }).eq('id', o[k].id)); apri(tab); }); }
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
