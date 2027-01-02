/* Modalita' cassa: solo conti pagati con card */
(function () {
  if (window.CassaBridge && window.CassaBridge.spoolerAttivo) { location.replace('spooler.html'); return; }      // questo PC lavora come spooler
  var imp = {}, io = { permessi: [] }, cate = [], prod = [], vari = [], aliq = [], stam = [], metodi = [], pag = [], aggiornaPag = null, catSel = null, cli = null, righe = [], sconto = null, idConto = nuovoId(), inviato = false, pagando = false;
  var tav = null, divisione = null, romana = null, unico = 0, evid = -1, layout = {}, doc = { cf: '', int: null }, asp = null, ripreso = null, tasto = { n: '', per: 0 }, ultR = null, DISP = leggiLocale('renko_dispositivo');
  if (!DISP) { DISP = nuovoId(); salvaLocale('renko_dispositivo', DISP); }
  /* Palmare: stessa cassa, vista ridotta. Prima si vedono i tavoli, poi menu e conto del tavolo */
  var PALM = Lan.palmare(), vistaP = 'menu'; if (PALM) document.documentElement.classList.add('palmare'); if (window.CassaBridge && window.CassaBridge.palmare && (Lan.uno(DISP) || {}).palmare !== undefined && (Lan.uno(DISP) || {}).palmare !== null) window.CassaBridge.palmare(PALM);
  if (!avvia({}, true)) return;
  entra();
  /* Si parte subito con quello che c'e' sul dispositivo, poi si controlla con il cloud mentre la cassa e' gia' usabile */
  var svelto = false;
  async function subito() {
    if (svelto || !leggiLocale('renko_dentro') || !Rete.possibile()) return false; svelto = true; var g = leggiLocale('renko_operatore'); io = Rete.preso('cat').io; usa(Rete.preso('cat').r); Rete.collega({ dentro: true });
    $('#accesso').innerHTML = ''; if (io.operatori && !(io.operatore && g && g !== 'nessuno')) blocca(); else mostraCassa().catch(function (e) { avviso(traduci(e), 'errore'); }); return true;
  }
  async function verifica() {
    try {
      if (!await Rete.prova()) { if (!await Rete.caduta()) setTimeout(verifica, 5000); return; }
      var s = (await sb.auth.getSession()).data.session; if (!s) { if (await Rete.caduta()) return; togliLocale('renko_dentro'); return location.reload(); }
      var r = await rpc('mio_profilo'); if (!r || !r.operatori && leggiLocale('renko_operatore')) { if (!r) { togliLocale('renko_dentro'); await sb.auth.signOut({ scope: 'local' }); } togliLocale('renko_operatore'); return location.reload(); }
      var chiuso = !!$('#blocco'); if (!chiuso) { io = r; ricordaIo(); } await catalogo(); if (Rete.daInviare()) Rete.torna(); else Rete.pulisci(); presentati();
      if (r.operatori && !r.operatore && !$('#blocco')) { if (!pagando && !inviato) blocca(); } else if (!$('#app').hidden && !$('#app').classList.contains('modificaLayout')) disegna();
    } catch (e) { if (isRete(e) || !e.code) { if (!await Rete.caduta()) setTimeout(verifica, 5000); } else avviso(traduci(e), 'errore'); }
  }
  async function entra() {
    try {
      await Rete.pronta(); if (await subito()) return verifica();
      /* All'avvio senza rete si parte da quello che c'e' sul dispositivo */
      if (leggiLocale('renko_dentro') && Rete.possibile() && !await Rete.prova()) { Rete.collega({ dentro: true }); Rete.stacca(); io = Rete.preso('cat').io; if (io.operatori && !(io.operatore && leggiLocale('renko_operatore') && leggiLocale('renko_operatore') !== 'nessuno')) { await catalogo(); $('#accesso').innerHTML = ''; return blocca(); } }
      if (Rete.giu()) { if (!io.permessi.length && !io.nome) io = Rete.preso('cat').io; await catalogo(); return mostraCassa(); }
      var s = (await sb.auth.getSession()).data.session;
      if (!s) { if (await Rete.caduta()) return entra(); $('#app').hidden = true; return moduloAccesso($('#accesso'), 'Cassa', false, entra); }
      var r = await rpc('mio_profilo');
      if (!r) { await sb.auth.signOut(); entra(); return avviso('Account non abilitato alla cassa.', 'errore'); }
      if (!r.operatori && leggiLocale('renko_operatore')) { togliLocale('renko_operatore'); return entra(); }
      io = r; await catalogo(); salvaLocale('renko_dentro', '1'); Rete.collega({ dentro: true }); if (Rete.daInviare()) Rete.torna(); else Rete.pulisci(); presentati(); if (r.operatori && !r.operatore) { $('#accesso').innerHTML = ''; return blocca(); }
      await mostraCassa();
    } catch (e) { $('#accesso').innerHTML = '<div class="scheda accesso"><h1>Cassa</h1><p>' + esc(traduci(e)) + '</p><button class="btn largo">Riprova</button></div>'; $('#accesso .btn').onclick = entra; }
  }
  /* Dice al cloud nome e indirizzo di questo dispositivo e prende quelli degli altri */
  async function presentati() { if (!Lan.ponte() || Rete.giu()) return; try { var r = await Lan.presenta(); if (r) await Locale.presentato(); if (r && ((Lan.uno(Lan.mio) || {}).fiscale_id || null) !== (imp.fiscale_id || null) && !pagando && !inviato) { await catalogo(); disConto(); } if (r && Lan.palmare() !== PALM && !pagando && !inviato && !$('.velo') && (tav || !righe.length)) return location.reload(); if (r && Lan.uno(Lan.mio) && Lan.uno(Lan.mio).palmare === null && (r.nuovo || Lan.piccolo())) chiediNome(); else if (r && r.nuovo) chiediNome(); } catch (e) { console.warn('Dispositivi: ' + traduci(e)); } }
  function chiediNome() { if ($('#blocco') || $('.velo')) return setTimeout(chiediNome, 1500); var d = Lan.uno(Lan.mio); if (window.CassaBridge.windows || d.palmare === undefined) return Lan.finestraNome(d, null, true); Lan.finestraTipo(d, true, function (p) { if (p !== PALM) location.reload(); }); }
  setInterval(presentati, 300000); window.addEventListener('online', function () { setTimeout(presentati, 4000); });
  async function mostraCassa() { Interna.presto(); Copia.carica().then(function () { Copia.sincronizza(); }); $('#accesso').innerHTML = ''; $('#app').hidden = false; Barre.prepara(); Rete.collega({ dentro: true }); ripristina(); disegna(); if (tav && !inviato) await ricaricaTavolo(true); else if (!tav && !righe.length && !inviato && (imp.apri_sala || PALM)) Sala.apri(); }
  function usa(r) {
    var idF = (Lan.uno(Lan.mio) || {}).fiscale_id || null, f = (r[9] || []).filter(function (x) { return x.id === idF; })[0] || null, I = r[0];
    Sala.ci(r[6].length > 0); aliq = r[7].map(function (a) { return Object.assign({}, a, { reparto: codiceFiscale(I, f, 'iva', a.id, a.reparto) }); }); imp = conFiscale(I, f); dopoRipristino(); cate = albero(r[1].filter(function (c) { return c.attiva; })); prod = r[2].filter(function (p) { return p.attivo && cate.some(function (c) { return c.id === p.categoria_id; }); }); vari = r[3].filter(function (x) { return x.attiva; }); stam = r[4]; metodi = r[5].filter(function (x) { return x.attivo; }).map(function (m) { return Object.assign({}, m, { codice: codiceFiscale(I, f, 'pagamenti', m.id, m.codice) }); });
    applicaColore(imp.colore); $('#negozio').textContent = imp.nome_negozio; layout = imp.layout || {}; applicaLayout(); if (!cate.some(function (c) { return c.id === catSel; })) catSel = cate.length ? dentroCat(cate[0].id) : null;
  }
  /* Dopo il ripristino di un backup la copia tenuta qui per lavorare senza rete e' vecchia: si butta e si riscarica */
  function dopoRipristino() { var r = (imp.backup || {}).ripristinato || ''; if (Rete.giu() || r === (leggiLocale('renko_ripristino') || '')) return; salvaLocale('renko_ripristino', r); Copia.carica().then(Copia.svuota).then(function () { return Copia.sincronizza(); }).catch(function (e) { togliLocale('renko_ripristino'); console.warn('Copia locale: ' + traduci(e)); }); }
  async function catalogo() {
    var r = Rete.giu() ? Rete.preso('cat').r : await Promise.all([ok(sb.from('impostazioni').select('*').eq('id', 1).single()), tutti('categorie'), tutti('prodotti'), tutti('varianti'), tutti('stampanti'), tutti('pagamenti'), ok(sb.from('tavoli').select('id').limit(1)), tutti('aliquote'), tutti('operatori'), ok(sb.from('fiscali').select('*')).catch(function (e) { if (e.code) return []; throw e; })]); usa(r);
    if (!Rete.giu()) { Rete.tieni('cat', { r: r, io: io }); if (r[6].length) Sala.fotografa(); }
    if (!inviato) allinea(); contaSospesi(); inviaEsiti();
  }
  /* Riporta nel conto aperto i prezzi e le varianti attuali */
  function allinea() {
    var tolti = 0; righe = righe.filter(function (x) { var p = trova(x.p); if (!p) { tolti++; return false; } if (p.prezzo_libero ? x.base === undefined : !x.man) x.base = p.prezzo_libero ? x.prezzo : Number(p.prezzo); x.nome = p.nome; x.v = (x.v || []).filter(function (id) { return variante(id); }); prezza(x); return true; });
    if (tolti) avviso('Tolti dal conto ' + tolti + ' prodotti non più disponibili.', 'errore');
  }
  function variante(id) { return vari.filter(function (x) { return x.id === id; })[0]; }
  function prezza(x) { x.prezzo = Math.round((x.base + x.v.reduce(function (t, id) { return t + Number(variante(id).prezzo); }, 0)) * 100) / 100; }
  /* ---- operatori: la cassa resta collegata, chi lavora si riconosce col PIN. I permessi li controlla il database */
  var ultimoTocco = Date.now(); ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { ultimoTocco = Date.now(); }, true); });
  setInterval(function () { var m = Number(imp.operatore_richiedi); if (Interna.aperta()) return; if (m && io.operatore && !$('#blocco') && !$('.velo') && !pagando && !inviato && Date.now() - ultimoTocco > m * 60000) blocca(); else if (io.operatore && !Rete.giu() && leggiLocale('renko_operatore') === 'nessuno' && !$('#blocco') && !$('.velo') && !pagando && !inviato && !righe.length) blocca(); }, 5000);
  setInterval(function () { if (io.operatore && !Rete.giu() && !Interna.aperta() && !$('#blocco') && !$('.velo') && !pagando) rpc('mio_profilo').then(function (r) { if (r && r.operatori && !r.operatore) blocca(); }, function () { /* al prossimo giro */ }); }, 300000);
  async function blocca() {
    if ($('#blocco')) return; var v = document.createElement('div'); v.id = 'blocco'; v.innerHTML = '<div class="bloccoCorpo"><p class="oraB"></p><h1>' + esc(imp.nome_negozio || 'Cassa') + '</h1><div id="bScelta"><p class="vuoto">Caricamento…</p></div></div>'; document.body.appendChild(v);
    function ora() { var o = $('.oraB', v); if (!o || !document.body.contains(v)) return clearInterval(tic); o.textContent = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); } var tic = setInterval(ora, 5000), tasti = null; ora();
    function suTasto(e) { if (!document.body.contains(v) || v.id !== 'blocco') return document.removeEventListener('keydown', suTasto); if (tasti) tasti(e); } document.addEventListener('keydown', suTasto);
    if (io.operatore) { if (tav) try { await salvaTavolo(); } catch (e) { /* si salva piu' tardi */ } var chiEsce = io.operatore.id; if (Rete.giu()) Rete.conserva(chiEsce, leggiLocale('renko_operatore')); else { Rete.dimentica(chiEsce); try { await rpc('operatore_esci'); } catch (e) { /* scade da solo */ } } }
    salvaLocale('renko_operatore', 'nessuno'); io = { permessi: [], nome: '', operatori: true }; ricordaIo(); elencoOp();
    async function elencoOp() {
      var l; try { l = (Rete.preso('cat') ? Rete.preso('cat').r[8] : await tutti('operatori')).filter(function (o) { return o.attivo; }); } catch (e) { $('#bScelta', v).innerHTML = '<p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button>'; $('#bScelta .btn', v).onclick = elencoOp; return; }
      if (!l.length) { togliLocale('renko_operatore'); v.remove(); return entra(); }
      $('#bScelta', v).innerHTML = '<p>Chi sta lavorando?</p><div class="opGriglia">' + l.map(function (o, i) { return '<button data-o="' + i + '"><i style="background:' + esc(o.colore) + ';color:' + testoSu(o.colore) + '">' + esc(iniziali(o.nome)) + '</i><b>' + esc(o.nome) + '</b><small>' + (o.ruolo === 'admin' ? 'Amministratore' : 'Cassiere') + '</small></button>'; }).join('') + '</div><button class="testo" id="opAcc">Scollega questo dispositivo</button>';
      $('.opGriglia', v).onclick = function (e) { var b = e.target.closest('[data-o]'); if (!b) return; var o = l[b.dataset.o]; if (o.con_pin) pin(o); else conBlocco(b, function () { return prova(o, ''); }); };
      $('#opAcc', v).onclick = async function () { if (daSpedire()) return; if (!await chiedi('Scollegare il dispositivo?', 'Per riaprire la cassa serviranno email e password.', 'Scollega', true)) return; await Copia.svuota(); togliLocale('renko_operatore'); togliLocale('renko_dentro'); await sb.auth.signOut({ scope: 'local' }); location.reload(); };
    }
    function pin(o) {
      var c = ''; $('#bScelta', v).innerHTML = '<p><i class="opIni" style="background:' + esc(o.colore) + ';color:' + testoSu(o.colore) + '">' + esc(iniziali(o.nome)) + '</i> <b>' + esc(o.nome) + '</b></p><div class="pinPunti" aria-live="polite"></div><p class="pinMsg" role="alert"></p><div class="tasti pin">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map(function (k) { return '<button type="button"' + (k === '✓' ? ' class="si" aria-label="Conferma"' : k === '⌫' ? ' aria-label="Cancella"' : '') + '>' + k + '</button>'; }).join('') + '</div><button class="testo" id="opInd">Cambia operatore</button>';
      function dis() { $('.pinPunti', v).innerHTML = [0, 1, 2, 3, 4, 5].map(function (i) { return '<i class="' + (i < c.length ? 'pieno' : i > 3 ? 'forse' : '') + '"></i>'; }).join(''); } dis();
      async function batti(k) { if (k === '⌫') c = c.slice(0, -1); else if (k === '✓') { if (c.length < 4) return; var b = $('.pin .si', v); await conBlocco(b, async function () { var m = await prova(o, c); if (m) { c = ''; $('.pinMsg', v).textContent = m; var q = $('.pinPunti', v); q.classList.remove('no'); void q.offsetWidth; q.classList.add('no'); } }); } else if (c.length < 6) { c += k; $('.pinMsg', v).textContent = ''; } if ($('.pinPunti', v)) dis(); }
      $('.pin', v).onclick = function (e) { if (e.target.tagName === 'BUTTON') batti(e.target.textContent); }; $('#opInd', v).onclick = function () { tasti = null; elencoOp(); };
      tasti = function (e) { if ($('.velo')) return; if (/^[0-9]$/.test(e.key)) batti(e.key); else if (e.key === 'Backspace') batti('⌫'); else if (e.key === 'Enter') { e.preventDefault(); batti('✓'); } };
    }
    async function prova(o, c) {
      var x = null; if (!Rete.giu()) try { x = await rpc('operatore_entra', { p_id: o.id, p_pin: c }); } catch (e) { if (!isRete(e) || !await Rete.caduta()) throw e; }
      if (x) { if (!x.ok) return x.messaggio; salvaLocale('renko_operatore', x.gettone); Rete.ricordaPin(o.id, c).catch(function () { /* entrera' con la rete */ }); } else { var no = await Rete.entra(o, c); if (no) return no; }
      clearInterval(tic); ultimoTocco = Date.now(); v.id = 'bloccoVia'; setTimeout(function () { v.remove(); }, 260); if (!x) { io = ioDi(o); if ($('#app').hidden) { ricordaIo(); return mostraCassa(); } } else { if ($('#app').hidden && !Rete.preso('cat')) return entra(); io = await rpc('mio_profilo'); } ricordaIo(); if ($('#app').hidden) return mostraCassa(); disegna(); if (Sala.aperta()) Sala.apri();
    }
    function ioDi(o) { var tutto = o.ruolo === 'admin'; return { account: Rete.preso('cat').io.account, ruolo: tutto ? 'admin' : 'cassa', nome: o.nome, operatori: true, operatore: { id: o.id, nome: o.nome, ruolo: o.ruolo, colore: o.colore }, permessi: tutto ? Object.keys(PERMESSI_OP) : o.permessi, bloccate: tutto ? [] : o.bloccate || [] }; }
  }
  function iniziali(n) { var p = String(n).trim().split(/\s+/); return (p[0].charAt(0) + (p[1] ? p[1].charAt(0) : '')).toUpperCase(); }
  function ricordaIo() { var k = Rete.preso('cat'); if (k) { io.account = io.account || k.io.account; k.io = io; Rete.tieni('cat', k); } }
  /* Prima di scollegarsi tutto deve essere arrivato nel cloud */
  function daSpedire() { var n = Rete.daInviare(); if (n) avviso('Ci sono ancora vendite o tavoli da inviare al cloud: aspetta la rete prima di uscire.', 'errore'); return n > 0; }
  function fiscaleSi() { return imp.fiscale_protocollo && imp.fiscale_protocollo !== 'nessuna'; }
  var NO_PALM = ['archivi', 'statistiche', 'chiusura', 'incassa', 'non_riscosso', 'ricarica', 'sconto'], SI_PALM = { comanda: 1, avanti: 1, comande: 1, cerca: 1, m_aggiorna: 1, m_permessi: 1, m_esci: 1 };
  function noPalm(k) { return PALM && !SI_PALM[k] && !Lan.fa(k === 'collega' ? 'sposta' : k); }
  function puo(c, detto) { if (PALM && NO_PALM.indexOf(c) >= 0) { if (detto !== false) avviso('Non si può fare da un palmare.', 'errore'); return false; } var si = io.permessi.indexOf(c) >= 0; if (!si && detto !== false) avviso((io.operatore ? io.operatore.nome + ' non è abilitato' : 'Il tuo account non è abilitato') + '. Chiedi all’amministratore.', 'errore'); return si; }
  /* Funzioni tolte al cassiere in Admin, Operatori */
  function vietata(k, detto) { if (k && noPalm(k)) { if (detto !== false) avviso('Questo palmare non è abilitato. Lo decide l’amministratore in Dispositivi.', 'errore'); return true; } var no = !!k && (io.bloccate || []).indexOf(k) >= 0; if (no && detto !== false) avviso((io.operatore ? io.operatore.nome : 'Questo operatore') + ' non può usare “' + (BLOCCHI_MENU[k] || BLOCCHI_FUN[k] || k) + '”. Chiedi all’amministratore.', 'errore'); return no; }
  function custodita(k, f) { return function () { if (!vietata(k)) return f.apply(this, arguments); }; }
  function trova(id) { return prod.filter(function (p) { return p.id === id; })[0]; }
  function lordo() { return righe.reduce(function (t, r) { return t + Math.round(r.prezzo * 100) * r.qta; }, 0) / 100; }
  function valSconto() { if (!sconto) return 0; var l = lordo(); return Math.min(l, sconto.tipo === 'perc' ? Math.round(l * sconto.v) / 100 : sconto.v); }
  function totale() { return Math.round((lordo() - valSconto()) * 100) / 100; }
  function salvaStato() { salvaLocale('renko_cassa_conto', JSON.stringify({ id: idConto, inviato: inviato, cli: cli, righe: righe, sconto: sconto, pag: pag, tav: tav, divisione: divisione, romana: romana, doc: doc, ripreso: ripreso, asp: asp })); }
  function memorizza() { salvaStato(); if (tav && !inviato && !pagando && !divisione && !(romana && romana.pagate)) pianifica(); }
  function ripristina() { try { var d = JSON.parse(leggiLocale('renko_cassa_conto') || 'null'); if (d && d.id && (d.righe.length || d.inviato || d.tav)) { idConto = d.id; inviato = d.inviato; cli = d.cli; righe = d.righe; righe.forEach(function (x) { x.v = x.v || []; x.nota = x.nota || ''; if (x.base === undefined) x.base = x.prezzo; }); sconto = d.sconto || null; tav = d.tav || null; divisione = d.divisione || null; romana = d.romana || null; doc = d.doc || { cf: '', int: null }; ripreso = d.ripreso || null; asp = d.asp || null; if (divisione && !inviato) { righe = divisione.tutte; divisione = null; } pag = d.inviato ? d.pag || [] : []; if (!inviato) allinea(); if (inviato) avviso('C’è un pagamento da verificare: premi Paga per completarlo.', 'errore'); } } catch (e) { /* conto nuovo */ } }
  function nuovo() { righe = []; cli = null; sconto = null; pag = []; tav = null; divisione = null; romana = null; doc = { cf: '', int: null }; ripreso = null; asp = null; ultR = null; unico = 0; sporco = false; idConto = nuovoId(); inviato = false; memorizza(); disegna(); }

  function disegna() { disTast(); disCat(); disProd(); disConto(); }
  /* I tasti: stessa funzione anche per la modifica del layout */
  function colonne(dove, fisse, minima) { return Math.max(1, Number(fisse) || Math.floor((dove.clientWidth - 14) / minima)); }
  /* Su tasti stretti la scritta si rimpicciolisce quanto basta perche' la parola piu' lunga non si spezzi; se la grandezza e' stata scelta a mano resta quella */
  var cellaP = 0, cellaC = 0;
  function strette() { $('#prod').classList.toggle('strette', !!cellaP && cellaP < 100); $('#cat').classList.toggle('strette', !!cellaC && cellaC < 100); }
  function corpo(x, n, w) { if (x.testo_dim || !w) return ''; var lunga = String(n || '').split(/\s+/).reduce(function (m, y) { return Math.max(m, y.length); }, 1), f = Math.floor((w * (x.largh || 1) - (w < 100 ? 17 : 24)) / (lunga * 0.57)); return f < 15 ? 'font-size:' + Math.max(10, f) + 'px;line-height:1.12;' : ''; }
  function stileTasto(x, k, col, pos) { return esc(Temi.vari(k, x.testo_colore)) + (x.testo_dim ? 'font-size:' + Number(x.testo_dim) + 'px;' : '') + 'grid-column:' + (pos ? pos.c + 1 + '/' : '') + 'span ' + Math.min(x.largh || 1, col) + ';grid-row:' + (pos ? pos.r + 1 + '/' : '') + 'span ' + (x.alt || 1); }
  function tastoCat(c, col, scelta) { return '<button class="ts" data-c="' + c.id + '" aria-pressed="' + (scelta === undefined ? c.id === catSel : scelta) + '" style="' + corpo(c, c.scritta || c.nome, scelta === undefined && col === 6 ? 0 : cellaC) + stileTasto(c, Temi.tinta(c, cate, layout), col) + '"><span class="scr">' + esc(c.scritta || c.nome) + '</span></button>'; }
  function tastoProd(p, c, col, pos) { return '<button class="ts" data-p="' + p.id + '" style="' + corpo(p, p.scritta || p.nome, cellaP) + stileTasto(p, p.colore || Temi.tinta(c, cate, layout), col, pos) + '"><span class="scr">' + esc(p.scritta || p.nome) + '</span><span class="prz">' + (p.prezzo_libero ? 'Prezzo libero' : eur(p.prezzo)) + '</span></button>'; }
  /* Pagamento, funzione o sala messi in mezzo ai prodotti */
  function tastoExtra(x, col, pos, mod) { var d = datiZona(x); if (!d && !mod) return ''; return '<button data-x="' + x.k + '" class="extra ts" style="' + corpo(x, x.scritta || (d ? d.nome : ''), cellaP) + stileTasto(x, x.colore || (d ? d.colore : '#8a9a9f'), col, pos) + '"><span class="scr">' + esc(x.scritta || (d ? d.nome : 'Non più disponibile')) + '</span></button>'; }
  /* Pagina di una categoria con un posto preciso per ogni tasto: layout.plu[categoria] = { p: { prodotto: [fila, colonna] }, x: [tasti aggiunti] }.
     Finche' nessuno la sistema i prodotti restano in fila; un prodotto creato dopo prende la prima casella libera.
     layout.fissi = tasti aggiunti che stanno su tutte le pagine, sempre nella stessa casella: chi la occupava prende la prima libera.
     Un tasto aggiunto con "dd" e' legato al bordo destro: dd = caselle che lo separano dal bordo, cosi' resta li' quando le colonne aumentano o diminuiscono.
     Le caselle sono le stesse di Modifica layout su ogni schermo: solo sul telefono i tasti vanno in fila */
  function fissi() { return layout.fissi || []; }
  function paginaPlu(id, l, col) {
    var d = layout.plu && layout.plu[id], v = [], occ = {}, da = 0, righe = 0;
    var x = d ? d.x : [], F = fissi(), messi = {}, largo = $('#prod').clientWidth - 21, tetto = PALM || window.innerWidth <= 640 ? 99 : Math.max(2, Math.min(Number(layout.prod_col) || 99, Math.floor(largo / 56)));
    function ancora(o) { return typeof o.dd === 'number'; } function colDi(o) { return ancora(o) ? Math.max(0, col - o.dd - Math.min(o.largh || 1, col)) : Math.max(0, Math.min(o.c, col - (o.largh || 1))); }
    if (d) l.forEach(function (o) { var q = d.p[o.id]; if (q) col = Math.max(col, q[1] + (o.largh || 1)); }); x.concat(F).forEach(function (o) { col = Math.max(col, o.c + (o.largh || 1)); }); col = Math.min(col, tetto); cellaP = PALM ? 0 : largo / col; strette();
    function entra(r, c, w, h) { if (c + w > col) return false; for (var y = r; y < r + h; y++) for (var z = c; z < c + w; z++) if (occ[y + '_' + z]) return false; return true; }
    function metti(o, x, r, c) { var w = Math.min(o.largh || 1, col), h = o.alt || 1; for (var y = r; y < r + h; y++) for (var z = c; z < c + w; z++) occ[y + '_' + z] = 1; righe = Math.max(righe, r + h); v.push({ o: o, x: x, r: r, c: c, l: w, a: h }); }
    function prova(o, ex, r, c) { if (!entra(r, c, Math.min(o.largh || 1, col), o.alt || 1)) return; messi[ex ? o.k : o.id] = 1; metti(o, ex, r, c); }
    F.concat(x).forEach(function (o) { prova(o, true, o.r, colDi(o)); });
    if (d) { l.forEach(function (o) { var q = d.p[o.id]; if (q) prova(o, false, q[0], q[1]); }); }
    F.concat(x, l).forEach(function (o) { var ex = !!o.k; if (messi[ex ? o.k : o.id]) return; var n = da, w = Math.min(o.largh || 1, col); while (!entra(Math.floor(n / col), n % col, w, o.alt || 1)) n++; metti(o, ex, Math.floor(n / col), n % col); if (!d) da = n + w; });
    v.sort(function (a, b) { return a.r - b.r || a.c - b.c; }); return { v: v, col: col, righe: righe, entra: entra };
  }
  function griglie() {
    var a = $('#cat'), b = $('#prod'), lato = layout.cat_pos !== 'su' && layout.cat_pos !== 'giu', ca = lato ? Number(layout.cat_col) || 1 : colonne(a, layout.cat_col, 140), cb = colonne(b, layout.prod_col, 138);
    a.style.gridTemplateColumns = 'repeat(' + ca + ',minmax(0,1fr))'; b.style.gridTemplateColumns = 'repeat(' + cb + ',minmax(0,1fr))'; cellaP = PALM ? 0 : (b.clientWidth - 21) / cb; cellaC = PALM || window.innerWidth <= 640 ? 0 : (a.clientWidth - 17) / ca; strette(); return { cat: ca, prod: cb };
  }
  function applicaLayout() {
    var a = $('#app'), l = layout; a.classList.remove('cat-su', 'cat-giu', 'cat-dx'); if (l.cat_pos && l.cat_pos !== 'sx') a.classList.add('cat-' + l.cat_pos); a.classList.toggle('testo-centro', !!l.centro); a.classList.toggle('senza-prezzo', !!l.senza_prezzo);
    Temi.applica(l); a.style.setProperty('--cat-l', (Number(l.cat_largh) || 158) + 'px'); a.style.setProperty('--cat-h', (Number(l.cat_alt) || 64) + 'px'); a.style.setProperty('--prod-h', (Number(l.prod_alt) || 96) + 'px'); a.classList.toggle('barreNo', l.barre === 'no'); Barre.applica();
  }
  function disCat() { var g = griglie(); disCateg(cate, g.cat, false); }
  /* Le principali nella barra; sopra i prodotti le sottocategorie di quella scelta. Il primo tasto e' la principale stessa, se ha prodotti suoi */
  function disCateg(l, col, sempre) {
    var c = l.filter(function (x) { return x.id === catSel; })[0], m = madre(c, l) || c, f = m ? figlie(m.id, l) : [], s = $('#sottoCat'); $('#cat').innerHTML = l.filter(function (x) { return !x.padre_id; }).map(function (x) { return tastoCat(x, col, !!m && x.id === m.id); }).join('');
    s.hidden = !f.length; s.innerHTML = f.length ? (sempre || suoi(m.id) ? [Object.assign({}, m, { largh: 1, alt: 1 })] : []).concat(f).map(function (x) { return tastoCat(x, 6); }).join('') : '';
  }
  function suoi(id) { return prod.some(function (p) { return p.categoria_id === id; }) || !!(layout.plu && layout.plu[id] && layout.plu[id].x.length); }
  /* Toccando una principale senza prodotti suoi si apre subito la sua prima sottocategoria */
  function dentroCat(id) { var f = figlie(id, cate); return f.length && !suoi(id) ? f[0].id : id; }
  function disProd() {
    var g = griglie(), c = cate.filter(function (x) { return x.id === catSel; })[0], l = prod.filter(function (p) { return p.categoria_id === catSel; });
    if (PALM) {                                            // sul palmare i prodotti in fila, nell'ordine del layout ma tutti uguali
      var ord = layout.plu && layout.plu[catSel]; if (ord) l = paginaPlu(catSel, l, g.prod).v.filter(function (y) { return !y.x; }).map(function (y) { return y.o; });
      if (vistaPalm().az) l = l.slice().sort(function (a, b) { return (a.scritta || a.nome).localeCompare(b.scritta || b.nome, 'it', { numeric: true, sensitivity: 'base' }); });
      $('#prod').innerHTML = l.length ? l.map(function (p) { return tastoProd(Object.assign({}, p, { largh: 1, alt: 1, testo_dim: null }), c, 1); }).join('') : '<p class="vuoto">Nessun prodotto in questa categoria.</p>'; return segniPalm();
    }
    if (layout.plu && layout.plu[catSel] || fissi().length) {
      var pg = paginaPlu(catSel, l, g.prod), f = $('#prod'), larga = window.innerWidth > 640;      // telefono: stesso ordine, ma uno dopo l'altro
      if (larga) f.style.gridTemplateColumns = 'repeat(' + pg.col + ',minmax(0,1fr))'; f.innerHTML = pg.v.map(function (y) { return y.x ? tastoExtra(y.o, larga ? pg.col : g.prod, larga ? y : null) : tastoProd(y.o, c, larga ? pg.col : g.prod, larga ? y : null); }).join(''); return accendi();
    }
    $('#prod').innerHTML = l.length ? l.map(function (p) { return tastoProd(p, c, g.prod); }).join('') : '<p class="vuoto">Nessun prodotto. Aggiungili da Admin, poi premi Aggiorna.</p>';
  }
  var tRid; window.addEventListener('resize', function () { clearTimeout(tRid); tRid = setTimeout(function () { if (!$('#app').hidden && !$('#app').classList.contains('modificaLayout')) { disZona(null); accendi(); disCat(); disProd(); } }, 150); });
  function disConto() { disConto0(); if (PALM) disPalm(); }
  function disConto0() {
    var t = totale(), ev = evid; evid = -1; $('.conto').classList.toggle('alTavolo', !!tav); disTavolo();
    $('#chi').innerHTML = cli ? '<div class="dati"><span><strong>' + esc(cli.nome + ' ' + cli.cognome) + '</strong>Card ' + cli.codice + '</span><b>' + eur(cli.saldo) + '</b></div><div><button class="btn piccolo" id="carica">Carica credito</button> <button class="testo" id="cambia">Cambia</button> <button class="testo" id="senza">Senza cliente</button></div>' : '<div class="vuoti"><button class="btn" id="qr">Leggi QR</button><button class="btn chiaro" id="cerca">Cerca cliente</button></div>';
    if (cli) { $('#carica').onclick = function () { conBlocco(this, function () { return carica(cli); }); }; $('#cambia').onclick = function () { cercaCliente(); }; $('#senza').onclick = function () { if (bloccato(true)) return; cli = null; memorizza(); disConto(); }; } else { $('#qr').onclick = leggiQr; $('#cerca').onclick = function () { cercaCliente(); }; }
    var chip = $('#turni'); if (chip) { chip.hidden = !tav || !!(romana && romana.pagate); if (tav) { var nT = ultimoTurno(), hT = '<span>Aggiungi al</span>'; for (var kT = 1; kT <= nT; kT++) hT += '<button data-t="' + kT + '" aria-pressed="' + (kT === tav.tu) + '">Turno ' + kT + '</button>'; chip.innerHTML = hT + (nT < 9 ? '<button data-t="' + (nT + 1) + '" aria-label="Nuovo turno">+</button>' : ''); chip.onclick = function (e) { var b = e.target.closest('[data-t]'); if (b && tav) { tav.tu = Number(b.dataset.t); disConto(); } }; } }
    var ch = (asp ? '<div class="docR asp"><span>Asporto n. <b>' + esc(asp.numero) + '</b> · ' + esc(quandoAsp(asp.ritiro)) + '<br><b>' + esc(asp.cliente.nome) + '</b> ' + esc(asp.cliente.telefono || '') + '</span><button class="testo" id="aspM">Modifica</button></div>' : '') + (ripreso ? '<div class="docR nf"><span>Conto n. <b>' + esc(ripreso.numero) + '</b> da fiscalizzare</span></div>' : '') + (doc.cf ? '<div class="docR"><span>Scontrino parlante <b>' + esc(doc.cf) + '</b></span><button class="testo" data-via="cf">Togli</button></div>' : '') + (doc.int ? '<div class="docR"><span>Fattura a <b>' + esc(Fatture.nome(doc.int)) + '</b></span><button class="testo" data-via="int">Togli</button></div>' : ''); if (ch) $('#chi').insertAdjacentHTML('beforeend', ch); if (asp) $('#aspM').onclick = function () { asporto(); };
    $$('#chi [data-via]').forEach(function (b) { b.onclick = function () { if (bloccato(true)) return; if (b.dataset.via === 'cf') doc.cf = ''; else doc.int = null; salvaStato(); disConto(); }; }); if (righe.indexOf(ultR) < 0) ultR = null; accendi();
    $('#righe').innerHTML = righe.length ? righe.map(function (r, i) { var ex = r.v.map(function (id) { var x = variante(id); return x ? x.nome : ''; }).concat(r.nota || []).filter(Boolean).join(' · '), tr = r.t || 1, testaT = tav && !r.cop && ultimoTurno() > 1 && (!i || righe[i - 1].cop || (righe[i - 1].t || 1) !== tr) ? '<div class="turnoH"><b>Turno ' + tr + '</b><span>' + (tr < tav.turno ? 'servito' : tr === tav.turno ? 'in preparazione' : 'in attesa') + '</span></div>' : '';
      return testaT + '<div class="riga' + (i === ev ? ' nuova' : '') + (r === ultR ? ' attiva' : '') + (tav && (r.inv || 0) >= r.qta ? ' inviata' : '') + '"><button class="nomeRiga" data-r="' + i + '"><b>' + esc(r.nome) + '</b>' + (ex ? '<em>' + esc(ex) + '</em>' : '') + '<small>' + eur(r.prezzo) + (r.man ? ' a mano' : '') + ' · ' + (tav && sospesa(r) ? '<i class="daInviare">' + (r.inv ? (r.qta > r.inv ? r.qta - r.inv + ' da inviare' : 'variata') : 'da inviare') + '</i>' : 'modifica') + '</small></button><div class="qta"><button data-m="' + i + '" aria-label="Togli uno">−</button><b>' + r.qta + '</b><button data-u="' + i + '" aria-label="Aggiungi uno">+</button></div><b class="num">' + num(r.prezzo * r.qta) + '</b></div>'; }).join('') : '<p class="vuoto">' + (tav ? 'Tavolo aperto: tocca i prodotti da ordinare.' : 'Tocca un prodotto per iniziare il conto.') + '</p>';
    var sc = valSconto();
    var inR = romana && romana.pagate;
    $('#paga').innerHTML = (romana ? '<div class="romana"><div><b>Alla romana in ' + romana.n + '</b><span>' + (inR ? romana.pagate + (romana.pagate === 1 ? ' quota pagata' : ' quote pagate') : 'Uno scontrino a testa') + '</span></div><div class="rPunti">' + Array.apply(null, Array(Math.min(romana.n, 24))).map(function (x, k) { return '<i class="' + (k < romana.pagate ? 'si' : k < romana.pagate + romana.ora ? 'ora' : '') + '"></i>'; }).join('') + '</div><div class="passi riga"><span>Quote da pagare adesso</span><button id="rMeno" aria-label="Una quota in meno"' + (romana.ora > 1 ? '' : ' disabled') + '>−</button><b>' + romana.ora + '</b><button id="rPiu" aria-label="Una quota in più"' + (romana.pagate + romana.ora < romana.n ? '' : ' disabled') + '>+</button></div>' + (inR ? '' : '<button class="testo" id="rVia">Non dividere più</button>') + '</div>'
      : tastiConto()) +
      (sc ? '<div class="parz"><span>Subtotale</span><span>' + eur(lordo()) + '</span></div><div class="parz"><span>Sconto' + (sconto.tipo === 'perc' ? ' ' + String(sconto.v).replace('.', ',') + '%' : '') + '</span><span>−' + eur(sc) + '</span></div>' : '') + '<div class="tot"><span>Totale' + (postoT() === 'conto' && chiusaT() ? tastoCalc('Mostra la tastiera') : '') + '</span><b>' + eur(t) + '</b></div>' + '<button class="btn verde" id="ok"' + (inviato || t > 0 ? '' : ' disabled') + '>' + (inviato ? 'Verifica pagamento' : doc.int ? 'Paga e fattura' : romana ? 'Paga ' + nomeQuote().toLowerCase() + ', ' + eur(centQuote() / 100) : 'Paga') + '</button>';
    $('#ok').onclick = conferma; if (ev >= 0) { $('.paga .tot b').classList.add('batte'); }
    if (romana) { $('#rMeno').onclick = function () { romana.ora--; salvaStato(); disConto(); }; $('#rPiu').onclick = function () { romana.ora++; salvaStato(); disConto(); }; if ($('#rVia')) $('#rVia').onclick = function () { if (bloccato()) return; romana = null; salvaStato(); disConto(); }; return; }
    accendiConto();
  }
  /* ---- palmare: sotto i prodotti l'ultimo battuto e due tasti, il conto e' un'altra pagina */
  function disPalm() {
    var a = $('#app'), u = $('#palU'), b = $('#palB'); a.classList.toggle('pConto', vistaP === 'conto'); a.classList.toggle('pTav', !!tav); u.hidden = b.hidden = !tav; $('#palFunz').hidden = !tav; $('#palVista').hidden = !tav || vistaP === 'conto'; if (!tav) { vistaP = 'menu'; clearTimeout(disPalm.t); disPalm.t = setTimeout(function () { if (!tav && !Sala.aperta() && !$('#blocco') && !a.hidden) Sala.apri(); }, 60); return; }
    ['sconto', 'dividi', 'romana', 'ok'].forEach(function (x) { if ($('#' + x)) $('#' + x).hidden = true; }); [['preconto', 'preconto'], ['spostaT', 'sposta'], ['liberaT', 'libera'], ['avantiT', 'avanti'], ['logT', 'comande']].forEach(function (x) { if ($('#' + x[0])) $('#' + x[0]).hidden = vietata(x[1], false); });
    if (romana && romana.pagate) { $('#paga').innerHTML = '<p class="prova">Questo tavolo sta pagando a quote in cassa.</p>'; }
    var n = righe.reduce(function (t, r) { return t + (r.cop ? 0 : r.qta); }, 0), dai = daInviare().reduce(function (t, x) { return t + x.qta; }, 0), i = ultR ? righe.indexOf(ultR) : -1, com = cate.some(function (x) { return x.stampante_id; }) && !vietata('comanda', false); u.hidden = vistaP !== 'menu' || i < 0;
    if (i >= 0) u.innerHTML = '<button data-mod="' + i + '"><b>' + esc(ultR.nome) + '</b><small>' + ((ultR.v.length || ultR.nota) ? esc(ultR.v.map(function (id) { return variante(id).nome; }).concat(ultR.nota || []).filter(Boolean).join(', ')) : 'Varianti e nota') + '</small></button><button data-q="m" aria-label="Uno in meno">−</button><b>' + ultR.qta + '</b><button data-q="u" aria-label="Uno in più">+</button>';
    b.innerHTML = (vistaP === 'conto' ? '<button class="btn chiaro" data-vai="menu">Aggiungi</button>' : '<button class="btn chiaro" data-vai="conto">Conto <span>' + (n ? n + (n === 1 ? ' prodotto, ' : ' prodotti, ') : '') + eur(totale()) + '</span></button>') + (com ? '<button class="btn comanda" data-invia="1"' + (dai ? '' : ' disabled') + '>' + (dai ? 'Invia comanda <span>' + dai + '</span>' : 'Tutto inviato') + '</button>' : '<button class="btn" data-sala="1">Fatto</button>'); segniPalm();
  }
  /* Come si vede il palmare: lo sceglie chi lo usa e resta su questo dispositivo */
  var VP = null, VP0 = { tav: 'lista', col: 3, zoom: 1, cat: 3, tutte: false, plu: 3, az: false };
  function vistaPalm(d) {
    if (!VP) { try { VP = JSON.parse(leggiLocale('renko_vista_palmare') || '{}') || {}; } catch (e) { VP = {}; } VP = Object.assign({}, VP0, Math.min(screen.width, screen.height) < 350 ? { plu: 2 } : {}, VP); }
    if (d) { Object.assign(VP, d); salvaLocale('renko_vista_palmare', JSON.stringify(VP)); }
    var s = document.documentElement.style; s.setProperty('--tav', VP.col); s.setProperty('--ncat', VP.cat); s.setProperty('--plu', VP.plu); s.setProperty('--tcat', ({ 1: 19, 2: 18, 3: 16, 4: 14, 5: 12.5, 6: 11.5 })[VP.cat] + 'px'); s.setProperty('--tplu', ({ 1: 19, 2: 17, 3: 15, 4: 13, 5: 12 })[VP.plu] + 'px'); s.setProperty('--hplu', ({ 1: 58, 2: 84, 3: 78, 4: 72, 5: 68 })[VP.plu] + 'px'); $('#app').classList.toggle('tutteCat', VP.tutte); return VP;
  }
  function finestraVista() {
    var v = finestra('Vista', '<div id="vpC"></div>', [{ t: 'Come all’inizio', f: function () { vistaPalm({ cat: VP0.cat, tutte: false, plu: VP0.plu, az: false }); disProd(); dis(); return false; } }, { t: 'Fatto', c: '' }]); v.classList.add('chiara');
    function dis() {
      var P = vistaPalm(); function riga(k, t, n, max) { return '<div class="passi riga"><span>' + t + '<small>' + n + ' per riga</small></span><button type="button" data-k="' + k + '" data-g="1"' + (n >= max ? ' disabled' : '') + ' aria-label="' + t + ' più piccole">−</button><b aria-hidden="true"><i style="width:' + Math.round(34 / n + 6) + 'px"></i></b><button type="button" data-k="' + k + '" data-g="-1"' + (n <= 1 ? ' disabled' : '') + ' aria-label="' + t + ' più grandi">+</button></div>'; }
      $('#vpC', v).innerHTML = riga('cat', 'Categorie', P.cat, 6) + riga('plu', 'Prodotti', P.plu, 5) + spunta('Prodotti in ordine alfabetico<small>Altrimenti restano come nel layout della cassa</small>', 'az', P.az) + spunta('Tutte le categorie su più righe<small>Altrimenti una riga sola che scorre</small>', 'tutte', P.tutte);
    }
    v.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; var d = {}; d[b.dataset.k] = Math.max(1, Math.min(b.dataset.k === 'cat' ? 6 : 5, vistaPalm()[b.dataset.k] + Number(b.dataset.g))); vistaPalm(d); dis(); });
    v.addEventListener('change', function (e) { var d = {}; d[e.target.name] = e.target.checked; vistaPalm(d); disProd(); }); dis();
  }
  $('#palVista').onclick = finestraVista; if (PALM) vistaPalm();
  /* Quanti ne ho gia' presi in questo turno */
  function segniPalm() { if (!tav) return; $$('#prod [data-p]').forEach(function (b) { var n = righe.reduce(function (t, r) { return t + (r.p === b.dataset.p && !r.cop && (r.t || 1) === tav.tu ? r.qta : 0); }, 0); if (n) b.dataset.q = n; else delete b.dataset.q; }); }
  function vaiPalm(v) { vistaP = v; disConto(); $(v === 'menu' ? '#prod' : '#righe').scrollTop = 0; }
  $('#palB').onclick = function (e) {
    var b = e.target.closest('button'); if (!b || !tav) return; if (b.dataset.vai) return vaiPalm(b.dataset.vai); if (b.dataset.sala) return $('#tornaSala').click();
    if (b.dataset.invia && !vietata('comanda')) { var mio = tav; conBlocco(b, async function () { await inviaComanda(); if (tav === mio && !daInviare().length && !sporco && !tav.att) await rilascia(); }); }      // partita tutta: si torna ai tavoli
  };
  $('#palU').onclick = function (e) { var b = e.target.closest('button'), i = righe.indexOf(ultR); if (!b || i < 0) return; if (b.dataset.mod) { if (!bloccato()) modificaRiga(i); return; } var t = $('#righe [data-' + b.dataset.q + '="' + i + '"]'); if (t) t.click(); };
  $('#palFunz').onclick = function () { if (tav && !bloccato(true)) menuTavolo(null, null); };
  /* Tasto Indietro di Android: conto, prodotti, tavoli */
  window.__indietro = function () { if (!PALM) return; var v = $$('.velo').pop(); if (v) { var x = $$('.azioni .btn', v).filter(function (b) { return /^(Annulla|Indietro|Chiudi)$/.test(b.textContent); })[0]; if (x) x.click(); return; } if (!$('#menu').hidden) return menu(false); if ($('#blocco') || !tav) return; if (Sala.aperta()) return Sala.chiudi(); if (vistaP === 'conto') return vaiPalm('menu'); if ($('#tornaSala')) $('#tornaSala').click(); };
  /* Dopo un pagamento dall'esito incerto il conto non si tocca finche' non e' chiarito */
  function bloccato(anche) { if (inviato || pagando) { avviso('Prima completa la verifica del pagamento.', 'errore'); return true; } if (!anche && romana && romana.pagate) { avviso('Conto alla romana in corso: completa le quote.', 'errore'); return true; } return false; }

  $('#cat').onclick = $('#sottoCat').onclick = function (e) { var b = e.target.closest('[data-c]'); if (b) { catSel = this.id === 'cat' ? dentroCat(b.dataset.c) : b.dataset.c; disCat(); disProd(); var q = $('#prod'); q.scrollTop = 0; q.classList.remove('entra'); void q.offsetWidth; q.classList.add('entra'); } };
  $('#prod').onclick = function (e) { var x = e.target.closest('[data-x]'); if (x) { if (!x.disabled) conBlocco(x, function () { return usaZona(delPlu(x.dataset.x)); }).then(accendi); return; } var b = e.target.closest('[data-p]'); if (b) { b.classList.remove('battuto'); void b.offsetWidth; b.classList.add('battuto'); aggiungi(b.dataset.p); } };
  function delPlu(k) { return (layout.plu && layout.plu[catSel] ? layout.plu[catSel].x : []).concat(fissi()).filter(function (y) { return y.k === k; })[0]; }
  async function aggiungi(id) {
    if (bloccato()) return; var p = trova(id), z = Number(p.prezzo), bat = centesimi(tasto.n) / 100, q = tasto.per || 1, man = false;
    if (p.prezzo_libero || bat) { if (!puo('prezzo')) return; if (bat) { man = !p.prezzo_libero && bat !== z; z = bat; } else { z = await tastierino(p.nome); if (!z) return; } } pulisciTasto();
    var r = righe.filter(function (x) { return x.p === p.id && x.base === z && !!x.man === man && !x.v.length && !x.nota && !x.cop && (!tav || (x.t || 1) === tav.tu); })[0]; if (r) r.qta = Math.min(999, r.qta + q); else { r = { p: p.id, nome: p.nome, base: z, prezzo: z, qta: q, v: [], nota: '' }; if (man) r.man = true; if (tav) r.t = tav.tu; inserisci(r); }
    if (tav && tav.preconto) { tav.preconto = false; avviso('Il preconto va rifatto: hai aggiunto un prodotto.'); }
    ultR = r; evid = righe.indexOf(r); var ei = evid; memorizza(); disConto(); var el = $$('#righe .riga')[ei]; var q = $('#righe'); if (el) { if (el.offsetTop + el.offsetHeight > q.scrollTop + q.clientHeight) q.scrollTop = el.offsetTop + el.offsetHeight - q.clientHeight; else if (el.offsetTop < q.scrollTop) q.scrollTop = el.offsetTop; }
  }
  $('#righe').onclick = function (e) {
    var b = e.target.closest('button'); if (!b || bloccato()) return; if (b.dataset.r) { ultR = righe[b.dataset.r]; if (centesimi(tasto.n) || tasto.per) return battiSuRiga(ultR); return modificaRiga(Number(b.dataset.r)); }
    var rr = righe[b.dataset.u || b.dataset.m]; ultR = rr; if (b.dataset.m && inCucina(rr, rr.qta - 1) && !puo('togli')) return;
    if (b.dataset.u) rr.qta = Math.min(999, rr.qta + 1); else if (--righe[b.dataset.m].qta < 1) togliRiga(Number(b.dataset.m));
    if (tav && rr.cop) { if (rr.qta < 1) tav.mano = true; else tav.coperti = sommaCoperti(); }
    if (!righe.length) sconto = null; memorizza(); disConto();
  };
  /* Le righe stanno in ordine di turno */
  function inserisci(r) { var i = righe.length; while (i > 0 && !righe[i - 1].cop && (righe[i - 1].t || 1) > (r.t || 1)) i--; righe.splice(i, 0, r); }
  function ultimoTurno() { return righe.reduce(function (n, r) { return Math.max(n, r.t || 1); }, tav ? tav.tu : 1); }
  function inCucina(x, q) { return tav && !x.cop && x.inv > 0 && q < x.inv; }
  function sommaCoperti() { return righe.reduce(function (t, x) { return t + (x.cop ? x.qta : 0); }, 0); }
  /* Una riga gia' mandata in cucina che sparisce va annullata con la prossima comanda */
  function togliRiga(i) { annotaStorno(righe[i], righe[i].inv); righe.splice(i, 1); }
  function annotaStorno(r, n) { if (tav && n > 0 && !r.cop) tav.storni.push({ p: r.p, nome: r.nome, v: r.v.slice(), nota: r.nota, qta: n, t: r.t }); }
  function modificaRiga(i) {
    var r = righe[i], p = trova(r.p), l = vari.filter(function (x) { return !x.categoria_id || x.categoria_id === p.categoria_id || x.categoria_id === (cate.filter(function (c) { return c.id === p.categoria_id; })[0] || {}).padre_id; });
    var v = finestra(r.nome, '<div class="due">' + campo('Quantità', 'qta', r.qta, 'type="number" min="1" max="999" inputmode="numeric"') + campo('Prezzo €', 'prezzo', num(r.prezzo), 'inputmode="decimal"' + (puo('prezzo', false) ? '' : ' disabled')) + '</div><div>' + campo('Nota', 'nota', r.nota, 'maxlength="120" placeholder="Per esempio: ben cotto"') + '</div>' + (tav && !r.cop ? scelta('Turno', 'turno', r.t || 1, Array.apply(null, Array(Math.min(9, ultimoTurno() + 1))).map(function (x, k) { return [k + 1, 'Turno ' + (k + 1)]; })) : '') + (l.length ? '<p class="nota">Varianti</p><div class="varianti">' + l.map(function (x) { return '<button type="button" data-v="' + x.id + '" aria-pressed="' + (r.v.indexOf(x.id) >= 0) + '">' + esc(x.nome) + (Number(x.prezzo) ? '<small>' + (x.prezzo > 0 ? '+' : '') + eur(x.prezzo) + '</small>' : '') + '</button>'; }).join('') + '</div>' : ''),
      [{ t: 'Togli dal conto', c: 'rosso', f: function () { if (inCucina(r, 0) && !puo('togli')) return false; if (r.cop && tav) tav.mano = true; togliRiga(i); if (!righe.length) sconto = null; memorizza(); disConto(); } }, { t: 'Indietro' }, { t: 'Salva', c: '', f: function (w) {
        var q = Number(val(w, 'qta')); if (!(q >= 1 && q <= 999 && q % 1 === 0)) { avviso('Quantità non valida.', 'errore'); return false; } var nv = $$('[data-v][aria-pressed=true]', w).map(function (b) { return b.dataset.v; });
        var nz = leggiImporto(val(w, 'prezzo')), cambiato = val(w, 'prezzo').trim() !== num(r.prezzo); if (cambiato && !(nz >= 0 && nz <= 9999)) { avviso('Prezzo non valido.', 'errore'); return false; } var prova = { base: cambiato ? senzaVarianti(nz, nv) : r.base, v: nv }; prezza(prova); if (prova.prezzo < 0) { avviso('Il prezzo non può essere negativo.', 'errore'); return false; } var nn = val(w, 'nota').trim(); if (inCucina(r, q) && !puo('togli')) return false; if (r.inv && (nn !== r.nota || nv.slice().sort().join() !== r.v.slice().sort().join())) { annotaStorno(r, r.inv); r.inv = 0; } r.qta = q; r.v = nv; r.nota = nn; if (cambiato) { r.base = prova.base; r.man = !p.prezzo_libero && r.base !== Number(p.prezzo) || undefined; } r.prezzo = prova.prezzo; if (r.cop && tav) tav.coperti = sommaCoperti(); var nt = $('[name=turno]', w) ? Number(val(w, 'turno')) : 0; if (nt && nt !== (r.t || 1)) { righe.splice(righe.indexOf(r), 1); r.t = nt; inserisci(r); } memorizza(); disConto(); } }]);
    v.onclick = function (e) { var b = e.target.closest('[data-v]'); if (b) b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); };
  }
  async function stampaPreconto() {
    var s = EscPos.preconto(righe.map(function (r) { return { qta: r.qta, nome: r.nome, prezzo: r.prezzo, dett: r.v.map(function (id) { return variante(id).nome; }).concat(r.nota || []).filter(Boolean).join(', ') }; }), valSconto(), totale(), cli ? cli.nome + ' ' + cli.cognome : '', imp, tav ? 'Tavolo ' + nomiTavolo(tav) + (tav.coperti ? ' - ' + tav.coperti + (tav.coperti === 1 ? ' coperto' : ' coperti') : '') : '');
    if (!await EscPos.pronto()) { finestra('Preconto', '<p class="prova">' + esc(EscPos.manca()) + '.</p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Chiudi' }, { t: 'Stampa dal browser', c: '', f: function () { window.print(); return false; } }]); return; }
    try { await EscPos.documento(s, imp); avviso('Preconto stampato'); } catch (e) { throw new Error('Preconto non stampato: ' + e.message); }
  }
  function scegliSconto() {
    if (bloccato() || !puo('sconto')) return;
    var v = finestra('Sconto sul conto', '<p>Subtotale <b>' + eur(lordo()) + '</b></p><div class="tagli">' + [5, 10, 15, 20, 50].map(function (x) { return '<button type="button" data-x="' + x + '">' + x + '%</button>'; }).join('') + '</div><div class="due">' + campo('Altra percentuale', 'perc', '', 'inputmode="decimal"') + campo('Oppure importo €', 'eur', '', 'inputmode="decimal"') + '</div>', [{ t: 'Togli sconto', f: function () { sconto = null; memorizza(); disConto(); } }, { t: 'Indietro' }, { t: 'Applica', c: '', f: function (w) {
      var a = val(w, 'perc').trim(), b = val(w, 'eur').trim(), z = leggiImporto(a || b); if (!!a === !!b || !(z > 0) || (a ? z >= 100 : z >= lordo())) { avviso('Scrivi una percentuale sotto 100 oppure un importo inferiore al conto.', 'errore'); return false; } sconto = { tipo: a ? 'perc' : 'eur', v: z }; memorizza(); disConto(); } }]);
    $('.tagli', v).onclick = function (e) { var b = e.target.closest('[data-x]'); if (b) { sconto = { tipo: 'perc', v: Number(b.dataset.x) }; memorizza(); disConto(); v.chiudi(); } };
  }
  /* ---- conti sospesi: stanno nel cloud, quindi non si perdono */
  async function contaSospesi() { try { var tutto = Rete.giu() ? await Rete.chiedi('sospesi', {}) : await ok(sb.from('sospesi').select('id,dati')), d = tutto.filter(function (x) { return !aspDi(x); }), na = tutto.length - d.length; $('#bSosp').textContent = 'Sospesi' + (d.length ? ' (' + d.length + ')' : ''); $('#bAsp').hidden = !na; $('#bAsp').textContent = 'Asporti (' + na + ')'; } catch (e) { /* al prossimo aggiornamento */ } }
  async function mettiSospeso(so) {
    if (!Rete.giu()) { var r = await sb.from('sospesi').insert(so); if (r.error && r.error.code !== '23505' && !(isRete(r.error) && await Rete.caduta())) throw r.error; } if (Rete.giu()) { so = JSON.parse(JSON.stringify(so)); so.creato_il = new Date().toISOString(); await Rete.chiedi('sospendi', so); }
  }
  async function togliSospeso(c, qui) { var t = qui ? (await Rete.chiedi('riprendi', { id: c.id }) ? [c] : []) : await ok(sb.from('sospesi').delete().eq('id', c.id).select()); contaSospesi(); return t.length > 0; }
  async function riapri(c) {
    righe = c.dati.righe; sconto = c.dati.sconto; cli = null; idConto = nuovoId(); allinea(); memorizza(); disConto();
    if (c.dati.cli) { try { var a = await rpc('staff_cerca_clienti', { p_testo: String(c.dati.cli.codice) }); if (a[0] && a[0].id === c.dati.cli.id) scegli(a[0]); } catch (x) { if (Rete.giu()) { cli = c.dati.cli; memorizza(); disConto(); } else avviso('Conto ripreso: scegli di nuovo il cliente.', 'errore'); } }
  }
  /* ---- asporto: un conto sospeso con cliente, giorno e ora di ritiro. Funziona anche senza rete, come i sospesi */
  function aspDi(c) { return c.dati && c.dati.asporto; }
  function quandoAsp(d) { var g = Comande.giorno(d), o = new Date(), x = new Date(d), dom = new Date(o.getFullYear(), o.getMonth(), o.getDate() + 1); return x.toDateString() === o.toDateString() ? 'oggi alle ' + Comande.ora(d) : x.toDateString() === dom.toDateString() ? 'domani alle ' + Comande.ora(d) : g.charAt(0) + g.slice(1).toLowerCase().replace('ore', 'alle'); }
  function ctxAsp(a, avv) { return { dicitura: 'ASPORTO', operatore: io.nome, creato_il: new Date(), avviso: avv || '', asporto: { numero: a.numero, ritiro: a.ritiro, nome: a.cliente.nome, telefono: a.cliente.telefono, indirizzo: a.cliente.indirizzo, nota: a.nota } }; }
  function vociAsp() { return righe.map(function (r) { return vociRiga(r, r.qta); }); }
  /* Che cosa e' cambiato rispetto a quello che la cucina ha gia' ricevuto */
  function cambiAsp() {
    if (!asp || asp.zitto) return []; var m = {}; function k(v) { return [v.prodotto_id, v.varianti, v.nota].join('|'); }
    vociAsp().forEach(function (v) { (m[k(v)] = m[k(v)] || Object.assign({}, v, { qta: 0 })).qta += v.qta; }); (asp.fatte || []).forEach(function (v) { (m[k(v)] = m[k(v)] || Object.assign({}, v, { qta: 0 })).qta -= v.qta; });
    return Object.keys(m).map(function (x) { return m[x]; }).filter(function (v) { return v.qta; }).map(function (v) { return Object.assign({}, v, { qta: Math.abs(v.qta), storno: v.qta < 0 || undefined }); });
  }
  function fatteAsp() { return vociAsp().map(function (v) { var x = Object.assign({}, v); delete x.rif; return x; }); }
  function asporto() {
    if (bloccato()) return; if (tav) return avviso('Questo è il conto di un tavolo: per l’asporto torna al banco.', 'errore'); if (ripreso || romana) return avviso('Prima finisci il conto aperto.', 'errore'); if (!righe.length) return elencoAsporti();
    if (asp) return ritiroAsp(asp.cliente);
    sceltaCliente('Asporto: chi ritira?', function (x) { if (x.tipo === 'asporto') segnaCliente(x); else if (x.tipo === 'card' && !cli) scegli(x.dati); ritiroAsp({ id: x.id, nome: x.nome, telefono: x.telefono, indirizzo: x.indirizzo, nota: x.tipo === 'asporto' ? x.nota : '' }); }, ritiroAsp);
  }
  /* Elenco con ricerca e filtro per tipo. scelto(x) riceve il cliente toccato; nuovo(x), se c'e', quello appena creato per l'asporto */
  function sceltaCliente(titolo, scelto, nuovo) {
    var giro = 0, timer, l = [], tipo = '', v = finestra(titolo, '<input id="aq" placeholder="Nome, telefono, partita IVA o numero card" autocomplete="off">' + Comande.tipi(tipo) + '<div id="ar" style="min-height:220px"></div>', [{ t: nuovo ? 'Annulla' : 'Chiudi' }].concat(nuovo ? [{ t: 'Nuovo cliente', c: '', f: function () { var t = $('#aq', v).value.trim(); modCliente(/\d{3}/.test(t) ? { telefono: t } : { nome: t }, function (x) { v.chiudi(); nuovo(x); }); return false; } }] : []), 'larga');
    async function cerca() {
      var g = ++giro, t = $('#aq', v).value.trim(); if (/^rc[0-9a-f]{32}$/i.test(t)) { if (!nuovo && await daToken(t)) v.chiudi(); else $('#aq', v).value = ''; return; }
      metti(clientiQui(t, tipo), Rete.giu()); if (Rete.giu()) return; var r = await cercaTutti(t, tipo); if (g === giro && document.body.contains(v)) metti(r, true);      // subito quelli sul dispositivo, poi tutti
    }
    function metti(r, finito) {
      l = r; $('#ar', v).innerHTML = (Rete.giu() ? '<p class="prova">Senza rete vedi i clienti con card e dell’asporto salvati su questo dispositivo.</p>' : '') + l.map(function (x, i) { return '<div class="scelta"><button class="testoS" data-i="' + i + '"><b>' + esc(x.nome) + '</b> ' + Comande.tipoCliente(x.tipo) + '<small>' + esc([x.codice ? 'Card ' + x.codice : '', x.telefono, x.indirizzo, x.nota].filter(Boolean).join(' · ') || 'senza telefono') + '</small></button>' + (x.tipo === 'card' ? '<b>' + eur(x.saldo) + '</b>' : x.tipo === 'asporto' || !Rete.giu() ? '<button class="btn piccolo chiaro" data-m="' + i + '">Modifica</button>' : '') + '</div>'; }).join('') + (l.length === 60 ? '<p class="nota">Primi 60 risultati: scrivi il nome per restringere.</p>' : '') || '<p class="vuoto">' + (!finito ? 'Cerco…' : $('#aq', v).value.trim() || tipo ? 'Nessun cliente trovato' : 'Non ci sono ancora clienti') + (!finito ? '' : nuovo ? ': premi “Nuovo cliente”.' : '.') + '</p>';
    }
    v.addEventListener('click', function (e) { var b = e.target.closest('[data-tipo]'); if (!b) return; tipo = b.dataset.tipo; $$('[data-tipo]', v).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); cerca(); });
    $('#ar', v).onclick = function (e) { var b = e.target.closest('[data-i],[data-m]'); if (!b) return; var x = l[b.dataset.m || b.dataset.i]; if (b.dataset.m) return x.tipo === 'fattura' ? Fatture.modulo(x.dati, cerca) : modCliente(x, cerca); if (scelto(x) !== false) v.chiudi(); };
    $('#aq', v).oninput = function () { clearTimeout(timer); timer = setTimeout(cerca, 220); }; cerca(); $('#aq', v).focus();
  }
  /* Senza rete la rubrica e' quella dell'ultima volta; i clienti nuovi partono appena torna */
  function rubLocale() { try { return JSON.parse(leggiLocale('renko_rubrica') || '[]'); } catch (e) { return []; } }
  function rubCoda() { try { return JSON.parse(leggiLocale('renko_rubrica_coda') || '[]'); } catch (e) { return []; } }
  async function svuotaRubrica() { var c = rubCoda(); while (c.length) { await rpc('rubrica_salva', { p: c[0] }); c = rubCoda().slice(1); salvaLocale('renko_rubrica_coda', JSON.stringify(c)); } }
  function perDigita(l, t) { var n = t.replace(/\D/g, ''); t = t.toLowerCase(); return l.filter(function (x) { return !t || x.nome.toLowerCase().indexOf(t) >= 0 || n.length > 2 && (x.telefono || '').replace(/\D/g, '').indexOf(n) >= 0; }); }
  /* Clienti con card, dell'asporto e delle fatture insieme. Senza rete: card e asporto dalla copia sul dispositivo */
  async function cercaTutti(t, tipo) {
    if (!Rete.giu()) try {
      await svuotaRubrica(); var r = await rpc('clienti_tutti', { p_testo: t, p_tipo: tipo || null, p_stato: tipo === 'card' ? 'attivo' : null, p_recenti: true, p_limite: 60 });
      if (!t) rpc('rubrica_cerca', { p_testo: '' }).then(function (q) { var vis = {}; salvaLocale('renko_rubrica', JSON.stringify(q.concat(rubLocale()).filter(function (x) { return vis[x.id] ? false : vis[x.id] = true; }).slice(0, 800))); }, function () { /* resta la copia di prima */ });
      return r.filter(function (x) { return x.tipo !== 'card' || x.stato === 'attivo'; });
    } catch (e) { if (!isRete(e) || !await Rete.caduta()) { avviso(traduci(e), 'errore'); return []; } }
    return clientiQui(t, tipo);
  }
  function clientiQui(t, tipo) {
    var a = tipo && tipo !== 'asporto' ? [] : perDigita(rubLocale(), t).map(function (x) { return Object.assign({}, x, { tipo: 'asporto', dati: x }); }), c = tipo && tipo !== 'card' ? [] : Copia.cerca(t, 'attivo').map(function (x) { return { tipo: 'card', id: x.id, nome: (x.nome + ' ' + x.cognome).trim(), telefono: x.telefono, indirizzo: '', nota: '', codice: x.codice, saldo: x.saldo, dati: x }; }); return a.concat(c).slice(0, 60);
  }
  async function segnaCliente(x) {
    x = { id: x.id, nome: x.nome, telefono: x.telefono || '', indirizzo: x.indirizzo || '', nota: x.nota || '' }; salvaLocale('renko_rubrica', JSON.stringify([x].concat(rubLocale().filter(function (y) { return y.id !== x.id; })).slice(0, 800))); salvaLocale('renko_rubrica_coda', JSON.stringify(rubCoda().filter(function (y) { return y.id !== x.id; }).concat(x)));
    if (!Rete.giu()) try { await svuotaRubrica(); } catch (e) { if (!isRete(e)) avviso(traduci(e), 'errore'); }
  }
  function modCliente(d, poi) { Comande.cliente(d, poi, segnaCliente, async function () { await rpc('rubrica_elimina', { p_id: d.id }); salvaLocale('renko_rubrica', JSON.stringify(rubLocale().filter(function (y) { return y.id !== d.id; }))); }); }
  function ritiroAsp(c) {
    if (!c) return; var d = asp ? new Date(asp.ritiro) : new Date(Math.ceil((Date.now() + 1200000) / 300000) * 300000); function due(n) { return ('0' + n).slice(-2); } function gg(x) { return x.getFullYear() + '-' + due(x.getMonth() + 1) + '-' + due(x.getDate()); }
    function leggi(v) { var x = new Date(val(v, 'giorno') + 'T' + val(v, 'ora')); if (isNaN(x)) { avviso('Scegli giorno e ora.', 'errore'); return null; } if (x < Date.now() - 3600000) { avviso('Quest’ora è già passata.', 'errore'); return null; } return Object.assign({}, asp || {}, { ritiro: x.toISOString(), cliente: { id: c.id, nome: c.nome, telefono: c.telefono || '', indirizzo: c.indirizzo || '' }, nota: val(v, 'nota').trim() }); }
    function va(incassa) { return async function (v) { var a = leggi(v); if (!a) return false; await salvaAsporto(a, incassa); }; }
    var v = finestra('Ritiro di ' + c.nome, '<div class="tagli rit">' + [15, 20, 30, 45, 60, 90].map(function (m) { return '<button type="button" data-m="' + m + '">+' + m + ' min</button>'; }).join('') + '</div><div class="due">' + campo('Giorno', 'giorno', gg(d), 'type="date"') + campo('Ora', 'ora', due(d.getHours()) + ':' + due(d.getMinutes()), 'type="time"') + '</div>' + campo('Nota sull’ordine', 'nota', asp ? asp.nota : c.nota || '', 'maxlength="120" placeholder="Per esempio: tagliare le pizze"'), [{ t: 'Annulla' }, { t: 'Stampa e incassa ora', f: va(true) }, { t: asp ? 'Salva asporto' : 'Stampa comanda e salva', c: 'verde', f: va(false) }]);
    $('.rit', v).onclick = function (e) { var b = e.target.closest('[data-m]'); if (!b) return; var x = new Date(Date.now() + Number(b.dataset.m) * 60000); $('[name=giorno]', v).value = gg(x); $('[name=ora]', v).value = due(x.getHours()) + ':' + due(x.getMinutes()); };
  }
  function giornoDi(d) { d = new Date(d); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /* Stampa quello che manca e rimette l'ordine tra gli asporti, oppure lo lascia aperto per incassarlo */
  async function salvaAsporto(a, incassa) {
    if (bloccato()) return; var prima = asp, sposta = prima && prima.fatte && new Date(prima.ritiro).getTime() !== new Date(a.ritiro).getTime(), err = [];
    if (!a.numero || prima && giornoDi(prima.ritiro) !== giornoDi(a.ritiro)) { a.numero = null; if (!Rete.giu()) try { a.numero = await rpc('asporto_numero', { p_giorno: giornoDi(a.ritiro) }); } catch (e) { if (!isRete(e) || !await Rete.caduta()) throw e; } if (!a.numero) { var f = (Number(leggiLocale('renko_asp_fuori')) || 0) % 999 + 1; salvaLocale('renko_asp_fuori', f); a.numero = 'F' + f; } }
    asp = a; var l = sposta ? vociAsp().concat(cambiAsp().filter(function (x) { return x.storno; })) : cambiAsp(), g = l.length ? comande({ righe: l }, ctxAsp(a, sposta ? 'ORARIO CAMBIATO' : prima && prima.fatte ? 'VARIAZIONE' : '')) : [];
    for (var i = 0; i < g.length; i++) try { await EscPos.stampa(g[i].byte, EscPos.conStampante(g[i].st)); } catch (e) { err.push(g[i].st.nome + ': ' + e.message); }
    if (!g.length || err.length < g.length) a.fatte = fatteAsp(); var so = { id: idConto, nome: 'Asporto ' + a.numero + ', ' + a.cliente.nome, totale: totale(), dati: { cli: cli, righe: righe, sconto: sconto, asporto: Object.assign({}, a, { orig: undefined }) }, operatore_nome: io.nome }; a.orig = JSON.parse(JSON.stringify(so)); memorizza();
    if (incassa) disConto(); else { try { await mettiSospeso(so); } catch (e) { disConto(); throw e; } nuovo(); contaSospesi(); }
    if (err.length) avviso('Asporto salvato, ma la comanda NON è uscita. ' + err.join('. ') + '. Apri l’asporto e premi Salva per riprovare.', 'errore'); else avviso('Asporto n. ' + a.numero + (incassa ? ' pronto da incassare' : ' salvato: ' + quandoAsp(a.ritiro))); if (incassa) conferma();
  }
  /* Giorno per giorno: oggi (con quelli in ritardo), i sei giorni dopo, gli altri giorni con ordini e una data a scelta */
  async function elencoAsporti() {
    if (vietata('asporti')) return; contaSospesi(); var qui = Rete.giu(), d = (qui ? await Rete.chiedi('sospesi', {}) : await ok(sb.from('sospesi').select('*').order('creato_il'))).filter(aspDi).sort(function (a, b) { return a.dati.asporto.ritiro < b.dati.asporto.ritiro ? -1 : 1; });
    var ora0 = new Date(), oggi = giornoDi(ora0), giorni = []; for (var q = 0; q < 7; q++) giorni.push(giornoDi(new Date(ora0.getFullYear(), ora0.getMonth(), ora0.getDate() + q, 12)));
    function del(c) { var g = giornoDi(c.dati.asporto.ritiro); return g < oggi ? oggi : g; } d.forEach(function (c) { if (giorni.indexOf(del(c)) < 0) giorni.push(del(c)); }); giorni.sort();
    var scelto = d.some(function (c) { return del(c) === oggi; }) ? oggi : '';
    function nomeG(g) { var x = new Date(g + 'T12:00'); return g === giorni[0] ? 'Oggi' : g === giorni[1] ? 'Domani' : ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'][x.getDay()] + ' ' + x.getDate() + '/' + (x.getMonth() + 1); }
    var v = finestra('Asporti', (qui ? '<p class="prova">Senza rete vedi solo gli asporti presi da quando manca.</p>' : '') + '<div id="aGg"></div><div id="aEl"></div>', [{ t: 'Chiudi' }], 'larga');
    function dis() {
      var conta = function (g) { return d.filter(function (c) { return !g || del(c) === g; }).length; }, ug = '', l = d.filter(function (c) { return !scelto || del(c) === scelto; });
      $('#aGg', v).innerHTML = '<div class="giorni">' + [''].concat(giorni).map(function (g) { var n = conta(g); return '<button type="button" data-g="' + g + '" aria-pressed="' + (g === scelto) + '"' + (n ? '' : ' class="zero"') + '>' + (g ? nomeG(g) : 'Tutti') + '<b>' + n + '</b></button>'; }).join('') + '<label>Altro giorno<input type="date" id="aDt" value="' + (scelto || '') + '"></label></div>';
      $('#aEl', v).innerHTML = l.map(function (c) { var i = d.indexOf(c), a = c.dati.asporto, g = del(c), t = scelto || g === ug ? '' : '<h3>' + nomeG(g) + '</h3>', tardi = new Date(a.ritiro) < Date.now(); ug = g; return t + '<div class="scelta aspR' + (tardi ? ' tardi' : '') + '"><b class="oraA">' + Comande.ora(a.ritiro) + '</b><span><b>n. ' + esc(a.numero) + ' · ' + esc(a.cliente.nome) + '</b><small>' + esc([giornoDi(a.ritiro) < oggi ? 'era per il ' + giornoDi(a.ritiro).slice(8) + '/' + giornoDi(a.ritiro).slice(5, 7) : '', a.cliente.telefono, a.cliente.indirizzo, a.nota, c.dati.righe.map(function (r) { return r.qta + ' ' + r.nome; }).join(', ')].filter(Boolean).join(' · ')) + '</small></span><span class="aspB"><b>' + eur(c.totale) + '</b><button class="btn piccolo chiaro" data-r="' + i + '">Ristampa</button><button class="btn piccolo chiaro" data-x="' + i + '">Elimina</button><button class="btn piccolo" data-i="' + i + '">Apri</button></span></div>'; }).join('') || '<p class="vuoto">' + (d.length ? 'Nessun asporto per questo giorno.' : 'Nessun asporto. Batti i prodotti e premi “Asporto”.') + '</p>';
      $('#aDt', v).onchange = function () { if (!this.value) return; scelto = this.value < oggi ? oggi : this.value; dis(); };
    }
    $('#aGg', v).onclick = function (e) { var b = e.target.closest('[data-g]'); if (b) { scelto = b.dataset.g; dis(); } }; dis();
    $('#aEl', v).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; conBlocco(b, async function () {
      var c = d[b.dataset.i || b.dataset.x || b.dataset.r], a = c.dati.asporto, voci = a.fatte || [], g, err = [];
      if (b.dataset.r) { g = comande({ righe: voci }, ctxAsp(a), true); for (var i = 0; i < g.length; i++) try { await EscPos.stampa(g[i].byte, EscPos.conStampante(g[i].st)); } catch (x) { err.push(g[i].st.nome + ': ' + x.message); } if (err.length) throw new Error('Non ristampata. ' + err.join('. ')); return avviso(g.length ? 'Comanda ristampata' : 'Questi prodotti non hanno un centro di produzione.', g.length ? '' : 'errore'); }
      if (b.dataset.x) { if (!puo('annulla') || !await chiedi('Eliminare l’asporto n. ' + a.numero + ' di ' + a.cliente.nome + '?', 'La cucina riceve l’annullo.', 'Elimina', true)) return; v.chiudi(); if (!await togliSospeso(c, qui)) return avviso('Questo asporto è già stato aperto da un’altra cassa.', 'errore'); g = comande({ righe: voci.map(function (x) { return Object.assign({}, x, { storno: true }); }) }, ctxAsp(a, 'ANNULLATO')); for (var j = 0; j < g.length; j++) try { await EscPos.stampa(g[j].byte, EscPos.conStampante(g[j].st)); } catch (x) { err.push(g[j].st.nome + ': ' + x.message); } return avviso(err.length ? 'Asporto eliminato, ma la cucina NON è stata avvisata. ' + err.join('. ') : 'Asporto eliminato', err.length ? 'errore' : ''); }
      if (righe.length || tav) return avviso('Prima paga, sospendi o svuota il conto aperto.', 'errore'); v.chiudi(); if (!await togliSospeso(c, qui)) return avviso('Questo asporto è già stato aperto da un’altra cassa.', 'errore'); asp = Object.assign({}, a, { orig: { id: c.id, nome: c.nome, totale: c.totale, dati: JSON.parse(JSON.stringify(c.dati)), operatore_nome: c.operatore_nome } }); await riapri(c);
    }); };
  }
  $('#bAsp').onclick = function () { conBlocco(this, elencoAsporti); };
  function sospendi() {
    if (bloccato()) return; if (asp) return avviso('È un asporto: premi “Salva asporto”.', 'errore');
    finestra('Sospendi il conto', campo('Nome o tavolo', 'nome', cli ? cli.nome + ' ' + cli.cognome : '', 'maxlength="40"'), [{ t: 'Indietro' }, { t: 'Sospendi', c: '', f: async function (v) { var n = val(v, 'nome').trim(); if (!n) { avviso('Scrivi un nome per ritrovarlo.', 'errore'); return false; } var so = { id: idConto, nome: n, totale: totale(), dati: { cli: cli, righe: righe, sconto: sconto }, operatore_nome: io.nome }; await mettiSospeso(so); nuovo(); contaSospesi(); avviso('Conto sospeso'); } }]);
  }
  $('#bSosp').onclick = function () { if (vietata('sospesi')) return;
    if (bloccato()) return;
    conBlocco(this, async function () {
      var d = (Rete.giu() ? await Rete.chiedi('sospesi', {}) : await ok(sb.from('sospesi').select('*').order('creato_il'))).filter(function (x) { return !aspDi(x); }), qui = Rete.giu(), v = finestra('Conti sospesi', (qui ? '<p class="prova">Senza rete vedi solo i conti sospesi da quando manca.</p>' : '') + (d.length ? d.map(function (c, i) { return '<div class="scelta"><span><b>' + esc(c.nome) + '</b><small>' + dataOra(c.creato_il) + ' · ' + esc(c.operatore_nome) + '</small></span><span><b>' + eur(c.totale) + '</b> <button class="btn piccolo chiaro" data-x="' + i + '">Elimina</button> <button class="btn piccolo" data-i="' + i + '">Riprendi</button></span></div>'; }).join('') : '<p class="vuoto">Nessun conto sospeso.</p>'), [{ t: 'Chiudi' }], 'larga');
      $('.corpo', v).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; conBlocco(b, async function () {
        var c = d[b.dataset.i || b.dataset.x]; if (b.dataset.i && (righe.length || tav)) return avviso('Prima paga, sospendi o svuota il conto aperto.', 'errore'); if (b.dataset.x && !await chiedi('Eliminare il conto “' + c.nome + '”?', 'I prodotti inseriti andranno persi.', 'Elimina', true)) return;
        var preso = await togliSospeso(c, qui); v.chiudi(); if (!preso) return avviso('Questo conto è già stato ripreso.', 'errore'); if (b.dataset.x) return avviso('Conto eliminato');
        await riapri(c);
      }); };
    });
  };
  $('#bCerca').onclick = function () { if (vietata('cerca')) return;
    var v = finestra('Cerca prodotto', '<input id="qp" placeholder="Nome o codice a barre" autocomplete="off"><div id="risp" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    function f() { var t = $('#qp', v).value.trim().toLowerCase(), l = prod.filter(function (p) { return !t || p.nome.toLowerCase().indexOf(t) >= 0 || p.barcode === t; }).slice(0, 60); $('#risp', v).innerHTML = l.map(function (p) { return '<button class="scelta" data-p="' + p.id + '"><b>' + esc(p.nome) + '</b><b>' + (p.prezzo_libero ? 'Libero' : eur(p.prezzo)) + '</b></button>'; }).join('') || '<p class="vuoto">Nessun prodotto trovato.</p>'; }
    $('#qp', v).oninput = f; f(); $('#risp', v).onclick = function (e) { var b = e.target.closest('[data-p]'); if (b) { v.chiudi(); aggiungi(b.dataset.p); } };
  };
  /* Cifre battute su una tastiera. Di solito 150 = 1,50; con l'abilitazione "1 = 1 €" si scrive in euro e i centesimi vanno dopo la virgola */
  function euroTondi() { return !!(imp.opzioni && imp.opzioni.uno_uno); }
  function CIFRE() { return ['1', '2', '3', '4', '5', '6', '7', '8', '9', euroTondi() ? ',' : '00', '0', '⌫']; }
  function batti(s, k) {
    if (k === '⌫') return s.slice(0, -1); if (!euroTondi()) return (s + k).length <= 7 ? String(Number(s + k) || '') : s;
    if (k === ',') return s.indexOf(',') < 0 ? (s || '0') + ',' : s; var p = (s + k).split(','); if (p[1] === undefined) return p[0].length > 5 ? s : String(Number(p[0]) || ''); return p[0] + ',' + p[1].slice(0, 2);
  }
  function centesimi(s) { return euroTondi() ? Math.round(Number(s.replace(',', '.') || 0) * 100) : Number(s) || 0; }
  function scritto(s) { return euroTondi() && s.indexOf(',') >= 0 ? s : num(centesimi(s) / 100); }
  function tastierino(nome) {
    return new Promise(function (ris) {
      var c = 0, bs = '', esito = 0, v = finestra(nome, '<div class="visore">0,00 €</div><div class="tasti">' + CIFRE().map(function (k) { return '<button type="button">' + k + '</button>'; }).join('') + '</div>', [{ t: 'Annulla' }, { t: 'Aggiungi', c: '', f: function () { if (!c) return false; esito = c / 100; } }]);
      $('.tasti', v).onclick = function (e) { var k = e.target.textContent; if (e.target.tagName !== 'BUTTON') return; bs = batti(bs, k); c = Math.min(999900, centesimi(bs)); $('.visore', v).textContent = scritto(bs) + ' €'; };
      v.allaChiusura = function () { ris(esito); };
    });
  }

  function scegli(c) {
    if (c.stato !== 'attivo') { avviso('Card ' + NOMI_STATO[c.stato].toLowerCase() + ': non si può usare.', 'errore'); return false; }
    c.saldo = Number(c.saldo); cli = { id: c.id, nome: c.nome, cognome: c.cognome, codice: c.codice, saldo: c.saldo }; memorizza(); disConto(); if (aggiornaPag) aggiornaPag(); return true;
  }
  async function daToken(t) {
    if (bloccato(true)) return false;
    try { var d = await rpc('staff_cerca_clienti', { p_testo: t }); if (!d.length) { avviso('QR non riconosciuto.', 'errore'); return false; } return scegli(d[0]); } catch (e) { avviso(traduci(e), 'errore'); return false; }
  }
  /* Clienti: subito dalla copia sul dispositivo, poi dal cloud con il saldo aggiornato */
  function elencoClienti(dove, t, stato, valido, sotto, tocco) {
    var prima = null, l = Copia.cerca(t, stato), arrivato = false;
    function metti(d) { if (!valido() || !document.body.contains(dove)) return; var h = d.map(function (c, i) { return '<button class="scelta" data-i="' + i + '"><span><b>' + esc(c.nome + ' ' + c.cognome) + '</b><small>' + sotto(c) + '</small></span><b>' + eur(c.saldo) + '</b></button>'; }).join('') + (d.length === 50 ? '<p class="nota">Primi 50 risultati: scrivi il nome per restringere.</p>' : '') || '<p class="vuoto">' + (arrivato || Rete.giu() ? 'Nessun cliente trovato.' : 'Cerco…') + '</p>'; if (h !== prima) { prima = h; dove.innerHTML = h; } dove.onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) conBlocco(b, function () { return tocco(d[b.dataset.i]); }); }; }
    metti(l); if (Rete.giu()) return Promise.resolve(l);
    return rpc('staff_cerca_clienti', { p_testo: t, p_stato: stato || null }).then(function (d) { arrivato = true; metti(d); return d; }, function (e) { if (l.length || !valido()) return l; dove.innerHTML = '<p class="vuoto">' + esc(traduci(e)) + '</p>'; return l; });
  }
  function cercaCliente(poi) { if (!poi && vietata('cliente')) return;
    if (bloccato(true)) return;
    if (!poi) return sceltaCliente('Cerca cliente', function (x) {
      if (x.tipo === 'card') return !!scegli(x.dati); if (x.tipo === 'fattura') { if (vietata('fattura')) return false; return conFattura(x.dati); }
      if (tav || !righe.length || ripreso) { avviso(tav || ripreso ? 'È un cliente dell’asporto: per un ordine torna al banco con un conto nuovo.' : 'È un cliente dell’asporto: batti prima i prodotti, poi premi “Asporto”.'); return false; } if (vietata('asporto')) return false; segnaCliente(x); setTimeout(function () { ritiroAsp(x); }, 0);
    });
    var giro = 0, timer;
    var v = finestra('Cerca cliente', '<input id="q" placeholder="Nome, telefono, email o numero card" autocomplete="off"><div id="ris" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    async function cerca() {
      var g = ++giro, t = $('#q', v).value.trim(); if (/^rc[0-9a-f]{32}$/i.test(t)) { if (await daToken(t)) v.chiudi(); else $('#q', v).value = ''; return; }
      elencoClienti($('#ris', v), t, 'attivo', function () { return g === giro; }, function (c) { return 'Card ' + c.codice + (c.telefono ? ' · ' + esc(c.telefono) : ''); }, function (c) { if (scegli(c)) { v.chiudi(); if (poi) poi(); } });
    }
    $('#q', v).oninput = function () { clearTimeout(timer); timer = setTimeout(cerca, 250); }; cerca();
  }
  async function leggiQr() { if (vietata('qr')) return;
    if (bloccato(true)) return; var flusso = null, vivo = true;
    var v = finestra('Inquadra il QR del cliente', '<video id="video" playsinline muted></video><p class="nota">Funziona anche un lettore QR USB o Bluetooth, senza aprire questa finestra.</p>', [{ t: 'Cerca per nome', f: function () { setTimeout(cercaCliente, 0); } }, { t: 'Chiudi' }]);
    v.allaChiusura = function () { vivo = false; if (flusso) flusso.getTracks().forEach(function (t) { t.stop(); }); };
    try {
      flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: leggiLocale('renko_cam') || 'environment' } }); if (!vivo) return v.allaChiusura();
      var vid = $('#video', v), cv = document.createElement('canvas'), cx = cv.getContext('2d'); vid.srcObject = flusso; await vid.play();
      (async function leggi() {
        if (!vivo) return; if (vid.videoWidth) { var k = Math.min(1, 640 / vid.videoWidth); cv.width = vid.videoWidth * k; cv.height = vid.videoHeight * k; cx.drawImage(vid, 0, 0, cv.width, cv.height); var q = RenkoLib.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); if (q && /^rc[0-9a-f]{32}$/i.test(q.data)) { if (await daToken(q.data)) return v.chiudi(); await new Promise(function (r) { setTimeout(r, 1500); }); } }
        setTimeout(leggi, 180);
      })();
    } catch (e) { if (vivo) $('.corpo', v).innerHTML = '<p>La fotocamera non è disponibile. Consenti l’accesso, oppure cerca il cliente per nome.</p>'; }
  }
  /* Lettore QR USB: scrive come una tastiera e finisce con Invio */
  var buf = '', ult = 0;
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#app').hidden || $('#blocco') || !$('#pagina').hidden || !$('#sala').hidden || ($('.velo') && !aggiornaPag)) return; var ora = Date.now(); if (ora - ult > 300) buf = ''; ult = ora;
    if (e.key === 'Enter') { if (/^rc[0-9a-f]{32}$/i.test(buf)) { e.preventDefault(); daToken(buf); } else if (buf.length > 3 && !aggiornaPag) { var c = buf, p = prod.filter(function (x) { return x.barcode === c; })[0]; e.preventDefault(); if (p) aggiungi(p.id); else avviso('Codice ' + c + ' non trovato.', 'errore'); } buf = ''; } else if (e.key.length === 1) buf += e.key;
  }, true);

  /* ---- tastiera in vendita: importo o quantita', poi un prodotto, una riga del conto o un pagamento */
  function tastoCalc(t) { return '<button type="button" class="tkK" data-d="tast" aria-label="' + t + '" title="' + t + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2.500" fill="#d0271d"/><rect x="7" y="5" width="10" height="4" rx="1" fill="#fff"/><path d="M8.500 13h0M12 13h0M15.500 13h0M8.500 17.500h0M12 17.500h0M15.500 17.500h0" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/></svg></button>'; }
  /* Dove sta la tastiera lo decide il layout (sotto a sinistra, sotto a destra, nel conto sopra il totale); se e' nascosta lo ricorda ogni dispositivo */
  function postoT() { return PALM || window.innerWidth <= 640 ? 'sx' : layout.tast_pos || 'sx'; }
  function chiusaT() { return (leggiLocale('renko_tastiera') || (window.innerWidth <= 640 || window.innerHeight < 620 ? 'chiusa' : 'aperta')) === 'chiusa'; }
  function mostraNascondi() { salvaLocale('renko_tastiera', chiusaT() ? 'aperta' : 'chiusa'); disTast(); disCat(); disProd(); if (!PALM) disConto(); }
  function disTast() {
    var d = $('#tast'); if (!d) return; var chiusa = chiusaT(), dove = postoT(), C = $('#tastC'); if (!C) { C = document.createElement('div'); C.id = 'tastC'; $('#paga').parentNode.insertBefore(C, $('#paga')); C.onclick = tocca; }
    d.classList.toggle('chiusa', chiusa || dove === 'conto'); d.classList.toggle('inConto', dove === 'conto'); d.classList.toggle('dx', dove === 'dx');
    var N = '<div class="tkN"><div class="tkV"><span id="tkP"></span><b id="tkI"></b>' + tastoCalc('Nascondi la tastiera') + '</div><div class="tkT">' + ['7', '8', '9', '×', '4', '5', '6', '%−', '1', '2', '3', '⌫', '0', euroTondi() ? ',' : '00', 'Prezzo', 'C'].map(function (k) { var q = /^[\d,]+$/.test(k) ? 'tkC' : k === 'Prezzo' ? 'tkZ' : 'tkR'; return '<button type="button" class="ts ' + q + '" style="' + Temi.vari({ tkC: '#2563b0', tkZ: '#2b3d43', tkR: '#b3322b' }[q]) + '" data-k="' + k + '"' + ({ '⌫': ' aria-label="Cancella l’ultima cifra"', '×': ' aria-label="Quantità"', '%−': ' aria-label="Sconto in percentuale"', C: ' aria-label="Azzera"' }[k] || '') + '>' + k + '</button>'; }).join('') + '</div></div>';
    C.hidden = dove !== 'conto' || chiusa; C.innerHTML = C.hidden ? '' : N;
    d.innerHTML = (dove === 'conto' ? '' : N + '<div class="br" id="brTn" data-br="tn"></div>') + '<div class="tkD"><div class="tkF" id="tkF"></div><div class="tkB">' + (dove === 'conto' ? '' : tastoCalc('Mostra la tastiera')) + '<div class="tkS" id="tkS"></div></div></div>'; d.classList.toggle('soloF', !!zona().senza_pag); disZona(null); mostraTasto(); accendi();
  }
  function mostraTasto() { if (!$('#tkI')) return; $('#tkP').textContent = tasto.per ? tasto.per + ' ×' : 'Importo'; $('#tkI').textContent = scritto(tasto.n); $('#tkI').className = tasto.n ? 'su' : ''; }
  function pulisciTasto() { tasto = { n: '', per: 0 }; mostraTasto(); }
  function accendi() {
    if ($('#app').classList.contains('modificaLayout')) return;
    accendiConto(); $$('#tast [data-z],#prod [data-x]').forEach(function (b) { var x = b.dataset.x ? delPlu(b.dataset.x) : tastoIn(b.dataset.z); if (x.t === 'fun' && vietata(chiaveFun(x.id), false)) { b.disabled = true; return; } var s = x.t === 'pag' || x.t === 'cont' ? 'tot' : x.t === 'fun' ? FUNZIONI[x.id][1] : ''; b.disabled = s === 'tot' ? inviato || pagando || !(totale() > 0) : s === 'righe' ? !righe.length : s === 'tav' ? !tav : s === 'banco' ? !righe.length || !!tav : false; });
  }
  /* ---- zona sopra i pagamenti: caselle che ognuno riempie da Modifica layout con pagamenti, funzioni e sale */
  /* Tasti del conto, sopra il totale: due gruppi, al banco (da 2000) e al tavolo (da 3000). Finche' nessuno li tocca sono quelli di sempre.
     Le file vuote, o con soli tasti che adesso non servono, non occupano posto: lo spazio va alle righe del conto */
  var BANCO = 2000, TAVOLO = 3000;
  function contoBase(alT) {
    var l = alT ? ['preconto', 'sconto', 'sposta', 'dividi', 'romana', 'libera', 'avanti', 'comande', 'altro'] : ['preconto', 'sconto', 'dividi', 'romana', 'sospendi', 'svuota'], da = alT ? TAVOLO : BANCO, v = l.map(function (f, i) { return { p: da + i, t: 'fun', id: f }; });
    if (alT) v.push({ p: da + 9, t: 'fun', id: 'comanda', largh: 3 }); else if (Sala.ci()) v.push({ p: da + 6, t: 'fun', id: 'alTavolo', largh: 2 }, { p: da + 8, t: 'fun', id: 'asporto' }); else v.push({ p: da + 6, t: 'fun', id: 'asporto', largh: 3 }); return { col: 3, rig: alT ? 4 : 3, v: v };
  }
  function zonaConto(alT) { var z = !PALM && layout.zona && layout.zona[alT ? 'ct' : 'cb']; return z && z.v ? z : contoBase(alT); }
  function statoTasto(x) { return x.t === 'pag' || x.t === 'cont' ? 'tot' : x.t === 'fun' && FUNZIONI[x.id] ? FUNZIONI[x.id][1] : ''; }
  var IDF = { sposta: 'spostaT', libera: 'liberaT', avanti: 'avantiT', comande: 'logT', altro: 'altroT' };
  function tastiConto() {
    var z = zonaConto(!!tav), da = tav ? TAVOLO : BANCO, no = !righe.length, dai = tav ? daInviare().reduce(function (n, x) { return n + x.qta; }, 0) : 0, fila = {}, nf = 0, visti = {};
    var l = z.v.filter(function (x) {
      var s = statoTasto(x); if (!datiZona(x)) return false; if (x.t !== 'fun') return !no || s !== 'tot' || !!tav; if (tav ? s === 'banco' : s === 'tav') return false; if (x.id === 'comanda' && !cate.some(function (c) { return c.stampante_id; })) return false;
      if (!tav && no && s) return false; return !((ripreso && (x.id === 'asporto' || x.id === 'alTavolo')) || x.id === 'alTavolo' && (asp || !Sala.ci()));
    }).sort(function (a, b) { return a.p - b.p; });
    l.forEach(function (x) { var r = Math.floor((x.p - da) / z.col); for (var i = 0; i < (x.alt || 1); i++) fila[r + i] = 1; }); Object.keys(fila).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) { fila[r] = nf++; }); if (!l.length) return '';
    return '<div class="zConto" style="grid-template-columns:repeat(' + z.col + ',minmax(0,1fr))">' + l.map(function (x) {
      var d = datiZona(x), n = x.scritta || { sconto: sconto ? 'Cambia sconto' : d.nome, svuota: ripreso || asp ? 'Lascia' : 'Svuota', asporto: asp ? 'Salva asporto' : d.nome, comanda: dai ? 'Invia comanda (' + dai + ')' : 'Comanda inviata', dividi: 'Dividi', sposta: 'Sposta', libera: 'Libera', comande: 'Comande' }[x.t === 'fun' ? x.id : ''] || d.nome, com = x.t === 'fun' && x.id === 'comanda' && !x.colore, id = x.t === 'fun' && !visti[x.id] ? IDF[x.id] || x.id : ''; if (x.t === 'fun') visti[x.id] = 1;
      return '<button type="button" data-z="' + x.p + '"' + (id ? ' id="' + id + '"' : '') + vesteConto(x, d, com ? 'btn comanda' : '', 'grid-column:' + ((x.p - da) % z.col + 1) + '/span ' + Math.min(x.largh || 1, z.col) + ';grid-row:' + (fila[Math.floor((x.p - da) / z.col)] + 1) + '/span ' + (x.alt || 1) + ';') + '>' + esc(n) + '</button>'; }).join('') + '</div>';
  }
  /* Senza un colore scelto i tasti del conto restano chiari come il resto della colonna; pagamenti e sale portano il loro */
  function vesteConto(x, d, cl, posto) { var k = x.colore || (x.t !== 'fun' && d ? d.colore : ''); return ' class="' + (cl || (k ? 'ts' : 'chip')) + '" style="' + posto + (k ? esc(Temi.vari(k, x.testo_colore)) : x.testo_colore ? 'color:' + esc(x.testo_colore) + ';' : '') + (x.testo_dim ? 'font-size:' + Number(x.testo_dim) + 'px' : '') + '"'; }
  function accendiConto() {
    var no = !righe.length; $$('#paga [data-z]').forEach(function (b) { var x = tastoIn(b.dataset.z); if (!x) return; var s = statoTasto(x); b.disabled = s === 'tot' ? inviato || pagando || !(totale() > 0) : x.id === 'comanda' ? !daInviare().length : x.id === 'sospendi' ? !!asp : no && (s === 'righe' || s === 'banco' || x.id === 'avanti'); });
  }
  $('#paga').addEventListener('click', function (e) {
    var b = e.target.closest('button'), x; if (!b || b.disabled) return; if (b.dataset.d) return mostraNascondi(); if (!b.dataset.z || !(x = tastoIn(b.dataset.z))) return;
    if (x.t === 'fun' && x.id === 'asporto' && asp) return conBlocco(b, function () { return salvaAsporto(asp, false); }); if (x.t === 'fun' && ['sposta', 'libera', 'dividi'].indexOf(x.id) >= 0) return usaZona(x); conBlocco(b, function () { return usaZona(x); }).then(accendi);
  });
  function voceMenu(n) { return function () { lancia(VOCI.filter(function (x) { return x && x[0] === n; })[0]); }; }
  function clicca(id) { return function () { $(id).click(); }; }
  /* Alcune funzioni sono voci del menu: il blocco e' lo stesso */
  function chiaveFun(k) { return { saldo: 'm_saldo', aggiorna: 'm_aggiorna', sblocca: 'm_sblocca' }[k] || k; }
  var FUNZIONI = {
    cassetto: ['Apri cassetto', '', function () { return apriCassetto(); }],
    preconto: ['Preconto', 'righe', function () { return tav ? chiediPreconto() : stampaPreconto(); }], sconto: ['Sconto', 'righe', function () { scegliSconto(); }], togli: ['Togli riga', 'righe', function () { togliScelta(); }], dividi: ['Dividi conto', 'righe', function () { dividi(); }], romana: ['Alla romana', 'righe', function () { allaRomana(); }],
    sospendi: ['Sospendi', 'banco', function () { sospendi(); }], svuota: ['Svuota conto', 'banco', function () { return svuotaConto(); }], conto: ['Conto non fiscale', 'tot', function () { return contoFinale(); }], cf: ['C.F. / P.IVA', '', function () { chiediCf(); }], fattura: ['Fattura', '', function () { chiediFattura(); }],
    alTavolo: ['Metti su un tavolo', 'banco', function () { if (!bloccato()) Sala.apri(); }], altro: ['Altro…', 'tav', function () { menuTavolo(null, null); }], tastiera: ['Tastiera', '', function () { mostraNascondi(); }],
    comanda: ['Invia comanda', 'tav', function () { return daInviare().length ? inviaComanda() : avviso('Non c’è niente da inviare.', 'errore'); }], avanti: ['Avanti turno', 'tav', function () { return avantiTurno(); }], comande: ['Registro comande', 'tav', function () { registro('Tavolo ' + nomiTavolo(tav), tav.log); }], sposta: ['Sposta tavolo', 'tav', function () { return spostaTavolo(); }], collega: ['Collega tavolo', 'tav', function () { return collegaTavolo(); }], libera: ['Libera tavolo', 'tav', function () { return liberaTavolo(); }],
    asporto: ['Asporto', 'banco', function () { return asporto(); }], asporti: ['Elenco asporti', '', function () { return elencoAsporti(); }],
    sospesi: ['Conti sospesi', '', clicca('#bSosp')], movimenti: ['Movimenti fiscali', '', function () { movimenti('fiscali'); }], conti: ['Conti da fiscalizzare', '', function () { movimenti('conti'); }], fatture: ['Elenco fatture', '', function () { movimenti('fatture'); }], cerca: ['Cerca prodotto', '', clicca('#bCerca')], cliente: ['Cerca cliente', '', function () { cercaCliente(); }], qr: ['Leggi QR', '', function () { leggiQr(); }],
    ricarica: ['Carica credito', '', voceMenu('Carica credito')], saldo: ['Saldo cliente', '', voceMenu('Saldo cliente')], statistiche: ['Statistiche e chiusura', '', voceMenu('Statistiche e chiusura')], aggiorna: ['Aggiorna prodotti', '', voceMenu('Aggiorna prodotti')], sblocca: ['Sblocca fiscale', '', voceMenu('Sblocca fiscale')], operatore: ['Cambia operatore', '', function () { if (!io.operatore) return avviso('Non ci sono operatori: si creano in Admin, Impostazioni.', 'errore'); if (!bloccato(true)) blocca(); }]
  };
  var TAGLI_CONT = [5, 10, 20, 50, 100];
  /* Dalla 3.1.0 la fila 5-10-20-50-100 non c'e' piu': nei layout salvati prima (senza il segno nt) si toglie, a meno che qualcuno non l'avesse sistemata a modo suo */
  function zona() { var z = layout.zona; if (!z || !z.v) return { nt: 1, col: 7, rig: 3, v: [] }; return z.nt ? z : Object.assign({}, z, { nt: 1, v: z.v.filter(function (x) { return !(x.t === 'cont' && x.id === TAGLI_CONT[x.p] && !x.scritta && !x.colore); }) }); }
  /* Zona in basso (pagamenti, conto, C.F., fattura): stesse regole, con le posizioni che partono da SOTTO. Finche' nessuno la modifica segue da sola i pagamenti creati in Admin */
  var SOTTO = 1000;
  function bassoBase() {
    var m = $('#app').classList.contains('modificaLayout') ? metodi : metodiMiei(), r = Math.min(3, Math.ceil(m.length / 7)), v = m.slice(0, 21).map(function (x, i) { return { p: SOTTO + i, t: 'pag', id: x.id }; });
    ['conto', 'cf', 'fattura'].forEach(function (f, i) { v.push({ p: SOTTO + r * 7 + i, t: 'fun', id: f, colore: '#ffffff' }); }); return { col: 7, rig: r + 1, v: v };
  }
  function basso() { var z = layout.zona; return z && z.basso && z.basso.v ? z.basso : bassoBase(); }
  function tastoIn(p) { p = Number(p); return (p >= TAVOLO ? zonaConto(true) : p >= BANCO ? zonaConto(false) : p >= SOTTO ? basso() : zona()).v.filter(function (x) { return x.p === p; })[0]; }
  function saleTutte() { return (Rete.preso('sala') || { sale: [] }).sale; }
  /* Nome e colore di un tasto; null se quello che apriva non c'e' piu' */
  function datiZona(x) {
    var m, miei = $('#app').classList.contains('modificaLayout') ? metodi : metodiMiei(); if (x.t === 'pag') { m = miei.filter(function (y) { return y.id === x.id; })[0]; return m ? { nome: m.nome, colore: m.colore } : null; } if (x.t === 'cont') return miei.some(function (y) { return y.tipo === 'contanti'; }) ? { nome: x.id + ' €', colore: '#d9efe4' } : null;
    if (x.t === 'sala') { m = saleTutte().filter(function (y) { return y.id === x.id; })[0]; return m ? { nome: m.nome, colore: '#1c7c54' } : null; } return FUNZIONI[x.id] ? { nome: FUNZIONI[x.id][0], colore: '#4b5a60' } : null;
  }
  /* scelto = posizione scelta mentre si modifica; null = in vendita */
  function disZona(scelto) { if (!$('#tkF')) return; var ta = $('#tast'), vuota = scelto === null && !zona().v.some(datiZona); ta.classList.toggle('noSu', vuota); ta.classList.toggle('conSu', !vuota && (!!zona().su_chiusa || postoT() === 'conto')); ta.classList.toggle('nudo', vuota && !basso().v.some(datiZona)); disGriglia($('#tkF'), zona(), 0, scelto); disGriglia($('#tkS'), basso(), SOTTO, scelto); }
  function disGriglia(f, z, da, scelto) {
    var mod = scelto !== null, h = '', l = z.v.slice().sort(function (a, b) { return a.p - b.p; }), pieni = {}, fila = {}, nf = 0, col = z.col, stretta, W = f.clientWidth || $('#tkS').clientWidth || 0, w = W ? (W - (col - 1) * Temi.passo().x) / col : 90, aperta = !chiusaT(), nelConto = da >= BANCO, strette = !mod && (da || postoT() === 'conto');
    /* In vendita le stesse colonne di Modifica layout, che riempiono tutta la larghezza. Sotto spariscono solo le file vuote; solo se i tasti verrebbero minuscoli si mettono in ordine uno dopo l'altro */
    if (strette) { l = l.filter(function (x) { return datiZona(x) && !(da && x.t === 'pag' && aperta && zona().senza_pag); }); l.forEach(function (x) { var r = Math.floor((x.p - da) / z.col); for (var i = 0; i < (x.alt || 1); i++) fila[r + i] = 1; }); Object.keys(fila).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) { fila[r] = nf++; }); }
    stretta = !mod && (window.innerWidth <= 640 || w < 52); if (stretta) w = 66;
    /* La scritta si adatta al tasto: la parola piu' lunga deve starci intera */
    function dim(x, n) { var w1 = w * (x.largh || 1), lunga = String(n).split(/\s+/).reduce(function (m, y) { return Math.max(m, y.length); }, 1); return Math.max(9, Math.min(Number(x.testo_dim) || Math.max(11, Math.min((x.alt || 1) > 1 || (x.largh || 1) > 1 ? 20 : 16, w1 * 0.17)), (w1 - 6) / (lunga * 0.62))).toFixed(1); }
    f.className = (nelConto ? 'zConto' : da ? 'tkS' : 'tkF') + (stretta ? ' stretta' : '') + (mod ? ' inMod' : ''); f.style.gridTemplateColumns = stretta ? '' : 'repeat(' + col + ',minmax(0,1fr))'; f.style.gridTemplateRows = stretta || da || strette ? '' : 'repeat(' + z.rig + ',minmax(0,1fr))';
    function posto(p, x) { var r = Math.floor((p - da) / z.col); return 'grid-column:' + ((p - da) % z.col + 1) + '/span ' + (x && x.largh || 1) + ';grid-row:' + ((strette ? fila[r] : r) + 1) + '/span ' + (x && x.alt || 1) + ';'; }
    l.forEach(function (x) { var d = datiZona(x), k, i, j, nome; for (i = 0; i < (x.alt || 1); i++) for (j = 0; j < (x.largh || 1); j++) pieni[x.p + i * z.col + j] = 1; if (!d && !mod) return; k = x.colore || (d ? d.colore : '#8a9a9f'); nome = x.scritta || (d ? d.nome : 'Non più disponibile'); if (nelConto) { h += '<button type="button" data-zp="' + x.p + '"' + vesteConto(x, d, '', posto(x.p, x)).replace('class="', 'class="' + (scelto === x.p ? 'scelto ' : '')) + '>' + esc(nome) + '<i class="maniglia"></i></button>'; return; } h += '<button type="button" ' + (mod ? 'data-zp' : 'data-z') + '="' + x.p + '"' + ' class="ts' + (mod && scelto === x.p ? ' scelto' : '') + '" style="' + (stretta ? 'grid-column:span ' + Math.min(2, x.largh || 1) + ';' : posto(x.p, x)) + esc(Temi.vari(k, x.testo_colore)) + 'font-size:' + dim(x, x.scritta || (d ? d.nome : 'Non più disponibile')) + 'px"><span>' + esc(nome) + '</span>' + (mod ? '<i class="maniglia"></i>' : '') + '</button>'; });
    if (mod) for (var p = da; p < da + z.col * z.rig; p++) if (!pieni[p]) h += '<button type="button" class="libera" data-zv="' + p + '" aria-label="Casella vuota: aggiungi un tasto" style="' + posto(p) + '">+</button>'; f.innerHTML = h;
  }
  async function usaZona(x) {
    if (x.t === 'pag') return pagaDiretto(metodiMiei().filter(function (m) { return m.id === x.id; })[0]); if (x.t === 'cont') return pagaDiretto(metodiMiei().filter(function (m) { return m.tipo === 'contanti'; })[0], Number(x.id) * 100);
    if (x.t === 'sala') { if (bloccato(true)) return; if (tav && !await lasciaTavolo()) return; return Sala.apri(x.id); } if (!vietata(chiaveFun(x.id))) return FUNZIONI[x.id][2]();
  }
  async function apriCassetto() {
    var dove = (imp.opzioni || {}).cassetto || (fiscaleSi() ? 'fiscale' : 'escpos'); if (dove === 'fiscale' && !fiscaleSi()) return avviso('Il cassetto è impostato sulla fiscale, ma qui la fiscale non c’è: controlla Abilitazioni in Impostazioni.', 'errore');
    if (dove === 'fiscale') { var r = await EscPos.fiscaleComando('cassetto', imp); return avviso(r.esito === 'emesso' ? 'Cassetto aperto' : 'Cassetto non aperto: ' + r.messaggio + '.', r.esito === 'emesso' ? '' : 'errore'); }
    try { await EscPos.cassetto(imp); avviso('Cassetto aperto'); } catch (e) { avviso('Cassetto non aperto: ' + e.message + '.', 'errore'); }
  }
  function togliScelta() {
    if (bloccato()) return; var i = righe.indexOf(ultR); if (i < 0) return avviso('Tocca prima la riga da togliere: i tasti − e + la scelgono senza aprirla.', 'errore'); if (inCucina(ultR, 0) && !puo('togli')) return;
    if (ultR.cop && tav) tav.mano = true; togliRiga(i); ultR = righe[Math.min(i, righe.length - 1)] || null; if (!righe.length) sconto = null; memorizza(); disConto();
  }
  async function svuotaConto() { if (bloccato()) return; if (asp && asp.orig) { if (await chiedi('Lasciare l’asporto n. ' + asp.numero + '?', 'Torna tra gli asporti com’era, senza le modifiche fatte adesso.', 'Lascia')) { await mettiSospeso(asp.orig); nuovo(); contaSospesi(); } return; } if (ripreso) { if (await chiedi('Lasciare il conto n. ' + ripreso.numero + '?', 'Resta tra i conti da fiscalizzare, senza le modifiche fatte adesso. Per salvarle premi Conto.', 'Lascia')) nuovo(); return; } if (await chiedi('Svuotare il conto?', 'I prodotti inseriti verranno tolti.', 'Svuota', true)) nuovo(); }
  $('#tast').onclick = function (e) { tocca(e); };
  function tocca(e) {
    var b = e.target.closest('button'), k; if (!b || b.disabled) return;
    if (b.dataset.z) return conBlocco(b, function () { return usaZona(tastoIn(b.dataset.z)); }).then(accendi);
    if (b.dataset.d) return mostraNascondi();
    k = b.dataset.k; if (k === 'C') return pulisciTasto(); if (k === '⌫') { if (tasto.n) tasto.n = batti(tasto.n, k); else tasto.per = 0; }
    else if (k === '×') { var q = Number(tasto.n); if (!(q >= 1 && q <= 999 && q % 1 === 0)) return avviso('Scrivi prima la quantità, per esempio 3 e poi ×.', 'errore'); tasto.per = q; tasto.n = ''; }
    else if (k === '%−') { var pc = Number(tasto.n.replace(',', '.')); if (!pc) return scegliSconto(); if (bloccato() || !puo('sconto')) return; if (!righe.length) return avviso('Prima metti un prodotto nel conto.', 'errore'); if (!(pc < 100)) return avviso('Per lo sconto scrivi una percentuale da 1 a 99, per esempio 10 e poi %−.', 'errore'); sconto = { tipo: 'perc', v: pc }; pulisciTasto(); memorizza(); disConto(); return avviso('Sconto del ' + pc + '% sul conto'); }
    else if (k === 'Prezzo') { if (!centesimi(tasto.n)) return avviso('Scrivi l’importo, poi premi Prezzo oppure tocca il prodotto.', 'errore'); if (!ultR) return avviso('Tocca la riga del conto da cambiare.', 'errore'); return battiSuRiga(ultR); }
    else tasto.n = batti(tasto.n, k); mostraTasto();
  };
  function senzaVarianti(z, v) { return Math.round((z - v.reduce(function (t, id) { return t + Number(variante(id).prezzo); }, 0)) * 100) / 100; }
  /* Numero battuto e poi toccata una riga: ne cambia quantita' e prezzo */
  function battiSuRiga(r) {
    if (bloccato()) return; var z = centesimi(tasto.n) / 100, q = tasto.per; if (z) { if (!puo('prezzo')) return; var ba = senzaVarianti(z, r.v), p = trova(r.p); if (ba < 0) return avviso('Il prezzo è più basso delle sue varianti.', 'errore'); r.base = ba; if (!p.prezzo_libero && ba !== Number(p.prezzo)) r.man = true; else delete r.man; prezza(r); }
    if (q) { if (inCucina(r, q) && !puo('togli')) return; r.qta = q; if (tav && r.cop) tav.coperti = sommaCoperti(); } pulisciTasto(); if (tav && tav.preconto) { tav.preconto = false; avviso('Il preconto va rifatto: il conto è cambiato.'); } evid = righe.indexOf(r); memorizza(); disConto();
  }
  /* Tasto di pagamento toccato in vendita: incassa tutto ed emette subito. Con un importo battuto: contanti ricevuti (resto) o pagamento in parte */
  async function pagaDiretto(m, dati) {
    if (inviato || pagando || !righe.length || !puo('incassa')) return; if ((m.tipo === 'card' || m.chiede_cliente) && !cli) return cercaCliente(function () { conBlocco(null, function () { return pagaDiretto(m, dati); }); });
    if (m.tipo === 'card' && Rete.giu()) return avviso('Senza rete non si può usare la card: il saldo sta nel cloud. Scegli un altro pagamento.', 'errore'); if (tav) { var t = tav; await salvaTavolo(); if (tav !== t) return; }
    var T = romana ? centQuote() : cent(totale()), x = dati || centesimi(tasto.n); pulisciTasto(); pag = []; if (x && x < T || m.tipo === 'card' && cent(cli.saldo) < T) return finestraPagamento({ m: m, x: x }); if (x > T && m.tipo !== 'contanti') avviso('Importo ridotto a quello da pagare: il resto si dà solo sui contanti.');
    pag = [{ id: m.id, importo: T, ricevuto: m.tipo === 'contanti' && x > T ? x : T }]; try { await paga(); } finally { if (!inviato && !pagando) pag = []; }
  }
  /* ---- scontrino parlante e fattura: si scelgono prima di pagare */
  function chiediCf() {
    if (bloccato(true)) return; finestra('Scontrino parlante', campo('Codice fiscale o partita IVA del cliente', 'cf', doc.cf, 'maxlength="18" autocomplete="off" autocapitalize="characters" placeholder="Anche con il lettore della tessera sanitaria"') + '<p class="nota">Esce stampato sullo scontrino fiscale di questo conto.</p>', [{ t: 'Indietro' }, { t: 'Metti sullo scontrino', c: '', f: function (v) { var c = Fatture.pulisci(val(v, 'cf')); if (!Fatture.cfOk(c)) { avviso('Codice fiscale o partita IVA non validi: controlla i caratteri.', 'errore'); return false; } doc = { cf: c, int: null }; salvaStato(); disConto(); } }]);
  }
  function chiediFattura() { if (bloccato(true)) return; if (Rete.giu()) return avviso('Senza rete la fattura non si può fare: emetti lo scontrino e falla dopo da Movimenti.', 'errore'); Fatture.scegli('Fattura: cerca il cliente', conFattura); }
  function conFattura(k) { doc = { cf: '', int: k }; salvaStato(); disConto(); avviso('Adesso scegli il pagamento: esce la fattura al posto dello scontrino.'); }
  /* Quello che accompagna la vendita: codice fiscale, fattura, conto non fiscale che si sta fiscalizzando */
  function extraVendita(par) {
    var e = {}; if (doc.int) e.fattura = doc.int.id; else if (doc.cf) e.cf = doc.cf;
    if (ripreso) { e.nf = ripreso.id; if (ripreso.versione) e.nf_versione = ripreso.versione; if (divisione && divisione.resta.length) e.nf_resta = { dati: { righe: divisione.resta, sconto: sconto, cli: divisione.cli }, totale: divisione.totResta, voci: vociConto(divisione.resta) }; else if (romana && romana.pagate + romana.ora < romana.n) e.nf_resta = { dati: { righe: righe, sconto: sconto, cli: cli, romana: { n: romana.n, pagate: romana.pagate + romana.ora } }, totale: (cent(totale()) - Math.round(cent(totale()) * (romana.pagate + romana.ora) / romana.n)) / 100, sconto: valSconto() }; }
    return Object.keys(e).length ? e : null;
  }
  /* ---- conto non fiscale: chiude il tavolo o la vendita, si fiscalizza dopo da Movimenti */
  function vociConto(l) { return l.map(function (r) { return { qta: r.qta, nome: r.nome, prezzo: r.prezzo, dett: r.v.map(function (id) { return variante(id).nome; }).concat(r.nota || []).filter(Boolean).join(', ') }; }); }
  async function contoFinale() {
    if (bloccato() || !righe.length || !puo('incassa')) return; if (romana) return avviso('Togli prima la divisione alla romana.', 'errore'); if (!(totale() > 0)) return avviso('Il totale deve essere maggiore di zero.', 'errore'); if (tav && daInviare().length) { await inviaComanda(); if (!tav) return; } if (tav) { var t0 = tav; await salvaTavolo(); if (tav !== t0) return; } var t = tav;
    if (!await chiedi(ripreso ? 'Rimettere il conto n. ' + ripreso.numero + ' tra quelli da fiscalizzare?' : t ? 'Chiudere il tavolo ' + nomiTavolo(t) + ' come conto?' : 'Chiudere come conto?', 'Stampa un conto NON fiscale da ' + eur(totale()) + (t ? ' e libera il tavolo' : '') + '. Non è un incasso: resta in Movimenti, Conti, finché non emetti lo scontrino o la fattura.', ripreso ? 'Salva e stampa' : 'Chiudi come conto')) return;
    var x = { id: ripreso ? ripreso.id : idConto, salvataggio: nuovoId(), versione: ripreso ? ripreso.versione : null, totale: totale(), sconto: valSconto(), cliente: cli ? cli.nome + ' ' + cli.cognome : '', dati: { righe: righe, sconto: sconto, cli: cli, log: t ? t.log : [] }, voci: vociConto(righe), creato_il: new Date().toISOString(), operatore_nome: io.nome, tavolo: t ? nomiTavolo(t) : ripreso ? ripreso.tavolo : null, sala: t ? t.sala : ripreso ? ripreso.sala : null, coperti: t ? t.coperti : ripreso ? ripreso.coperti : null, numero: ripreso ? ripreso.numero : null }, n = null; if (t) { x.tconto = t.id; x.tversione = t.versione; } x = JSON.parse(JSON.stringify(x));
    if (!Rete.giu()) try { n = await rpc('conto_nf_salva', { p: x }); } catch (e) { if (!isRete(e) || !await Rete.caduta()) throw e; }
    if (n) { Rete.nfTogli(n.id); Rete.tieni('nfc', Rete.preso('nfc').concat(n)); if (t) Rete.notaTavolo({ id: t.id, chiuso: true }); Copia.presto(); }
    else { if (t) { var s = statoPieno(t); s.chiuso = true; s.dati = { righe: [] }; s.totale = 0; s.firme.push(x.salvataggio); await Rete.chiedi('salva', s); } n = await Rete.nfMetti(x); }
    var gc = t || ripreso ? [] : asp ? comande({ righe: cambiAsp() }, ctxAsp(asp, 'VARIAZIONE')) : comande({ righe: vociAsp() }, { dicitura: 'CONTO', tavolo: 'N. ' + n.numero, operatore: [n.cliente, n.operatore_nome].filter(Boolean).join(' - '), creato_il: n.creato_il }); nuovo(); avviso('Conto n. ' + n.numero + ' chiuso: è in Movimenti'); stampaNf(n, false);
    gc.forEach(function (g) { EscPos.stampa(g.byte, EscPos.conStampante(g.st)).catch(function (e) { avviso('Comanda ' + g.st.nome + ' NON stampata: ' + e.message, 'errore'); }); }); if (t) Sala.apri(); if (io.operatore && imp.operatore_richiedi === 'conto') blocca();
  }
  async function stampaNf(n, copia) { var s = EscPos.contoNf(n, imp, copia); if (!await EscPos.pronto()) return finestra('Conto n. ' + n.numero, '<p class="prova">' + esc(EscPos.manca()) + '.</p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Chiudi' }, { t: 'Stampa dal browser', c: '', f: function () { window.print(); return false; } }]); try { await EscPos.documento(s, imp); avviso('Conto n. ' + n.numero + ' stampato'); } catch (e) { avviso('Conto non stampato: ' + e.message + '. Ristampalo da Movimenti.', 'errore'); } }
  function preconti() { var s = Rete.preso('sala'); return s ? s.conti.filter(function (k) { return k.preconto_il; }).map(function (k) { return { preconto: true, voci: [], nome: nomiTavolo({ nome: nomeDi(k.tavolo_id), collegati: k.dati.collegati }), creato_il: k.preconto_il, totale: k.totale }; }) : []; }
  function rigaNf(c, i) { return '<button class="scelta" data-i="' + i + '"><span><b>' + (c.preconto ? 'Preconto · Tavolo ' + esc(c.nome) : 'Conto n. ' + esc(c.numero) + (c.tavolo ? ' · Tavolo ' + esc(c.tavolo) : '') + (c.cliente ? ' · ' + esc(c.cliente) : '')) + '</b><small>' + dataOra(c.creato_il) + (c.preconto ? ' · tavolo ancora aperto' : ' · <b class="daFare">DA FISCALIZZARE</b>') + (c.qui ? ' · da inviare' : '') + (c.dati && c.dati.romana ? ' · ' + c.dati.romana.pagate + ' quote su ' + c.dati.romana.n + ' pagate' : '') + '</small></span><b>' + eur(c.totale) + '</b></button>'; }
  function apriNf(n) {
    var az = [{ t: 'Chiudi' }, { t: 'Ristampa', f: async function () { await stampaNf(n, true); return false; } }]; if (puo('annulla', false) && !n.qui && !Rete.giu()) az.push({ t: 'Annulla conto', c: 'rosso', f: function () { setTimeout(function () { annullaNf(n); }, 0); } });
    az.push({ t: 'Riprendi e fiscalizza', c: 'verde', f: function () { return riprendiNf(n); } }); finestra('Conto n. ' + n.numero, '<p class="prova">Non fiscale. Riprendilo per emettere scontrino o fattura, anche cambiando i prodotti o dividendolo.</p><pre class="ricevuta">' + esc(EscPos.contoNf(n, imp, true).testo) + '</pre>', az);
  }
  function annullaNf(n) { finestra('Annullare il conto n. ' + n.numero + '?', '<p>Non si potrà più fiscalizzare. Resta visibile in Admin, Conti, con il motivo.</p>' + campo('Motivo', 'motivo', '', 'maxlength="200"'), [{ t: 'Indietro' }, { t: 'Annulla conto', c: 'rosso', f: async function (v) { var m = val(v, 'motivo').trim(); if (!m) { avviso('Scrivi il motivo dell’annullo.', 'errore'); return false; } await rpc('conto_nf_annulla', { p_id: n.id, p_motivo: m }); Rete.nfTogli(n.id); avviso('Conto annullato'); } }]); }
  function riprendiNf(n) {
    if (bloccato()) return false; if (tav || righe.length) { avviso('Prima chiudi, paga o sospendi il conto aperto.', 'errore'); return false; } var d = JSON.parse(JSON.stringify(n.dati)); nuovo(); righe = d.righe; righe.forEach(function (r) { delete r.t; delete r.inv; }); sconto = d.sconto || null; cli = d.cli || null; if (d.romana) romana = { n: d.romana.n, pagate: d.romana.pagate, ora: 1 };
    ripreso = { id: n.id, numero: n.numero, versione: n.versione || null, tavolo: n.tavolo, sala: n.sala, coperti: n.coperti }; if (!romana) allinea(); Sala.chiudi(); memorizza(); disConto(); if (!romana && cent(totale()) !== cent(n.totale)) avviso('Da allora i prezzi in archivio sono cambiati: il totale era ' + eur(n.totale) + '.', 'errore');
  }
  function conferma() { if (!inviato && !puo('incassa')) return; if (inviato) return conBlocco($('#ok'), paga); conBlocco($('#ok'), async function () { if (tav) await salvaTavolo(); pag = []; finestraPagamento(); }); }
  /* ---- pagamento: uno o piu' metodi, con resto sui contanti. Importi in centesimi */
  function cent(x) { return Math.round(Number(x) * 100); }
  function metodiMiei() { return metodi.filter(function (m) { return (m.tipo !== 'non_riscosso' && m.tipo !== 'sconto') || puo('non_riscosso', false); }); }
  /* Quote alla romana, in centesimi: stesso arrotondamento del database, quindi la somma torna sempre */
  function centQuote() { var T = cent(totale()), p = romana.pagate; return Math.round(T * (p + romana.ora) / romana.n) - Math.round(T * p / romana.n); }
  function nomeQuote() { var a = romana.pagate + 1, z = romana.pagate + romana.ora; return (a === z ? 'Quota ' + a : 'Quote ' + a + '-' + z) + ' di ' + romana.n; }
  function finestraPagamento(avvio) {
    var T = romana ? centQuote() : cent(totale()), dig = 0, bs = '', metodi = metodiMiei(), quotaDi = romana || divisione ? 0 : unico || (tav && tav.coperti) || 0, cash = metodi.filter(function (m) { return m.tipo === 'contanti'; })[0];
    if (!metodi.length) return avviso('Nessun pagamento attivo: creali in Archivi → Pagamenti.', 'errore');
    var v = finestra(romana ? 'Pagamento, ' + nomeQuote().toLowerCase() : 'Pagamento', '<div class="pagG"><div id="pRie"></div><div><div class="visore" id="pVis"></div><div class="tasti" id="pTas">' + CIFRE().map(function (k) { return '<button type="button">' + k + '</button>'; }).join('') + '</div>' + (cash ? '<div class="banconote" id="pBan">' + [5, 10, 20, 50, 100].map(function (x) { return '<button type="button" data-b="' + x + '">' + x + ' €</button>'; }).join('') + '</div>' : '') + '</div><div class="metodi" id="pMet">' + metodi.map(function (m) { return '<button type="button" data-m="' + m.id + '" style="background:' + esc(m.colore) + ';color:' + testoSu(m.colore) + ';' + Temi.vari(m.colore) + '">' + esc(m.nome) + '</button>'; }).join('') + '</div></div>',
      [{ t: 'Indietro' }, { t: doc.int ? 'Emetti fattura' : fiscaleSi() ? 'Emetti scontrino' : 'Conferma e stampa', c: 'verde grande', f: paga }], 'pagamento');
    aggiornaPag = dis; v.allaChiusura = function () { aggiornaPag = null; if (inviato) return; pag = []; unico = 0; if (divisione) { righe = divisione.tutte; divisione = null; salvaStato(); disConto(); } };
    function messo() { return pag.reduce(function (t, p) { return t + p.importo; }, 0); }
    function trovaM(id) { return metodi.filter(function (m) { return m.id === id; })[0]; }
    function dis() {
      var resta = T - messo(), resto = pag.reduce(function (t, p) { return t + p.ricevuto - p.importo; }, 0);
      $('#pRie', v).innerHTML = '<div class="tot"><span>Totale</span><b>' + eur(T / 100) + '</b></div>' + (cli ? '<p class="nota">' + esc(cli.nome + ' ' + cli.cognome) + ' · saldo card ' + eur(cli.saldo) + '</p>' : '') +
        pag.map(function (p, i) { return '<div class="voceP"><span>' + esc(trovaM(p.id).nome) + '</span><b>' + eur(p.ricevuto / 100) + '</b><button type="button" data-t="' + i + '" aria-label="Togli ' + esc(trovaM(p.id).nome) + '">×</button></div>'; }).join('') +
        (resta > 0 ? '<div class="tot resta"><span>Da pagare</span><b>' + eur(resta / 100) + '</b></div>' + (quotaDi > 1 ? '<button type="button" class="btn piccolo chiaro quota" data-q="' + Math.min(resta, Math.ceil(T / quotaDi)) + '">Una quota di ' + quotaDi + ': ' + eur(Math.min(resta, Math.ceil(T / quotaDi)) / 100) + '</button>' : '') + '<p class="nota">Tocca il pagamento per saldare tutto, oppure scrivi prima un importo.</p>' : '<div class="tot bene"><span>' + (resto ? 'Resto' : 'Pagato') + '</span><b>' + (resto ? eur(resto / 100) : '✓') + '</b></div>');
      if (!dig && !/,$/.test(bs)) bs = ''; $('#pVis', v).textContent = bs ? scritto(bs) + ' €' : eur((dig || Math.max(resta, 0)) / 100); $('#pVis', v).classList.toggle('grigio', !dig);
      var ok = $$('.azioni .btn', v)[1]; ok.disabled = resta !== 0; $$('#pMet button, #pBan button', v).forEach(function (b) { b.disabled = resta <= 0; });
    }
    function metti(m, scritto) {
      var resta = T - messo(); if (resta <= 0) return;
      if (m.tipo === 'card' && Rete.giu()) return avviso('Senza rete non si può usare la card: il saldo sta nel cloud. Scegli un altro pagamento.', 'errore');
      if ((m.tipo === 'card' || m.chiede_cliente) && !cli) { var d0 = dig; cercaCliente(function () { dig = d0; metti(m, scritto); }); return; }
      var x = scritto || dig || resta, p = { id: m.id, importo: Math.min(x, resta), ricevuto: 0 };
      if (m.tipo === 'card') { var disp = cent(cli.saldo) - pag.reduce(function (t, y) { return t + (trovaM(y.id).tipo === 'card' ? y.importo : 0); }, 0); if (disp <= 0) { avviso('Il saldo della card è finito.', 'errore'); return; } if (disp < p.importo) { p.importo = disp; avviso('Saldo card insufficiente: usati ' + eur(disp / 100) + ', scegli come pagare il resto.', 'errore'); } }
      else if (m.tipo !== 'contanti' && x > resta) avviso('Importo ridotto a quello da pagare: il resto si dà solo sui contanti.');
      p.ricevuto = m.tipo === 'contanti' ? x : p.importo; dig = 0; bs = '';
      var u = pag.filter(function (y) { return y.id === m.id; })[0]; if (u) { u.importo += p.importo; u.ricevuto += p.ricevuto; } else pag.push(p); dis();
    }
    v.onclick = function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.m) metti(trovaM(b.dataset.m)); else if (b.dataset.b) metti(cash, Number(b.dataset.b) * 100); else if (b.dataset.t) { pag.splice(b.dataset.t, 1); dis(); } else if (b.dataset.q) { dig = Number(b.dataset.q); bs = ''; dis(); }
      else if (b.parentNode.id === 'pTas') { bs = batti(bs, b.textContent); dig = Math.min(9999900, centesimi(bs)); dis(); }
    };
    dis(); if (avvio) metti(avvio.m, avvio.x);
  }
  function conCard() { return pag.some(function (p) { var m = metodi.filter(function (x) { return x.id === p.id; })[0]; return m && m.tipo === 'card'; }); }
  async function paga() {
    if (pagando) return; pagando = true; var dubbio = inviato; try { await Rete.controlla(); } catch (e) { /* lo dice la richiesta */ }
    if (Rete.giu() && conCard()) { pagando = false; avviso(dubbio ? 'Senza rete non posso sapere se il pagamento con la card è passato: premi “Verifica pagamento” quando torna.' : 'Senza rete non si può usare la card: togli quel pagamento e scegline un altro.', 'errore'); return false; }
    if (doc.int && Rete.giu()) { pagando = false; avviso('Senza rete la fattura non si può fare. Togli il cliente ed emetti lo scontrino: la fattura la fai dopo, da Movimenti.', 'errore'); return false; }
    inviato = true; memorizza(); var ripr = ripreso, conFat = !!doc.int, qui = null, fuori = false, c, rom = romana, nuove = rom && rom.pagate ? [] : tav ? daInviare() : asp ? (divisione ? [] : cambiAsp()) : rom ? righe.map(function (r) { return vociRiga(r, r.qta); }) : null, eraTav = tav, eraA = asp, div = divisione;
    try {
      var par = { p_conto: idConto, p_cliente: cli ? cli.id : null, p_righe: righe.map(function (r) { return { prodotto_id: r.p, qta: r.qta, prezzo: r.base, prezzo_mano: r.man ? r.base : undefined, varianti: r.v, nota: r.nota }; }), p_sconto: valSconto(), p_pagamenti: pag.map(function (p) { return { id: p.id, importo: p.importo / 100, ricevuto: p.ricevuto / 100 }; }) };
      if (tav) { par.p_tconto = tav.id; par.p_versione = tav.versione; par.p_resta = divisione ? Object.assign({ righe: divisione.resta, sconto: sconto, cli: divisione.cli, storni: [] }, extra()) : null; par.p_totale_resta = divisione ? divisione.totResta : romana ? (cent(totale()) - Math.round(cent(totale()) * (romana.pagate + romana.ora) / romana.n)) / 100 : 0; }
      var ext = extraVendita(par); if (ext) par.p_extra = ext;
      if (romana) par.p_quota = { n: romana.n, da: romana.pagate + 1, a: romana.pagate + romana.ora };
      if (!conCard() && !conFat) try { qui = Rete.calcola(par, { prod: prod, cate: cate, vari: vari, aliq: aliq, metodi: metodi, imp: imp }, { id: io.operatore && io.operatore.id, nome: io.nome, cliente: cli ? cli.nome + ' ' + cli.cognome : '', tavolo: tav ? tav.nome : ripr && ripr.tavolo, sala: tav ? tav.sala : ripr && ripr.sala }); if (ext) { if (ext.cf) qui.p.cf = qui.c.cf = ext.cf; if (ext.nf) { qui.p.nf = ext.nf; qui.p.nf_resta = ext.nf_resta; qui.c.conto_nf = ripr.numero; } } if (tav && !divisione && !(romana && romana.pagate + romana.ora < romana.n)) { qui.p.coperti = qui.c.coperti = tav.coperti; qui.p.comande_log = qui.c.comande_log = tav.log; } } catch (x) { if (Rete.giu()) { inviato = dubbio; pagando = false; memorizza(); disConto(); throw x; } }
      if (!Rete.giu()) try {
        c = await Promise.race([rpc(tav ? 'cassa_paga_tavolo' : 'cassa_paga', par), new Promise(function (x, no) { setTimeout(function () { no(new Error('timeout')); }, conCard() || conFat ? 20000 : 8000); })]); c.qui = qui;
      } catch (e) { if (!qui || e.code && !isRete(e) || !await Rete.caduta()) throw e; dubbio = true; }
      if (!c) {                                          // senza rete: stesso codice, quindi se il primo invio era arrivato non raddoppia
        var via = null; fuori = true;
        try {
          via = await Rete.aggiungi(qui, !!tav); c = via.c;
          if (tav) {                                     // prima si toglie dal tavolo, poi esce lo scontrino: due dispositivi non possono incassare lo stesso conto
            var parte = !!divisione || !!romana && romana.pagate + romana.ora < romana.n, x = statoPieno(tav); x.firme.push(idConto); x.preconto = false;
            if (divisione) { x.dati = Object.assign({ righe: divisione.resta, sconto: sconto, cli: divisione.cli, storni: [] }, extra()); x.totale = divisione.totResta; } else if (parte) { x.dati.romana = { n: romana.n, pagate: romana.pagate + romana.ora }; x.totale = par.p_totale_resta; } else { x.chiuso = true; x.dati = { righe: [] }; x.totale = 0; }
            tav.vl = (await Rete.chiedi('salva', x)).vl; c.tavolo_versione = parte ? tav.versione || -1 : null; via.occupato = false;
          }
        } catch (e) {
          if (via) await Rete.togli(via); inviato = dubbio; pagando = false; memorizza(); disConto(); if (cambiatoAltrove(e)) { inviato = false; $$('.velo').forEach(function (f) { if (f.chiudi) f.chiudi(); }); sporco = false; await ricaricaTavolo(false); } throw e;
        }
      }
    } catch (e) {
      if (!pagando) throw e;
      pagando = false;
      if (isRete(e) || !e.code) { disConto(); avviso('Connessione caduta: non so se il pagamento è passato. Premi “Verifica pagamento”, non verrà scalato due volte.', 'errore'); return; }
      inviato = false; memorizza();                       // rifiutato dal cloud: nulla e' stato scalato
      if (cli) { try { var a = await rpc('staff_cerca_clienti', { p_testo: String(cli.codice) }); if (a[0] && a[0].id === cli.id) cli.saldo = Number(a[0].saldo); } catch (x) { /* resta il vecchio */ } }
      disConto(); if (aggiornaPag) aggiornaPag(); throw e;
    }
    pagando = false; var sc0 = sconto, ri0 = righe; nuovo(); if (ripr && !fuori && !(par.p_extra && par.p_extra.nf_resta)) Rete.nfTogli(ripr.id);
    function ancora() { if (ripr) { ripreso = Object.assign({}, ripr, { versione: fuori ? null : c.nf_versione || null }); salvaStato(); disConto(); } }
    if (rom && rom.pagate + rom.ora < rom.n && (!eraTav || c.tavolo_versione)) { righe = ri0; sconto = sc0; romana = { n: rom.n, pagate: rom.pagate + rom.ora, ora: 1 }; if (eraTav) { tav = eraTav; tav.versione = c.tavolo_versione; tav.att = null; } salvaStato(); disConto(); ancora(); }
    if (div && !eraTav) { righe = div.resta; sconto = sc0; cli = div.cli; salvaStato(); disConto(); if (div.resta.length) ancora(); }
    if (eraTav && div && c.tavolo_versione) { tav = eraTav; tav.versione = c.tavolo_versione; tav.preconto = false; tav.att = null; tav.storni = []; righe = div.resta; sconto = sc0; cli = div.cli; salvaStato(); disConto(); }
    if (eraTav) { if (fuori) { if (tav && tav.versione === -1) { tav.versione = null; salvaStato(); } } else if (!tav) Rete.notaTavolo({ id: eraTav.id, chiuso: true }); else Rete.notaTavolo(Object.assign(tavoloQui(), { versione: tav.versione })); }
    if (!fuori) { Copia.metti('conti', c); Copia.presto(); }
    esito(c, nuove, eraTav, eraA);
  }
  /* Fogli pronti per ogni centro di produzione. o = intestazione; senza, quella del conto c */
  function amb() { return { imp: imp, stam: stam, cate: cate, prod: prod }; }
  function comande(c, o, copia) { return Comande.prepara(Object.assign({}, o || c.ctx || { dicitura: c.tavolo ? 'TAVOLO' : 'CONTO', tavolo: c.tavolo || (c.numero ? 'N. ' + c.numero : ''), sala: [c.sala, c.tavolo ? 'conto n. ' + c.numero : ''].filter(Boolean).join(' - '), operatore: [c.cliente, c.operatore].filter(Boolean).join(' - '), creato_il: c.creato_il }, { copia: !!copia }), c.righe, amb()); }
  function ctxTav(t, d) { return { dicitura: 'TAVOLO', tavolo: nomiTavolo(t), sala: t.sala, coperti: t.coperti, comanda: (t.log || []).filter(function (x) { return x.tipo === 'comanda'; }).length + 1, operatore: io.nome, creato_il: d || new Date(), turno: t.turno }; }
  /* ---- scontrino FISCALE: lo stato sta nel cloud, quindi non puo' uscire due volte */
  function esitiInSospeso() { try { return JSON.parse(leggiLocale('renko_fiscale_esiti') || '[]'); } catch (e) { return []; } }
  async function registraEsito(c, r) {
    var loc = Rete.trova(c.id); if (loc && await Rete.attendi(loc)) { await numeraQui(r, loc.p.fiscale_rif); await Rete.esito(loc, r); c.fiscale = r.esito; c.fiscale_rif = r.rif || ''; c.fiscale_msg = r.messaggio || ''; return; }
    var p = { p_conto: c.id, p_esito: r.esito, p_rif: r.rif || '', p_msg: r.messaggio || '' };
    var fn = c.ricarica ? 'ricarica_fiscale_esito' : 'fiscale_esito'; try { c.fiscale = await rpc(fn, p); c.fiscale_rif = p.p_rif; c.fiscale_msg = p.p_msg; if (c.fiscale === 'emesso') await rileggiNumero(c); Copia.presto(); }
    catch (e) { if (e.code && !isRete(e)) throw e; if (Rete.giu()) { await numeraQui(r, ''); p.p_rif = r.rif || ''; } salvaLocale('renko_fiscale_esiti', JSON.stringify(esitiInSospeso().concat({ fn: fn, p: p }))); c.fiscale = p.p_esito; c.fiscale_rif = p.p_rif; c.fiscale_msg = p.p_msg; }
  }
  /* Numero dello scontrino: chiusura e progressivo. Con la rete lo completa il database, senza lo si completa qui */
  async function rileggiNumero(c) { try { var y = await rpc(c.ricarica ? 'staff_ricarica' : 'staff_conto', { p_conto: c.id }), d = y.documento || {}; Copia.metti(c.ricarica ? 'ricariche' : 'conti', y); c.fiscale_rif = y.fiscale_rif; c.documento = d; Rete.leggiNumeri(); } catch (e) { /* il numero si vede comunque in Ultimi conti */ } }
  async function numeraQui(r, prima) { try { if (r.esito === 'emesso') r.rif = await Rete.numera(r.rif, imp.fiscale_id); else if (r.esito === 'errore' && prima) await Rete.liberaNumero(prima, imp.fiscale_id); } catch (e) { /* resta il numero dato dalla fiscale */ } }
  async function inviaEsiti() { var l = esitiInSospeso(); while (l.length) { try { await rpc(l[0].fn || 'fiscale_esito', l[0].fn ? l[0].p : l[0]); } catch (e) { if (isRete(e) || !e.code) return; } l.shift(); salvaLocale('renko_fiscale_esiti', JSON.stringify(l)); } }
  setInterval(function () { if (esitiInSospeso().length) inviaEsiti(); }, 15000);
  async function emetti(v, c) {
    if (!window.CassaBridge || !window.CassaBridge.fiscale) { c.fiscale_msg = window.CassaBridge ? 'Aggiorna l’app: questa versione non stampa sulla fiscale' : 'La fiscale stampa solo dall’app Renko Card Cassa'; return mostraFiscale(v, c); }
    if (Rete.trova(c.id)) return emettiQui(v, c);
    var l; try { l = await rpc(c.ricarica ? 'ricarica_fiscale_inizia' : 'fiscale_inizia', { p_conto: c.id }); } catch (e) { if (isRete(e) && c.qui && c.qui.p && await Rete.caduta()) { await Rete.aggiungi(c.qui); return emettiQui(v, c); } try { var x = await rpc(c.ricarica ? 'staff_ricarica' : 'staff_conto', { p_conto: c.id }); c.fiscale = x.fiscale; c.fiscale_rif = x.fiscale_rif; } catch (y) { /* resta lo stato noto */ } c.fiscale_msg = traduci(e); return mostraFiscale(v, c); }
    $('#st', v).className = 'prova'; $('#st', v).hidden = false; $('#st', v).textContent = 'Scontrino fiscale in corso… non spegnere e non chiudere.';
    l.azione = 'scontrino'; var r = await EscPos.fiscale(l); await registraEsito(c, r); mostraFiscale(v, c);
  }
  /* Senza rete il lavoro per la fiscale si prepara qui, con gli stessi dati che usa il cloud */
  async function emettiQui(v, c) {
    var x = Rete.trova(c.id); if (!x || !await Rete.attendi(x)) return emetti(v, c); var l = Rete.lavoro(x, imp, aliq, metodi);
    if (l.errore) { await registraEsito(c, { esito: 'errore', messaggio: l.errore }); return mostraFiscale(v, c); }
    $('#st', v).className = 'prova'; $('#st', v).hidden = false; $('#st', v).textContent = 'Scontrino fiscale in corso… non spegnere e non chiudere.'; x.occupato = true; x.p.fiscale = 'in_corso';
    try { await Rete.segna(); var r = await EscPos.fiscale(l); await numeraQui(r, ''); await Rete.esito(x, r); c.fiscale = r.esito; c.fiscale_rif = r.rif || ''; c.fiscale_msg = r.messaggio || ''; } finally { x.occupato = false; } mostraFiscale(v, c);
  }
  function mostraFiscale(v, c) {
    var st = $('#st', v), b = [], t = c.fiscale_msg || ''; st.hidden = false;
    if (!document.body.contains(v) && c.fiscale !== 'emesso') avviso((c.ricarica ? 'Ricarica di ' + c.cliente + ': scontrino fiscale da controllare in Carica credito, Ultime ricariche.' : 'Conto n. ' + c.numero + ': scontrino fiscale da controllare in Movimenti.'), 'errore'); if (c.fiscale !== 'emesso' && document.hidden) avvisoTablet('Scontrino fiscale da controllare', (c.ricarica ? 'Ricarica di ' + c.cliente : 'Conto n. ' + c.numero) + (t ? ': ' + t : ''));
    if (c.fiscale === 'emesso') { st.className = 'prova bene'; st.textContent = t ? t + (docN(c.fiscale_rif) ? '. ' + docN(c.fiscale_rif) : '') : 'Scontrino fiscale emesso' + (c.fiscale_rif ? ': ' + c.fiscale_rif : '') + '.'; if (/^Inviato senza conferma/.test(t) && puo('annulla', false)) b.push(['Non è uscito', no]); }
    else if (c.fiscale === 'incerto' || c.fiscale === 'in_corso') { st.className = 'prova ko'; st.textContent = (t || 'Non so se lo scontrino fiscale è uscito. Guarda la fiscale') + '.'; b.push(['È uscito', function () { return registraEsito(c, { esito: 'emesso', messaggio: 'Confermato dall’operatore' }); }], ['Non è uscito', no]); }
    else { st.className = 'prova ko'; st.textContent = 'Scontrino fiscale NON emesso' + (t ? ': ' + t : '') + '.'; b.push(['Emetti scontrino fiscale', function () { return emetti(v, c); }]); }
    if (c.fiscale !== 'emesso' && ['annullato', 'annullata'].indexOf(c.stato) >= 0) b = [];
    async function no() { if (!await chiedi('Lo scontrino non è uscito?', 'Controlla bene la carta e il giornale della fiscale: dopo la conferma potrai emetterlo di nuovo.', 'Non è uscito', true)) return; await registraEsito(c, { esito: 'errore', messaggio: 'Non uscito, confermato dall’operatore' }); }
    var d = document.createElement('div'); d.className = 'azioniFiscale'; b.forEach(function (x) { var k = document.createElement('button'); k.className = 'btn piccolo'; k.textContent = x[0]; k.onclick = function () { conBlocco(k, async function () { await x[1](); mostraFiscale(v, c); }); }; d.appendChild(k); }); if (b.length) st.appendChild(d);
  }
  function testaEsito(c) {
    return (c.romana ? '<p><b>' + esc(c.romana) + '</b></p>' : '') + (Number(c.resto) ? '<div class="resto"><span>Resto da dare</span><b>' + eur(c.resto) + '</b></div>' : '') + '<p>' + c.pagamenti.map(function (p) { return esc(p.nome) + ' ' + eur(p.ricevuto); }).join(' · ') + (c.cliente ? '<br>' + esc(c.cliente) + (c.saldo_dopo !== null ? ' · restano <b>' + eur(c.saldo_dopo) + '</b> sulla card' : '') : '') + '</p>';
  }
  function esito(c, nuove, eraTav, eraAsp) {
    function dopo(v) {
      var u = $$('.azioni .btn', v).slice(-1)[0]; if (romana) u.textContent = 'Quota successiva'; else if (eraTav) u.textContent = tav ? 'Continua con il tavolo' : 'Torna alla sala'; else if (righe.length) u.textContent = 'Continua con il conto';
      v.allaChiusura = function () { if (tav || righe.length) return; if (eraTav) Sala.apri(); if (io.operatore && imp.operatore_richiedi === 'conto') blocca(); };
    }
    if (nuove && nuove.length) c.comandeNuove = comande({ righe: nuove }, eraTav ? ctxTav(eraTav) : eraAsp ? ctxAsp(eraAsp, 'VARIAZIONE') : null); if (eraAsp && (righe.length || romana) && asp) { asp.zitto = true; salvaStato(); }
    if (c.tipo_doc === 'fattura' && c.fattura) {
      var cF = c.gia_registrato || c.conto_nf ? [] : nuove ? c.comandeNuove || [] : comande(c), z = finestra('Pagato: ' + eur(c.totale), testaEsito(c) + '<p class="prova bene" id="fatT">Fattura n. ' + esc(c.fattura.numero) + ' fatta. ' + (c.fattura.stato === 'da_inviare' ? 'È ancora da inviare a SDI.' : 'Parte da sola verso SDI.') + '</p><p id="st" class="prova" hidden></p><div id="stc"></div>', [{ t: 'Apri fattura', f: function () { return Fatture.apri(c.fattura.id, function () { Copia.presto(); }).then(function () { return false; }); } }, { t: 'Stampa copia', f: async function () { await Fatture.stampaCopia(await rpc('fattura_leggi', { p_id: c.fattura.id })); avviso('Copia stampata'); return false; } }].concat(c.fattura.stato === 'da_inviare' ? [{ t: 'Invia a SDI', f: async function () { await rpc('fattura_azione', { p_id: c.fattura.id, p_azione: 'invia' }); $('#fatT', z).textContent = 'Fattura n. ' + c.fattura.numero + (Fatture.haPec() ? ': invio in corso.' : ': parte dal dispositivo che ha la PEC impostata.'); $$('.azioni .btn', z)[2].hidden = true; Fatture.parti(); return false; } }] : []).concat({ t: 'Nuovo conto', c: 'verde' }), 'larga');
      dopo(z); stampaComande(z, cF); Fatture.parti(); return;
    }
    if (c.conto_nf && !nuove) nuove = [];
    if (c.fiscale && c.fiscale !== 'no') {
      var cf = c.gia_registrato ? [] : nuove ? c.comandeNuove || [] : comande(c), w = finestra('Pagato: ' + eur(c.totale), testaEsito(c) + (c.gia_registrato && comande(c).length ? '<p class="prova">Pagamento già registrato prima: controlla se le comande sono uscite.</p>' : '') + '<p id="st" class="prova" hidden></p><div id="stc"></div>', [{ t: 'Ristampa comande', f: async function () { await stampaComande(w, comande(c, eraAsp && ctxAsp(eraAsp), true)); return false; } }, { t: 'Nuovo conto', c: 'verde' }]);
      dopo(w); if (!comande(c).length || c.romana) $('.azioni .btn', w).hidden = true; stampaComande(w, cf);
      if (c.fiscale === 'da_emettere') emetti(w, c).catch(function (e) { c.fiscale_msg = traduci(e); mostraFiscale(w, c); }); else mostraFiscale(w, c); return;
    }
    var s = EscPos.conto(c, imp, false), co = c.gia_registrato ? [] : nuove ? c.comandeNuove || [] : comande(c), v = finestra('Pagato: ' + eur(c.totale), testaEsito(c) + (c.gia_registrato && comande(c).length ? '<p class="prova">Pagamento già registrato prima: controlla se le comande sono uscite.</p>' : '') + '<p id="st" class="prova">Stampa in corso…</p><div id="stc"></div><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Ristampa comande', f: async function () { await stampaComande(v, comande(c, eraAsp && ctxAsp(eraAsp), true)); return false; } }, { t: 'Ristampa', f: async function () { await stampa(v, EscPos.conto(c, imp, true), 1); return false; } }, { t: 'Nuovo conto', c: 'verde' }]);
    dopo(v); if (!comande(c).length || c.romana) $('.azioni .btn', v).hidden = true;
    stampaComande(v, co); stampa(v, s, Number(imp.stampante_copie) || 1);
  }
  async function stampaComande(v, l) {
    var d = $('#stc', v); d.innerHTML = '';
    for (var i = 0; i < l.length; i++) { var p = document.createElement('p'); p.className = 'prova'; d.appendChild(p); try { await EscPos.stampa(l[i].byte, EscPos.conStampante(l[i].st)); p.textContent = 'Comanda ' + l[i].st.nome + ' stampata.'; } catch (e) { p.classList.add('ko'); p.textContent = 'Comanda ' + l[i].st.nome + ' NON stampata: ' + e.message + '. Avvisa a voce o premi Ristampa comande.'; } }
  }
  async function stampa(v, s, copie) {
    var st = $('#st', v); st.hidden = false; st.textContent = 'Stampa in corso…';
    if (!await EscPos.pronto()) { st.innerHTML = 'Scontrino non stampato. ' + esc(EscPos.manca()) + '. <button class="testo">Stampa dal browser</button>'; $('button', st).onclick = function () { window.print(); }; return; }
    try { for (var i = 0; i < copie; i++) await EscPos.documento(s, imp); st.textContent = 'Scontrino stampato.'; } catch (e) { st.textContent = 'Il pagamento è registrato, ma la stampa non è riuscita: ' + e.message + '. Controlla la stampante e premi Ristampa.'; }
  }
  function daControllare(c) { return (c.stato === 'pagato' || c.stato === 'valida') && ['da_emettere', 'in_corso', 'errore', 'incerto'].indexOf(c.fiscale) >= 0; }
  function rigaDoc(c) { var d = c.fiscale === 'emesso' ? docN(c.fiscale_rif) : '', a = c.annullo_fiscale === 'emesso' ? docN(c.annullo_rif) : ''; return d ? '<br><b class="docN">' + esc(d) + (a ? ', annullato con ' + esc(a.toLowerCase()) : '') + '</b>' : ''; }
  function rigaUltimi(c, i) {
    var r = !!c.ricarica, via = c.stato === 'annullato' || c.stato === 'annullata';
    return '<button class="scelta" data-i="' + i + '"><span><b>' + (r ? 'Ricarica · ' + esc(c.cliente) + ' (' + esc(c.codice) + ')' : 'N. ' + esc(c.numero) + ' · ' + esc(c.cliente || (c.fattura ? 'Fattura n. ' + c.fattura.numero : '—')) + (c.tavolo ? ' · Tavolo ' + esc(c.tavolo) : '')) + '</b><small>' + dataOra(c.creato_il) + (c.qui ? ' · <b class="daFare">DA INVIARE</b>' : '') + (c.cf ? ' · ' + esc(c.cf) : '') + (c.fattura && ['inviata', 'consegnata'].indexOf(c.fattura.stato) < 0 ? ' · <b class="daFare">FATTURA ' + esc(Fatture.STATI[c.fattura.stato][0].toUpperCase()) + '</b>' : '') + (via ? ' · ' + (r ? 'ANNULLATA' : 'ANNULLATO') : '') + (daControllare(c) ? ' · <b class="daFare">SCONTRINO FISCALE DA CONTROLLARE</b>' : annulloDaFare(c) ? ' · <b class="daFare">ANNULLO FISCALE DA STAMPARE</b>' : '') + rigaDoc(c) + '</small></span><b>' + eur(r ? c.importo : c.totale) + '</b></button>';
  }
  /* Gli elenchi si aprono dalla copia sul dispositivo; se dal cloud arriva qualcosa di nuovo si ridisegnano */
  function elencoVivo(titolo, righe, tocco, vuoto, schede) {
    var d = [], prima = null, v = finestra(titolo, (schede || '') + '<p class="aggiorno" id="agg"></p><div id="ult"></div>', [{ t: 'Chiudi' }], 'larga');
    function dis() { d = righe(); var h = d.map(function (c, i) { return c.voci ? rigaNf(c, i) : rigaUltimi(c, i); }).join('') || '<p class="vuoto">' + (Copia.vuota() && !Rete.giu() ? 'Carico i dati la prima volta…' : vuoto) + '</p>'; if (h !== prima) { prima = h; $('#ult', v).innerHTML = h; } }
    function nota(t) { $('#agg', v).textContent = t; } var eta = Copia.quando() ? 'Dati del ' + dataOra(Copia.quando()) : ''; dis();
    if (Rete.giu()) nota('Senza rete. ' + eta); else { nota('Controllo le novità…'); Copia.sincronizza().then(function (ok) { if (!document.body.contains(v)) return; nota(ok ? '' : 'Il cloud non risponde. ' + eta); dis(); }); }
    $('.corpo', v).onclick = function (e) { var m = e.target.closest('[data-mv]'); if (m) { v.chiudi(); return movimenti(m.dataset.mv); } var b = e.target.closest('[data-i]'); if (b) conBlocco(b, function () { return tocco(d[b.dataset.i], v); }); };
  }
  $('#bConti').onclick = function () { movimenti('fiscali'); };
  /* Movimenti fiscali da una parte, conti non fiscali ancora da fiscalizzare dall'altra */
  function movimenti(quale) { if (vietata({ conti: 'conti', fatture: 'fatture' }[quale] || 'movimenti')) return;
    var n = Rete.nfLista().length, sch = '<div class="sezioni" role="tablist">' + [['fiscali', 'Movimenti fiscali'], ['conti', 'Conti e preconti' + (n ? '<i>' + n + '</i>' : '')], ['fatture', 'Fatture']].map(function (x) { return '<button role="tab" data-mv="' + x[0] + '" aria-selected="' + (x[0] === quale) + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (quale === 'fatture') { var f = finestra('Fatture', sch + '<div id="fatL"></div>', [{ t: 'Chiudi' }].concat(window.CassaBridge ? [{ t: 'PEC di questo dispositivo', f: async function () { if (io.ruolo !== 'admin') { avviso('La PEC la imposta un amministratore.', 'errore'); return false; } await Fatture.impostaPec(); return false; } }] : []), 'larga'); $('.sezioni', f).onclick = function (e) { var m = e.target.closest('[data-mv]'); if (m) { f.chiudi(); movimenti(m.dataset.mv); } }; if (Rete.giu()) $('#fatL', f).innerHTML = '<p class="vuoto">Le fatture tornano disponibili con la rete.</p>'; else Fatture.elenco($('#fatL', f)); return; }
    if (quale === 'conti') return elencoVivo('Conti e preconti', function () { return Rete.nfLista().concat(preconti()); }, function (c, v) { v.chiudi(); if (c.preconto) return Sala.apri(); apriNf(c); }, 'Nessun conto da fiscalizzare.', sch);
    elencoVivo('Movimenti fiscali', function () { var q = Rete.conti().map(function (x) { return x.c; }); return q.concat(Copia.ultimi().filter(function (c) { return !Rete.trova(c.id); })); }, function (c, v) {
      if (c.ricarica) { v.chiudi(); return apriRicarica(c.id); } var loc = Rete.trova(c.id); mostraConto(loc ? loc.c : c, v, loc);
    }, 'Ancora nessun movimento.', sch);
  };
  /* Prima quello che c'e' qui, poi la conferma del cloud: se e' cambiato si ridisegna */
  function riguarda(c, w, tab, fn, rifai) {
    if (Rete.giu()) return; rpc(fn, { p_conto: c.id }).then(function (y) { if (!y) return; var vecchio = JSON.stringify(Copia.uno(tab, c.id)); Copia.metti(tab, y); if (JSON.stringify(y) === vecchio || !document.body.contains(w) || $('.attesa', w) || $$('.velo').slice(-1)[0] !== w) return; w.chiudi(); rifai(y); }, function () { /* resta quello salvato */ });
  }
  function mostraConto(c, v, loc) { var w = apriConto(JSON.parse(JSON.stringify(c)), v, loc); if (!loc) riguarda(c, w, 'conti', 'staff_conto', function (y) { apriConto(y, v, null); }); }
  function apriConto(c, v, loc) {
    var s = EscPos.conto(c, imp, true), az = [{ t: 'Chiudi' }, { t: c.fiscale === 'no' ? 'Ristampa' : 'Copia non fiscale', c: '', f: async function () { try { await EscPos.documento(s, imp); avviso('Copia stampata'); } catch (e) { avviso(e.message, 'errore'); } return false; } }];
    if (c.comande_log && c.comande_log.length) az.unshift({ t: 'Registro comande', f: function () { registro('Conto n. ' + c.numero, c.comande_log); return false; } });
    if (c.fattura) az.push({ t: 'Fattura n. ' + c.fattura.numero, c: '', f: async function () { await Fatture.apri(c.fattura.id, function () { Copia.presto(); }); return false; } }); else if (!loc && c.stato === 'pagato' && puo('incassa', false)) az.push({ t: 'Fai fattura', c: '', f: function () { w.chiudi(); Fatture.daConto(c, function () { Copia.presto(); }); } });
    if (loc) az.unshift({ t: 'Ristampa comande', f: async function () { await stampaComande(w, comande(c, null, true)); return false; } });
    else if (puo('annulla', false)) { if (c.stato === 'pagato') az.unshift({ t: 'Annulla conto', c: 'rosso', f: function () { v.chiudi(); setTimeout(function () { annullaConto(c, function () { Copia.presto(); aggiornaCliente(); }); }, 0); } }); else if (annulloDaFare(c)) az.unshift({ t: 'Annullo fiscale', c: 'rosso', f: function () { v.chiudi(); setTimeout(function () { finestraAnnullo(c, Copia.presto); }, 0); } }); }
    var w = finestra('Conto n. ' + c.numero, (loc && loc.errore ? '<p class="prova ko">Il cloud non l’ha accettato: ' + esc(loc.errore) + '. La vendita resta salvata qui e riprovo da solo.</p>' : '') + (c.stato === 'annullato' ? '<p class="prova ko">Annullato' + (c.annullato_motivo ? ': ' + esc(c.annullato_motivo) : '') + (c.annullo_fiscale === 'emesso' ? '. Annullo fiscale emesso' + (c.annullo_rif ? ': ' + esc(c.annullo_rif) : '') : annulloDaFare(c) ? '. L’annullo fiscale NON è ancora stampato' : '') + '.</p>' : '') + '<p id="st" class="prova" hidden></p><div id="stc"></div><pre class="ricevuta">' + esc(s.testo) + '</pre>', az);
    if (c.fiscale !== 'no' && c.stato === 'pagato') mostraFiscale(w, c); return w;
  }
  async function apriRicarica(id) {
    function pronta(c) { if (c.stato === 'valida' && c.fiscale === 'da_emettere') { c.fiscale = 'errore'; c.fiscale_msg = 'non ancora inviato'; } return c; }
    var c = Copia.uno('ricariche', id); if (!c) return esitoCaricoVecchio(pronta(await rpc('staff_ricarica', { p_conto: id }))); riguarda(c, esitoCaricoVecchio(pronta(JSON.parse(JSON.stringify(c)))), 'ricariche', 'staff_ricarica', function (y) { esitoCaricoVecchio(pronta(y)); });
  }
  async function aggiornaCliente() { if (!cli || inviato) return; try { var a = await rpc('staff_cerca_clienti', { p_testo: String(cli.codice) }); if (a[0] && a[0].id === cli.id) scegli(a[0]); } catch (e) { /* il saldo si controlla comunque al pagamento */ } }

  /* ---- conto al tavolo: vive nel cloud e si salva da solo dopo ogni modifica */
  var tSalva = null, inSalva = null, sporco = false;
  function pianifica() { sporco = true; clearTimeout(tSalva); tSalva = setTimeout(function () { salvaTavolo().catch(function (e) { if (e.gestito) return; if (isRete(e) || !e.code) { if (tav) pianifica(); } else avviso(traduci(e), 'errore'); }); }, 900); }
  /* Turno chiamato, registro, tavoli collegati e nota viaggiano insieme al conto */
  function extra() { return { turno: tav.turno, log: tav.log, collegati: tav.collegati, nota: tav.nota }; }
  function foto() { return { p_id: tav.id, p_versione: tav.versione, p_salvataggio: nuovoId(), p_dati: Object.assign({ righe: righe, sconto: sconto, cli: cli, storni: tav.storni, mano: !!tav.mano }, extra()), p_totale: totale(), p_coperti: tav.coperti, p_preconto: !!tav.preconto, p_disp: DISP }; }
  /* Lo stato del tavolo com'e' adesso, nella forma che capisce il cloud */
  function tavoloQui() { var d = Object.assign({ righe: righe, sconto: sconto, cli: cli, storni: tav.storni, mano: !!tav.mano }, extra()); if (romana && romana.pagate) d.romana = { n: romana.n, pagate: romana.pagate }; return { id: tav.id, tavolo_id: tav.tavolo_id, dati: d, totale: romana && romana.pagate ? (cent(totale()) - Math.round(cent(totale()) * romana.pagate / romana.n)) / 100 : totale(), coperti: tav.coperti, aperto_il: tav.aperto_il, preconto_il: tav.preconto ? tav.aperto_il : null }; }
  /* Tutto quello che serve a chi tiene i tavoli senza Internet (questo dispositivo o quello di riferimento) */
  function statoPieno(t) { var x = tav === t ? tavoloQui() : { id: t.id, tavolo_id: t.tavolo_id, dati: { righe: [] }, totale: 0, coperti: 0, aperto_il: t.aperto_il }; x.nome = t.nome; x.sala = t.sala; x.base = t.versione || null; x.vl = t.vl || 0; x.firme = (t.firme || []).concat(t.att ? t.att.p_salvataggio : []); x.preconto = !!t.preconto; x.disp = DISP; x.operatore_nome = io.nome; x.salvataggio = nuovoId(); return x; }
  function cambiatoAltrove(e) { return e.code === 'RC001' || e.code === 'RC002'; }
  async function salvaQui() {
    clearTimeout(tSalva); while (inSalva) { try { await inSalva; } catch (e) { /* riprova sotto */ } } if (!tav) return; var t = tav;
    inSalva = (async function () { do { sporco = false; var x = statoPieno(t), r = await Rete.chiedi('salva', x); t.vl = r.vl; t.att = null; t.firme = []; } while (sporco && tav === t); if (tav === t) salvaStato(); })();
    try { await inSalva; } catch (e) { inSalva = null; if (cambiatoAltrove(e)) { sporco = false; e.gestito = true; if (tav === t) await ricaricaTavolo(false); } else if (tav === t) sporco = true; throw e; } finally { inSalva = null; }
  }
  async function liberaDb(t) {
    for (var g = 0; g < 2; g++) {
      if (Rete.giu()) try { var x = statoPieno(t); x.chiuso = true; x.dati = { righe: [] }; x.totale = 0; await Rete.chiedi('salva', x); return; } catch (e) { if (!e.tornata) throw e; }
      try { await rpc('tavolo_libera', { p_id: t.id, p_versione: t.versione }); return Rete.notaTavolo({ id: t.id, chiuso: true }); } catch (e) { if (!isRete(e) || !await Rete.caduta()) throw e; }
    }
  }
  async function salvaTavolo() {
    if (Rete.giu()) { if (!tav || !sporco && !tav.att) return; try { return await salvaQui(); } catch (e) { if (!e.tornata) throw e; } }
    clearTimeout(tSalva); while (inSalva) { try { await inSalva; } catch (e) { /* riprova sotto */ } }
    if (!tav) return; var t = tav;
    inSalva = (async function () {
      while (t.att || sporco) {                                  // t.att = salvataggio partito e senza risposta: si ripete identico
        if (!t.att) { sporco = false; t.att = JSON.parse(JSON.stringify(foto())); }
        t.versione = await Promise.race([rpc('tavolo_salva', t.att), new Promise(function (x, no) { setTimeout(function () { no(new Error('timeout')); }, 6000); })]); t.att = null; if (tav === t) Rete.notaTavolo(Object.assign(tavoloQui(), { versione: t.versione }));
        if (tav !== t) return;
      }
      salvaStato();
    })();
    try { await inSalva; } catch (e) { if (e.code === 'RC001' || e.code === 'RC002') { t.att = null; sporco = false; inSalva = null; e.gestito = true; await ricaricaTavolo(false); } else if (isRete(e) && await Rete.caduta()) { if (tav === t) { inSalva = null; await salvaQui(); } return; } throw e; } finally { inSalva = null; }
  }
  function mettiTavolo(d) {
    var x = d.dati || {}; if (!tav || tav.id !== d.id) { idConto = nuovoId(); doc = { cf: '', int: null }; ripreso = null; } sporco = false; clearTimeout(tSalva); pag = []; divisione = null; inviato = false;
    tav = { id: d.id, tavolo_id: d.tavolo_id, nome: d.nome, sala: d.sala, coperti: d.coperti, versione: d.versione, vl: d.vl || 0, aperto_il: d.aperto_il, preconto: !!d.preconto_il, storni: x.storni || [], mano: !!x.mano, turno: x.turno || 1, tu: tav && tav.id === d.id && tav.tu || x.turno || 1, log: x.log || [], collegati: x.collegati || [], nota: x.nota || '', att: null }; romana = x.romana && x.romana.pagate ? { n: x.romana.n, pagate: x.romana.pagate, ora: 1 } : null;
    righe = (x.righe || []).map(function (y) { y.v = y.v || []; y.nota = y.nota || ''; return y; }); sconto = x.sconto || null; cli = x.cli || null; var prima = JSON.stringify(righe) + tav.coperti; if (!romana) { allinea(); sistemaCoperto(); }
    if (JSON.stringify(righe) + tav.coperti !== prima) memorizza(); else salvaStato(); disConto();
  }
  /* Coperti: i prodotti segnati come "coperto" entrano da soli nel conto. Possono essere piu' di uno (adulti, bambini, pranzo...) */
  function prodCoperto() { return prod.filter(function (p) { return p.coperto && !p.prezzo_libero; }); }
  function mettiCoperti(per) { righe = righe.filter(function (y) { return !y.cop; }); prodCoperto().slice().reverse().forEach(function (p) { if (per[p.id] > 0) { var z = Number(p.prezzo); righe.unshift({ p: p.id, nome: p.nome, base: z, prezzo: z, qta: per[p.id], v: [], nota: '', cop: true }); } }); }
  function copertiPer() { var o = {}; righe.forEach(function (y) { if (y.cop) o[y.p] = (o[y.p] || 0) + y.qta; }); return o; }
  function sistemaCoperto() {
    var l = prodCoperto(), per = copertiPer(), n = 0; if (tav.mano || !l.length) return; l.forEach(function (p) { n += per[p.id] || 0; });
    if (l.length === 1) { per = {}; per[l[0].id] = tav.coperti; } else if (!n) per[l[0].id] = tav.coperti; else tav.coperti = n; mettiCoperti(per);
  }
  async function ricaricaTavolo(avvio) {
    var t = tav, q, vl0 = t.vl; if (Rete.giu()) {
      try { q = await Rete.chiedi('leggi', { id: t.id }); } catch (e) { return avviso(traduci(e), 'errore'); } if (tav !== t) return;
      if (!q && avvio && t.versione && !t.vl) { sporco = true; return salvaQui().catch(function () { /* riprova da solo */ }); }
      if (!q) { nuovo(); avviso('Il tavolo ' + t.nome + ' è stato chiuso da un altro dispositivo.', 'errore'); return Sala.apri(); }
      if (avvio && (q.vl || 0) === (t.vl || 0)) { sporco = true; memorizza(); return; } q.nome = t.nome; q.sala = t.sala; mettiTavolo(q); return avviso('Il tavolo ' + t.nome + ' è cambiato su un altro dispositivo: ho caricato la versione aggiornata.', 'errore');
    } try { var d = await ok(sb.from('tavoli_conti').select('*').eq('id', t.id)); } catch (e) { if (tav !== t || Rete.giu()) return; return avviso('Rete assente: il tavolo ' + t.nome + ' si aggiorna appena torna.', 'errore'); }
    if (tav !== t || Rete.giu() || t.vl !== vl0) return;                    // risposta arrivata tardi: intanto si e' cambiato tavolo, o il conto e' andato avanti senza rete
    if (!d.length) { nuovo(); avviso('Il tavolo ' + t.nome + ' è stato chiuso da un altro dispositivo.', 'errore'); return Sala.apri(); }
    if (avvio && (d[0].versione === t.versione || t.att && d[0].salvataggio === t.att.p_salvataggio)) { sporco = true; t.versione = d[0].versione; t.att = null; memorizza(); return; }
    d[0].nome = t.nome; d[0].sala = t.sala; mettiTavolo(d[0]); avviso('Il tavolo ' + t.nome + ' è cambiato su un altro dispositivo: ho caricato la versione aggiornata.', 'errore');
  }
  async function apriTavolo(t, coperti, noto) { vistaP = 'menu';                    // t = riga di "tavoli", noto = il suo conto come lo si vede in sala
    if (ripreso) throw new Error('Il conto n. ' + ripreso.numero + ' è già finalizzato: fiscalizzalo, oppure premi Lascia prima di aprire un tavolo.');
    var porta = !tav && righe.length ? { righe: righe, cli: cli, sconto: sconto } : null, d = null;
    /* Conto gia' in sala e non in mano ad altri: si apre subito, e intanto si controlla che sia ancora quello */
    if (noto && !porta && !Rete.giu() && noto.versione && !(noto.dispositivo && noto.dispositivo !== DISP && Date.now() - new Date(noto.visto_il) < 90000)) {
      d = JSON.parse(JSON.stringify(noto)); d.nome = nomeDi(d.tavolo_id) || t.nome; d.sala = ((Rete.preso('sala') || { sale: [] }).sale.filter(function (s) { return s.id === t.sala_id; })[0] || {}).nome || ''; mettiTavolo(d); var mio = tav;
      tieniPosto(d.id, false).then(function (n) { if (tav === mio && !inSalva && !pagando && !inviato && !Rete.giu() && n !== mio.versione) ricaricaTavolo(false); }, function () { /* si controlla al salvataggio */ }); return true;
    }
    if (!Rete.giu()) try { d = await rpc('tavolo_apri', { p_tavolo: t.id, p_coperti: coperti ? coperti.tot : 0, p_disp: DISP }); } catch (e) { if (!isRete(e) || !await Rete.caduta()) throw e; }
    if (!d) { d = await Rete.chiedi('apri', { tavolo: { id: t.id, nome: t.nome }, coperti: coperti ? coperti.tot : 0, disp: DISP, nome: chiSono() }); d.nome = nomeDi(d.tavolo_id) || t.nome; d.sala = (Rete.preso('sala').sale.filter(function (s) { return s.id === t.sala_id; })[0] || {}).nome || ''; }
    if (d.occupato_da && !await chiedi('Tavolo ' + t.nome + ' in uso', d.occupato_da + ' ci sta lavorando adesso da un altro dispositivo. Se lo apri anche tu, vale l’ultima modifica salvata.', 'Apri comunque')) return false;
    if (d.occupato_da) tieniPosto(d.id, false).catch(function () { /* solo un avviso */ });
    mettiTavolo(d); if (d.nuovo && t.prenotato) { tav.nota = [t.prenotato.nome, t.prenotato.nota].filter(Boolean).join(', '); memorizza(); disTavolo(); } if (d.nuovo && coperti && coperti.per) { mettiCoperti(coperti.per); memorizza(); disConto(); } if (porta) { righe = righe.concat(porta.righe); if (!cli) cli = porta.cli; if (!sconto) sconto = porta.sconto; memorizza(); disConto(); }
    return true;
  }
  function chiSono() { return io.operatore ? io.nome : Lan.attiva() ? Lan.nome() : io.nome; }
  async function tieniPosto(id, lascia) { if (!Rete.giu()) return rpc('tavolo_tieni', { p_id: id, p_disp: DISP, p_lascia: lascia }); var r = await Rete.chiedi('tieni', { id: id, disp: DISP, nome: chiSono(), lascia: lascia }); return r ? r.vl : null; }
  async function lasciaTavolo() {
    if (!tav) return true; if (bloccato(true)) return false; var t = tav;
    if (!righe.filter(function (y) { return !y.cop; }).length && !tav.storni.filter(serve).length) {
      var s = await scegliTra('Tavolo ' + t.nome + ' senza ordini', 'Non c’è ancora niente sul conto.', ['Libera il tavolo', 'Tienilo occupato']); if (s < 0) return false;
      if (s === 0) { await salvaTavolo(); await liberaDb(t); nuovo(); return true; }
    } else if (daInviare().length) { var k = await scegliTra('Comanda da inviare', 'Ci sono prodotti che la cucina non ha ancora ricevuto.', ['Invia comanda', 'Più tardi']); if (k < 0) return false; if (k === 0) await inviaComanda(); }
    await salvaTavolo(); tieniPosto(t.id, true).catch(function () { /* scade da solo */ }); nuovo(); return true;
  }
  function scegliTra(titolo, testo, voci) { return new Promise(function (ris) { var e = -1, v = finestra(titolo, '<p>' + esc(testo) + '</p>', [{ t: 'Indietro' }].concat(voci.map(function (x, i) { return { t: x, c: i ? 'chiaro' : '', f: function () { e = i; } }; }))); v.allaChiusura = function () { ris(e); }; }); }
  setInterval(function () { if (Rete.giu() && Lan.attiva()) guarda(); }, 5000); setInterval(function () { if (!Rete.giu()) guarda(); }, 20000);
  function guarda() {                                       // tiene il posto e si accorge se un altro dispositivo ha cambiato il conto
    if (!tav || inviato || pagando || divisione || sporco || inSalva || tav.att || document.hidden || $('.velo')) return; var t = tav;
    var senza = Rete.giu(); tieniPosto(t.id, false).then(function (n) { if (tav === t && !sporco && !inSalva && !pagando && !inviato && !divisione && senza === Rete.giu() && n !== (senza ? t.vl || 0 : t.versione)) ricaricaTavolo(false); }, function () { /* al prossimo giro */ });
  }
  function daQuanto(d) { var m = Math.max(0, Math.floor((Date.now() - new Date(d)) / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + ('0' + m % 60).slice(-2); }
  function disTavolo() {
    var b = $('#testaTavolo'), o = $('#bOper'); b.hidden = !tav; o.hidden = !io.operatore; if (io.operatore) o.innerHTML = '<i style="background:' + esc(io.operatore.colore) + ';color:' + testoSu(io.operatore.colore) + '">' + esc(iniziali(io.operatore.nome)) + '</i>' + esc(io.operatore.nome); $('#bSala').hidden = !Sala.ci() && !puo('archivi', false); if (!tav) return;
    b.innerHTML = '<span><b>Tavolo ' + esc(nomiTavolo(tav)) + '</b><small>' + (tav.nota ? esc(tav.nota) + ', ' : '') + esc(tav.sala) + ', ' + 'da ' + daQuanto(tav.aperto_il) + (tav.preconto ? ', conto chiesto' : '') + '</small></span><button class="btn piccolo" id="copertiT">' + (tav.coperti || 'Senza') + (tav.coperti === 1 ? ' coperto' : ' coperti') + '</button><button class="btn piccolo" id="tornaSala">Sala</button>'; $('#copertiT').onclick = cambiaCoperti;
    $('#tornaSala').onclick = function () { conBlocco(this, async function () { if (await lasciaTavolo()) Sala.apri(); }); };
  }
  /* ---- comande: in cucina va solo cio' che e' cambiato dall'ultimo invio */
  function vociRiga(r, q, storno) { return { prodotto_id: r.p, nome: r.nome, qta: q, varianti: r.v.map(function (id) { var x = variante(id); return x ? x.nome : ''; }).filter(Boolean).join(', '), nota: r.nota, prezzo: r.prezzo, storno: storno, turno: r.t || 1, rif: r }; }
  /* Le categorie senza stampante (per esempio le bevande al banco) non hanno niente da inviare */
  function serve(r) { return Comande.centri(trova(r.p), amb()).length > 0; }
  function sospesa(r) { return !r.cop && r.qta !== (r.inv || 0) && serve(r); }
  function daInviare() {
    if (!tav) return []; return tav.storni.filter(serve).map(function (x) { return vociRiga(x, x.qta, true); }).concat(righe.filter(sospesa).map(function (r) { var d = r.qta - (r.inv || 0); return vociRiga(r, Math.abs(d), d < 0); }));
  }
  function segnaInviate(l) { l.forEach(function (x) { var i = tav.storni.indexOf(x.rif); if (i >= 0) tav.storni.splice(i, 1); else x.rif.inv = (x.rif.inv || 0) + (x.storno ? -x.qta : x.qta); }); }
  async function inviaComanda() {
    if (bloccato()) return; var l = daInviare(), g = comande({ righe: l }, ctxTav(tav)), err = [], fatte = []; if (!l.length) return;
    for (var i = 0; i < g.length; i++) { try { await EscPos.stampa(g[i].byte, EscPos.conStampante(g[i].st)); g[i].righe.forEach(function (r) { if (fatte.indexOf(r) < 0) fatte.push(r); }); } catch (e) { err.push(g[i].st.nome + ': ' + e.message); } }
    segnaInviate(fatte); if (fatte.length) segnaLog('comanda', fatte);      // con due centri basta che la riga sia uscita da uno: l'altro lo dice l'avviso
    memorizza(); disConto(); if (err.length) avviso('Comanda NON stampata. ' + err.join('. ') + '.', 'errore'); else avviso('Comanda inviata: ' + g.map(function (x) { return x.st.nome; }).join(', ')); await salvaTavolo();
  }
  /* Risponde {tot, per} oppure null */
  function chiediCoperti(titolo, attuali, per) {
    return new Promise(function (ris) {
      var e = null, l = prodCoperto(), v;
      if (l.length > 1) {
        var q = {}; l.forEach(function (p) { q[p.id] = per ? per[p.id] || 0 : 0; });
        v = finestra(titolo, '<div class="copertiPiu">' + l.map(function (p) { return '<div class="passi riga"><span><b>' + esc(p.nome) + '</b><small>' + eur(p.prezzo) + '</small></span><button type="button" data-p="' + p.id + '" data-d="-1" aria-label="' + esc(p.nome) + ': uno in meno">−</button><b data-q="' + p.id + '"></b><button type="button" data-p="' + p.id + '" data-d="1" aria-label="' + esc(p.nome) + ': uno in più">+</button></div>'; }).join('') + '</div><div class="aTesta"><span>Coperti in tutto</span><b id="cTot"></b></div>', [{ t: 'Indietro' }, { t: 'Senza coperti', f: function () { e = { tot: 0, per: {} }; } }, { t: 'Conferma', c: '', f: function () { var n = somma(); if (!n) { avviso('Aggiungi almeno un coperto, oppure premi “Senza coperti”.', 'errore'); return false; } e = { tot: n, per: q }; } }]);
        var somma = function () { return l.reduce(function (t, p) { return t + q[p.id]; }, 0); }, dis = function () { l.forEach(function (p) { $('[data-q="' + p.id + '"]', v).textContent = q[p.id]; }); $('#cTot', v).textContent = somma(); };
        $('.copertiPiu', v).onclick = function (x) { var b = x.target.closest('[data-d]'); if (b) { q[b.dataset.p] = Math.max(0, Math.min(200, q[b.dataset.p] + Number(b.dataset.d))); dis(); } }; dis();
      } else {
        var uno = function (n) { var o = {}; if (l[0]) o[l[0].id] = n; return { tot: n, per: o }; };
        v = finestra(titolo, '<div class="tagli coperti">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return '<button type="button" data-x="' + n + '" aria-pressed="' + (n === attuali) + '">' + n + '</button>'; }).join('') + '</div>' + campo('Altro numero', 'n', attuali > 12 ? attuali : '', 'type="number" min="0" max="999" inputmode="numeric"'), [{ t: 'Indietro' }, { t: 'Senza coperti', f: function () { e = uno(0); } }, { t: 'Conferma', c: '', f: function (w) { var n = Number(val(w, 'n')); if (!val(w, 'n') || !(n >= 0 && n <= 999 && n % 1 === 0)) { avviso('Scrivi il numero dei coperti.', 'errore'); return false; } e = uno(n); } }]);
        $('.tagli', v).onclick = function (x) { var b = x.target.closest('[data-x]'); if (b) { e = uno(Number(b.dataset.x)); v.chiudi(); } };
      }
      v.allaChiusura = function () { ris(e); };
    });
  }
  async function cambiaCoperti() { if (bloccato()) return; var c = await chiediCoperti('Coperti del tavolo ' + tav.nome, tav.coperti, copertiPer()); if (!c) return; tav.coperti = c.tot; tav.mano = false; if (prodCoperto().length) mettiCoperti(c.per); memorizza(); disConto(); }
  function liberaTavolo() {
    if (bloccato(true)) return; return conBlocco($('#liberaT'), async function () {
      var inv = righe.some(function (r) { return r.inv && !r.cop; }) || tav.storni.length || romana && romana.pagate; if (inv && !puo('annulla')) return;
      if (!await chiedi('Liberare il tavolo ' + tav.nome + '?', romana && romana.pagate ? 'Alcune quote sono già state pagate: il resto del conto viene cancellato senza scontrino.' : inv ? 'Il conto viene cancellato senza scontrino, anche se la cucina ha già ricevuto delle comande.' : 'Il conto viene cancellato.', 'Libera', true)) return;
      await salvaTavolo(); await liberaDb(tav); nuovo(); Sala.apri();
    });
  }
  async function spostaTavolo(ev, unire, dopo) {
    if (bloccato()) return;  var da = tav; await conBlocco($('#spostaT'), salvaTavolo); if (tav !== da || sporco || da.att) return;
    var prima = extra();
    Sala.scegli(unire ? 'A quale tavolo unisco il ' + da.nome + '?' : 'Dove sposto il tavolo ' + da.nome + '?', da.tavolo_id, async function (t, conto) {
      if (conto && conto.id === da.id) { avviso('È già collegato a questo tavolo.', 'errore'); return false; } if (unire && !conto) { avviso('Quel tavolo è libero: per usarli insieme scegli “Collega un tavolo”.', 'errore'); return false; } if (conto) t = { id: conto.tavolo_id, nome: nomeDi(conto.tavolo_id) || t.nome, sala_id: t.sala_id };
      if (!await chiedi(conto ? 'Unire al tavolo ' + t.nome + '?' : 'Spostare sul tavolo ' + t.nome + '?', conto ? 'I due conti diventano uno solo sul tavolo ' + t.nome + '. Il tavolo ' + da.nome + ' si libera.' : 'Il tavolo ' + da.nome + ' si libera.', conto ? 'Unisci' : 'Sposta')) return false;
      var c = righe.filter(function (r) { return r.inv && !r.cop; }).map(function (r) { return vociRiga(r, r.inv); }), d = Rete.giu() ? await Rete.chiedi('sposta', { id: da.id, vl: da.vl || 0, dest: { id: t.id, nome: t.nome }, nomeDa: da.nome, disp: DISP, nome: chiSono() }) : await rpc('tavolo_sposta', { p_id: da.id, p_versione: da.versione, p_dest: t.id }); if (!d.nome) { d.nome = t.nome; d.sala = da.sala; } mettiTavolo(d); if (d.unito) { tav.log = prima.log.concat(tav.log).sort(function (a, b) { return a.il < b.il ? -1 : 1; }).slice(-60); prima.collegati.forEach(function (x) { if (tav.collegati.indexOf(x) < 0) tav.collegati.push(x); }); } segnaLog(d.unito ? 'unito' : 'spostato', [], da.nome + ' → ' + d.nome); memorizza(); disConto(); avviso(d.unito ? 'Tavoli uniti' : 'Tavolo spostato'); if (dopo) setTimeout(rilascia, 0);
      comande({ righe: c }).forEach(function (g) { EscPos.stampa(EscPos.avvisoCucina(d.unito ? 'TAVOLO ' + da.nome + ' UNITO AL ' + d.nome : 'TAVOLO ' + da.nome + ' ORA E\' IL ' + d.nome, io.nome, g.st).byte, EscPos.conStampante(g.st)).catch(function (e) { avviso('Cucina non avvisata dello spostamento: ' + e.message, 'errore'); }); });
      return true;
    });
  }
  /* ---- menu del tavolo */
  function nomeDi(id) { var s = Rete.preso('sala'), t = s && s.tavoli.filter(function (x) { return x.id === id; })[0]; return t ? t.nome : ''; }
  function nomiTavolo(t) { return [t.nome].concat((t.collegati || []).map(nomeDi).filter(Boolean)).join('+'); }
  var TIPI_LOG = { comanda: 'Comanda', avanti: 'Avanti turno', preconto: 'Preconto stampato', spostato: 'Tavolo spostato', unito: 'Tavoli uniti', collegato: 'Tavolo collegato', scollegato: 'Tavolo scollegato', ristampa: 'Ristampa comanda' };
  function segnaLog(tipo, voci, testo) { if (!tav) return; tav.log = tav.log.concat({ il: new Date().toISOString(), chi: chiSono(), tipo: tipo, testo: testo || '', voci: voci.map(function (x) { return { prodotto_id: x.prodotto_id, nome: x.nome, qta: x.qta, varianti: x.varianti, nota: x.nota, storno: x.storno || undefined, turno: x.turno }; }) }).slice(-60); }
  /* Registro di quello che e' stato mandato in cucina, dal piu' recente */
  function registro(titolo, log) {
    var l = log.slice().reverse(), v = finestra('Registro comande, ' + titolo.charAt(0).toLowerCase() + titolo.slice(1), l.length ? l.map(function (x, i) {
      return '<div class="scelta logV"><span><b>' + dataOra(x.il).slice(-5) + ' · ' + TIPI_LOG[x.tipo] + (x.testo ? ' ' + esc(x.testo) : '') + '</b><small>' + esc(x.chi) + '</small>' + x.voci.map(function (r) { return '<em class="' + (r.storno ? 'st' : '') + '">' + (r.storno ? 'Annullato ' : '') + r.qta + ' × ' + esc(r.nome) + ([r.varianti, r.nota].filter(Boolean).length ? ' (' + esc([r.varianti, r.nota].filter(Boolean).join(', ')) + ')' : '') + (r.turno > 1 ? ' · turno ' + r.turno : '') + '</em>'; }).join('') + '</span>' + (x.tipo === 'comanda' ? '<button class="btn piccolo chiaro" data-i="' + i + '">Ristampa</button>' : '') + '</div>'; }).join('') : '<p class="vuoto">Non è ancora partita nessuna comanda.</p>', [{ t: 'Chiudi' }], 'larga');
    $('.corpo', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) conBlocco(b, async function () { var x = l[b.dataset.i], g = comande({ righe: x.voci }, { dicitura: '', tavolo: titolo.toUpperCase(), operatore: x.chi, creato_il: x.il }, true), err = []; for (var i = 0; i < g.length; i++) try { await EscPos.stampa(g[i].byte, EscPos.conStampante(g[i].st)); } catch (q) { err.push(g[i].st.nome + ': ' + q.message); } if (err.length) throw new Error('Non ristampata. ' + err.join('. ')); avviso('Comanda ristampata'); }); };
  }
  async function chiediPreconto() { await stampaPreconto(); tav.preconto = true; segnaLog('preconto', [], eur(totale())); memorizza(); disTavolo(); }
  /* Chiama in cucina il turno successivo: prima parte quello che non e' ancora stato inviato */
  async function avantiTurno() {
    if (bloccato()) return; if (daInviare().length) { await inviaComanda(); if (!tav || daInviare().length) return; }
    var n = righe.reduce(function (m, r) { var t = r.t || 1; return !r.cop && t > tav.turno && (!m || t < m) ? t : m; }, 0); if (!n) return avviso('Non ci sono altri turni da chiamare.', 'errore');
    var l = righe.filter(function (r) { return !r.cop && (r.t || 1) === n; }).map(function (r) { return vociRiga(r, r.qta); }), turni = righe.reduce(function (a, r) { var t = r.t || 1; return r.cop || a.indexOf(t) >= 0 ? a : a.concat(t); }, []).sort(), cx = Object.assign(ctxTav(tav), { operatore: chiSono(), comanda: '' }), g = Comande.avanti(cx, n, turni, l, amb()), err = [];
    for (var i = 0; i < g.length; i++) try { await EscPos.stampa(g[i].byte, EscPos.conStampante(g[i].st)); } catch (e) { err.push(g[i].st.nome + ': ' + e.message); }
    if (err.length && err.length === g.length) throw new Error('Turno non chiamato. ' + err.join('. ')); tav.turno = n; segnaLog('avanti', l, String(n)); memorizza(); disConto(); await salvaTavolo(); if (err.length) avviso('Turno ' + n + ' chiamato, ma non su ' + err.join('. '), 'errore'); else avviso('Turno ' + n + ' chiamato');
  }
  async function collegaTavolo(dopo) {
    if (bloccato()) return; var da = tav; await salvaTavolo(); if (tav !== da) return;
    Sala.scegli('Quale tavolo collego al ' + da.nome + '?', da.tavolo_id, async function (t, conto) {
      if (conto && conto.id === da.id) { avviso('È già collegato.', 'errore'); return false; } if (conto && (conto.dati.collegati || []).length) { avviso('Quel tavolo è già collegato ad altri: prima scollegalo.', 'errore'); return false; }
      if (conto) {
        if (!await chiedi('Il tavolo ' + t.nome + ' ha già un conto', 'Lo unisco a quello del tavolo ' + da.nome + ': diventa un conto solo da ' + eur(Number(conto.totale) + totale()) + '.', 'Unisci e collega')) return false; var log2 = conto.dati.log || [];
        var d = Rete.giu() ? await Rete.chiedi('sposta', { id: conto.id, vl: conto.vl || 0, dest: { id: da.tavolo_id, nome: da.nome }, nomeDa: t.nome, disp: DISP, nome: chiSono() }) : await rpc('tavolo_sposta', { p_id: conto.id, p_versione: conto.versione, p_dest: da.tavolo_id }); d.nome = da.nome; d.sala = da.sala; mettiTavolo(d); tav.log = tav.log.concat(log2).sort(function (a, b) { return a.il < b.il ? -1 : 1; }).slice(-60);
      }
      var mio = tav; mio.collegati = mio.collegati.concat(t.id); segnaLog('collegato', [], t.nome); memorizza();
      try { await salvaTavolo(); } catch (e) { if (tav === mio && !cambiatoAltrove(e)) { mio.att = null; mio.collegati = mio.collegati.filter(function (x) { return x !== t.id; }); mio.log = mio.log.slice(0, -1); memorizza(); disConto(); } throw e; }
      disConto(); avviso('Tavoli ' + nomiTavolo(tav) + ' collegati: un conto solo'); if (dopo) setTimeout(rilascia, 0); return true;
    });
  }
  function scollegaTavolo() { return new Promise(function (ris) {
    var v = finestra('Scollega un tavolo', '<p>Il conto resta sul tavolo ' + esc(tav.nome) + ', l’altro torna libero.</p>' + tav.collegati.map(function (id) { return '<button class="scelta" data-x="' + id + '"><b>Tavolo ' + esc(nomeDi(id)) + '</b><span>Scollega</span></button>'; }).join(''), [{ t: 'Chiudi' }]); v.allaChiusura = ris;
    $('.corpo', v).onclick = function (e) { var b = e.target.closest('[data-x]'); if (b) conBlocco(b, async function () { tav.collegati = tav.collegati.filter(function (x) { return x !== b.dataset.x; }); segnaLog('scollegato', [], nomeDi(b.dataset.x)); memorizza(); disConto(); await salvaTavolo(); v.chiudi(); avviso('Tavolo scollegato'); }); }; }); }
  function notaTavolo() { return new Promise(function (ris) { finestra('Nota sul tavolo ' + tav.nome, campo('Nota', 'nota', tav.nota, 'maxlength="80" placeholder="Per esempio: compleanno, allergia"'), [{ t: 'Indietro' }, { t: 'Salva', c: '', f: async function (v) { tav.nota = val(v, 'nota').trim(); memorizza(); disTavolo(); await salvaTavolo(); } }]).allaChiusura = ris; }); }
  /* Finito il lavoro fatto dal menu, il tavolo si lascia e si torna alla sala */
  async function rilascia() { if (tav && !bloccato(true)) { var t = tav; await salvaTavolo(); tieniPosto(t.id, true).catch(function () { /* scade da solo */ }); if (tav === t) nuovo(); } Sala.apri(); }
  async function conTavolo(t, c, f, resta) { if (t) { if (!await apriTavolo(t, null, resta ? c : null)) return; if (resta) Sala.chiudi(); } try { await f(); } finally { if (t && !resta) await rilascia(); } }
  /* t, c = tavolo toccato in sala e il suo conto; senza, quello aperto adesso */
  function menuTavolo(t, c) {
    var libero = t && !c, d = c ? c.dati : tav ? tavoloQui().dati : {}, nome = libero ? t.nome : nomiTavolo({ nome: c ? nomeDi(c.tavolo_id) || t.nome : tav.nome, collegati: d.collegati }), p = libero && t.prenotato, v, rom = d.romana && d.romana.pagate, A = [];
    function voce(tit, sotto, ico, col, f, o) { o = o || {}; var kb = tit === 'Chiudi come conto' ? 'conto' : /preconto/i.test(tit) ? 'preconto' : { avanti: 'avanti', comanda: 'comanda', log: 'comande', collega: 'collega', scollega: 'collega', sposta: 'sposta', unisci: 'sposta' }[ico] || (tit === 'Chiudi senza incassare' ? 'libera' : ''), nb = vietata(kb, false); if (PALM && (nb || tit === 'Incassa e chiudi' || tit === 'Conto non più chiesto' && !Lan.fa('preconto'))) return; A.push({ tit: tit, sotto: nb ? 'Non abilitato' : sotto, ico: ico, col: col, f: f, no: o.no || nb, grande: o.grande }); } function su(f, resta) { return function () { return conTavolo(t, c, f, resta); }; }
    if (libero) {
      voce('Apri tavolo', t.posti ? t.posti + ' posti' : '', 'apri', '#1c7c54', async function () { var n = await chiediCoperti('Quanti sono al tavolo ' + t.nome + '?', p ? Number(p.persone) || 0 : 0); if (!n) return; if (await apriTavolo(t, n)) Sala.chiudi(); }, { grande: true });
      voce(p ? 'Cambia prenotazione' : 'Prenota', p ? p.ora + ', ' + p.nome : 'Nome, ora e persone', 'prenota', '#5b3f8c', function () { return prenota(t); }, { no: Rete.giu() });
      if (p) voce('Togli prenotazione', '', 'via', '#b3322b', async function () { await rpc('tavolo_prenota', { p_tavolo: t.id, p_dati: null }); avviso('Prenotazione tolta'); Sala.apri(); }, { no: Rete.giu() });
    } else {
      var att = (d.righe || []).filter(sospesa).length + (d.storni || []).filter(serve).length, prossimo = (d.righe || []).reduce(function (m, r) { var x = r.t || 1; return !r.cop && x > (d.turno || 1) && (!m || x < m) ? x : m; }, 0), vuoto = !(d.righe || []).length, pre = c ? c.preconto_il : tav.preconto;
      if (t) voce('Apri conto', 'Aggiungi o modifica prodotti', 'apri', '#1c7c54', async function () { if (await apriTavolo(t, null, c)) Sala.chiudi(); }, { grande: true });
      voce('Incassa e chiudi', eur(c ? c.totale : totale()), 'incassa', '#0f4c5c', su(async function () { conferma(); }, true), { grande: true, no: vuoto || !puo('incassa', false) });
      voce('Chiudi come conto', 'Non fiscale, lo fiscalizzi dopo', 'preconto', '#4b5a60', su(contoFinale, true), { no: vuoto || rom || !puo('incassa', false) });
      voce(pre ? 'Ristampa preconto' : 'Preconto', pre ? 'Conto già chiesto' : 'Stampa e segna conto chiesto', 'preconto', '#b57c0e', su(chiediPreconto), { no: vuoto || rom });
      if (pre) voce('Conto non più chiesto', 'Il tavolo torna verde', 'via', '#4b5a60', su(async function () { tav.preconto = false; memorizza(); disTavolo(); }));
      voce('Avanti turno', prossimo ? 'Chiama il turno ' + prossimo : 'Nessun altro turno', 'avanti', '#c2571a', su(avantiTurno), { no: !prossimo || rom });
      if (att) voce('Invia comanda', att === 1 ? '1 voce da inviare' : att + ' voci da inviare', 'comanda', '#b7600f', su(inviaComanda), { no: rom });
      voce('Registro comande', (d.log || []).length ? (d.log.length === 1 ? '1 operazione' : d.log.length + ' operazioni') : 'Ancora vuoto', 'log', '#2f5fa8', function () { registro('Tavolo ' + nome, d.log || []); });
      voce('Collega un tavolo', 'Due tavoli, un conto solo', 'collega', '#5b3f8c', su(function () { return collegaTavolo(!!t); }, true), { no: rom }); if ((d.collegati || []).length) voce('Scollega', d.collegati.map(nomeDi).join(', '), 'scollega', '#5b3f8c', su(scollegaTavolo));
      voce('Sposta', 'Su un altro tavolo', 'sposta', '#4b5a60', su(function () { return spostaTavolo(null, false, !!t); }, true), { no: rom }); voce('Unisci', 'A un tavolo già aperto', 'unisci', '#4b5a60', su(function () { return spostaTavolo(null, true, !!t); }, true), { no: rom });
      voce('Coperti', String(c ? c.coperti : tav.coperti), 'coperti', '#4b5a60', su(cambiaCoperti), { no: rom }); voce('Nota', d.nota || 'Compleanno, allergie…', 'nota', '#4b5a60', su(notaTavolo));
      voce('Chiudi senza incassare', 'Cancella il conto e libera', 'via', '#b3322b', su(liberaTavolo, true));
    }
    v = finestra('Tavolo ' + nome + (libero ? ', libero' : ''), (libero ? '' : '<p class="tavInfo"><b>' + eur(c ? c.totale : totale()) + '</b><span>aperto da ' + daQuanto(c ? c.aperto_il : tav.aperto_il) + '</span><span>turno ' + (d.turno || 1) + '</span>' + (d.nota ? '<span>' + esc(d.nota) + '</span>' : '') + '</p>') + (p ? '<p class="prova">Prenotato alle <b>' + esc(p.ora) + '</b> da <b>' + esc(p.nome) + '</b>' + (p.persone ? ', ' + esc(p.persone) + ' persone' : '') + (p.nota ? '. ' + esc(p.nota) : '') + '</p>' : '') +
      '<div class="tavMenu">' + A.map(function (x, i) { return '<button type="button" data-n="' + i + '" class="' + (x.grande ? 'grande' : '') + '"' + (x.no ? ' disabled' : '') + '><i style="background:' + x.col + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICO_TAV[x.ico] + '</svg></i><span><b>' + x.tit + '</b><small>' + esc(x.sotto) + '</small></span></button>'; }).join('') + '</div>', [{ t: 'Chiudi' }], 'larga');
    $('.tavMenu', v).onclick = function (e) { var b = e.target.closest('[data-n]'); if (!b || b.disabled) return; var x = A[b.dataset.n]; if (x.ico !== 'log') v.chiudi(); conBlocco(null, x.f); };
  }
  function prenota(t) {
    var p = t.prenotato || {}, o = new Date(Date.now() + 1800000);
    finestra('Prenota il tavolo ' + t.nome, '<div class="due">' + campo('Nome', 'nome', p.nome || '', 'maxlength="40"') + campo('Ora', 'ora', p.ora || ('0' + o.getHours()).slice(-2) + ':' + (o.getMinutes() < 30 ? '00' : '30'), 'type="time"') + campo('Persone', 'persone', p.persone || t.posti || '', 'type="number" min="1" max="99" inputmode="numeric"') + campo('Nota', 'nota', p.nota || '', 'maxlength="80"') + '</div>', [{ t: 'Indietro' }, { t: 'Prenota', c: '', f: async function (v) {
      var n = val(v, 'nome').trim(), h = val(v, 'ora'); if (!n || !h) { avviso('Scrivi nome e ora.', 'errore'); return false; } await rpc('tavolo_prenota', { p_tavolo: t.id, p_dati: { nome: n, ora: h, persone: Number(val(v, 'persone')) || null, nota: val(v, 'nota').trim() } }); avviso('Tavolo ' + t.nome + ' prenotato'); Sala.apri(); } }]);
  }
  var ICO_TAV = { apri: '<path d="M4 9h16M6 9v10M18 9v10M12 4v5"/>', incassa: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.600"/>', preconto: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', avanti: '<path d="M5 6l7 6-7 6zM13 6l7 6-7 6z"/>', comanda: '<path d="M4 17h16M6 17a6 6 0 0 1 12 0M12 8v3M4 20h16"/>', log: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', collega: '<rect x="2" y="7" width="7" height="10" rx="1.500"/><rect x="15" y="7" width="7" height="10" rx="1.500"/><path d="M9 12h6"/>', scollega: '<rect x="2" y="7" width="7" height="10" rx="1.500"/><rect x="15" y="7" width="7" height="10" rx="1.500"/><path d="M12 5v14"/>', sposta: '<path d="M4 12h15M13 6l6 6-6 6"/>', unisci: '<path d="M4 5c0 7 8 4 8 14M20 5c0 7-8 4-8 14"/>', coperti: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M17 14c3 .5 4 3 4 6"/>', nota: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8 9h8M8 13h4"/>', prenota: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', via: '<path d="M6 6l12 12M18 6L6 18"/>' };
  /* ---- alla romana: parti uguali, con uno scontrino a testa oppure uno solo pagato a quote */
  function allaRomana() {
    if (bloccato() || !puo('incassa')) return; var n = Math.max(2, Math.min(60, (tav && tav.coperti) || 2)), v = finestra('Conto alla romana', '<div class="passi riga quanti"><span>Quante persone?</span><button type="button" data-d="-1" aria-label="Una in meno">−</button><b id="rN"></b><button type="button" data-d="1" aria-label="Una in più">+</button></div><div class="aTesta"><span>A testa</span><b id="rQ"></b></div><p class="nota" id="rNota"></p>', [{ t: 'Indietro' }, { t: 'Uno scontrino solo', f: function () { var k = n; setTimeout(function () { conBlocco($('#romana'), async function () { if (tav) await salvaTavolo(); unico = k; pag = []; finestraPagamento(); }); }, 0); } }, { t: 'Uno scontrino a testa', c: 'verde', f: async function () {
      if (cent(totale()) < n * 2) { avviso('Importo troppo piccolo per dividerlo.', 'errore'); return false; } if (tav) { if (daInviare().length) await inviaComanda(); await salvaTavolo(); if (!tav) return; } romana = { n: n, pagate: 0, ora: 1 }; salvaStato(); disConto(); } }]);
    function dis() { var T = cent(totale()), a = Math.floor(T / n), z = T - a * n; $('#rN', v).textContent = n; $('#rQ', v).textContent = eur(a / 100); $('#rNota', v).textContent = z ? (z === 1 ? 'Una quota ha' : z + ' quote hanno') + ' un centesimo in più, così il totale torna: ' + eur(T / 100) + '.' : 'Totale ' + eur(T / 100) + '.'; }
    $('.quanti', v).onclick = function (e) { var b = e.target.closest('[data-d]'); if (b) { n = Math.max(2, Math.min(60, n + Number(b.dataset.d))); dis(); } }; dis();
  }
  /* ---- divisione: si sceglie cosa paga il primo, il resto rimane sul tavolo */
  function dividi() {
    if (bloccato() || !puo('incassa')) return; if (sconto && sconto.tipo === 'eur') return avviso('Togli lo sconto a importo prima di dividere: in percentuale va bene.', 'errore');
    var q = righe.map(function () { return 0; }), v = finestra(tav ? 'Dividi il conto del tavolo ' + tav.nome : 'Dividi il conto', '<p class="nota">Tocca quello che paga adesso. Il resto rimane ' + (tav ? 'sul tavolo' : 'nel conto') + '.</p><div class="dividi"><section><h3>' + (tav ? 'Sul tavolo' : 'Nel conto') + '</h3><div id="dA"></div></section><section><h3>Paga adesso</h3><div id="dB"></div></section></div>', [{ t: 'Indietro' }, { t: 'Paga questa parte', c: 'verde', f: function () {
      var parte = [], resta = []; righe.forEach(function (r, i) { var a = JSON.parse(JSON.stringify(r)), b = JSON.parse(JSON.stringify(r)); a.qta = q[i]; b.qta = r.qta - q[i]; if (r.inv) { a.inv = Math.min(r.inv, q[i]); b.inv = r.inv - a.inv; } if (a.qta) parte.push(a); if (b.qta) resta.push(b); });
      if (!parte.length) { avviso('Scegli cosa paga adesso.', 'errore'); return false; }
      setTimeout(function () { conBlocco($('#dividi'), async function () { await salvaTavolo(); if (resta.length) { var t = righe; divisione = { tutte: t, resta: resta, cli: cli }; righe = resta; divisione.totResta = totale(); righe = parte; } pag = []; disConto(); finestraPagamento(); }); }, 0); } }], 'larga');
    function dis() {
      function lato(paga) { var t = 0, h = righe.map(function (r, i) { var n = paga ? q[i] : r.qta - q[i]; if (!n) return ''; t += n * r.prezzo; return '<button type="button" class="scelta" data-i="' + i + '" data-d="' + (paga ? -1 : 1) + '"><span><b>' + n + ' × ' + esc(r.nome) + '</b></span><b>' + eur(n * r.prezzo) + '</b></button>'; }).join(''); if (sconto) t -= Math.round(t * sconto.v) / 100; return (h || '<p class="vuoto">' + (paga ? 'Ancora niente.' : 'Tutto spostato.') + '</p>') + '<div class="tot"><span>Totale</span><b>' + eur(t) + '</b></div>'; }
      $('#dA', v).innerHTML = lato(false); $('#dB', v).innerHTML = lato(true);
    }
    $('.dividi', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) { q[b.dataset.i] += Number(b.dataset.d); dis(); } }; dis();
  }
  Fatture.avviaPec();
  $('#bOper').onclick = function () { if (!bloccato(true)) blocca(); };
  $('#bSala').onclick = function () { if (bloccato(true)) return; conBlocco(this, async function () { if (tav && !await lasciaTavolo()) return; Sala.apri(); }); };
  /* Quello che serve alla sala e alla modifica del layout */
  window.Cassa = { tavoloAperto: function () { return !!tav; }, misure: function () { disZona(null); accendi(); disCat(); disProd(); }, palmare: PALM, vistaPalm: vistaPalm, menuTavolo: menuTavolo, nomeDi: nomeDi, apriTavolo: apriTavolo, chiediCoperti: chiediCoperti, daQuanto: daQuanto, sospesa: sospesa, puo: puo, contoAperto: function () { return !tav && righe.length ? righe.length : 0; }, disp: DISP, imp: function () { return imp; }, prodotti: function () { return prod; }, categorie: function () { return cate; }, ricarica: async function () { await catalogo(); disegna(); },
    tastoCat: tastoCat, disCateg: disCateg, tastoProd: tastoProd, griglie: griglie, layout: function (l) { if (l) { layout = l; applicaLayout(); } return layout; }, tastoExtra: tastoExtra, paginaPlu: paginaPlu, zona: zona, basso: basso, bassoBase: bassoBase, SOTTO: SOTTO, BANCO: BANCO, TAVOLO: TAVOLO, zonaConto: zonaConto, contoBase: contoBase, disGriglia: disGriglia, disZona: disZona, datiZona: datiZona, disTast: disTast, scelteZona: function (t, da) { return t === 'pag' ? metodi.filter(function (m) { return m.attivo; }).map(function (m) { return { t: 'pag', id: m.id }; }).concat(TAGLI_CONT.map(function (x) { return { t: 'cont', id: x }; })) : t === 'sala' ? saleTutte().map(function (x) { return { t: 'sala', id: x.id }; }) : Object.keys(FUNZIONI).filter(function (k) { return !(da === BANCO && FUNZIONI[k][1] === 'tav' || da === TAVOLO && FUNZIONI[k][1] === 'banco'); }).map(function (k) { return { t: 'fun', id: k }; }); }, categoria: function (id) { if (id) catSel = id; return catSel; }, disegna: disegna };

  /* ---- Impostazioni: la pagina si prepara in sottofondo, nascosta sopra la cassa. Aprirla non ricarica la cassa e nella versione standalone non riaccende il database */
  var Interna = window.Interna = (function () {
    var f = null, su = false, pronta = false, t = 0;
    function prepara() {
      var q = document.createElement('iframe'); f = q; pronta = false; q.id = 'interna'; q.title = 'Impostazioni'; q.hidden = !su; q.src = 'admin.html?da=cassa';
      q.onload = function () { if (f !== q) return; try { pronta = !!q.contentWindow.__apri; } catch (e) { pronta = false; } if (su) parti(); }; document.body.appendChild(q);
    }
    function parti() { if (pronta) { f.contentWindow.__apri(); f.contentWindow.focus(); } else { chiudi(); avviso('Non riesco ad aprire le impostazioni: controlla la rete e riprova.', 'errore'); } }
    function via() { if (f) f.remove(); f = null; pronta = false; }
    function presto() { clearTimeout(t); if (!PALM) t = setTimeout(function () { if (!f && !Rete.giu()) prepara(); }, 2500); }
    function apri() { clearTimeout(t); su = true; if (f && !pronta && f.contentDocument && f.contentDocument.readyState === 'complete') via(); if (!f) return prepara(); f.hidden = false; if (pronta) parti(); }
    /* Al ritorno si rilegge tutto: possono essere cambiati prodotti, permessi, stampanti, accessi */
    function chiudi() { if (!su) return; su = false; via(); ultimoTocco = Date.now(); window.focus(); if (!$('#blocco') && !$('#app').hidden) disegna(); verifica().then(function () { return aggiornaCliente(); }).catch(function (e) { avviso(traduci(e), 'errore'); }); presto(); }
    /* L'app risponde sempre alla pagina principale: quello che ha chiesto la pagina interna si passa a lei */
    ['__lanEsito', '__stampaEsito', '__fiscaleEsito', '__pecEsito', '__backupEsito'].forEach(function (n) { var mia = window[n]; window[n] = function () { if (mia) mia.apply(window, arguments); var w = f && f.contentWindow; try { if (w && w[n]) w[n].apply(w, arguments); } catch (e) { console.warn(n + ': ' + e.message); } }; });
    return { apri: apri, chiudi: chiudi, presto: presto, aperta: function () { return su; } };
  })();

  /* ---- menu a tendina */
  /* Il controllo sta nella funzione, cosi' vale da qualunque tasto la si chiami. "Invia comanda" si ferma solo sui tasti: la chiamano da soli anche altri passaggi */
  stampaPreconto = custodita('preconto', stampaPreconto); chiediPreconto = custodita('preconto', chiediPreconto); dividi = custodita('dividi', dividi); allaRomana = custodita('romana', allaRomana); sospendi = custodita('sospendi', sospendi); asporto = custodita('asporto', asporto); svuotaConto = custodita('svuota', svuotaConto); contoFinale = custodita('conto', contoFinale); chiediCf = custodita('cf', chiediCf); chiediFattura = custodita('fattura', chiediFattura);
  avantiTurno = custodita('avanti', avantiTurno); registro = custodita('comande', registro); spostaTavolo = custodita('sposta', spostaTavolo); collegaTavolo = custodita('collega', collegaTavolo); scollegaTavolo = custodita('collega', scollegaTavolo); liberaTavolo = custodita('libera', liberaTavolo); apriCassetto = custodita('cassetto', apriCassetto);
  function chiaveMenu(n) { return Object.keys(BLOCCHI_MENU).filter(function (k) { return BLOCCHI_MENU[k] === n; })[0] || ''; }
  var VOCI = [
    ['Impostazioni', 'Negozio, PayPal, stampante, accessi', function () { Interna.apri(); }],
    ['Archivi', 'Categorie, prodotti, IVA, pagamenti', function () { pagina('Archivi', function (d) { Archivi.apri(d); }); }, 'archivi'],
    ['Statistiche e chiusura', 'Lettura, chiusura giornaliera, storico', function () { pagina('Statistiche', function (d) { Statistiche.apri(d, imp, io.permessi); }); }, 'statistiche'],
    ['Modifica layout', 'Sposta, ingrandisci e rinomina i tasti', function () { if (bloccato()) return; Layout.apri(); }, 'archivi'],
    ['Saldo cliente', 'Controlla e stampa saldo e movimenti', saldoCliente],
    ['Carica credito', 'Ricarica in contanti con scontrino', caricaCredito, 'ricarica'], ['Apri cassetto', 'Senza fare lo scontrino', function () { return apriCassetto(); }], ['Asporti', 'Ordini da ritirare', function () { return elencoAsporti(); }], null,
    ['Questo palmare', 'Nome e funzioni, solo amministratore', function () { if (Rete.giu()) return avviso('Serve la rete.', 'errore'); if (io.ruolo !== 'admin') return avviso(io.operatore ? 'Serve un amministratore: premi Cambia operatore ed entra con il suo PIN.' : 'Lo cambia l’amministratore da una cassa, in Impostazioni, Dispositivi.', 'errore'); Lan.finestraTipo(Lan.uno(Lan.mio), false, function () { location.reload(); }); }],
    ['Vista', 'Grandezza dei tasti e ordine dei prodotti', finestraVista],
    ['Aggiorna prodotti', '', async function () { try { await catalogo(); disegna(); avviso('Prodotti aggiornati'); } catch (e) { avviso(traduci(e), 'errore'); } }],
    ['Dispositivi in rete', 'Nome, indirizzo e collegamento', function () { var v = finestra('Dispositivi in rete', '<div id="disp"></div>', [{ t: 'Chiudi' }], 'larga'); Lan.elenco($('#disp', v), io.ruolo === 'admin' && !Rete.giu()); }],
    ['Collega un dispositivo', 'Un palmare o un’altra cassa', function () { return Locale.finestraCollega(); }, 'server'], ['Cassa principale', 'Indirizzo nella rete locale', function () { return Locale.finestraIp(); }, 'client'], ['Passa alla versione Pro', 'Copia tutto nel cloud', function () { return Locale.versoPro(); }, 'server'],
    ['Permessi del tablet', 'Fotocamera, notifiche, archiviazione, batteria', permessiTablet, 'permessi'],
    ['Prova stampanti', 'ESC/POS e fiscale', function () { var v = finestra('Prova stampanti', '<p id="pst" class="prova" hidden></p><p>Preconti e letture: <b>' + esc(imp.stampante_ip || 'non impostata') + '</b><br>Fiscale: <b>' + (fiscaleSi() ? { custom: 'Custom', xonxoff: 'XON/XOFF' }[imp.fiscale_protocollo] + ' ' + esc(imp.fiscale_ip) + (imp.fiscale_nome ? ' (' + esc(imp.fiscale_nome) + ')' : '') : 'non impostata') + '</b></p>', [{ t: 'Chiudi' }, { t: 'Prova ESC/POS', f: async function () { try { await EscPos.stampa(EscPos.prova(imp).byte, imp); dici('ESC/POS: stampa inviata.'); } catch (e) { dici('ESC/POS: ' + e.message + '.'); } return false; } }].concat(fiscaleSi() ? [{ t: 'Prova fiscale', c: '', f: async function () { dici('Attendi…'); var r = await EscPos.fiscaleComando('prova', imp); dici('Fiscale: ' + r.messaggio + '.'); return false; } }] : [])); function dici(t) { var p = $('#pst', v); p.hidden = false; p.textContent = t; } }],
    ['Sblocca fiscale', 'Annulla uno scontrino rimasto aperto', async function () { if (!fiscaleSi()) return avviso('Fiscale non impostata.', 'errore'); if (!await chiedi('Sbloccare la fiscale?', 'Se c’è uno scontrino aperto non ancora pagato, viene annullato.', 'Sblocca', true)) return; avviso('Attendi…'); var r = await EscPos.fiscaleComando('sblocca', imp); avviso(r.messaggio, r.esito === 'emesso' ? '' : 'errore'); }, 'annulla'],
    ['Cambia fotocamera', '', function () { var u = leggiLocale('renko_cam') === 'user'; salvaLocale('renko_cam', u ? 'environment' : 'user'); avviso('Ora uso la fotocamera ' + (u ? 'posteriore' : 'frontale')); }],
    ['Passa a Spooler Fiscale', 'Stampa da solo le ricariche PayPal', async function () { if (bloccato()) return; if (await chiedi('Passare a Spooler Fiscale?', 'Questo PC smette di fare da cassa e resta in ascolto delle ricariche PayPal. Un conto aperto resta salvato. Per tornare indietro c’è il pulsante “Torna alla cassa”.', 'Passa a Spooler')) window.CassaBridge.modo('spooler'); }, 'modo'],
    [window.CassaBridge && window.CassaBridge.windows ? Locale.attivo() ? 'Stampante di questo PC' : 'Stampante e sito di questo PC' : Locale.attivo() ? 'Tipo di installazione' : 'Indirizzo del sito', '', function () { window.CassaBridge.impostazioni(); }, 'app'], null,
    ['Cambia operatore', 'Blocca la cassa e chiede il PIN', function () { if (!bloccato(true)) blocca(); }, 'oper'],
    ['Esci', '', async function () { if (bloccato() || daSpedire()) return; if (tav) { await lasciaTavolo(); if (daSpedire()) return; } else if (righe.length && !await chiedi('Uscire dalla cassa?', 'Il conto aperto verrà perso. Per conservarlo, sospendilo.', 'Esci', true)) return; await Copia.svuota(); await sb.auth.signOut({ scope: 'local' }); togliLocale('renko_cassa_conto'); togliLocale('renko_operatore'); togliLocale('renko_dentro'); location.reload(); }]
  ];
  /* Icone disegnate apposta, a tratto: nessun file da scaricare */
  var ICONE = { 'Asporti': '<path d="M5 9h14l-1.500 11h-11zM9 9V6a3 3 0 0 1 6 0v3"/>', 'Apri cassetto': '<path d="M5 4h14l2 9H3zM3 13h18v7H3zM9.500 16.500h5"/>', 'Impostazioni': '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>', 'Archivi': '<path d="M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4"/>', 'Statistiche e chiusura': '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>', 'Modifica layout': '<rect x="4" y="4" width="9" height="9" rx="2"/><rect x="16" y="4" width="4" height="4" rx="1"/><rect x="16" y="11" width="4" height="9" rx="1"/><rect x="4" y="16" width="9" height="4" rx="1"/>', 'Saldo cliente': '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18M7 15h4"/>', 'Carica credito': '<rect x="3" y="7" width="13" height="11" rx="2.5"/><path d="M3 11h13M19 5v8M15.5 9h7"/>', 'Vista': '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/>', 'Questo palmare': '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', 'Aggiorna prodotti': '<path d="M19 12a7 7 0 1 1-2-4.9M19 4v4h-4"/>', 'Prova stampanti': '<path d="M7 9V4h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v6H7z"/>', 'Sblocca fiscale': '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.7-1.5"/>', 'Cambia fotocamera': '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.2"/>', 'Passa a Spooler Fiscale': '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', 'Permessi del tablet': '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.500-7-10V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>', 'Dispositivi in rete': '<rect x="3" y="5" width="11" height="8" rx="1.5"/><path d="M6 17h5M8.5 13v4"/><rect x="16" y="9" width="5" height="10" rx="1.2"/>', 'Cambia operatore': '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5l4 3-4 3M20 8h-5"/>', 'Esci': '<path d="M14 4H5v16h9M10 12h10M17 8.5l3.5 3.5L17 15.5"/>', altro: '<rect x="4" y="4" width="16" height="11" rx="2"/><path d="M9 20h6M12 15v5"/>' };
  var TINTA = { 'Impostazioni': '#4b5a60', 'Archivi': '#b7791f', 'Statistiche e chiusura': '#1c7c54', 'Modifica layout': '#5b3f8c', 'Saldo cliente': '#2f5fa8', 'Carica credito': '#c2571a', 'Apri cassetto': '#b3322b', 'Asporti': '#0f6f86' };
  var CON_RETE = ['Impostazioni', 'Archivi', 'Statistiche e chiusura', 'Modifica layout', 'Carica credito', 'Aggiorna prodotti', 'Passa a Spooler Fiscale'];
  function icona(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONE[n] || ICONE.altro) + '</svg>'; }
  function menu(apri) {
    var m = $('#menu'); m.hidden = !apri; $('#bMenu').setAttribute('aria-expanded', String(apri)); if (!apri) return; var gruppo = 0, h = ['', '', ''];
    VOCI.forEach(function (x, i) {
      if (!x) { gruppo++; return; } if (PALM ? ['Vista', 'Aggiorna prodotti', 'Permessi del tablet', 'Indirizzo del sito', 'Cassa principale', 'Cambia operatore', 'Esci', 'Questo palmare'].indexOf(x[0]) < 0 || x[0] === 'Indirizzo del sito' && io.ruolo !== 'admin' : x[0] === 'Questo palmare' || x[0] === 'Vista') return; if (x[3] === 'server' && !(Locale.server() && io.ruolo === 'admin') || x[3] === 'client' && !Locale.client() || x[3] === 'modo' && Locale.attivo()) return; if (x[3] === 'permessi' && !(window.CassaBridge && window.CassaBridge.permessi) || x[3] === 'app' && !window.CassaBridge || x[3] === 'modo' && !(window.CassaBridge && window.CassaBridge.modo) || x[3] === 'oper' && !io.operatore || (x[3] === 'app' || x[3] === 'modo') && io.operatore && io.operatore.ruolo !== 'admin') return;
      var no = vietata(chiaveMenu(x[0]), false) || x[3] && ['app', 'modo', 'oper', 'permessi', 'server', 'client'].indexOf(x[3]) < 0 && !puo(x[3], false), via = !no && Rete.giu() && CON_RETE.indexOf(x[0]) >= 0, t = TINTA[x[0]];
      h[gruppo] += '<button role="menuitem" data-n="' + i + '" class="' + (gruppo ? 'mVoce' : 'mTasto') + (no || via ? ' spento' : '') + '"><i' + (gruppo ? '' : ' style="background:' + (t || '#4b5a60') + ';' + Temi.vari(t || '#4b5a60') + '"') + '>' + icona(x[0]) + '</i><span>' + x[0] + (no ? '<small>Non abilitato</small>' : via ? '<small>Serve la rete</small>' : x[1] ? '<small>' + x[1] + '</small>' : '') + '</span></button>';
    });
    var o = io.operatore; m.innerHTML = '<div class="mTesta"><i style="' + (o ? 'background:' + esc(o.colore) + ';color:' + testoSu(o.colore) : '') + '">' + esc(iniziali(io.nome || '?')) + '</i><span><b>' + esc(io.nome) + '</b><small>' + (o ? (o.ruolo === 'admin' ? 'Amministratore' : 'Cassiere') : io.ruolo === 'admin' ? 'Amministratore' : 'Operatore') + '</small></span></div><div class="mGriglia">' + h[0] + '</div><div class="mLista">' + h[1] + '</div><div class="mPiede">' + h[2] + '</div>';
    $('button', m).focus();
  }
  $('#bMenu').onclick = function (e) { e.stopPropagation(); menu($('#menu').hidden); };
  $('#menu').onclick = function (e) { e.stopPropagation(); var b = e.target.closest('[data-n]'); if (!b) return; menu(false); lancia(VOCI[b.dataset.n]); };
  function lancia(x) { if (vietata(chiaveMenu(x[0]))) return; if (x[3] && ['app', 'modo', 'oper', 'permessi', 'server', 'client'].indexOf(x[3]) < 0 && !puo(x[3])) return; if (Rete.giu() && CON_RETE.indexOf(x[0]) >= 0) return avviso('“' + x[0] + '” torna disponibile con la rete.', 'errore'); return x[2](); }
  document.addEventListener('click', function () { if (!$('#menu').hidden) menu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#menu').hidden) { menu(false); $('#bMenu').focus(); } });
  function permessiTablet() {
    var v = finestra('Permessi del tablet', '<div id="per"></div><p class="nota">App ' + esc(window.CassaBridge.versione()) + ', pagine ' + esc(VERSIONE) + ', motore web ' + esc((/Chrome\/(\d+)/.exec(navigator.userAgent) || [0, 'sconosciuto'])[1]) + '<br>Database del tablet: ' + (function (q) { return q.conti + ' conti, ' + q.ricariche + ' ricariche, ' + q.clienti + ' clienti, ' + q.movimenti + ' movimenti'; })(Copia.numeri()) + (Copia.quando() ? ', aggiornato ' + dataOra(Copia.quando()) : '') + '</p>', [{ t: 'Chiudi' }], 'larga'), L = [['camera', 'Fotocamera', 'Legge il QR della card dei clienti'], ['notifiche', 'Notifiche', 'Avvisa se manca Internet o se uno scontrino non è uscito'], ['archiviazione', 'Archiviazione', 'Salva i file nella cartella Download'], ['batteria', 'Sempre attiva', 'Android non sospende la cassa: serve al dispositivo principale']];
    function dis() { var s = JSON.parse(window.CassaBridge.permessi()); $('#per', v).innerHTML = L.map(function (x) { return '<div class="scelta"><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span><span>' + (s[x[0]] ? et('pagata', 'Consentito') : '<button class="btn piccolo" data-p="' + x[0] + '">Consenti</button>') + '</span></div>'; }).join(''); }
    dis(); window.__permessi = function () { if (document.body.contains(v)) dis(); }; $('#per', v).onclick = function (e) { var b = e.target.closest('[data-p]'); if (b) window.CassaBridge.chiediPermesso(b.dataset.p); };
  }
  function pagina(titolo, f) { $('#titoloPagina').textContent = titolo; $('#corpoPagina').innerHTML = ''; $('#pagina').hidden = false; f($('#corpoPagina')); }
  $('#indietro').onclick = function () { $('#pagina').hidden = true; $('#corpoPagina').innerHTML = ''; disegna(); catalogo().then(function () { if ($('#pagina').hidden && !$('#app').classList.contains('modificaLayout')) disegna(); return aggiornaCliente(); }).catch(function (e) { avviso(traduci(e), 'errore'); }); };
  /* ---- carico del credito in contanti: si cerca il cliente, si scrive la cifra, esce lo scontrino */
  function caricaCredito() {
    if (!puo('ricarica')) return; if (cli) return carica(cli);
    var timer, g = 0, v = finestra('Carica credito', '<input id="qc" placeholder="Nome, telefono, email o numero card" autocomplete="off"><div id="risc" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Ultime ricariche', f: function () { setTimeout(ultimeRicariche, 0); } }, { t: 'Chiudi' }], 'larga');
    async function f() {
      var n = ++g, t = $('#qc', v).value, d = await elencoClienti($('#risc', v), t, 'attivo', function () { return n === g; }, function (c) { return 'Card ' + c.codice + (c.telefono ? ' · ' + esc(c.telefono) : ''); }, function (c) { v.chiudi(); return carica(c); });
      if (n === g && d.length === 1 && /^rc[0-9a-f]{32}$/i.test(t.trim())) { v.chiudi(); carica(d[0]); }
    }
    $('#qc', v).oninput = function () { clearTimeout(timer); timer = setTimeout(f, 250); }; f();
  }
  async function carica(c) {
    if (!puo('ricarica')) return; if (Rete.giu()) return avviso('Senza rete non si può caricare credito: il saldo sta nel cloud.', 'errore'); if (await caricoSospeso()) return;
    var id = nuovoId(), imp1 = 0, ric = 0, campoR = false, bs = '', tentato = false, tagli = (imp.tagli || [20, 50, 100]).slice(0, 5);
    var v = finestra('Carica credito in contanti', '<div class="caricoG"><div><div class="aTesta cliC"><span>' + esc(c.nome + ' ' + c.cognome) + '<small>Badge ' + esc(c.codice) + '</small></span><span class="num"><small>Saldo</small>' + eur(c.saldo) + '</span></div><button type="button" class="visoreC" data-v="i"><small>Credito da caricare</small><b id="cI"></b></button><button type="button" class="visoreC" data-v="r"><small>Contante ricevuto</small><b id="cR"></b></button><div class="cResto" id="cX"></div><p class="prova ko" id="cE" hidden></p></div><div><div class="tasti">' + CIFRE().map(function (k) { return '<button type="button" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div><div class="banconote" id="cT"></div></div></div>',
      [{ t: 'Annulla' }, { t: 'Carica', c: 'verde grande', f: async function () {
        if (imp1 > cent(imp.ricarica_max || 200) && !tentato && !await chiedi('Caricare ' + eur(imp1 / 100) + '?', 'È più del massimo previsto per le ricariche online (' + eur(imp.ricarica_max) + '). Controlla la cifra.', 'Sì, carica')) return false;
        var par = { p_id: id, p_cliente: c.id, p_importo: imp1 / 100, p_ricevuto: (ric || imp1) / 100 }, x; tentato = true; salvaLocale('renko_carico', JSON.stringify({ id: id, nome: c.nome + ' ' + c.cognome, importo: imp1 / 100 }));
        try { x = await Promise.race([rpc('cassa_ricarica', par), new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, 20000); })]); }
        catch (e) {
          if (isRete(e) || !e.code) { $('#cE', v).hidden = false; $('#cE', v).textContent = 'Connessione caduta: non so se il credito è stato caricato. Premi Verifica, non verrà caricato due volte.'; $$('.azioni .btn', v)[1].textContent = 'Verifica'; dis(); return false; }
          togliLocale('renko_carico'); tentato = false; throw e;
        }
        togliLocale('renko_carico'); if (cli && cli.id === c.id) { cli.saldo = Number(x.saldo_dopo); salvaStato(); disConto(); } setTimeout(function () { esitoCarico(x); }, 0);
      } }], 'carico');
    function dis() {
      $('#cI', v).textContent = eur(imp1 / 100); $('#cR', v).textContent = ric ? eur(ric / 100) : 'esatto'; $$('[data-v]', v).forEach(function (b) { b.setAttribute('aria-pressed', String((b.dataset.v === 'r') === campoR)); }); var resto = ric ? ric - imp1 : 0;
      $('#cX', v).innerHTML = ric && resto < 0 ? '<span class="poco">Mancano ' + eur(-resto / 100) + '</span>' : (resto > 0 ? '<span>Resto</span><b>' + eur(resto / 100) + '</b>' : imp1 ? '<span>Nuovo saldo</span><b>' + eur(Number(c.saldo) + imp1 / 100) + '</b>' : '<span>Scrivi la cifra o tocca un taglio.</span>');
      $('#cT', v).innerHTML = (campoR ? [5, 10, 20, 50, 100] : tagli).map(function (t) { return '<button type="button" data-t="' + t + '">' + (t % 1 ? num(t) : t) + ' €</button>'; }).join('');
      $$('.azioni .btn', v)[1].disabled = !imp1 || ric && resto < 0; $$('.tasti button,.banconote button,.visoreC', v).forEach(function (b) { b.disabled = tentato; });
    }
    $('.caricoG', v).onclick = function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return; var x = campoR ? ric : imp1;
      if (b.dataset.v) { campoR = b.dataset.v === 'r'; bs = ''; return dis(); } if (b.dataset.t) bs = ''; if (b.dataset.t) x = campoR ? ric + cent(b.dataset.t) : cent(b.dataset.t); else { bs = batti(bs, b.dataset.k); x = centesimi(bs); } x = Math.min(x, campoR ? 9999900 : 499999); if (campoR) ric = x; else imp1 = x; dis();
    }; dis();
  }
  /* Se il programma si e' chiuso a meta', prima di un nuovo carico si guarda com'e' finito quello di prima */
  async function caricoSospeso() {
    var p = null; try { p = JSON.parse(leggiLocale('renko_carico') || 'null'); } catch (e) { p = null; } if (!p) return false; var x;
    try { x = await rpc('staff_ricarica', { p_conto: p.id }); } catch (e) { avviso('Non riesco a controllare il carico di ' + p.nome + ': ' + traduci(e), 'errore'); return true; }
    togliLocale('renko_carico'); if (x) { esitoCarico(x); return true; }
    await new Promise(function (si) { finestra('Il carico di prima non è passato', '<p>La ricarica di <b>' + esc(p.nome) + '</b> da <b>' + eur(p.importo) + '</b> non risulta registrata: il credito non è stato caricato. Se hai già preso i contanti, ripetila.</p>', [{ t: 'Ho capito', c: '' }]).allaChiusura = si; }); return false;
  }
  function esitoCarico(c) {
    Copia.metti('ricariche', c); Copia.presto();
    var testo = (Number(c.resto) ? '<div class="resto"><span>Resto da dare</span><b>' + eur(c.resto) + '</b></div>' : '') + '<p>' + esc(c.cliente) + ', badge ' + esc(c.codice) + '<br>Saldo dopo la ricarica <b>' + eur(c.saldo_dopo) + '</b></p>', s = EscPos.ricarica(c, imp), no = c.fiscale === 'no';
    var w = finestra('Caricati ' + eur(c.importo), testo + '<p id="st" class="prova" hidden></p>' + (no ? '<pre class="ricevuta">' + esc(s.testo) + '</pre>' : ''), [{ t: no ? 'Ristampa' : 'Copia non fiscale', f: async function () { try { await EscPos.documento(s, imp); avviso('Copia stampata'); } catch (e) { avviso(e.message, 'errore'); } return false; } }, { t: 'Fatto', c: 'verde' }]);
    if (no) return stampa(w, s, 1); if (c.fiscale === 'da_emettere') emetti(w, c).catch(function (e) { c.fiscale_msg = traduci(e); mostraFiscale(w, c); }); else mostraFiscale(w, c);
  }
  function ultimeRicariche() { elencoVivo('Ultime ricariche in contanti', Copia.ricariche, function (c, v) { v.chiudi(); return apriRicarica(c.id); }, 'Ancora nessuna ricarica dalla cassa.'); }
  function esitoCaricoVecchio(c) {
    var s = EscPos.ricarica(c, imp), via = c.stato === 'annullata', az = [{ t: 'Chiudi' }, { t: c.fiscale === 'no' ? 'Ristampa' : 'Copia non fiscale', c: '', f: async function () { await stampa(w, s, 1); return false; } }];
    if (puo('annulla', false)) { if (!via) az.unshift({ t: 'Annulla ricarica', c: 'rosso', f: function () { setTimeout(function () { annullaRicarica(c, function () { Copia.presto(); aggiornaCliente(); }); }, 0); } }); else if (annulloDaFare(c)) az.unshift({ t: 'Annullo fiscale', c: 'rosso', f: function () { setTimeout(function () { finestraAnnullo(c, Copia.presto); }, 0); } }); }
    var w = finestra('Ricarica di ' + eur(c.importo), (via ? '<p class="prova ko">Annullata' + (c.annullata_motivo ? ': ' + esc(c.annullata_motivo) : '') + (c.annullo_fiscale === 'emesso' ? '. Annullo fiscale emesso' + (c.annullo_rif ? ': ' + esc(c.annullo_rif) : '') : annulloDaFare(c) ? '. L’annullo fiscale NON è ancora stampato' : '') + '.</p>' : '') + '<p id="st" class="prova" hidden></p><pre class="ricevuta">' + esc(s.testo) + '</pre>', az);
    if (c.fiscale !== 'no' && !via) mostraFiscale(w, c); return w;
  }
  function saldoCliente() {
    var timer, g = 0, v = finestra('Saldo cliente', '<input id="qs" placeholder="Nome, telefono, email o numero card" autocomplete="off"><div id="riss" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    function f() { var n = ++g; elencoClienti($('#riss', v), $('#qs', v).value, null, function () { return n === g; }, function (c) { return 'Card ' + c.codice + ' · ' + NOMI_STATO[c.stato]; }, apri); }
    async function apri(c) {
      var m = Copia.movimenti(c.id), fresco = false; if (!Rete.giu()) try { m = await ok(sb.from('movimenti').select('*').eq('cliente_id', c.id).order('id', { ascending: false }).limit(15)); fresco = true; } catch (e) { /* bastano quelli salvati qui */ }
      var s = EscPos.saldo(c, m, imp), w = finestra(c.nome + ' ' + c.cognome, (fresco ? '' : '<p class="prova">Senza rete: saldo e movimenti del ' + dataOra(Copia.quando()) + '.</p>') + '<p id="st" class="prova" hidden></p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Chiudi' }, { t: 'Stampa', c: '', f: async function () { await stampa(w, s, 1); return false; } }]);
    }
    $('#qs', v).oninput = function () { clearTimeout(timer); timer = setTimeout(f, 250); }; f();
  }
  $('#rete').onclick = function () { Rete.dettagli(); };
  Rete.collega({
    salva: async function () { if (tav && sporco && !pagando && !inviato) await salvaQui(); },
    /* Il tavolo aperto qui e' tornato nel cloud: da adesso si salva li' */
    aperto: function () { return tav && !pagando ? tav.id : null; },
    legata: function () { if (Sala.aperta()) Sala.apri(); contaSospesi(); },
    tavolo: function (id, v, chiuso) { if (!tav || tav.id !== id) return; if (v) { if (v.versione) { tav.versione = v.versione; tav.vl = 0; } else tav.vl = v.vl; tav.att = null; tav.firme = []; salvaStato(); } else if (!chiuso) { $$('.velo').forEach(function (f) { if (f.chiudi) f.chiudi(); }); nuovo(); Sala.apri(); } },
    cambiata: function (via, m) { if (!via && tav && tav.vl) { if (m && m.versione && m.vl === tav.vl) { tav.versione = m.versione; tav.vl = 0; tav.att = null; tav.firme = []; salvaStato(); } else if (!pagando && !inviato) { sporco = false; ricaricaTavolo(false); } }
      if (via) { contaSospesi(); if (tav && !inviato && !divisione) { sporco = true; salvaQui().catch(function (e) { if (!e.gestito && !e.tornata) avviso(traduci(e), 'errore'); }); } } else { Copia.presto(); if (tav && sporco) pianifica(); inviaEsiti(); if (!righe.length && !tav && !pagando) catalogo().then(disegna, function () { /* al prossimo giro */ }); contaSospesi(); } if ($('#app').hidden) return; disConto(); if (Sala.aperta()) Sala.apri(); }
  });
  /* Nell'app Android le pagine sono gia' dentro l'app: la copia del browser non serve e rallenta */
  if (window.CassaBridge && window.CassaBridge.pagine) { if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(function (l) { l.forEach(function (x) { x.unregister(); }); }).catch(function () { /* niente da togliere */ }); if (window.caches) caches.keys().then(function (l) { l.forEach(function (n) { if (n.indexOf('renko-cassa-') === 0) caches.delete(n); }); }).catch(function () { /* come sopra */ }); }
  else if ('serviceWorker' in navigator && window.isSecureContext && !Locale.attivo()) navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('Copia per lavorare senza rete non creata: ' + e.message); });
  setInterval(function () { if (Rete.giu() || document.hidden || $('#app').hidden) return; Rete.leggiNumeri(); if (Copia.manca() && Sala.ci() && !Sala.aperta()) Sala.fotografa(); }, 30000);
  /* Backup automatico: solo a cassa ferma da due minuti, senza conti in mano */
  window.__backupGiro = function (subito) { return Backup.controlla(imp, function () { return !righe.length && !tav && !pagando && !inviato && !$('.velo') && (subito || Date.now() - ultimoTocco > 120000); }); }; setInterval(function () { window.__backupGiro(); }, 60000);
  /* La copia locale si aggiorna ogni 20 secondi e appena l'app torna davanti */
  setInterval(function () { if (!Rete.giu() && !document.hidden && !$('#app').hidden) Copia.sincronizza(); }, 20000);
  window.__sveglia = function () { if ($('#app').hidden && !$('#blocco')) return; if (Rete.giu()) Rete.torna(); else Rete.controlla().then(function (si) { if (si) Copia.sincronizza(); }); }; document.addEventListener('visibilitychange', function () { if (!document.hidden) window.__sveglia(); });
  setInterval(function () { if (!$('#app').hidden && !righe.length && !document.hidden && !$('.velo') && $('#pagina').hidden && $('#menu').hidden && !tav && !$('#app').classList.contains('modificaLayout')) catalogo().then(disegna, function () { /* riprova dopo */ }); }, 300000);
})();
