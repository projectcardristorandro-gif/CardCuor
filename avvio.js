/* Prima apertura dell'app: standalone o Pro, e per la standalone cassa principale o dispositivo collegato */
(function () {
  var A = $('#avvio'), cambio = /[?&]cambia/.test(location.search);
  if (!(window.RENKO_CONFIG || {}).locale) return location.replace('cassa.html');
  if (Locale.attivo() && !cambio) return location.replace('cassa.html');
  if (window.Temi) Temi.applica({});
  /* L'app deve sapere che da adesso si parte dalla standalone */
  function vai() { Locale.installa({ tipo: 'locale' }).catch(function () { /* nel browser non serve */ }).then(function () { location.replace('cassa.html'); }); }
  function pagina(titolo, sotto, corpo, indietro) { A.innerHTML = '<h1>' + titolo + '</h1><p>' + sotto + '</p>' + corpo + (indietro ? '<button type="button" class="testo" id="aInd">← Indietro</button>' : ''); if (indietro) $('#aInd').onclick = indietro; window.scrollTo(0, 0); }
  function scelte(l) { return '<div class="avScelte">' + l.map(function (x, i) { return '<button type="button" data-i="' + i + '"><b>' + x[0] + '</b><span>' + x[1] + '</span></button>'; }).join('') + '</div>'; }
  function premi(l) { $$('.avScelte button', A).forEach(function (b, i) { b.onclick = l[i]; }); }
  function prima() {
    pagina('Renko Card', 'Come vuoi usare questo dispositivo?', scelte([['Standalone', 'Funziona da sola nel tuo locale, senza sito e senza Internet. Puoi collegare altre casse e palmari, e passare a Pro più avanti senza perdere niente.'], ['Pro', 'Con il sito e il cloud (Supabase, GitHub e Cloudflare): clienti online, ricariche PayPal e dati anche fuori dal locale.']]), cambio ? function () { Locale.installa({ tipo: 'annulla' }).catch(function (e) { avviso(traduci(e), 'errore'); }); } : null);
    premi([sola, pro]); if (cambio) $('#aInd').textContent = '← Lascia com’è adesso';
  }
  function sola() {
    pagina('Standalone', 'Che ruolo ha questo dispositivo?', scelte([['È la cassa principale', 'Tiene tutti i dati. Deve restare accesa mentre si lavora: scegli il PC o il tablet più affidabile.'], ['Si collega a una cassa principale', 'Un palmare o un’altra cassa. Serve l’indirizzo IP della cassa principale, sulla stessa rete.']]), prima); premi([principale, collegato]);
  }
  function modulo(campi, bottone, fai) { var f = document.createElement('form'); f.className = 'scheda'; f.innerHTML = campi + '<button class="btn largo">' + bottone + '</button><div id="aP"></div>'; A.insertBefore(f, $('#aInd')); f.onsubmit = function (e) { e.preventDefault(); conBlocco($('.btn', f), function () { return fai(f); }); }; return f; }
  function barra(t, a, b) { $('#aP').innerHTML = t ? '<div class="passo"><span>' + esc(t) + '</span><div><i style="width:' + (b ? Math.round(a / b * 100) : 6) + '%"></i></div></div>' : ''; }
  async function principale() {
    pagina('Cassa principale', 'Preparo il database…', '<div class="scheda"><div id="aP"></div></div>', sola); barra('Un momento');
    var s; try { s = await Locale.apri(function (a, b) { barra('Preparo il database', a, b); }); } catch (e) { pagina('Cassa principale', 'Non riesco a preparare il database.', '<div class="scheda"><p class="prova ko">' + esc(traduci(e)) + '</p></div>', sola); return; }
    if (s.utenti) { pagina('Cassa principale', 'Su questo dispositivo c’è già una cassa standalone.', '<div class="scheda"><p>' + (leggiLocale('renko_migrato') ? 'È passata alla versione Pro il ' + dataOra(leggiLocale('renko_migrato')) + ': quello che hai venduto dopo è solo nel cloud.' : 'Ritrovi tutti i dati di prima.') + '</p><button type="button" class="btn largo" id="aRip">Riaprila</button></div>', sola); $('#aRip').onclick = function () { Locale.diventa('server'); vai(); }; return; }
    pagina('Cassa principale', 'Crea l’accesso dell’amministratore. Serve solo in questo locale: non parte nessuna mail.', '', sola);
    modulo(campo('Nome del negozio', 'n', '', 'required maxlength="60"') + campo('Email', 'e', '', 'type="email" required autocomplete="username"') + '<div class="due">' + campo('Password (almeno 8 caratteri)', 'p', '', 'type="password" required minlength="8" autocomplete="new-password"') + campo('Ripeti la password', 'p2', '', 'type="password" required autocomplete="new-password"') + '</div>', 'Crea la cassa', async function (f) {
      if (f.p.value !== f.p2.value) throw new Error('Le due password non sono uguali'); var r = await Locale.crea({ negozio: f.n.value.trim(), email: f.e.value.trim(), password: f.p.value }); Locale.mostraRecupero(r, vai);
    });
  }
  function collegato() {
    pagina('Collega alla cassa principale', 'Sulla cassa principale apri <b>Menu, Collega un dispositivo</b>: trovi l’indirizzo e il codice.', '', sola);
    modulo(campo('Indirizzo IP della cassa principale', 'ip', '', 'required inputmode="decimal" placeholder="192.168.1.50" autocomplete="off"') + campo('Codice', 'c', '', 'required autocomplete="off" autocapitalize="characters" placeholder="ABCD EFGH"'), 'Collega', async function (f) { barra('Cerco la cassa principale'); try { await Locale.unisciti(f.ip.value.trim(), f.c.value); } finally { barra(''); } avviso('Collegato'); setTimeout(vai, 500); });
  }
  function pro() {
    pagina('Versione Pro', 'Scrivi l’indirizzo del tuo sito, quello di Cloudflare.', '', prima);
    modulo(campo('Indirizzo del sito', 'u', '', 'required placeholder="https://mio-sito.pages.dev" autocapitalize="off" autocomplete="off"') + (Locale.server() ? '<p class="avvertenza">Così si apre il cloud com’è adesso, senza portarci i dati di questa cassa. Per copiarli usa Menu, Passa alla versione Pro.</p>' : ''), 'Apri', async function (f) { await Locale.installa({ tipo: 'pro', sito: f.u.value.trim() }); });
  }
  prima();
})();
