/* Sito del cliente: iscrizione, card, ricarica PayPal */
(function () {
  var conf = {}, card = null, importo = null, vista = $('#vista'), recupero = false, inPagamento = false, sdk = null;
  if (!avvia()) { vista.innerHTML = '<div class="scheda">Sito non ancora collegato.</div>'; return; }
  $('#esci').onclick = async function () { await sb.auth.signOut(); card = null; location.reload(); };
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') { recupero = true; setTimeout(nuovaPassword, 0); } });
  parti();

  async function parti() {
    try {
      conf = await rpc('config_pubblica'); applicaColore(conf.colore);
      $('#negozio').textContent = conf.nome_negozio; document.title = conf.nome_negozio + ' · Card';
      var s = (await sb.auth.getSession()).data.session;
      if (recupero) return;
      if (!s) return accesso(/errore|error/.test(location.hash) ? 'Il link non è più valido: accedi o richiedine uno nuovo.' : '');
      $('#esci').hidden = false; await carica(s);
    } catch (e) { vista.innerHTML = '<div class="scheda"><h2>Non riesco a collegarmi</h2><p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button></div>'; $('.btn', vista).onclick = function () { location.reload(); }; }
  }

  function accesso(msg, iscr) {
    vista.innerHTML = '<div class="scheda"><div class="schede2" role="tablist"><button role="tab" aria-selected="' + !iscr + '">Accedi</button><button role="tab" aria-selected="' + !!iscr + '">Iscriviti</button></div>' +
      '<h1>' + (iscr ? 'Crea la tua card' : 'Bentornato') + '</h1><p>' + esc(msg || conf.messaggio_home) + '</p><form>' +
      (iscr ? '<div class="due"><label>Nome<input name="nome" autocomplete="given-name" maxlength="60" required></label><label>Cognome<input name="cognome" autocomplete="family-name" maxlength="60" required></label></div><label>Telefono<input name="tel" type="tel" autocomplete="tel" maxlength="30" required></label>' : '') +
      '<label>Email<input name="e" type="email" autocomplete="email" required></label><label>Password<input name="p" type="password" minlength="8" autocomplete="' + (iscr ? 'new-password' : 'current-password') + '" required></label>' +
      (iscr ? privacy() : '') + '<button class="btn largo">' + (iscr ? 'Iscriviti' : 'Accedi') + '</button></form>' + (iscr ? '' : '<button class="testo" id="dim">Password dimenticata?</button>') + '</div>';
    var t = $$('.schede2 button', vista); t[0].onclick = function () { accesso(); }; t[1].onclick = function () { accesso('', true); };
    var f = $('form', vista);
    f.onsubmit = function (ev) {
      ev.preventDefault();
      conBlocco($('.btn', f), async function () {
        if (!iscr) { await ok(sb.auth.signInWithPassword({ email: f.e.value.trim(), password: f.p.value })); return parti(); }
        var r = await ok(sb.auth.signUp({ email: f.e.value.trim(), password: f.p.value, options: { emailRedirectTo: location.href.split(/[?#]/)[0], data: { nome: f.nome.value.trim(), cognome: f.cognome.value.trim(), telefono: f.tel.value.trim(), privacy: true } } }));
        if (r.session) return parti();
        vista.innerHTML = '<div class="scheda"><h1>Controlla la posta</h1><p>Se l’indirizzo <b>' + esc(f.e.value) + '</b> è corretto, ti è arrivato un link per confermare l’iscrizione. Guarda anche nello spam.</p><button class="btn">Ho confermato, accedi</button></div>';
        $('.btn', vista).onclick = function () { accesso(); };
      });
    };
    if ($('#dim')) $('#dim').onclick = function () {
      if (!f.e.reportValidity()) return;
      conBlocco(this, async function () { await ok(sb.auth.resetPasswordForEmail(f.e.value.trim(), { redirectTo: location.href.split(/[?#]/)[0] })); avviso('Se l’email è registrata, riceverai un link per cambiare password.'); });
    };
  }
  function privacy() {
    var l = linkSicuro(conf.privacy_url);
    return '<label class="spunta"><input type="checkbox" name="priv" required><span>Ho letto l’' + (l ? '<a href="' + esc(l) + '" target="_blank" rel="noopener">informativa privacy</a>' : 'informativa privacy') + ' e accetto il trattamento dei dati per la gestione della card.</span></label>';
  }
  function nuovaPassword() {
    vista.innerHTML = '<div class="scheda"><h1>Nuova password</h1><form><label>Password<input name="p" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn largo">Salva</button></form></div>';
    var f = $('form', vista); f.onsubmit = function (ev) { ev.preventDefault(); conBlocco($('.btn', f), async function () { await ok(sb.auth.updateUser({ password: f.p.value })); recupero = false; history.replaceState(null, '', location.pathname); avviso('Password cambiata'); parti(); }); };
  }

  async function carica(sessione) {
    card = await rpc('mia_card');
    if (!card && sessione) {
      var m = sessione.user.user_metadata || {};
      if (!m.nome || !m.cognome || !m.privacy) return completa(m);
      await rpc('cliente_registra', { p_nome: m.nome, p_cognome: m.cognome, p_telefono: m.telefono || '', p_privacy: true });
      card = await rpc('mia_card');
    }
    disegna();
    if (sessione) rpc('paypal_verifica_mie').then(aggiorna, function () { /* riprova da solo piu' tardi */ });
  }
  function completa(m) {
    vista.innerHTML = '<div class="scheda"><h1>Completa la tua card</h1><form><label>Nome<input name="nome" maxlength="60" required value="' + esc(m.nome) + '"></label><label>Cognome<input name="cognome" maxlength="60" required value="' + esc(m.cognome) + '"></label><label>Telefono<input name="tel" type="tel" maxlength="30" value="' + esc(m.telefono) + '"></label>' + privacy() + '<button class="btn largo">Conferma</button></form></div>';
    var f = $('form', vista); f.onsubmit = function (ev) { ev.preventDefault(); conBlocco($('.btn', f), async function () { await rpc('cliente_registra', { p_nome: f.nome.value, p_cognome: f.cognome.value, p_telefono: f.tel.value, p_privacy: true }); await carica(); }); };
  }
  async function aggiorna() {
    if (!card || inPagamento || document.hidden) return;
    try { var n = await rpc('mia_card'); if (!inPagamento && JSON.stringify(n) !== JSON.stringify(card)) { var stato = card.stato; card = n; if (stato !== n.stato) disegna(); else { $('#saldo').textContent = eur(n.saldo); movimenti(); } } } catch (e) { /* al prossimo giro */ }
  }
  setInterval(aggiorna, 20000); document.addEventListener('visibilitychange', aggiorna);

  function disegna() {
    var attivo = card.stato === 'attivo';
    var h = '<section class="tessera"><div class="su"><div><div>' + esc(card.nome + ' ' + card.cognome) + '</div><div class="saldo" id="saldo">' + eur(card.saldo) + '</div></div><div class="num"><small>Card n.</small><div class="codice">' + card.codice + '</div></div></div>' +
      (attivo ? '<div class="qr" id="qr"></div>' : '<div class="qr"><h2>' + (card.stato === 'in_attesa' ? 'Iscrizione in attesa' : 'Card bloccata') + '</h2><p>' + (card.stato === 'in_attesa' ? 'Il negozio deve ancora approvare la tua card. Qui comparirà il codice QR.' : 'Rivolgiti al negozio per riattivarla.') + '</p></div>') + '</section>';
    if (attivo) h += '<section class="scheda" id="ricarica"></section>';
    vista.innerHTML = h + '<section class="scheda"><h2>Movimenti</h2><div id="mov"></div></section>';
    movimenti();
    if (!attivo) return;
    var q = RenkoLib.qrcode(0, 'M'); q.addData(card.card_token); q.make();
    $('#qr').innerHTML = q.createSvgTag({ scalable: true, margin: 2 }) + '<span class="nota">Mostra questo codice in cassa</span>';
    ricarica();
  }
  function movimenti() {
    $('#mov').innerHTML = (Number(card.in_verifica) ? '<p class="prova">Una ricarica PayPal è in verifica: il saldo si aggiorna da solo.</p>' : '') + (card.movimenti.length ? '<ul class="elenco">' + card.movimenti.map(function (m) {
      return '<li><span>' + esc(NOMI_TIPO[m.tipo]) + '<small>' + dataOra(m.creato_il) + '</small></span><span class="num ' + (m.importo > 0 ? 'piu' : 'meno') + '">' + (m.importo > 0 ? '+' : '') + eur(m.importo) + '</span></li>'; }).join('') + '</ul>' : '<p class="nota">Ancora nessun movimento.</p>');
  }
  function ricarica() {
    var r = $('#ricarica');
    if (!conf.paypal_attivo) { r.innerHTML = '<h2>Ricarica</h2><p>Puoi ricaricare in contanti direttamente in cassa.</p>'; return; }
    r.innerHTML = '<h2>Ricarica online</h2>' + (conf.paypal_ambiente === 'sandbox' ? '<p class="prova">Modalità di prova: nessun pagamento reale.</p>' : '') + '<div class="tagli">' +
      conf.tagli.map(function (t) { return '<button type="button" data-t="' + t + '" aria-pressed="false">' + (t % 1 ? num(t) : t) + ' €</button>'; }).join('') + '</div><label>Altro importo (da ' + eur(conf.ricarica_min) + ' a ' + eur(conf.ricarica_max) + ')<input id="altro" inputmode="decimal" placeholder="Per esempio 25"></label><div id="pulsanti-pp"></div><p class="nota" id="aiuto">Scegli un importo per vedere i metodi di pagamento.</p>';
    function scegli(v) {
      importo = v >= conf.ricarica_min && v <= conf.ricarica_max ? v : null;
      $$('[data-t]', r).forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.t) === importo)); });
      $('#pulsanti-pp').hidden = !importo; $('#aiuto').textContent = importo ? 'Puoi pagare con il conto PayPal o con una carta. In cassa puoi ricaricare in contanti.' : 'Scegli un importo per vedere i metodi di pagamento.';
      if (importo) mostraPaypal();
    }
    $$('[data-t]', r).forEach(function (b) { b.onclick = function () { $('#altro').value = ''; scegli(Number(b.dataset.t)); }; });
    $('#altro').oninput = function () { scegli(leggiImporto(this.value)); };
  }
  function caricaSdk() {
    if (!sdk) sdk = new Promise(function (si, no) {
      var s = document.createElement('script'); s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(conf.paypal_client_id) + '&currency=EUR&locale=it_IT&intent=capture';
      s.onload = function () { if (window.paypal && typeof window.paypal.Buttons === 'function') return si(); sdk = null; s.remove(); no(new Error('PayPal non si è avviato. Ricarica la pagina e riprova.')); }; s.onerror = function () { sdk = null; no(new Error('PayPal non si carica. Controlla la connessione e riprova.')); }; document.head.appendChild(s);
    });
    return sdk;
  }
  async function mostraPaypal() {
    var d = $('#pulsanti-pp'); if (d.dataset.fatto) return; d.dataset.fatto = '1';
    try {
      await caricaSdk();
      await window.paypal.Buttons({
        style: { layout: 'vertical', shape: 'rect', label: 'pay' },
        createOrder: async function () { if (!importo) throw new Error('Scegli un importo'); inPagamento = true; return rpc('paypal_crea', { p_importo: importo }); },
        onApprove: async function (dati, azioni) {
          var e;
          try { e = await rpc('paypal_conferma', { p_ordine: dati.orderID }); } catch (x) { e = { stato: 'in_verifica' }; }
          if (e.stato === 'rifiutata') return azioni.restart();
          inPagamento = false; card = await rpc('mia_card').catch(function () { return card; }); disegna(); window.scrollTo(0, 0);
          if (e.stato === 'pagata') finestra('Ricarica completata', '<p>Il tuo saldo è ora di <b>' + eur(card.saldo) + '</b>.</p>', [{ t: 'Chiudi', c: '' }]);
          else if (e.stato === 'in_verifica') finestra('Pagamento in verifica', '<p>Stiamo aspettando la conferma di PayPal. Il saldo si aggiorna da solo: <b>non ripetere il pagamento</b>.</p>', [{ t: 'Ho capito', c: '' }]);
          else finestra('Ricarica da controllare', '<p>Il pagamento non risulta corretto. Contatta il negozio prima di riprovare.</p>', [{ t: 'Chiudi', c: '' }]);
        },
        onCancel: function () { inPagamento = false; avviso('Pagamento annullato: non è stato addebitato nulla.'); },
        onError: function (e) { inPagamento = false; avviso(traduci(e), 'errore'); }
      }).render(d);
    } catch (e) { d.dataset.fatto = ''; d.innerHTML = ''; avviso(traduci(e), 'errore'); }
  }
})();
