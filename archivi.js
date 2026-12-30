/* Archivi: categorie con i loro prodotti, varianti, aliquote IVA, stampanti comande.
   Stessa pagina in admin e nella cassa. */
var Archivi = (function () {
  var V, D = {}, sez = 'categorie', catId = null, giro = 0;
  var SEZ = [['categorie', 'Categorie e prodotti'], ['varianti', 'Varianti'], ['aliquote', 'Aliquote IVA'], ['pagamenti', 'Pagamenti'], ['stampanti', 'Centri di produzione']];
  function apri(dove) { V = dove; catId = null; sez = 'categorie'; carica(); }
  async function carica() {
    var g = ++giro, k = window.Rete && Rete.preso('cat'), prima = ''; if (!V.innerHTML && k) { var c = k.r; D = { categorie: albero(c[1]), prodotti: c[2], varianti: c[3], aliquote: c[7], stampanti: c[4], pagamenti: c[5] }; prima = JSON.stringify(D); disegna(); } if (!V.innerHTML || !$('.sezioni', V)) V.innerHTML = '<p class="vuoto">Caricamento…</p>';
    try { var r = await Promise.all(['categorie', 'prodotti', 'varianti', 'aliquote', 'stampanti', 'pagamenti'].map(tutti)); if (g !== giro) return; D = { categorie: albero(r[0]), prodotti: r[1], varianti: r[2], aliquote: r[3], stampanti: r[4], pagamenti: r[5] }; if (JSON.stringify(D) !== prima) disegna(); }
    catch (e) { if (g !== giro) return; V.innerHTML = '<div class="scheda"><p>' + esc(traduci(e)) + '</p><button class="btn">Riprova</button></div>'; $('.btn', V).onclick = carica; }
  }
  function uno(t, id) { return D[t].filter(function (x) { return x.id === id; })[0]; }
  function iva(id) { var a = uno('aliquote', id); return a ? a.nome : ''; }
  function disegna() {
    var c = catId && uno('categorie', catId);
    V.innerHTML = '<div class="sezioni" role="tablist">' + SEZ.map(function (s) { return '<button role="tab" data-z="' + s[0] + '" aria-selected="' + (s[0] === sez) + '">' + s[1] + '</button>'; }).join('') + '</div><div id="arc"></div>';
    $('.sezioni', V).onclick = function (e) { var b = e.target.closest('[data-z]'); if (b) { sez = b.dataset.z; catId = null; disegna(); } };
    if (c) prodotti(c); else ({ categorie: categorie, varianti: varianti, aliquote: aliquote, stampanti: stampanti, pagamenti: pagamenti })[sez]();
  }
  async function salva(tab, id, d) { await ok(id ? sb.from(tab).update(d).eq('id', id) : sb.from(tab).insert(d)); await carica(); }
  function elimina(tab, r, testo) { return { t: 'Elimina', c: 'rosso', f: async function () { if (!await chiedi('Eliminare “' + r.nome + '”?', testo, 'Elimina', true)) return false; await ok(sb.from(tab).delete().eq('id', r.id)); if (r.id === catId) catId = r.padre_id || null; await carica(); } }; }
  function sposta(b, tab, l) { var i = Number(b.dataset.su || b.dataset.giu), j = b.dataset.su ? i - 1 : i + 1; conBlocco(b, async function () { var o = l.slice(), x = o[i]; o[i] = o[j]; o[j] = x; for (var k = 0; k < o.length; k++) if (o[k].ordine !== k) await ok(sb.from(tab).update({ ordine: k }).eq('id', o[k].id)); await carica(); }); }
  function azioniTab(tab, l, mod) { $('.tab', V).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.i) mod(l[b.dataset.i]); else sposta(b, tab, l); }; }
  function coda(i, l) { return '<td>' + frecce(i, l.length) + '</td><td class="num"><button class="btn piccolo chiaro" data-i="' + i + '">Modifica</button></td></tr>'; }
  function opz(l, vuoto) { return (vuoto ? [['', vuoto]] : []).concat(l.map(function (x) { return [x.id, x.nome]; })); }

  function figlieDi(id) { return D.categorie.filter(function (c) { return (c.padre_id || null) === id; }); }
  function opzCat(vuoto) { return (vuoto ? [['', vuoto]] : []).concat(D.categorie.map(function (c) { return [c.id, nomeCat(c, D.categorie)]; })); }
  function caselle(l) {
    return '<div class="griglia">' + l.map(function (c, i) { var f = figlieDi(c.id), n = D.prodotti.filter(function (p) { return p.categoria_id === c.id || f.some(function (x) { return x.id === p.categoria_id; }); }).length, st = c.stampante_id && uno('stampanti', c.stampante_id);
      return '<div class="casella' + (c.attiva ? '' : ' spento') + '" style="border-top-color:' + esc(c.colore) + '"><button class="apri" data-c="' + c.id + '"><b>' + esc(c.nome) + '</b><span>' + n + (n === 1 ? ' prodotto' : ' prodotti') + ' · ' + esc(iva(c.aliquota_id)) + (f.length ? '<br>' + esc(f.map(function (x) { return x.nome; }).join(', ')) : '') + (st ? '<br>Comanda: ' + esc(st.nome) : '') + (c.attiva ? '' : '<br>Nascosta in cassa') + '</span></button><div>' + frecce(i, l.length) + ' <button class="btn piccolo chiaro" data-i="' + i + '">Modifica</button></div></div>'; }).join('') + '</div>';
  }
  function legaCaselle(l) { if ($('.griglia', V)) $('.griglia', V).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.c) { catId = b.dataset.c; disegna(); } else if (b.dataset.i) modCategoria(l[b.dataset.i]); else sposta(b, 'categorie', l); }; }
  function categorie() {
    var l = figlieDi(null);
    $('#arc').innerHTML = '<div class="testata"><h1>Categorie</h1><button class="btn" id="nuovo">Nuova categoria</button></div>' + (l.length ? '<p class="nota">Tocca una categoria per vedere e creare i suoi prodotti e le sue sottocategorie.</p>' : '') +
      caselle(l) + (l.length ? '' : '<div class="scheda vuoto">Crea la prima categoria, per esempio “Bar” o “Pizze”. Poi aprila per aggiungere i prodotti.</div>');
    $('#nuovo').onclick = function () { modCategoria(); };
    legaCaselle(l);
  }
  function modCategoria(c, sotto) {
    if (!D.aliquote.length) return avviso('Crea prima un’aliquota IVA.', 'errore'); var nuova = !c;
    var altre = !nuova && figlieDi(c.id).length;
    c = c || (sotto ? { nome: '', colore: sotto.colore, attiva: true, ordine: figlieDi(sotto.id).length, aliquota_id: sotto.aliquota_id, stampante_id: sotto.stampante_id, padre_id: sotto.id } : { nome: '', colore: '#0f4c5c', attiva: true, ordine: figlieDi(null).length, aliquota_id: D.aliquote[0].id });
    async function registra(v) {
      var su = altre ? null : val(v, 'padre') || null, d = { nome: val(v, 'nome').trim(), colore: val(v, 'colore'), attiva: flag(v, 'attiva'), aliquota_id: val(v, 'iva'), stampante_id: val(v, 'stampante') || null, padre_id: su, ordine: su === (c.padre_id || null) ? c.ordine : figlieDi(su).length }; if (!d.nome) { avviso('Scrivi il nome.', 'errore'); return false; }
      if (figlieDi(su).some(function (x) { return x.id !== c.id && x.nome.toLowerCase() === d.nome.toLowerCase(); })) { avviso('Qui c’è già una categoria con questo nome.', 'errore'); return false; }
      if (!nuova) return salva('categorie', c.id, d); var r = await ok(sb.from('categorie').insert(d).select().single()); if (!su) catId = r.id; else if (catId) catId = su; await carica(); avviso(su ? 'Sottocategoria creata: toccala per aggiungere i prodotti' : 'Categoria creata: ora aggiungi i prodotti');
    }
    var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: registra }]; if (nuova && sotto) az.splice(1, 0, { t: 'Salva e aggiungi un’altra', f: async function (v) { if (await registra(v) === false) return false; setTimeout(function () { modCategoria(null, uno('categorie', sotto.id)); }, 0); } });
    if (!nuova) az.unshift(elimina('categorie', c, 'Si può eliminare solo se non contiene prodotti o sottocategorie.'));
    finestra(nuova ? sotto ? 'Nuova sottocategoria di ' + sotto.nome : 'Nuova categoria' : c.padre_id ? 'Modifica sottocategoria' : 'Modifica categoria', campo('Nome', 'nome', c.nome, 'maxlength="40"' + (sotto ? ' placeholder="Per esempio Rossi"' : '')) + (altre ? '<p class="nota">Contiene delle sottocategorie, quindi resta una categoria principale.</p>' : scelta('Sta sotto', 'padre', c.padre_id || '', [['', 'Nessuna: è una categoria principale']].concat(figlieDi(null).filter(function (x) { return x.id !== c.id; }).map(function (x) { return [x.id, x.nome]; })))) + '<div class="due">' + scelta('IVA dei prodotti', 'iva', c.aliquota_id, opz(D.aliquote)) + scelta('Stampa la comanda su', 'stampante', c.stampante_id, opz(D.stampanti, 'Nessuna comanda')) + '</div>' + colori(c.colore) + spunta('Visibile in cassa', 'attiva', c.attiva), az); legaColori();
  }
  var TINTE = ['#0f4c5c', '#1c7c54', '#5a7d2a', '#b7791f', '#c2571a', '#b3322b', '#9c2f63', '#5b3f8c', '#2f5fa8', '#4b5a60'];
  function colori(c) { return '<label>Colore<input type="color" name="colore" value="' + esc(c) + '"></label><div class="tinte">' + TINTE.map(function (t) { return '<button type="button" data-tinta="' + t + '" style="background:' + t + '" aria-label="Colore ' + t + '"></button>'; }).join('') + '</div>'; }
  function legaColori() { $$('[data-tinta]').forEach(function (b) { b.onclick = function () { var f = b.closest('.finestra'); $('[name=colore]', f).value = b.dataset.tinta; if ($('[name=usa]', f)) $('[name=usa]', f).checked = true; }; }); }

  function prodotti(c) {
    var su = madre(c, D.categorie), sub = figlieDi(c.id), l = D.prodotti.filter(function (p) { return p.categoria_id === c.id; });
    $('#arc').innerHTML = '<div class="testata"><button class="btn chiaro" id="ind">← ' + (su ? esc(su.nome) : 'Categorie') + '</button><h1><span class="pallino" style="background:' + esc(c.colore) + '"></span>' + esc(nomeCat(c, D.categorie)) + '</h1><button class="btn chiaro" id="modc">Modifica' + (su ? '' : ' categoria') + '</button>' + (su ? '' : '<button class="btn chiaro" id="nuovaS">Nuova sottocategoria</button>') + '<button class="btn chiaro" id="lista">Incolla elenco</button><button class="btn" id="nuovo">Nuovo prodotto</button></div>' + (sub.length ? caselle(sub) + '<h2 class="titS">Prodotti direttamente in ' + esc(c.nome) + '</h2>' : '') +
      tabella(['Prodotto', '>Prezzo', 'IVA', 'Stato', 'Ordine', ''], l.map(function (p, i) { return '<tr class="' + (p.attivo ? '' : 'spento') + '"><td><span class="pallino" style="background:' + esc(p.colore || c.colore) + '"></span><b>' + esc(p.nome) + '</b>' + (p.coperto ? ' ' + et('', 'coperto') : '') + (p.barcode ? '<br><small>' + esc(p.barcode) + '</small>' : '') + '</td><td class="num">' + (p.prezzo_libero ? 'Libero' : eur(p.prezzo)) + '</td><td>' + esc(iva(p.aliquota_id || c.aliquota_id)) + '</td><td>' + (p.attivo ? 'Visibile' : 'Nascosto') + '</td>' + coda(i, l); }), sub.length ? 'Nessuno: i prodotti sono nelle sottocategorie qui sopra.' : 'Nessun prodotto in questa categoria: premi “Nuovo prodotto”.');
    $('#ind').onclick = function () { catId = su ? su.id : null; disegna(); }; if (!su) $('#nuovaS').onclick = function () { modCategoria(null, c); }; legaCaselle(sub); $('#modc').onclick = function () { modCategoria(c); }; $('#nuovo').onclick = function () { modProdotto(null, c, l.length); };
    azioniTab('prodotti', l, function (p) { modProdotto(p, c); });
    $('#lista').onclick = function () { finestra('Incolla elenco in ' + c.nome, '<label>Un prodotto per riga: nome ; prezzo<textarea name="t" rows="9" placeholder="Caffè ; 1,30&#10;Cappuccino ; 1,60"></textarea></label><p class="nota">Va bene anche copiare due colonne da Excel. I prodotti prendono l’IVA della categoria.</p>', [{ t: 'Annulla' }, { t: 'Aggiungi', c: '', f: async function (v) {
      var err = [], d = []; val(v, 't').split('\n').forEach(function (r, i) { if (!r.trim()) return; var m = r.match(/^(.+?)\s*[;\t]\s*([^;\t]+?)\s*$/), z = m ? leggiImporto(m[2]) : NaN; if (!(z >= 0)) err.push(i + 1); else d.push({ nome: m[1].trim().slice(0, 60), prezzo: z, categoria_id: c.id, ordine: l.length + d.length }); });
      if (err.length || !d.length) { avviso(err.length ? 'Righe da correggere: ' + err.join(', ') : 'Elenco vuoto', 'errore'); return false; } await ok(sb.from('prodotti').insert(d)); avviso(d.length + ' prodotti aggiunti'); await carica(); } }]); };
  }
  function modProdotto(p, c, n) {
    var nuovo = !p; p = p || { nome: '', prezzo: '', attivo: true, ordine: n, categoria_id: c.id };
    async function registra(v) {
      var lib = flag(v, 'libero'), z = lib ? 0 : leggiImporto(val(v, 'prezzo')), d = { nome: val(v, 'nome').trim(), prezzo: z, prezzo_libero: lib, coperto: flag(v, 'coperto'), categoria_id: val(v, 'cat'), aliquota_id: val(v, 'iva') || null, barcode: val(v, 'barcode').trim() || null, stampante2_id: val(v, 'stampante2') || null, ingredienti: val(v, 'ingredienti').trim(), colore: flag(v, 'usa') ? val(v, 'colore') : null, attivo: flag(v, 'attivo'), ordine: p.ordine };
      if (lib && d.coperto) { avviso('Un coperto deve avere il suo prezzo: togli “Prezzo libero”.', 'errore'); return false; }
      if (!d.nome || !(z >= 0)) { avviso('Controlla nome e prezzo.', 'errore'); return false; }
      try { await salva('prodotti', p.id, d); } catch (e) { if (e.code === '23505') throw new Error('Questo codice a barre è già usato da un altro prodotto.'); throw e; }
    }
    var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: registra }];
    if (nuovo) az.splice(1, 0, { t: 'Salva e aggiungi altro', f: async function (v) { if (await registra(v) === false) return false; setTimeout(function () { modProdotto(null, c, n + 1); }, 0); } }); else az.unshift(elimina('prodotti', p, 'I conti già fatti restano invariati.'));
    finestra(nuovo ? 'Nuovo prodotto in ' + c.nome : 'Modifica prodotto', '<div class="due">' + campo('Nome', 'nome', p.nome, 'maxlength="60"') + campo('Prezzo €', 'prezzo', p.prezzo === '' ? '' : num(p.prezzo), 'inputmode="decimal"') + scelta('Categoria', 'cat', p.categoria_id, opzCat()) + scelta('IVA', 'iva', p.aliquota_id, opz(D.aliquote, 'Come la categoria')) + scelta('Secondo centro di produzione', 'stampante2', p.stampante2_id, opz(D.stampanti, 'Nessuno, solo quello della categoria')) + campo('Codice a barre (facoltativo)', 'barcode', p.barcode, 'maxlength="40"') + '</div>' + campo('Ingredienti, per la comanda (facoltativo)', 'ingredienti', p.ingredienti || '', 'maxlength="200"') + spunta('Prezzo libero: si digita in cassa', 'libero', p.prezzo_libero) + spunta('È un coperto: entra da solo quando apro un tavolo', 'coperto', p.coperto) + spunta('Visibile in cassa', 'attivo', p.attivo) + spunta('Usa un colore diverso dalla categoria', 'usa', p.colore) + colori(p.colore || c.colore), az, 'larga'); legaColori();
  }
  function varianti() {
    var l = D.varianti;
    $('#arc').innerHTML = '<div class="testata"><h1>Varianti</h1><button class="btn" id="nuovo">Nuova variante</button></div><p class="nota">Aggiunte o richieste, per esempio “latte di soia +0,30”. In cassa si scelgono toccando la riga del conto.</p>' + tabella(['Variante', '>Prezzo', 'Vale per', 'Stato', 'Ordine', ''], l.map(function (x, i) { return '<tr class="' + (x.attiva ? '' : 'spento') + '"><td><b>' + esc(x.nome) + '</b></td><td class="num">' + (x.prezzo > 0 ? '+' : '') + eur(x.prezzo) + '</td><td>' + esc(x.categoria_id ? nomeCat(uno('categorie', x.categoria_id), D.categorie) : 'Tutte le categorie') + '</td><td>' + (x.attiva ? 'Attiva' : 'Nascosta') + '</td>' + coda(i, l); }), 'Nessuna variante.');
    function mod(x) { var nuovo = !x; x = x || { nome: '', prezzo: 0, attiva: true, ordine: l.length }; var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { var z = leggiImporto(val(v, 'prezzo') || '0'); if (!val(v, 'nome').trim() || isNaN(z)) { avviso('Controlla nome e prezzo.', 'errore'); return false; } await salva('varianti', x.id, { nome: val(v, 'nome').trim(), prezzo: z, categoria_id: val(v, 'cat') || null, attiva: flag(v, 'attiva'), ordine: x.ordine }); } }]; if (!nuovo) az.unshift(elimina('varianti', x, 'I conti già fatti restano invariati.'));
      finestra(nuovo ? 'Nuova variante' : 'Modifica variante', campo('Nome', 'nome', x.nome, 'maxlength="40"') + '<div class="due">' + campo('Prezzo € (anche 0 o negativo)', 'prezzo', num(x.prezzo)) + scelta('Vale per', 'cat', x.categoria_id, opzCat('Tutte le categorie')) + '</div>' + spunta('Attiva', 'attiva', x.attiva), az); }
    $('#nuovo').onclick = function () { mod(); }; azioniTab('varianti', l, mod);
  }
  function aliquote() {
    var l = D.aliquote;
    $('#arc').innerHTML = '<div class="testata"><h1>Aliquote IVA</h1><button class="btn" id="nuovo">Nuova aliquota</button></div>' + '<p class="nota">Il numero sulla fiscale è il reparto (o l’aliquota) programmato sul registratore con quell’IVA. Li trovi tutti insieme anche in Impostazioni → Stampante fiscale.</p>' + tabella(['Nome', '>Percentuale', '>N. sulla fiscale', 'Ordine', ''], l.map(function (x, i) { return '<tr><td><b>' + esc(x.nome) + '</b></td><td class="num">' + num(x.percentuale) + ' %</td><td class="num">' + (x.reparto || '—') + '</td>' + coda(i, l); }), 'Nessuna aliquota.');
    function mod(x) { var nuovo = !x; x = x || { nome: '', percentuale: 0, ordine: l.length }; var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { var z = leggiImporto(val(v, 'perc')), rep = val(v, 'reparto').trim() ? Number(val(v, 'reparto')) : null; if (!val(v, 'nome').trim() || !(z >= 0 && z <= 100) || rep !== null && !(rep >= 1 && rep <= 99 && rep % 1 === 0)) { avviso('Controlla nome, percentuale e reparto (da 1 a 99).', 'errore'); return false; } await salva('aliquote', x.id, { nome: val(v, 'nome').trim(), percentuale: z, reparto: rep, ordine: x.ordine }); } }]; if (!nuovo) az.unshift(elimina('aliquote', x, 'Si può eliminare solo se nessuna categoria o prodotto la usa.'));
      finestra(nuovo ? 'Nuova aliquota' : 'Modifica aliquota', campo('Nome', 'nome', x.nome, 'maxlength="30" placeholder="IVA 10%"') + '<div class="due">' + campo('Percentuale', 'perc', num(x.percentuale), 'inputmode="decimal"') + campo('Numero sulla fiscale', 'reparto', x.reparto, 'inputmode="numeric" placeholder="Per esempio 1"') + '</div>' + '<p class="nota">Le modifiche valgono per i prossimi conti.</p>', az); }
    $('#nuovo').onclick = function () { mod(); }; azioniTab('aliquote', l, mod);
  }
  function pagamenti() {
    var l = D.pagamenti;
    $('#arc').innerHTML = '<div class="testata"><h1>Pagamenti</h1><button class="btn" id="nuovo">Nuovo pagamento</button></div><p class="nota">Sono i pulsanti che compaiono in cassa quando si paga. Il codice è quello del pagamento sul registratore.</p>' + tabella(['Pagamento', 'Tipo', '>Codice sulla fiscale', 'Stato', 'Ordine', ''], l.map(function (x, i) { return '<tr class="' + (x.attivo ? '' : 'spento') + '"><td><span class="pallino" style="background:' + esc(x.colore) + '"></span><b>' + esc(x.nome) + '</b>' + (x.chiede_cliente ? '<br><small>Chiede il cliente</small>' : '') + '</td><td>' + esc(TIPI_PAG[x.tipo]) + '</td><td class="num">' + (x.codice === null ? (x.tipo === 'contanti' || x.tipo === 'non_riscosso' ? 'automatico' : '—') : x.codice) + '</td><td>' + (x.attivo ? 'Visibile' : 'Nascosto') + '</td>' + coda(i, l); }), 'Nessun pagamento.');
    function mod(x) { var nuovo = !x; x = x || { nome: '', tipo: 'elettronico', codice: null, colore: '#2f5fa8', chiede_cliente: false, attivo: true, ordine: l.length }; var az = [{ t: 'Annulla' }, { t: 'Salva', c: '', f: async function (v) { var k = val(v, 'codice').trim(), c = k === '' ? null : Number(k); if (!val(v, 'nome').trim() || c !== null && !(c >= 0 && c <= 99 && c % 1 === 0)) { avviso('Controlla nome e codice (da 0 a 99).', 'errore'); return false; } await salva('pagamenti', x.id, { nome: val(v, 'nome').trim(), tipo: val(v, 'tipo'), codice: c, colore: val(v, 'colore'), chiede_cliente: flag(v, 'cliente'), attivo: flag(v, 'attivo'), ordine: x.ordine }); } }]; if (!nuovo) az.unshift(elimina('pagamenti', x, 'I conti già fatti restano invariati.'));
      finestra(nuovo ? 'Nuovo pagamento' : 'Modifica pagamento', campo('Nome sul pulsante e sullo scontrino', 'nome', x.nome, 'maxlength="22"') + '<div class="due">' + scelta('Tipo', 'tipo', x.tipo, Object.keys(TIPI_PAG).map(function (k) { return [k, TIPI_PAG[k]]; })) + campo('Codice sulla fiscale', 'codice', x.codice, 'inputmode="numeric" placeholder="Vuoto = automatico"') + '</div><p class="nota">Vuoto va bene solo per Contanti e, con protocollo Custom, per Non riscosso.</p>' + colori(x.colore) + spunta('Chiede di scegliere il cliente', 'cliente', x.chiede_cliente) + spunta('Visibile in cassa', 'attivo', x.attivo), az); legaColori(); }
    $('#nuovo').onclick = function () { mod(); }; azioniTab('pagamenti', l, mod);
  }
  function stampanti() {
    var l = D.stampanti;
    $('#arc').innerHTML = '<div class="testata"><h1>Centri di produzione</h1><button class="btn" id="nuovo">Nuovo centro</button></div><p class="nota">Le stampanti delle comande, per esempio Bar o Cucina. Poi, nella categoria, scegli su quale stampare. L’aspetto della comanda si cambia in Impostazioni, Comande.</p>' + tabella(['Nome', 'Indirizzo', 'Regole', 'Ordine', ''], l.map(function (x, i) { return '<tr><td><b>' + esc(x.nome) + '</b></td><td>' + esc(x.ip) + ':' + x.porta + '</td><td>' + esc(Comande.descrivi(x, l)) + '</td>' + coda(i, l); }), 'Nessun centro di produzione.');
    function mod(x) { Comande.centro(x, D, carica); }
    $('#nuovo').onclick = function () { mod(); }; azioniTab('stampanti', l, mod);
  }
  return { apri: apri };
})();
