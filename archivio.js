/* Memoria del dispositivo. Su Android e' un database SQLite dentro l'app, su Windows quello di Edge (IndexedDB).
   "stato" = quello che serve a lavorare (listino, vendite da inviare...), "righe" = copia di conti, clienti, ricariche, movimenti. */
var Magazzino = (function () {
  var B = window.CassaBridge, nativo = !!(B && B.dbScrivi), att = {}, n = 0, db = null;
  window.__db = function (id, bene) { var a = att[id]; if (!a) return; delete att[id]; if (bene === true) a.si(B.dbPrendi(id)); else a.no(new Error(bene || 'database non disponibile')); };
  function chiama(f) { return new Promise(function (si, no) { var id = 'd' + (++n); att[id] = { si: si, no: no }; f(id); }); }
  function apri() {
    if (db) return db; db = new Promise(function (si, no) {
      var r = indexedDB.open('renko-cassa', 2); r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('righe')) d.createObjectStore('righe', { keyPath: ['t', 'id'] }); };
      r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); db = null; }; si(r.result); }; r.onerror = function () { no(r.error); }; }); db.catch(function () { db = null; }); return db;
  }
  async function idb(neg, modo, f, forte) { var d = await apri(); return new Promise(function (si, no) { var t = d.transaction(neg, modo, { durability: forte ? 'strict' : 'relaxed' }), o = { v: null }; f(t.objectStore(neg), o); t.oncomplete = function () { si(o.v); }; t.onerror = t.onabort = function () { no(new Error('Memoria del dispositivo piena o non disponibile')); }; }); }
  function statoIdb() { return idb('kv', 'readonly', function (s, o) { o.v = {}; s.openCursor().onsuccess = function (e) { var c = e.target.result; if (c) { o.v[c.key] = c.value; c.continue(); } }; }); }
  async function stato() {
    if (!nativo) return statoIdb(); var s = JSON.parse(await chiama(function (id) { B.dbLeggi(id, ''); }));
    /* Prima apertura con il database nuovo: si porta dentro quello che c'era, vendite non inviate comprese */
    if (!s.migrato) { var v = {}; try { v = await statoIdb(); } catch (e) { /* non c'era niente */ } for (var k in v) if (s[k] === undefined) { await scrivi(k, v[k]); s[k] = v[k]; } await scrivi('migrato', true); } return s;
  }
  function scrivi(k, v, copia) {
    if (!nativo) return idb('kv', 'readwrite', function (s) { s.put(JSON.parse(JSON.stringify(v)), k); }, !copia); var j = JSON.stringify(v === undefined ? null : v);
    if (copia) { B.dbScriviDopo(k, j); return Promise.resolve(); } var e = B.dbScrivi(k, j); return e ? Promise.reject(new Error('Memoria del tablet non disponibile: ' + e)) : Promise.resolve();
  }
  async function righe(t) { if (nativo) return JSON.parse(await chiama(function (id) { B.dbLeggi(id, t); })); return idb('righe', 'readonly', function (s, o) { s.getAll(IDBKeyRange.bound([t, ''], [t, '\uffff'])).onsuccess = function (e) { o.v = e.target.result.map(function (x) { return x.v; }); }; }); }
  function cambia(t, metti, togli) {
    if (!metti.length && !togli.length) return Promise.resolve();
    if (nativo) { B.dbRighe(t, JSON.stringify(metti.map(function (x) { return [String(x.id), JSON.stringify(x)]; })), JSON.stringify(togli.map(String))); return Promise.resolve(); }
    return idb('righe', 'readwrite', function (s) { metti.forEach(function (x) { s.put({ t: t, id: String(x.id), v: x }); }); togli.forEach(function (i) { s.delete([t, String(i)]); }); });
  }
  return { nativo: nativo, stato: stato, scrivi: scrivi, righe: righe, cambia: cambia };
})();

