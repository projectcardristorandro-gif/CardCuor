/* Modalita' cassa: solo conti pagati con card */
(function () {
  if (window.CassaBridge && window.CassaBridge.spoolerAttivo) { location.replace('spooler.html'); return; }      // questo PC lavora come spooler
  var imp = {}, io = { permessi: [] }, cate = [], prod = [], vari = [], stam = [], metodi = [], pag = [], aggiornaPag = null, catSel = null, cli = null, righe = [], sconto = null, idConto = nuovoId(), inviato = false, pagando = false;
  if (!avvia()) return;
  entra();
  async function entra() {
    try {
      var s = (await sb.auth.getSession()).data.session;
      if (!s) { $('#app').hidden = true; return moduloAccesso($('#accesso'), 'Cassa', false, entra); }
      var r = await rpc('mio_profilo');
      if (!r) { await sb.auth.signOut(); entra(); return avviso('Account non abilitato alla cassa.', 'errore'); }
      io = r; await catalogo(); $('#accesso').innerHTML = ''; $('#app').hidden = false; ripristina(); disegna();
    } catch (e) { $('#accesso').innerHTML = '<div class="scheda accesso"><h1>Cassa</h1><p>' + esc(traduci(e)) + '</p><button class="btn largo">Riprova</button></div>'; $('#accesso .btn').onclick = entra; }
  }
  async function catalogo() {
    var r = await Promise.all([ok(sb.from('impostazioni').select('*').eq('id', 1).single()), tutti('categorie'), tutti('prodotti'), tutti('varianti'), tutti('stampanti'), tutti('pagamenti')]);
    imp = r[0]; cate = r[1].filter(function (c) { return c.attiva; }); prod = r[2].filter(function (p) { return p.attivo && cate.some(function (c) { return c.id === p.categoria_id; }); }); vari = r[3].filter(function (x) { return x.attiva; }); stam = r[4]; metodi = r[5].filter(function (x) { return x.attivo; });
    applicaColore(imp.colore); $('#negozio').textContent = imp.nome_negozio;
    if (!cate.some(function (c) { return c.id === catSel; })) catSel = cate.length ? cate[0].id : null;
    if (!inviato) allinea(); contaSospesi(); inviaEsiti();
  }
  /* Riporta nel conto aperto i prezzi e le varianti attuali */
  function allinea() {
    var tolti = 0; righe = righe.filter(function (x) { var p = trova(x.p); if (!p) { tolti++; return false; } if (p.prezzo_libero ? x.base === undefined : true) x.base = p.prezzo_libero ? x.prezzo : Number(p.prezzo); x.nome = p.nome; x.v = (x.v || []).filter(function (id) { return variante(id); }); prezza(x); return true; });
    if (tolti) avviso('Tolti dal conto ' + tolti + ' prodotti non più disponibili.', 'errore');
  }
  function variante(id) { return vari.filter(function (x) { return x.id === id; })[0]; }
  function prezza(x) { x.prezzo = Math.round((x.base + x.v.reduce(function (t, id) { return t + Number(variante(id).prezzo); }, 0)) * 100) / 100; }
  function fiscaleSi() { return imp.fiscale_protocollo && imp.fiscale_protocollo !== 'nessuna'; }
  function puo(c, detto) { var si = io.permessi.indexOf(c) >= 0; if (!si && detto !== false) avviso('Il tuo account non è abilitato. Chiedi all’amministratore.', 'errore'); return si; }
  function trova(id) { return prod.filter(function (p) { return p.id === id; })[0]; }
  function lordo() { return righe.reduce(function (t, r) { return t + Math.round(r.prezzo * 100) * r.qta; }, 0) / 100; }
  function valSconto() { if (!sconto) return 0; var l = lordo(); return Math.min(l, sconto.tipo === 'perc' ? Math.round(l * sconto.v) / 100 : sconto.v); }
  function totale() { return Math.round((lordo() - valSconto()) * 100) / 100; }
  function memorizza() { salvaLocale('renko_cassa_conto', JSON.stringify({ id: idConto, inviato: inviato, cli: cli, righe: righe, sconto: sconto, pag: pag })); }
  function ripristina() { try { var d = JSON.parse(leggiLocale('renko_cassa_conto') || 'null'); if (d && d.id && (d.righe.length || d.inviato)) { idConto = d.id; inviato = d.inviato; cli = d.cli; righe = d.righe; righe.forEach(function (x) { x.v = x.v || []; x.nota = x.nota || ''; if (x.base === undefined) x.base = x.prezzo; }); sconto = d.sconto || null; pag = d.inviato ? d.pag || [] : []; if (!inviato) allinea(); if (inviato) avviso('C’è un pagamento da verificare: premi Paga per completarlo.', 'errore'); } } catch (e) { /* conto nuovo */ } }
  function nuovo() { righe = []; cli = null; sconto = null; pag = []; idConto = nuovoId(); inviato = false; memorizza(); disegna(); }

  function disegna() { disCat(); disProd(); disConto(); }
  function disCat() { $('#cat').innerHTML = cate.map(function (c) { return '<button data-c="' + c.id + '" aria-pressed="' + (c.id === catSel) + '" style="border-left-color:' + esc(c.colore) + '">' + esc(c.nome) + '</button>'; }).join(''); }
  function disProd() {
    var c = cate.filter(function (x) { return x.id === catSel; })[0], l = prod.filter(function (p) { return p.categoria_id === catSel; });
    $('#prod').innerHTML = l.length ? l.map(function (p) { var k = p.colore || c.colore; return '<button data-p="' + p.id + '" style="background:' + esc(k) + ';color:' + testoSu(k) + '">' + esc(p.nome) + '<span>' + (p.prezzo_libero ? 'Prezzo libero' : eur(p.prezzo)) + '</span></button>'; }).join('') : '<p class="vuoto">Nessun prodotto. Aggiungili da Admin, poi premi Aggiorna.</p>';
  }
  function disConto() {
    var t = totale();
    $('#chi').innerHTML = cli ? '<div class="dati"><span><strong>' + esc(cli.nome + ' ' + cli.cognome) + '</strong>Card ' + cli.codice + '</span><b>' + eur(cli.saldo) + '</b></div><div><button class="testo" id="cambia">Cambia</button> <button class="testo" id="senza">Senza cliente</button></div>' : '<div class="vuoti"><button class="btn" id="qr">Leggi QR</button><button class="btn chiaro" id="cerca">Cerca cliente</button></div>';
    if (cli) { $('#cambia').onclick = function () { cercaCliente(); }; $('#senza').onclick = function () { if (bloccato()) return; cli = null; memorizza(); disConto(); }; } else { $('#qr').onclick = leggiQr; $('#cerca').onclick = function () { cercaCliente(); }; }
    $('#righe').innerHTML = righe.length ? righe.map(function (r, i) { var ex = r.v.map(function (id) { var x = variante(id); return x ? x.nome : ''; }).concat(r.nota || []).filter(Boolean).join(' · ');
      return '<div class="riga"><button class="nomeRiga" data-r="' + i + '"><b>' + esc(r.nome) + '</b>' + (ex ? '<em>' + esc(ex) + '</em>' : '') + '<small>' + eur(r.prezzo) + ' · modifica</small></button><div class="qta"><button data-m="' + i + '" aria-label="Togli uno">−</button><b>' + r.qta + '</b><button data-u="' + i + '" aria-label="Aggiungi uno">+</button></div><b class="num">' + num(r.prezzo * r.qta) + '</b></div>'; }).join('') : '<p class="vuoto">Tocca un prodotto per iniziare il conto.</p>';
    var sc = valSconto();
    $('#paga').innerHTML = (righe.length ? '<div class="strumenti"><button id="preconto">Preconto</button><button id="sconto">' + (sconto ? 'Cambia sconto' : 'Sconto') + '</button><button id="sospendi">Sospendi</button><button id="svuota">Svuota</button></div>' : '') +
      (sc ? '<div class="parz"><span>Subtotale</span><span>' + eur(lordo()) + '</span></div><div class="parz"><span>Sconto' + (sconto.tipo === 'perc' ? ' ' + String(sconto.v).replace('.', ',') + '%' : '') + '</span><span>−' + eur(sc) + '</span></div>' : '') + '<div class="tot"><span>Totale</span><b>' + eur(t) + '</b></div>' + '<button class="btn verde" id="ok"' + (inviato || t > 0 ? '' : ' disabled') + '>' + (inviato ? 'Verifica pagamento' : 'Paga') + '</button>';
    $('#ok').onclick = conferma; if (!righe.length) return;
    $('#preconto').onclick = function () { conBlocco(this, stampaPreconto); }; $('#sconto').onclick = scegliSconto; $('#sospendi').onclick = sospendi;
    $('#svuota').onclick = async function () { if (bloccato()) return; if (await chiedi('Svuotare il conto?', 'I prodotti inseriti verranno tolti.', 'Svuota', true)) nuovo(); };
  }
  /* Dopo un pagamento dall'esito incerto il conto non si tocca finche' non e' chiarito */
  function bloccato() { if (inviato || pagando) { avviso('Prima completa la verifica del pagamento.', 'errore'); return true; } return false; }

  $('#cat').onclick = function (e) { var b = e.target.closest('[data-c]'); if (b) { catSel = b.dataset.c; disCat(); disProd(); $('#prod').scrollTop = 0; } };
  $('#prod').onclick = function (e) { var b = e.target.closest('[data-p]'); if (b) aggiungi(b.dataset.p); };
  async function aggiungi(id) {
    if (bloccato()) return; var p = trova(id), z = Number(p.prezzo);
    if (p.prezzo_libero) { z = await tastierino(p.nome); if (!z) return; }
    var r = righe.filter(function (x) { return x.p === p.id && x.base === z && !x.v.length && !x.nota; })[0]; if (r) r.qta = Math.min(999, r.qta + 1); else righe.push({ p: p.id, nome: p.nome, base: z, prezzo: z, qta: 1, v: [], nota: '' });
    memorizza(); disConto(); $('#righe').scrollTop = 99999;
  }
  $('#righe').onclick = function (e) {
    var b = e.target.closest('button'); if (!b || bloccato()) return; if (b.dataset.r) return modificaRiga(Number(b.dataset.r));
    if (b.dataset.u) righe[b.dataset.u].qta = Math.min(999, righe[b.dataset.u].qta + 1); else if (--righe[b.dataset.m].qta < 1) righe.splice(b.dataset.m, 1);
    if (!righe.length) sconto = null; memorizza(); disConto();
  };
  function modificaRiga(i) {
    var r = righe[i], p = trova(r.p), l = vari.filter(function (x) { return !x.categoria_id || x.categoria_id === p.categoria_id; });
    var v = finestra(r.nome, '<div class="due">' + campo('Quantità', 'qta', r.qta, 'type="number" min="1" max="999" inputmode="numeric"') + campo('Nota', 'nota', r.nota, 'maxlength="120" placeholder="Per esempio: ben cotto"') + '</div>' + (l.length ? '<p class="nota">Varianti</p><div class="varianti">' + l.map(function (x) { return '<button type="button" data-v="' + x.id + '" aria-pressed="' + (r.v.indexOf(x.id) >= 0) + '">' + esc(x.nome) + (Number(x.prezzo) ? '<small>' + (x.prezzo > 0 ? '+' : '') + eur(x.prezzo) + '</small>' : '') + '</button>'; }).join('') + '</div>' : ''),
      [{ t: 'Togli dal conto', c: 'rosso', f: function () { righe.splice(i, 1); if (!righe.length) sconto = null; memorizza(); disConto(); } }, { t: 'Indietro' }, { t: 'Salva', c: '', f: function (w) {
        var q = Number(val(w, 'qta')); if (!(q >= 1 && q <= 999 && q % 1 === 0)) { avviso('Quantità non valida.', 'errore'); return false; } var nv = $$('[data-v][aria-pressed=true]', w).map(function (b) { return b.dataset.v; });
        var prova = { base: r.base, v: nv }; prezza(prova); if (prova.prezzo < 0) { avviso('Il prezzo non può essere negativo.', 'errore'); return false; } r.qta = q; r.v = nv; r.nota = val(w, 'nota').trim(); r.prezzo = prova.prezzo; memorizza(); disConto(); } }]);
    v.onclick = function (e) { var b = e.target.closest('[data-v]'); if (b) b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); };
  }
  async function stampaPreconto() {
    var s = EscPos.preconto(righe.map(function (r) { return { qta: r.qta, nome: r.nome, prezzo: r.prezzo, dett: r.v.map(function (id) { return variante(id).nome; }).concat(r.nota || []).filter(Boolean).join(', ') }; }), valSconto(), totale(), cli ? cli.nome + ' ' + cli.cognome : '', imp);
    if (!await EscPos.pronto()) { finestra('Preconto', '<p class="prova">' + esc(EscPos.manca()) + '.</p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Chiudi' }, { t: 'Stampa dal browser', c: '', f: function () { window.print(); return false; } }]); return; }
    try { await EscPos.stampa(s.byte, imp); avviso('Preconto stampato'); } catch (e) { throw new Error('Preconto non stampato: ' + e.message); }
  }
  function scegliSconto() {
    if (bloccato() || !puo('sconto')) return;
    var v = finestra('Sconto sul conto', '<p>Subtotale <b>' + eur(lordo()) + '</b></p><div class="tagli">' + [5, 10, 15, 20, 50].map(function (x) { return '<button type="button" data-x="' + x + '">' + x + '%</button>'; }).join('') + '</div><div class="due">' + campo('Altra percentuale', 'perc', '', 'inputmode="decimal"') + campo('Oppure importo €', 'eur', '', 'inputmode="decimal"') + '</div>', [{ t: 'Togli sconto', f: function () { sconto = null; memorizza(); disConto(); } }, { t: 'Indietro' }, { t: 'Applica', c: '', f: function (w) {
      var a = val(w, 'perc').trim(), b = val(w, 'eur').trim(), z = leggiImporto(a || b); if (!!a === !!b || !(z > 0) || (a ? z >= 100 : z >= lordo())) { avviso('Scrivi una percentuale sotto 100 oppure un importo inferiore al conto.', 'errore'); return false; } sconto = { tipo: a ? 'perc' : 'eur', v: z }; memorizza(); disConto(); } }]);
    $('.tagli', v).onclick = function (e) { var b = e.target.closest('[data-x]'); if (b) { sconto = { tipo: 'perc', v: Number(b.dataset.x) }; memorizza(); disConto(); v.chiudi(); } };
  }
  /* ---- conti sospesi: stanno nel cloud, quindi non si perdono */
  async function contaSospesi() { try { var d = await ok(sb.from('sospesi').select('id')); $('#bSosp').textContent = 'Sospesi' + (d.length ? ' (' + d.length + ')' : ''); } catch (e) { /* al prossimo aggiornamento */ } }
  function sospendi() {
    if (bloccato()) return;
    finestra('Sospendi il conto', campo('Nome o tavolo', 'nome', cli ? cli.nome + ' ' + cli.cognome : '', 'maxlength="40"'), [{ t: 'Indietro' }, { t: 'Sospendi', c: '', f: async function (v) { var n = val(v, 'nome').trim(); if (!n) { avviso('Scrivi un nome per ritrovarlo.', 'errore'); return false; } var r = await sb.from('sospesi').insert({ id: idConto, nome: n, totale: totale(), dati: { cli: cli, righe: righe, sconto: sconto }, operatore_nome: io.nome }); if (r.error && r.error.code !== '23505') throw r.error; nuovo(); contaSospesi(); avviso('Conto sospeso'); } }]);
  }
  $('#bSosp').onclick = function () {
    if (bloccato()) return;
    conBlocco(this, async function () {
      var d = await ok(sb.from('sospesi').select('*').order('creato_il')), v = finestra('Conti sospesi', d.length ? d.map(function (c, i) { return '<div class="scelta"><span><b>' + esc(c.nome) + '</b><small>' + dataOra(c.creato_il) + ' · ' + esc(c.operatore_nome) + '</small></span><span><b>' + eur(c.totale) + '</b> <button class="btn piccolo chiaro" data-x="' + i + '">Elimina</button> <button class="btn piccolo" data-i="' + i + '">Riprendi</button></span></div>'; }).join('') : '<p class="vuoto">Nessun conto sospeso.</p>', [{ t: 'Chiudi' }], 'larga');
      $('.corpo', v).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; conBlocco(b, async function () {
        var c = d[b.dataset.i || b.dataset.x]; if (b.dataset.i && righe.length) return avviso('Prima paga, sospendi o svuota il conto aperto.', 'errore'); if (b.dataset.x && !await chiedi('Eliminare il conto “' + c.nome + '”?', 'I prodotti inseriti andranno persi.', 'Elimina', true)) return;
        var t = await ok(sb.from('sospesi').delete().eq('id', c.id).select()); contaSospesi(); v.chiudi(); if (!t.length) return avviso('Questo conto è già stato ripreso.', 'errore'); if (b.dataset.x) return avviso('Conto eliminato');
        righe = c.dati.righe; sconto = c.dati.sconto; cli = null; idConto = nuovoId(); allinea(); memorizza(); disConto();
        if (c.dati.cli) { try { var a = await rpc('staff_cerca_clienti', { p_testo: String(c.dati.cli.codice) }); if (a[0] && a[0].id === c.dati.cli.id) scegli(a[0]); } catch (x) { avviso('Conto ripreso: scegli di nuovo il cliente.', 'errore'); } }
      }); };
    });
  };
  $('#bCerca').onclick = function () {
    var v = finestra('Cerca prodotto', '<input id="qp" placeholder="Nome o codice a barre" autocomplete="off"><div id="risp" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    function f() { var t = $('#qp', v).value.trim().toLowerCase(), l = prod.filter(function (p) { return !t || p.nome.toLowerCase().indexOf(t) >= 0 || p.barcode === t; }).slice(0, 60); $('#risp', v).innerHTML = l.map(function (p) { return '<button class="scelta" data-p="' + p.id + '"><b>' + esc(p.nome) + '</b><b>' + (p.prezzo_libero ? 'Libero' : eur(p.prezzo)) + '</b></button>'; }).join('') || '<p class="vuoto">Nessun prodotto trovato.</p>'; }
    $('#qp', v).oninput = f; f(); $('#risp', v).onclick = function (e) { var b = e.target.closest('[data-p]'); if (b) { v.chiudi(); aggiungi(b.dataset.p); } };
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
    c.saldo = Number(c.saldo); cli = { id: c.id, nome: c.nome, cognome: c.cognome, codice: c.codice, saldo: c.saldo }; memorizza(); disConto(); if (aggiornaPag) aggiornaPag(); return true;
  }
  async function daToken(t) {
    if (bloccato()) return false;
    try { var d = await rpc('staff_cerca_clienti', { p_testo: t }); if (!d.length) { avviso('QR non riconosciuto.', 'errore'); return false; } return scegli(d[0]); } catch (e) { avviso(traduci(e), 'errore'); return false; }
  }
  function cercaCliente(poi) {
    if (bloccato()) return; var giro = 0, timer;
    var v = finestra('Cerca cliente', '<input id="q" placeholder="Nome, telefono, email o numero card" autocomplete="off"><div id="ris" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    async function cerca() {
      var g = ++giro, t = $('#q', v).value.trim(); if (/^rc[0-9a-f]{32}$/i.test(t)) { if (await daToken(t)) v.chiudi(); else $('#q', v).value = ''; return; }
      try { var d = await rpc('staff_cerca_clienti', { p_testo: t, p_stato: 'attivo' }); if (g !== giro) return;
        $('#ris', v).innerHTML = d.length ? d.map(function (c, i) { return '<button class="scelta" data-i="' + i + '"><span><b>' + esc(c.nome + ' ' + c.cognome) + '</b><small>Card ' + c.codice + (c.telefono ? ' · ' + esc(c.telefono) : '') + '</small></span><b>' + eur(c.saldo) + '</b></button>'; }).join('') + (d.length === 50 ? '<p class="nota">Primi 50 risultati: scrivi il nome per restringere.</p>' : '') : '<p class="vuoto">Nessun cliente attivo trovato.</p>';
        $('#ris', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (b && scegli(d[b.dataset.i])) { v.chiudi(); if (poi) poi(); } };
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
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#app').hidden || !$('#pagina').hidden || ($('.velo') && !aggiornaPag)) return; var ora = Date.now(); if (ora - ult > 300) buf = ''; ult = ora;
    if (e.key === 'Enter') { if (/^rc[0-9a-f]{32}$/i.test(buf)) { e.preventDefault(); daToken(buf); } else if (buf.length > 3 && !aggiornaPag) { var c = buf, p = prod.filter(function (x) { return x.barcode === c; })[0]; e.preventDefault(); if (p) aggiungi(p.id); else avviso('Codice ' + c + ' non trovato.', 'errore'); } buf = ''; } else if (e.key.length === 1) buf += e.key;
  }, true);

  function conferma() { if (inviato) return conBlocco($('#ok'), paga); pag = []; finestraPagamento(); }
  /* ---- pagamento: uno o piu' metodi, con resto sui contanti. Importi in centesimi */
  function cent(x) { return Math.round(Number(x) * 100); }
  function finestraPagamento() {
    var T = cent(totale()), dig = 0, cash = metodi.filter(function (m) { return m.tipo === 'contanti'; })[0];
    if (!metodi.length) return avviso('Nessun pagamento attivo: creali in Archivi → Pagamenti.', 'errore');
    var v = finestra('Pagamento', '<div class="pagG"><div id="pRie"></div><div><div class="visore" id="pVis"></div><div class="tasti" id="pTas">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map(function (k) { return '<button type="button">' + k + '</button>'; }).join('') + '</div>' + (cash ? '<div class="banconote" id="pBan">' + [5, 10, 20, 50, 100].map(function (x) { return '<button type="button" data-b="' + x + '">' + x + ' €</button>'; }).join('') + '</div>' : '') + '</div><div class="metodi" id="pMet">' + metodi.map(function (m) { return '<button type="button" data-m="' + m.id + '" style="background:' + esc(m.colore) + ';color:' + testoSu(m.colore) + '">' + esc(m.nome) + '</button>'; }).join('') + '</div></div>',
      [{ t: 'Indietro' }, { t: fiscaleSi() ? 'Emetti scontrino' : 'Conferma e stampa', c: 'verde grande', f: paga }], 'pagamento');
    aggiornaPag = dis; v.allaChiusura = function () { aggiornaPag = null; if (!inviato) pag = []; };
    function messo() { return pag.reduce(function (t, p) { return t + p.importo; }, 0); }
    function trovaM(id) { return metodi.filter(function (m) { return m.id === id; })[0]; }
    function dis() {
      var resta = T - messo(), resto = pag.reduce(function (t, p) { return t + p.ricevuto - p.importo; }, 0);
      $('#pRie', v).innerHTML = '<div class="tot"><span>Totale</span><b>' + eur(T / 100) + '</b></div>' + (cli ? '<p class="nota">' + esc(cli.nome + ' ' + cli.cognome) + ' · saldo card ' + eur(cli.saldo) + '</p>' : '') +
        pag.map(function (p, i) { return '<div class="voceP"><span>' + esc(trovaM(p.id).nome) + '</span><b>' + eur(p.ricevuto / 100) + '</b><button type="button" data-t="' + i + '" aria-label="Togli ' + esc(trovaM(p.id).nome) + '">×</button></div>'; }).join('') +
        (resta > 0 ? '<div class="tot resta"><span>Da pagare</span><b>' + eur(resta / 100) + '</b></div><p class="nota">Tocca il pagamento per saldare tutto, oppure scrivi prima un importo.</p>' : '<div class="tot bene"><span>' + (resto ? 'Resto' : 'Pagato') + '</span><b>' + (resto ? eur(resto / 100) : '✓') + '</b></div>');
      $('#pVis', v).textContent = eur((dig || Math.max(resta, 0)) / 100); $('#pVis', v).classList.toggle('grigio', !dig);
      var ok = $$('.azioni .btn', v)[1]; ok.disabled = resta !== 0; $$('#pMet button, #pBan button', v).forEach(function (b) { b.disabled = resta <= 0; });
    }
    function metti(m, scritto) {
      var resta = T - messo(); if (resta <= 0) return;
      if ((m.tipo === 'card' || m.chiede_cliente) && !cli) { var d0 = dig; cercaCliente(function () { dig = d0; metti(m, scritto); }); return; }
      var x = scritto || dig || resta, p = { id: m.id, importo: Math.min(x, resta), ricevuto: 0 };
      if (m.tipo === 'card') { var disp = cent(cli.saldo) - pag.reduce(function (t, y) { return t + (trovaM(y.id).tipo === 'card' ? y.importo : 0); }, 0); if (disp <= 0) { avviso('Il saldo della card è finito.', 'errore'); return; } if (disp < p.importo) { p.importo = disp; avviso('Saldo card insufficiente: usati ' + eur(disp / 100) + ', scegli come pagare il resto.', 'errore'); } }
      else if (m.tipo !== 'contanti' && x > resta) avviso('Importo ridotto a quello da pagare: il resto si dà solo sui contanti.');
      p.ricevuto = m.tipo === 'contanti' ? x : p.importo; dig = 0;
      var u = pag.filter(function (y) { return y.id === m.id; })[0]; if (u) { u.importo += p.importo; u.ricevuto += p.ricevuto; } else pag.push(p); dis();
    }
    v.onclick = function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.m) metti(trovaM(b.dataset.m)); else if (b.dataset.b) metti(cash, Number(b.dataset.b) * 100); else if (b.dataset.t) { pag.splice(b.dataset.t, 1); dis(); }
      else if (b.parentNode.id === 'pTas') { var k = b.textContent; dig = k === '⌫' ? Math.floor(dig / 10) : Math.min(9999900, Number(String(dig) + k)); dis(); }
    };
    dis();
  }
  async function paga() {
    if (pagando) return; pagando = true; inviato = true; memorizza(); var c;
    try {
      c = await Promise.race([rpc('cassa_paga', { p_conto: idConto, p_cliente: cli ? cli.id : null, p_righe: righe.map(function (r) { return { prodotto_id: r.p, qta: r.qta, prezzo: r.base, varianti: r.v, nota: r.nota }; }), p_sconto: valSconto(), p_pagamenti: pag.map(function (p) { return { id: p.id, importo: p.importo / 100, ricevuto: p.ricevuto / 100 }; }) }),
        new Promise(function (x, no) { setTimeout(function () { no(new Error('timeout')); }, 20000); })]);
    } catch (e) {
      pagando = false;
      if (isRete(e) || !e.code) { disConto(); avviso('Connessione caduta: non so se il pagamento è passato. Premi “Verifica pagamento”, non verrà scalato due volte.', 'errore'); return; }
      inviato = false; memorizza();                       // rifiutato dal cloud: nulla e' stato scalato
      if (cli) { try { var a = await rpc('staff_cerca_clienti', { p_testo: String(cli.codice) }); if (a[0] && a[0].id === cli.id) cli.saldo = Number(a[0].saldo); } catch (x) { /* resta il vecchio */ } }
      disConto(); if (aggiornaPag) aggiornaPag(); throw e;
    }
    pagando = false; nuovo(); esito(c);
  }
  function comande(c) {
    var g = {}; c.righe.forEach(function (r) { var p = trova(r.prodotto_id), k = p && cate.filter(function (x) { return x.id === p.categoria_id; })[0]; if (k && k.stampante_id) (g[k.stampante_id] = g[k.stampante_id] || []).push(r); });
    return stam.filter(function (x) { return g[x.id]; }).map(function (x) { return { st: x, righe: g[x.id] }; });
  }
  /* ---- scontrino FISCALE: lo stato sta nel cloud, quindi non puo' uscire due volte */
  function esitiInSospeso() { try { return JSON.parse(leggiLocale('renko_fiscale_esiti') || '[]'); } catch (e) { return []; } }
  async function registraEsito(c, r) {
    var p = { p_conto: c.id, p_esito: r.esito, p_rif: r.rif || '', p_msg: r.messaggio || '' };
    try { c.fiscale = await rpc('fiscale_esito', p); c.fiscale_rif = p.p_rif; c.fiscale_msg = p.p_msg; }
    catch (e) { if (e.code && !isRete(e)) throw e; salvaLocale('renko_fiscale_esiti', JSON.stringify(esitiInSospeso().concat(p))); c.fiscale = p.p_esito; c.fiscale_rif = p.p_rif; c.fiscale_msg = p.p_msg; }
  }
  async function inviaEsiti() { var l = esitiInSospeso(); while (l.length) { try { await rpc('fiscale_esito', l[0]); } catch (e) { if (isRete(e) || !e.code) return; } l.shift(); salvaLocale('renko_fiscale_esiti', JSON.stringify(l)); } }
  setInterval(function () { if (esitiInSospeso().length) inviaEsiti(); }, 15000);
  async function emetti(v, c) {
    if (!window.CassaBridge || !window.CassaBridge.fiscale) { c.fiscale_msg = window.CassaBridge ? 'Aggiorna l’app: questa versione non stampa sulla fiscale' : 'La fiscale stampa solo dall’app Renko Card Cassa'; return mostraFiscale(v, c); }
    var l; try { l = await rpc('fiscale_inizia', { p_conto: c.id }); } catch (e) { try { var x = await rpc('staff_conto', { p_conto: c.id }); c.fiscale = x.fiscale; c.fiscale_rif = x.fiscale_rif; } catch (y) { /* resta lo stato noto */ } c.fiscale_msg = traduci(e); return mostraFiscale(v, c); }
    $('#st', v).className = 'prova'; $('#st', v).hidden = false; $('#st', v).textContent = 'Scontrino fiscale in corso… non spegnere e non chiudere.';
    l.azione = 'scontrino'; var r = await EscPos.fiscale(l); await registraEsito(c, r); mostraFiscale(v, c);
  }
  function mostraFiscale(v, c) {
    var st = $('#st', v), b = [], t = c.fiscale_msg || ''; st.hidden = false;
    if (!document.body.contains(v) && c.fiscale !== 'emesso') avviso('Conto n. ' + c.numero + ': scontrino fiscale da controllare in Ultimi conti.', 'errore');
    if (c.fiscale === 'emesso') { st.className = 'prova bene'; st.textContent = t || 'Scontrino fiscale emesso' + (c.fiscale_rif ? ': ' + c.fiscale_rif : '') + '.'; if (/^Inviato senza conferma/.test(t) && puo('annulla', false)) b.push(['Non è uscito', no]); }
    else if (c.fiscale === 'incerto' || c.fiscale === 'in_corso') { st.className = 'prova ko'; st.textContent = (t || 'Non so se lo scontrino fiscale è uscito. Guarda la fiscale') + '.'; b.push(['È uscito', function () { return registraEsito(c, { esito: 'emesso', messaggio: 'Confermato dall’operatore' }); }], ['Non è uscito', no]); }
    else { st.className = 'prova ko'; st.textContent = 'Scontrino fiscale NON emesso' + (t ? ': ' + t : '') + '.'; b.push(['Emetti scontrino fiscale', function () { return emetti(v, c); }]); }
    async function no() { if (!await chiedi('Lo scontrino non è uscito?', 'Controlla bene la carta e il giornale della fiscale: dopo la conferma potrai emetterlo di nuovo.', 'Non è uscito', true)) return; await registraEsito(c, { esito: 'errore', messaggio: 'Non uscito, confermato dall’operatore' }); }
    var d = document.createElement('div'); d.className = 'azioniFiscale'; b.forEach(function (x) { var k = document.createElement('button'); k.className = 'btn piccolo'; k.textContent = x[0]; k.onclick = function () { conBlocco(k, async function () { await x[1](); mostraFiscale(v, c); }); }; d.appendChild(k); }); if (b.length) st.appendChild(d);
  }
  function testaEsito(c) {
    return (Number(c.resto) ? '<div class="resto"><span>Resto da dare</span><b>' + eur(c.resto) + '</b></div>' : '') + '<p>' + c.pagamenti.map(function (p) { return esc(p.nome) + ' ' + eur(p.ricevuto); }).join(' · ') + (c.cliente ? '<br>' + esc(c.cliente) + (c.saldo_dopo !== null ? ' · restano <b>' + eur(c.saldo_dopo) + '</b> sulla card' : '') : '') + '</p>';
  }
  function esito(c) {
    if (c.fiscale && c.fiscale !== 'no') {
      var cf = c.gia_registrato ? [] : comande(c), w = finestra('Pagato: ' + eur(c.totale), testaEsito(c) + (c.gia_registrato && comande(c).length ? '<p class="prova">Pagamento già registrato prima: controlla se le comande sono uscite.</p>' : '') + '<p id="st" class="prova" hidden></p><div id="stc"></div>', [{ t: 'Ristampa comande', f: async function () { await stampaComande(w, c, comande(c), true); return false; } }, { t: 'Nuovo conto', c: 'verde' }]);
      if (!comande(c).length) $('.azioni .btn', w).hidden = true; stampaComande(w, c, cf, false);
      if (c.fiscale === 'da_emettere') emetti(w, c).catch(function (e) { c.fiscale_msg = traduci(e); mostraFiscale(w, c); }); else mostraFiscale(w, c); return;
    }
    var s = EscPos.conto(c, imp, false), co = c.gia_registrato ? [] : comande(c), v = finestra('Pagato: ' + eur(c.totale), testaEsito(c) + (c.gia_registrato && comande(c).length ? '<p class="prova">Pagamento già registrato prima: controlla se le comande sono uscite.</p>' : '') + '<p id="st" class="prova">Stampa in corso…</p><div id="stc"></div><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Ristampa comande', f: async function () { await stampaComande(v, c, comande(c), true); return false; } }, { t: 'Ristampa', f: async function () { await stampa(v, EscPos.conto(c, imp, true), 1); return false; } }, { t: 'Nuovo conto', c: 'verde' }]);
    if (!comande(c).length) $('.azioni .btn', v).hidden = true;
    stampaComande(v, c, co, false); stampa(v, s, Number(imp.stampante_copie) || 1);
  }
  async function stampaComande(v, c, l, copia) {
    var d = $('#stc', v); d.innerHTML = '';
    for (var i = 0; i < l.length; i++) { var p = document.createElement('p'); p.className = 'prova'; d.appendChild(p); try { await EscPos.stampa(EscPos.comanda(c, l[i].righe, l[i].st, copia).byte, EscPos.conStampante(l[i].st)); p.textContent = 'Comanda ' + l[i].st.nome + ' stampata.'; } catch (e) { p.classList.add('ko'); p.textContent = 'Comanda ' + l[i].st.nome + ' NON stampata: ' + e.message + '. Avvisa a voce o premi Ristampa comande.'; } }
  }
  async function stampa(v, s, copie) {
    var st = $('#st', v); st.hidden = false; st.textContent = 'Stampa in corso…';
    if (!await EscPos.pronto()) { st.innerHTML = 'Scontrino non stampato. ' + esc(EscPos.manca()) + '. <button class="testo">Stampa dal browser</button>'; $('button', st).onclick = function () { window.print(); }; return; }
    try { for (var i = 0; i < copie; i++) await EscPos.stampa(s.byte, imp); st.textContent = 'Scontrino stampato.'; } catch (e) { st.textContent = 'Il pagamento è registrato, ma la stampa non è riuscita: ' + e.message + '. Controlla la stampante e premi Ristampa.'; }
  }
  $('#bConti').onclick = function () {
    conBlocco(this, async function () {
      var d = await ok(sb.from('conti').select('id,numero,totale,stato,fiscale,creato_il,clienti(nome,cognome)').order('creato_il', { ascending: false }).limit(40));
      var v = finestra('Ultimi conti', d.length ? d.map(function (c) { return '<button class="scelta" data-i="' + c.id + '"><span><b>N. ' + c.numero + ' · ' + esc(nomeCli(c.clienti)) + '</b><small>' + dataOra(c.creato_il) + (c.stato === 'annullato' ? ' · ANNULLATO' : '') + (c.stato === 'pagato' && ['da_emettere', 'in_corso', 'errore', 'incerto'].indexOf(c.fiscale) >= 0 ? ' · <b class="daFare">SCONTRINO FISCALE DA CONTROLLARE</b>' : '') + '</small></span><b>' + eur(c.totale) + '</b></button>'; }).join('') : '<p class="vuoto">Ancora nessun conto.</p>', [{ t: 'Chiudi' }], 'larga');
      $('.corpo', v).onclick = async function (e) { var b = e.target.closest('[data-i]'); if (!b) return; conBlocco(b, async function () { var c = await rpc('staff_conto', { p_conto: b.dataset.i }); var s = EscPos.conto(c, imp, true); var w = finestra('Conto n. ' + c.numero, '<p id="st" class="prova" hidden></p><pre class="ricevuta">' + esc(s.testo) + '</pre>', (c.stato === 'pagato' && puo('annulla', false) ? [{ t: 'Annulla conto', c: 'rosso', f: function () { v.chiudi(); setTimeout(function () { annullaConto(c, aggiornaCliente); }, 0); } }] : []).concat([{ t: 'Chiudi' }, { t: c.fiscale === 'no' ? 'Ristampa' : 'Copia non fiscale', c: '', f: async function () { try { await EscPos.stampa(s.byte, imp); avviso('Copia stampata'); } catch (e) { avviso(e.message, 'errore'); } return false; } }])); if (c.fiscale !== 'no' && c.stato === 'pagato') mostraFiscale(w, c); }); };
    });
  };
  async function aggiornaCliente() { if (!cli || inviato) return; try { var a = await rpc('staff_cerca_clienti', { p_testo: String(cli.codice) }); if (a[0] && a[0].id === cli.id) scegli(a[0]); } catch (e) { /* il saldo si controlla comunque al pagamento */ } }

  /* ---- menu a tendina */
  var VOCI = [
    ['Impostazioni', 'Negozio, PayPal, stampante, accessi', function () { location.href = 'admin.html?da=cassa#impostazioni'; }],
    ['Archivi', 'Categorie, prodotti, IVA, pagamenti', function () { pagina('Archivi', function (d) { Archivi.apri(d); }); }, 'archivi'],
    ['Statistiche e chiusura', 'Lettura, chiusura giornaliera, storico', function () { pagina('Statistiche', function (d) { Statistiche.apri(d, imp, io.permessi); }); }, 'statistiche'],
    ['Saldo cliente', 'Controlla e stampa saldo e movimenti', saldoCliente], null,
    ['Aggiorna prodotti', '', async function () { try { await catalogo(); disegna(); avviso('Prodotti aggiornati'); } catch (e) { avviso(traduci(e), 'errore'); } }],
    ['Prova stampanti', 'ESC/POS e fiscale', function () { var v = finestra('Prova stampanti', '<p id="pst" class="prova" hidden></p><p>Preconti e letture: <b>' + esc(imp.stampante_ip || 'non impostata') + '</b><br>Fiscale: <b>' + (fiscaleSi() ? { custom: 'Custom', xonxoff: 'XON/XOFF' }[imp.fiscale_protocollo] + ' ' + esc(imp.fiscale_ip) : 'non impostata') + '</b></p>', [{ t: 'Chiudi' }, { t: 'Prova ESC/POS', f: async function () { try { await EscPos.stampa(EscPos.prova(imp).byte, imp); dici('ESC/POS: stampa inviata.'); } catch (e) { dici('ESC/POS: ' + e.message + '.'); } return false; } }].concat(fiscaleSi() ? [{ t: 'Prova fiscale', c: '', f: async function () { dici('Attendi…'); var r = await EscPos.fiscaleComando('prova', imp); dici('Fiscale: ' + r.messaggio + '.'); return false; } }] : [])); function dici(t) { var p = $('#pst', v); p.hidden = false; p.textContent = t; } }],
    ['Sblocca fiscale', 'Annulla uno scontrino rimasto aperto', async function () { if (!fiscaleSi()) return avviso('Fiscale non impostata.', 'errore'); if (!await chiedi('Sbloccare la fiscale?', 'Se c’è uno scontrino aperto non ancora pagato, viene annullato.', 'Sblocca', true)) return; avviso('Attendi…'); var r = await EscPos.fiscaleComando('sblocca', imp); avviso(r.messaggio, r.esito === 'emesso' ? '' : 'errore'); }, 'annulla'],
    ['Cambia fotocamera', '', function () { var u = leggiLocale('renko_cam') === 'user'; salvaLocale('renko_cam', u ? 'environment' : 'user'); avviso('Ora uso la fotocamera ' + (u ? 'posteriore' : 'frontale')); }],
    ['Passa a Spooler Fiscale', 'Stampa da solo le ricariche PayPal', async function () { if (bloccato()) return; if (await chiedi('Passare a Spooler Fiscale?', 'Questo PC smette di fare da cassa e resta in ascolto delle ricariche PayPal. Un conto aperto resta salvato. Per tornare indietro c’è il pulsante “Torna alla cassa”.', 'Passa a Spooler')) window.CassaBridge.modo('spooler'); }, 'modo'],
    [window.CassaBridge && window.CassaBridge.windows ? 'Stampante e sito di questo PC' : 'Indirizzo del sito', '', function () { window.CassaBridge.impostazioni(); }, 'app'], null,
    ['Esci', '', async function () { if (bloccato()) return; if (righe.length && !await chiedi('Uscire dalla cassa?', 'Il conto aperto verrà perso. Per conservarlo, sospendilo.', 'Esci', true)) return; await sb.auth.signOut({ scope: 'local' }); togliLocale('renko_cassa_conto'); location.reload(); }]
  ];
  function menu(apri) {
    var m = $('#menu'); m.hidden = !apri; $('#bMenu').setAttribute('aria-expanded', String(apri)); if (!apri) return;
    m.innerHTML = '<p>' + esc(io.nome) + '<small>' + (io.ruolo === 'admin' ? 'Amministratore' : 'Operatore') + '</small></p>' + VOCI.map(function (x, i) { if (!x) return '<hr>'; if (x[3] === 'app') { if (!window.CassaBridge) return ''; } if (x[3] === 'modo' && !(window.CassaBridge && window.CassaBridge.modo)) return ''; var no = x[3] && x[3] !== 'app' && x[3] !== 'modo' && !puo(x[3], false); return '<button role="menuitem" data-n="' + i + '"' + (no ? ' class="spento"' : '') + '>' + x[0] + (no ? '<small>Account non abilitato</small>' : x[1] ? '<small>' + x[1] + '</small>' : '') + '</button>'; }).join('') + '<p><small>Sito v' + VERSIONE + (window.CassaBridge ? ' · ' + (window.CassaBridge.windows ? 'App Windows' : 'App') + ' v' + esc(window.CassaBridge.versione()) : '') + '</small></p>';
    $('button', m).focus();
  }
  $('#bMenu').onclick = function (e) { e.stopPropagation(); menu($('#menu').hidden); };
  $('#menu').onclick = function (e) { e.stopPropagation(); var b = e.target.closest('[data-n]'); if (!b) return; var x = VOCI[b.dataset.n]; menu(false); if (x[3] && x[3] !== 'app' && x[3] !== 'modo' && !puo(x[3])) return; x[2](); };
  document.addEventListener('click', function () { if (!$('#menu').hidden) menu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#menu').hidden) { menu(false); $('#bMenu').focus(); } });
  function pagina(titolo, f) { $('#titoloPagina').textContent = titolo; $('#corpoPagina').innerHTML = ''; $('#pagina').hidden = false; f($('#corpoPagina')); }
  $('#indietro').onclick = function () { conBlocco(this, async function () { try { await catalogo(); } finally { $('#pagina').hidden = true; $('#corpoPagina').innerHTML = ''; disegna(); } await aggiornaCliente(); }); };
  function saldoCliente() {
    var timer, g = 0, v = finestra('Saldo cliente', '<input id="qs" placeholder="Nome, telefono, email o numero card" autocomplete="off"><div id="riss" style="margin-top:12px;min-height:220px"></div>', [{ t: 'Chiudi' }], 'larga');
    async function f() { var n = ++g; try { var d = await rpc('staff_cerca_clienti', { p_testo: $('#qs', v).value }); if (n !== g) return; $('#riss', v).innerHTML = d.map(function (c, i) { return '<button class="scelta" data-i="' + i + '"><span><b>' + esc(c.nome + ' ' + c.cognome) + '</b><small>Card ' + c.codice + ' · ' + NOMI_STATO[c.stato] + '</small></span><b>' + eur(c.saldo) + '</b></button>'; }).join('') || '<p class="vuoto">Nessun cliente trovato.</p>'; $('#riss', v).onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) conBlocco(b, function () { return apri(d[b.dataset.i]); }); }; } catch (e) { $('#riss', v).innerHTML = '<p class="vuoto">' + esc(traduci(e)) + '</p>'; } }
    async function apri(c) { var m = await ok(sb.from('movimenti').select('*').eq('cliente_id', c.id).order('id', { ascending: false }).limit(15)), s = EscPos.saldo(c, m, imp), w = finestra(c.nome + ' ' + c.cognome, '<p id="st" class="prova" hidden></p><pre class="ricevuta">' + esc(s.testo) + '</pre>', [{ t: 'Chiudi' }, { t: 'Stampa', c: '', f: async function () { await stampa(w, s, 1); return false; } }]); }
    $('#qs', v).oninput = function () { clearTimeout(timer); timer = setTimeout(f, 250); }; f();
  }
  function rete() { $('#rete').hidden = navigator.onLine; } window.addEventListener('online', rete); window.addEventListener('offline', rete); rete();
  setInterval(function () { if (!$('#app').hidden && !righe.length && !document.hidden && !$('.velo') && $('#pagina').hidden && $('#menu').hidden) catalogo().then(disegna, function () { /* riprova dopo */ }); }, 300000);
})();
