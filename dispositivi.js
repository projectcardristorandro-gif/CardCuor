/* Dispositivi della cassa: nome, indirizzo e collegamento diretto nella rete locale.
   I messaggi sono cifrati (AES-GCM) con una chiave che da' il cloud: le app li trasportano senza leggerli. */
var Lan = (function () {
  var K = 'renko_lan', MIO = leggiLocale('renko_dispositivo'), S = { chiave: '', dispositivi: [] }, att = {}, n = 0, visti = {}, chiaveJs = null, chiaveDi = '', gestore = null, ip = '', porta = 0;
  if (!MIO) { MIO = nuovoId(); salvaLocale('renko_dispositivo', MIO); }
  try { S = JSON.parse(leggiLocale(K) || 'null') || S; } catch (e) { /* si riscarica */ }
  function ponte() { return !!(window.CassaBridge && window.CassaBridge.lanInvia); }
  function attiva() { return ponte() && !!S.chiave && !!(window.crypto && crypto.subtle); }
  /* Sulla cassa principale standalone la chiave cambia quando si toglie un dispositivo: chi e' ancora in elenco la riceve al primo messaggio */
  var VECCHIE = []; try { VECCHIE = JSON.parse(leggiLocale('renko_lan_vecchie') || '[]'); } catch (e) { VECCHIE = []; }
  function cambiata(k) { if (window.Locale && Locale.server() && S.chiave && S.chiave !== k) { VECCHIE = [S.chiave].concat(VECCHIE).slice(0, 5); salvaLocale('renko_lan_vecchie', JSON.stringify(VECCHIE)); } }
  function tieni(r) { if (DENTRO) { DENTRO.Lan.tieni(r); S = { chiave: r.chiave, dispositivi: r.dispositivi }; return; } cambiata(r.chiave); S = { chiave: r.chiave, dispositivi: r.dispositivi }; salvaLocale(K, JSON.stringify(S)); }
  function uno(id) { return S.dispositivi.filter(function (d) { return d.id === id; })[0]; }
  function altri() { return S.dispositivi.filter(function (d) { return d.id !== MIO && d.ip && d.porta; }); }
  /* Palmare: solo sale, tavoli e ordini. Quello che puo' fare in piu' lo decide l'amministratore */
  function palmare() { return (uno(MIO) || {}).palmare === true; }
  function fa(k) { return ((uno(MIO) || {}).funzioni || []).indexOf(k) >= 0; }
  function piccolo() { return !(window.CassaBridge && window.CassaBridge.windows) && Math.min(screen.width, screen.height) < 600; }
  var FUNZ = [['preconto', 'Stampare il preconto', 'E segnare che il tavolo ha chiesto il conto'], ['sposta', 'Spostare, unire e collegare i tavoli', ''], ['libera', 'Liberare un tavolo senza incassare', 'Cancella il conto: se la comanda è già partita serve anche l’abilitazione dell’operatore']];
  /* Chi comanda quando manca Internet: il principale, poi i PC, poi i tablet dal piu' vecchio. L'ordine e' lo stesso per tutti */
  function posto(id) { for (var i = 0; i < S.dispositivi.length; i++) if (S.dispositivi[i].id === id) return i; return 999; }

  window.__lanEsito = function (id, bene, testo) { var a = att[id]; if (!a) return; delete att[id]; clearTimeout(a.t); if (bene) a.si(testo); else a.no(new Error(testo)); };
  function chiama(ms, f) { return new Promise(function (si, no) { var id = PRE + 'l' + (++n); att[id] = { si: si, no: no, t: setTimeout(function () { window.__lanEsito(id, false, 'il dispositivo non risponde'); }, ms + 4000) }; f(id); }); }
  async function stato() { if (!ponte()) return { ip: '', porta: 0 }; var r = JSON.parse(await chiama(4000, function (id) { window.CassaBridge.lanStato(id); })); ip = r.ip; porta = r.porta; return r; }

  function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function da64(t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  async function altraChiave(k) { return crypto.subtle.importKey('raw', da64(k), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function chiave() { if (chiaveDi !== S.chiave) { chiaveJs = await crypto.subtle.importKey('raw', da64(S.chiave), 'AES-GCM', false, ['encrypt', 'decrypt']); chiaveDi = S.chiave; } return chiaveJs; }
  async function chiudi(o, K) { var iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, K || await chiave(), new TextEncoder().encode(JSON.stringify(o)))), t = new Uint8Array(12 + c.length); t.set(iv); t.set(c, 12); return b64(t); }
  async function apri(t, K) { var u = da64(t); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, K || await chiave(), u.subarray(12)))); }

  /* Manda una richiesta a un dispositivo. Un errore con "codice" viene dall'altro dispositivo; senza, vuol dire che non risponde */
  async function manda(id, op, dati, ms) {
    var d = uno(id); if (!attiva() || !d || !d.ip || !d.porta) throw new Error('dispositivo non raggiungibile'); return mandaA(d.ip, d.porta, op, dati, ms);
  }
  function grezzo(ip2, porta2, testo, ms) { if (!ponte()) return Promise.reject(new Error('serve l’app Renko Card Cassa')); return chiama(ms, function (x) { window.CassaBridge.lanInvia(x, ip2, porta2, testo, ms); }); }
  async function mandaA(ip2, porta2, op, dati, ms) {
    if (!attiva()) throw new Error('dispositivo non raggiungibile'); var m = { id: nuovoId(), da: MIO, ip: ip, porta: porta, op: op, d: dati || {} }, testo = await chiudi(m);
    var r = await grezzo(ip2, porta2, testo, ms || 6000);
    try { r = await apri(r); } catch (e) { throw new Error('chiave diversa: il dispositivo deve collegarsi una volta a Internet'); } if (r.id !== m.id) throw new Error('risposta non valida'); if (r.chiave && window.Locale && Locale.client()) { S.chiave = r.chiave; salvaLocale(K, JSON.stringify(S)); }
    if (r.errore) { var e2 = new Error(r.errore); e2.codice = r.codice || 'ERR'; throw e2; } return r.r;
  }
  window.__lanArriva = async function (rid, testo, da) {
    var m, kv = null, i; if (window.Locale && Locale.server() && testo.charAt(0) === '{') { var cp; try { cp = await Locale.coppia(testo); } catch (e) { cp = null; } return window.CassaBridge.lanRispondi(rid, cp || 'no'); } if (!attiva()) return;
    try { m = await apri(testo); } catch (e) { for (i = 0; i < VECCHIE.length && !m; i++) try { kv = await altraChiave(VECCHIE[i]); m = await apri(testo, kv); if (!uno(m.da)) m = null; } catch (e2) { m = null; } if (!m) return window.CassaBridge.lanRispondi(rid, 'no'); }          // chi non ha la chiave non ottiene niente
    if (m.op === 'db' || m.op === 'pezzo' || m.op === 'pro') { var rl = { id: m.id }; try { var dl = uno(m.da); if (dl && m.ip && m.ip !== dl.ip) { dl.ip = m.ip; dl.porta = m.porta; salvaLocale(K, JSON.stringify(S)); } rl.r = window.Locale ? await Locale.arriva(m.op, m.d, m.da) : undefined; if (rl.r === undefined) { rl.r = null; rl.errore = 'Questo dispositivo non è la cassa principale'; rl.codice = 'NO'; } } catch (e) { rl.errore = e.message || String(e); rl.codice = e.codice || 'ERR'; } if (kv) rl.chiave = S.chiave; return window.CassaBridge.lanRispondi(rid, await chiudi(rl, kv)); }
    var r = { id: m.id }, ora = Date.now(), k; for (k in visti) if (ora - visti[k].t > 600000) delete visti[k];
    if (visti[m.id]) r = await visti[m.id].r;                                                       // stessa richiesta ripetuta: stessa risposta
    else {
      var d = uno(m.da); if (d && m.ip && (d.ip !== m.ip || d.porta !== m.porta)) { d.ip = m.ip; d.porta = m.porta; salvaLocale(K, JSON.stringify(S)); }
      visti[m.id] = { t: ora, r: (async function () { try { if (m.op === 'ciao') r.r = { nome: (uno(MIO) || {}).nome, cassa: !!gestore }; else if (!gestore) throw Object.assign(new Error('Su quel dispositivo la cassa non è aperta'), { codice: 'NO' }); else r.r = await gestore(m.op, m.d, m.da); } catch (e) { r.errore = e.message || String(e); r.codice = e.codice || e.code || 'ERR'; } if (r.r === undefined) r.r = null; return r; })() }; r = await visti[m.id].r;
    }
    window.CassaBridge.lanRispondi(rid, await chiudi(r, kv));
  };

  /* A ogni accesso: dove sono, e dove sono gli altri */
  async function presenta() {
    if (!ponte()) return null; var s = await stato(), r = await rpc('dispositivo_presenta', { p_id: MIO, p_ip: s.ip || '', p_porta: s.porta || 0, p_tipo: window.CassaBridge.windows ? 'windows' : 'android', p_app: String(window.CassaBridge.versione()) }); tieni(r); return r;
  }
  async function salva(id, nome, principale) { tieni(await rpc('dispositivo_salva', { p_id: id, p_nome: nome, p_principale: principale === undefined ? null : principale })); }

  function nomeLibero(base) { var n = 1; while (S.dispositivi.some(function (x) { return x.nome.toLowerCase() === (base + n).toLowerCase(); })) n++; return base + n; }
  /* Nome e tipo. Al primo avvio lo sceglie chi ha in mano il dispositivo, dopo solo l'amministratore. Il tipo di questo dispositivo cambia tutta la pagina, che si riapre */
  function finestraTipo(d, primo, dopo) {
    var pal = d.palmare === true || d.palmare !== false && d.id === MIO && piccolo(), auto = /^(Tablet|Cassa|Palmare) \d+$/, f = d.funzioni || [];
    var v = finestra(primo ? 'Come si chiama questo dispositivo?' : 'Dispositivo ' + d.nome, '<label class="scelta radio"><input type="radio" name="tipoD" value="palmare"' + (pal ? ' checked' : '') + '><span><b>Palmare</b><small>Solo sale e tavoli: si prendono gli ordini, i turni e si inviano le comande. Niente impostazioni, archivi, statistiche o incassi.</small></span></label><label class="scelta radio"><input type="radio" name="tipoD" value="cassa"' + (pal ? '' : ' checked') + '><span><b>Cassa o tablet</b><small>La cassa completa.</small></span></label>' + campo('Nome', 'nome', d.nome, 'maxlength="30"') +
      (primo ? '<p class="nota">Dopo si cambia solo da amministratore, in Impostazioni, Dispositivi.</p>' : '<div id="dF"><h3>Cosa può fare in più questo palmare</h3>' + FUNZ.map(function (x) { return spunta(x[1] + (x[2] ? '<small>' + x[2] + '</small>' : ''), 'f_' + x[0], f.indexOf(x[0]) >= 0); }).join('') + '</div>'), (primo ? [] : [{ t: 'Annulla' }]).concat([{ t: 'Salva', c: '', f: async function (w) {
        var p = $('[name=tipoD]:checked', w).value === 'palmare', n = val(w, 'nome').trim(); if (!n) { avviso('Scrivi il nome.', 'errore'); return false; } if (d.id === MIO && p && !palmare() && window.Rete && Rete.daInviare()) { avviso('Ci sono vendite da inviare al cloud: aspetta che partano.', 'errore'); return false; }
        tieni(await rpc('dispositivo_tipo', { p_id: d.id, p_nome: n, p_palmare: p, p_funzioni: primo ? null : FUNZ.map(function (x) { return x[0]; }).filter(function (k) { return flag(w, 'f_' + k); }) })); avviso(primo ? 'Nome salvato' : 'Salvato'); if (d.id === MIO && window.CassaBridge && window.CassaBridge.palmare) window.CassaBridge.palmare(p); if (dopo) dopo(p); } }]));
    function agg() { var p = $('[name=tipoD]:checked', v).value === 'palmare', n = $('[name=nome]', v); if ($('#dF', v)) $('#dF', v).hidden = !p; if (primo && auto.test(n.value) && (p !== /^Palmare/.test(n.value))) n.value = p ? nomeLibero('Palmare ') : d.nome; } v.addEventListener('change', function (e) { if (e.target.name === 'tipoD') agg(); }); agg();
  }
  function finestraNome(d, poi, primo) {
    finestra(primo ? 'Come si chiama questo dispositivo?' : 'Nome del dispositivo', (primo ? '<p>Serve a riconoscerlo dagli altri, per esempio Cassa 1, Cassa 2 o Palmare 1.' + (ip ? ' Il suo indirizzo è <b>' + esc(ip) + '</b>.' : '') + '</p>' : '') + campo('Nome', 'nome', d.nome, 'maxlength="30"'), [{ t: primo ? 'Va bene così' : 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { await salva(d.id, val(v, 'nome').trim()); avviso('Nome salvato'); if (poi) poi(); } }]);
  }
  /* Elenco usato in Admin e nel Menu della cassa */
  function elenco(dove, admin, fiscali) {
    var e = {}; dis();
    function dis() {
      dove.innerHTML = (ponte() ? '<p class="nota">Quando manca Internet i dispositivi si parlano direttamente nella rete locale. Fa da riferimento il <b>principale</b>: scegli una cassa che resta sempre accesa.</p>' : '<p class="prova">Per collegare i dispositivi apri questa pagina dall’app Renko Card Cassa, Windows 2.6.0 o Android 1.5.0.</p>') +
        S.dispositivi.map(function (d) { var x = e[d.id]; return '<div class="scelta"><span><b>' + esc(d.nome) + (d.id === MIO ? ' · questo' : '') + (d.principale ? ' ' + et('pagata', 'Principale') : '') + '</b><small>' + (d.palmare ? 'Palmare' : d.tipo === 'windows' ? 'PC' : 'Tablet') + ' · ' + esc(d.id === MIO ? ip || d.ip || 'senza rete' : d.ip || 'indirizzo sconosciuto') + ' · visto ' + dataOra(d.visto_il) + (x ? ' · <b class="' + (x.bene ? '' : 'daFare') + '">' + esc(x.t) + '</b>' : '') + '</small></span><span>' + (admin && !d.palmare && fiscali && fiscali.length ? '<label class="suF">Stampa su<select data-f="' + d.id + '"><option value="">Fiscale principale</option>' + fiscali.map(function (f) { return '<option value="' + f.id + '"' + (f.id === d.fiscale_id ? ' selected' : '') + '>' + esc(f.nome) + '</option>'; }).join('') + '</select></label> ' : '') + (admin && !d.principale && !d.palmare ? '<button class="btn piccolo chiaro" data-p="' + d.id + '">Fai principale</button> ' : '') + (admin ? '<button class="btn piccolo chiaro" data-t="' + d.id + '">Nome e tipo</button> ' : d.id === MIO ? '<button class="btn piccolo chiaro" data-n="' + d.id + '">Rinomina</button> ' : '') + (admin && d.id !== MIO ? '<button class="btn piccolo chiaro" data-x="' + d.id + '">Togli</button>' : '') + '</span></div>'; }).join('') +
        (!S.dispositivi.length ? '<p class="vuoto">Ancora nessun dispositivo.</p>' : '') + (ponte() && !porta ? '<p class="prova ko">Questo dispositivo non riesce ad ascoltare gli altri: chiudi e riapri il programma.</p>' : '') + (attiva() && altri().length ? '<div class="azioniFiscale"><button class="btn" data-prova="1">Prova il collegamento</button></div>' : '');
    }
    dove.onclick = function (ev) {
      var b = ev.target.closest('button'), id; if (!b) return; ev.preventDefault();
      if (b.dataset.n) finestraNome(uno(b.dataset.n), dis);
      if (b.dataset.t) finestraTipo(uno(b.dataset.t), false, function (p) { dis(); if (b.dataset.t === MIO && window.Cassa && window.Cassa.palmare !== p) location.reload(); });
      if (b.dataset.p) conBlocco(b, async function () { id = b.dataset.p; await salva(id, uno(id).nome, true); dis(); });
      if (b.dataset.x) conBlocco(b, async function () { var d = uno(b.dataset.x); if (!await chiedi('Togliere ' + d.nome + '?', 'Non potrà più parlare con gli altri senza Internet. Gli altri si aggiornano da soli entro cinque minuti.', 'Togli', true)) return; tieni(await rpc('dispositivo_elimina', { p_id: d.id })); dis(); });
      if (b.dataset.prova) conBlocco(b, async function () { await stato(); await Promise.all(altri().map(async function (d) { try { var r = await manda(d.id, 'ciao', {}, 4000); e[d.id] = { bene: true, t: r.cassa ? 'Collegato' : 'Collegato, cassa non aperta' }; } catch (x) { e[d.id] = { bene: false, t: 'Non risponde: ' + x.message }; } })); dis(); });
    };
    dove.onchange = function (ev) { var x = ev.target; if (x.dataset.f) conBlocco(null, async function () { try { tieni(await rpc('dispositivo_fiscale', { p_id: x.dataset.f, p_fiscale: x.value || null })); avviso(uno(x.dataset.f).nome + ' stampa su ' + x.options[x.selectedIndex].text + '. Vale entro cinque minuti, o riaprendo la cassa.'); } finally { dis(); } }); };
    if (ponte()) stato().then(dis, function () { /* resta l'ultimo */ });
  }
  function entra(k, l) { S = { chiave: k, dispositivi: l || S.dispositivi }; salvaLocale(K, JSON.stringify(S)); }
  return { tieni: tieni, mandaA: mandaA, grezzo: grezzo, entra: entra, salva: salva, chiave: function (k) { if (S.chiave !== k) { cambiata(k); entra(k); } }, mio: MIO, ponte: ponte, attiva: attiva, presenta: presenta, stato: stato, manda: manda, altri: altri, uno: uno, posto: posto, elenco: elenco, finestraNome: finestraNome, finestraTipo: finestraTipo, palmare: palmare, fa: fa, piccolo: piccolo, gestisci: function (f) { gestore = f; }, nome: function (id) { return (uno(id || MIO) || {}).nome || 'dispositivo'; }, dispositivi: function () { return S.dispositivi; }, vedi: function (l) { S.dispositivi = l; } };
})();
