/* Versione standalone: il database sta nella cassa principale ("server") e gli altri dispositivi lo usano dalla rete locale ("client").
   Le pagine fanno le stesse richieste di sempre: qui si decide se vanno al database dell'app o alla cassa principale. Nella versione Pro questo file non fa niente. */
/* Nelle impostazioni aperte dentro la cassa si usa il database gia' acceso della cassa */
var Locale = DENTRO ? DENTRO.Locale : (function () {
  var C = window.RENKO_CONFIG || {}, LOC = !!C.locale, tipo = LOC ? leggiLocale('renko_tipo') || '' : '', motore = null, att = {}, n = 0, pronta = null, fermo = '', pezzi = {}, codice = null, ultimoIp = '';
  var SRV = {}; try { SRV = JSON.parse(leggiLocale('renko_server') || '{}'); } catch (e) { SRV = {}; }
  function server() { return tipo === 'server'; } function client() { return tipo === 'client'; } function attivo() { return LOC && !!tipo; }

  /* ---- il database dell'app, solo sulla cassa principale */
  function chiedi1(op, d, f) { return new Promise(function (si, no) { var id = 'm' + (++n); att[id] = [si, no]; motore.postMessage({ op: op, id: id, d: d, f: f }, f ? [f.wasm, f.initdb, f.data, f.pgcrypto] : []); }); }
  async function prendi(f, come) { var r = await fetch('locale/' + f); if (!r.ok) throw new Error('Manca un pezzo del programma (' + f + '): reinstalla l’app'); return r[come](); }
  function apri(avanza) {
    if (!pronta) pronta = (async function () {
      if (!window.WebAssembly || !window.Worker || !window.indexedDB) throw new Error('Il motore web di questo dispositivo è troppo vecchio per fare da cassa principale. Aggiorna “Android System WebView” dal Play Store, oppure usalo come client');
      var v = /Chrome\/(\d+)/.exec(navigator.userAgent); if (v && Number(v[1]) < 95) throw new Error('Il motore web di questo dispositivo è troppo vecchio (versione ' + v[1] + ', serve almeno la 95) per fare da cassa principale. Aggiorna “Android System WebView” dal Play Store, oppure usalo come client');
      var l = await Promise.all([prendi('db-motore.js', 'text'), prendi('db.wasm', 'arrayBuffer'), prendi('db-initdb.wasm', 'arrayBuffer'), prendi('db.data', 'arrayBuffer'), prendi('db-pgcrypto.bin', 'arrayBuffer'), prendi('db-sql.json', 'json')]);
      motore = new Worker(URL.createObjectURL(new Blob([l[0]], { type: 'text/javascript' })));
      motore.onmessage = function (e) { var d = e.data; if (d.avanza !== undefined) { if (avanza) avanza(d.avanza, d.tot); return; } var a = att[d.id]; if (!a) return; delete att[d.id]; if (d.errore) a[1](Object.assign(new Error(d.errore), { code: d.codice })); else a[0](d.r); };
      motore.onerror = function (e) { console.error('Database: ' + e.message); };
      var dove = await chiedi1('apri', null, { wasm: l[1], initdb: l[2], data: l[3], pgcrypto: l[4], sql: l[5] }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* resta com'e' */ });
      var s = await chiedi1('stato'); if (window.Lan && s.utenti) Lan.chiave(s.chiave); return Object.assign({ dove: dove }, s);
    })();
    return pronta;
  }
  function comando(op, d) { return apri().then(function () { return chiedi1(op, d); }); }

  /* ---- una richiesta della pagina: stessa forma di fetch */
  async function chiama(u, o) {
    o = o || {}; var h = {}, x = new URL(String(u && u.url || u), location.href); new Headers(o.headers || {}).forEach(function (v, k) { h[k] = v; }); var r = { m: (o.method || 'GET').toUpperCase(), url: x.pathname + x.search, h: h, corpo: o.body || '' }, e;
    if (server()) e = await comando('http', r); else e = await allaCassa(r, o.signal);
    if (e.s === 401 && !uscito) { uscito = true; togliLocale(doveAccesso()); togliLocale('renko_dentro'); togliLocale('renko_operatore'); setTimeout(function () { location.reload(); }, 50); }      /* accesso annullato, per esempio dopo il cambio di password: si rientra */
    return new Response(e.s === 204 || e.s === 304 ? null : e.c, { status: e.s, headers: { 'content-type': 'application/json' } });
  }
  function fetchLocale(u, o) {
    var s = o && o.signal; if (!s) return chiama(u, o);
    return new Promise(function (si, no) { function via() { no(new DOMException('abort', 'AbortError')); } if (s.aborted) return via(); s.addEventListener('abort', via); chiama(u, o).then(si, no); });
  }
  function indirizzo() { return { ip: SRV.ip, porta: SRV.porta || 47800 }; }
  /* Prima l'ultimo indirizzo che ha risposto, poi quello dell'elenco. Se il collegamento non e' partito si puo' riprovare altrove senza rischi; se la richiesta e' partita si ripetono solo le letture */
  async function allaCassa(r) {
    var legge = r.m === 'GET' || /\/rpc\/(staff_cerca|mio_|config_pubblica|backup_pezzo)/.test(r.url), d = SRV.id && Lan.uno(SRV.id), l = [[SRV.ip, SRV.porta || 47800]], e, a, err; if (d && d.ip && d.ip !== SRV.ip) l.push([d.ip, d.porta || 47800]);
    for (var j = 0; j < l.length && !e; j++) try { a = l[j]; e = await Lan.mandaA(a[0], a[1], 'db', r, 15000); } catch (x) { err = x; if (x.codice === 'FERMO') throw new TypeError('La cassa principale sta passando alla versione Pro (network)'); if (!legge && !/non raggiungibile/.test(x.message)) break; }
    if (!e) throw new TypeError('Failed to fetch: la cassa principale non risponde, ' + err.message); if (a[0] !== SRV.ip) { SRV.ip = a[0]; SRV.porta = a[1]; salvaLocale('renko_server', JSON.stringify(SRV)); }
    if (e.parti) { var t = e.c; for (var i = 1; i < e.parti; i++) t += await Lan.mandaA(a[0], a[1], 'pezzo', { k: e.k, i: i }, 15000); e.c = t; } return e;
  }

  /* ---- messaggi degli altri dispositivi (arrivano gia' decifrati da dispositivi.js). undefined = non e' roba di qui */
  var GRANDE = 900000;
  async function arriva(op, d, da) {
    if (!attivo()) return undefined;
    if (op === 'db' && server()) {
      if (fermo) throw Object.assign(new Error(fermo), { codice: 'FERMO' }); var r = await comando('http', d); if (!r.c || r.c.length <= GRANDE) return r;
      var k = nuovoId(), l = [], ora = Date.now(); for (var i = 0; i < r.c.length; i += GRANDE) l.push(r.c.slice(i, i + GRANDE)); for (var z in pezzi) if (ora - pezzi[z].t > 120000) delete pezzi[z]; pezzi[k] = { t: ora, l: l }; return { s: r.s, c: l[0], parti: l.length, k: k };
    }
    if (op === 'pezzo' && server()) { var p = pezzi[d.k]; if (!p) throw Object.assign(new Error('risposta scaduta'), { codice: 'NO' }); var t = p.l[d.i]; if (d.i === p.l.length - 1) delete pezzi[d.k]; return t; }
    if (op === 'pro' && client() && da === SRV.id) return passaggio(d); return undefined;
  }
  /* La cassa principale passa al cloud: qui ci si ferma, e poi ci si sposta insieme */
  var velo = null;
  function passaggio(d) {
    if (d.stato) { var c = window.Cassa ? Cassa.contoAperto() || (Cassa.tavoloAperto && Cassa.tavoloAperto() ? 1 : 0) : 0; return { daInviare: window.Rete ? Rete.daInviare() : 0, aperto: c }; }
    if (d.fermo !== undefined) { if (d.fermo && !velo) velo = finestra('Passaggio alla versione Pro', '<p>La cassa principale sta copiando i dati nel cloud. Aspetta: si riparte da solo.</p>', []); else if (!d.fermo && velo) { velo.chiudi(); velo = null; } return true; }
    if (d.vai) { setTimeout(function () { installa(Object.assign({ tipo: 'pro', disp: leggiLocale('renko_dispositivo') }, d.vai)).catch(function (e) { avviso(traduci(e), 'errore'); }); }, 300); return true; } return null;
  }

  /* ---- collegare un dispositivo nuovo: IP della cassa principale e un codice che vale dieci minuti e una volta sola */
  function b64(u) { return btoa(String.fromCharCode.apply(null, u)); } function da64(t) { return Uint8Array.from(atob(t), function (c) { return c.charCodeAt(0); }); }
  async function daCodice(c, sale) { var k = await crypto.subtle.importKey('raw', new TextEncoder().encode(c), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: da64(sale), iterations: 250000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  async function chiudi(o, k) { var iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(o))))); }
  async function scopri(t, k) { var p = t.split('.'); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: da64(p[0]) }, k, da64(p[1])))); }
  function pulito(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function nuovoCodice() { var A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', o = ''; while (o.length < 8) { var b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) o += A[b % 31]; } codice = { c: o, fino: Date.now() + 600000, prove: 0, usato: null }; return o; }
  /* Richiesta di chi non ha ancora la chiave. Restituisce la risposta da mandare, o null */
  async function coppia(testo) {
    if (!server() || testo.charAt(0) !== '{') return null; var m; try { m = JSON.parse(testo); } catch (e) { return null; } if (!m.coppia) return null; if (!codice || codice.fino < Date.now() || codice.prove >= 5) return '{"no":"scaduto"}'; var cc = codice; cc.prove++;
    var k, d; try { k = await daCodice(cc.c, m.sale); d = await scopri(m.d, k); } catch (e) { return '{"no":"codice"}'; }
    var s = (await sb.auth.getSession()).data.session; if (!s) return '{"no":"accesso"}'; var st = await comando('stato'), g = s.access_token.split('.')[2], ses; try { ses = await comando('ospita', { gettone: g }); } catch (e) { return '{"no":"accesso"}'; }
    codice = null; cc.usato = true; if (cc.poi) cc.poi(d); return JSON.stringify({ d: await chiudi({ chiave: st.chiave, id: Lan.mio, nome: Lan.nome(), dispositivi: Lan.dispositivi(), sessione: ses }, k) });
  }
  async function unisciti(ip, c) {
    c = pulito(c); if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) throw new Error('L’indirizzo deve essere come 192.168.1.50'); if (c.length !== 8) throw new Error('Il codice ha 8 tra lettere e numeri');
    var sale = b64(crypto.getRandomValues(new Uint8Array(16))), k = await daCodice(c, sale), t; t = await Lan.grezzo(ip, 47800, JSON.stringify({ coppia: 1, sale: sale, d: await chiudi({ id: Lan.mio }, k) }), 15000); var r; try { r = JSON.parse(t); } catch (e) { throw new Error('A quell’indirizzo c’è un Renko Card che non è la cassa principale'); }
    if (r.no) throw new Error({ scaduto: 'Il codice è scaduto: sulla cassa principale fanne uno nuovo', codice: 'Codice sbagliato: ricontrollalo', accesso: 'Sulla cassa principale non è entrato nessuno: fai l’accesso e riprova' }[r.no] || 'Collegamento rifiutato'); r = await scopri(r.d, k);
    SRV = { ip: ip, porta: 47800, id: r.id, nome: r.nome }; salvaLocale('renko_server', JSON.stringify(SRV)); Lan.entra(r.chiave, r.dispositivi); tipo = 'client'; salvaLocale('renko_tipo', tipo); ricorda(r.sessione); return SRV;
  }
  /* L'accesso gia' fatto si lascia dove lo cerca la libreria di Supabase */
  var uscito = false;
  function doveAccesso() { var x = RenkoLib.createClient(C.url, C.key, { auth: { autoRefreshToken: false, persistSession: false } }); return x.auth.storageKey || 'sb-' + new URL(C.url).hostname.split('.')[0] + '-auth-token'; }
  function ricorda(s) { salvaLocale(doveAccesso(), JSON.stringify(s)); }
  async function cambiaIp(ip) { ip = String(ip).trim(); if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) throw new Error('L’indirizzo deve essere come 192.168.1.50'); var r = await Lan.mandaA(ip, 47800, 'ciao', {}, 5000); SRV.ip = ip; salvaLocale('renko_server', JSON.stringify(SRV)); var d = Lan.uno(SRV.id); if (d) { d.ip = ip; d.porta = 47800; } return r; }
  function finestraIp() { finestra('Cassa principale', '<p>Questo dispositivo usa i dati di <b>' + esc(SRV.nome || 'un’altra cassa') + '</b>. Se il suo indirizzo è cambiato, scrivi quello nuovo: lo trovi sulla cassa principale, in Menu, Collega un dispositivo.</p>' + campo('Indirizzo IP', 'ip', indirizzo().ip, 'inputmode="decimal" placeholder="192.168.1.50"'), [{ t: 'Annulla' }, { t: 'Prova e salva', c: '', f: async function (v) { await cambiaIp(val(v, 'ip')); avviso('Collegato alla cassa principale'); if (window.Rete) Rete.torna(); else location.reload(); } }]); }
  async function finestraCollega() {
    var s = await Lan.stato(), c = nuovoCodice(), v = finestra('Collega un palmare o un’altra cassa', '<p>Installa l’app sul dispositivo nuovo, scegli <b>Standalone</b> e poi <b>Si collega a una cassa principale</b>. Ti chiederà questi dati:</p><div class="coppia"><div><small>Indirizzo della cassa principale</small><b>' + esc(s.ip || 'senza rete') + '</b></div><div><small>Codice</small><b>' + c.slice(0, 4) + ' ' + c.slice(4) + '</b></div></div><p class="nota">Il codice vale dieci minuti e per un dispositivo solo. I due dispositivi devono essere sulla stessa rete. Consiglio: nel router assegna a questa cassa un indirizzo fisso.</p>' + (s.porta ? '' : '<p class="prova ko">Questa cassa non riesce ad ascoltare gli altri: chiudi e riapri il programma.</p>'), [{ t: 'Chiudi' }, { t: 'Nuovo codice', f: function () { setTimeout(finestraCollega, 200); } }]);
    codice.poi = function () { v.chiudi(); avviso('Dispositivo collegato: adesso sceglie il suo nome'); }; v.allaChiusura = function () { if (codice && codice.c === c) codice = null; };
  }

  /* ---- prima apertura e cambio di versione: lo fa l'app */
  function installa(d) { return new Promise(function (si, no) { if (!window.CassaBridge || !window.CassaBridge.installa) return no(new Error('Serve l’app Renko Card Cassa aggiornata')); window.__installaEsito = function (bene, testo) { if (bene) si(); else no(new Error(testo)); }; window.CassaBridge.installa(JSON.stringify(d)); }); }
  async function crea(d, avanza) { await apri(avanza); var r = await chiedi1('crea', d); tipo = 'server'; salvaLocale('renko_tipo', tipo); ricorda(r.sessione); Lan.chiave((await chiedi1('stato')).chiave); return r.recupero; }
  function diventa(t) { tipo = t; salvaLocale('renko_tipo', t); }
  /* Dopo l'accesso: la cassa principale si segna come tale, dice agli altri dov'e' e si fa un backup al giorno */
  async function presentato() {
    if (!server()) return; var s = await Lan.stato(), d = Lan.uno(Lan.mio); if (!d) return; if (!d.principale) await Lan.salva(Lan.mio, d.nome, true); if (s.ip && s.ip !== ultimoIp) { ultimoIp = s.ip; Lan.altri().forEach(function (x) { Lan.manda(x.id, 'ciao', {}, 3000).catch(function () { /* spento */ }); }); }
    if (!leggiLocale('renko_backup_scelto') && Backup.puo()) { var b = (await ok(sb.from('impostazioni').select('backup').eq('id', 1).single())).backup || {}; if (!b.dispositivo) await ok(sb.from('impostazioni').update({ backup: Object.assign({}, b, { dispositivo: Lan.mio, nome: d.nome, ora: '04:00', tieni: 30 }) }).eq('id', 1)); salvaLocale('renko_backup_scelto', '1'); }
  }
  function finestraRecupero() {
    finestra('Password dimenticata', '<p>Serve il codice di recupero che hai scritto quando hai preparato la cassa.</p>' + campo('Email', 'e', '', 'type="email"') + campo('Codice di recupero', 'c', '', 'autocomplete="off" autocapitalize="characters"') + campo('Nuova password', 'p', '', 'type="password" autocomplete="new-password"'), [{ t: 'Annulla' }, { t: 'Cambia la password', c: '', f: async function (v) { var r = await comando('recupera', { email: val(v, 'e').trim(), codice: val(v, 'c'), password: val(v, 'p') }); mostraRecupero(r.recupero); } }]);
  }
  function mostraRecupero(c, poi) { var v = finestra('Codice di recupero', '<p>Scrivilo su un foglio e tienilo in un posto sicuro: serve se dimentichi la password. Non si può rivedere.</p><div class="coppia"><div><b>' + c.replace(/(.{4})(?=.)/g, '$1 ') + '</b></div></div>', [{ t: 'L’ho scritto', c: '' }]); v.allaChiusura = poi || null; }

  /* ---- passaggio alla versione Pro: tutto quello che c'e' qui va nel cloud */
  function versoPro() {
    if (!server()) return avviso('Si fa dalla cassa principale.', 'errore');
    var v = finestra('Passa alla versione Pro', '<p>Copia nel cloud tutto quello che c’è su questa cassa: archivi, clienti, saldi, vendite, tavoli aperti e impostazioni. Prima devono essere pronti il sito su Cloudflare e il progetto Supabase con tutte le SQL eseguite.</p>' + campo('Indirizzo del sito', 'sito', '', 'placeholder="https://mio-sito.pages.dev" autocapitalize="off"') + campo('URL del progetto Supabase', 'url', '', 'placeholder="https://xxxx.supabase.co" autocapitalize="off"') + '<label>Chiave anon / publishable<textarea name="key" rows="3" autocapitalize="off"></textarea></label><div class="due">' + campo('Email dell’amministratore nel cloud', 'e', '', 'type="email" autocomplete="off"') + campo('Password', 'p', '', 'type="password" autocomplete="off"') + '</div><p class="nota">L’account si crea una volta sola dal sito, in admin.html, e si abilita con la SQL 2.</p><div id="prE"></div>',
      [{ t: 'Annulla' }, { t: 'Controlla', c: '', f: async function (w) { await controllaPro(w); return false; } }], 'larga'); return v;
  }
  async function controllaPro(w) {
    var d = { sito: val(w, 'sito').trim(), url: val(w, 'url').trim().replace(/\/+$/, ''), key: $('[name=key]', w).value.trim() }, E = $('#prE', w); if (!d.sito) throw new Error('Scrivi l’indirizzo del sito'); if (!/^https?:\/\/[^\s/]+$/.test(d.url) || d.key.length < 20) throw new Error('Controlla l’URL di Supabase e la chiave'); if (chiaveSegreta(d.key)) throw new Error('Questa è la chiave segreta: usa quella anon / publishable'); if (!/:\/\//.test(d.sito)) d.sito = 'https://' + d.sito; d.sito = d.sito.replace(/[?#].*$/, '').replace(/\/([^/]*\.html|admin|cassa)?\/*$/i, '');
    E.innerHTML = '<p class="nota">Controllo il cloud…</p>'; var cl, R;
    try {
      cl = RenkoLib.createClient(d.url, d.key, { auth: { persistSession: false, autoRefreshToken: true, storageKey: 'renko-passaggio' } }); R = async function (nome, par) { var x = await cl.rpc(nome, par || {}); if (x.error) throw x.error; return x.data; };
      var a = await cl.auth.signInWithPassword({ email: val(w, 'e').trim(), password: val(w, 'p') }); if (a.error) throw a.error; if (await R('mio_ruolo') !== 'admin') throw new Error('Questo account non è amministratore nel cloud: esegui la SQL 2 con la sua email');
      var t = await cl.rpc('dispositivo_presenta', { p_id: Lan.mio, p_ip: '', p_porta: 0, p_tipo: window.CassaBridge && window.CassaBridge.windows ? 'windows' : 'android', p_app: '' }); if (t.error) throw t.error;
      var la, qua; try { la = await R('backup_prepara'); await R('dispositivo_tipo', { p_id: Lan.mio, p_nome: Lan.nome(), p_palmare: false, p_funzioni: null }); } catch (e) { if (/PGRST202|42883/.test(e.code || '')) throw new Error('Nel progetto Supabase mancano delle SQL: eseguile tutte, in ordine, e riprova'); throw e; } qua = await rpc('backup_prepara');
    } catch (e) { E.innerHTML = ''; throw e; }
    function quanti(m, t) { var x = m.tabelle.filter(function (y) { return y.t === 'public.' + t; })[0]; return x ? x.righe : 0; }
    var pieno = quanti(la, 'conti') + quanti(la, 'prodotti') + quanti(la, 'clienti') + quanti(la, 'movimenti'), fuori = [], male = [];
    await Promise.all(Lan.altri().map(async function (x) { try { var s = await Lan.manda(x.id, 'pro', { stato: true }, 4000); if (s && (s.daInviare || s.aperto)) male.push(x.nome + (s.daInviare ? ': ha vendite da inviare' : ': ha un conto aperto')); } catch (e) { fuori.push(x.nome); } }));
    E.innerHTML = '<h3>Da copiare</h3><div class="conta">' + Object.keys(Backup.NOMI).filter(function (k) { return quanti(qua, k); }).map(function (k) { return '<span>' + esc(Backup.NOMI[k]) + '<b>' + quanti(qua, k) + '</b></span>'; }).join('') + '</div>' + (male.length ? '<p class="prova ko">Prima chiudi questi lavori: ' + esc(male.join('; ')) + '.</p>' : '') + (fuori.length ? '<p class="prova">Non rispondono: <b>' + esc(fuori.join(', ')) + '</b>. Se hanno vendite ancora da inviare, accendili e riprova: altrimenti quelle vendite non arrivano nel cloud. Dopo andranno passati a Pro a mano.</p>' : '') +
      (pieno ? '<p class="avvertenza">Nel cloud ci sono già dei dati (' + quanti(la, 'prodotti') + ' prodotti, ' + quanti(la, 'conti') + ' conti, ' + quanti(la, 'clienti') + ' clienti card): verranno <b>cancellati</b> e sostituiti con quelli di questa cassa. Prima ne salvo una copia qui.</p>' + campo('Scrivi SOSTITUISCI per confermare', 'conf', '', 'autocomplete="off" autocapitalize="characters"') : '') + '<div id="prP"></div><button type="button" class="btn largo" id="prVia"' + (male.length ? ' disabled' : '') + '>Copia tutto nel cloud e passa a Pro</button>';
    $('#prVia', w).onclick = function () { var b = this; conBlocco(b, async function () { if (pieno && val(w, 'conf').trim().toUpperCase() !== 'SOSTITUISCI') throw new Error('Scrivi SOSTITUISCI per confermare'); if (window.Cassa && Cassa.contoAperto()) throw new Error('C’è un conto aperto: chiudilo o mettilo nei sospesi'); await copiaPro(w, d, R, pieno); }); };
  }
  async function aTutti(m) { await Promise.all(Lan.altri().map(function (x) { return Lan.manda(x.id, 'pro', m, 4000).catch(function () { /* spento: si sposta a mano */ }); })); }
  async function copiaPro(w, d, R, pieno) {
    var P = $('#prP', w), fatto = false; function dico(t, a, b) { P.innerHTML = '<div class="passo"><span>' + esc(t) + '</span><div><i style="width:' + (b ? Math.round(a / b * 100) : 5) + '%"></i></div></div>'; } $$('.azioni .btn', w).forEach(function (b) { b.disabled = true; });
    try {
      await aTutti({ fermo: true }); fermo = 'La cassa principale sta passando alla versione Pro';
      if (pieno) { var c = await Backup.crea(function (a, b) { dico('Salvo una copia di quello che c’è nel cloud', a, b); }, false, R); Backup.scarica('cloud-' + c.nome, c.dati, 'application/gzip'); }
      var q = await Backup.crea(function (a, b) { dico('Raccolgo i dati di questa cassa', a, b); }); Backup.scarica(q.nome, q.dati, 'application/gzip');
      await Backup.ripristina({ tabelle: q.tabelle }, 'tutto', function (a, b) { dico('Copio nel cloud', a, b); }, R); dico('Controllo che ci sia tutto', 1, 1);
      var m = await R('backup_prepara'), diversi = m.tabelle.filter(function (t) { return (q.tabelle[t.t] || []).length !== t.righe; }); if (diversi.length) throw new Error('Nel cloud non è arrivato tutto (' + diversi.map(function (t) { return t.t.replace(/^\w+\./, ''); }).join(', ') + '): qui non è cambiato niente, riprova'); fatto = true;
      var fuori = { sito: d.sito, url: d.url, key: d.key }; salvaLocale('renko_migrato', new Date().toISOString()); dico('Sposto gli altri dispositivi', 1, 1); await aTutti({ vai: fuori }); await new Promise(function (r) { setTimeout(r, 1200); });
      await installa(Object.assign({ tipo: 'pro', disp: Lan.mio }, fuori));
    } catch (e) {
      P.innerHTML = ''; if (fatto) { P.innerHTML = '<p class="prova ko">I dati sono nel cloud, ma non riesco ad aprire il sito: ' + esc(e.message) + '. Controlla l’indirizzo del sito e premi di nuovo. Non vendere su questa cassa finché non è passata a Pro.</p>'; var b = $('#prVia', w); b.textContent = 'Riprova ad aprire il sito'; b.onclick = function () { conBlocco(b, function () { var s = val(w, 'sito').trim(); return installa({ tipo: 'pro', disp: Lan.mio, sito: s, url: d.url, key: d.key }); }); }; return; }
      fermo = ''; await aTutti({ fermo: false }); $$('.azioni .btn', w).forEach(function (b) { b.disabled = false; }); throw e;
    }
  }
  /* Le pagine che non hanno senso senza cloud: avvio se non si e' ancora scelto */
  if (LOC && !tipo && !/avvio(\.html)?$/.test(location.pathname)) location.replace('avvio.html');
  return { attivo: attivo, server: server, client: client, apri: apri, fetch: fetchLocale, arriva: arriva, coppia: coppia, unisciti: unisciti, crea: crea, comando: comando, diventa: diventa, installa: installa, presentato: presentato, finestraIp: finestraIp, finestraCollega: finestraCollega, finestraRecupero: finestraRecupero, mostraRecupero: mostraRecupero, versoPro: versoPro, cassa: function () { return Object.assign({ nome: SRV.nome }, indirizzo()); }, prova: async function () { if (server()) { await apri(); return true; } return null; } };
})();