/* Copia di lavoro: gli elenchi si aprono da qui, subito, e intanto si chiedono al cloud solo le novita' */
var Copia = (function () {
  var TAB = ['conti', 'ricariche', 'clienti', 'movimenti'], M = { conti: {}, ricariche: {}, clienti: {}, movimenti: {} }, cur = null, quando = 0, corso = null, manca = false, ascolta = null, tPresto = null, pronta = null;
  function vero(x) { return x !== undefined && x !== null; }
  function carica() {
    if (!pronta) pronta = (async function () {
      try {
        var c = Rete.preso('copia'), url = collegamentoAttuale().url; if (c && c.url !== url) return await svuota(); var r = await Promise.all(TAB.map(Magazzino.righe));
        TAB.forEach(function (t, i) { r[i].forEach(function (x) { if (!M[t][x.id]) M[t][x.id] = x; }); }); if (c) { cur = c.cur; quando = c.quando; }
      } catch (e) { console.warn('Copia locale: ' + e.message); cur = null; }
    })(); return pronta;
  }
  function scrivi(t, l, via) { l.forEach(function (x) { M[t][x.id] = x; }); via.forEach(function (i) { delete M[t][i]; }); return Magazzino.cambia(t, l, via); }
  async function svuota() { for (var i = 0; i < TAB.length; i++) { var t = TAB[i], ids = Object.keys(M[t]).concat((await Magazzino.righe(t)).map(function (x) { return x.id; })); M[t] = {}; await Magazzino.cambia(t, [], ids); } cur = null; quando = 0; Rete.tieni('copia', null); }
  function sincronizza() {
    if (corso) return corso; if (Rete.giu() || manca) return Promise.resolve(false);
    corso = (async function () {
      await carica(); var nuovi = 0, giri = 0, r;
      do {
        r = await rpc('copia_locale', { p_da: cur }); var vecchi = Date.now() - 8 * 86400000;
        for (var i = 0; i < TAB.length; i++) { var t = TAB[i], l = r[t].filter(function (x) { return JSON.stringify(M[t][x.id]) !== JSON.stringify(x); }), via = t === 'clienti' ? [] : Object.keys(M[t]).filter(function (k) { return new Date(M[t][k].creato_il).getTime() < vecchi; }); nuovi += l.length; await scrivi(t, l, via); }
        cur = r.altro ? r.fino : new Date(new Date(r.fino).getTime() - 120000).toISOString();       // due minuti di margine per chi stava ancora scrivendo
      } while (r.altro && ++giri < 60);
      if (!r.altro && Object.keys(M.clienti).length !== r.clienti_n) { var ids = Object.keys(M.clienti); if (ids.length > r.clienti_n) { await scrivi('clienti', [], ids); cur = null; presto(); } }
      quando = Date.now(); Rete.tieni('copia', { url: collegamentoAttuale().url, cur: cur, quando: quando }); if (!Rete.giu() && !Sala.aperta()) Rete.tieni('sala', { sale: r.sala.sale, tavoli: r.sala.tavoli, conti: r.sala.conti, t: quando });
      if (r.nf) Rete.tieni('nfc', r.nf); if (nuovi && ascolta) ascolta(); return true;
    })().catch(function (e) { if (e.code === 'PGRST202' || e.code === '42883') { manca = true; avviso('Esegui il file 13 su Supabase per avere la copia locale.', 'errore'); } return false; }).finally(function () { corso = null; });
    return corso;
  }
  function presto() { clearTimeout(tPresto); tPresto = setTimeout(sincronizza, 1200); }
  function lista(t) { return Object.keys(M[t]).map(function (k) { return M[t][k]; }); }
  function cerca(testo, stato) {
    var t = String(testo || '').trim().toLowerCase(), s = t.replace(/ /g, ''); if (/^rc[0-9a-f]{32}$/.test(t)) return [];
    return lista('clienti').filter(function (c) { return (!stato || c.stato === stato) && (!t || (c.nome + ' ' + c.cognome + ' ' + c.nome).toLowerCase().indexOf(t) >= 0 || String(c.codice) === t || s && c.telefono.replace(/ /g, '').indexOf(s) >= 0); })
      .sort(function (a, b) { return (String(b.codice) === t) - (String(a.codice) === t) || (a.cognome.toLowerCase() + a.nome.toLowerCase() < b.cognome.toLowerCase() + b.nome.toLowerCase() ? -1 : 1); }).slice(0, 50).map(function (c) { return Object.assign({}, c); });
  }
  return {
    carica: carica, sincronizza: sincronizza, presto: presto, svuota: svuota, cerca: cerca, vuota: function () { return !quando; }, quando: function () { return quando; }, manca: function () { return manca; }, ascolta: function (f) { ascolta = f; },
    metti: function (t, x) { if (vero(x) && vero(x.id)) { x = JSON.parse(JSON.stringify(x)); delete x.qui; delete x.comandeNuove; delete x.gia_registrato; delete x.tavolo_versione; scrivi(t, [x], []).catch(function () { /* si riprende dal cloud */ }); } }, uno: function (t, id) { var x = M[t][id]; return x ? JSON.parse(JSON.stringify(x)) : null; },
    ultimi: function () { return lista('conti').concat(lista('ricariche')).sort(function (a, b) { return new Date(b.creato_il) - new Date(a.creato_il); }).slice(0, 100); }, ricariche: function () { return lista('ricariche').sort(function (a, b) { return new Date(b.creato_il) - new Date(a.creato_il); }).slice(0, 60); },
    movimenti: function (id) { return lista('movimenti').filter(function (m) { return m.cliente_id === id; }).sort(function (a, b) { return b.id - a.id; }).slice(0, 15); }, numeri: function () { return { conti: lista('conti').length, ricariche: lista('ricariche').length, clienti: lista('clienti').length, movimenti: lista('movimenti').length }; }
  };
})();
