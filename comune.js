/* Renko Card 1.7.0 - funzioni comuni */
var VERSIONE = '1.7.0';
var sb = null;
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
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Connessione assente. Controlla la rete e riprova.';
  if (/Invalid login credentials/i.test(m)) return 'Email o password non corretta.';
  if (/Email not confirmed/i.test(m)) return 'Conferma prima la tua email: apri il link che ti abbiamo mandato.';
  if (/already registered/i.test(m)) return 'Esiste già un account con questa email. Accedi.';
  if (/Password should|weak/i.test(m)) return 'Password troppo debole: usa almeno 8 caratteri.';
  if (/rate limit|only request this after/i.test(m)) return 'Troppe richieste: aspetta qualche minuto e riprova.';
  if (/Error sending/i.test(m)) return 'Invio della mail non riuscito. Avvisa il negozio.';
  if (/foreign key/i.test(m)) return 'Non si può eliminare: è ancora in uso.';
  if (/statement timeout/i.test(m)) return 'Il servizio ha impiegato troppo tempo. Riprova.';
  return m;
}
function isRete(e) { return /Failed to fetch|NetworkError|Load failed|network|timeout|abort/i.test((e && e.message) || ''); }
async function rpc(nome, par) { var r = await sb.rpc(nome, par || {}); if (r.error) throw r.error; return r.data; }
async function ok(q) { var r = await q; if (r.error) throw r.error; return r.data; }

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
    if (v.chiusa) return; v.chiusa = true; v.className = 'veloEsce'; v.setAttribute('aria-hidden', 'true'); if (v.firstChild) v.firstChild.className = v.firstChild.className.replace('finestra', 'finestraEsce'); setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); }, 170);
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
  var c = window.RENKO_CONFIG || {}, l = null;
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
     { t: 'Scarica config.js', f: function (v) { var d = leggi(v); if (!d) return false; var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['window.RENKO_CONFIG = ' + JSON.stringify(d, null, 2) + ';\n'], { type: 'text/javascript' })); a.download = 'config.js'; a.click(); return false; } },
     { t: 'Salva e collega', c: '', f: function (v) { var d = leggi(v); if (!d) return false; salvaLocale('renko_card_supabase', JSON.stringify(d)); location.reload(); } }]);
  function leggi(v) {
    var u = $('#cu', v).value.trim().replace(/\/+$/, ''), k = $('#ck', v).value.trim();
    if (!/^https?:\/\/[^\s/]+$/.test(u) || k.length < 20) { avviso('Controlla URL e chiave.', 'errore'); return null; }
    if (chiaveSegreta(k)) { avviso('Questa è la chiave segreta: usa quella anon / publishable.', 'errore'); return null; }
    return { url: u, key: k };
  }
}
function avvia(opzioni, conOperatore) {
  opzioni = opzioni || {};
  /* Con ogni richiesta parte il gettone dell'operatore: i permessi li decide il database */
  if (conOperatore) opzioni.global = { fetch: function (u, o) { var g = leggiLocale('renko_operatore'); if (g && String(u && u.url || u).indexOf('/rest/v1/') >= 0) { var h = new Headers(o && o.headers || {}), n = {}; for (var k in o) n[k] = o[k]; h.set('x-operatore', g); n.headers = h; o = n; } return fetch(u, o); } };
  var c = collegamentoAttuale();
  $$('[data-collega]').forEach(function (b) { b.onclick = finestraCollegamento; });
  $$('[data-versione]').forEach(function (b) { b.textContent = 'v' + VERSIONE; });
  if (!c.url || !c.key) { finestraCollegamento(); return false; }
  sb = RenkoLib.createClient(c.url, c.key, opzioni || {}); return true;
}
function applicaColore(c) {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return;
  document.documentElement.style.setProperty('--marca', c); document.documentElement.style.setProperty('--su-marca', testoSu(c));
}
function scurisci(c, q) { var n = parseInt(String(c).slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(function (x) { return Math.round(x * (1 - q)); }).join(',') + ')'; }
function testoSu(c) { var n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 150 ? '#14262b' : '#ffffff'; }
/* Accesso per il personale (admin e cassa) */
function moduloAccesso(dove, titolo, conCrea, poi) {
  dove.innerHTML = '<form class="scheda accesso"><h1>' + esc(titolo) + '</h1><label>Email<input name="e" type="email" autocomplete="username" required></label><label>Password<input name="p" type="password" autocomplete="current-password" required minlength="8"></label>' +
    '<button class="btn largo">Entra</button>' + (conCrea ? '<button type="button" class="testo" data-crea>Crea account</button>' : '') + '<button type="button" class="testo" data-coll>⚙ Collegamento Supabase</button></form>';
  var f = $('form', dove); $('[data-coll]', f).onclick = finestraCollegamento;
  f.onsubmit = function (ev) { ev.preventDefault(); conBlocco($('.btn', f), async function () { await ok(sb.auth.signInWithPassword({ email: f.e.value.trim(), password: f.p.value })); poi(); }); };
  if (conCrea) $('[data-crea]', f).onclick = function () {
    if (!f.reportValidity()) return;
    conBlocco(this, async function () {
      await ok(sb.auth.signUp({ email: f.e.value.trim(), password: f.p.value, options: { emailRedirectTo: location.href.split(/[?#]/)[0] } }));
      avviso('Account creato: conferma la mail, poi fatti abilitare dall’amministratore.');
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
/* Cosa succede ai soldi quando si annulla: la card si ricarica da sola, il resto no */
function rimborsi(c) {
  return '<ul class="elenco">' + c.pagamenti.map(function (p) { return '<li><span>' + esc(p.nome) + '<small>' + (p.tipo === 'card' ? 'Torna da solo sulla card di ' + esc(c.cliente) : p.tipo === 'non_riscosso' || p.tipo === 'sconto' ? 'Niente da restituire' : 'Da restituire a mano') + '</small></span><b>' + eur(p.importo) + '</b></li>'; }).join('') + '</ul>';
}
/* Annullo di un conto, usato da admin e cassa */
function annullaConto(c, poi) {
  finestra('Annullare il conto n. ' + c.numero + '?', rimborsi(c) + (c.fiscale === 'emesso' ? '<p class="prova ko">Lo scontrino fiscale' + (c.fiscale_rif ? ' (' + esc(c.fiscale_rif) + ')' : '') + ' è già uscito: fai anche l’annullo sul registratore.</p>' : c.fiscale === 'in_corso' || c.fiscale === 'incerto' ? '<p class="prova ko">Prima controlla se lo scontrino fiscale è uscito.</p>' : '') + campo('Motivo', 'motivo', '', 'maxlength="200"'), [{ t: 'Indietro' }, { t: 'Annulla conto', c: 'rosso', f: async function (v) {
    var m = val(v, 'motivo').trim(); if (!m) { avviso('Scrivi il motivo dell’annullo.', 'errore'); return false; } await rpc('admin_annulla_conto', { p_conto: c.id, p_motivo: m }); avviso('Conto annullato'); if (poi) poi(); } }]);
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
