/* Capisce un listino scritto in tanti modi: foglio Excel con qualunque intestazione, testo libero, pezzi di testo presi da un PDF o da una foto.
   Restituisce "voci": { tipo: 'p' prodotto o 'v' variante, categoria, nome, prezzo, ingredienti, barcode, iva, id, note: [] } */
var Lettore = (function () {
  function norma(s) { return String(s === undefined || s === null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function radice(s) { return norma(s).replace(/^(le|i|gli|il|lo|la|l|the|our|nostr[ei]) /, '').split(' ').map(function (p) { return p.length > 3 ? p.replace(/[aeiou]+$/, '') : p; }).join(' '); }
  function pulisci(s) { return String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u00a0]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function maiuscolo(s) { var l = s.replace(/[^A-Za-zÀ-ÿ]/g, ''); return l.length > 2 && l === l.toUpperCase(); }
  /* COCA COLA -> Coca Cola, SPAGHETTI ALLE VONGOLE -> Spaghetti alle Vongole */
  var PICCOLE = /^(di|da|in|con|su|per|tra|fra|e|ed|o|al|allo|alla|ai|agli|alle|all|del|dello|della|dei|degli|delle|dell|nel|nella|col|sul|sulla|il|lo|la|i|gli|le|un|una|a|d|l)$/;
  function bello(s) { if (!maiuscolo(s)) return s; var n = 0; return s.toLowerCase().replace(/[a-zà-ÿ]+/g, function (p, i) { n++; return n > 1 && PICCOLE.test(p) || i && /\d/.test(s.charAt(i - 1)) ? p : p.charAt(0).toUpperCase() + p.slice(1); }); }
  function prezzo(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : null; var s = String(v === undefined || v === null ? '' : v).replace(/€|euro?\b|eur\b|\s/gi, '').replace(/,-+$/, ''); if (!/^-?\d[\d.,]*$/.test(s)) return null;
    var v1 = s.lastIndexOf(','), p1 = s.lastIndexOf('.'); if (v1 >= 0 && p1 >= 0) s = v1 > p1 ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else if (v1 >= 0) s = s.replace(',', '.'); else if (/^\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', '');
    var n = Number(s); return isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
  }
  function voce(o) { return Object.assign({ tipo: 'p', categoria: '', nome: '', prezzo: null, ingredienti: '', barcode: '', iva: null, id: '', note: [] }, o); }
  /* "Vino › Rossi" e' la sottocategoria Rossi di Vino; si accetta anche scritto "Vino > Rossi" */
  function pezziCat(s) { return String(s || '').split(/\s*[›>]\s*/).map(pulisci).filter(Boolean).slice(0, 2); }
  function unisci(a, b) { a = pulisci(a); b = pulisci(b); return a && b && norma(a) !== norma(b) ? a + ' › ' + b : a || b; }
  function chiave(s) { return pezziCat(s).map(norma).join('>'); }
  function percorso(c, L) { var m = c.padre_id && L.filter(function (x) { return x.id === c.padre_id; })[0]; return (m ? m.nome + ' › ' : '') + c.nome; }
  /* Nei listini "VINI" e poi "ROSSI", "BIANCHI": titoli che da soli non dicono niente stanno sotto quello prima */
  var DENTRO = [[/^(carta dei |i |i nostri )?(vin[oi]|cantina)$/, /^(vini )?(rossi?|bianchi?|rose|rosati?|bollicine|spumanti?|champagne|prosecchi|prosecco|frizzanti|passiti)$/], [/^(le |le nostre )?birr[ae]$/, /^(birre )?((alla|in) )?(spina|bottiglia|bottiglie|lattina|artigianali|analcoliche)$/]];
  function sottoTitolo(cat, t) { var a = pezziCat(cat)[0] || ''; return DENTRO.some(function (d) { return d[0].test(norma(a)) && d[1].test(norma(t)); }) ? a + ' › ' + t : t; }
  var VARIANTI = /varian|variaz|aggiunt|supplement|ingredienti extra|^extra\b/i;

  /* ---------------------------------------------------------------- testo libero */
  /* Prezzi dentro una riga. 0,33 cl o 1,5 lt non sono prezzi; un numero intero lo e' solo con l'euro o staccato in fondo alla riga */
  function prezzi(t) {
    var o = [], m, r = /(€\s*)?(\d{1,4}(?:[.,]\d{1,2})?)(\s*(?:€|euro\b|,-))?/gi;
    while (m = r.exec(t)) {
      var i = m.index, f = i + m[0].length, dopo = t.slice(f), prima = t.slice(0, i); if (/[\d.,]$/.test(prima) || /^\d/.test(dopo)) continue; if (/^\s*(cl|l|lt|litr[oi]|ml|kg|g|gr|grammi|%|pz|pezzi|°|cm|x)\b/i.test(dopo) || /^\s*[%°]/.test(dopo)) continue;
      var dec = /[.,]\d{2}$|[.,]\d$/.test(m[2]), euro = !!(m[1] || m[3]); if (!dec && !euro && !(/(\.{2,}|\t|\s{2,}|[-–—:_])\s*$/.test(prima) && !dopo.trim())) continue; if (/[A-Za-zÀ-ÿ]$/.test(prima)) continue; o.push({ i: i, f: f, v: prezzo(m[2]) });
    } return o;
  }
  /* Errori tipici della lettura da foto: 7,O0 o l2,50 */
  function correggi(t) { return t.replace(/(^|\s|€)([\dOolI|S]{1,3})([.,])\s?([\dOolI|S]{2})(?=\s|€|$)/g, function (tutto, a, b, c, d) { if (!/\d/.test(b + d)) return tutto; function z(x) { return x.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/S/g, '5'); } return a + z(b) + c + z(d); }); }
  function smonta(r) {
    var t = correggi(String(r.t).replace(/\u00a0/g, ' ').replace(/[·•●▪◦]/g, ' ').replace(/…/g, '...')), p = prezzi(t), n = p.length ? t.slice(0, p[0].i) : t, coda = p.length ? pulisci(t.slice(p[p.length - 1].f)) : '';
    n = pulisci(n.replace(/[._\-–—:;\s€]+$/, '').replace(/\.{3,}/g, ' ').replace(/^[\s\-–—*>.]+/, '').replace(/^\d{1,3}[.)]\s+/, '')); return { nome: n, p: p.map(function (x) { return x.v; }), coda: coda, h: r.h || 0, su: maiuscolo(n), vuota: !n && !p.length };
  }
  var SCARTA = /^(men[uù]'?|listino( prezzi)?|carta|la carta|prezzi|prezzo|euro|€|pagina \d+|pag\.? ?\d+)$|www\.|https?:|@|\btel\b|\bp\.? ?iva\b|allergen|surgelat|servizio incluso|i prezzi/i;
  function descrizione(t) { return /^[a-zà-ÿ(]/.test(t) || /,/.test(t) && t.split(/\s+/).length > 1; }
  function daRighe(righe) {
    var l = righe.map(smonta), o = [], cat = '', ult = null, ultI = -9, conP = l.filter(function (x) { return x.p.length && x.nome; }), suP = conP.filter(function (x) { return x.su; }).length > conP.length / 2, hP = conP.map(function (x) { return x.h; }).sort(function (a, b) { return a - b; })[Math.floor(conP.length / 2)] || 0;
    var titoli = l.filter(function (x, i) { return !x.p.length && x.nome && !descrizione(x.nome) && x.su; }).length;
    function dopo(i) { for (i++; i < l.length; i++) if (!l[i].vuota) return l[i]; return null; }
    l.forEach(function (x, i) {
      if (x.vuota) return; var t = x.nome;
      if (x.p.length && t) { ult = voce({ categoria: cat, nome: t, prezzo: x.p[0], tipo: VARIANTI.test(cat) ? 'v' : 'p' }); if (x.p.length > 1) ult.note.push('Altri prezzi sulla riga: ' + x.p.slice(1).map(function (n) { return n.toFixed(2).replace('.', ','); }).join(' e ')); if (x.coda && !/^\W*$/.test(x.coda)) ult.ingredienti = x.coda; scomponi(ult); o.push(ult); ultI = i; return; }
      if (x.p.length) { if (ult && ult.prezzo === null) { ult.prezzo = x.p[0]; ult.note = ult.note.filter(function (n) { return n !== 'Manca il prezzo'; }); } return; }
      if (SCARTA.test(t) || t.length < 2 || !/[A-Za-zÀ-ÿ]{2}/.test(t)) return; var d = dopo(i);
      if (d && d.p.length && !d.nome) { ult = voce({ categoria: cat, nome: t, tipo: VARIANTI.test(cat) ? 'v' : 'p' }); scomponi(ult); o.push(ult); ultI = i; return; }                    // il prezzo sta da solo sulla riga dopo
      if (ult && i - ultI <= 1 && !x.su && descrizione(t)) { ult.ingredienti = pulisci((ult.ingredienti ? ult.ingredienti + ' ' : '') + t.replace(/^\(|\)$/g, '')); ultI = i; return; }
      var titolo = x.su || hP && x.h > hP * 1.18 || !(titoli > 1 && !suP) && t.split(/\s+/).length <= 5; if (titolo && t.length <= 45) { cat = sottoTitolo(cat, bello(t.replace(/^[-–—*~\s]+|[-–—*~:\s]+$/g, ''))); ult = null; return; }
      ult = voce({ categoria: cat, nome: t, note: ['Manca il prezzo'], tipo: VARIANTI.test(cat) ? 'v' : 'p' }); scomponi(ult); o.push(ult); ultI = i;
    }); return o;
  }
  /* Margherita (pomodoro, mozzarella) oppure Margherita: pomodoro, mozzarella */
  function scomponi(v) { var m = /^(.{3,}?)\s*\(([^)]{4,})\)\s*$/.exec(v.nome) || /^([^,:]{3,40}?)\s*(?::| - | – )\s*(.*,.*)$/.exec(v.nome); if (m && (/,/.test(m[2]) || /\s/.test(m[2])) && !/\d\s*(cl|lt?|ml|kg|gr?)\b/i.test(m[2])) { v.nome = pulisci(m[1]); v.ingredienti = pulisci(m[2] + (v.ingredienti ? ', ' + v.ingredienti : '')); } }

  /* ---------------------------------------------------------------- pezzi con la posizione (PDF e foto): prima le righe, poi le colonne */
  function daPezzi(pagine) {
    var tutte = []; pagine.forEach(function (pz) {
      pz = pz.filter(function (p) { return p.t && p.t.trim(); }); if (!pz.length) return; pz.sort(function (a, b) { return a.y + a.h / 2 - b.y - b.h / 2; }); var file = [], f = null;
      pz.forEach(function (p) { var c = p.y + p.h / 2; if (f && Math.abs(c - f.c) < Math.max(f.h, p.h) * 0.55) { f.p.push(p); f.c = (f.c * (f.p.length - 1) + c) / f.p.length; f.h = Math.max(f.h, p.h); } else file.push(f = { c: c, h: p.h, p: [p] }); });
      var hm = file.map(function (x) { return x.h; }).sort(function (a, b) { return a - b; })[Math.floor(file.length / 2)]; file.forEach(function (x) { x.p.sort(function (a, b) { return a.x - b.x; }); });
      function spezza(fl, inizi) {
        var o = [], s = null; fl.p.forEach(function (p) {
          var g = s ? p.x - s.x1 : 0, haP = s && prezzi(correggi(s.t)).length, num = /^[€\s]*[\dOolIS]{1,4}([.,][\dOolIS]{1,2})?[\s€]*$/.test(p.t), nuovo = !s || g > fl.h * 0.9 && haP && !num || inizi && g > fl.h * 2.5 && !num && inizi.some(function (z) { return Math.abs(z - p.x) < hm * 1.6; }) && p.x - s.x > hm * 6;
          if (nuovo) o.push(s = { x: p.x, x1: p.x + p.w, t: p.t, h: p.h, c: fl.c }); else { s.t += (g > fl.h * 1.1 ? '\t' : g > fl.h * 0.12 || /\s$/.test(s.t) ? ' ' : '') + p.t; s.x1 = Math.max(s.x1, p.x + p.w); s.h = Math.max(s.h, p.h); }
        }); return o;
      }
      var gr = []; file.forEach(function (fl) { spezza(fl).forEach(function (s) { var g = gr.filter(function (z) { return Math.abs(z.x - s.x) < hm * 1.6; })[0]; if (g) { g.n++; g.x = Math.min(g.x, s.x); } else gr.push({ x: s.x, n: 1 }); }); });
      var x0 = Math.min.apply(null, gr.map(function (g) { return g.x; })), inizi = gr.filter(function (g) { return g.n >= 3 && g.x - x0 > hm * 7; }).map(function (g) { return g.x; }).sort(function (a, b) { return a - b; }); inizi = inizi.filter(function (x, i) { return !i || x - inizi[i - 1] > hm * 7; });
      var col = [x0].concat(inizi).map(function () { return []; }); file.forEach(function (fl) { spezza(fl, inizi).forEach(function (s) { var i = 0; inizi.forEach(function (x, k) { if (s.x >= x - hm * 1.6) i = k + 1; }); col[i].push(s); }); }); col.forEach(function (c) { c.sort(function (a, b) { return a.c - b.c; }); tutte = tutte.concat(c.map(function (s) { return { t: s.t, h: s.h }; })); });
    }); return tutte;
  }

  /* ---------------------------------------------------------------- fogli */
  var CAMPI = [['id', /^(codice interno|id)$/], ['madre', /^sta sotto$|categoria (madre|padre|principale)/], ['sotto', /sotto ?(categ|gruppo|famig|repart)|sub ?categ/], ['barcode', /barcode|\bean\b|ean13|codice a barre|cod barre|gtin/], ['iva', /\biva\b|aliquot|\bvat\b|\btax\b/], ['prezzo', /prezz|listino|importo|price|vendita|^euro?$|^€$/], ['categoria', /categor|reparto|gruppo|famiglia|tipologi|merceolog|sezione|settore|^cat$/], ['ingredienti', /ingredient|composizion|dettagl|ricetta/], ['nome', /^(nome|prodott[oi]|articol[oi]|voce|piatto|piatti|denominazione|item|name|variante|varianti|plu|menu)$|nome (prodotto|articolo|piatto)/], ['descr', /descr/]];
  var NON_NOSTRI = /^(clienti|conti|righe|vendut|movim|fattur|iva|aliquot|pagament|centri|ricaric|leggimi|operator)/i;
  function tipoColonna(h) { h = String(h || '').trim() === '€' ? '€' : norma(h); if (!h) return ''; for (var i = 0; i < CAMPI.length; i++) if (CAMPI[i][1].test(h)) return CAMPI[i][0]; return ''; }
  function analizza(foglio) {
    var R = foglio.righe.map(function (r) { return r.map(function (c) { return typeof c === 'number' ? c : pulisci(c); }); }), n = R.reduce(function (m, r) { return Math.max(m, r.length); }, 0), testa = -1, mappa = {}, i, c;
    for (i = 0; i < Math.min(R.length, 25) && testa < 0; i++) { var t = R[i].map(tipoColonna), diversi = t.filter(function (x, k) { return x && t.indexOf(x) === k; }); if (diversi.length >= 2 && R[i].every(function (x) { return typeof x !== 'number'; }) || diversi.length === 1 && /nome|descr/.test(diversi[0]) && R[i].filter(Boolean).length === 1 && i < 3) testa = i; }
    if (testa >= 0) {
      R[testa].forEach(function (h, k) { var x = tipoColonna(h); if (!x) return; if (x === 'prezzo' && mappa.prezzo !== undefined) { if (/acquist|costo|ingross/.test(norma(R[testa][mappa.prezzo])) && !/acquist|costo|ingross/.test(norma(h))) mappa.prezzo = k; return; } if (mappa[x] === undefined) mappa[x] = k; });
      if (mappa.nome === undefined) { mappa.nome = mappa.descr; } else if (mappa.ingredienti === undefined && mappa.descr !== undefined) mappa.ingredienti = mappa.descr; delete mappa.descr;
    } else {                                                                 // senza intestazione: si guarda che cosa c'e' dentro
      var S = []; for (c = 0; c < n; c++) { var v = R.map(function (r) { return r[c]; }).filter(function (x) { return x !== '' && x !== undefined; }), testi = v.filter(function (x) { return prezzo(x) === null; }); S.push({ c: c, n: v.length, num: v.filter(function (x) { return prezzo(x) !== null; }).length / (v.length || 1), dec: v.filter(function (x) { var p = prezzo(x); return p !== null && (p % 1 || /[.,]\d|€/.test(String(x))); }).length, ean: v.filter(function (x) { return /^\d{8}(\d{4,5})?$/.test(String(x)); }).length / (v.length || 1), iva: v.length && v.every(function (x) { return [4, 5, 10, 22].indexOf(prezzo(String(x).replace('%', ''))) >= 0; }), uni: testi.filter(function (x, k) { return testi.indexOf(x) === k; }).length / (testi.length || 1), lun: testi.reduce(function (a, x) { return a + String(x).length; }, 0) / (testi.length || 1), testi: testi.length }); }
      var e = S.filter(function (x) { return x.ean > 0.6; })[0]; if (e) mappa.barcode = e.c; var iv = S.filter(function (x) { return x.iva && x.n > 1 && x.c !== mappa.barcode; })[0], pr = S.filter(function (x) { return x.num > 0.6 && x.c !== mappa.barcode && !(iv && x.c === iv.c && S.filter(function (y) { return y.num > 0.6 && y.c !== mappa.barcode; }).length > 1); }).sort(function (a, b) { return b.dec / b.n - a.dec / a.n || b.n - a.n; })[0]; if (pr) mappa.prezzo = pr.c; if (iv && (!pr || iv.c !== pr.c)) mappa.iva = iv.c;
      var tx = S.filter(function (x) { return x.testi > 0 && x.num < 0.4 && x.c !== mappa.barcode && x.c !== mappa.iva; }), ca = tx.filter(function (x) { return x.uni < 0.5 && x.testi > 3; })[0]; if (ca && tx.length > 1) mappa.categoria = ca.c; tx = tx.filter(function (x) { return x.c !== mappa.categoria; }); var no = tx.slice().sort(function (a, b) { return b.testi - a.testi || a.c - b.c; })[0]; if (no) { mappa.nome = no.c; var ing = tx.filter(function (x) { return x.c > no.c && x.lun > no.lun; })[0]; if (ing) mappa.ingredienti = ing.c; }
    }
    return { nome: foglio.nome, righe: R, testa: testa, colonne: n, mappa: mappa, usa: !NON_NOSTRI.test(foglio.nome) && mappa.nome !== undefined && (mappa.prezzo !== undefined || /^categor/i.test(foglio.nome)), tipo: /^categor/i.test(foglio.nome) && mappa.prezzo === undefined ? 'c' : VARIANTI.test(foglio.nome) || testa >= 0 && R[testa].some(function (h) { return /^variant[ei]$/i.test(h); }) && !/prodott|articol/i.test(R[testa].join(' ')) ? 'v' : 'p' };
  }
  function daFoglio(a, quanti) {
    var M = a.mappa, o = [], cat = '', gen = /^(foglio|sheet|tabella|table|prodotti|listino|menu|variant|aggiunt)/i.test(a.nome) || quanti < 2 && !cat ? '' : a.nome; function v(r, k) { return M[k] === undefined ? '' : r[M[k]] === undefined ? '' : r[M[k]]; }
    a.righe.forEach(function (r, i) {
      if (i <= a.testa) return; var n = pulisci(v(r, 'nome')), p = prezzo(v(r, 'prezzo')), pieni = r.filter(function (x) { return x !== '' && x !== undefined; }); if (!pieni.length) return;
      if (M.categoria === undefined && pieni.length === 1 && typeof pieni[0] !== 'number' && prezzo(pieni[0]) === null && a.tipo === 'p') { cat = sottoTitolo(cat, bello(pulisci(pieni[0]))); return; }                   // una riga con una scritta sola e' un titolo
      if (!n || /^(totale|subtotale)\b/i.test(n)) return; var iva = prezzo(String(v(r, 'iva')).replace(/[^\d.,]/g, '')); if (iva !== null && iva > 0 && iva < 1) iva = Math.round(iva * 100); var x = voce({ tipo: a.tipo, nome: a.tipo === 'c' ? unisci(v(r, 'madre'), n) : n, prezzo: p, categoria: unisci(v(r, 'categoria'), v(r, 'sotto')) || cat || gen, ingredienti: pulisci(v(r, 'ingredienti')), barcode: String(v(r, 'barcode')).replace(/\s/g, ''), iva: iva, id: String(v(r, 'id')) });
      if (a.tipo === 'p' && VARIANTI.test(x.categoria)) { x.tipo = 'v'; x.categoria = ''; } if (a.tipo !== 'c' && p === null) x.note.push('Manca il prezzo'); if (!x.ingredienti && !x.id) scomponi(x); o.push(x);
    }); return o;
  }
  function daFogli(fogli) { var A = fogli.map(analizza), us = A.filter(function (a) { return a.usa; }); return { fogli: A, voci: us.reduce(function (o, a) { return o.concat(daFoglio(a, us.length)); }, []) }; }

  /* ---------------------------------------------------------------- confronto con quello che c'e' gia' */
  function lontano(a, b) { if (Math.abs(a.length - b.length) > 3) return 9; var p = [], i, j, q, t; for (j = 0; j <= b.length; j++) p[j] = j; for (i = 1; i <= a.length; i++) { q = p[0]; p[0] = i; for (j = 1; j <= b.length; j++) { t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, q + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); q = t; } } return p[b.length]; }
  function simili(a, b) { var d; if (a === b) return true; if (a.replace(/\D/g, '') !== b.replace(/\D/g, '')) return false; d = lontano(a, b); return Math.min(a.length, b.length) >= 5 && d <= (Math.max(a.length, b.length) > 9 ? 2 : 1); }
  function trovaCategoria(nome, L) {
    var p = pezziCat(nome), su = L.filter(function (c) { return !c.padre_id; }); if (!p.length) return null; var a = cercaCat(p[0], su); if (p.length > 1) return a && cercaCat(p[1], L.filter(function (c) { return c.padre_id === a.id; }));
    if (a) return a; var f = L.filter(function (c) { return c.padre_id && norma(c.nome) === norma(p[0]); }); return f.length === 1 ? f[0] : null;      // solo "Rossi": va bene se ce n'e' uno solo
  }
  function cercaCat(nome, L) { var n = norma(nome), r = radice(nome); if (!n) return null; return L.filter(function (c) { return norma(c.nome) === n; })[0] || L.filter(function (c) { return radice(c.nome) === r; })[0] || L.filter(function (c) { return simili(radice(c.nome), r); })[0] || null; }
  var INDOVINA = [['Pizze', /\bpizz|margherita|marinara|diavola|capricciosa|quattro (stagion|formagg)|4 (stagion|formagg)|calzon|bufalina/], ['Birre', /\bbirr|\bipa\b|weiss|ichnusa|moretti|heineken|peroni|\blager/], ['Vini', /\bvin[oi]\b|chianti|prosecco|\bcalice|vermentino|montepulciano|franciacorta|spumante/], ['Cocktail', /spritz|mojito|negroni|gin tonic|cocktail|\bamaro\b|grappa|limoncello|\brum\b/], ['Caffetteria', /\bcaff|cappuccin|macchiat|cornett|brioche|\borzo\b|ginseng|decaffein|cioccolata calda|latte bianco/], ['Bibite', /\bacqua|\bcoca|\bcola\b|fanta|sprite|aranciata|chinotto|\bthe\b|\bte\b|estathe|\bsucc|red ?bull|lemon|gassosa|tonica|bibit/], ['Dolci', /tiramis|panna cotta|cheesecake|gelat|\btorta|cannol|sorbett|semifreddo|dolc|crostata/], ['Panini', /panin|burger|piadin|\btoast|focacci|tramezzin|hot dog/], ['Contorni', /insalat|\bpatat|verdur|contorn|spinaci|fagiolini/], ['Antipasti', /bruschett|taglier|antipast|crostin|supp?li|arancin|olive ascolane|affettat/], ['Primi', /spaghett|\bpenne|risott|lasagn|gnocch|tagliatell|raviol|carbonara|amatrician|rigaton|linguin|zuppa|minestron|pappardell|tortell/], ['Secondi', /tagliata|bistecc|filett|grigliat|cotolett|\bpollo|salmone|branzin|\borata|frittur|scaloppin|calamar|salsicc/]];
  function indovina(nome) { var n = norma(nome), i; for (i = 0; i < INDOVINA.length; i++) if (INDOVINA[i][1].test(n)) return INDOVINA[i][0]; return ''; }
  /* Aggiunge a ogni voce: cat (categoria esistente), gia (prodotto esistente), stato, cambia = { campo: nuovo }, ok = spuntata */
  function confronta(voci, D) {
    var visti = {}, perNome = {}; D.prodotti.forEach(function (p) { (perNome[norma(p.nome)] = perNome[norma(p.nome)] || []).push(p); }); function ivaDi(p) { var k = D.categorie.filter(function (c) { return c.id === p.categoria_id; })[0], a = D.aliquote.filter(function (x) { return x.id === (p.aliquota_id || k && k.aliquota_id); })[0]; return a ? Number(a.percentuale) : null; }
    voci.forEach(function (v) {
      v.nome = bello(pulisci(v.nome)); v.categoria = bello(pulisci(v.categoria)); v.note = v.note.filter(function (n) { return !/^(Categoria indovinata|Ripetut|Simile a)/.test(n); }); v.cat = v.gia = null; v.cambia = {};
      if (v.tipo === 'c') { v.cat = trovaCategoria(v.nome, D.categorie); v.stato = v.cat ? 'uguale' : 'nuovo'; v.ok = !v.cat; return; }
      if (v.tipo === 'p' && !v.categoria) { v.categoria = indovina(v.nome); if (v.categoria) v.note.push('Categoria indovinata dal nome'); else v.categoria = 'Da sistemare'; } v.cat = trovaCategoria(v.categoria, D.categorie); if (v.cat) v.categoria = percorso(v.cat, D.categorie); else if (pezziCat(v.categoria).length > 1) { var su = trovaCategoria(pezziCat(v.categoria)[0], D.categorie.filter(function (c) { return !c.padre_id; })); if (su) v.categoria = su.nome + ' › ' + pezziCat(v.categoria)[1]; }
      var L = v.tipo === 'v' ? D.varianti : D.prodotti, n = norma(v.nome), certo = false; v.gia = v.id && L.filter(function (p) { return p.id === v.id; })[0] || v.tipo === 'p' && v.barcode && L.filter(function (p) { return p.barcode === v.barcode; })[0] || null; certo = !!v.gia;
      if (!v.gia) { var u = v.tipo === 'v' ? L.filter(function (p) { return norma(p.nome) === n; }) : perNome[n] || []; v.gia = u.filter(function (p) { return v.cat && p.categoria_id === v.cat.id; })[0] || (u.length === 1 ? u[0] : null); }
      if (!v.gia && v.tipo === 'p') { v.gia = L.filter(function (p) { return (!v.cat || p.categoria_id === v.cat.id) && simili(norma(p.nome), n); })[0] || null; if (v.gia) v.note.push('Simile a “' + v.gia.nome + '”'); }
      var simile = v.note.some(function (x) { return x.indexOf('Simile a') === 0; }), g = v.gia;
      if (g) { if (v.prezzo !== null && Number(g.prezzo) !== v.prezzo) v.cambia.prezzo = v.prezzo; if (certo && g.nome !== v.nome) v.cambia.nome = v.nome; if (v.tipo === 'p') { if (v.ingredienti && v.ingredienti !== (g.ingredienti || '')) v.cambia.ingredienti = v.ingredienti; if (v.barcode && v.barcode !== g.barcode) v.cambia.barcode = v.barcode; if (certo && v.id && v.cat && v.cat.id !== g.categoria_id) v.cambia.categoria_id = v.cat.id; if (v.iva !== null && v.iva !== ivaDi(g) && D.aliquote.some(function (a) { return Number(a.percentuale) === v.iva; })) v.cambia.iva = v.iva; } }
      v.stato = !g ? 'nuovo' : simile ? 'simile' : Object.keys(v.cambia).length ? 'cambia' : 'uguale'; var k = v.tipo + '|' + n + '|' + chiave(v.categoria), dop = visti[k]; visti[k] = true; if (dop) v.note.push('Ripetuto nel file');
      v.ok = !dop && v.nome.length > 1 && v.stato !== 'uguale' && (v.prezzo !== null || !!g);
    }); return voci;
  }
  return { norma: norma, bello: bello, prezzo: prezzo, prezzi: prezzi, voce: voce, daRighe: daRighe, daPezzi: daPezzi, analizza: analizza, daFoglio: daFoglio, daFogli: daFogli, chiave: chiave, pezziCat: pezziCat, unisci: unisci, confronta: confronta, trovaCategoria: trovaCategoria };
})();
if (typeof module !== 'undefined') module.exports = Lettore;
