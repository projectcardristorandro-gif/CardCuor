/* Cassa senza rete: conserva sul dispositivo listino, sala e vendite, e al ritorno della rete riporta tutto nel cloud.
   Le vendite hanno un codice scelto qui: anche se un invio si ripete, nel cloud ne resta una sola. */
var Rete = (function () {
  var giu = false, viva = 0, D = { coda: [], tavoli: {}, sospesi: [], cat: null, sala: null, pin: {}, gett: {}, prog: 0 }, db = null, guasto = false, inCorso = null, sonda = null, app = {};
  var CHIAVI = Object.keys(D);
  /* ---- memoria: IndexedDB, che scrive davvero su disco prima di rispondere */
  function apriDb() { return new Promise(function (si, no) { var r = indexedDB.open('renko-cassa', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { si(r.result); }; r.onerror = function () { no(r.error); }; r.onblocked = function () { no(new Error('memoria occupata')); }; }); }
  var pronta = (async function () {
    try {
      db = await apriDb(); await new Promise(function (si, no) { var t = db.transaction('kv'), s = t.objectStore('kv'); CHIAVI.forEach(function (k) { s.get(k).onsuccess = function (e) { if (e.target.result !== undefined) D[k] = e.target.result; }; }); t.oncomplete = si; t.onerror = t.onabort = function () { no(t.error); }; });
      D.coda.forEach(function (x) { x.occupato = false; if (x.p.fiscale === 'in_corso') { x.p.fiscale = 'incerto'; x.p.fiscale_msg = 'Il programma si è chiuso durante la stampa: guarda se lo scontrino è uscito'; } });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* resta com'e' */ });
    } catch (e) { guasto = true; }
  })();
  function salva(k, copia) {
    if (guasto || !db) return Promise.reject(new Error('La memoria di questo dispositivo non è disponibile: senza rete non posso registrare vendite'));
    return new Promise(function (si, no) { var t; try { t = db.transaction('kv', 'readwrite', { durability: copia ? 'relaxed' : 'strict' }); t.objectStore('kv').put(JSON.parse(JSON.stringify(D[k])), k); } catch (e) { return no(e); } t.oncomplete = function () { si(); }; t.onerror = t.onabort = function () { no(new Error('Memoria del dispositivo piena o non disponibile')); }; });
  }
  var scritte = {};
  function tieni(k, v) { var j = JSON.stringify(v); D[k] = v; if (scritte[k] === j) return; scritte[k] = j; salva(k, true).catch(function () { /* e' solo una copia di riserva */ }); }

  /* ---- la rete c'e'? Si chiede al cloud, perche' il Wi-Fi puo' esserci anche senza Internet */
  async function prova() {
    if (navigator.onLine === false) return false; var c = collegamentoAttuale(), a = new AbortController(), t = setTimeout(function () { a.abort(); }, 5000);
    try { var r = await fetch(c.url + '/rest/v1/rpc/config_pubblica', { method: 'POST', headers: { apikey: c.key, 'content-type': 'application/json' }, body: '{}', cache: 'no-store', signal: a.signal }), x = await r.text(); if (r.status < 500 && x.charAt(0) === '{') { viva = Date.now(); return true; } return false; } catch (e) { return false; } finally { clearTimeout(t); }
  }
  function possibile() { return !!D.cat && !guasto; }
  /* Una richiesta e' fallita: si controlla, e se la rete manca davvero la cassa passa a lavorare da sola */
  function caduta() {
    if (giu) return Promise.resolve(true); if (!app.dentro || !possibile()) return Promise.resolve(false);
    if (!sonda) sonda = (async function () { if (await prova()) return false; if (navigator.onLine !== false) { await pausa(700); if (await prova()) return false; } stacca(); return true; })().finally(function () { sonda = null; });
    return sonda;
  }
  function stacca() { if (giu) return; giu = true; mostra(); if (app.cambiata) app.cambiata(true); }
  function pausa(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  setInterval(function () { if (!app.dentro) return; if (giu) torna(); else if (Date.now() - viva > 20000) caduta(); else if (D.coda.length && !inCorso && Date.now() - tentato > (D.coda.some(function (x) { return x.errore; }) ? 60000 : 5000)) inviaCoda(); }, 7000);
  window.addEventListener('offline', function () { if (app.dentro) caduta(); }); window.addEventListener('online', function () { if (giu) torna(); });
  async function torna() { if (inCorso) return inCorso; if (!await prova()) return false; return sincronizza(); }

  /* ---- invio */
  async function chiama(fn, par) {
    var r = await Promise.race([sb.rpc(fn, par), pausa(20000).then(function () { return { error: { message: 'timeout' } }; })]); if (r.error) throw r.error; return r.data;
  }
  function daInviare() { return D.coda.length + D.sospesi.length + Object.keys(D.tavoli).length; }
  var tentato = 0;
  async function inviaCoda() {
    tentato = Date.now(); var l = D.coda.slice();
    for (var i = 0; i < l.length; i++) {
      var x = l[i]; if (x.occupato) continue; x.inviando = true;
      try { await chiama('cassa_fuori_rete', { p: x.p }); D.coda.splice(D.coda.indexOf(x), 1); await salva('coda'); }
      catch (e) { if (isRete(e) || !e.code) return false; x.errore = traduci(e); salva('coda').catch(function () { /* resta in memoria */ }); }
      finally { x.inviando = false; mostra(); }
    }
    return true;
  }
  function sospesoDi(t) { return { id: t.salvataggio, nome: 'Tavolo ' + t.nome + ' (senza rete)', totale: t.totale, dati: { righe: t.dati.righe, sconto: t.dati.sconto, cli: t.dati.cli }, operatore_nome: t.operatore_nome || '' }; }
  async function inviaSospesi(avvisi) {
    while (D.sospesi.length) { var s = D.sospesi[0], q = await sb.from('sospesi').insert(s); if (q.error && q.error.code !== '23505') { if (isRete(q.error) || !q.error.code) return false; avvisi.push('Conto sospeso “' + s.nome + '”: ' + traduci(q.error)); break; } D.sospesi.shift(); await salva('sospesi'); } return true;
  }
  function sincronizza() {
    if (inCorso) return inCorso;
    inCorso = (async function () {
      mostra(true); var n = D.coda.length, avvisi = []; if (!await inviaCoda()) return false; n -= D.coda.length; if (!await inviaSospesi(avvisi)) return false;
      while (true) {
        if (app.salva) await app.salva(); var k = Object.keys(D.tavoli); if (!k.length) break; var t = D.tavoli[k[0]], r;
        try { r = await chiama('tavolo_fuori_rete', { p: t }); } catch (e) {
          if (isRete(e) || !e.code) return false; avvisi.push('Tavolo ' + t.nome + ': ' + traduci(e) + (t.chiuso ? '' : '. Il suo conto è tra i Sospesi'));
          if (!t.chiuso) { D.sospesi.push(sospesoDi(t)); await salva('sospesi'); if (!await inviaSospesi(avvisi)) return false; } delete D.tavoli[k[0]]; await salva('tavoli'); if (app.tavolo) app.tavolo(t.id, null); continue;
        }
        if (r.messaggio) avvisi.push(accenti(r.messaggio)); var ora = D.tavoli[k[0]];
        if (r.esito !== 'ok') { delete D.tavoli[k[0]]; notaTavolo({ id: t.id, chiuso: true }); if (app.tavolo) app.tavolo(t.id, null, t.chiuso); }
        else if (ora !== t) { ora.base = r.versione; }                                      // cambiato mentre partiva: un altro giro
        else { delete D.tavoli[k[0]]; notaTavolo({ id: t.id, versione: r.versione, tavolo_id: t.tavolo_id, dati: t.dati, totale: t.totale, coperti: t.coperti, aperto_il: t.aperto_il, preconto_il: t.preconto ? t.aperto_il : null }); if (app.tavolo) app.tavolo(t.id, r.versione); }
        await salva('tavoli');
      }
      var era = giu; giu = false; viva = Date.now(); if (era && app.cambiata) app.cambiata(false);
      var male = D.coda.filter(function (x) { return x.errore; }).length;
      if (avvisi.length || male) finestra('Rete tornata: da controllare', (n ? '<p>Vendite inviate: <b>' + n + '</b>.</p>' : '') + (male ? '<p class="prova ko">' + male + (male === 1 ? ' vendita non è stata accettata' : ' vendite non sono state accettate') + ' dal cloud. Resta qui: aprila da Ultimi conti per vedere il motivo.</p>' : '') + avvisi.map(function (a) { return '<p class="prova">' + esc(a) + '.</p>'; }).join(''), [{ t: 'Ho capito', c: '' }]);
      else if (era) avviso(n ? 'Rete tornata: ' + (n === 1 ? 'inviata 1 vendita' : 'inviate ' + n + ' vendite') + ' al cloud' : 'Rete tornata');
      return true;
    })().catch(function (e) { console.error(e); return false; }).finally(function () { inCorso = null; mostra(); });
    return inCorso;
  }
  function mostra(invio) {
    var b = $('#rete'), n = D.coda.length; if (!b) return; b.hidden = !giu && !n; b.className = giu ? '' : 'attesa'; b.textContent = invio ? 'Invio al cloud…' : (giu ? 'Senza rete' : 'Da inviare') + (n ? ' · ' + n + (n === 1 ? ' vendita' : ' vendite') : '');
  }
  function dettagli() {
    finestra(giu ? 'La cassa lavora senza rete' : 'Vendite da inviare', '<p>' + (giu ? 'Puoi battere, incassare, stampare scontrini e comande e usare i tavoli. Le vendite restano su questo dispositivo e partono da sole quando torna la rete.' : 'Queste vendite sono salvate qui e il programma continua a inviarle.') + '</p><ul class="elenco"><li><span>Vendite da inviare</span><b>' + D.coda.length + '</b></li><li><span>Tavoli da aggiornare</span><b>' + Object.keys(D.tavoli).length + '</b></li><li><span>Conti sospesi qui</span><b>' + D.sospesi.length + '</b></li></ul>' +
      (giu ? '<p class="prova">Senza rete non si possono usare il saldo delle card, le ricariche e gli annulli. I tavoli aperti adesso non si vedono sugli altri dispositivi finché non torna la rete.</p>' : '') + D.coda.filter(function (x) { return x.errore; }).map(function (x) { return '<p class="prova ko">' + esc(x.c.numero) + ', ' + eur(x.c.totale) + ': ' + esc(x.errore) + '</p>'; }).join(''),
      [{ t: 'Chiudi' }, { t: 'Riprova adesso', c: '', f: async function () { if (giu ? !await torna() : !await inviaCoda()) { avviso('Il cloud non risponde ancora.', 'errore'); return false; } } }]);
  }

  /* ---- vendite */
  function cent(x) { return Math.round(Number(x) * 100); }
  function uno(l, id) { return l.filter(function (x) { return x.id === id; })[0]; }
  /* Gli stessi conti di cassa_paga nel database: stessi arrotondamenti, in centesimi */
  function calcola(par, d, chi) {
    var righe = [], lordo = 0, sc = cent(par.p_sconto || 0), q = par.p_quota, romana = null, cum = 0, prima = 0, fatto = 0;
    par.p_righe.forEach(function (r) {
      var p = uno(d.prod, r.prodotto_id), k = p && uno(d.cate, p.categoria_id), a = p && uno(d.aliq, p.aliquota_id || k.aliquota_id); if (!p || !a) throw new Error('Un prodotto non è più disponibile: toglilo dal conto');
      var v = d.vari.filter(function (x) { return r.varianti.indexOf(x.id) >= 0; }).sort(function (x, y) { return x.ordine - y.ordine || (x.nome < y.nome ? -1 : 1); }), z = cent(p.prezzo_libero ? r.prezzo : p.prezzo) + v.reduce(function (t, x) { return t + cent(x.prezzo); }, 0); if (z < 0) throw new Error('Prezzo non valido per ' + p.nome);
      righe.push({ prodotto_id: p.id, nome: p.nome, qta: r.qta, z: z, categoria: k.nome, iva_nome: a.nome, iva: a.percentuale, aliquota_id: a.id, varianti: v.map(function (x) { return x.nome; }).join(', '), nota: r.nota || '' }); lordo += r.qta * z;
    });
    var toti = lordo - sc, tot = toti; function fetta(x) { return Math.round(x * q.a / q.n) - Math.round(x * (q.da - 1) / q.n); }
    if (q) { tot = fetta(toti); sc = fetta(sc); romana = q.da === q.a ? 'Quota ' + q.a + ' di ' + q.n : 'Quote ' + q.da + '-' + q.a + ' di ' + q.n; }
    if (tot <= 0) throw new Error('Il totale deve essere maggiore di zero');
    righe.forEach(function (r) {
      cum += r.qta * r.z; var ora = Math.round(cum * toti / lordo);
      if (q) { var parte = fetta(ora), x = parte - fatto; if (x < 0) throw new Error('Importi troppo piccoli per dividerli in ' + q.n + ' parti'); fatto = parte; r.qta_stat = q.da === 1 ? r.qta : 0; r.qta = 1; r.prezzo = r.totale = r.netto = x / 100; }
      else { r.prezzo = r.z / 100; r.totale = r.qta * r.z / 100; r.netto = (ora - prima) / 100; prima = ora; } delete r.z;
    });
    var pag = par.p_pagamenti.map(function (p) { var m = uno(d.metodi, p.id); return { id: m.id, nome: m.nome, tipo: m.tipo, importo: p.importo, ricevuto: p.ricevuto }; });
    if (pag.reduce(function (t, p) { return t + cent(p.importo); }, 0) !== tot) throw new Error('I pagamenti non corrispondono al totale');
    var c = { id: par.p_conto, totale: tot / 100, sconto: sc / 100, saldo_dopo: null, stato: 'pagato', fiscale: d.imp.fiscale_protocollo && d.imp.fiscale_protocollo !== 'nessuna' ? 'da_emettere' : 'no', fiscale_rif: '', fiscale_msg: '', creato_il: new Date().toISOString(), operatore: chi.nome, cliente: chi.cliente || '', codice: null, romana: romana, tavolo: chi.tavolo || null, sala: chi.sala || null, coperti: null, righe: righe, pagamenti: pag, resto: pag.reduce(function (t, p) { return t + cent(p.ricevuto) - cent(p.importo); }, 0) / 100, qui: true };
    return { c: c, p: { id: c.id, creato_il: c.creato_il, totale: c.totale, sconto: c.sconto, romana: romana, cliente: par.p_cliente, operatore: chi.id || null, operatore_nome: chi.nome, tavolo: c.tavolo, sala: c.sala, coperti: null, righe: righe, pagamenti: pag, fiscale: c.fiscale, fiscale_rif: '', fiscale_msg: '' } };
  }
  /* Lo stesso lavoro che fiscale_inizia prepara nel cloud */
  function lavoro(x, imp, aliq, metodi) {
    var cu = imp.fiscale_protocollo === 'custom', manca = [], c = x.p, righe, pag;
    c.righe.forEach(function (r) { var a = uno(aliq, r.aliquota_id); if (cent(r.totale) > 0 && (!a || !a.reparto) && manca.indexOf(r.iva_nome) < 0) manca.push(r.iva_nome); }); if (manca.length) return { errore: 'Manca il numero sulla fiscale per: ' + manca.join(', ') + '. Impostalo in Impostazioni, Stampante fiscale' };
    if (c.romana) { var g = {}; c.righe.forEach(function (r) { g[r.aliquota_id] = (g[r.aliquota_id] || 0) + cent(r.netto); }); righe = Object.keys(g).filter(function (k) { return g[k] > 0; }).sort(function (a, b) { return g[b] - g[a]; }).map(function (k) { return { nome: c.romana.toUpperCase(), qta: 1, prezzo: g[k], reparto: uno(aliq, k).reparto }; }); }
    else righe = c.righe.filter(function (r) { return cent(r.totale) > 0; }).map(function (r) { return { nome: r.nome, qta: r.qta, prezzo: cent(r.prezzo), reparto: uno(aliq, r.aliquota_id).reparto }; });
    pag = c.pagamenti.filter(function (p) { return p.tipo !== 'contanti'; }).concat(c.pagamenti.filter(function (p) { return p.tipo === 'contanti'; })).map(function (p) { var m = uno(metodi, p.id), k = m && m.codice; if (k === null || k === undefined) k = p.tipo === 'contanti' ? (cu ? 0 : 1) : p.tipo === 'non_riscosso' && cu ? -1 : null; if (k === null) manca.push(p.nome); return { nome: p.nome, importo: cent(p.importo), ricevuto: cent(p.ricevuto), codice: k }; });
    if (manca.length) return { errore: 'Manca il codice fiscale del pagamento: ' + manca.join(', ') + '. Impostalo in Impostazioni, Stampante fiscale' };
    return { azione: 'scontrino', protocollo: imp.fiscale_protocollo, ip: imp.fiscale_ip, porta: imp.fiscale_porta, inizio: imp.fiscale_inizio, iva_modo: cu ? imp.fiscale_iva_modo : 'reparto', pagamenti: pag, righe: righe, sconto: c.romana ? 0 : cent(c.sconto), totale: cent(c.totale), coda: ['Conto n. ' + x.c.numero] };
  }
  async function aggiungi(x) { if (trova(x.p.id)) return trova(x.p.id); if (!x.c.numero) { D.prog++; await salva('prog'); x.c.numero = 'SR-' + D.prog; } D.coda.push(x); try { await salva('coda'); } catch (e) { D.coda.splice(D.coda.indexOf(x), 1); throw e; } mostra(); return x; }
  function trova(id) { return D.coda.filter(function (x) { return x.p.id === id; })[0]; }
  async function attendi(x) { while (x.inviando) await pausa(150); return D.coda.indexOf(x) >= 0; }
  async function esito(x, r) { x.p.fiscale = x.c.fiscale = r.esito; x.p.fiscale_rif = x.c.fiscale_rif = r.rif || ''; x.p.fiscale_msg = x.c.fiscale_msg = r.messaggio || ''; await salva('coda'); }

  /* ---- tavoli: ultima fotografia della sala piu' quello che si e' fatto qui */
  function notaTavolo(k) { if (!D.sala) return; var l = D.sala.conti, i = l.map(function (x) { return x.id; }).indexOf(k.id), v; if (k.chiuso) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) { for (v in k) l[i][v] = k[v]; } else if (k.tavolo_id) l.push(k); tieni('sala', D.sala); }
  function sala() {
    if (!D.sala) return null; var c = D.sala.conti.filter(function (k) { return !D.tavoli[k.id]; });
    Object.keys(D.tavoli).forEach(function (z) { var t = D.tavoli[z]; if (!t.chiuso) c.push({ id: t.id, tavolo_id: t.tavolo_id, coperti: t.coperti, versione: t.base, dati: t.dati, totale: t.totale, aperto_il: t.aperto_il, preconto_il: t.preconto ? t.aperto_il : null }); });
    return { sale: D.sala.sale, tavoli: D.sala.tavoli, conti: JSON.parse(JSON.stringify(c)) };
  }
  async function tavolo(t) { var p = D.tavoli[t.id]; if (p) { t.base = p.base; t.firme = p.firme.concat(t.firme || []); } t.firme = (t.firme || []).slice(-40); t.salvataggio = nuovoId(); t.firme.push(t.salvataggio); D.tavoli[t.id] = JSON.parse(JSON.stringify(t)); await salva('tavoli'); }

  /* ---- PIN: chi e' gia' entrato una volta con la rete puo' entrare anche senza. Si conserva solo un'impronta, non il PIN */
  function esa(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  async function impronta(pin, sale) { var k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']); return esa(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sale), iterations: 200000 }, k, 256)); }
  async function ricordaPin(id, pin) { if (!pin || !window.crypto || !crypto.subtle) return; var s = nuovoId(); D.pin[id] = { sale: s, imp: await impronta(pin, s), errori: 0 }; tieni('pin', D.pin); }
  async function entra(o, pin) {
    if (o.con_pin) { var p = D.pin[o.id]; if (!p) return 'Senza rete può entrare solo chi ha già usato il PIN su questo dispositivo'; if (p.fino > Date.now()) return 'Troppi tentativi: aspetta un minuto'; if (await impronta(pin, p.sale) !== p.imp) { p.errori = (p.errori || 0) + 1; if (p.errori >= 5) { p.errori = 0; p.fino = Date.now() + 60000; } tieni('pin', D.pin); return 'PIN sbagliato'; } p.errori = 0; p.fino = 0; tieni('pin', D.pin); }
    salvaLocale('renko_operatore', D.gett[o.id] || 'nessuno'); return null;
  }
  return {
    pronta: function () { return pronta; }, giu: function () { return giu; }, prova: prova, caduta: caduta, stacca: stacca, possibile: possibile, viva: function () { viva = Date.now(); }, collega: function (a) { for (var k in a) app[k] = a[k]; mostra(); },
    controlla: async function () { if (!giu && Date.now() - viva > 4000) await caduta(); return !giu; }, torna: torna, dettagli: dettagli, mostra: mostra, daInviare: daInviare,
    tieni: tieni, preso: function (k) { return D[k]; }, calcola: calcola, lavoro: lavoro, aggiungi: aggiungi, trova: trova, attendi: attendi, esito: esito, conti: function () { return D.coda.slice().reverse(); }, segna: function () { return salva('coda'); },
    sala: sala, tavolo: tavolo, notaTavolo: notaTavolo, contoDi: function (id) { var s = sala(); return s && s.conti.filter(function (k) { return k.tavolo_id === id; })[0]; }, baseDi: function (id) { return D.tavoli[id]; },
    sospesi: function () { return D.sospesi; }, sospendi: async function (s) { D.sospesi.push(s); await salva('sospesi'); }, riprendi: async function (id) { var n = D.sospesi.length; D.sospesi = D.sospesi.filter(function (x) { return x.id !== id; }); await salva('sospesi'); return D.sospesi.length < n; },
    ricordaPin: ricordaPin, entra: entra, conserva: function (id, g) { if (id && g && g !== 'nessuno') { D.gett[id] = g; tieni('gett', D.gett); } }, dimentica: function (id) { delete D.gett[id]; tieni('gett', D.gett); }
  };
})();
