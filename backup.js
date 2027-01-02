/* Backup completo: tutte le tabelle fotografate insieme dal database, in un file solo compresso.
   Quello automatico lo salva ogni giorno l'app (Windows o Android) del dispositivo scelto in Admin. */
var Backup = (function () {
  var NOMI = { aliquote: 'Aliquote IVA', stampanti: 'Centri di produzione', pagamenti: 'Pagamenti', categorie: 'Categorie', prodotti: 'Prodotti', varianti: 'Varianti', fiscali: 'Stampanti fiscali', sale: 'Sale', tavoli: 'Tavoli', operatori: 'Operatori', impostazioni: 'Impostazioni', rubrica: 'Clienti asporto', intestatari: 'Clienti fatture', clienti: 'Clienti card', chiusure: 'Chiusure', conti: 'Conti', conti_righe: 'Righe dei conti', conti_nf: 'Conti non fiscali', movimenti: 'Movimenti card', ricariche_cassa: 'Ricariche in contanti', ricariche_paypal: 'Ricariche PayPal', fatture: 'Fatture', sospesi: 'Sospesi e asporti', tavoli_conti: 'Tavoli aperti' };
  var libri = {};
  function libro(f) { if (!libri[f]) libri[f] = new Promise(function (si, no) { var s = document.createElement('script'); s.src = 'lib/' + f + '?v=' + VERSIONE; s.onload = si; s.onerror = function () { delete libri[f]; s.remove(); no(new Error('Non riesco a caricare un pezzo del programma: controlla la rete e che il sito sia completo (lib/' + f + ')')); }; document.head.appendChild(s); }); return libri[f]; }
  function due(n) { return ('0' + n).slice(-2); }
  function ora(d) { return d.getFullYear() + '-' + due(d.getMonth() + 1) + '-' + due(d.getDate()) + '-' + due(d.getHours()) + due(d.getMinutes()); }
  function base64(u) { var s = ''; for (var i = 0; i < u.length; i += 8190) s += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 8190))); return s; }     // 8190 e' multiplo di 3: i pezzi si attaccano
  function scarica(nome, u, tipo) {
    if (window.CassaBridge && window.CassaBridge.salva) { var r = window.CassaBridge.salva(nome, base64(u)); if (r.indexOf('ok:') === 0) return avviso('Salvato in ' + r.slice(3)); throw new Error(r.slice(3)); }
    var a = document.createElement('a'), l = URL.createObjectURL(new Blob([u], { type: tipo })); a.href = l; a.download = nome; a.click(); setTimeout(function () { URL.revokeObjectURL(l); }, 60000);
  }
  /* passo(fatti, tutti) per la barra. auto = nome diverso, cosi' l'app cancella solo i vecchi automatici */
  /* R = a chi chiedere: di solito il proprio database, il cloud quando si passa alla versione Pro */
  async function crea(passo, auto, R) {
    R = R || rpc; await libro('zip.js'); var m = await R('backup_prepara'), tab = {}, tot = m.tabelle.reduce(function (n, t) { return n + t.pezzi; }, 0), fatti = 0;
    for (var i = 0; i < m.tabelle.length; i++) { var t = m.tabelle[i], righe = []; for (var p = 0; p < t.pezzi; p++) { righe = righe.concat(await R('backup_pezzo', { p_lavoro: m.lavoro, p_tabella: t.t, p_n: p })); if (passo) passo(++fatti, tot); } if (righe.length !== t.righe) throw new Error('Backup incompleto: riprova'); tab[t.t] = righe; }
    var j = JSON.stringify({ renko: 'backup', versione: VERSIONE, creato_il: m.creato_il, negozio: m.negozio, tabelle: tab }), u = fflate.gzipSync(new TextEncoder().encode(j), { level: 6 });
    return { lavoro: m.lavoro, nome: 'renko-card-' + (auto ? 'auto' : 'backup') + '-' + ora(new Date()) + '.json.gz', dati: u, tabelle: tab };
  }
  async function manuale(passo) { var b = await crea(passo); scarica(b.nome, b.dati, 'application/gzip'); await rpc('backup_fine', { p_lavoro: b.lavoro, p_auto: false, p_msg: '', p_file: b.nome }); return b; }
  async function leggi(file) {
    await libro('zip.js'); var u = new Uint8Array(await file.arrayBuffer()), d; try { if (u[0] === 0x1f && u[1] === 0x8b) u = fflate.gunzipSync(u); d = JSON.parse(new TextDecoder().decode(u)); } catch (e) { throw new Error('Questo file non è un backup di Renko Card, oppure è rovinato'); }
    if (!d || d.renko !== 'backup' || !d.tabelle || !d.tabelle['public.impostazioni']) throw new Error('Questo file non è un backup di Renko Card'); if (nuova(d.versione)) throw new Error('Il backup è della versione ' + d.versione + ', più nuova di questa (' + VERSIONE + '): prima aggiorna sito e database'); return d;
  }
  function nuova(v) { var a = String(v).split('.').map(Number), b = VERSIONE.split('.').map(Number); return a[0] > b[0] || a[0] === b[0] && a[1] > b[1]; }
  async function ripristina(d, modo, passo, R) {
    R = R || rpc;
    var l = nuovoId(), pezzi = [], k, i; for (k in d.tabelle) { var g = /fatture|chiusure$|tavoli_conti/.test(k) ? 100 : 400; for (i = 0; i * g < d.tabelle[k].length; i++) pezzi.push([k, i, d.tabelle[k].slice(i * g, (i + 1) * g)]); }
    for (i = 0; i < pezzi.length; i++) { await R('ripristino_pezzo', { p_lavoro: l, p_tabella: pezzi[i][0], p_n: pezzi[i][1], p_righe: pezzi[i][2] }); if (passo) passo(i + 1, pezzi.length); } return R('ripristino_esegui', { p_lavoro: l, p_modo: modo });
  }
  function conteggi(tab) { return Object.keys(NOMI).filter(function (k) { return (tab['public.' + k] || []).length; }).map(function (k) { return [NOMI[k], tab['public.' + k].length]; }); }

  /* ---- automatico */
  var att = {}, seq = 0, corso = false, riprova = 0;
  window.__backupEsito = function (id, bene, testo) { var a = att[id]; if (!a) return; delete att[id]; clearTimeout(a.t); if (bene) a.si(testo); else a.no(new Error(testo)); };
  function puo() { return !!(window.CassaBridge && window.CassaBridge.salvaBackup); }
  function suDispositivo(nome, u, tieni) { return new Promise(function (si, no) { var id = PRE + 'b' + (++seq); att[id] = { si: si, no: no, t: setTimeout(function () { window.__backupEsito(id, false, 'il dispositivo non ha risposto'); }, 120000) }; window.CassaBridge.salvaBackup(id, nome, base64(u), tieni); }); }
  /* L'ultima volta che il backup doveva partire: oggi a quell'ora, oppure ieri se non e' ancora passata */
  function scadenza(o) { var h = String(o || '04:00').split(':').map(Number), d = new Date(); d.setHours(h[0], h[1] || 0, 0, 0); if (d > new Date()) d.setDate(d.getDate() - 1); return d; }
  async function controlla(imp, libera) {
    var b = imp.backup || {}; if (corso || !puo() || !b.dispositivo || b.dispositivo !== leggiLocale('renko_dispositivo') || Rete.giu() || Date.now() < riprova || !libera()) return; if (b.riuscito && new Date(b.riuscito) >= scadenza(b.ora)) return; corso = true;
    try { var r = await fai(b.tieni); imp.backup = Object.assign({}, b, { riuscito: new Date().toISOString(), file: r }); } catch (e) { riprova = Date.now() + 1800000; if (!isRete(e)) try { await rpc('backup_fine', { p_lavoro: nuovoId(), p_auto: true, p_msg: e.message }); } catch (x) { /* si ritenta tra mezz'ora */ } } finally { corso = false; }
  }
  async function fai(tieni, passo) { var x = await crea(passo, true), dove = await suDispositivo(x.nome, x.dati, tieni || 14); await rpc('backup_fine', { p_lavoro: x.lavoro, p_auto: true, p_msg: '', p_file: dove }); return dove; }
  return { NOMI: NOMI, libro: libro, scarica: scarica, crea: crea, manuale: manuale, leggi: leggi, ripristina: ripristina, conteggi: conteggi, puo: puo, controlla: controlla, fai: fai, ora: ora };
})();
