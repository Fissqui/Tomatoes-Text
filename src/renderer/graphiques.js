// Graphiques : courbes, aires, colonnes, barres, graphique combiné, histogramme, secteurs, anneau et nuage de
// points tracés à partir de données. Le graphique est rangé dans le document comme une image (dessin SVG) qui
// garde sa description dans l'attribut data-chart : il se place, se redimensionne et s'exporte comme une
// image, et un double-clic le rouvre pour le modifier. Le dessin lui-même est dans graphiques-dessin.js.
//
// La fenêtre : à gauche les données (première colonne : abscisses ; première ligne : noms des séries), au
// centre les types de graphique et l'aperçu (un clic sur un élément de l'aperçu ouvre ses réglages), à droite
// les réglages (Général, Séries, Axes, Légende). Des cases sélectionnées dans un tableau du document (ou le
// tableau du curseur, ou des lignes de texte chiffrées) sont reprises à l'ouverture.
//
// Pour un script (window.FTGraphiques) :
//   insert(spec, { caption, width })  pose un graphique à l'endroit du curseur ; rend une promesse (true si posé).
//                                     spec : le modèle de graphiques-dessin.js, ou { rows: [[…], …], type, title… }
//                                     (tableau de textes, lu comme un collage) ; caption : légende numérotée
//                                     sous le graphique ; width : largeur en % de celle du texte. Sans type
//                                     dans le modèle, le type conseillé pour ces données est pris.
//   element(spec, { caption, width }) même chose sans le poser : rend (promesse) l'objet du graphique, ou null
//                                     sans valeur à tracer.
//   lastLook()                        style du dernier graphique validé dans la fenêtre : { look, legend },
//                                     à joindre à un modèle ({ ...lastLook(), rows }).
//   update(box, spec)                 redessine un graphique du document avec un autre modèle.
//   specOf(box)                       modèle d'un graphique du document (null si ce n'en est pas un).
//   svg(spec), normalize(spec), suggest(spec), fromRows(rows)   comme dans graphiques-dessin.js.
//   selectionRows()                   données sélectionnées dans le document : { rows, from } ou null.
//   open(box, { rows | spec })        ouvre la fenêtre (box : graphique à modifier, sinon nouveau graphique).
(function () {
  const D = window.FTGraphiquesDessin;
  const editor = document.getElementById('editor');
  const S = () => window.FTObjets || window.FTStructure;
  const KEY = 'ft-graphique-style';
  const NBSP = ' ';

  const SAMPLE = [['', 'Série 1', 'Série 2'], ['Catégorie 1', '4,3', '2,4'], ['Catégorie 2', '2,5', '4,4'], ['Catégorie 3', '3,5', '1,8'], ['Catégorie 4', '4,5', '2,8']];
  const KIND_NAMES = { courbe: 'Courbe', colonnes: 'Colonnes', aire: 'Aire', points: 'Points' };
  const DASH_NAMES = [['', 'Plein'], ['tirets', 'Tirets'], ['points', 'Pointillés'], ['mixte', 'Tiret-point']];
  const MARKER_NAMES = [['', 'Automatiques'], ['aucun', 'Aucun'], ['rond', 'Ronds'], ['carre', 'Carrés'], ['losange', 'Losanges'], ['triangle', 'Triangles'], ['croix', 'Croix']];
  const RATIOS = [['320', '2:1 (bandeau)'], ['360', '16:9'], ['400', '16:10'], ['427', '3:2'], ['480', '4:3'], ['640', 'Carré'], ['800', '4:5 (haut)']];
  const COLORS = ['#ffffff', '#f2f2f2', '#d9d9d9', '#7f7f7f', '#262626', '#000000', '#f8b4ae', '#e74c3c', '#af1d26', '#f5c28b', '#e67e22', '#d35400',
    '#f7dc6f', '#f39c12', '#d4ac0d', '#82e0aa', '#27ae60', '#16a085', '#85c1e9', '#2e86c1', '#1f3a5f', '#bb8fce', '#8e44ad', '#1f3a93'];
  const TYPE_ICONS = {
    courbes: '<path d="M3 3.5v17h18"/><path class="a" d="M5.5 15.5l4-5 4 3 6-8"/>',
    aires: '<path d="M3 3.5v17h18"/><path class="f" d="M5.5 20.5v-5l4-5 4 3 6-7v14z"/><path class="a" d="M5.5 15.5l4-5 4 3 6-7"/>',
    colonnes: '<path d="M3 3.5v17h18"/><path class="f" d="M6 20.5V12h3v8.5zM11 20.5V7h3v13.5zM16 20.5v-10h3v10z"/>',
    barres: '<path d="M3.5 3v18"/><path class="f" d="M3.5 5.5h10v3h-10zM3.5 10.5h15v3h-15zM3.5 15.5h7v3h-7z"/>',
    combine: '<path d="M3 3.5v17h18"/><path class="f" d="M6 20.5V14h3v6.5zM11 20.5V11h3v9.5zM16 20.5v-6h3v6z"/><path class="a" d="M5.5 9l5-4 4 3 5-4.5"/>',
    histogramme: '<path d="M2.5 20.5h19"/><path class="f" d="M4 20.5v-4h3.2v4zM7.2 20.5v-9h3.2v9zM10.4 20.5V6h3.2v14.5zM13.6 20.5V10h3.2v10.5zM16.8 20.5V15H20v5.5z"/>',
    secteurs: '<circle class="f" cx="12" cy="12" r="8.5"/><path class="a" d="M12 12V3.5M12 12l7.4 4.3M12 12l-6 6"/>',
    anneau: '<path class="f" fill-rule="evenodd" d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zm0 4.7a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6z"/><path class="a" d="M12 3.5v4.7M15.3 13.9l4.1 2.4"/>',
    nuage: '<path d="M3 3.5v17h18"/><g class="d"><circle cx="7" cy="16" r="1.4"/><circle cx="9.5" cy="12.5" r="1.4"/><circle cx="12.5" cy="14" r="1.4"/><circle cx="14" cy="9" r="1.4"/><circle cx="17.5" cy="10.5" r="1.4"/><circle cx="19" cy="5.5" r="1.4"/></g>'
  };
  const icon = (d) => `<svg viewBox="0 0 16 16"><path d="${d}"/></svg>`;

  // ----- Données sélectionnées dans le document -----

  // Lignes de texte chiffrées (« Logement : 32 % », valeurs séparées par des tabulations ou des points-virgules).
  function rowsFromText(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return null;
    const rows = lines.map((l) => {
      if (l.includes('\t')) return l.split('\t');
      if (l.includes(';')) return l.split(';');
      let m = /^(.*?\S)\s*[:=]\s*([-−+]?[\d\s  .,]+\s?[%€$]?)$/.exec(l);
      if (m) return [m[1], m[2]];
      if (/\S {2,}\S/.test(l)) return l.split(/ {2,}/);
      m = /^(.*?[^\d\s.,%-])\s+((?:[-−+]?\d[\d.,]*\s?%?\s+)*[-−+]?\d[\d.,]*\s?%?)$/.exec(l);
      if (m) return [m[1], ...m[2].trim().split(/\s+(?=[-−+]?\d)/)];
      return [l];
    }).map((r) => r.map((x) => x.trim()));
    const numeric = rows.filter((r) => r.length > 1 && r.slice(1).some((x) => D.num(x) !== null)).length;
    const column = rows.every((r) => r.length === 1) && rows.filter((r) => D.num(r[0]) !== null).length >= rows.length - 1;
    return numeric >= 2 || (column && rows.length >= 3) ? rows : null;
  }
  // Données sélectionnées : cases choisies d'un tableau, sinon le tableau du curseur, sinon des lignes de
  // texte chiffrées. { rows, from: 'cases' | 'tableau' | 'texte' } ou null.
  function selectionRows() {
    const view = window.FTMoteur && window.FTMoteur.view;
    const T = window.PM && window.PM.tables;
    if (!view || !T) return null;
    const sel = view.state.selection;
    let table = null;
    let start = 0;
    if (sel.node && sel.node.type.spec.tableRole === 'table') { table = sel.node; start = sel.from + 1; } else {
      for (let d = sel.$from.depth; d > 0; d--) if (sel.$from.node(d).type.spec.tableRole === 'table') { table = sel.$from.node(d); start = sel.$from.start(d); break; }
    }
    if (table) {
      const map = T.TableMap.get(table);
      let rect = { left: 0, top: 0, right: map.width, bottom: map.height };
      let from = 'tableau';
      if (sel instanceof T.CellSelection) {
        const r = map.rectBetween(sel.$anchorCell.pos - start, sel.$headCell.pos - start);
        if (r.right - r.left > 1 || r.bottom - r.top > 1) { rect = r; from = 'cases'; }
      }
      const rows = [];
      for (let r = rect.top; r < rect.bottom; r++) {
        const row = [];
        for (let c = rect.left; c < rect.right; c++) {
          const pos = map.map[r * map.width + c];
          // (Case fusionnée : son texte une seule fois.)
          const repeated = (c > rect.left && map.map[r * map.width + c - 1] === pos) || (r > rect.top && map.map[(r - 1) * map.width + c] === pos);
          const cell = table.nodeAt(pos);
          row.push(repeated || !cell ? '' : cell.textBetween(0, cell.content.size, ' ', '').trim());
        }
        rows.push(row);
      }
      return rows.some((r) => r.some((x) => D.num(x) !== null)) ? { rows, from } : null;
    }
    if (sel.empty) return null;
    const rows = rowsFromText(view.state.doc.textBetween(sel.from, sel.to, '\n', '\t'));
    return rows ? { rows, from: 'texte' } : null;
  }

  // ----- État de la fenêtre -----

  let spec = null;          // modèle en cours (séries dans l'ordre des colonnes de la grille)
  let cells = [];           // grille : cells[0] = noms des séries, cells[r][0] = abscisse
  let target = null;        // .ft-image modifiée (null : nouveau graphique)
  let pristine = false;     // données d'exemple encore intactes
  let tab = 'general';
  let openSeries = 0;
  let info = {};            // ce que la lecture des données a reconnu (pour le conseil)
  let advice = null;        // type conseillé
  let origin = '';          // provenance des données reprises du document
  let undoStack = [];
  let redoStack = [];
  let savedRange = null;
  let focusAfter = null;    // champ à viser après avoir refait le panneau

  const dialog = document.createElement('dialog');
  dialog.id = 'chart-dialog';
  dialog.innerHTML = `
    <div class="gr-top">
      <h2>Graphique</h2>
      <div class="gr-tools">
        <button type="button" data-act="undo" title="Annuler (Ctrl+Z)">${icon('M5.5 3.5 2.5 6.5l3 3M3 6.5h6.5a4 4 0 0 1 0 8H7')}</button>
        <button type="button" data-act="redo" title="Rétablir (Ctrl+Y)">${icon('M10.5 3.5l3 3-3 3M13 6.5H6.5a4 4 0 0 0 0 8H9')}</button>
      </div>
      <span class="gr-spacer"></span>
      <button type="button" data-act="maximize" class="gr-max-btn" title="Agrandir la fenêtre à tout l'écran, ou la remettre à sa taille">${icon('M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4')}</button>
      <button type="button" data-act="cancel">Annuler</button>
      <button type="button" data-act="ok" class="primary">Insérer le graphique</button>
    </div>
    <div class="gr-body">
      <div class="gr-data">
        <div class="gr-title">Données</div>
        <div class="gr-data-tools">
          <button type="button" data-act="row" title="Ajouter une ligne">${icon('M2 4h12M2 8h12M8 10.5v4M6 12.5h4')}<span>Ligne</span></button>
          <button type="button" data-act="col" title="Ajouter une série (colonne)">${icon('M4 2v12M8 2v12M10.5 8h4M12.5 6v4')}<span>Série</span></button>
          <button type="button" data-act="swap" title="Intervertir les lignes et les colonnes">${icon('M2.5 5.5h8l-2.5-2.5M13.5 10.5h-8l2.5 2.5')}<span>Intervertir</span></button>
          <button type="button" data-act="import" title="Importer un fichier de données (CSV, texte tabulé)">${icon('M8 2v8M5 7l3 3 3-3M2.5 11v2.5h11V11')}<span>Importer…</span></button>
          <button type="button" data-act="clear" title="Vider la grille">${icon('M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 9h5.6l.7-9')}<span>Vider</span></button>
        </div>
        <div class="gr-origin" hidden></div>
        <div class="gr-grid-wrap"><table class="gr-grid"></table></div>
        <p class="gr-help">Première colonne : abscisses. Première ligne : noms des séries.<br>Collage d'un tableau (tableur, Word, page web) : Ctrl+V dans une case.</p>
        <input type="file" class="gr-file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden>
      </div>
      <div class="gr-center">
        <div class="gr-types" role="group" aria-label="Type de graphique"></div>
        <div class="gr-hint" hidden></div>
        <div class="gr-preview"><div class="gr-sheet"></div></div>
      </div>
      <div class="gr-props">
        <div class="gr-tabs" role="tablist">
          <button type="button" data-tab="general">Général</button>
          <button type="button" data-tab="series">Séries</button>
          <button type="button" data-tab="axes">Axes</button>
          <button type="button" data-tab="legende">Légende</button>
        </div>
        <div class="gr-panel"></div>
      </div>
      <div class="gr-color-pop" hidden></div>
    </div>`;
  document.body.append(dialog);

  const $ = (sel) => dialog.querySelector(sel);
  const table = $('.gr-grid');
  const typesBox = $('.gr-types');
  const hintBox = $('.gr-hint');
  const preview = $('.gr-preview');
  const sheet = $('.gr-sheet');
  const panel = $('.gr-panel');
  const colorPop = $('.gr-color-pop');
  const originBox = $('.gr-origin');
  const fileInput = $('.gr-file');

  // ----- Petits outils d'interface -----

  function h(tag, props, kids) {
    const el = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) { if (k === 'dataset') Object.assign(el.dataset, v); else if (k === 'style') Object.assign(el.style, v); else if (k in el) el[k] = v; else el.setAttribute(k, v); }
    if (kids) el.append(...[].concat(kids).filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  }
  const section = (title) => h('div', { className: 'gr-title', textContent: title });
  function field(label, control, title) {
    const row = h('label', { className: 'gr-field' }, [h('span', { textContent: label }), control]);
    if (title) row.title = title;
    return row;
  }
  // Champ de texte : l'aperçu suit la frappe, l'historique retient la valeur validée.
  function textInput(value, set, placeholder, name) {
    const i = h('input', { type: 'text', value: value || '', placeholder: placeholder || '', spellcheck: false });
    if (name) i.dataset.name = name;
    i.addEventListener('input', () => { set(i.value); refresh({ live: true }); });
    i.addEventListener('change', () => refresh());
    return i;
  }
  function numInput(value, min, max, step, set, opt = {}) {
    const i = h('input', { type: 'number', min, max, step, value });
    if (opt.int) i.dataset.int = '';
    i.addEventListener('change', () => { set(Math.max(min, Math.min(max, Number(i.value) || 0))); refresh({ panel: !!opt.panel }); });
    return i;
  }
  // Nombre facultatif : vide = automatique.
  function autoInput(value, set, placeholder = 'Auto') {
    const i = h('input', { type: 'text', value: value === null || value === undefined ? '' : D.fmt(value, Math.min(6, String(value).includes('.') ? String(value).split('.')[1].length : 0), false), placeholder });
    i.dataset.noNum = '';
    i.addEventListener('change', () => { const v = D.num(i.value); set(v); if (v === null) i.value = ''; refresh(); });
    return i;
  }
  function select(options, value, set, opt = {}) {
    const s = h('select');
    s.dataset.noNum = '';
    options.forEach(([v, t]) => s.append(new Option(t, v)));
    s.value = value ?? '';
    s.addEventListener('change', () => { set(s.value); refresh({ panel: !!opt.panel }); });
    return s;
  }
  function check(label, value, set, opt = {}) {
    const i = h('input', { type: 'checkbox', checked: !!value });
    if (opt.disabled) i.disabled = true;
    i.addEventListener('change', () => { set(i.checked); refresh({ panel: !!opt.panel }); });
    const row = h('label', { className: 'gr-check' + (opt.disabled ? ' off' : '') }, [i, h('span', { textContent: label })]);
    if (opt.title) row.title = opt.title;
    return row;
  }
  function seg(options, value, set, opt = {}) {
    const box = h('div', { className: 'gr-seg' });
    for (const [v, t, title] of options) {
      const b = h('button', { type: 'button', textContent: t, title: title || '' });
      if (v === value) b.classList.add('on');
      b.addEventListener('click', () => { set(v); refresh({ panel: true }); });
      box.append(b);
    }
    if (opt.disabled) box.classList.add('off');
    return box;
  }
  // Couleur : une pastille, qui ouvre la palette (couleurs du graphique, couleurs courantes, récentes, autre).
  function color(value, set, opt = {}) {
    const b = h('button', { type: 'button', className: 'gr-color', title: opt.title || 'Couleur' });
    const paint = (v) => {
      b.classList.toggle('none', v === 'none');
      b.classList.toggle('auto', v === null);
      b.style.background = v && v !== 'none' ? v : opt.shown || '';
    };
    paint(value);
    b.addEventListener('click', (e) => {
      e.preventDefault();
      openColors(b, value, opt, (v) => { value = v; paint(v); set(v); refresh({ panel: !!opt.panel }); });
    });
    return b;
  }
  let colorDone = null;
  function closeColors() { colorPop.hidden = true; colorPop.replaceChildren(); colorDone = null; }
  function openColors(anchor, value, opt, pick) {
    if (colorDone === anchor) { closeColors(); return; }
    colorPop.replaceChildren();
    const choose = (v) => { if (v && v !== 'none' && window.FTCouleurs) window.FTCouleurs.add(v); closeColors(); pick(v); };
    const swatches = (list) => h('div', { className: 'gr-swatches' }, list.map((c) => {
      const b = h('button', { type: 'button', title: c, style: { background: c } });
      if ((value || '').toLowerCase() === c) b.classList.add('on');
      b.addEventListener('click', () => choose(c));
      return b;
    }));
    if (opt.auto) { const b = h('button', { type: 'button', className: 'gr-pop-line' + (value === null ? ' on' : ''), textContent: 'Automatique (palette)' }); b.addEventListener('click', () => choose(null)); colorPop.append(b); }
    if (opt.none) { const b = h('button', { type: 'button', className: 'gr-pop-line' + (value === 'none' ? ' on' : ''), textContent: opt.none }); b.addEventListener('click', () => choose('none')); colorPop.append(b); }
    colorPop.append(h('div', { className: 'gr-pop-cap', textContent: 'Palette du graphique' }), swatches(D.paletteOf(spec.look.palette)),
      h('div', { className: 'gr-pop-cap', textContent: 'Couleurs' }), swatches(COLORS));
    if (window.FTCouleurs) colorPop.append(window.FTCouleurs.row((c) => choose(c), { title: '' }));
    const custom = h('input', { type: 'color', title: 'Autre couleur', value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#888888' });
    custom.addEventListener('change', () => choose(custom.value));
    colorPop.append(h('label', { className: 'gr-pop-custom' }, [h('span', { textContent: 'Autre couleur' }), custom]));
    colorPop.hidden = false;
    const d = dialog.getBoundingClientRect();
    const r = anchor.getBoundingClientRect();
    const w = colorPop.offsetWidth;
    const hh = colorPop.offsetHeight;
    colorPop.style.left = Math.max(8, Math.min(d.width - w - 8, r.right - d.left - w)) + 'px';
    colorPop.style.top = (r.bottom - d.top + hh + 8 > d.height ? Math.max(8, r.top - d.top - hh - 4) : r.bottom - d.top + 4) + 'px';
    colorDone = anchor;
  }
  dialog.addEventListener('mousedown', (e) => { if (!colorPop.hidden && !colorPop.contains(e.target) && !(e.target.closest && e.target.closest('.gr-color'))) closeColors(); }, true);

  // ----- Grille des données -----

  const blankRow = (n) => new Array(n).fill('');
  const colCount = () => cells[0].length;
  function trimCells() {
    while (cells.length > 2 && cells[cells.length - 1].every((x) => x.trim() === '')) cells.pop();
    while (colCount() > 2 && cells.every((r) => r[r.length - 1].trim() === '')) { cells.forEach((r) => r.pop()); spec.series.length = Math.min(spec.series.length, colCount() - 1); }
  }
  // La grille donne les abscisses et les valeurs ; chaque colonne garde les réglages de sa série.
  function syncData() {
    const rows = cells.slice(1).filter((r) => r.some((x) => x.trim() !== ''));
    const m = colCount() - 1;
    while (spec.series.length < m) spec.series.push({ ...D.SERIES, values: [] });
    spec.series.length = m;
    const named = rows.some((r) => r[0].trim() !== '');
    spec.labels = rows.map((r, i) => (named ? r[0].trim() : String(i + 1)));
    spec.series.forEach((s, j) => { s.name = cells[0][j + 1].trim(); s.values = rows.map((r) => D.num(r[j + 1])); });
    info = { firstColumn: named, percent: cells.some((r, i) => r.some((x, j) => (i === 0 || j > 0) && /%/.test(x))) };
  }
  function renderGrid() {
    const rows = cells.length;
    const cols = colCount();
    const out = [];
    const head = h('tr', null, [h('th', { className: 'gr-corner' })]);
    for (let c = 0; c <= cols; c++) {
      const th = h('th', { className: 'gr-colh' });
      if (c >= 1 && c < cols && cols > 2) { const b = h('button', { type: 'button', textContent: '×', title: 'Supprimer cette série', tabIndex: -1 }); b.addEventListener('click', () => removeCol(c)); th.append(b); }
      head.append(th);
    }
    out.push(head);
    for (let r = 0; r <= rows; r++) {
      const tr = h('tr');
      const th = h('th', { className: 'gr-rowh' });
      if (r >= 1 && r < rows) {
        th.append(h('span', { textContent: String(r) }));
        if (rows > 2) { const b = h('button', { type: 'button', textContent: '×', title: 'Supprimer cette ligne', tabIndex: -1 }); b.addEventListener('click', () => removeRow(r)); th.append(b); }
      }
      tr.append(th);
      for (let c = 0; c <= cols; c++) {
        const i = h('input', { type: 'text', spellcheck: false, value: r < rows && c < cols ? cells[r][c] : '' });
        i.dataset.r = r;
        i.dataset.c = c;
        if (r === 0) { i.classList.add('gr-h'); i.placeholder = c === 0 ? '' : c < cols ? `Série ${c}` : ''; i.title = c >= 1 && c < cols ? i.value : ''; }
        if (c === 0) i.classList.add('gr-l');
        if (r >= rows || c >= cols) i.classList.add('gr-new');
        tr.append(h('td', null, [i]));
      }
      out.push(tr);
    }
    table.replaceChildren(...out);
    paintGrid();
  }
  // Couleur de chaque série au-dessus de son nom, valeurs non chiffrées signalées.
  function paintGrid() {
    const pie = D.isPie(spec);
    for (const i of table.querySelectorAll('input')) {
      const r = Number(i.dataset.r);
      const c = Number(i.dataset.c);
      if (r === 0 && c >= 1 && c < colCount()) i.style.boxShadow = `inset 0 3px 0 ${pie ? 'transparent' : D.colorOf(spec, spec.series[c - 1] || {}, c - 1)}`;
      if (r >= 1 && c >= 1) i.classList.toggle('gr-bad', i.value.trim() !== '' && D.num(i.value) === null);
    }
  }
  const cellInput = (r, c) => table.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
  function focusCell(r, c, end) {
    const i = cellInput(Math.max(0, Math.min(cells.length, r)), Math.max(0, Math.min(colCount(), c)));
    if (!i) return;
    i.focus();
    if (end === 'all') i.select(); else if (end !== undefined) i.setSelectionRange(end, end);
  }
  function setCell(r, c, value) {
    while (cells.length <= r) cells.push(blankRow(colCount()));
    while (colCount() <= c) cells.forEach((row) => row.push(''));
    cells[r][c] = value;
  }
  function removeRow(r) { cells.splice(r, 1); pristine = false; refresh({ grid: true, panel: true }); }
  function removeCol(c) { cells.forEach((row) => row.splice(c, 1)); spec.series.splice(c - 1, 1); pristine = false; refresh({ grid: true, panel: true }); }
  function addRow() { cells.push(blankRow(colCount())); renderGrid(); focusCell(cells.length - 1, 0); }
  function addCol() { cells.forEach((row) => row.push('')); syncData(); renderGrid(); focusCell(0, colCount() - 1); }
  function clearGrid() { cells = [['', ''], ['', '']]; spec.series = []; pristine = false; origin = ''; refresh({ grid: true, panel: true }); focusCell(0, 1); }
  function swapGrid() {
    trimCells();
    cells = cells[0].map((_, j) => cells.map((r) => r[j]));
    spec.series = [];
    pristine = false;
    refresh({ grid: true, panel: true });
  }
  // Tableau de textes posé dans la grille : en-têtes et abscisses reconnus, séries en lignes retournées.
  // Collé ailleurs que dans la première case d'une grille déjà remplie : écrit à partir de cette case.
  // Rend vrai si la grille entière a été remplacée.
  function loadRows(rows, at) {
    const empty = cells.every((r) => r.every((x) => x.trim() === ''));
    if (at && (at.r > 0 || at.c > 0) && !pristine && !empty) {
      rows.forEach((row, i) => row.forEach((x, j) => setCell(at.r + i, at.c + j, String(x ?? '').trim())));
      trimCells();
      return false;
    }
    const read = D.fromRows(rows);
    if (!read.rows.length) return false;
    let m = read.rows.map((r) => r.slice());
    if (!read.firstColumn) m = m.map((r) => ['', ...r]);
    if (!read.header) m.unshift(blankRow(m[0].length));
    if (m.length < 2) m.push(blankRow(m[0].length));
    if (m[0].length < 2) m.forEach((r) => r.push(''));
    cells = m;
    spec.series = [];
    pristine = false;
    return true;
  }
  function parseDelimited(text) {
    const lines = String(text).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
    const count = (ch) => lines.slice(0, 10).reduce((a, l) => a + l.split(ch).length - 1, 0);
    const sep = count('\t') ? '\t' : count(';') >= count(',') && count(';') ? ';' : count(',') ? ',' : '\t';
    return lines.map((l) => {
      const out = [];
      let cur = ''; let quoted = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (quoted) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch; } else if (ch === '"' && cur === '') quoted = true;
        else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
      }
      out.push(cur);
      return out.map((x) => x.trim());
    });
  }

  table.addEventListener('input', (e) => {
    const i = e.target;
    if (!i.dataset || i.dataset.r === undefined) return;
    const r = Number(i.dataset.r);
    const c = Number(i.dataset.c);
    const grew = r >= cells.length || c >= colCount();
    setCell(r, c, i.value);
    pristine = false;
    if (grew) { const at = i.selectionStart; syncData(); renderGrid(); focusCell(r, c, at); }
    refresh({ live: true, panel: grew || r === 0 });
  });
  table.addEventListener('change', () => { trimCells(); refresh({ grid: false, panel: true }); });
  table.addEventListener('focusout', (e) => {
    if (table.contains(e.relatedTarget)) return;
    const before = cells.length + '|' + colCount();
    trimCells();
    if (before !== cells.length + '|' + colCount()) refresh({ grid: true, panel: true });
  });
  table.addEventListener('keydown', (e) => {
    const i = e.target;
    if (!i.dataset || i.dataset.r === undefined) return;
    const r = Number(i.dataset.r);
    const c = Number(i.dataset.c);
    const go = (dr, dc) => { e.preventDefault(); focusCell(r + dr, c + dc, 'all'); };
    if (e.key === 'Enter') go(e.shiftKey ? -1 : 1, 0);
    else if (e.key === 'ArrowDown') go(1, 0);
    else if (e.key === 'ArrowUp') go(-1, 0);
    else if (e.key === 'ArrowLeft' && i.selectionStart === 0 && i.selectionEnd === 0 && c > 0) go(0, -1);
    else if (e.key === 'ArrowRight' && i.selectionStart === i.value.length && c < colCount()) go(0, 1);
  });
  table.addEventListener('paste', (e) => {
    const i = e.target;
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!i.dataset || i.dataset.r === undefined || !/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const all = loadRows(parseDelimited(text), { r: Number(i.dataset.r), c: Number(i.dataset.c) });
    origin = '';
    refresh({ grid: true, panel: true, advise: all });
  });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    const text = await f.text();
    pristine = true;
    loadRows(parseDelimited(text));
    origin = `Données importées : ${f.name}`;
    refresh({ grid: true, panel: true, advise: true });
  });

  // ----- Types, conseil, aperçu -----

  for (const [id, name] of D.TYPES) {
    const b = h('button', { type: 'button', title: name });
    b.dataset.type = id;
    b.innerHTML = `<svg viewBox="0 0 24 24">${TYPE_ICONS[id]}</svg><span>${id === 'nuage' ? 'Nuage' : name}</span><i hidden>Conseillé</i>`;
    b.addEventListener('click', () => setType(id));
    typesBox.append(b);
  }
  function setType(id) {
    spec.type = id;
    // (Tracé propre à une série : sans objet pour ces types.)
    if (!['courbes', 'aires', 'colonnes', 'combine'].includes(id)) spec.series.forEach((s) => { if (id !== 'nuage' || s.kind !== 'courbe') s.kind = null; });
    refresh({ panel: true });
  }
  function renderTypes() {
    for (const b of typesBox.children) {
      b.classList.toggle('on', b.dataset.type === spec.type);
      b.querySelector('i').hidden = !(advice && advice.type === b.dataset.type && hasData());
    }
  }
  const hasData = () => spec.series.some((s) => s.values.some((v) => v !== null));
  const cartesian = () => ['courbes', 'aires', 'colonnes', 'combine', 'nuage'].includes(spec.type);
  function renderHint() {
    hintBox.replaceChildren();
    const lines = [];
    if (hasData() && advice) {
      if (advice.type !== spec.type) {
        const name = D.TYPES.find(([t]) => t === advice.type)[1];
        lines.push([`Conseillé pour ces données : ${name} (${advice.reason.charAt(0).toLowerCase() + advice.reason.slice(1)}).`, 'Appliquer', () => setType(advice.type)]);
      }
      const right = advice.right.filter((i) => spec.series[i] && spec.series[i].axis !== 'droite');
      if (right.length && cartesian() && spec.type !== 'nuage' && !spec.options.stack && !spec.series.some((s) => s.axis === 'droite')) {
        const names = right.map((i) => `« ${spec.series[i].name || `Série ${i + 1}`} »`).join(', ');
        lines.push([`Ordres de grandeur différents : ${names} sur l'échelle de droite.`, 'Appliquer', () => { right.forEach((i) => { spec.series[i].axis = 'droite'; if (spec.type === 'colonnes' && !spec.series[i].kind) spec.series[i].kind = 'courbe'; }); refresh({ panel: true }); }]);
      }
    }
    for (const [text, label, action] of lines) {
      const b = h('button', { type: 'button', textContent: label });
      b.addEventListener('click', action);
      hintBox.append(h('div', null, [h('span', { textContent: text }), b]));
    }
    hintBox.hidden = !lines.length;
  }
  function fitSheet() {
    if (!spec) return;
    const w = preview.clientWidth - 36;
    const hh = preview.clientHeight - 36;
    const k = Math.min(w / D.W, hh / spec.look.height, 1.6);
    sheet.style.width = Math.max(120, Math.floor(D.W * k)) + 'px';
  }
  function renderPreview() {
    sheet.innerHTML = D.svg(spec, { parts: true });
    sheet.classList.toggle('transparent', spec.look.background === 'none');
    fitSheet();
  }
  new ResizeObserver(() => { if (dialog.open) fitSheet(); }).observe(preview);
  D.onFont(() => { if (dialog.open && spec) renderPreview(); });
  // Clic sur un élément de l'aperçu : ses réglages.
  sheet.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-part]');
    if (!el) return;
    const p = el.dataset.part;
    let m;
    if ((m = /^serie-(\d+)$/.exec(p))) { tab = 'series'; openSeries = Number(m[1]); focusAfter = `serie-${m[1]}`; } else if ((m = /^part-(\d+)$/.exec(p))) { tab = 'series'; focusAfter = `part-${m[1]}`; } else if (p === 'legende') tab = 'legende';
    else if (/^axe-/.test(p)) { tab = 'axes'; focusAfter = p; } else { tab = 'general'; focusAfter = p; }
    renderPanel();
  });

  // ----- Historique -----

  const snapshot = () => JSON.stringify({ spec, cells });
  function commit() {
    const now = snapshot();
    if (undoStack[undoStack.length - 1] === now) return;
    undoStack.push(now);
    if (undoStack.length > 200) undoStack.shift();
    redoStack = [];
    paintHistory();
  }
  function restore(text) {
    const s = JSON.parse(text);
    spec = D.normalize(s.spec);
    cells = s.cells;
    refresh({ grid: true, panel: true, live: true });
    paintHistory();
  }
  function undo() { if (undoStack.length < 2) return; redoStack.push(undoStack.pop()); restore(undoStack[undoStack.length - 1]); }
  function redo() { if (!redoStack.length) return; const s = redoStack.pop(); undoStack.push(s); restore(s); }
  function paintHistory() {
    $('[data-act="undo"]').disabled = undoStack.length < 2;
    $('[data-act="redo"]').disabled = !redoStack.length;
  }

  // Tout redessiner après un changement. live : pendant la frappe (rien n'est retenu dans l'historique) ;
  // panel, grid : refaire aussi le panneau de droite, la grille ; advise : appliquer le type conseillé.
  function refresh(opt = {}) {
    syncData();
    advice = D.suggest(spec, info);
    if (opt.advise && hasData()) spec.type = advice.type;
    if (opt.grid) renderGrid(); else paintGrid();
    originBox.textContent = origin;
    originBox.hidden = !origin;
    renderTypes();
    renderHint();
    renderPreview();
    if (opt.panel) renderPanel();
    if (!opt.live) commit();
  }

  // ----- Panneau de droite -----

  const styleThumbs = new Map();
  function styleThumb(id, look) {
    const key = id + '|' + spec.look.font;
    if (!styleThumbs.has(key)) {
      styleThumbs.set(key, D.dataUrl(D.svg({ type: 'combine', labels: ['A', 'B', 'C', 'D', 'E'], legend: { show: false }, x: { labels: false }, y: { labels: false },
        series: [{ values: [3, 5, 4, 6.5, 5.5] }, { values: [2, 3.2, 3, 4.6, 6], width: 9, marker: 'rond', markerSize: 11 }, { values: [5.5, 4.6, 5.6, 3, 2.4], kind: 'courbe', width: 9, marker: 'aucun' }],
        look: { ...look, font: spec.look.font, height: 400, size: 12 }, options: { gap: 24 } })));
    }
    return styleThumbs.get(key);
  }
  function applyLook(values) {
    Object.assign(spec.look, values);
    spec.series.forEach((s) => { s.color = null; });
    spec.options.colors = {};
  }
  const setLook = (key) => (v) => { spec.look[key] = v; };
  const setOption = (key) => (v) => { spec.options[key] = v; };

  function typeOptions() {
    const t = spec.type;
    const name = D.TYPES.find(([id]) => id === t)[1];
    const out = [];
    if (['colonnes', 'barres', 'aires', 'combine'].includes(t)) out.push(field('Empilement', seg([['', 'Aucun'], ['empile', 'Empilé'], ['cent', '100 %', 'Chaque catégorie ramenée à 100 %']], spec.options.stack, setOption('stack'))));
    if (['colonnes', 'barres', 'combine'].includes(t)) {
      out.push(field('Espace entre les barres (%)', numInput(spec.options.gap, 0, 90, 5, setOption('gap'), { int: true })),
        field('Coins arrondis', numInput(spec.look.radius, 0, 20, 1, setLook('radius'), { int: true })));
    }
    if (t === 'histogramme') {
      out.push(field('Nombre de classes', autoInput(spec.options.bins, setOption('bins'))),
        check('Effectifs en pourcentage', spec.options.percent, setOption('percent')));
    }
    if (D.isPie(spec)) {
      if (spec.series.length > 1) out.push(field('Série représentée', select(spec.series.map((s, i) => [String(i), s.name || `Série ${i + 1}`]), String(spec.options.pieSeries), (v) => { spec.options.pieSeries = Number(v); }, { panel: true })));
      out.push(field('Étiquettes', select([['pourcentage', 'Pourcentages'], ['valeur', 'Valeurs'], ['nom', 'Noms'], ['nom-pourcentage', 'Noms et pourcentages'], ['aucune', 'Aucune']], spec.options.pieLabels, setOption('pieLabels'))),
        field('Angle de départ (°)', numInput(spec.options.start, -360, 360, 15, setOption('start'), { int: true })));
      if (t === 'anneau') out.push(field('Taille du trou (%)', numInput(spec.options.hole, 10, 90, 5, setOption('hole'), { int: true })), check('Total au centre', spec.options.total, setOption('total')));
    }
    return out.length ? [section(name), ...out] : [];
  }

  function generalPanel() {
    const L = spec.look;
    const styles = h('div', { className: 'gr-styles' }, D.STYLES.map(([id, name, look]) => {
      const on = Object.keys(look).every((k) => L[k] === look[k]);
      const b = h('button', { type: 'button', title: name, className: on ? 'on' : '' }, [h('img', { src: styleThumb(id, look), alt: '' }), h('span', { textContent: name })]);
      b.addEventListener('click', () => { applyLook(look); refresh({ panel: true }); });
      return b;
    }));
    const palettes = h('div', { className: 'gr-palettes' }, D.PALETTES.map(([id, name, list]) => {
      const b = h('button', { type: 'button', title: name, className: L.palette === id ? 'on' : '' }, list.slice(0, 6).map((c) => h('i', { style: { background: c } })));
      b.addEventListener('click', () => { applyLook({ palette: id }); refresh({ panel: true }); });
      return b;
    }));
    const fonts = (window.FTDiagram ? window.FTDiagram.fonts() : ['Inter', 'Arial', 'Georgia']).slice().sort((a, b) => a.localeCompare(b));
    const ratio = RATIOS.some(([v]) => Number(v) === L.height) ? String(L.height) : '';
    return [
      section('Titres'),
      field('Titre', textInput(spec.title, (v) => { spec.title = v; }, '', 'titre')),
      field('Sous-titre', textInput(spec.subtitle, (v) => { spec.subtitle = v; }, '', 'sous-titre')),
      field('Source', textInput(spec.source, (v) => { spec.source = v; }, 'Source : …', 'source')),
      ...typeOptions(),
      section('Style'),
      styles,
      h('div', { className: 'gr-sub', textContent: 'Palette' }),
      palettes,
      section('Texte'),
      field('Police', select(fonts.map((f) => [f, f]), L.font, setLook('font'), { panel: true })),
      field('Taille du texte', numInput(L.size, 7, 28, 1, setLook('size'))),
      field('Taille du titre', numInput(L.titleSize, 8, 48, 1, setLook('titleSize'))),
      field('Titre', seg([['gauche', 'À gauche'], ['centre', 'Centré']], L.titleAlign, setLook('titleAlign'))),
      field('Couleur du texte', color(L.textColor, setLook('textColor'))),
      section('Fond et cadre'),
      field('Fond', color(L.background, setLook('background'), { none: 'Transparent', title: 'Couleur du fond' })),
      field('Zone de tracé', color(L.plot, setLook('plot'), { none: 'Sans fond', title: 'Couleur de la zone de tracé' })),
      check('Cadre autour du graphique', L.border, setLook('border')),
      section('Format'),
      field('Proportions', select([...RATIOS, ...(ratio ? [] : [['', 'Autres']])], ratio, (v) => { if (v) spec.look.height = Number(v); }, { panel: true })),
      field('Hauteur', numInput(L.height, 160, 1200, 10, setLook('height'), { int: true, panel: true }), `Hauteur du dessin, pour une largeur de ${D.W}`)
    ];
  }

  function seriesCard(s, i) {
    const kind = D.kindOf(spec, s, i);
    const t = spec.type;
    const set = (key) => (v) => { spec.series[i][key] = v; };
    const shown = D.colorOf(spec, s, i);
    const card = h('div', { className: 'gr-card' + (openSeries === i ? ' open' : '') });
    const head = h('button', { type: 'button', className: 'gr-card-head' }, [
      h('i', { style: { background: shown } }), h('span', { textContent: s.name || `Série ${i + 1}` }),
      s.axis === 'droite' && cartesian() && t !== 'nuage' ? h('em', { textContent: 'Échelle de droite' }) : null,
      h('b', { textContent: openSeries === i ? '▾' : '▸' })
    ]);
    head.dataset.name = `serie-${i}`;
    head.addEventListener('click', () => { openSeries = openSeries === i ? -1 : i; renderPanel(); });
    card.append(head);
    if (openSeries !== i) return card;
    const body = h('div', { className: 'gr-card-body' });
    const name = h('input', { type: 'text', value: s.name, placeholder: `Série ${i + 1}`, spellcheck: false });
    name.addEventListener('input', () => { cells[0][i + 1] = name.value; const g = cellInput(0, i + 1); if (g) g.value = name.value; refresh({ live: true }); });
    name.addEventListener('change', () => refresh({ panel: true }));
    body.append(field('Nom', name), field('Couleur', color(s.color, set('color'), { auto: true, shown, panel: true })));
    if (['courbes', 'aires', 'colonnes', 'combine'].includes(t)) body.append(field('Tracé', select([['', 'Selon le type'], ...D.KINDS.map((k) => [k, KIND_NAMES[k]])], s.kind || '', (v) => { spec.series[i].kind = v || null; }, { panel: true })));
    if (t === 'nuage') body.append(check('Relier les points', s.kind === 'courbe', (v) => { spec.series[i].kind = v ? 'courbe' : null; }, { panel: true }));
    if (cartesian() && t !== 'nuage') body.append(field('Échelle', seg([['gauche', 'Gauche'], ['droite', 'Droite']], s.axis, set('axis'))));
    if (kind === 'courbe' || kind === 'aire') {
      body.append(field('Épaisseur du trait', numInput(s.width, 0.5, 12, 0.5, set('width'))), field('Trait', select(DASH_NAMES, s.dash, set('dash'))),
        check('Courbe lissée', s.smooth, set('smooth')));
    }
    if (kind !== 'colonnes' && t !== 'histogramme') {
      body.append(field('Marqueurs', select(MARKER_NAMES, s.marker || '', (v) => { spec.series[i].marker = v || null; })), field('Taille des marqueurs', numInput(s.markerSize, 1, 16, 0.5, set('markerSize'))));
    }
    if (kind !== 'courbe') {
      const def = kind === 'aire' ? (spec.options.stack ? 75 : 28) : kind === 'colonnes' && t === 'histogramme' && spec.series.length > 1 ? 60 : 100;
      body.append(field('Opacité (%)', numInput(Math.round((s.opacity ?? def / 100) * 100), 0, 100, 5, (v) => { spec.series[i].opacity = v / 100; }, { int: true })));
    }
    if (kind !== 'aire') body.append(check('Étiquettes de valeurs', s.labels, set('labels')));
    if (t !== 'histogramme' && t !== 'barres') body.append(check('Courbe de tendance', s.trend, set('trend'), { title: 'Droite des moindres carrés' }));
    card.append(body);
    return card;
  }
  function seriesPanel() {
    if (D.isPie(spec)) {
      const s = spec.series[spec.options.pieSeries];
      if (!s) return [h('p', { className: 'gr-note', textContent: 'Aucune série.' })];
      const rows = spec.labels.map((name, i) => {
        if (s.values[i] === null || s.values[i] <= 0) return null;
        const row = field(name, color(spec.options.colors[i] || null, (v) => { if (v) spec.options.colors[i] = v; else delete spec.options.colors[i]; }, { auto: true, shown: D.sliceColor(spec, i), panel: true }));
        row.dataset.name = `part-${i}`;
        return row;
      });
      return [section('Couleur des parts'), ...rows];
    }
    if (!spec.series.length) return [h('p', { className: 'gr-note', textContent: 'Aucune série.' })];
    return [section('Séries'), ...spec.series.map(seriesCard)];
  }

  function axisFields(key, name) {
    const a = spec[key];
    const set = (k) => (v) => { spec[key][k] = v; };
    const zero = a.zero === null ? '' : a.zero ? 'zero' : 'libre';
    const histogram = spec.type === 'histogramme';
    const box = [section(name),
      field('Titre', textInput(a.title, set('title'), '', `axe-${key}`)),
      check('Graduations chiffrées', a.labels, set('labels')),
      check('Quadrillage', a.grid, set('grid')),
      h('div', { className: 'gr-pair' }, [field('Minimum', autoInput(a.min, set('min'))), field('Maximum', autoInput(a.max, set('max')))]),
      field('Pas des graduations', autoInput(a.step, set('step')))];
    if (!histogram) box.push(field('Origine', select([['', 'Automatique'], ['zero', 'Zéro'], ['libre', 'Ajustée aux valeurs']], zero, (v) => { spec[key].zero = v === '' ? null : v === 'zero'; })));
    box.push(field('Décimales', select([['', 'Automatiques'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']], a.decimals === null ? '' : String(a.decimals), (v) => { spec[key].decimals = v === '' ? null : Number(v); })),
      field('Unité', textInput(a.unit, set('unit'), '%, €, Md€…')));
    if (!histogram) {
      box.push(check('Échelle logarithmique', a.log, set('log'), { title: 'Valeurs strictement positives' }),
        field('Ligne de repère', autoInput(a.ref, set('ref'), 'Aucune'), 'Trait en pointillé à cette valeur (objectif, moyenne, seuil…)'),
        field('Libellé du repère', textInput(a.refLabel, set('refLabel'), 'Objectif, moyenne…')));
    }
    return box;
  }
  function axesPanel() {
    if (D.isPie(spec)) return [h('p', { className: 'gr-note', textContent: 'Ce type de graphique est sans axes.' })];
    const t = spec.type;
    const L = spec.look;
    const out = [];
    const numericLabels = spec.labels.length > 1 && spec.labels.every((l) => D.num(l) !== null);
    out.push(section(t === 'barres' ? 'Axe des catégories' : 'Axe horizontal'),
      field('Titre', textInput(spec.x.title, (v) => { spec.x.title = v; }, '', 'axe-x')),
      check(t === 'histogramme' || t === 'nuage' ? 'Graduations chiffrées' : 'Libellés', spec.x.labels, (v) => { spec.x.labels = v; }));
    if (['courbes', 'aires', 'colonnes', 'combine'].includes(t)) {
      out.push(field('Inclinaison des libellés', select([['auto', 'Automatique'], ['0', 'Horizontaux'], ['45', 'Inclinés'], ['90', 'Verticaux']], String(spec.x.angle), (v) => { spec.x.angle = v === 'auto' ? 'auto' : Number(v); })),
        check('Abscisses proportionnelles', spec.x.proportional && numericLabels, (v) => { spec.x.proportional = v; }, { disabled: !numericLabels, title: 'Abscisses chiffrées placées selon leur valeur (années irrégulières…)' }));
    }
    if (t !== 'barres') out.push(check('Quadrillage vertical', spec.x.grid, (v) => { spec.x.grid = v; }));
    const right = cartesian() && t !== 'nuage' && spec.series.some((s) => s.axis === 'droite');
    const left = !right || spec.series.some((s) => s.axis !== 'droite');
    if (left) out.push(...axisFields('y', t === 'barres' ? 'Axe des valeurs' : right ? 'Axe vertical de gauche' : 'Axe vertical'));
    if (right) out.push(...axisFields('y2', 'Axe vertical de droite'));
    else if (cartesian() && t !== 'nuage' && spec.series.length > 1) out.push(h('p', { className: 'gr-note', textContent: 'Seconde échelle : onglet Séries, réglage « Échelle » d’une série.' }));
    out.push(section('Traits'),
      field('Couleur des axes', color(L.axisColor, setLook('axisColor'))),
      field('Couleur du quadrillage', color(L.gridColor, setLook('gridColor'))),
      field('Trait du quadrillage', select([['', 'Plein'], ['tirets', 'Tirets'], ['points', 'Pointillés']], L.gridDash, setLook('gridDash'))),
      check(t === 'barres' ? 'Trait de l’axe des valeurs' : 'Trait des axes verticaux', L.axisLine, setLook('axisLine')));
    return out;
  }
  function legendPanel() {
    const count = D.isPie(spec) ? spec.labels.length : spec.series.length;
    const shown = spec.legend.show === null ? count > 1 : spec.legend.show;
    return [section('Légende'),
      check('Afficher la légende', shown, (v) => { spec.legend.show = v; }, { panel: true }),
      field('Position', seg([['haut', 'Haut'], ['bas', 'Bas'], ['gauche', 'Gauche'], ['droite', 'Droite']], spec.legend.position, (v) => { spec.legend.position = v; }, { disabled: !shown })),
      h('p', { className: 'gr-note', textContent: D.isPie(spec) ? 'La légende reprend les abscisses (première colonne des données).' : 'La légende reprend les noms des séries (première ligne des données).' })];
  }
  function renderPanel() {
    closeColors();
    const top = panel.scrollTop;
    const same = panel.dataset.tab === tab;
    for (const b of dialog.querySelectorAll('.gr-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
    panel.replaceChildren(...({ general: generalPanel, series: seriesPanel, axes: axesPanel, legende: legendPanel }[tab])().filter(Boolean));
    panel.dataset.tab = tab;
    panel.scrollTop = same ? top : 0;
    if (focusAfter) {
      const el = panel.querySelector(`[data-name="${focusAfter}"]`);
      focusAfter = null;
      if (el) { el.scrollIntoView({ block: 'nearest' }); (el.matches('input, button') ? el : el.querySelector('input, button') || el).focus({ preventScroll: true }); }
    }
  }
  dialog.querySelector('.gr-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    renderPanel();
  });

  // ----- Boutons, clavier -----

  dialog.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'cancel') dialog.close();
    else if (act === 'ok') finish();
    else if (act === 'undo') undo();
    else if (act === 'redo') redo();
    else if (act === 'maximize') dialog.classList.toggle('gr-max');
    else if (act === 'row') addRow();
    else if (act === 'col') addCol();
    else if (act === 'swap') swapGrid();
    else if (act === 'clear') clearGrid();
    else if (act === 'import') fileInput.click();
  });
  dialog.addEventListener('keydown', (e) => {
    const typing = e.target.matches && e.target.matches('input[type="text"], input:not([type]), textarea');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) {
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); finish(); }
  });
  // Échap : ferme d'abord la palette de couleurs, quitte d'abord le champ en cours.
  dialog.addEventListener('cancel', (e) => {
    if (!colorPop.hidden) { e.preventDefault(); closeColors(); return; }
    const a = document.activeElement;
    if (a && dialog.contains(a) && a.matches('input[type="text"], input:not([type]), select')) { e.preventDefault(); a.blur(); }
  });

  // ----- Ouvrir, valider -----

  function lastLook() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      return saved && typeof saved === 'object' ? saved : {};
    } catch { return {}; }
  }
  function keepLook() {
    const { height, radius, ...look } = spec.look;
    try { localStorage.setItem(KEY, JSON.stringify({ look, legend: { position: spec.legend.position } })); } catch { /* réglage non gardé */ }
  }
  function specOf(box) {
    if (!box || !box.dataset || box.dataset.chart === undefined) return null;
    try { const s = JSON.parse(box.dataset.chart); return s && typeof s === 'object' ? D.normalize(s) : null; } catch { return null; }
  }
  function cellsOf(c) {
    const generated = c.labels.every((l, i) => l === String(i + 1));
    const text = (v) => (v === null ? '' : D.fmt(v, Math.min(6, (String(v).split('.')[1] || '').length), false));
    const out = [['', ...c.series.map((s) => s.name)], ...c.labels.map((l, i) => [generated ? '' : l, ...c.series.map((s) => text(s.values[i]))])];
    if (out.length < 2) out.push(blankRow(out[0].length));
    if (out[0].length < 2) out.forEach((r) => r.push(''));
    return out;
  }

  function open(box, init = {}) {
    target = box && box.dataset && box.dataset.chart !== undefined ? box : null;
    const sel = window.getSelection();
    savedRange = sel.rangeCount && editor.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    origin = '';
    tab = 'general';
    openSeries = 0;
    undoStack = [];
    redoStack = [];
    let advise = false;
    const saved = target ? specOf(target) : null;
    if (saved) {
      spec = saved;
      cells = cellsOf(spec);
      pristine = false;
    } else if (init.spec) {
      spec = D.normalize(init.spec);
      cells = cellsOf(spec);
      pristine = false;
    } else {
      spec = D.normalize({ ...lastLook() });
      const picked = init.rows ? { rows: init.rows, from: init.from || '' } : selectionRows();
      if (picked) {
        pristine = true;
        loadRows(picked.rows);
        origin = { cases: 'Données reprises des cases sélectionnées.', tableau: 'Données reprises du tableau.', texte: 'Données reprises du texte sélectionné.' }[picked.from] || '';
        advise = true;
      } else {
        cells = SAMPLE.map((r) => r.slice());
        pristine = true;
      }
    }
    $('[data-act="ok"]').textContent = target ? 'Valider' : 'Insérer le graphique';
    dialog.showModal();
    refresh({ grid: true, panel: true, advise });
    if (!target && !advise) focusCell(1, 1, 'all');
  }

  const imageOf = (c) => window.FTLayout.imageUrl(D.dataUrl(D.svg(c)));
  // Graphique du document redessiné (même largeur dans la page ; un étirement à la souris suit les proportions).
  function redraw(box, c) {
    const img = box.querySelector('img');
    if (!img) return;
    const before = specOf(box);
    const ar = parseFloat(box.style.getPropertyValue('--ar'));
    if (ar && before) box.style.setProperty('--ar', String(Math.round((ar / (D.W / before.look.height)) * (D.W / c.look.height) * 10000) / 10000));
    img.src = imageOf(c);
    img.alt = c.title || '';
    box.dataset.chart = JSON.stringify(D.compact(c));
  }
  async function finish() {
    trimCells();
    syncData();
    if (!hasData()) { dialog.close(); return; }
    const c = D.normalize(spec);
    await D.ready(c);
    keepLook();
    dialog.close();
    S().checkpoint();
    if (target && target.isConnected) {
      redraw(target, c);
      S().changed();
      return;
    }
    if (savedRange) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
    place(c);
    S().changed();
  }
  // L'objet du graphique, non posé.
  function build(c, opt = {}) {
    const box = window.FTLayout.makeImage(imageOf(c), D.W);
    box.dataset.chart = JSON.stringify(D.compact(c));
    box.classList.add('ft-chart');
    box.querySelector('img').alt = c.title || '';
    if (opt.width) box.style.width = Math.max(10, Math.min(100, Math.round(opt.width))) + '%';
    if (opt.caption) {
      box.dataset.num = 'figure';
      const cap = document.createElement('span');
      cap.className = 'ft-caption';
      cap.textContent = String(opt.caption);
      box.append(cap);
    }
    return box;
  }
  function place(c, opt) {
    const box = build(c, opt);
    S().insertBlockObject(box);
    return box;
  }

  // Pour un script : modèle prêt à dessiner (type conseillé si le modèle n'en nomme pas, polices chargées),
  // ou null sans valeur à tracer.
  async function prepare(input) {
    const c = D.normalize(input);
    if (input && !D.TYPES.some(([t]) => t === input.type)) c.type = D.suggest(c, Array.isArray(input.rows) ? D.fromRows(input.rows) : {}).type;
    if (!c.series.some((s) => s.values.some((v) => v !== null))) return null;
    await D.ready(c);
    return c;
  }
  // Pour un script : l'objet du graphique, à poser soi-même dans un passage.
  async function element(input, opt = {}) {
    const c = await prepare(input);
    return c ? build(c, opt) : null;
  }
  // Pour un script : pose un graphique à l'endroit du curseur.
  async function insert(input, opt = {}) {
    const c = await prepare(input);
    if (!c) return false;
    S().checkpoint();
    place(c, opt);
    S().changed();
    if (window.FTCaptions && window.FTCaptions.refresh && opt.caption) window.FTCaptions.refresh();
    return true;
  }
  function update(box, input) {
    if (!specOf(box)) return false;
    const c = D.normalize(input);
    S().checkpoint();
    redraw(box, c);
    S().changed();
    return true;
  }

  const btn = document.getElementById('chart-btn');
  if (btn) {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => open(null));
  }

  window.FTGraphiques = {
    open,
    insert,
    element,
    update,
    specOf,
    lastLook,
    selectionRows,
    rowsFromText,
    svg: D.svg,
    normalize: D.normalize,
    compact: D.compact,
    suggest: D.suggest,
    fromRows: D.fromRows,
    types: () => D.TYPES.map(([id, name]) => ({ id, name })),
    // Pour le banc d'essai.
    current: () => (spec ? JSON.parse(JSON.stringify(spec)) : null),
    cells: () => cells.map((r) => r.slice())
  };
})();
