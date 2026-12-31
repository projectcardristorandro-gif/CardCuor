/* Sale e tavoli: piantina in cassa e sua modifica. La piantina e' un foglio di 1000 x 600 che si adatta allo schermo */
var Sala = (function () {
  var sale = [], tavoli = [], conti = [], salaId = leggiLocale('renko_sala'), modifica = false, sel = null, scelta = null, giro = 0, esiste = false, L = 1000, A = 600, scala = 1;
  function S() { return $('#sala'); }
  function aperta() { return S() && !S().hidden; }
  function ci(si) { if (si !== undefined) esiste = si; return esiste; }
  async function apri(quale) { if (typeof quale === 'string') { salaId = quale; salvaLocale('renko_sala', quale); } vista = ''; modifica = false; scelta = null; await mostra(); }
  function scegli(titolo, escluso, poi) { modifica = false; scelta = { titolo: titolo, escluso: escluso, poi: poi }; return mostra(); }
  async function mostra() {
    S().hidden = false; S().classList.remove('entra'); void S().offsetWidth; S().classList.add('entra'); var q = !sale.length && Rete.preso('sala'); if (q) { metti(q.sale, q.tavoli, q.conti); disegna(); } else if (!sale.length) S().innerHTML = '<p class="vuoto">Caricamento…</p>';
    try { await carica(); } catch (e) { S().innerHTML = '<div class="scheda accesso"><h2>Sala non disponibile</h2><p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button> <button class="btn chiaro">Vai al banco</button></div>'; $$('.btn', S())[0].onclick = mostra; $$('.btn', S())[1].onclick = chiudi; }
  }
  function chiudi() { $('#app').classList.remove('scegliT'); vista = ''; S().hidden = true; modifica = false; scelta = null; sel = null; }
  /* Legge la sala e ne tiene una copia, che serve se cade la rete */
  var CAMPI = 'id,tavolo_id,versione,coperti,totale,aperto_il,preconto_il,dispositivo,dispositivo_nome,visto_il,dati', conEta = true;
  /* Da quanto un tavolo e' in mano a qualcuno lo dice il database: l'ora di un tablet puo' essere sbagliata */
  async function chiediConti() {
    var r = await sb.from('tavoli_conti').select(CAMPI + (conEta ? ',da_secondi,da_dispositivo' : '')); if (r.error && conEta && r.error.code === '42703') { conEta = false; return chiediConti(); }
    var l = await ok(r); l.forEach(function (c) { if (typeof c.da_secondi === 'number') c.visto_il = new Date(Date.now() - c.da_secondi * 1000).toISOString(); delete c.da_secondi; }); return l;
  }
  function inUso(c) { return !!(c && c.dispositivo && c.dispositivo !== Cassa.disp && c.visto_il && Date.now() - new Date(c.visto_il) < 90000); }
  async function chiediSala() { var r = await Promise.all([tutti('sale'), tutti('tavoli'), chiediConti()]); if (!Rete.giu()) Rete.tieni('sala', { sale: r[0], tavoli: r[1], conti: r[2], t: Date.now() }); return r; }
  function fotografa() { chiediSala().catch(function () { /* al prossimo giro */ }); }
  async function carica() {
    var g = ++giro, r; if (!Rete.giu()) try { r = await chiediSala(); } catch (e) { if (!isRete(e) || !await Rete.caduta()) throw e; }
    if (Rete.giu()) { var q; try { q = await Rete.salaOra(); } catch (e) { if (!e.tornata) throw e; } if (!q) return carica(); r = [q.sale, q.tavoli, q.conti]; } if (g !== giro) return;
    var f = JSON.stringify([r, r[2].map(inUso), modifica, !!scelta, new Date().getMinutes()], function (k, x) { return k === 'visto_il' ? undefined : x; }); metti(r[0], r[1], r[2]); if (f === vista && ($('#foglio') || $('#palTav'))) return; vista = f; disegna();      // niente di nuovo: non si ridisegna
  }
  var vista = '';
  function metti(a, b, c) { sale = a; tavoli = b; conti = c; esiste = tavoli.length > 0; if (!sale.some(function (x) { return x.id === salaId; })) salaId = sale.length ? sale[0].id : null; }
  setInterval(async function () { if (!aperta() || modifica || document.hidden || $('.velo')) return; try { await carica(); } catch (e) { /* al prossimo giro */ } }, 5000);
  function contoDi(t) { return conti.filter(function (c) { return c.tavolo_id === t.id || (c.dati && c.dati.collegati || []).indexOf(t.id) >= 0; })[0]; }
  function qui() { return tavoli.filter(function (t) { return t.sala_id === salaId; }); }
  function veri(l) { return l.filter(function (t) { return t.forma !== 'arredo'; }); }

  /* Palmare: niente piantina, i tavoli in fila da toccare col pollice */
  function disPalmare() {
    var l = veri(qui()).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'it', { numeric: true }); }), occ = l.filter(contoDi).length, su = $('#palTav') ? $('#palTav').scrollTop : 0, giu = $('#palTav') ? $('#palTav').scrollLeft : 0, P = Cassa.vistaPalm(), mappa = P.tav === 'mappa', era = disPalmare.sala === salaId + P.tav; disPalmare.sala = salaId + P.tav;
    if (!sale.length || !veri(tavoli).length) { S().innerHTML = '<div class="scheda accesso"><h2>Non ci sono ancora tavoli</h2><p>Sale e tavoli si creano da una cassa, con Modifica sala. Poi premi Aggiorna.</p><button class="btn" id="sAgg">Aggiorna</button></div>'; $('#sAgg').onclick = mostra; return; }
    S().innerHTML = (scelta ? '<div class="palScelta"><b>' + esc(scelta.titolo) + '</b><button class="btn chiaro" id="sAnnulla">Annulla</button></div>' : '') + '<div class="sezioni" role="tablist">' + sale.map(function (x) { var n = veri(tavoli).filter(function (t) { return t.sala_id === x.id && contoDi(t); }).length; return '<button role="tab" data-s="' + x.id + '" aria-selected="' + (x.id === salaId) + '">' + esc(x.nome) + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('') + '</div>' +
      '<div id="palTav" class="' + (mappa ? 'mappa' : 'lista') + '">' + (l.length ? mappa ? '<div id="palSpazio"><div id="foglio">' + qui().map(tavolo).join('') + '</div></div>' : l.map(tavolo).join('') : '<p class="vuoto">Questa sala non ha tavoli.</p>') + '</div>' + legenda() +
      '<div class="palVista"><div class="segmenti"><button type="button" data-v="lista" aria-pressed="' + !mappa + '">Elenco</button><button type="button" data-v="mappa" aria-pressed="' + mappa + '">Mappa</button></div><button type="button" data-g="-1" aria-label="Tavoli più piccoli">−</button><button type="button" data-g="1" aria-label="Tavoli più grandi">+</button></div>';
    if (mappa && l.length) { misuraMappa(P.zoom); pizzica($('#palTav')); }
    $('.palVista', S()).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.v) { Cassa.vistaPalm({ tav: b.dataset.v }); return disegna(); } var g = Number(b.dataset.g); if (mappa) { var z = Math.max(1, Math.min(5, Cassa.vistaPalm().zoom * (g > 0 ? 1.3 : 1 / 1.3))); Cassa.vistaPalm({ zoom: z }); misuraMappa(z); } else Cassa.vistaPalm({ col: Math.max(2, Math.min(6, Cassa.vistaPalm().col - g)) }); };
    $('#app').classList.toggle('scegliT', !!scelta); if (era) { $('#palTav').scrollTop = su; $('#palTav').scrollLeft = giu; } if ($('#sAnnulla')) $('#sAnnulla').onclick = chiudi; $('.sezioni', S()).onclick = function (e) { var b = e.target.closest('[data-s]'); if (b) { salaId = b.dataset.s; salvaLocale('renko_sala', salaId); disegna(); } };
    $('#palTav').onclick = function (e) { var b = e.target.closest('[data-t]'); if (b) tocca(b); }; $('#palTav').oncontextmenu = function (e) { e.preventDefault(); var b = e.target.closest('[data-t]'), t = b && uno(b.dataset.t); if (t && !scelta && !$('.velo')) Cassa.menuTavolo(t, contoDi(t)); };
  }
  function legenda() { return '<p class="legenda">' + [['libero', 'Libero'], ['occupato', 'Occupato'], ['inUso', 'In lavorazione'], ['legato', 'Collegati'], ['conto', 'Conto chiesto'], ['prenotato', 'Prenotato']].map(function (x) { return '<span><i class="' + x[0] + '"></i>' + x[1] + '</span>'; }).join('') + '</p>'; }

  /* ---- vista a mappa del palmare: la piantina ritagliata sui tavoli, si allarga coi tasti o con due dita */
  function riquadro(l) { var a = { x: 1e4, y: 1e4, x1: 0, y1: 0 }; l.forEach(function (t) { a.x = Math.min(a.x, t.x); a.y = Math.min(a.y, t.y); a.x1 = Math.max(a.x1, t.x + t.l); a.y1 = Math.max(a.y1, t.y + t.a); }); return l.length ? a : { x: 0, y: 0, x1: L, y1: A }; }
  function misuraMappa(z, cx, cy) {
    var p = $('#palTav'), f = $('#foglio'), s = $('#palSpazio'); if (!p || !f || !s) return; var r = riquadro(qui()), M = 12, w = r.x1 - r.x, h = r.y1 - r.y, prima = scala, W = p.clientWidth - 2 * M;
    if (cx === undefined) { cx = p.clientWidth / 2; cy = p.clientHeight / 2; } var px = (p.scrollLeft + cx - M) / prima, py = (p.scrollTop + cy - M) / prima; scala = W / w * z;
    s.style.width = w * scala + 2 * M + 'px'; s.style.height = h * scala + 2 * M + 8 + 'px'; f.style.transform = 'scale(' + scala + ')'; f.style.left = M - r.x * scala + 'px'; f.style.top = M - r.y * scala + 'px';
    f.style.setProperty('--fb', Math.max(13, Math.min(24, 34 * scala)) / scala + 'px'); f.style.setProperty('--fs', Math.max(10.5, Math.min(14, 17 * scala)) / scala + 'px'); f.classList.toggle('stretta', scala < 0.72); p.scrollLeft = px * scala + M - cx; p.scrollTop = py * scala + M - cy;
  }
  function pizzica(p) {
    var d0 = 0, z0 = 1; function dist(e) { return Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }
    p.addEventListener('touchstart', function (e) { if (e.touches.length === 2) { d0 = dist(e); z0 = Cassa.vistaPalm().zoom; } }, { passive: true });
    p.addEventListener('touchmove', function (e) { if (e.touches.length !== 2 || !d0) return; e.preventDefault(); var q = p.getBoundingClientRect(), z = Math.max(1, Math.min(5, z0 * dist(e) / d0)); Cassa.vistaPalm({ zoom: z }); misuraMappa(z, (e.touches[0].clientX + e.touches[1].clientX) / 2 - q.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - q.top); }, { passive: false });
    p.addEventListener('touchend', function (e) { if (e.touches.length < 2) d0 = 0; });
  }
  function disegna() {
    if (Cassa.palmare) return disPalmare();
    var puo = Cassa.puo('archivi', false) && !Rete.giu(), l = qui(), occ = veri(tavoli).filter(contoDi).length, tot = conti.reduce(function (t, c) { return t + Number(c.totale); }, 0), cop = conti.reduce(function (t, c) { return t + c.coperti; }, 0);
    if (!sale.length) { S().innerHTML = '<div class="scheda accesso"><h2>Crea la prima sala</h2><p>' + (puo ? 'Dai un nome alla sala, per esempio “Interna” o “Dehors”. Poi metti i tavoli al loro posto.' : 'Non ci sono ancora sale. Le crea chi può modificare gli archivi.') + '</p>' + (puo ? '<button class="btn" id="sNuova">Crea sala</button> ' : '') + '<button class="btn chiaro" id="sBanco">Vai al banco</button></div>'; if (puo) $('#sNuova').onclick = nuovaSala; $('#sBanco').onclick = chiudi; return; }
    var porta = Cassa.contoAperto();
    S().innerHTML = '<div class="salaTesta"><div class="sezioni" role="tablist">' + sale.map(function (x) { var n = veri(tavoli).filter(function (t) { return t.sala_id === x.id && contoDi(t); }).length; return '<button role="tab" data-s="' + x.id + '" aria-selected="' + (x.id === salaId) + '">' + esc(x.nome) + (n && !modifica ? '<i>' + n + '</i>' : '') + '</button>'; }).join('') + (modifica ? '<button data-piu="1">+ Sala</button>' : '') + '</div>' +
      (modifica ? '<span class="nota">Trascina i tavoli. Tocca un tavolo per cambiarlo.</span><button class="btn verde" id="sFine">Fine</button>' : scelta ? '<b class="sceltaT">' + esc(scelta.titolo) + '</b><button class="btn chiaro" id="sAnnulla">Annulla</button>' :
        '<span class="salaNumeri"><span><b>' + occ + '</b> di ' + veri(tavoli).length + ' occupati</span><span><b>' + cop + '</b> coperti</span><span><b>' + eur(tot) + '</b> da incassare</span></span>' + (puo ? '<button class="btn chiaro" id="sMod">Modifica sala</button>' : '') + '<button class="btn" id="sBanco">Banco</button>') + '</div>' +
      (porta && !scelta && !modifica ? '<p class="prova">Hai un conto aperto al banco: tocca il tavolo su cui metterlo, oppure premi Banco per tornarci.</p>' : '') +
      '<div class="salaCorpo"><div class="piantina' + (modifica ? ' inModifica' : '') + '" id="pianta">' + (l.length ? '' : '<p class="vuoto">' + (modifica ? 'Aggiungi il primo tavolo dal riquadro a destra.' : 'Questa sala non ha ancora tavoli.' + (puo ? ' Premi “Modifica sala” per metterli.' : '')) + '</p>') + '<div id="foglio">' + l.map(tavolo).join('') + '</div></div>' + (modifica ? '<aside class="pannello" id="pann"></aside>' : '') + '</div>' + (modifica ? '' : legenda());
    misura();
    $('.sezioni', S()).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.piu) return nuovaSala(); salaId = b.dataset.s; sel = null; salvaLocale('renko_sala', salaId); disegna(); };
    if ($('#sFine')) $('#sFine').onclick = function () { modifica = false; sel = null; mostra(); }; if ($('#sAnnulla')) $('#sAnnulla').onclick = chiudi; if ($('#sBanco')) $('#sBanco').onclick = chiudi; if ($('#sMod')) $('#sMod').onclick = function () { modifica = true; sel = null; disegna(); };
    if (modifica) { pannello(); $('#foglio').onpointerdown = afferra; } else $('#foglio').onclick = function (e) { var b = e.target.closest('[data-t]'); if (b) tocca(b); };
  }
  function tavolo(t) {
    var c = contoDi(t), cl = 'tavolo ' + t.forma, dentro = '<b>' + esc(t.nome) + '</b>', eti = t.nome;
    if (t.forma === 'arredo') return '<div class="' + cl + (sel === t.id ? ' scelto' : '') + '" data-t="' + t.id + '" style="' + posto(t) + '">' + dentro + (modifica ? '<i class="maniglia"></i>' : '') + '</div>';
    if (c && !modifica) {
      var att = (c.dati.righe || []).some(Cassa.sospesa), uso = inUso(c), di = uso && (c.da_dispositivo || (Lan.uno(c.dispositivo) || {}).nome || c.dispositivo_nome || 'altro dispositivo');
      var lk = c.tavolo_id !== t.id, tr = c.dati.turno || 1; cl += c.preconto_il ? ' conto' : ' occupato'; if (lk || (c.dati.collegati || []).length) { cl += ' legato'; if (!lk) dentro = '<b>' + esc([t.nome].concat(c.dati.collegati.map(Cassa.nomeDi).filter(Boolean)).join('+')) + '</b>'; } if (uso) cl += ' inUso'; dentro += lk ? '<small>con il ' + esc(Cassa.nomeDi(c.tavolo_id)) + '</small>' : '<strong>' + eur(c.totale) + '</strong><small>' + (c.preconto_il ? 'conto ' : tr > 1 || (c.dati.righe || []).some(function (r) { return r.t > 1; }) ? 'T' + tr + ' ' : '') + (c.coperti ? c.coperti + ' cop. ' : '') + Cassa.daQuanto(c.aperto_il) + '</small>' + (att ? '<i class="attesa" title="Prodotti da inviare"></i>' : '') + (uso ? '<em>' + esc(di) + '</em>' : ''); eti = 'Tavolo ' + t.nome + (c.preconto_il ? ', conto chiesto, ' : ', occupato, ') + eur(c.totale) + (uso ? ', in lavorazione su ' + di : '') + (lk ? ', collegato al ' + Cassa.nomeDi(c.tavolo_id) : '');
    } else { var pr = !modifica && t.prenotato; cl += pr ? ' libero prenotato' : ' libero'; dentro += pr ? '<small>' + esc(pr.ora) + '</small><small>' + esc(pr.nome) + '</small>' : '<small>' + (t.posti ? t.posti + ' posti' : '') + '</small>'; if (!modifica) eti = 'Tavolo ' + t.nome + ', libero'; }
    if (scelta && t.id === scelta.escluso) cl += ' escluso'; if (sel === t.id) cl += ' scelto';
    return '<button type="button" class="' + cl + '" data-t="' + t.id + '" aria-label="' + esc(eti) + '" style="' + posto(t) + '">' + dentro + (modifica ? '<i class="maniglia"></i>' : '') + '</button>';
  }
  function posto(t) { return 'left:' + t.x + 'px;top:' + t.y + 'px;width:' + t.l + 'px;height:' + t.a + 'px'; }
  function misura() { var p = $('#pianta'), f = $('#foglio'); if (!p || !f) return; var w = p.clientWidth - 20, h = p.clientHeight - 20; scala = Math.max(0.3, Math.min(w / L, h > 200 ? h / A : 9)); f.style.transform = 'scale(' + scala + ')'; f.style.left = Math.max(10, (p.clientWidth - L * scala) / 2) + 'px'; p.style.minHeight = A * scala + 20 + 'px'; }
  window.addEventListener('resize', function () { if (aperta()) { misura(); if (Cassa.palmare) misuraMappa(Cassa.vistaPalm().zoom); } });

  function tocca(b) {
    var t = tavoli.filter(function (x) { return x.id === b.dataset.t; })[0], c = t && contoDi(t); if (!t || t.forma === 'arredo') return;
    if (scelta) { if (t.id === scelta.escluso) return; var s = scelta; return conBlocco(b, async function () { if (await s.poi(t, c) !== false) chiudi(); }); }
    if (!Cassa.contoAperto() && (!Cassa.palmare || !c && t.prenotato)) return Cassa.menuTavolo(t, c);      // sul palmare si entra subito nel tavolo
    conBlocco(b, async function () {
      var n = null; if (!c) { n = await Cassa.chiediCoperti('Quanti sono al tavolo ' + t.nome + '?', 0); if (!n) return; }
      if (await Cassa.apriTavolo(t, n, c)) chiudi();
    });
  }

  /* ---- modifica della piantina */
  function nuovaSala() { finestra('Nuova sala', campo('Nome', 'nome', '', 'maxlength="30" placeholder="Per esempio: Interna"'), [{ t: 'Annulla' }, { t: 'Crea sala', c: '', f: async function (v) { var n = val(v, 'nome').trim(); if (!n) { avviso('Scrivi il nome della sala.', 'errore'); return false; } var r = await ok(sb.from('sale').insert({ nome: n, ordine: sale.length }).select().single()); salaId = r.id; salvaLocale('renko_sala', salaId); modifica = true; sel = null; await carica(); } }]); }
  function uno(id) { return tavoli.filter(function (t) { return t.id === id; })[0]; }
  async function scrivi(t, d) { for (var k in d) t[k] = d[k]; try { await ok(sb.from('tavoli').update(d).eq('id', t.id)); } catch (e) { avviso(traduci(e), 'errore'); await carica(); } }
  function prossimo() { var m = 0; veri(tavoli).forEach(function (t) { var n = /^\d+$/.test(t.nome) ? Number(t.nome) : 0; if (n > m) m = n; }); return m; }
  /* Primo posto libero, scorrendo la sala per righe */
  function libero(l, a, altri) { for (var y = 20; y + a <= A; y += 20) for (var x = 20; x + l <= L; x += 20) if (!altri.some(function (t) { return x < t.x + t.l + 20 && x + l + 20 > t.x && y < t.y + t.a + 20 && y + a + 20 > t.y; })) return { x: x, y: y }; return { x: 20, y: 20 }; }
  async function aggiungi(n, base) {
    var l = [], altri = qui().slice(), m = prossimo(); base = base || { forma: 'quadrato', posti: 4, l: 110, a: 110 };
    for (var i = 0; i < n; i++) { var p = libero(base.l, base.a, altri), t = { sala_id: salaId, nome: base.nome || String(m + 1 + i), forma: base.forma, posti: base.posti, x: p.x, y: p.y, l: base.l, a: base.a, ordine: tavoli.length + i }; l.push(t); altri.push(t); }
    var r = await ok(sb.from('tavoli').insert(l).select()); sel = r.length === 1 ? r[0].id : null; await carica();
  }
  function pannello() {
    var p = $('#pann'), t = sel && uno(sel), s = sale.filter(function (x) { return x.id === salaId; })[0], ar = t && t.forma === 'arredo';
    if (t) {
      p.innerHTML = '<h3>' + (ar ? 'Elemento' : 'Tavolo') + '</h3>' + campo(ar ? 'Scritta' : 'Numero o nome', 'nome', t.nome, 'maxlength="20"') + (ar ? '' : campo('Posti', 'posti', t.posti, 'type="number" min="0" max="99" inputmode="numeric"') + '<label>Forma</label><div class="segmenti" id="tForma">' + [['quadrato', 'Squadrato'], ['tondo', 'Tondo']].map(function (f) { return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (t.forma === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>') +
        '<label>Dimensione</label><div class="passi"><span>Larghezza</span><button type="button" data-l="-10" aria-label="Più stretto">−</button><button type="button" data-l="10" aria-label="Più largo">+</button><span>Altezza</span><button type="button" data-a="-10" aria-label="Più basso">−</button><button type="button" data-a="10" aria-label="Più alto">+</button></div>' +
        '<button class="btn chiaro largo" id="tDup">Duplica</button><button class="btn rosso largo" id="tEli">Elimina</button><button class="testo" id="tOk">Aggiungi altri elementi</button>';
      $('[name=nome]', p).onchange = function () { var n = this.value.trim(); if (!n) { this.value = t.nome; return; } scrivi(t, { nome: n }).then(ridisegna); };
      if (!ar) { $('[name=posti]', p).onchange = function () { var n = Math.max(0, Math.min(99, Math.round(Number(this.value)) || 0)); this.value = n; scrivi(t, { posti: n }).then(ridisegna); }; $('#tForma').onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) { var d = { forma: b.dataset.f }; if (d.forma === 'tondo') d.l = d.a = Math.max(t.l, t.a); scrivi(t, limiti(t, d)).then(ridisegna); ridisegna(); pannello(); } }; }
      $('.passi', p).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var d = {}; if (b.dataset.l) d.l = t.l + Number(b.dataset.l); else d.a = t.a + Number(b.dataset.a); scrivi(t, limiti(t, d)); ridisegna(); };
      $('#tDup').onclick = function () { conBlocco(this, function () { return aggiungi(1, { forma: t.forma, posti: t.posti, l: t.l, a: t.a, nome: ar ? t.nome : null }); }); };
      $('#tEli').onclick = function () { conBlocco(this, async function () { if (!ar && !await chiedi('Eliminare il tavolo ' + t.nome + '?', 'Sparisce dalla piantina. I conti già fatti restano nelle statistiche.', 'Elimina', true)) return; await ok(sb.from('tavoli').delete().eq('id', t.id)); sel = null; await carica(); }); }; $('#tOk').onclick = function () { sel = null; ridisegna(); pannello(); };
      return;
    }
    var i = Cassa.imp();
    p.innerHTML = '<h3>Aggiungi</h3><button class="btn largo" id="aT">Tavolo</button><button class="btn chiaro largo" id="aN">Più tavoli insieme</button><button class="btn chiaro largo" id="aA">Bancone, porta, muro…</button><h3>Sala</h3>' + campo('Nome', 'sala', s.nome, 'maxlength="30"') + '<button class="btn chiaro largo" id="aE">Elimina sala</button><h3>Regole</h3>' +
      '<p class="nota">' + (function (l) { return l.length ? 'Coperti automatici: <b>' + l.map(function (x) { return esc(x.nome); }).join(', ') + '</b>.' : 'Nessun coperto automatico.'; })(Cassa.prodotti().filter(function (x) { return x.coperto; })) + ' Si scelgono in Archivi, dentro il prodotto.</p>' + spunta('All’avvio apri la sala', 'apri', i.apri_sala);
    $('#aT').onclick = function () { conBlocco(this, function () { return aggiungi(1); }); };
    $('#aN').onclick = function () { finestra('Aggiungi più tavoli', '<div class="due">' + campo('Quanti', 'n', 10, 'type="number" min="1" max="60" inputmode="numeric"') + campo('Posti per tavolo', 'p', 4, 'type="number" min="0" max="99" inputmode="numeric"') + '</div>' + scelta1('Forma', 'f', 'quadrato', [['quadrato', 'Squadrato'], ['tondo', 'Tondo']]), [{ t: 'Annulla' }, { t: 'Aggiungi', c: '', f: async function (v) { var n = Number(val(v, 'n')), k = Number(val(v, 'p')); if (!(n >= 1 && n <= 60 && n % 1 === 0 && k >= 0 && k <= 99 && k % 1 === 0)) { avviso('Controlla i numeri: al massimo 60 tavoli per volta.', 'errore'); return false; } var d = n + qui().length > 28 ? 70 : n + qui().length > 15 ? 90 : 110; await aggiungi(n, { forma: val(v, 'f'), posti: k, l: d, a: d }); } }]); };
    $('#aA').onclick = function () { finestra('Aggiungi un elemento', '<p>Serve solo a orientarsi: non si può aprire.</p>' + campo('Scritta', 'nome', 'Bancone', 'maxlength="20"'), [{ t: 'Annulla' }, { t: 'Aggiungi', c: '', f: async function (v) { await aggiungi(1, { forma: 'arredo', posti: 0, l: 240, a: 50, nome: val(v, 'nome').trim() || 'Bancone' }); } }]); };
    $('[name=sala]', p).onchange = function () { var n = this.value.trim(); if (!n) { this.value = s.nome; return; } conBlocco(null, async function () { await ok(sb.from('sale').update({ nome: n }).eq('id', s.id)); await carica(); }); };
    $('#aE').onclick = function () { conBlocco(this, async function () { if (qui().some(contoDi)) throw new Error('In questa sala ci sono tavoli aperti: prima chiudili.'); if (!await chiedi('Eliminare la sala “' + s.nome + '”?', 'Vengono eliminati anche i suoi tavoli.', 'Elimina', true)) return; await ok(sb.from('sale').delete().eq('id', s.id)); salaId = null; await carica(); }); };
    $('[name=apri]', p).onchange = function () { conBlocco(null, async function () { await rpc('sala_impostazioni', { p_coperto: null, p_apri: flag(p, 'apri') }); await Cassa.ricarica(); avviso('Regole salvate'); }); };
  }
  function scelta1(a, b, c, d) { return window.scelta(a, b, c, d); }   // "scelta" qui dentro e' lo stato della sala
  function limiti(t, d) { var l = Math.max(40, Math.min(L, d.l || t.l)), a = Math.max(d.forma === 'arredo' || t.forma === 'arredo' ? 20 : 40, Math.min(A, d.a || t.a)); d.l = l; d.a = a; d.x = Math.max(0, Math.min(L - l, d.x === undefined ? t.x : d.x)); d.y = Math.max(0, Math.min(A - a, d.y === undefined ? t.y : d.y)); return d; }
  function ridisegna() { if (!modifica || !$('#foglio')) return; $('#foglio').innerHTML = qui().map(tavolo).join(''); }
  function afferra(e) {
    var el = e.target.closest('[data-t]'); if (!el) { if (sel) { sel = null; ridisegna(); pannello(); } return; } e.preventDefault();
    var t = uno(el.dataset.t), ridim = e.target.className === 'maniglia', x0 = e.clientX, y0 = e.clientY, o = { x: t.x, y: t.y, l: t.l, a: t.a }, mosso = false; if (sel !== t.id) { sel = t.id; $$('.tavolo', S()).forEach(function (n) { n.classList.toggle('scelto', n === el); }); pannello(); } el.classList.add('preso');
    function griglia(n) { return Math.round(n / 10) * 10; }
    function muovi(m) { var dx = (m.clientX - x0) / scala, dy = (m.clientY - y0) / scala; if (!mosso && Math.abs(dx) + Math.abs(dy) < 5) return; mosso = true; var d = ridim ? { l: griglia(o.l + dx), a: griglia(o.a + dy) } : { x: griglia(o.x + dx), y: griglia(o.y + dy) }; if (ridim && t.forma === 'tondo') d.l = d.a = Math.max(d.l, d.a); d = limiti(o.l && { x: o.x, y: o.y, l: o.l, a: o.a, forma: t.forma }, d); for (var k in d) t[k] = d[k]; el.style.cssText = posto(t); }
    function lascia() { document.removeEventListener('pointermove', muovi); document.removeEventListener('pointerup', lascia); document.removeEventListener('pointercancel', lascia); el.classList.remove('preso'); if (mosso) scrivi(t, { x: t.x, y: t.y, l: t.l, a: t.a }); }
    document.addEventListener('pointermove', muovi); document.addEventListener('pointerup', lascia); document.addEventListener('pointercancel', lascia);
  }
  return { fotografa: fotografa, apri: apri, chiudi: chiudi, scegli: scegli, ci: ci, aperta: aperta };
})();
