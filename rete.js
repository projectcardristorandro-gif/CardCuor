/* Cassa senza rete: conserva sul dispositivo listino, sala e vendite, e al ritorno della rete riporta tutto nel cloud.
   Le vendite hanno un codice scelto qui: anche se un invio si ripete, nel cloud ne resta una sola. */
var Rete = (function () {
  var giu = false, viva = 0, D = { coda: [], tavoli: {}, sospesi: [], cat: null, sala: null, pin: {}, gett: {}, prog: 0, capo: null, num: null, copia: null, stat: null, nf: [], nfc: [] }, db = null, guasto = false, inCorso = null, sonda = null, app = {};
  var CHIAVI = Object.keys(D);
  /* ---- memoria del dispositivo: archivio.js */
  var pronta = (async function () {
    try {
      var v = await Magazzino.stato(); CHIAVI.forEach(function (k) { if (v[k] !== undefined) D[k] = v[k]; }); db = true;
      D.coda.forEach(function (x) { x.occupato = false; x.inviando = false; if (x.p.fiscale === 'in_corso') { x.p.fiscale = x.c.fiscale = 'incerto'; x.p.fiscale_msg = x.c.fiscale_msg = 'Il programma si è chiuso durante la stampa: guarda se lo scontrino è uscito'; } });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* resta com'e' */ });
    } catch (e) { guasto = true; }
  })();
  function salva(k, copia) { if (guasto || !db) return Promise.reject(new Error('La memoria di questo dispositivo non è disponibile: senza rete non posso registrare vendite')); return Magazzino.scrivi(k, D[k], copia); }
  var scritte = {};
  function tieni(k, v) { var j = JSON.stringify(v); D[k] = v; if (scritte[k] === j) return; scritte[k] = j; salva(k, true).catch(function () { /* e' solo una copia di riserva */ }); }

  /* ---- la rete c'e'? Si chiede al cloud, perche' il Wi-Fi puo' esserci anche senza Internet */
  async function prova() {
    if (window.Locale && Locale.server()) { await Locale.prova(); viva = Date.now(); return true; } if (navigator.onLine === false && !(window.Locale && Locale.client())) return false; var c = collegamentoAttuale(), a = new AbortController(), t = setTimeout(function () { a.abort(); }, 4000);
    try { var r = await rete(c.url + '/rest/v1/rpc/config_pubblica', { method: 'POST', headers: { apikey: c.key, 'content-type': 'application/json' }, body: '{}', cache: 'no-store', signal: a.signal }), x = await r.text(); if (r.status < 500 && x.charAt(0) === '{') { viva = Date.now(); return true; } return false; } catch (e) { return false; } finally { clearTimeout(t); }
  }
  function possibile() { return !!D.cat && !guasto; }
  /* Una richiesta e' fallita: si controlla, e se la rete manca davvero la cassa passa a lavorare da sola */
  function caduta() {
    if (giu) return Promise.resolve(true); if (!app.dentro || !possibile()) return Promise.resolve(false);
    if (!sonda) sonda = (async function () { if (await prova()) return false; if (navigator.onLine !== false) { await pausa(700); if (await prova()) return false; } stacca(); return true; })().finally(function () { sonda = null; });
    return sonda;
  }
  function stacca() { if (giu) return; giu = true; if (document.hidden) avvisoTablet('Cassa senza Internet', 'Continua a lavorare: le vendite partono da sole quando torna la rete.'); attesaDa = 0; mostra(); (Lan.attiva() && !D.capo ? eleggi() : Promise.resolve()).then(function () { if (giu && app.cambiata) app.cambiata(true); }); }
  function pausa(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  setInterval(function () { if (!app.dentro) return; if (giu) torna(); else if (Date.now() - viva > 20000) caduta(); else if ((D.coda.length || D.nf.length) && !inCorso && Date.now() - tentato > (D.coda.some(function (x) { return x.errore; }) ? 60000 : 5000)) inviaCoda(); }, 7000);
  setInterval(bada, 4000);
  window.addEventListener('offline', function () { if (app.dentro) caduta(); }); window.addEventListener('online', function () { if (giu) torna(); });
  async function torna() { if (inCorso) return inCorso; if (!await prova()) return false;
    /* Prima riporta i tavoli chi li tiene per tutti, poi rientrano gli altri: altrimenti vedrebbero la sala vecchia */
    if (legato()) try { var r = await Lan.manda(D.capo, 'chi', { sveglia: true }, 3000); if (r.attivo) { attesaDa = attesaDa || Date.now(); if (Date.now() - attesaDa < 45000) { if (solo) await rientra(D.capo); inviaCoda(); return false; } } } catch (e) { /* non risponde: si va avanti */ }
    if (inCorso) return inCorso; return sincronizza(); }

  /* ---- invio */
  async function chiama(fn, par) {
    var r = await Promise.race([sb.rpc(fn, par), pausa(20000).then(function () { return { error: { message: 'timeout' } }; })]); if (r.error) throw r.error; return r.data;
  }
  function daInviare() { return D.coda.length + D.nf.length + D.sospesi.length + Object.keys(D.tavoli).length; }
  var tentato = 0;
  /* Conti non fiscali chiusi senza rete: partono prima delle vendite, che potrebbero fiscalizzarli */
  async function inviaNf() {
    var l = D.nf.slice(); for (var i = 0; i < l.length; i++) { var x = l[i]; try { var r = await chiama('conto_nf_salva', { p: Object.assign({}, x, { fuori: true, versione: null }) }), k = D.nf.indexOf(x); if (k >= 0) D.nf.splice(k, 1); await salva('nf'); if (r.stato === 'aperto' && !D.nfc.some(function (y) { return y.id === r.id; })) tieni('nfc', D.nfc.concat(r)); } catch (e) { if (isRete(e) || !e.code) return false; x.errore = traduci(e); } } return true;
  }
  function nfLista() {
    var via = {}, resta = {}; D.coda.forEach(function (x) { if (x.p.nf) { if (x.p.nf_resta) resta[x.p.nf] = x.p.nf_resta; else via[x.p.nf] = 1; } });
    return D.nf.map(function (x) { return Object.assign({ stato: 'aperto', qui: true }, x); }).concat(D.nfc.filter(function (x) { return !D.nf.some(function (y) { return y.id === x.id; }); })).filter(function (x) { return !via[x.id]; }).map(function (x) { return resta[x.id] ? Object.assign({}, x, resta[x.id], { versione: null }) : x; }).sort(function (a, b) { return new Date(b.creato_il) - new Date(a.creato_il); });
  }
  async function nfMetti(x) { if (!x.numero) { D.prog++; await salva('prog'); x.numero = 'SR-' + D.prog; } D.nf = D.nf.filter(function (y) { return y.id !== x.id; }).concat(x); await salva('nf'); mostra(); return x; }
  function nfTogli(id) { tieni('nfc', D.nfc.filter(function (x) { return x.id !== id; })); }
  async function inviaCoda() {
    tentato = Date.now(); if (!await inviaNf()) return false; var l = D.coda.slice();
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
      mostra(true); var n = D.coda.length, avvisi = [], aperto = null, tardi = {}, era1 = legato() ? D.capo : null; if (!await inviaCoda()) return false; n -= D.coda.length; if (!await inviaSospesi(avvisi)) return false;
      if (era1 && !solo && app.aperto && app.aperto()) try { aperto = await Lan.manda(era1, 'dopo', { id: app.aperto() }, 3000); } catch (e) { /* si rilegge dal cloud */ }
      while (true) {
        if (app.salva) try { await app.salva(); } catch (e) { /* si salva nel cloud tra un attimo */ } var k = Object.keys(D.tavoli).sort(function (a, b) { return (tardi[a] || 0) - (tardi[b] || 0) || (D.tavoli[b].chiuso ? 1 : 0) - (D.tavoli[a].chiuso ? 1 : 0); }); if (!k.length) break; var t = D.tavoli[k[0]], r; if (tardi[k[0]] > k.length) t.forza = true;
        try { r = await chiama('tavolo_fuori_rete', { p: t }); } catch (e) {
          if (isRete(e) || !e.code) return false; avvisi.push('Tavolo ' + t.nome + ': ' + traduci(e) + (t.chiuso ? '' : '. Il suo conto è tra i Sospesi'));
          if (!t.chiuso) { D.sospesi.push(sospesoDi(t)); await salva('sospesi'); if (!await inviaSospesi(avvisi)) return false; } delete D.tavoli[k[0]]; await salva('tavoli'); if (app.tavolo) app.tavolo(t.id, null); continue;
        }
        if (r.esito === 'aspetta') { tardi[k[0]] = (tardi[k[0]] || 0) + 1; continue; }                              // il suo nuovo tavolo si libera tra poco
        dopo[t.id] = r.esito === 'ok' ? { vl: t.vl || 1, versione: r.versione } : { via: true };
        if (r.messaggio) avvisi.push(accenti(r.messaggio)); var ora = D.tavoli[k[0]];
        if (r.esito !== 'ok') { delete D.tavoli[k[0]]; notaTavolo({ id: t.id, chiuso: true }); if (app.tavolo) app.tavolo(t.id, null, t.chiuso); }
        else if (ora !== t) { ora.base = r.versione; }                                      // cambiato mentre partiva: un altro giro
        else { delete D.tavoli[k[0]]; notaTavolo({ id: t.id, versione: r.versione, vl: 0, tavolo_id: t.tavolo_id, dati: t.dati, totale: t.totale, coperti: t.coperti, aperto_il: t.aperto_il, preconto_il: t.preconto ? t.aperto_il : null }); if (app.tavolo) app.tavolo(t.id, { versione: r.versione }); }
        await salva('tavoli');
      }
      var era = giu; giu = false; viva = Date.now(); D.capo = null; D.num = null; solo = false; salva('capo').catch(function () { /* si rimette a posto alla prossima */ }); salva('num').catch(function () { /* come sopra */ }); if (D.sala) D.sala.da = null; if (era) avvisoTablet(''); if (era && app.cambiata) app.cambiata(false, aperto);
      var male = D.coda.filter(function (x) { return x.errore; }).length;
      if (avvisi.length || male) finestra('Rete tornata: da controllare', (n ? '<p>Vendite inviate: <b>' + n + '</b>.</p>' : '') + (male ? '<p class="prova ko">' + male + (male === 1 ? ' vendita non è stata accettata' : ' vendite non sono state accettate') + ' dal cloud. Resta qui: aprila da Movimenti per vedere il motivo.</p>' : '') + avvisi.map(function (a) { return '<p class="prova">' + esc(a) + '.</p>'; }).join(''), [{ t: 'Ho capito', c: '' }]);
      else if (era) avviso(n ? 'Rete tornata: ' + (n === 1 ? 'inviata 1 vendita' : 'inviate ' + n + ' vendite') + ' al cloud' : 'Rete tornata');
      return true;
    })().catch(function (e) { console.error(e); return false; }).finally(function () { inCorso = null; mostra(); });
    return inCorso;
  }
  function mostra(invio) {
    var b = $('#rete'), n = D.coda.length; if (!b) return; b.hidden = !giu && !n; b.className = giu ? '' : 'attesa'; b.textContent = invio ? 'Invio al cloud…' : (giu ? (window.Locale && Locale.client() ? 'Senza cassa principale' : 'Senza rete') + (legato() ? solo ? ', da solo' : ' · con ' + Lan.nome(D.capo) : '') : 'Da inviare') + (n ? ' · ' + n + (n === 1 ? ' vendita' : ' vendite') : '');
  }
  function dettagli() {
    var LC = window.Locale && Locale.client(); finestra(giu ? LC ? 'La cassa principale non risponde' : 'La cassa lavora senza rete' : 'Vendite da inviare', '<p>' + (giu ? 'Puoi battere, incassare, stampare scontrini e comande e usare i tavoli. Le vendite restano su questo dispositivo e partono da sole quando torna la rete.' : 'Queste vendite sono salvate qui e il programma continua a inviarle.') + '</p><ul class="elenco"><li><span>Vendite da inviare</span><b>' + D.coda.length + '</b></li><li><span>Conti da fiscalizzare chiusi qui</span><b>' + D.nf.length + '</b></li><li><span>Tavoli da aggiornare</span><b>' + Object.keys(D.tavoli).length + '</b></li><li><span>Conti sospesi qui</span><b>' + D.sospesi.length + '</b></li></ul>' +
      (giu ? '<p class="prova">Senza rete non si possono usare il saldo delle card, le ricariche e gli annulli. </p><p class="prova' + (legato() && solo ? ' ko' : '') + '">' + (!Lan.attiva() ? 'I tavoli aperti adesso non si vedono sugli altri dispositivi finché non torna la rete.' : D.capo === Lan.mio ? 'Questo dispositivo tiene i tavoli per tutti: lascialo acceso.' : solo ? esc(Lan.nome(D.capo)) + ' non risponde nella rete locale: per ora i tuoi tavoli li vedi solo tu. Mi riallineo da solo.' : 'I tavoli sono condivisi con gli altri tramite <b>' + esc(Lan.nome(D.capo)) + '</b>.') + '</p>' : '') + D.coda.filter(function (x) { return x.errore; }).map(function (x) { return '<p class="prova ko">' + esc(x.c.numero) + ', ' + eur(x.c.totale) + ': ' + esc(x.errore) + '</p>'; }).join(''),
      [{ t: 'Chiudi' }].concat(LC ? [{ t: 'Cambia indirizzo', f: function () { setTimeout(Locale.finestraIp, 200); } }] : []).concat([{ t: 'Riprova adesso', c: '', f: async function () { if (giu ? !await torna() : !await inviaCoda()) { avviso('Non ancora: continuo a riprovare da solo.', 'errore'); return false; } } }]));
  }

  /* ---- vendite */
  function cent(x) { return Math.round(Number(x) * 100); }
  function uno(l, id) { return l.filter(function (x) { return x.id === id; })[0]; }
  /* Gli stessi conti di cassa_paga nel database: stessi arrotondamenti, in centesimi */
  function calcola(par, d, chi) {
    var righe = [], lordo = 0, sc = cent(par.p_sconto || 0), q = par.p_quota, romana = null, cum = 0, prima = 0, fatto = 0;
    par.p_righe.forEach(function (r) {
      var p = uno(d.prod, r.prodotto_id), k = p && uno(d.cate, p.categoria_id), a = p && uno(d.aliq, p.aliquota_id || k.aliquota_id); if (!p || !a) throw new Error('Un prodotto non è più disponibile: toglilo dal conto');
      var v = d.vari.filter(function (x) { return r.varianti.indexOf(x.id) >= 0; }).sort(function (x, y) { return x.ordine - y.ordine || (x.nome < y.nome ? -1 : 1); }), z = cent(p.prezzo_libero ? r.prezzo : r.prezzo_mano !== undefined ? r.prezzo_mano : p.prezzo) + v.reduce(function (t, x) { return t + cent(x.prezzo); }, 0); if (z < 0) throw new Error('Prezzo non valido per ' + p.nome);
      righe.push({ prodotto_id: p.id, nome: p.nome, qta: r.qta, z: z, categoria: nomeCat(k, d.cate), iva_nome: a.nome, iva: a.percentuale, aliquota_id: a.id, varianti: v.map(function (x) { return x.nome; }).join(', '), nota: r.nota || '' }); lordo += r.qta * z;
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
    return { c: c, p: { id: c.id, creato_il: c.creato_il, totale: c.totale, sconto: c.sconto, romana: romana, cliente: par.p_cliente, operatore: chi.id || null, operatore_nome: chi.nome, tavolo: c.tavolo, sala: c.sala, coperti: null, righe: righe, pagamenti: pag, fiscale: c.fiscale, fiscale_id: d.imp.fiscale_id || null, fiscale_rif: '', fiscale_msg: '' } };
  }
  /* Lo stesso lavoro che fiscale_inizia prepara nel cloud */
  function lavoro(x, imp, aliq, metodi) {
    var oz = imp.opzioni || {}, cu = imp.fiscale_protocollo === 'custom', manca = [], c = x.p, righe, pag;
    c.righe.forEach(function (r) { var a = uno(aliq, r.aliquota_id); if (cent(r.totale) > 0 && (!a || !a.reparto) && manca.indexOf(r.iva_nome) < 0) manca.push(r.iva_nome); }); if (manca.length) return { errore: 'Manca il numero sulla fiscale per: ' + manca.join(', ') + '. Impostalo in Impostazioni, Stampante fiscale' };
    if (c.romana) { var g = {}; c.righe.forEach(function (r) { g[r.aliquota_id] = (g[r.aliquota_id] || 0) + cent(r.netto); }); righe = Object.keys(g).filter(function (k) { return g[k] > 0; }).sort(function (a, b) { return g[b] - g[a]; }).map(function (k) { return { nome: c.romana.toUpperCase(), qta: 1, prezzo: g[k], reparto: uno(aliq, k).reparto }; }); }
    else righe = c.righe.filter(function (r) { return cent(r.totale) > 0; }).map(function (r) { return { nome: r.nome, qta: r.qta, prezzo: cent(r.prezzo), reparto: uno(aliq, r.aliquota_id).reparto, sotto: [oz.varianti_scontrino && r.varianti ? '+ ' + r.varianti : '', oz.nota_scontrino !== false ? r.nota : ''].filter(Boolean) }; });
    pag = c.pagamenti.filter(function (p) { return p.tipo !== 'contanti'; }).concat(c.pagamenti.filter(function (p) { return p.tipo === 'contanti'; })).map(function (p) { var m = uno(metodi, p.id), k = m && m.codice; if (k === null || k === undefined) k = p.tipo === 'contanti' ? (cu ? 0 : 1) : p.tipo === 'non_riscosso' && cu ? -1 : null; if (k === null) manca.push(p.nome); return { nome: p.nome, importo: cent(p.importo), ricevuto: cent(p.ricevuto), codice: k }; });
    if (manca.length) return { errore: 'Manca il codice fiscale del pagamento: ' + manca.join(', ') + '. Impostalo in Impostazioni, Stampante fiscale' };
    return { azione: 'scontrino', protocollo: imp.fiscale_protocollo, ip: imp.fiscale_ip, porta: imp.fiscale_porta, inizio: imp.fiscale_inizio, fissa: !!imp.fiscale_id, iva_modo: cu ? imp.fiscale_iva_modo : 'reparto', pagamenti: pag, righe: righe, cf: c.cf || '', sconto: c.romana ? 0 : cent(c.sconto), totale: cent(c.totale), coda: ['Conto n. ' + x.c.numero] };
  }
  async function aggiungi(x, ferma) { x.occupato = !!ferma; if (trova(x.p.id)) return trova(x.p.id); if (!x.c.numero) { D.prog++; await salva('prog'); x.c.numero = 'SR-' + D.prog; } D.coda.push(x); try { await salva('coda'); } catch (e) { D.coda.splice(D.coda.indexOf(x), 1); throw e; } mostra(); return x; }
  function trova(id) { return D.coda.filter(function (x) { return x.p.id === id; })[0]; }
  async function attendi(x) { while (x.inviando) await pausa(150); return D.coda.indexOf(x) >= 0; }
  async function esito(x, r) { x.p.fiscale = x.c.fiscale = r.esito; x.p.fiscale_rif = x.c.fiscale_rif = r.rif || ''; x.p.fiscale_msg = x.c.fiscale_msg = r.messaggio || ''; await salva('coda'); }

  /* ---- tavoli senza Internet. Decide un dispositivo solo, il "riferimento": gli altri gli chiedono tutto nella rete locale,
     cosi' due palmari non scrivono mai sullo stesso conto senza saperlo. Se non risponde, ognuno va avanti da solo e si riallinea dopo */
  var solo = false, dopo = {}, usi = {}, via = {}, fatti = {}, fila = Promise.resolve(), elezione = null, attesaDa = 0, giri = 0, badando = false;
  function legato() { return Lan.attiva() && !!D.capo && D.capo !== Lan.mio; }
  function errore(codice, testo) { var e = new Error(testo); e.code = codice; return e; }
  function copiaDi(x) { return JSON.parse(JSON.stringify(x)); }
  function notaTavolo(k) { if (k.chiuso) via[k.id] = Date.now(); if (!D.sala) return; var l = D.sala.conti, i = l.map(function (x) { return x.id; }).indexOf(k.id), v; if (k.chiuso) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) { for (v in k) l[i][v] = k[v]; } else if (k.tavolo_id) l.push(k); tieni('sala', D.sala); }
  function vista(t) { return { id: t.id, tavolo_id: t.tavolo_id, coperti: t.coperti, versione: t.base, vl: t.vl || 1, dati: t.dati, totale: t.totale, aperto_il: t.aperto_il, preconto_il: t.preconto ? t.aperto_il : null }; }
  function sala() {
    if (!D.sala) return null; var c = D.sala.conti.filter(function (k) { return !D.tavoli[k.id]; }); Object.keys(D.tavoli).forEach(function (z) { if (!D.tavoli[z].chiuso) c.push(vista(D.tavoli[z])); });
    c = copiaDi(c); c.forEach(function (k) { var u = usi[k.id]; k.vl = k.vl || 0; if (u && Date.now() - u.t < 90000) { k.dispositivo = u.disp; k.dispositivo_nome = u.nome; k.eta = Date.now() - u.t; } });
    return { sale: D.sala.sale, tavoli: D.sala.tavoli, conti: c };
  }
  function corrente(id) {
    var e = D.tavoli[id]; if (e) return { e: e, vl: e.vl || 1, base: e.base || 0, tavolo: e.tavolo_id, chiuso: !!e.chiuso, v: vista(e) };
    var k = D.sala && D.sala.conti.filter(function (x) { return x.id === id; })[0]; return k ? { vl: k.vl || 0, base: k.versione || 0, tavolo: k.tavolo_id, v: k } : null;
  }
  function occupante(tavolo, tranne) { var s = sala(); return s && s.conti.filter(function (k) { return k.id !== tranne && (k.tavolo_id === tavolo || (k.dati.collegati || []).indexOf(tavolo) >= 0); })[0]; }
  async function scrivi(x, c) {
    var t = copiaDi(x), e = c && c.e; t.salvataggio = t.salvataggio || nuovoId(); t.base = c ? Math.max(c.base, c.vl ? 0 : x.base || 0) || null : x.base || null; t.vl = (c ? c.vl : 0) + 1;
    if (e) { t.firme = e.firme.concat(t.firme || []); t.vlCapo = e.vlCapo; t.daCapo = e.daCapo; } else { t.firme = t.firme || []; delete t.vlCapo; delete t.daCapo; if (solo && c && D.sala.da === D.capo) { t.vlCapo = c.vl; t.daCapo = D.capo; } }
    t.firme.push(t.salvataggio); t.firme = t.firme.slice(-60); D.tavoli[t.id] = t; await salva('tavoli'); return t.vl;
  }
  var OPERE = {
    sala: function () { var s = sala(); if (!s) throw errore('NO', 'La sala non è ancora stata scaricata su questo dispositivo'); return s; },
    leggi: function (m) { var c = corrente(m.id); return !c || c.chiuso ? null : copiaDi(c.v); },
    apri: async function (m) {
      var k = occupante(m.tavolo.id), u, nuovo = !k; if (nuovo) { var t = { id: nuovoId(), tavolo_id: m.tavolo.id, nome: m.tavolo.nome, coperti: m.coperti || 0, dati: { righe: [] }, totale: 0, aperto_il: new Date().toISOString(), disp: m.disp, operatore_nome: m.nome }; await scrivi(t, null); k = vista(D.tavoli[t.id]); }
      u = usi[k.id]; var altri = u && u.disp !== m.disp && Date.now() - u.t < 90000 ? u.nome : null; if (!altri) usi[k.id] = { disp: m.disp, nome: m.nome, t: Date.now() }; k = copiaDi(k); k.occupato_da = altri; k.nuovo = nuovo; return k;
    },
    tieni: function (m) { var c = corrente(m.id), u = usi[m.id]; if (m.lascia) { if (u && u.disp === m.disp) delete usi[m.id]; } else usi[m.id] = { disp: m.disp, nome: m.nome, t: Date.now() }; return !c || c.chiuso ? null : { vl: c.vl }; },
    salva: async function (x) {
      var c = corrente(x.id); if (c && c.e && c.e.salvataggio === x.salvataggio) return { vl: c.e.vl };                                 // risposta persa: era gia' passato
      if (c ? c.chiuso : !x.base || occupante(x.tavolo_id, x.id)) throw errore('RC001', 'Il tavolo è stato chiuso da un altro dispositivo');
      if (c && ((x.vl || 0) !== c.vl || !c.vl && (x.base || 0) < c.base)) throw errore('RC002', 'Il tavolo è stato modificato da un altro dispositivo');
      if (!x.chiuso && (x.dati.collegati || []).some(function (t) { return occupante(t, x.id); })) throw errore('P0001', 'Il tavolo da collegare è già occupato'); return { vl: await scrivi(x, c) };
    },
    sposta: async function (m) {
      var c = corrente(m.id), d = occupante(m.dest.id, m.id), t, r; if (!c || c.chiuso) throw errore('RC001', 'Il tavolo è stato chiuso da un altro dispositivo'); if (c.tavolo === m.dest.id) return copiaDi(c.v); if ((m.vl || 0) !== c.vl) throw errore('RC002', 'Il tavolo è stato modificato da un altro dispositivo');
      if (c.v.dati.romana && c.v.dati.romana.pagate || d && d.dati.romana && d.dati.romana.pagate) throw errore('P0001', 'Conto alla romana in corso: completa le quote');
      function stato(v, nome) { return { id: v.id, tavolo_id: v.tavolo_id, nome: nome, dati: copiaDi(v.dati), totale: v.totale, coperti: v.coperti, aperto_il: v.aperto_il, preconto: !!v.preconto_il, disp: m.disp, operatore_nome: m.nome, base: v.versione }; }
      if (!d) { t = stato(c.v, m.dest.nome); t.tavolo_id = m.dest.id; await scrivi(t, c); r = vista(D.tavoli[t.id]); r.unito = false; return copiaDi(r); }
      if (d.dati.righe.length + c.v.dati.righe.length > 200) throw errore('P0001', 'Troppe righe per unire i due conti'); t = stato(d, m.dest.nome); t.dati.righe = d.dati.righe.concat(c.v.dati.righe); t.dati.storni = (d.dati.storni || []).concat(c.v.dati.storni || []); if (!t.dati.cli) t.dati.cli = c.v.dati.cli || null; t.totale = Math.round((Number(d.totale) + Number(c.v.totale)) * 100) / 100; t.coperti = Math.min(999, d.coperti + c.v.coperti); t.preconto = false;
      await scrivi(t, corrente(d.id)); var f = stato(c.v, m.nomeDa); f.chiuso = true; f.dati = { righe: [] }; f.totale = 0; await scrivi(f, c); r = copiaDi(vista(D.tavoli[t.id])); r.unito = true; return r;
    },
    sospesi: function () { return copiaDi(D.sospesi); },
    sospendi: async function (s) { if (!D.sospesi.some(function (x) { return x.id === s.id; })) { D.sospesi.push(s); await salva('sospesi'); } return true; },
    riprendi: async function (m) { var n = D.sospesi.length; D.sospesi = D.sospesi.filter(function (x) { return x.id !== m.id; }); await salva('sospesi'); return D.sospesi.length < n; },
    /* Numero dello scontrino: stessa regola del database (privato.numera) */
    numera: async function (m) {
      if (fatti[m.k]) return fatti[m.k]; var N = numeri(m.f);
      var p = /^(\d{2})[\/-](\d{2})[\/-](\d{4}) (?:n\. |\d{2}:\d{2} )(?:(\d{4})-)?(\d{4})( \(contato\))?$/.exec(m.rif || '');
      if (m.libera) { if (p && p[6] && Number(p[4]) === N.z && Number(p[5]) === N.doc) { N.doc--; await salva('num'); } return ''; }
      if (p && p[4]) { if (Number(p[4]) > N.z || Number(p[4]) === N.z && Number(p[5]) > (N.doc || 0)) { N.z = Number(p[4]); N.doc = Number(p[5]); await salva('num'); } return m.rif; }
      if (!N.z || !p && N.doc === null) return m.rif || ''; var n = p ? Number(p[5]) : N.doc + 1, o = new Date(), g = p ? p[1] + '/' + p[2] + '/' + p[3] : ('0' + o.getDate()).slice(-2) + '/' + ('0' + (o.getMonth() + 1)).slice(-2) + '/' + o.getFullYear();
      if (p && n === 1 && N.doc >= 1) { N.z++; N.doc = 0; } N.doc = Math.max(N.doc || 0, n); await salva('num'); return (fatti[m.k] = g + ' n. ' + ('000' + N.z).slice(-4) + '-' + ('000' + n).slice(-4) + (p ? '' : ' (contato)'));
    },
    /* Appena si ritrovano, ognuno porta quello che sa di piu' recente */
    porta: async function (m) {
      if (!D.sala) { D.sala = { sale: m.sale, tavoli: m.tavoli, conti: [], t: 0 }; } m.via.forEach(function (id) { var c = corrente(id); if (c && !c.e && !c.vl) D.sala.conti = D.sala.conti.filter(function (k) { return k.id !== id; }); });
      m.conti.forEach(function (k) { var c = corrente(k.id); if (k.vl || !k.versione) return; if (c) { if (!c.e && k.versione > c.base) notaTavolo(k); } else if (!via[k.id] && !occupante(k.tavolo_id) && new Date(k.aperto_il).getTime() > (D.sala.t || 0) - 60000) D.sala.conti.push(k); }); tieni('sala', D.sala); var dN = m.num || {}, f; for (f in dN) { var N = numeri(f), q = dN[f]; if (q && (q.z > N.z || q.z === N.z && q.doc > N.doc)) { N.z = q.z; N.doc = q.doc; } } await salva('num'); return true;
    },
    /* Un dispositivo che era rimasto da solo consegna i suoi tavoli */
    rientra: async function (m) {
      var t = m.t, c = corrente(t.id), altro = occupante(t.tavolo_id, t.id), va = !c ? !altro : !c.chiuso && !(altro && !t.chiuso) && (t.daCapo === Lan.mio && t.vlCapo === c.vl || t.vlCapo === undefined && !c.vl && (t.base || 0) >= c.base || !!c.e && t.firme.indexOf(c.e.salvataggio) >= 0);
      if (c && c.chiuso && t.chiuso) return { esito: 'chiuso' }; if (va) return { esito: t.chiuso ? 'chiuso' : 'ok', vl: await scrivi(t, c) };
      if (t.chiuso) return { esito: 'chiuso', messaggio: 'Il tavolo ' + t.nome + ' risulta chiuso qui, ma un altro dispositivo lo ha cambiato mentre eri isolato: controllalo in Sala' };
      if (t.dati.righe.length) await OPERE.sospendi(sospesoDi(t)); return { esito: 'sospeso', messaggio: 'Il tavolo ' + t.nome + ' è stato usato anche da un altro dispositivo mentre eri isolato: il tuo conto è tra i Sospesi' };
    }
  };
  /* Una numerazione per ogni stampante fiscale; '' = la principale */
  function numeri(f) {
    f = f || ''; if (!D.num || D.num.z !== undefined) D.num = {}; if (D.num[f]) return D.num[f]; var r = D.cat ? D.cat.r : [{}], x = f ? uno(r[9] || [], f) || {} : { z: r[0].fiscale_z, doc: r[0].fiscale_doc };
    return (D.num[f] = { z: x.z || 0, doc: x.doc === undefined ? null : x.doc });
  }
  function tuttiNumeri() { var o = { '': numeri('') }; ((D.cat && D.cat.r[9]) || []).forEach(function (x) { o[x.id] = numeri(x.id); }); return o; }
  /* Con la rete: ultimo scontrino uscito da qualsiasi dispositivo, per ripartire dal numero giusto se cade */
  async function leggiNumeri() { if (giu || !D.cat) return; try { var n = await ok(sb.from('impostazioni').select('fiscale_z,fiscale_doc').eq('id', 1).single()); D.cat.r[0].fiscale_z = n.fiscale_z; D.cat.r[0].fiscale_doc = n.fiscale_doc; if ((D.cat.r[9] || []).length) (await ok(sb.from('fiscali').select('*'))).forEach(function (x) { var y = uno(D.cat.r[9], x.id); if (y) { y.z = x.z; y.doc = x.doc; } }); tieni('cat', D.cat); } catch (e) { /* al prossimo giro */ } }
  function esegui(op, m) { var p = fila.then(function () { return OPERE[op](m); }); fila = p.catch(function () { /* l'errore lo riceve chi ha chiesto */ }); return p; }
  Lan.gestisci(async function (op, m, da) {
    if (op === 'chi') { if (!giu) { if (app.dentro && Date.now() - viva > 3000) caduta(); return { attivo: false, rete: true, dentro: !!app.dentro }; } if (m.sveglia) torna(); return { attivo: D.capo === Lan.mio, capo: D.capo, rete: false, dentro: !!app.dentro }; }
    if (op === 'dopo') return dopo[m.id] || null; if (!OPERE[op]) throw errore('NO', 'Aggiorna il sito su questo dispositivo');
    if (!giu) throw errore('RETE', 'Il dispositivo di riferimento ha già Internet'); if (D.capo !== Lan.mio) throw errore('CAPO', 'Il riferimento è un altro'); return esegui(op, m);
  });
  /* Una sola porta per tutte le operazioni sui tavoli senza Internet */
  async function chiedi1(op, m) {
    if (!D.capo && Lan.attiva()) await eleggi(); if (!legato() || solo) return esegui(op, m); var capo = D.capo;
    for (var g = 0; g < 2; g++) try { return await Lan.manda(capo, op, m, 5000); } catch (e) {
      if (e.codice === 'RETE') { if (inCorso || await torna()) { var t = new Error('Rete appena tornata: ripeti l’operazione (network)'); t.tornata = true; throw t; } break; }
      if (e.codice === 'CAPO') break; if (e.codice && e.codice !== 'NO') throw errore(e.codice, e.message);
    }
    solo = true; mostra(); return esegui(op, m);
  }
  async function interroga(m) { return (await Promise.all(Lan.altri().map(async function (d) { try { return { id: d.id, r: await Lan.manda(d.id, 'chi', m || {}, 2500) }; } catch (e) { return null; } }))).filter(function (x) { return x && x.r.dentro; }).sort(function (a, b) { return Lan.posto(a.id) - Lan.posto(b.id); }); }
  function eleggi() {
    if (!elezione) elezione = (async function () {
      try { await Lan.stato(); } catch (e) { /* si prova lo stesso */ } var l = await interroga(), att = l.filter(function (x) { return x.r.attivo; })[0], c = att ? att.id : [Lan.mio].concat(l.map(function (x) { return x.id; })).sort(function (a, b) { return Lan.posto(a) - Lan.posto(b); })[0];
      if (!giu || D.capo) return; D.capo = c; solo = c !== Lan.mio; await salva('capo').catch(function () { /* vale finche' resta aperto */ }); mostra(); if (solo) bada();
    })().finally(function () { elezione = null; });
    return elezione;
  }
  /* Ogni pochi secondi, senza Internet: il riferimento risponde? */
  async function bada() {
    if (!giu || !Lan.attiva() || badando) return; badando = true; giri++;
    try {
      if (!D.capo) return await eleggi();
      if (D.capo === Lan.mio) { if (giri % 3 === 0) { var a = (await interroga()).filter(function (x) { return x.r.attivo && Lan.posto(x.id) < Lan.posto(Lan.mio); })[0]; if (a && giu) { D.capo = a.id; solo = true; if (D.sala) D.sala.da = null; await salva('capo'); mostra(); } } return; }
      var capo = D.capo, r; try { r = await Lan.manda(capo, 'chi', {}, 3000); } catch (e) { if (!solo) { solo = true; mostra(); } return; }
      if (r.rete) { torna(); return; } if (!r.attivo) { if (r.capo && r.capo !== capo) { D.capo = r.capo; solo = r.capo !== Lan.mio; await salva('capo'); mostra(); } return; }
      if (solo) { await rientra(capo); } if (!solo && (giri % 2 === 0 || !D.sala || D.sala.da !== capo)) await aggiornaSala();
    } catch (e) { console.warn(e.message); } finally { badando = false; }
  }
  async function aggiornaSala() { var s = await chiedi1('sala', {}); s.conti.forEach(function (k) { if (k.eta !== undefined) k.visto_il = new Date(Date.now() - k.eta).toISOString(); }); if (legato() && !solo) { s.da = D.capo; tieni('sala', s); } return s; }
  var rientro = null;
  function rientra(capo) { if (!rientro) rientro = rientra1(capo).finally(function () { rientro = null; }); return rientro; }
  async function rientra1(capo) {
    if (app.salva) await app.salva(); var ora = Date.now(); if (D.sala && D.sala.da !== capo) await Lan.manda(capo, 'porta', { sale: D.sala.sale, tavoli: D.sala.tavoli, conti: D.sala.conti, num: tuttiNumeri(), via: Object.keys(via).filter(function (id) { return ora - via[id] < 180000; }) }, 6000);
    while (true) {
      if (app.salva) await app.salva(); var k = Object.keys(D.tavoli).sort(function (a, b) { return (D.tavoli[b].chiuso ? 1 : 0) - (D.tavoli[a].chiuso ? 1 : 0); }); if (!k.length) break; var t = D.tavoli[k[0]], r = await Lan.manda(capo, 'rientra', { t: t }, 6000), adesso = D.tavoli[k[0]];
      if (r.messaggio) avviso(r.messaggio + '.', 'errore'); if (r.esito === 'ok' && adesso !== t) { adesso.vlCapo = r.vl; adesso.daCapo = capo; continue; }
      delete D.tavoli[k[0]]; notaTavolo(r.esito === 'ok' ? { id: t.id, tavolo_id: t.tavolo_id, versione: t.base, vl: r.vl, dati: t.dati, totale: t.totale, coperti: t.coperti, aperto_il: t.aperto_il } : { id: t.id, chiuso: true }); await salva('tavoli'); if (app.tavolo) app.tavolo(t.id, r.esito === 'ok' ? { vl: r.vl } : null, t.chiuso);
    }
    while (D.sospesi.length) { await Lan.manda(capo, 'sospendi', D.sospesi[0], 6000); D.sospesi.shift(); await salva('sospesi'); }
    solo = false; mostra(); if (app.legata) app.legata();
  }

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
    nfLista: nfLista, nfMetti: nfMetti, nfTogli: nfTogli, leggiNumeri: leggiNumeri, chiedi: chiedi1, salaOra: aggiornaSala, notaTavolo: notaTavolo, togli: async function (x) { var i = D.coda.indexOf(x); if (i >= 0) D.coda.splice(i, 1); await salva('coda'); mostra(); },
    numera: function (rif, f) { return chiedi1('numera', { f: f || '', rif: rif || '', k: nuovoId() }); }, liberaNumero: function (rif, f) { return chiedi1('numera', { f: f || '', rif: rif || '', libera: true, k: nuovoId() }); }, pulisci: function () { if (D.capo || D.num) { D.capo = null; D.num = null; tieni('capo', null); tieni('num', null); } },
    ricordaPin: ricordaPin, entra: entra, conserva: function (id, g) { if (id && g && g !== 'nessuno') { D.gett[id] = g; tieni('gett', D.gett); } }, dimentica: function (id) { delete D.gett[id]; tieni('gett', D.gett); }
  };
})();
