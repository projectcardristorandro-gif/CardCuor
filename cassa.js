/* Modalita' cassa: solo conti pagati con card */
(function () {
  var imp = {}, cate = [], prod = [], catSel = null, cli = null, righe = [], idConto = nuovoId(), inviato = false, pagando = false;
  if (!avvia()) return;
  entra();
  async function entra() {
    try {
      var s = (await sb.auth.getSession()).data.session;
      if (!s) { $('#app').hidden = true; return moduloAccesso($('#accesso'), 'Cassa', false, entra); }
      var r = await rpc('mio_ruolo');
      if (!r) { await sb.auth.signOut(); avviso('Account non abilitato alla cassa.', 'errore'); return entra(); }
      await catalogo(); $('#accesso').innerHTML = ''; $('#app').hidden = false; ripristina(); disegna();
    } catch (e) { $('#accesso').innerHTML = '<div class="scheda accesso"><h1>Cassa</h1><p>' + esc(traduci(e)) + '</p><button class="btn largo">Riprova</button></div>'; $('#accesso .btn').onclick = entra; }
  }
  async function tutti(tab, sel) { var o = [], d; do { d = await ok(sb.from(tab).select(sel).order('ordine').order('nome').range(o.length, o.length + 999)); o = o.concat(d); } while (d.length === 1000); return o; }
  async function catalogo() {
    var r = await Promise.all([ok(sb.from('impostazioni').select('*').eq('id', 1).single()), tutti('categorie', '*'), tutti('prodotti', '*')]);
    imp = r[0]; cate = r[1].filter(function (c) { return c.attiva; }); prod = r[2].filter(function (p) { return p.attivo; });
    applicaColore(imp.colore); $('#negozio').textContent = imp.nome_negozio;
    if (!cate.some(function (c) { return c.id === catSel; })) catSel = cate.length ? cate[0].id : null;
    righe = righe.filter(function (x) { var p = trova(x.p); if (p && !p.prezzo_libero) { x.prezzo = Number(p.prezzo); x.nome = p.nome; } return !!p; });
  }
  function trova(id) { return prod.filter(function (p) { return p.id === id; })[0]; }
  function totale() { return righe.reduce(function (t, r) { return t + Math.round(r.prezzo * 100) * r.qta; }, 0) / 100; }
  function memorizza() { salvaLocale('renko_cassa_conto', JSON.stringify({ id: idConto, inviato: inviato, cli: cli, righe: righe })); }
  function ripristina() { try { var d = JSON.parse(leggiLocale('renko_cassa_conto') || 'null'); if (d && d.id && (d.righe.length || d.inviato)) { idConto = d.id; inviato = d.inviato; cli = d.cli; righe = d.righe.filter(function (x) { return trova(x.p); }); if (inviato) avviso('C’è un pagamento da verificare: premi Paga per completarlo.', 'errore'); } } catch (e) { /* conto nuovo */ } }
  function nuovo() { righe = []; cli = null; idConto = nuovoId(); inviato = false; memorizza(); disegna(); }

  function disegna() { disCat(); disProd(); disConto(); }
  function disCat() { $('#cat').innerHTML = cate.map(function (c) { return '<button data-c="' + c.id + '" aria-pressed="' + (c.id === catSel) + '" style="border-left-color:' + esc(c.colore) + '">' + esc(c.nome) + '</button>'; }).join(''); }
  function disProd() {
    var c = cate.filter(function (x) { return x.id === catSel; })[0], l = prod.filter(function (p) { return p.categoria_id === catSel; });
    $('#prod').innerHTML = l.length ? l.map(function (p) { var k = p.colore || c.colore; return '<button data-p="' + p.id + '" style="background:' + esc(k) + ';color:' + testoSu(k) + '">' + esc(p.nome) + '<span>' + (p.prezzo_libero ? 'Prezzo libero' : eur(p.prezzo)) + '</span></button>'; }).join('') : '<p class="vuoto">Nessun prodotto. Aggiungili da Admin, poi premi Aggiorna.</p>';
  }
  function disConto() {
    var t = totale();
    $('#chi').innerHTML = cli ? '<div class="dati"><span><strong>' + esc(cli.nome + ' ' + cli.cognome) + '</strong>Card ' + cli.codice + '</span><b>' + eur(cli.saldo) + '</b></div><button class="testo" id="cambia">Cambia cliente</button>' : '<div class="vuoti"><button class="btn" id="qr">Leggi QR</button><button class="btn chiaro" id="cerca">Cerca cliente</button></div>';
    if (cli) $('#cambia').onclick = cercaCliente; else { $('#qr').onclick = leggiQr; $('#cerca').onclick = cercaCliente; }
    $('#righe').innerHTML = righe.length ? righe.map(function (r, i) { return '<div class="riga"><div>' + esc(r.nome) + '<br><small>' + eur(r.prezzo) + '</small></div><div class="qta"><button data-m="' + i + '" aria-label="Togli uno">−</button><b>' + r.qta + '</b><button data-u="' + i + '" aria-label="Aggiungi uno">+</button></div><b class="num">' + num(r.prezzo * r.qta) + '</b></div>'; }).join('') : '<p class="vuoto">Tocca un prodotto per iniziare il conto.</p>';
    var manca = cli && t > cli.saldo;
    $('#paga').innerHTML = '<div class="tot"><span>Totale</span><b>' + eur(t) + '</b></div>' + (manca ? '<p class="prova">Saldo insufficiente: mancano ' + eur(t - cli.saldo) + '</p>' : '') + '<button class="btn verde" id="ok"' + (cli && t > 0 && (!manca || inviato) ? '' : ' disabled') + '>' + (inviato ? 'Verifica pagamento' : cli ? 'Paga con card' : 'Scegli il cliente') + '</button>' + (righe.length ? '<button class="testo" id="svuota">Svuota conto</button>' : '');
    $('#ok').onclick = conferma; if ($('#svuota')) $('#svuota').onclick = async function () { if (bloccato()) return; if (await chiedi('Svuotare il conto?', 'I prodotti inseriti verranno tolti.', 'Svuota', true)) nuovo(); };
  }
  /* Dopo un pagamento dall'esito incerto il conto non si tocca finche' non e' chiarito */
  function bloccato() { if (inviato || pagando) { avviso('Prima completa la verifica del pagamento.', 'errore'); return true; } return false; }

  $('#cat').onclick = function (e) { var b = e.target.closest('[data-c]'); if (b) { catSel = b.dataset.c; disCat(); disProd(); $('#prod').scrollTop = 0; } };
  $('#prod').onclick = async function (e) {
    var b = e.target.closest('[data-p]'); if (!b || bloccato()) return; var p = trova(b.dataset.p), z = Number(p.prezzo);
    if (p.prezzo_libero) { z = await tastierino(p.nome); if (!z) return; }
    var r = righe.filter(function (x) { return x.p === p.id && x.prezzo === z; })[0]; if (r) r.qta = Math.min(999, r.qta + 1); else righe.push({ p: p.id, nome: p.nome, prezzo: z, qta: 1 });
    memorizza(); disConto(); $('#righe').scrollTop = 99999;
  };
  $('#righe').onclick = function (e) {
    var b = e.target.closest('button'); if (!b || bloccato()) return;
    if (b.dataset.u) righe[b.dataset.u].qta = Math.min(999, righe[b.dataset.u].qta + 1); else if (--righe[b.dataset.m].qta < 1) righe.splice(b.dataset.m, 1);
    memorizza(); disConto();
  };
  function tastierino(nome) {
    return new Promise(function (ris) {
      var c = 0, esito = 0, v = finestra(nome, '<div class="visore">0,00 €</div><div class="tasti">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map(function (k) { return '<button type="button">' + k + '</button>'; }).join('') + '</div>', [{ t: 'Annulla' }, { t: 'Aggiungi', c: '', f: function () { if (!c) return false; esito = c / 100; } }]);
      $('.tasti', v).onclick = function (e) { var k = e.target.textContent; if (e.target.tagName !== 'BUTTON') return; c = k === '⌫' ? Math.floor(c / 10) : Math.min(999900, Number(String(c) + k)); $('.visore', v).textContent = eur(c / 100); };
      v.allaChiusura = function () { ris(esito); };
    });
  }

  function scegli(c) {
    if (c.stato !== 'attivo') { avviso('Card ' + NOMI_STATO[c.stato].toLowerCase() + ': non si può usare.', 'errore'); return false; }
    c.saldo = Number(c.saldo); cli = { id: c.id, nome: c.nome, cognome: c.cognome, codice: c.codice, saldo: c.saldo }; memorizza(); disConto(); return true;
  }
  async function daToken(t) {
    if (bloccato()) return false;
    try { var d = await rpc('staff_cerca_clienti', { p_testo: t }); if (!d.length) { avviso('QR non riconosciuto.', 'errore'); return false; } return scegli(d[0]); } catch (e) { avviso(traduci(e), 'errore'); return false; }
  }
  function cercaCliente() {
    if (bloccato()) return; var giro = 0, timer;
    var v = finestra('Cerca cliente', '<input id="q" placeholder="Nome, telefono, email o numero card" autocomplete="off"><div id="ris" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    async function cerca() {
      var g = ++giro, t = $('#q', v).value.trim(); if (/^rc[0-9a-f]{32}$/i.test(t)) { if (await daToken(t)) v.chiudi(); else $('#q', v).value = ''; return; }
      try { var d = await rpc('staff_cerca_clienti', { p_testo: t, p_stato: 'attivo' }); if (g !== giro) return;
        $('#ris', v).innerHTML = d.length ? d.map(function (c, i) { return '<button class="scelta" data-i="' + i + '"><span><b>' + esc(c.nome + ' ' + c.cognome) + '</b><small>Card ' + c.codice + (c.telefono ? ' · ' + esc(c.telefono) : '') + '</small></span><b>' + eur(c.saldo) + '</b></button>'; }).join('') + (d.length === 50 ? '<p class="nota">Primi 50 risultati: scrivi il nome per restringere.</p>' : '') : '<p class="vuoto">Nessun cliente attivo trovato.</p>';
        $('#ris', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (b && scegli(d[b.dataset.i])) v.chiudi(); };
      } catch (e) { $('#ris', v).innerHTML = '<p class="vuoto">' + esc(traduci(e)) + '</p>'; }
    }
    $('#q', v).oninput = function () { clearTimeout(timer); timer = setTimeout(cerca, 250); }; cerca();
  }
  async function leggiQr() {
    if (bloccato()) return; var flusso = null, vivo = true;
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
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#app').hidden) return; var ora = Date.now(); if (ora - ult > 300) buf = ''; ult = ora;
    if (e.key === 'Enter') { if (/^rc[0-9a-f]{32}$/i.test(buf)) { e.preventDefault(); daToken(buf); } buf = ''; } else if (e.key.length === 1) buf += e.key;
  }, true);

  function conferma() {
    if (inviato) return conBlocco($('#ok'), paga);
    var t = totale();
    finestra('Confermi il pagamento?', '<h3>' + esc(cli.nome + ' ' + cli.cognome) + ' · card ' + cli.codice + '</h3><table class="confronto"><tr><td>Saldo</td><td class="num">' + eur(cli.saldo) + '</td></tr><tr><td>Conto</td><td class="num">−' + eur(t) + '</td></tr><tr><td>Restano</td><td class="num">' + eur(cli.saldo - t) + '</td></tr></table>', [{ t: 'Indietro' }, { t: 'Conferma e stampa', c: 'verde', f: paga }]);
  }
  async function paga() {
    if (pagando) return; pagando = true; inviato = true; memorizza(); var c;
    try {
      c = await Promise.race([rpc('cassa_paga', { p_conto: idConto, p_cliente: cli.id, p_righe: righe.map(function (r) { return { prodotto_id: r.p, qta: r.qta, prezzo: r.prezzo }; }) }),
        new Promise(function (x, no) { setTimeout(function () { no(new Error('timeout')); }, 20000); })]);
    } catch (e) {
      pagando = false;
      if (isRete(e) || !e.code) { disConto(); avviso('Connessione caduta: non so se il pagamento è passato. Premi “Verifica pagamento”, non verrà scalato due volte.', 'errore'); return; }
      inviato = false; memorizza();                       // rifiutato dal cloud: nulla e' stato scalato
      try { var a = await rpc('staff_cerca_clienti', { p_testo: String(cli.codice) }); if (a[0] && a[0].id === cli.id) cli.saldo = Number(a[0].saldo); } catch (x) { /* resta il vecchio */ }
      disConto(); throw e;
    }
    pagando = false; nuovo(); esito(c);
  }
  function esito(c) {
    var s = EscPos.conto(c, imp, false);
    var v = finestra('Pagato: ' + eur(c.totale), '<p>' + esc(c.cliente) + ' · restano <b>' + eur(c.saldo_dopo) + '</b></p><p id="st" class="prova">Stampa in corso…</p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Ristampa', f: async function () { await stampa(v, EscPos.conto(c, imp, true), 1); return false; } }, { t: 'Nuovo conto', c: 'verde' }]);
    stampa(v, s, Number(imp.stampante_copie) || 1);
  }
  async function stampa(v, s, copie) {
    var st = $('#st', v); st.hidden = false; st.textContent = 'Stampa in corso…';
    if (!window.CassaBridge) { st.innerHTML = 'Stampa ESC/POS disponibile solo dall’app Android. <button class="testo">Stampa dal browser</button>'; $('button', st).onclick = function () { window.print(); }; return; }
    try { for (var i = 0; i < copie; i++) await EscPos.stampa(s.byte, imp); st.textContent = 'Scontrino stampato.'; } catch (e) { st.textContent = 'Il pagamento è registrato, ma la stampa non è riuscita: ' + e.message + '. Controlla la stampante e premi Ristampa.'; }
  }
  $('#bConti').onclick = function () {
    conBlocco(this, async function () {
      var d = await ok(sb.from('conti').select('id,numero,totale,stato,creato_il,clienti(nome,cognome)').order('creato_il', { ascending: false }).limit(40));
      var v = finestra('Ultimi conti', d.length ? d.map(function (c) { return '<button class="scelta" data-i="' + c.id + '"><span><b>N. ' + c.numero + ' · ' + esc(c.clienti.nome + ' ' + c.clienti.cognome) + '</b><small>' + dataOra(c.creato_il) + (c.stato === 'annullato' ? ' · ANNULLATO' : '') + '</small></span><b>' + eur(c.totale) + '</b></button>'; }).join('') : '<p class="vuoto">Ancora nessun conto.</p>', [{ t: 'Chiudi' }], 'larga');
      $('.corpo', v).onclick = async function (e) { var b = e.target.closest('[data-i]'); if (!b) return; conBlocco(b, async function () { var c = await rpc('staff_conto', { p_conto: b.dataset.i }); var s = EscPos.conto(c, imp, true); var w = finestra('Conto n. ' + c.numero, '<p id="st" class="prova" hidden></p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Chiudi' }, { t: 'Ristampa', c: '', f: async function () { await stampa(w, s, 1); return false; } }]); }); };
    });
  };
  $('#bAgg').onclick = function () { conBlocco(this, async function () { await catalogo(); disegna(); avviso('Prodotti aggiornati'); }); };
  $('#bMenu').onclick = function () {
    var cam = leggiLocale('renko_cam') === 'user';
    var az = [{ t: 'Chiudi' }, { t: 'Esci', f: async function () { if (bloccato()) return false; await sb.auth.signOut(); togliLocale('renko_cassa_conto'); location.reload(); } },
      { t: cam ? 'Usa fotocamera posteriore' : 'Usa fotocamera frontale', f: function () { salvaLocale('renko_cam', cam ? 'environment' : 'user'); avviso('Fotocamera cambiata'); } },
      { t: 'Prova stampante', c: '', f: async function () { await EscPos.stampa(EscPos.prova(imp).byte, imp); avviso('Stampa inviata'); return false; } }];
    if (window.CassaBridge) az.splice(1, 0, { t: 'Indirizzo del sito', f: function () { window.CassaBridge.impostazioni(); } });
    finestra('Menu cassa', '<p>Stampante: <b>' + esc(imp.stampante_ip ? imp.stampante_ip + ':' + imp.stampante_porta : 'non impostata') + '</b> · carta ' + (Number(imp.stampante_colonne) === 32 ? '58' : '80') + ' mm</p><p class="nota">Sito v' + VERSIONE + (window.CassaBridge ? ' · App ' + esc(window.CassaBridge.versione()) : ' · browser') + '</p>', az);
  };
  function rete() { $('#rete').hidden = navigator.onLine; } window.addEventListener('online', rete); window.addEventListener('offline', rete); rete();
  setInterval(function () { if (!$('#app').hidden && !righe.length && !document.hidden && !$('.velo')) catalogo().then(disegna, function () { /* riprova dopo */ }); }, 300000);
})();
