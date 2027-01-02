/* Le barre tra le colonne della vendita: si trascinano per allargare categorie, conto e tastiera. Ogni dispositivo ricorda le sue (gli schermi sono diversi); due tocchi rimettono la misura di partenza. */
var Barre = (function () {
  var K = 'renko_barre', CHI = { cat: 'brCat', conto: 'brConto', tast: 'brTast' }, VAR = { cat: '--cat-u', conto: '--conto-u', tn: '--tn-u', tast: '--tk-u' }, ultimo = 0, chi = '';
  function base() { return Math.max(44, Math.min(66, window.innerHeight * 0.066)); }
  function lette() { try { return JSON.parse(leggiLocale(K)) || {}; } catch (e) { return {}; } }
  function largo(q) { var e = $(q); return e ? e.getBoundingClientRect() : { width: 0, height: 0 }; }
  function tra(v, a, b) { return Math.round(Math.max(a, Math.min(Math.max(a, b), v))); }
  /* Le misure non possono mai far sparire una zona, neanche passando a uno schermo piu' piccolo */
  function applica(m) {
    var a = $('#app'); if (!a) return; m = m || lette(); var W = window.innerWidth, H = window.innerHeight, sopra = a.classList.contains('cat-su') || a.classList.contains('cat-giu'), deC = W > 1000 ? 360 : 300;
    function metti(n, v) { if (v) a.style.setProperty(n, v + 'px'); else a.style.removeProperty(n); }
    var mezzo = W > 1000 ? 400 : 330, conto = m.conto ? tra(m.conto, 285, Math.min(W * 0.55, W - mezzo - (sopra ? 0 : m.cat ? 80 : largo('#cat').width || 158))) : 0, cat = m.cat && !sopra ? tra(m.cat, 80, W - (conto || deC) - mezzo) : 0, tk = m.tast ? tra(m.tast, 32, (H - 320) / 4) : 0; metti('--conto-u', conto); metti('--cat-u', cat);
    metti('--tk-u', tk); metti('--tks-u', tk && tra(54 * tk / base(), 36, 110));  var tn = m.tn ? tra(m.tn, 200, W - (conto || deC) - (sopra ? 0 : cat || largo('#cat').width) - 200) : 0; metti('--tn-u', tn); metti('--tks-s', tk && Math.min(54, tra(54 * tk / base(), 36, 110))); a.classList.toggle('barreMie', !!(m.tast || m.tn || m.conto || m.cat)); metti('--tkf-u', (tk || tn) && tra(Math.min((tk || base()) * 0.5, (tn || Math.max(228, tk * 4.3 + 21)) * 0.13), 16, 44));
  }
  function ridisegna() { if (!$('#app').classList.contains('modificaLayout')) Cassa.misure(); }
  function togli(n) { var m = lette(); if (n) delete m[n]; else m = {}; salvaLocale(K, JSON.stringify(m)); applica(m); ridisegna(); }
  function prepara() {
    var a = $('#app'); if ($('#brCat')) return; Object.keys(CHI).forEach(function (k) { var b = document.createElement('div'); b.className = 'br' + (k === 'tast' ? ' oriz' : ''); b.id = CHI[k]; b.dataset.br = k; a.appendChild(b); });
    applica(); a.addEventListener('pointerdown', prendi);
  }
  function prendi(e) {
    var b = e.target.closest ? e.target.closest('[data-br]') : null; if (!b || e.button) return; e.preventDefault(); e.stopPropagation();
    var k = b.dataset.br, ora = Date.now(); if (chi === k && ora - ultimo < 380) { ultimo = 0; togli(k); avviso('Misura di partenza'); return; } ultimo = ora; chi = k;
    var m = lette(), x0 = e.clientX, y0 = e.clientY, destra = $('#app').classList.contains('cat-dx'), da = k === 'cat' ? largo('#cat').width : k === 'conto' ? largo('#app>.conto').width : k === 'tn' ? largo('.tkT').width : largo('.tkT button').height, mosso = false, attesa = 0;
    b.classList.add('presa');
    function muovi(ev) {
      if (ev.pointerId !== e.pointerId) return; var dx = ev.clientX - x0, dy = ev.clientY - y0; if (!mosso && Math.abs(dx) + Math.abs(dy) < 4) return; mosso = true;
      m[k] = Math.max(1, k === 'cat' ? da + (destra ? -dx : dx) : k === 'conto' ? da - dx : k === 'tn' ? da + ($('#tast').classList.contains('dx') ? -dx : dx) : da - dy / 4); if (!attesa) attesa = requestAnimationFrame(function () { attesa = 0; applica(m); });
    }
    function fine(ev) {
      if (ev.pointerId !== e.pointerId) return; document.removeEventListener('pointermove', muovi); document.removeEventListener('pointerup', fine); document.removeEventListener('pointercancel', fine); b.classList.remove('presa'); if (!mosso) return; ultimo = 0; if (attesa) cancelAnimationFrame(attesa); applica(m);
      m[k] = parseFloat($('#app').style.getPropertyValue(VAR[k])) || m[k]; salvaLocale(K, JSON.stringify(m)); ridisegna(); /* si ricorda la misura vera, dopo i limiti */
    }
    document.addEventListener('pointermove', muovi); document.addEventListener('pointerup', fine); document.addEventListener('pointercancel', fine);
  }
  window.addEventListener('resize', function () { if ($('#app') && !$('#app').hidden) applica(); });
  return { prepara: prepara, applica: applica, togli: togli };
})();
