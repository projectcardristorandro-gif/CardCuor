/* Renko Card 3.1.0 - funzioni comuni */
var VERSIONE = '3.1.0';
var sb = null;
/* Impostazioni aperte dentro la cassa (cassa.js, Interna): usano il collegamento con l'app e il database della pagina che le contiene, cosi' non si ricarica niente.
   DENTRO = la pagina della cassa. PRE distingue le risposte dell'app destinate a questa pagina */
var DENTRO = null, PRE = '';
try { if (window.parent !== window && window.parent.Interna) { DENTRO = window.parent; PRE = 'i' + Math.random().toString(36).slice(2, 8); if (DENTRO.CassaBridge && DENTRO.CassaBridge !== window.CassaBridge) window.CassaBridge = DENTRO.CassaBridge; } } catch (e) { DENTRO = null; }
function riapri() { (DENTRO || window).location.reload(); }
/* Dopo il passaggio dalla versione standalone l'app apre il sito la prima volta con il collegamento e il nome di questo dispositivo */
(function () {
  var m = /^#renko=([A-Za-z0-9_-]+)$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); if (!window.CassaBridge || (window.RENKO_CONFIG || {}).locale) return;
  try { var d = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))), c = window.RENKO_CONFIG || {}; if (/^https?:\/\/[^\s/]+$/.test(d.url || '') && (c.url !== d.url || c.key !== d.key)) localStorage.setItem('renko_card_supabase', JSON.stringify({ url: d.url, key: d.key })); if (/^[0-9a-f-]{36}$/.test(d.disp || '')) localStorage.setItem('renko_dispositivo', d.disp); } catch (e) { /* si collega a mano */ }
})();
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(v) { return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(n) { return Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function eur(n) { return num(n) + ' €'; }
function leggiImporto(t) { t = String(t).trim().replace(/\s|€/g, ''); if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.'); return /^-?\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN; }
function dataOra(d) { return new Date(d).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function giorno(d) { var x = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return x.toISOString().slice(0, 10); }
function nuovoId() {
  var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
var NOMI_TIPO = { ricarica_contanti: 'Ricarica contanti', ricarica_paypal: 'Ricarica PayPal', spesa: 'Spesa', storno: 'Storno conto', rettifica: 'Rettifica' };
var TIPI_PAG = { contanti: 'Contanti (con resto)', elettronico: 'Elettronico (POS, app)', card: 'Card prepagata (scala il saldo)', ticket: 'Ticket / buoni pasto', non_riscosso: 'Non riscosso', sconto: 'Sconto a pagare', altro: 'Altro' };
function nomeCli(c, codice) { return c ? c.nome + ' ' + c.cognome + (codice ? ' (' + c.codice + ')' : '') : '—'; }
var NOMI_STATO = { in_attesa: 'In attesa', attivo: 'Attivo', bloccato: 'Bloccato' };

function salvaLocale(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* memoria non disponibile */ } }
function leggiLocale(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function togliLocale(k) { try { localStorage.removeItem(k); } catch (e) { /* niente */ } }

function traduci(e) {
  var m = (e && (e.message || e.error_description)) || String(e);
  if (/^Senza rete/.test(m)) return m.replace(' (network)', '');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Connessione assente. Controlla la rete e riprova.';
  if (/Invalid login credentials/i.test(m)) return 'Email o password non corretta.';
  if (/Email not confirmed/i.test(m)) return 'Conferma prima la tua email: apri il link che ti abbiamo mandato.';
  if (/already registered/i.test(m)) return 'Esiste già un account con questa email. Accedi.';
  if (/Password should|weak/i.test(m)) return 'Password troppo debole: usa almeno 8 caratteri.';
  if (/rate limit|only request this after/i.test(m)) return 'Troppe richieste: aspetta qualche minuto e riprova.';
  if (/Error sending/i.test(m)) return 'Invio della mail non riuscito. Avvisa il negozio.';
  if (/foreign key/i.test(m)) return 'Non si può eliminare: è ancora in uso.';
  if (/statement timeout/i.test(m)) return 'Il servizio ha impiegato troppo tempo. Riprova.';
  return accenti(m);
}
/* Nel database i messaggi sono scritti con l'apostrofo */
function accenti(m) { return String(m).replace(/\b([Ee])'(?=\s)/g, function (x, e) { return e === 'E' ? 'È' : 'è'; }).replace(/\bpuo'/g, 'può').replace(/\bgia'/g, 'già').replace(/\bpiu'/g, 'più').replace(/\bc''?e'/g, 'c’è'); }
function isRete(e) { return /Failed to fetch|NetworkError|Load failed|network|timeout|abort/i.test((e && e.message) || ''); }
/* In cassa, senza rete non si aspetta: la richiesta fallisce subito e decide chi l'ha fatta */
function reteEsito(r) { if (window.Rete) { if (!r.error) Rete.viva(); else if (isRete(r.error)) Rete.caduta(); } if (r.error) throw r.error; return r.data; }
function senzaRete() { if (window.Rete && Rete.giu()) throw new Error('Senza rete questa funzione non si può usare: torna da sola con la connessione (network)'); }
async function rpc(nome, par) { senzaRete(); return reteEsito(await sb.rpc(nome, par || {})); }
async function ok(q) { senzaRete(); return reteEsito(await q); }

function avviso(testo, tipo) {
  var a = $('#avviso'); if (!a) { a = document.createElement('div'); a.id = 'avviso'; a.setAttribute('role', 'status'); document.body.appendChild(a); }
  a.textContent = testo; a.className = 'mostra ' + (tipo || ''); clearTimeout(avviso.t); avviso.t = setTimeout(function () { a.className = ''; }, tipo === 'errore' ? 7000 : 3500);
}
/* Esegue un'azione bloccando il pulsante, cosi' il doppio tocco non la ripete */
async function conBlocco(btn, fn) {
  if (btn && btn.disabled) return; if (btn) { btn.disabled = true; btn.classList.add('attesa'); }
  try { return await fn(); } catch (e) { avviso(traduci(e), 'errore'); } finally { if (btn) { btn.disabled = false; btn.classList.remove('attesa'); } }
}
/* Finestra: corpo = html gia' sicuro. azioni = [{t, c, f}] ; f che restituisce false la tiene aperta */
function finestra(titolo, corpo, azioni, classe) {
  var v = document.createElement('div'); v.className = 'velo';
  v.innerHTML = '<div class="finestra ' + (classe || '') + '" role="dialog" aria-modal="true"><h2>' + esc(titolo) + '</h2><div class="corpo">' + corpo + '</div><div class="azioni"></div></div>';
  /* La finestra esce con una breve dissolvenza: cambia classe subito, cosi' per il programma e' gia' chiusa */
  v.chiudi = function () {
    if (v.chiusa) return; v.chiusa = true; if (document.documentElement.classList.contains('leggera')) { if (v.parentNode) v.parentNode.removeChild(v); if (v.allaChiusura) v.allaChiusura(); return; } v.className = 'veloEsce'; v.setAttribute('aria-hidden', 'true'); if (v.firstChild) v.firstChild.className = v.firstChild.className.replace('finestra', 'finestraEsce'); setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); }, 170);
    if (v.allaChiusura) v.allaChiusura();
  };
  azioni.forEach(function (a) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = a.t; b.className = 'btn ' + (a.c === undefined ? 'chiaro' : a.c);
    b.onclick = function () { if (!a.f) return v.chiudi(); conBlocco(b, async function () { var r = await a.f(v); if (r !== false) v.chiudi(); }); };
    $('.azioni', v).appendChild(b);
  });
  document.body.appendChild(v);
  var p = $('input:not([type=checkbox]):not([type=color]),select,textarea', v); if (p && !('ontouchstart' in window)) p.focus();
  return v;
}
function chiedi(titolo, testo, si, pericolo) {
  return new Promise(function (ris) {
    var esito = false; var v = finestra(titolo, '<p>' + esc(testo) + '</p>', [{ t: 'Indietro' }, { t: si, c: pericolo ? 'rosso' : '', f: function () { esito = true; } }]);
    v.allaChiusura = function () { ris(esito); };
  });
}
/* Dentro l'attributo href passano solo indirizzi web */
function linkSicuro(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }

function chiaveSegreta(k) {
  if (/^sb_secret_/.test(k)) return true;
  try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; }
}
function collegamentoAttuale() {
  var c = window.RENKO_CONFIG || {}, l = null; if (c.locale) return { url: c.url, key: c.key };
  try { l = JSON.parse(leggiLocale('renko_card_supabase') || 'null'); } catch (e) { l = null; }
  return l && l.url ? l : { url: c.url || '', key: c.key || '' };
}
function finestraCollegamento() {
  var c = collegamentoAttuale();
  finestra('Collegamento Supabase',
    '<label>URL del progetto<input id="cu" value="' + esc(c.url) + '" placeholder="https://xxxx.supabase.co" autocapitalize="off"></label>' +
    '<label>Chiave anon / publishable<textarea id="ck" rows="3" autocapitalize="off">' + esc(c.key) + '</textarea></label>' +
    '<p class="nota">Vale solo su questo dispositivo. Per attivarlo a tutti i clienti scarica <b>config.js</b> e sostituiscilo nel progetto GitHub.</p>',
    [{ t: 'Chiudi' },
     { t: 'Scarica config.js', f: function (v) { var d = leggi(v); if (!d) return false; salvaFile('config.js', 'window.RENKO_CONFIG = ' + JSON.stringify(d, null, 2) + ';\n', 'text/javascript'); return false; } },
     { t: 'Salva e collega', c: '', f: function (v) { var d = leggi(v); if (!d) return false; salvaLocale('renko_card_supabase', JSON.stringify(d)); riapri(); } }]);
  function leggi(v) {
    var u = $('#cu', v).value.trim().replace(/\/+$/, ''), k = $('#ck', v).value.trim();
    if (!/^https?:\/\/[^\s/]+$/.test(u) || k.length < 20) { avviso('Controlla URL e chiave.', 'errore'); return null; }
    if (chiaveSegreta(k)) { avviso('Questa è la chiave segreta: usa quella anon / publishable.', 'errore'); return null; }
    return { url: u, key: k };
  }
}
/* Una richiesta puo' restare appesa senza errore (Wi-Fi che cambia, tablet che risparmia energia). Le letture si ripetono dopo 5 secondi, il resto si chiude a 25 */
function rete(u, o) { return window.Locale && Locale.attivo() ? Locale.fetch(u, o) : fetch(u, o); }
function conLimite(u, o) {
  var via = String(u && u.url || u), legge = (!o.method || o.method === 'GET') && via.indexOf('/rest/v1/') >= 0 || /\/rpc\/(staff_conto|staff_ricarica|staff_cerca_clienti|mio_profilo|mio_ruolo|tavolo_tieni)$/.test(via);
  if (window.Locale && Locale.server()) { var q = Object.assign({}, o); return Locale.fetch(u, q); }
  function prova(ms) { var a = new AbortController(), t = setTimeout(function () { a.abort(); }, ms), m = {}; for (var j in o) m[j] = o[j]; m.signal = a.signal; return rete(u, m).finally(function () { clearTimeout(t); }); }
  if (/\/rpc\/(backup_|ripristino_|importa_)/.test(via)) return prova(300000);
  return legge ? prova(5000).catch(function () { return prova(7000); }) : prova(25000);
}
function avvia(opzioni, conOperatore) {
  opzioni = opzioni || {};
  /* Con ogni richiesta parte il gettone dell'operatore: i permessi li decide il database */
  if (conOperatore) {
    /* Una sola pagina usa l'accesso: il blocco condiviso del browser non serve, e su certi tablet resta chiuso finche' non si riapre l'app */
    opzioni.auth = Object.assign({ lock: function (nome, attesa, f) { return f(); } }, opzioni.auth || {});
    opzioni.global = { fetch: function (u, o) { var g = conOperatore === true && leggiLocale('renko_operatore'), di = leggiLocale('renko_dispositivo'); if ((g || di) && String(u && u.url || u).indexOf('/rest/v1/') >= 0) { var h = new Headers(o && o.headers || {}), n = {}; for (var k in o) n[k] = o[k]; if (g) h.set('x-operatore', g); if (di) h.set('x-dispositivo', di); n.headers = h; o = n; } if (window.Rete && !(o && o.signal) && window.AbortController) { return conLimite(u, o || {}); } return rete(u, o); } };
  } else if (window.Locale && Locale.attivo()) opzioni.global = { fetch: rete };
  var c = collegamentoAttuale();
  $$('[data-collega]').forEach(function (b) { b.onclick = finestraCollegamento; });
  $$('[data-versione]').forEach(function (b) { b.textContent = 'v' + VERSIONE; });
  if (window.RENKO_CONFIG && window.RENKO_CONFIG.locale && !Locale.attivo()) return false;
  if (!c.url || !c.key) { finestraCollegamento(); return false; }
  sb = RenkoLib.createClient(c.url, c.key, opzioni || {}); return true;
}
/* Android: grafica piena ma senza animazioni, che sui tablet economici si vedono a scatti */
if (window.CassaBridge && !window.CassaBridge.windows) document.documentElement.classList.add('leggera');
/* Avviso di Android, visibile anche se la cassa e' dietro a un'altra app. Titolo vuoto = togli quello di prima */
function avvisoTablet(titolo, testo) { if (window.CassaBridge && window.CassaBridge.avvisa) window.CassaBridge.avvisa(titolo || '', testo || ''); }
/* Salva un file: nell'app finisce in Download, nel browser si scarica */
function salvaFile(nome, testo, tipo) {
  if (window.CassaBridge && window.CassaBridge.salva) { var u = new TextEncoder().encode(testo), s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); var r = window.CassaBridge.salva(nome, btoa(s)); if (r.indexOf('ok:') === 0) avviso('Salvato in ' + r.slice(3)); else avviso(r.slice(3), 'errore'); return; }
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([testo], { type: tipo })); a.download = nome; a.click();
}
/* Stampante fiscale di questo dispositivo sopra le impostazioni generali. f = riga di "fiscali", null = la principale */
function conFiscale(imp, f) { return Object.assign({}, imp, f ? { fiscale_id: f.id, fiscale_nome: f.nome, fiscale_protocollo: f.protocollo, fiscale_ip: f.ip, fiscale_porta: f.porta, fiscale_inizio: f.inizio, fiscale_iva_modo: f.iva_modo, fiscale_z: f.z, fiscale_doc: f.doc } : { fiscale_id: null }); }
function codiceFiscale(imp, f, tipo, id, generale) { if (!f) return generale; var c = (f.codici || {})[tipo] || {}; if (c[id] !== undefined && c[id] !== null) return Number(c[id]); return f.protocollo === imp.fiscale_protocollo && (tipo !== 'iva' || f.protocollo !== 'custom' || f.iva_modo === imp.fiscale_iva_modo) ? generale : null; }
async function impDispositivo(imp) { try { var d = await ok(sb.from('dispositivi').select('*').eq('id', leggiLocale('renko_dispositivo') || nuovoId())); if (!d.length || !d[0].fiscale_id) return conFiscale(imp, null); return conFiscale(imp, (await ok(sb.from('fiscali').select('*').eq('id', d[0].fiscale_id)))[0]); } catch (e) { if (e.code) return conFiscale(imp, null); throw e; } }
function applicaColore(c) {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return;
  document.documentElement.style.setProperty('--marca', c); document.documentElement.style.setProperty('--su-marca', testoSu(c)); if (window.Temi) document.documentElement.style.setProperty('--marcaD', Temi.marca(c));
}
function scurisci(c, q) { var n = parseInt(String(c).slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(function (x) { return Math.round(x * (1 - q)); }).join(',') + ')'; }
function testoSu(c) { var n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 150 ? '#14262b' : '#ffffff'; }
/* Accesso per il personale (admin e cassa) */
function moduloAccesso(dove, titolo, conCrea, poi) {
  dove.innerHTML = '<form class="scheda accesso"><h1>' + esc(titolo) + '</h1><label>Email<input name="e" type="email" autocomplete="username" required></label><label>Password<input name="p" type="password" autocomplete="current-password" required minlength="8"></label>' +
    '<button class="btn largo">Entra</button>' + (conCrea ? '<button type="button" class="testo" data-crea>Crea account</button>' : '') + (window.Locale && Locale.attivo() ? Locale.server() ? '<button type="button" class="testo" data-coll>Password dimenticata?</button>' : '<button type="button" class="testo" data-coll>⚙ Cassa principale</button>' : '<button type="button" class="testo" data-coll>⚙ Collegamento Supabase</button>') + '</form>';
  var f = $('form', dove); $('[data-coll]', f).onclick = window.Locale && Locale.attivo() ? Locale.server() ? Locale.finestraRecupero : Locale.finestraIp : finestraCollegamento;
  f.onsubmit = function (ev) { ev.preventDefault(); conBlocco($('.btn', f), async function () { await ok(sb.auth.signInWithPassword({ email: f.e.value.trim(), password: f.p.value })); poi(); }); };
  if (conCrea) $('[data-crea]', f).onclick = function () {
    if (!f.reportValidity()) return;
    conBlocco(this, async function () {
      await ok(sb.auth.signUp({ email: f.e.value.trim(), password: f.p.value, options: { emailRedirectTo: location.href.split(/[?#]/)[0] } }));
      avviso(window.Locale && Locale.attivo() ? 'Account creato: adesso l’amministratore lo abilita in Impostazioni, Accessi dei dispositivi.' : 'Account creato: conferma la mail, poi fatti abilitare dall’amministratore.');
    });
  };
}

/* Pezzi di pagina usati da admin e cassa */
function tabella(t, r, vuoto) { return '<div class="tab"><table><thead><tr>' + t.map(function (x) { return '<th' + (x.charAt(0) === '>' ? ' class="num">' + x.slice(1) : '>' + x) + '</th>'; }).join('') + '</tr></thead><tbody>' + (r.length ? r.join('') : '<tr><td class="vuoto" colspan="' + t.length + '">' + vuoto + '</td></tr>') + '</tbody></table></div>'; }
function et(s, t) { return '<span class="etichetta ' + s + '">' + esc(t || s) + '</span>'; }
function campo(l, n, v, a) { return '<label>' + l + '<input name="' + n + '" value="' + esc(v) + '" ' + (a || '') + '></label>'; }
function val(v, n) { return $('[name="' + n + '"]', v).value; }
function spunta(l, n, v) { return '<label class="spunta"><input type="checkbox" name="' + n + '"' + (v ? ' checked' : '') + '><span>' + l + '</span></label>'; }
function flag(v, n) { return $('[name="' + n + '"]', v).checked; }
function scelta(l, n, v, o) { return '<label>' + l + '<select name="' + n + '">' + o.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(v === null || v === undefined ? '' : v) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>'; }
function frecce(i, n) { return '<button class="btn piccolo chiaro" data-su="' + i + '" aria-label="Sposta su"' + (i ? '' : ' disabled') + '>↑</button> <button class="btn piccolo chiaro" data-giu="' + i + '" aria-label="Sposta giù"' + (i < n - 1 ? '' : ' disabled') + '>↓</button>'; }
async function tutti(tab) { var o = [], d; do { d = await ok(sb.from(tab).select('*').order('ordine').order('nome').range(o.length, o.length + 999)); o = o.concat(d); } while (d.length === 1000); return o; }
/* Sottocategorie: un livello solo. L'elenco va in ordine d'albero, ogni principale seguita dalle sue */
var FRA_CAT = ' › ';
function albero(l) { return l.filter(function (c) { return !c.padre_id; }).reduce(function (o, c) { return o.concat([c], figlie(c.id, l)); }, []); }
function figlie(id, l) { return l.filter(function (c) { return c.padre_id === id; }); }
function madre(c, l) { return c && c.padre_id ? l.filter(function (x) { return x.id === c.padre_id; })[0] || null : null; }
function nomeCat(c, l) { var m = madre(c, l); return c ? (m ? m.nome + FRA_CAT : '') + c.nome : ''; }
/* Venduto per categoria: le sottocategorie sotto la loro principale, che porta il totale di tutte */
function gruppiCat(l) {
  var g = [], q = {}; (l || []).forEach(function (x) { var i = x.nome.indexOf(FRA_CAT), n = i < 0 ? x.nome : x.nome.slice(0, i), y = q[n]; if (!y) g.push(y = q[n] = { nome: n, qta: 0, cent: 0, sotto: [], diretti: null }); y.qta += Number(x.qta); y.cent += Math.round(Number(x.totale) * 100); if (i < 0) y.diretti = x; else y.sotto.push({ nome: x.nome.slice(i + FRA_CAT.length), qta: x.qta, totale: x.totale, sotto: true }); });
  g.sort(function (a, b) { return b.cent - a.cent; }); return g.reduce(function (o, y) { return o.concat([{ nome: y.nome, qta: y.qta, totale: y.cent / 100 }], y.sotto, y.sotto.length && y.diretti ? [{ nome: 'Senza sottocategoria', qta: y.diretti.qta, totale: y.diretti.totale, sotto: true }] : []); }, []);
}
/* Cosa succede ai soldi quando si annulla: la card si ricarica da sola, il resto no */
function rimborsi(c) {
  return '<ul class="elenco">' + c.pagamenti.map(function (p) { return '<li><span>' + esc(p.nome) + '<small>' + (p.tipo === 'card' ? 'Torna da solo sulla card di ' + esc(c.cliente) : p.tipo === 'non_riscosso' || p.tipo === 'sconto' ? 'Niente da restituire' : 'Da restituire a mano') + '</small></span><b>' + eur(p.importo) + '</b></li>'; }).join('') + '</ul>';
}
/* Annullo di un conto, usato da admin e cassa */
function annullaConto(c, poi) {
  finestra('Annullare il conto n. ' + c.numero + '?', rimborsi(c) + (c.fiscale === 'emesso' ? '<p class="prova ko">Lo scontrino fiscale' + (c.fiscale_rif ? ' (' + esc(c.fiscale_rif) + ')' : '') + ' è già uscito: dopo la conferma viene stampato il documento commerciale di annullo.</p>' : c.fiscale === 'in_corso' || c.fiscale === 'incerto' ? '<p class="prova ko">Prima controlla se lo scontrino fiscale è uscito.</p>' : '') + campo('Motivo', 'motivo', '', 'maxlength="200"'), [{ t: 'Indietro' }, { t: 'Annulla conto', c: 'rosso', f: async function (v) {
    var m = val(v, 'motivo').trim(); if (!m) { avviso('Scrivi il motivo dell’annullo.', 'errore'); return false; } await rpc('admin_annulla_conto', { p_conto: c.id, p_motivo: m }); avviso('Conto annullato'); if (poi) poi(); if (c.fiscale === 'emesso') { var x = await rpc('staff_conto', { p_conto: c.id }); setTimeout(function () { finestraAnnullo(x, poi); }, 0); } } }]);
}

/* Annullo di una ricarica in contanti: il credito esce dalla card, i soldi si restituiscono a mano */
function annullaRicarica(c, poi) {
  finestra('Annullare la ricarica di ' + eur(c.importo) + '?', '<p><b>' + esc(c.cliente) + '</b>, badge ' + esc(c.codice) + '<br>Saldo attuale <b>' + eur(c.saldo) + '</b>, dopo l’annullo <b>' + eur(Number(c.saldo) - Number(c.importo)) + '</b></p><p class="prova">Restituisci tu ' + eur(c.importo) + ' in contanti.' + (c.fiscale === 'emesso' ? ' Dopo la conferma viene stampato il documento commerciale di annullo.' : '') + '</p>' + campo('Motivo', 'motivo', '', 'maxlength="200"'), [{ t: 'Indietro' }, { t: 'Annulla ricarica', c: 'rosso', f: async function (v) {
    var m = val(v, 'motivo').trim(); if (!m) { avviso('Scrivi il motivo dell’annullo.', 'errore'); return false; } var x = await rpc('ricarica_annulla', { p_id: c.id, p_motivo: m }); avviso('Ricarica annullata'); if (poi) poi(x); if (c.fiscale === 'emesso') setTimeout(function () { finestraAnnullo(x, poi); }, 0); } }]);
}
/* Documento commerciale di annullo: stesso percorso per conti e ricariche. Lo stato sta nel cloud, quindi non esce due volte */
/* "29/12/2026 n. 1425-0007 (contato)" diventa "Doc. n. 1425-0007" */
function docN(rif) { var m = /n\. (\d{4}-\d{4})/.exec(rif || ''); return m ? 'Doc. n. ' + m[1] : ''; }
function annulloDaFare(c) { return (c.stato === 'annullato' || c.stato === 'annullata') && c.fiscale === 'emesso' && c.annullo_fiscale !== 'emesso'; }
function finestraAnnullo(c, poi) {
  var app = window.CassaBridge && window.CassaBridge.fiscale, v = finestra('Annullo fiscale, ' + (c.ricarica ? 'ricarica di ' + c.cliente : 'conto n. ' + c.numero), '<div id="anF"></div>', [{ t: 'Chiudi' }]), auto = c.annullo_fiscale === 'da_emettere';
  function completo(d) { return d && d.z && d.numero && d.data; }
  var contato = c.documento && c.documento.contato;
  async function esito(r) {
    var p = { p_id: c.id, p_ricarica: !!c.ricarica, p_esito: r.esito, p_rif: r.rif || '', p_msg: r.messaggio || '' };
    try { c.annullo_fiscale = await rpc('annullo_esito', p); if (window.Rete) Rete.leggiNumeri(); } catch (e) { if (e.code && !isRete(e)) throw e; var l = []; try { l = JSON.parse(leggiLocale('renko_fiscale_esiti') || '[]'); } catch (x) { l = []; } salvaLocale('renko_fiscale_esiti', JSON.stringify(l.concat({ fn: 'annullo_esito', p: p }))); c.annullo_fiscale = r.esito; }
    c.annullo_rif = p.p_rif; c.annullo_msg = p.p_msg; if (poi) poi();
  }
  async function stampa(doc) {
    var l; try { l = await rpc('annullo_inizia', { p_id: c.id, p_ricarica: !!c.ricarica, p_doc: doc || null }); } catch (e) { c.annullo_msg = traduci(e); if (!isRete(e)) { var x = await rpc(c.ricarica ? 'staff_ricarica' : 'staff_conto', { p_conto: c.id }); c.annullo_fiscale = x.annullo_fiscale; } return dis(); }
    if (doc) { c.documento = doc; contato = false; } $('#anF', v).innerHTML = '<p class="prova">Stampa del documento di annullo in corso… non spegnere e non chiudere.</p>'; await esito(await EscPos.fiscale(l)); dis();
  }
  async function no() { if (!await chiedi('Il documento di annullo non è uscito?', 'Controlla bene la carta della fiscale: dopo la conferma potrai stamparlo di nuovo.', 'Non è uscito', true)) return; await esito({ esito: 'errore', messaggio: 'Non uscito, confermato dall’operatore' }); dis(); }
  function dis() {
    var d = $('#anF', v), s = c.annullo_fiscale, m = c.annullo_msg || '', doc = c.documento || {}, h = '', b = [];
    if (s === 'emesso') { h = '<p class="prova bene">' + esc(m || 'Documento commerciale di annullo emesso' + (c.annullo_rif ? ': ' + c.annullo_rif : '') + '.') + '</p>'; if (/^Inviato senza conferma/.test(m)) b.push(['Non è uscito', no]); }
    else if (s === 'in_corso' || s === 'incerto') { h = '<p class="prova ko">' + esc(m || 'Non so se il documento di annullo è uscito. Guarda la fiscale') + '.</p>'; b.push(['È uscito', async function () { await esito({ esito: 'emesso', messaggio: 'Confermato dall’operatore' }); dis(); }], ['Non è uscito', no]); }
    else {
      h = (m ? '<p class="prova ko">Annullo NON stampato: ' + esc(m) + '.</p>' : '') + (app && contato ? '<p class="prova">Questo numero l’ha contato il programma, la fiscale non lo comunica: confrontalo con lo scontrino prima di stampare.</p>' : '') + (app ? '<p>Controlla sullo scontrino da annullare la riga <b>DOCUMENTO N.</b> Per esempio 0012-0007: prima la chiusura, poi il numero.</p><div class="due">' + campo('Documento n.', 'doc', completo(doc) ? doc.z + '-' + doc.numero : doc.numero ? '-' + doc.numero : '', 'placeholder="0012-0007" inputmode="text" maxlength="9" autocomplete="off"') + campo('Data dello scontrino', 'data', doc.data || giorno(new Date(c.creato_il)), 'type="date"') + '</div>' + campo('Matricola, solo se lo scontrino è di un altro registratore', 'matr', doc.matricola || '', 'maxlength="11" autocomplete="off"') : '<p class="prova">Si stampa dall’app Renko Card Cassa, sul PC o sul tablet collegato alla fiscale: Movimenti, tocca il movimento annullato.</p>');
      if (app) b.push(['Stampa annullo', async function () { var t = /^(\d{1,4})\D+(\d{1,4})$/.exec(val(v, 'doc').trim()), g = val(v, 'data'); if (!t || !g) return avviso('Scrivi il numero come sullo scontrino, per esempio 0012-0007, e la data.', 'errore'); await stampa({ z: ('000' + t[1]).slice(-4), numero: ('000' + t[2]).slice(-4), data: g, matricola: val(v, 'matr').trim() }); }]);
    }
    d.innerHTML = h; var a = document.createElement('div'); a.className = 'azioniFiscale'; b.forEach(function (x) { var k = document.createElement('button'); k.className = 'btn'; k.textContent = x[0]; k.onclick = function () { conBlocco(k, x[1]); }; a.appendChild(k); }); if (b.length) d.appendChild(a);
  }
  if (auto && app && completo(c.documento) && !contato) conBlocco(null, function () { return stampa(null); }); else dis();
}

/* Scontrino delle ricariche PayPal: stesso stato e stessi pulsanti in Admin e nello spooler */
function statoScontrino(r) {
  var n = { no: 'Non previsto', da_stampare: r.scontrino_msg ? 'Riprovo' : 'In coda', in_stampa: 'In stampa', stampato: r.scontrino_msg === 'Prova non fiscale stampata' ? 'Prova stampata' : 'Emesso', da_verificare: 'Da verificare' }[r.scontrino], c = { no: '', da_stampare: r.scontrino_msg ? 'errore' : 'in_attesa', in_stampa: 'in_attesa', stampato: 'pagata', da_verificare: 'errore' }[r.scontrino];
  var t = [r.scontrino_rif, r.scontrino_msg === 'Prova non fiscale stampata' ? '' : r.scontrino_msg].filter(Boolean).join(' · ');
  return r.stato === 'pagata' ? et(c, n) + (t ? '<br><small>' + esc(t) + '</small>' : '') : '—';
}
function azioniScontrino(r, io) {
  var b = [], puoi = function (x) { return io.ruolo === 'admin' || (io.permessi || []).indexOf(x) >= 0; }; if (r.stato !== 'pagata') return '';
  if (r.scontrino === 'no' && io.ruolo === 'admin') b.push(['emetti', 'Emetti scontrino']);
  if (r.scontrino === 'da_stampare' && r.scontrino_msg) b.push(['subito', 'Riprova ora']);
  if (r.scontrino === 'da_stampare' && io.ruolo === 'admin') b.push(['togli', 'Non emettere']);
  if (r.scontrino === 'da_verificare') b.push(['uscito', 'È uscito'], ['non_uscito', 'Non è uscito']);
  if (r.scontrino === 'stampato' && /^Inviato senza conferma/.test(r.scontrino_msg) && puoi('annulla')) b.push(['non_uscito', 'Non è uscito']);
  return b.map(function (x) { return '<button class="btn piccolo chiaro" data-az="' + x[0] + '" data-id="' + r.id + '">' + x[1] + '</button>'; }).join(' ');
}
async function scontrinoAzione(b, poi) {
  var a = b.dataset.az;
  if (a === 'non_uscito' && !await chiedi('Lo scontrino non è uscito?', 'Controlla bene la carta e il giornale della fiscale: dopo la conferma viene emesso di nuovo.', 'Non è uscito', true)) return;
  if (a === 'togli' && !await chiedi('Non emettere lo scontrino?', 'La ricarica resta valida, ma lo scontrino esce dalla coda.', 'Non emettere', true)) return;
  await conBlocco(b, async function () { await rpc('ricarica_scontrino_azione', { p_ric: b.dataset.id, p_azione: a }); }); await poi();
}

var PERMESSI = { archivi: 'Archivi, sala e layout', statistiche: 'Statistiche e lettura', chiusura: 'Chiusura giornaliera', sconto: 'Sconti', annulla: 'Annullo conti e tavoli' };
var PERMESSI_OP = { incassa: 'Incassare i conti', ricarica: 'Caricare credito in contanti sulle card', prezzo: 'Battere a prezzo libero', non_riscosso: 'Usare Non riscosso e Sconto a pagare', togli: 'Togliere dal tavolo ciò che è già in cucina', sconto: PERMESSI.sconto, annulla: PERMESSI.annulla, statistiche: PERMESSI.statistiche, chiusura: PERMESSI.chiusura, archivi: PERMESSI.archivi };
/* Voci del menu e funzioni che si possono togliere al singolo cassiere */
var BLOCCHI_MENU = { m_impostazioni: 'Impostazioni', m_archivi: 'Archivi', m_layout: 'Modifica layout', m_saldo: 'Saldo cliente', cassetto: 'Apri cassetto', m_aggiorna: 'Aggiorna prodotti', m_dispositivi: 'Dispositivi in rete', m_permessi: 'Permessi del tablet', m_stampanti: 'Prova stampanti', m_sblocca: 'Sblocca fiscale', m_camera: 'Cambia fotocamera', m_esci: 'Esci' };
var BLOCCHI_FUN = { preconto: 'Preconto', dividi: 'Dividi conto', romana: 'Alla romana', sospendi: 'Sospendi', asporto: 'Asporto', asporti: 'Elenco asporti', svuota: 'Svuota conto', conto: 'Conto non fiscale', cf: 'C.F. / P.IVA', fattura: 'Fattura', sospesi: 'Conti sospesi', movimenti: 'Movimenti fiscali', conti: 'Conti da fiscalizzare', fatture: 'Elenco fatture', cerca: 'Cerca prodotto', cliente: 'Cerca cliente', qr: 'Leggi QR', comanda: 'Invia comanda', avanti: 'Avanti turno', comande: 'Registro comande', sposta: 'Sposta e unisci tavolo', collega: 'Collega tavolo', libera: 'Libera tavolo' };
