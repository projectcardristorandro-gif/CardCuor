/* Stili della cassa: un tema decide forma, ombre, sfumature e colori di fondo; angoli, ombre, sfumature, spazio e tavolozza si possono cambiare a parte.
   Tutto sta nel layout, quindi si salva con Modifica layout e vale per tutte le casse. Le regole sono in fondo a style.css. */
var Temi = (function () {
  var ELENCO = [['liquid', 'Liquid Glass', 'Chiari'], ['vetro', 'Vetro'], ['cristallo', 'Cristallo'], ['nuvola', 'Nuvola'], ['alba', 'Alba'], ['riva', 'Riva'], ['menta', 'Menta'], ['lavanda', 'Lavanda'], ['caramella', 'Caramella'], ['classico', 'Classico'], ['opbianco', 'Bianco ghiaccio', 'OnePlus 12'], ['opnero', 'Nero sfumato'], ['opverde', 'Smeraldo'], ['rzgrigio', 'Ematite', 'Motorola razr, Android 16'], ['rzviola', 'Viola ghiaccio'], ['rzfucsia', 'Cabaret'], ['rzverde', 'Verde brillante']];
  var TAVOLOZZE = [['', 'I miei', []], ['caramelle', 'Caramelle', ['#f7a1b5', '#f9c08a', '#f3dc7c', '#a5dba6', '#8fd6d9', '#9cc0f5', '#c4aef2', '#f0a8dc']], ['prato', 'Prato', ['#a8dc9a', '#d3e08a', '#f3dd86', '#8fdcc0', '#9ad6ea', '#f7b9a5', '#c9e5a0', '#b8c8f2']], ['mare', 'Mare', ['#8fd0f2', '#8fdedd', '#a3b9f5', '#9fe3c4', '#b7dcf7', '#bdb5f3', '#86c9e8', '#a9e6e6']], ['tramonto', 'Tramonto', ['#f9b49a', '#f7a8bd', '#f8cf8d', '#d9b0ee', '#f5a6d3', '#f6de94', '#b9b3f4', '#f9bfae']], ['lilla', 'Lilla', ['#c7b3f3', '#e3b0ec', '#b1b8f6', '#f2b3d9', '#a9cdf6', '#d3c0f6', '#f0c0e4', '#b5d9f2']], ['pantone', 'Accesi', ['#e0457b', '#2f9e6e', '#8a7bd8', '#e8a13a', '#3b82c4', '#d9573f', '#5bb5a2', '#b65fc0']], ['grigi', 'Grigi', ['#3a3d43', '#5a5f67', '#7b818a', '#9aa0a8', '#b7bcc3', '#d2d6db', '#6c727c', '#8a929c']], ['locale', 'Colore del locale', []]];
  function pezzi(c) { var n = parseInt(String(c).slice(1), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function esa(a) { return '#' + a.map(function (x) { return ('0' + Math.max(0, Math.min(255, Math.round(x))).toString(16)).slice(-2); }).join(''); }
  function schiara(c, q) { return esa(pezzi(c).map(function (x) { return x + (255 - x) * q; })); }
  function scura(c, q) { return esa(pezzi(c).map(function (x) { return x * (1 - q); })); }
  function luce(c) { var p = pezzi(c); return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]; }
  /* I colori di un tasto: il tema sceglie quali usare. suo = colore della scritta scelto a mano */
  function hsl(h, s, l) { h = (h % 360 + 360) % 360; var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = l - c / 2, t = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return esa(t.map(function (v) { return (v + m) * 255; })); }
  function tono(k) { var p = pezzi(k).map(function (x) { return x / 255; }), M = Math.max(p[0], p[1], p[2]), m = Math.min(p[0], p[1], p[2]), d = M - m, l = (M + m) / 2, h = !d ? 0 : M === p[0] ? (p[1] - p[2]) / d % 6 : M === p[1] ? (p[2] - p[0]) / d + 2 : (p[0] - p[1]) / d + 4; return { h: (h * 60 + 360) % 360, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l: l, d: d }; }
  /* Qualunque colore di partenza diventa chiaro e morbido: il nero va sul celeste, il rosso sul corallo, il bordo' sul rosa, il marrone sull'albicocca */
  function dolci(k) {
    var t = tono(k), h = t.h, s = 0.78, l; if (t.d < 0.12) { h = 210; s = t.l > 0.93 ? 0.35 : 0.42; } else if (h >= 345 || h < 12) h = 9; else if (h >= 12 && h < 42 && t.l < 0.45) h = 30;
    var gri = t.d < 0.075 && t.l <= 0.93; if (gri) { h = 218; s = 0.12; } /* i grigi veri restano grigi */
    l = gri ? 0.68 + t.l * 0.22 : t.d < 0.12 && t.l > 0.93 ? 0.95 : 0.79 + Math.max(-0.02, Math.min(0.05, (t.l - 0.5) * 0.12)); return { a: hsl(h, s, Math.min(0.97, l + 0.09)), b: hsl(h, s, l), v: hsl(h, gri ? 0.12 : 0.62, l > 0.94 ? 0.8 : 0.66), i: h < 60 || h > 300 ? hsl(218, 0.36, 0.27) : hsl(h, 0.5, 0.25), h: h };
  }
  /* Il colore del locale, ma non cupo: resta leggibile con il bianco sopra */
  function marca(k) { var t = tono(k); return hsl(t.d < 0.08 ? 210 : t.h, 0.52, t.h > 40 && t.h < 190 && t.d >= 0.08 ? 0.34 : 0.45); }
  function vicini(a, b) { return rapporto(a, b) < 4; }
  function rapporto(a, b) { function L(c) { var p = pezzi(c).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; } var x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* Il colore pieno piu' chiaro su cui il bianco si legge ancora bene */
  function pieno(k) { var t = tono(k), g = t.d < 0.12, h = g ? 215 : t.h >= 345 || t.h < 12 ? 10 : t.h, l = 0.66, c; do { c = hsl(h, g ? 0.14 : 0.60, l); l -= 0.02; } while (rapporto('#ffffff', c) < 3.8 && l > 0.2); return c; }
  function vari(k, suo) {
    k = /^#[0-9a-f]{6}$/i.test(k) ? k : '#4b5a60'; 
    var d = dolci(k), q = pezzi(d.v).join(',');
    return '--c:' + k + ';--tx:' + (suo || testoSu(k)) + ';--bordo:' + scura(k, 0.32) + ';--d1:' + d.a + ';--d2:' + d.b + ';--dv:' + d.v + ';--dr:' + q + ';--di:' + (suo && !vicini(suo, d.b) ? suo : d.i) + ';--ds:' + pieno(k) + ';';
  }
  function valido(t) { return ELENCO.some(function (x) { return x[0] === t; }) ? t : 'vetro'; }
  function spazio(l) { return l.spazio === undefined || l.spazio === null || isNaN(l.spazio) ? 4 : Number(l.spazio); }
  function applica(l) {
    var h = document.documentElement, t = valido(l.tema); h.className = h.className.split(/\s+/).filter(function (c) { return !/^(t|an|om|sf)-/.test(c) && c !== 'dolce'; }).join(' ');
    h.classList.add('t-' + t); if (t !== 'classico') h.classList.add('dolce'); [['an', l.angoli], ['om', l.ombre], ['sf', l.sfum]].forEach(function (x) { if (x[1] && x[1] !== 'tema') h.classList.add(x[0] + '-' + x[1]); }); h.style.setProperty('--g', spazio(l) + 'px');
  }
  /* Distanza vera tra un tasto e l'altro: in verticale conta anche lo spessore */
  function passo() { var s = getComputedStyle(document.documentElement), g = parseFloat(s.getPropertyValue('--g')), p = parseFloat(s.getPropertyValue('--sp')); if (isNaN(g)) g = 4; return { x: g, y: g + (isNaN(p) ? 0 : p) }; }
  /* Con una tavolozza le categorie prendono i colori in fila; le sottocategorie sono sfumature della loro */
  function tinta(c, l, lay) {
    if (!lay.tavolozza) return c.colore; var v = TAVOLOZZE.filter(function (x) { return x[0] === lay.tavolozza; })[0]; if (!v) return c.colore; var su = c.padre_id || c.id, i = Math.max(0, l.filter(function (x) { return !x.padre_id; }).map(function (x) { return x.id; }).indexOf(su)), marca = getComputedStyle(document.documentElement).getPropertyValue('--marca').trim();
    var k = v[2].length ? v[2][i % v[2].length] : /^#[0-9a-f]{6}$/i.test(marca) ? marca : '#0f4c5c'; if (!c.padre_id) return k; var j = Math.max(0, figlie(su, l).map(function (x) { return x.id; }).indexOf(c.id)) % 4; return j ? (luce(k) > 150 ? scura(k, j * 0.07) : schiara(k, j * 0.09)) : k;
  }
  function galleria(t) {
    t = valido(t); return '<div class="stili" data-seg="tema">' + ELENCO.map(function (x) { return (x[2] ? '<h4>' + x[2] + '</h4>' : '') + '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (x[0] === t) + '"><span class="ante t-' + x[0] + '">' + ['#f2938c', '#f0b45c', '#62c39a', '#6aa6ee'].map(function (k) { return '<i class="ts" style="' + vari(k) + '">Aa</i>'; }).join('') + '</span><b>' + x[1] + '</b></button>'; }).join('') + '</div>';
  }
  function tavolozze(t) {
    return '<div class="stili tavole" data-seg="tavolozza">' + TAVOLOZZE.map(function (x) { return '<button type="button" data-v="' + (x[0] || 'miei') + '" aria-pressed="' + ((t || '') === x[0]) + '"><span class="campione">' + (x[2].length ? x[2].slice(0, 6).map(function (k) { return '<i style="background:' + k + '"></i>'; }).join('') : '<i style="background:' + (x[0] ? 'var(--marca)' : 'linear-gradient(90deg,#f7a8b4,#f8d58c,#9fe0c0,#a4c8f7)') + '"></i>') + '</span><b>' + x[1] + '</b></button>'; }).join('') + '</div>';
  }
  return { vari: vari, marca: marca, applica: applica, passo: passo, spazio: spazio, tinta: tinta, galleria: galleria, tavolozze: tavolozze, ELENCO: ELENCO };
})();
