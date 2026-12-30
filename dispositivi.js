/* Dispositivi della cassa: nome, indirizzo e collegamento diretto nella rete locale.
   I messaggi sono cifrati (AES-GCM) con una chiave che da' il cloud: le app li trasportano senza leggerli. */
var Lan = (function () {
  var K = 'renko_lan', MIO = leggiLocale('renko_dispositivo'), S = { chiave: '', dispositivi: [] }, att = {}, n = 0, visti = {}, chiaveJs = null, chiaveDi = '', gestore = null, ip = '', porta = 0;
  if (!MIO) { MIO = nuovoId(); salvaLocale('renko_dispositivo', MIO); }
  try { S = JSON.parse(leggiLocale(K) || 'null') || S; } catch (e) { /* si riscarica */ }
  function ponte() { return !!(window.CassaBridge && window.CassaBridge.lanInvia); }
  function attiva() { return ponte() && !!S.chiave && !!(window.crypto && crypto.subtle); }
  function tieni(r) { S = { chiave: r.chiave, dispositivi: r.dispositivi }; salvaLocale(K, JSON.stringify(S)); }
  function uno(id) { return S.dispositivi.filter(function (d) { return d.id === id; })[0]; }
  function altri() { return S.dispositivi.filter(function (d) { return d.id !== MIO && d.ip && d.porta; }); }
  /* Chi comanda quando manca Internet: il principale, poi i PC, poi i tablet dal piu' vecchio. L'ordine e' lo stesso per tutti */
  function posto(id) { for (var i = 0; i < S.dispositivi.length; i++) if (S.dispositivi[i].id === id) return i; return 999; }

  window.__lanEsito = function (id, bene, testo) { var a = att[id]; if (!a) return; delete att[id]; clearTimeout(a.t); if (bene) a.si(testo); else a.no(new Error(testo)); };
  function chiama(ms, f) { return new Promise(function (si, no) { var id = 'l' + (++n); att[id] = { si: si, no: no, t: setTimeout(function () { window.__lanEsito(id, false, 'il dispositivo non risponde'); }, ms + 4000) }; f(id); }); }
  async function stato() { if (!ponte()) return { ip: '', porta: 0 }; var r = JSON.parse(await chiama(4000, function (id) { window.CassaBridge.lanStato(id); })); ip = r.ip; porta = r.porta; return r; }

  function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function da64(t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  async function chiave() { if (chiaveDi !== S.chiave) { chiaveJs = await crypto.subtle.importKey('raw', da64(S.chiave), 'AES-GCM', false, ['encrypt', 'decrypt']); chiaveDi = S.chiave; } return chiaveJs; }
  async function chiudi(o) { var iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await chiave(), new TextEncoder().encode(JSON.stringify(o)))), t = new Uint8Array(12 + c.length); t.set(iv); t.set(c, 12); return b64(t); }
  async function apri(t) { var u = da64(t); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, await chiave(), u.subarray(12)))); }

  /* Manda una richiesta a un dispositivo. Un errore con "codice" viene dall'altro dispositivo; senza, vuol dire che non risponde */
  async function manda(id, op, dati, ms) {
    var d = uno(id); if (!attiva() || !d || !d.ip || !d.porta) throw new Error('dispositivo non raggiungibile'); var m = { id: nuovoId(), da: MIO, ip: ip, porta: porta, op: op, d: dati || {} }, testo = await chiudi(m);
    var r = await chiama(ms || 6000, function (x) { window.CassaBridge.lanInvia(x, d.ip, d.porta, testo, ms || 6000); });
    try { r = await apri(r); } catch (e) { throw new Error('chiave diversa: il dispositivo deve collegarsi una volta a Internet'); } if (r.id !== m.id) throw new Error('risposta non valida');
    if (r.errore) { var e2 = new Error(r.errore); e2.codice = r.codice || 'ERR'; throw e2; } return r.r;
  }
  window.__lanArriva = async function (rid, testo, da) {
    var m; if (!attiva()) return; try { m = await apri(testo); } catch (e) { return window.CassaBridge.lanRispondi(rid, 'no'); }          // chi non ha la chiave non ottiene niente
    var r = { id: m.id }, ora = Date.now(), k; for (k in visti) if (ora - visti[k].t > 600000) delete visti[k];
    if (visti[m.id]) r = await visti[m.id].r;                                                       // stessa richiesta ripetuta: stessa risposta
    else {
      var d = uno(m.da); if (d && m.ip && (d.ip !== m.ip || d.porta !== m.porta)) { d.ip = m.ip; d.porta = m.porta; salvaLocale(K, JSON.stringify(S)); }
      visti[m.id] = { t: ora, r: (async function () { try { if (m.op === 'ciao') r.r = { nome: (uno(MIO) || {}).nome, cassa: !!gestore }; else if (!gestore) throw Object.assign(new Error('Su quel dispositivo la cassa non è aperta'), { codice: 'NO' }); else r.r = await gestore(m.op, m.d, m.da); } catch (e) { r.errore = e.message || String(e); r.codice = e.codice || e.code || 'ERR'; } if (r.r === undefined) r.r = null; return r; })() }; r = await visti[m.id].r;
    }
    window.CassaBridge.lanRispondi(rid, await chiudi(r));
  };

  /* A ogni accesso: dove sono, e dove sono gli altri */
  async function presenta() {
    if (!ponte()) return null; var s = await stato(), r = await rpc('dispositivo_presenta', { p_id: MIO, p_ip: s.ip || '', p_porta: s.porta || 0, p_tipo: window.CassaBridge.windows ? 'windows' : 'android', p_app: String(window.CassaBridge.versione()) }); tieni(r); return r;
  }
  async function salva(id, nome, principale) { tieni(await rpc('dispositivo_salva', { p_id: id, p_nome: nome, p_principale: principale === undefined ? null : principale })); }

  function finestraNome(d, poi, primo) {
    finestra(primo ? 'Come si chiama questo dispositivo?' : 'Nome del dispositivo', (primo ? '<p>Serve a riconoscerlo dagli altri, per esempio Cassa 1, Cassa 2 o Palmare 1.' + (ip ? ' Il suo indirizzo è <b>' + esc(ip) + '</b>.' : '') + '</p>' : '') + campo('Nome', 'nome', d.nome, 'maxlength="30"'), [{ t: primo ? 'Va bene così' : 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { await salva(d.id, val(v, 'nome').trim()); avviso('Nome salvato'); if (poi) poi(); } }]);
  }
  /* Elenco usato in Admin e nel Menu della cassa */
  function elenco(dove, admin, fiscali) {
    var e = {}; dis();
    function dis() {
      dove.innerHTML = (ponte() ? '<p class="nota">Quando manca Internet i dispositivi si parlano direttamente nella rete locale. Fa da riferimento il <b>principale</b>: scegli una cassa che resta sempre accesa.</p>' : '<p class="prova">Per collegare i dispositivi apri questa pagina dall’app Renko Card Cassa, Windows 2.6.0 o Android 1.5.0.</p>') +
        S.dispositivi.map(function (d) { var x = e[d.id]; return '<div class="scelta"><span><b>' + esc(d.nome) + (d.id === MIO ? ' · questo' : '') + (d.principale ? ' ' + et('pagata', 'Principale') : '') + '</b><small>' + (d.tipo === 'windows' ? 'PC' : 'Tablet') + ' · ' + esc(d.id === MIO ? ip || d.ip || 'senza rete' : d.ip || 'indirizzo sconosciuto') + ' · visto ' + dataOra(d.visto_il) + (x ? ' · <b class="' + (x.bene ? '' : 'daFare') + '">' + esc(x.t) + '</b>' : '') + '</small></span><span>' + (admin && fiscali && fiscali.length ? '<label class="suF">Stampa su<select data-f="' + d.id + '"><option value="">Fiscale principale</option>' + fiscali.map(function (f) { return '<option value="' + f.id + '"' + (f.id === d.fiscale_id ? ' selected' : '') + '>' + esc(f.nome) + '</option>'; }).join('') + '</select></label> ' : '') + (admin && !d.principale ? '<button class="btn piccolo chiaro" data-p="' + d.id + '">Fai principale</button> ' : '') + (admin || d.id === MIO ? '<button class="btn piccolo chiaro" data-n="' + d.id + '">Rinomina</button> ' : '') + (admin && d.id !== MIO ? '<button class="btn piccolo chiaro" data-x="' + d.id + '">Togli</button>' : '') + '</span></div>'; }).join('') +
        (!S.dispositivi.length ? '<p class="vuoto">Ancora nessun dispositivo.</p>' : '') + (ponte() && !porta ? '<p class="prova ko">Questo dispositivo non riesce ad ascoltare gli altri: chiudi e riapri il programma.</p>' : '') + (attiva() && altri().length ? '<div class="azioniFiscale"><button class="btn" data-prova="1">Prova il collegamento</button></div>' : '');
    }
    dove.onclick = function (ev) {
      var b = ev.target.closest('button'), id; if (!b) return; ev.preventDefault();
      if (b.dataset.n) finestraNome(uno(b.dataset.n), dis);
      if (b.dataset.p) conBlocco(b, async function () { id = b.dataset.p; await salva(id, uno(id).nome, true); dis(); });
      if (b.dataset.x) conBlocco(b, async function () { var d = uno(b.dataset.x); if (!await chiedi('Togliere ' + d.nome + '?', 'Non potrà più parlare con gli altri senza Internet. Gli altri si aggiornano da soli entro cinque minuti.', 'Togli', true)) return; tieni(await rpc('dispositivo_elimina', { p_id: d.id })); dis(); });
      if (b.dataset.prova) conBlocco(b, async function () { await stato(); await Promise.all(altri().map(async function (d) { try { var r = await manda(d.id, 'ciao', {}, 4000); e[d.id] = { bene: true, t: r.cassa ? 'Collegato' : 'Collegato, cassa non aperta' }; } catch (x) { e[d.id] = { bene: false, t: 'Non risponde: ' + x.message }; } })); dis(); });
    };
    dove.onchange = function (ev) { var x = ev.target; if (x.dataset.f) conBlocco(null, async function () { try { tieni(await rpc('dispositivo_fiscale', { p_id: x.dataset.f, p_fiscale: x.value || null })); avviso(uno(x.dataset.f).nome + ' stampa su ' + x.options[x.selectedIndex].text + '. Vale entro cinque minuti, o riaprendo la cassa.'); } finally { dis(); } }); };
    if (ponte()) stato().then(dis, function () { /* resta l'ultimo */ });
  }
  return { mio: MIO, ponte: ponte, attiva: attiva, presenta: presenta, stato: stato, manda: manda, altri: altri, uno: uno, posto: posto, elenco: elenco, finestraNome: finestraNome, gestisci: function (f) { gestore = f; }, nome: function (id) { return (uno(id || MIO) || {}).nome || 'dispositivo'; }, dispositivi: function () { return S.dispositivi; }, vedi: function (l) { S.dispositivi = l; } };
})();
