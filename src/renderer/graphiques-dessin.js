// Graphiques : description et dessin. Un graphique est un objet simple (voir « Modèle ») ; ce fichier le
// complète (normalize), en fait un dessin SVG autonome (svg), lit un tableau de textes (fromRows) et conseille
// un type de graphique d'après les données (suggest). La fenêtre de l'outil et l'insertion dans le document
// sont dans graphiques.js.
//
// Modèle (toutes les clés sont facultatives sauf les données) :
//   {
//     v: 1,
//     type: 'courbes' | 'aires' | 'colonnes' | 'barres' | 'combine' | 'histogramme' | 'secteurs' | 'anneau' | 'nuage',
//     labels: ['2021', '2022', …],                 // abscisses (catégories, dates ou nombres)
//     series: [{
//       name: 'Investissement', values: [1.2, null, 3],
//       color: '#2e86c1',                           // sinon : couleur de la palette
//       kind: 'courbe' | 'colonnes' | 'aire' | 'points',   // tracé propre à la série (sinon : celui du type)
//       axis: 'gauche' | 'droite',                  // échelle de gauche ou de droite
//       width: 2.5, dash: '' | 'tirets' | 'points' | 'mixte',
//       marker: 'aucun' | 'rond' | 'carre' | 'losange' | 'triangle' | 'croix', markerSize: 4,
//       smooth: false, opacity: 0.25, labels: false, trend: false
//     }],
//     title: '', subtitle: '', source: '',
//     legend: { show: null (automatique) | true | false, position: 'haut' | 'bas' | 'gauche' | 'droite' },
//     x:  { title, labels, grid, angle: 'auto' | 0 | 45 | 90, proportional },
//     y:  { title, labels, grid, min, max, step, decimals, unit, log, zero: null (automatique) | true | false,
//           ref, refLabel (ligne de repère : valeur et libellé) },
//     y2: { … comme y : échelle de droite },
//     look: { palette, font, size, titleSize, titleAlign, textColor, background, plot, axisColor, gridColor,
//             gridDash, axisLine, border, height, radius },
//     options: { stack: '' | 'empile' | 'cent', gap, bins, percent, pieLabels, pieSeries, hole, start, total,
//                colors: { rang de la part: couleur } }
//   }
// Le dessin fait toujours 640 unités de large ; look.height donne sa hauteur.
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const W = 640;
  const FALLBACK = 'Segoe UI, Arial, sans-serif';

  const TYPES = [
    ['courbes', 'Courbes'], ['aires', 'Aires'], ['colonnes', 'Colonnes'], ['barres', 'Barres'], ['combine', 'Combiné'],
    ['histogramme', 'Histogramme'], ['secteurs', 'Secteurs'], ['anneau', 'Anneau'], ['nuage', 'Nuage de points']
  ];
  const PALETTES = [
    ['tomatoes', 'Tomatoes', ['#2e86c1', '#e74c3c', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#7f8c8d', '#d35400']],
    ['sobre', 'Sobre', ['#1f3a5f', '#4f7cac', '#9db4c8', '#6b6b6b', '#b0b0b0', '#2b2b2b', '#7d94a8', '#c9d3dc']],
    ['contraste', 'Contraste', ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9', '#000000', '#999999']],
    ['pastel', 'Pastel', ['#7fb3d5', '#f1948a', '#82e0aa', '#f8c471', '#c39bd3', '#76d7c4', '#b2babb', '#f0b27a']],
    ['carmin', 'Carmin', ['#af1d26', '#3d3d3d', '#d98880', '#8c8c8c', '#7e1119', '#c9c9c9', '#e6b0aa', '#5d5d5d']],
    ['terre', 'Terre', ['#8d5a2b', '#5b7553', '#c68642', '#bc4749', '#a3b18a', '#6c584c', '#dda15e', '#3a5a40']],
    ['ocean', 'Océan', ['#0b3954', '#087e8b', '#3ca6a6', '#bfd7ea', '#ff5a5f', '#c81d25', '#5c7c8a', '#94b0c2']],
    ['gris', 'Noir et blanc', ['#1a1a1a', '#6e6e6e', '#a8a8a8', '#404040', '#8b8b8b', '#c6c6c6', '#2e2e2e', '#575757']],
    ['vif', 'Vif', ['#4cc9f0', '#f72585', '#b5e48c', '#ffd166', '#b388eb', '#06d6a0', '#f4a261', '#e9ecef']]
  ];
  const paletteOf = (id) => (PALETTES.find((p) => p[0] === id) || PALETTES[0])[2];
  // Styles prêts : palette, fonds, traits.
  const STYLES = [
    ['clair', 'Clair', { palette: 'tomatoes', textColor: '#262626', background: '#ffffff', plot: 'none', axisColor: '#666666', gridColor: '#e2e2e2', gridDash: '', axisLine: true, border: false }],
    ['sobre', 'Sobre', { palette: 'sobre', textColor: '#1f2933', background: '#ffffff', plot: 'none', axisColor: '#1f2933', gridColor: '#e6e9ec', gridDash: '', axisLine: true, border: false }],
    ['minimal', 'Minimal', { palette: 'contraste', textColor: '#333333', background: '#ffffff', plot: 'none', axisColor: '#999999', gridColor: '#dddddd', gridDash: 'points', axisLine: false, border: false }],
    ['presse', 'Presse', { palette: 'carmin', textColor: '#1a1a1a', background: '#f7f5f0', plot: 'none', axisColor: '#1a1a1a', gridColor: '#dcd8cf', gridDash: '', axisLine: true, border: false }],
    ['cadre', 'Encadré', { palette: 'ocean', textColor: '#1b2a33', background: '#ffffff', plot: '#f4f7f9', axisColor: '#5c7c8a', gridColor: '#ffffff', gridDash: '', axisLine: false, border: true }],
    ['pastel', 'Pastel', { palette: 'pastel', textColor: '#4a4a4a', background: '#ffffff', plot: 'none', axisColor: '#9a9a9a', gridColor: '#eeeeee', gridDash: 'tirets', axisLine: true, border: false }],
    ['terre', 'Terre', { palette: 'terre', textColor: '#3b2f25', background: '#fbf8f3', plot: 'none', axisColor: '#6c584c', gridColor: '#e8dfd2', gridDash: '', axisLine: true, border: false }],
    ['nb', 'Noir et blanc', { palette: 'gris', textColor: '#000000', background: '#ffffff', plot: 'none', axisColor: '#000000', gridColor: '#d0d0d0', gridDash: 'points', axisLine: true, border: false }],
    ['sombre', 'Sombre', { palette: 'vif', textColor: '#e8eaed', background: '#1f2430', plot: 'none', axisColor: '#9aa0a6', gridColor: '#394050', gridDash: '', axisLine: true, border: false }]
  ];

  const AXIS = { title: '', labels: true, grid: true, min: null, max: null, step: null, decimals: null, unit: '', log: false, zero: null, ref: null, refLabel: '' };
  const DEFAULTS = {
    v: 1,
    type: 'colonnes',
    labels: [],
    series: [],
    title: '',
    subtitle: '',
    source: '',
    legend: { show: null, position: 'bas' },
    x: { title: '', labels: true, grid: false, angle: 'auto', proportional: false },
    y: { ...AXIS },
    y2: { ...AXIS, grid: false },
    look: { palette: 'tomatoes', font: 'Inter', size: 12, titleSize: 17, titleAlign: 'gauche', textColor: '#262626', background: '#ffffff', plot: 'none',
      axisColor: '#666666', gridColor: '#e2e2e2', gridDash: '', axisLine: true, border: false, height: 400, radius: 0 },
    options: { stack: '', gap: 30, bins: null, percent: false, pieLabels: 'pourcentage', pieSeries: 0, hole: 55, start: 0, total: false, colors: {} }
  };
  const SERIES = { name: '', values: [], color: null, kind: null, axis: 'gauche', width: 2.5, dash: '', marker: null, markerSize: 4, smooth: false, opacity: null, labels: false, trend: false };
  const ENUMS = {
    'legend.position': ['bas', 'haut', 'gauche', 'droite'],
    'x.angle': ['auto', 0, 45, 90],
    'look.titleAlign': ['gauche', 'centre'],
    'look.gridDash': ['', 'tirets', 'points'],
    'options.stack': ['', 'empile', 'cent'],
    'options.pieLabels': ['pourcentage', 'valeur', 'nom', 'nom-pourcentage', 'aucune']
  };
  const KINDS = ['courbe', 'colonnes', 'aire', 'points'];
  const DASHES = ['', 'tirets', 'points', 'mixte'];
  const MARKERS = ['aucun', 'rond', 'carre', 'losange', 'triangle', 'croix'];
  const LIMITS = { 'look.size': [7, 28], 'look.titleSize': [8, 48], 'look.height': [160, 1200], 'look.radius': [0, 20], 'options.gap': [0, 90],
    'options.hole': [10, 90], 'options.start': [-360, 360] };

  const isColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const r1 = (v) => (Math.round(v * 10) / 10).toString();

  // ----- Nombres -----

  // Nombre écrit dans un texte : « 1 234,5 », « 12 % », « −3 », « 1.5 », « 2,5 Md€ »… ; null sinon.
  function num(text) {
    if (typeof text === 'number') return Number.isFinite(text) ? text : null;
    let s = String(text ?? '').replace(/[\s   ]/g, '').replace(/[−–]/g, '-');
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s);
    if (neg) s = s.slice(1, -1);
    s = s.replace(/^[€$£]/, '').replace(/[%‰€$£]$/, '').replace(/(?<=\d)[a-zµ°²³/.]{1,6}$/i, (u) => (/^e\d/i.test(u) ? u : ''));
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if ((s.match(/,/g) || []).length > 1) s = s.replace(/,/g, '');
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    else s = s.replace(',', '.');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
    const v = parseFloat(s);
    return Number.isFinite(v) ? (neg ? -v : v) : null;
  }
  // Nombre affiché : virgule, milliers séparés par une espace insécable, signe moins typographique.
  function fmt(v, decimals, group = true) {
    if (v === null || !Number.isFinite(v)) return '';
    const d = clamp(decimals ?? 0, 0, 8);
    let [int, frac] = Math.abs(v).toFixed(d).split('.');
    if (group && int.length > 4) int = int.replace(/\B(?=(\d{3})+$)/g, ' ');
    const zero = Number(Math.abs(v).toFixed(d)) === 0;
    return (v < 0 && !zero ? '−' : '') + int + (frac ? ',' + frac : '');
  }
  // Décimales utiles pour écrire un nombre (jusqu'à 6).
  function decimalsOf(v) {
    for (let d = 0; d <= 6; d++) if (Math.abs(v - Number(v.toFixed(d))) < Math.abs(v) * 1e-9 + 1e-12) return d;
    return 6;
  }
  // Graduations rondes entre deux valeurs.
  function niceStep(span, count) {
    const raw = span / Math.max(1, count);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  }
  function scaleOf(lo, hi, a, count, exact) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1; }
    if (a.log && lo > 0) {
      let p0 = Math.floor(Math.log10(lo) + 1e-9);
      let p1 = Math.ceil(Math.log10(hi) - 1e-9);
      if (a.min > 0) p0 = Math.log10(a.min);
      if (a.max > 0 && a.max > 10 ** p0) p1 = Math.log10(a.max);
      if (p1 <= p0) p1 = p0 + 1;
      const ticks = [];
      const every = Math.max(1, Math.ceil((p1 - p0) / 8));
      for (let p = Math.ceil(p0); p <= p1 + 1e-9; p += every) ticks.push(10 ** p);
      return { min: 10 ** p0, max: 10 ** p1, ticks, log: true, decimals: Math.max(0, -Math.floor(p0)), at: (v) => (v > 0 ? (Math.log10(v) - p0) / (p1 - p0) : 0) };
    }
    if (a.min !== null) lo = a.min;
    if (a.max !== null) hi = a.max;
    if (hi < lo) [lo, hi] = [hi, lo];
    if (hi === lo) { const pad = Math.abs(lo) || 1; lo = a.min !== null ? lo : lo - (lo > 0 ? Math.min(lo, pad) : pad); hi = a.max !== null && a.min === null ? hi : hi + pad; if (hi === lo) hi = lo + 1; }
    let step = a.step > 0 ? a.step : niceStep(hi - lo, count);
    if ((hi - lo) / step > 60) step = niceStep(hi - lo, count);
    const min = a.min !== null || exact ? lo : Math.floor(lo / step + 1e-9) * step;
    const max = a.max !== null || exact ? hi : Math.ceil(hi / step - 1e-9) * step;
    const ticks = [];
    for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
    return { min, max, step, ticks, decimals: Math.max(decimalsOf(step), a.min !== null ? Math.min(3, decimalsOf(min)) : 0), at: (v) => (v - min) / (max - min || 1) };
  }

  // ----- Modèle -----

  function fill(def, val, path) {
    const out = {};
    const src = val && typeof val === 'object' && !Array.isArray(val) ? val : {};
    for (const k of Object.keys(def)) {
      const d = def[k];
      const v = src[k];
      const p = path ? `${path}.${k}` : k;
      if (k === 'colors') { out[k] = {}; if (v && typeof v === 'object') for (const [i, c] of Object.entries(v)) if (isColor(c) && /^\d+$/.test(i)) out[k][i] = c.toLowerCase(); continue; }
      if (d && typeof d === 'object' && !Array.isArray(d)) { out[k] = fill(d, v, p); continue; }
      let x = d;
      if (ENUMS[p]) x = ENUMS[p].includes(v) ? v : ENUMS[p].includes(Number(v)) && v !== '' && v !== null ? Number(v) : d;
      else if (typeof d === 'boolean') x = typeof v === 'boolean' ? v : d;
      else if (typeof d === 'number') x = Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d;
      else if (typeof d === 'string') x = typeof v === 'string' || typeof v === 'number' ? String(v) : d;
      else if (d === null) x = typeof v === 'boolean' ? v : v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null;
      if (LIMITS[p] && typeof x === 'number') x = clamp(x, LIMITS[p][0], LIMITS[p][1]);
      if (/Color$|^look\.(background|plot)$/.test(p)) x = isColor(v) ? v.toLowerCase() : v === 'none' && /background|plot/.test(p) ? 'none' : d;
      out[k] = x;
    }
    return out;
  }
  function normalize(input) {
    let s = input && typeof input === 'object' ? input : {};
    if (Array.isArray(s.rows) && !Array.isArray(s.series)) s = { ...s, ...fromRows(s.rows) };
    const c = fill(DEFAULTS, s, '');
    c.v = 1;
    c.type = TYPES.some(([t]) => t === s.type) ? s.type : DEFAULTS.type;
    if (!PALETTES.some(([p]) => p === c.look.palette)) c.look.palette = DEFAULTS.look.palette;
    for (const a of [c.y, c.y2]) {
      if (typeof a.zero !== 'boolean') a.zero = null;
      if (a.decimals !== null) a.decimals = clamp(Math.round(a.decimals), 0, 6);
      for (const k of ['min', 'max', 'step', 'ref']) if (typeof a[k] !== 'number') a[k] = null;
      if (a.step !== null && a.step <= 0) a.step = null;
    }
    if (typeof c.legend.show !== 'boolean') c.legend.show = null;
    if (c.options.bins !== null) c.options.bins = clamp(Math.round(c.options.bins), 2, 100);
    const series = Array.isArray(s.series) ? s.series.filter((x) => x && typeof x === 'object') : [];
    let n = Array.isArray(s.labels) ? s.labels.length : 0;
    for (const x of series) if (Array.isArray(x.values)) n = Math.max(n, x.values.length);
    n = Math.min(n, 5000);
    c.labels = Array.from({ length: n }, (_, i) => (Array.isArray(s.labels) && s.labels[i] != null ? String(s.labels[i]) : String(i + 1)));
    c.series = series.slice(0, 40).map((x) => {
      const o = fill(SERIES, x, 'series');
      o.values = Array.from({ length: n }, (_, i) => (Array.isArray(x.values) ? num(x.values[i]) : null));
      o.color = isColor(x.color) ? x.color.toLowerCase() : null;
      o.kind = KINDS.includes(x.kind) ? x.kind : null;
      o.axis = x.axis === 'droite' ? 'droite' : 'gauche';
      o.dash = DASHES.includes(x.dash) ? x.dash : '';
      o.marker = MARKERS.includes(x.marker) ? x.marker : null;
      o.width = clamp(o.width, 0.5, 12);
      o.markerSize = clamp(o.markerSize, 1, 16);
      o.opacity = typeof x.opacity === 'number' && Number.isFinite(x.opacity) ? clamp(x.opacity, 0, 1) : null;
      return o;
    });
    c.options.pieSeries = clamp(Math.round(c.options.pieSeries), 0, Math.max(0, c.series.length - 1));
    return c;
  }
  // Le même modèle sans ce qui vaut la valeur d'origine (forme rangée dans le document).
  function compact(input) {
    const c = normalize(input);
    const diff = (val, def) => {
      const o = {};
      for (const k of Object.keys(val)) {
        const v = val[k];
        const d = def ? def[k] : undefined;
        if (v && typeof v === 'object' && !Array.isArray(v)) { const sub = diff(v, d && typeof d === 'object' ? d : {}); if (Object.keys(sub).length) o[k] = sub; } else if (Array.isArray(v) || v !== d) o[k] = v;
      }
      return o;
    };
    const { labels, series, v, type, ...rest } = c;
    return { v: 1, type, ...diff(rest, DEFAULTS), labels, series: series.map(({ name, values, ...style }) => ({ name, values, ...diff(style, SERIES) })) };
  }

  // ----- Lecture d'un tableau de textes -----

  const MONTH = '(janv?|f[ée]vr?|mars?|avr|mai|juin|juil|ao[uû]t?|sept?|oct|nov|d[ée]c|jan|feb|apr|may|jun|jul|aug|dec)[a-zéû]*\\.?';
  const TIME = [/^(1[5-9]|20|21)\d{2}$/, /^\d{4}[-/ ]?[TQStqs]\d$/, /^[TQStqs]\d[-/ ]?\d{2,4}$/, new RegExp(`^(\\d{1,2} )?${MONTH}( ?\\d{2,4})?$`, 'i'), /^\d{1,2}\/\d{4}$/, /^\d{4}-\d{1,2}(-\d{1,2})?$/,
    /^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}$/, /^(lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?$/i];
  const isTime = (t) => TIME.some((re) => re.test(String(t).trim()));
  const timeLike = (list) => list.length > 1 && list.filter(isTime).length >= list.length * 0.8;

  // Tableau de textes (lignes de cases) -> { labels, series, header, firstColumn, transposed }.
  // La première ligne donne les noms des séries si elle n'est pas chiffrée ; la première colonne donne les
  // abscisses si elle n'est pas chiffrée (ou si ce sont des années). Des séries écrites en lignes (dates en
  // première ligne) sont retournées.
  function fromRows(input, opt = {}) {
    let rows = (Array.isArray(input) ? input : []).map((r) => (Array.isArray(r) ? r : [r]).map((x) => (x == null ? '' : String(x).replace(/\s+/g, ' ').trim())));
    rows = rows.filter((r) => r.some((x) => x !== ''));
    let cols = Math.max(0, ...rows.map((r) => r.length));
    rows = rows.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ''));
    for (let j = cols - 1; j >= 0; j--) if (rows.every((r) => r[j] === '')) { rows.forEach((r) => r.splice(j, 1)); cols--; }
    if (!rows.length || !cols) return { labels: [], series: [], header: false, firstColumn: false, transposed: false, rows: [] };
    const numeric = (list) => { const full = list.filter((x) => x !== ''); return full.length > 0 && full.filter((x) => num(x) !== null).length >= full.length * 0.7; };
    const headerOf = (rs) => rs.length > 1 && !numeric(rs[0].slice(rs[0].length > 1 ? 1 : 0)) && rs.slice(1).some((r) => numeric(r.slice(1).length ? r.slice(1) : r));
    let transposed = false;
    // Séries en lignes : dates en première ligne, noms en première colonne.
    if (opt.transpose !== false && rows.length > 1 && cols > 2 && timeLike(rows[0].slice(1)) && !numeric(rows.slice(1).map((r) => r[0])) && !timeLike(rows.slice(1).map((r) => r[0]))) {
      rows = rows[0].map((_, j) => rows.map((r) => r[j]));
      cols = rows[0].length;
      transposed = true;
    }
    let header = opt.header === undefined ? headerOf(rows) || (rows.length > 1 && timeLike(rows.slice(1).map((r) => r[0])) && num(rows[0][0]) === null && !isTime(rows[0][0]) && cols > 1 && !numeric(rows[0].slice(1))) : !!opt.header;
    // (Une seule ligne de titres possible : « Année ; PIB » au-dessus de nombres.)
    if (opt.header === undefined && !header && rows.length > 2 && rows[0].every((x) => x === '' || num(x) === null)) header = true;
    const body = header ? rows.slice(1) : rows;
    const first = body.map((r) => r[0]);
    const yearly = first.length > 1 && first.every((x) => /^(1[5-9]|20|21)\d{2}$/.test(x));
    const firstColumn = opt.firstColumn === undefined ? cols > 1 && (!numeric(first) || timeLike(first) || yearly) : !!opt.firstColumn;
    const from = firstColumn ? 1 : 0;
    const labels = body.map((r, i) => (firstColumn ? r[0] : String(i + 1)));
    const series = [];
    for (let j = from; j < cols; j++) series.push({ name: header ? rows[0][j] : cols - from > 1 ? `Série ${j - from + 1}` : '', values: body.map((r) => num(r[j])) });
    return { labels, series, header, firstColumn, transposed, rows, percent: rows.some((r) => r.some((x) => /\d\s?%$/.test(x))) || (header && rows[0].some((x) => /%|pourcent|part\b/i.test(x))), numericLabels: cols > 1 && !firstColumn ? false : numeric(first) && !timeLike(first) };
  }

  // ----- Type conseillé -----

  // { type, reason, right: [rangs des séries à placer sur l'échelle de droite] }.
  function suggest(input, info = {}) {
    const c = normalize(input);
    const series = c.series.filter((s) => s.values.some((v) => v !== null));
    const n = c.labels.length;
    const out = { type: 'colonnes', reason: 'Comparaison entre catégories', right: [] };
    if (!series.length || !n) return out;
    const generated = info.firstColumn === false || c.labels.every((l, i) => l === String(i + 1));
    const xs = c.labels.map(num);
    const numericX = !generated && xs.every((v) => v !== null);
    const time = !generated && timeLike(c.labels);
    const mags = series.map((s) => Math.max(...s.values.filter((v) => v !== null).map(Math.abs)));
    if (series.length > 1 && series.length <= 4 && mags.every((m) => m > 0)) {
      const ref = mags[0];
      c.series.forEach((s, i) => { const k = series.indexOf(s); if (k > 0 && (mags[k] / ref >= 8 || ref / mags[k] >= 8)) out.right.push(i); });
      if (out.right.length === series.length - 1 && series.length > 2) out.right = [];
    }
    const longest = Math.max(...c.labels.map((l) => l.length));
    if (generated && series.length === 1 && n >= 12) return { ...out, type: 'histogramme', reason: "Distribution d'une variable", right: [] };
    if (time) return n >= 7 ? { ...out, type: 'courbes', reason: 'Série temporelle' } : { ...out, type: 'colonnes', reason: 'Quelques périodes à comparer' };
    if (numericX && n >= 5 && new Set(xs).size > n * 0.6) return { ...out, type: 'nuage', reason: 'Relation entre deux variables chiffrées', right: [] };
    if (series.length === 1 && n >= 2 && n <= 6) {
      const vals = series[0].values;
      const total = vals.reduce((a, v) => a + (v || 0), 0);
      if (vals.every((v) => v !== null && v > 0) && (Math.abs(total - 100) < 1.5 || Math.abs(total - 1) < 0.015 || info.percent)) return { ...out, type: 'secteurs', reason: "Parts d'un total", right: [] };
    }
    if (n > 8 || longest > 14) return { ...out, type: 'barres', reason: n > 8 ? 'Catégories nombreuses' : 'Libellés longs', right: [] };
    return out;
  }

  // ----- Mesure du texte -----

  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  const pending = new Map();
  let onFont = null;
  const fontSpec = (size, font, bold, italic) => `${italic ? 'italic ' : ''}${bold ? '700 ' : ''}${size}px "${font}", "Segoe UI", Arial, sans-serif`;
  function tw(text, size, font, bold) {
    if (!ctx) return String(text).length * size * 0.56;
    const spec = fontSpec(size, font, bold);
    ctx.font = spec;
    const key = `${bold ? '700 ' : ''}16px "${font}"`;
    if (document.fonts && !pending.has(key) && !document.fonts.check(key)) {
      pending.set(key, document.fonts.load(key).then(() => { if (onFont) onFont(); }).catch(() => {}));
    }
    return ctx.measureText(String(text)).width;
  }
  // Polices du graphique prêtes (mesures justes) : à attendre avant un dessin définitif.
  function ready(input) {
    const c = normalize(input);
    if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
    return Promise.all([`16px "${c.look.font}"`, `700 16px "${c.look.font}"`].map((k) => document.fonts.load(k).catch(() => {}))).then(() => {});
  }
  function cut(text, max, size, font, bold) {
    let t = String(text);
    if (tw(t, size, font, bold) <= max) return t;
    while (t.length > 1 && tw(t + '…', size, font, bold) > max) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  }
  function wrap(text, max, size, font, bold, lines) {
    const out = [];
    let line = '';
    for (const word of String(text).split(/\s+/)) {
      const test = line ? line + ' ' + word : word;
      if (line && tw(test, size, font, bold) > max) { out.push(line); line = word; } else line = test;
    }
    if (line) out.push(line);
    if (out.length > lines) { const rest = out.slice(lines - 1).join(' '); out.length = lines - 1; out.push(cut(rest, max, size, font, bold)); }
    return out.map((l) => cut(l, max, size, font, bold));
  }

  // ----- Couleurs -----

  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const hex = (a) => '#' + a.map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a); const y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const luma = (c) => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const inkOn = (c) => (luma(c) > 0.6 ? '#1a1a1a' : '#ffffff');

  // ----- Tracés -----

  const dashOf = (dash, w) => ({ tirets: `${r1(w * 3.2)},${r1(w * 2.4)}`, points: `${r1(Math.max(1, w * 0.1))},${r1(w * 2)}`, mixte: `${r1(w * 4)},${r1(w * 2)},${r1(w)},${r1(w * 2)}` }[dash] || '');
  const pt = (p) => `${r1(p[0])},${r1(p[1])}`;
  // Courbe lissée sans dépassement (pentes monotones) : suite de « C » depuis le premier point.
  function smoothPath(pts) {
    const n = pts.length;
    if (n < 3) return pts.slice(1).map((p) => 'L' + pt(p)).join('');
    const dx = []; const m = []; const t = [];
    for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0] || 1e-6); m.push((pts[i + 1][1] - pts[i][1]) / dx[i]); }
    t.push(m[0]);
    for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i]));
    t.push(m[n - 2]);
    let d = '';
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += `C${pt([pts[i][0] + h, pts[i][1] + t[i] * h])} ${pt([pts[i + 1][0] - h, pts[i + 1][1] - t[i + 1] * h])} ${pt(pts[i + 1])}`;
    }
    return d;
  }
  const follow = (pts, smooth) => (smooth ? smoothPath(pts) : pts.slice(1).map((p) => 'L' + pt(p)).join(''));
  // Suites de points sans trou.
  function runs(points) {
    const out = [];
    let cur = [];
    for (const p of points) { if (p) cur.push(p); else if (cur.length) { out.push(cur); cur = []; } }
    if (cur.length) out.push(cur);
    return out;
  }
  function markerPath(kind, x, y, r) {
    const f = (a) => a.map(r1).join(',');
    switch (kind) {
      case 'carre': return `<rect x="${r1(x - r * 0.88)}" y="${r1(y - r * 0.88)}" width="${r1(r * 1.76)}" height="${r1(r * 1.76)}"/>`;
      case 'losange': return `<path d="M${f([x, y - r * 1.2])}L${f([x + r * 1.2, y])}L${f([x, y + r * 1.2])}L${f([x - r * 1.2, y])}Z"/>`;
      case 'triangle': return `<path d="M${f([x, y - r * 1.2])}L${f([x + r * 1.15, y + r * 0.85])}L${f([x - r * 1.15, y + r * 0.85])}Z"/>`;
      case 'croix': return `<path d="M${f([x - r, y - r])}L${f([x + r, y + r])}M${f([x + r, y - r])}L${f([x - r, y + r])}" fill="none" stroke-width="${r1(Math.max(1.2, r * 0.45))}"/>`;
      default: return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}"/>`;
    }
  }

  // ----- Dessin -----

  const kindOf = (c, s, i) => {
    if (c.type === 'nuage') return s.kind === 'courbe' ? 'courbe' : 'points';
    if (c.type === 'barres') return 'colonnes';
    if (c.type === 'histogramme') return 'colonnes';
    return s.kind || { courbes: 'courbe', aires: 'aire', colonnes: 'colonnes', combine: i === 0 ? 'colonnes' : 'courbe' }[c.type] || 'colonnes';
  };
  const colorOf = (c, s, i) => s.color || paletteOf(c.look.palette)[i % paletteOf(c.look.palette).length];
  const isPie = (c) => c.type === 'secteurs' || c.type === 'anneau';
  const sliceColor = (c, i) => c.options.colors[i] || paletteOf(c.look.palette)[i % paletteOf(c.look.palette).length];

  let seq = 0;
  function svg(input, opt = {}) {
    const c = normalize(input);
    const clip = `ftg-zone-${++seq}`;
    const L = c.look;
    const H = L.height;
    const base = L.size;
    const font = L.font;
    const paper = L.background === 'none' ? '#ffffff' : L.background;
    const muted = mix(L.textColor, paper, 0.32);
    const part = (name) => (opt.parts ? ` data-part="${name}"` : '');
    const out = [];
    const text = (str, x, y, o = {}) => {
      const size = o.size || base;
      out.push(`<text x="${r1(x)}" y="${r1(y)}" font-family="${esc(font)}, ${FALLBACK}" font-size="${r1(size)}" fill="${o.color || L.textColor}"`
        + `${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.bold ? ' font-weight="700"' : ''}${o.italic ? ' font-style="italic"' : ''}`
        + `${o.rotate ? ` transform="rotate(${o.rotate} ${r1(x)} ${r1(y)})"` : ''}${o.part ? part(o.part) : ''}>${esc(str)}</text>`);
    };
    if (L.background !== 'none') out.push(`<rect width="${W}" height="${H}" fill="${L.background}"${part('fond')}/>`);
    else if (opt.parts) out.push(`<rect width="${W}" height="${H}" fill="#ffffff" fill-opacity="0"${part('fond')}/>`);

    const pad = 16;
    const box = { x: pad, y: pad, r: W - pad, b: H - pad + 2 };
    // Titre, sous-titre.
    const centered = L.titleAlign === 'centre';
    const tx = centered ? W / 2 : pad;
    if (c.title.trim()) {
      for (const line of wrap(c.title, W - 2 * pad, L.titleSize, font, true, 2)) {
        text(line, tx, box.y + L.titleSize * 0.82, { size: L.titleSize, bold: true, anchor: centered ? 'middle' : '', part: 'titre' });
        box.y += L.titleSize * 1.22;
      }
    }
    if (c.subtitle.trim()) {
      for (const line of wrap(c.subtitle, W - 2 * pad, base + 1, font, false, 2)) {
        text(line, tx, box.y + (base + 1) * 0.9, { size: base + 1, color: muted, anchor: centered ? 'middle' : '', part: 'sous-titre' });
        box.y += (base + 1) * 1.3;
      }
    }
    if (c.title.trim() || c.subtitle.trim()) box.y += 8;
    // Source, en bas.
    if (c.source.trim()) {
      const lines = wrap(c.source, W - 2 * pad, base - 1, font, false, 2);
      box.b -= lines.length * (base - 1) * 1.25;
      lines.forEach((line, i) => text(line, pad, box.b + (base - 1) * (1.05 + i * 1.25), { size: base - 1, color: muted, part: 'source' }));
      box.b -= 6;
    }

    // Légende.
    const items = legendItems(c);
    const shown = c.legend.show === null ? items.length > 1 : c.legend.show;
    if (shown && items.length) legend(c, items, box, out, text, part);

    const env = { c, L, H, base, font, muted, paper, out, text, part, box, clip };
    const hasData = c.series.some((s) => s.values.some((v) => v !== null)) && c.labels.length;
    if (!hasData) text('Aucune donnée chiffrée', (box.x + box.r) / 2, (box.y + box.b) / 2, { anchor: 'middle', color: muted });
    else if (isPie(c)) pie(env);
    else if (c.type === 'barres') barsH(env);
    else if (c.type === 'histogramme') histogram(env);
    else cartesian(env);

    if (L.border) out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${L.axisColor}" stroke-width="1"/>`);
    return `<svg xmlns="${NS}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join('')}</svg>`;
  }

  // Entrées de la légende : { name, color, kind, s }.
  function legendItems(c) {
    if (isPie(c)) {
      const s = c.series[c.options.pieSeries];
      if (!s) return [];
      return c.labels.map((name, i) => ({ name, color: sliceColor(c, i), kind: 'colonnes', i, part: `part-${i}` })).filter((it) => s.values[it.i] !== null && s.values[it.i] > 0);
    }
    return c.series.map((s, i) => ({ name: s.name || `Série ${i + 1}`, color: colorOf(c, s, i), kind: kindOf(c, s, i), s, i, part: `serie-${i}` }))
      .filter((it) => it.s.values.some((v) => v !== null) && (c.type !== 'histogramme' || true));
  }
  function swatch(c, it, x, y, out) {
    const s = it.s;
    if (it.kind === 'courbe') {
      const w = Math.min(s.width, 3.5);
      out.push(`<path d="M${r1(x)},${r1(y)}h18" fill="none" stroke="${it.color}" stroke-width="${r1(w)}"${s.dash ? ` stroke-dasharray="${dashOf(s.dash, w)}"` : ''} stroke-linecap="${s.dash ? 'butt' : 'round'}"/>`);
      const mk = markerOf(c, s, it.kind);
      if (mk !== 'aucun') out.push(`<g fill="${it.color}" stroke="${it.color}">${markerPath(mk, x + 9, y, 3)}</g>`);
    } else if (it.kind === 'points') {
      out.push(`<g fill="${it.color}" stroke="${it.color}">${markerPath(markerOf(c, s, it.kind), x + 9, y, 3.6)}</g>`);
    } else {
      out.push(`<rect x="${r1(x + 3)}" y="${r1(y - 5.5)}" width="12" height="11" rx="2" fill="${it.color}"${it.kind === 'aire' ? ' fill-opacity="0.55"' : ''}/>`);
    }
  }
  function legend(c, items, box, out, text, part) {
    const L = c.look;
    const size = L.size;
    const pos = c.legend.position;
    const SW = 24;
    out.push(`<g${part('legende')}>`);
    if (pos === 'haut' || pos === 'bas') {
      const max = box.r - box.x;
      const sized = items.map((it) => { const name = cut(it.name, max * 0.6, size, L.font); return { it, name, w: SW + tw(name, size, L.font) }; });
      const rows = [[]];
      let w = 0;
      for (const s of sized) {
        if (rows[rows.length - 1].length && w + s.w + 16 > max) { rows.push([]); w = 0; }
        rows[rows.length - 1].push(s);
        w += s.w + (rows[rows.length - 1].length > 1 ? 16 : 0);
      }
      const lh = size * 1.55;
      const h = rows.length * lh;
      let y = pos === 'haut' ? box.y : box.b - h;
      for (const row of rows) {
        const rw = row.reduce((a, s) => a + s.w, 0) + 16 * (row.length - 1);
        let x = pos === 'haut' && L.titleAlign !== 'centre' ? box.x : box.x + (max - rw) / 2;
        for (const s of row) {
          out.push(`<g${part(s.it.part)}>`);
          swatch(c, s.it, x, y + lh / 2, out);
          text(s.name, x + SW, y + lh / 2 + size * 0.35, { size });
          out.push('</g>');
          x += s.w + 16;
        }
        y += lh;
      }
      if (pos === 'haut') box.y += h + 6; else box.b -= h + 6;
    } else {
      const max = (box.r - box.x) * 0.3;
      const sized = items.map((it) => ({ it, name: cut(it.name, max - SW, size, L.font) }));
      const w = Math.max(...sized.map((s) => SW + tw(s.name, size, L.font)));
      const lh = size * 1.6;
      const h = sized.length * lh;
      const x = pos === 'gauche' ? box.x : box.r - w;
      let y = Math.max(box.y, (box.y + box.b - h) / 2);
      for (const s of sized) {
        if (y + lh > box.b + 1) break;
        out.push(`<g${part(s.it.part)}>`);
        swatch(c, s.it, x, y + lh / 2, out);
        text(s.name, x + SW, y + lh / 2 + size * 0.35, { size });
        out.push('</g>');
        y += lh;
      }
      if (pos === 'gauche') box.x += w + 14; else box.r -= w + 14;
    }
    out.push('</g>');
  }

  const markerOf = (c, s, kind) => (s.marker ? s.marker : kind === 'points' ? 'rond' : kind === 'courbe' && c.labels.length <= 12 ? 'rond' : 'aucun');
  const seriesDecimals = (s) => Math.min(2, Math.max(0, ...s.values.filter((v) => v !== null).map(decimalsOf)));
  const unitText = (u) => { const t = String(u || '').trim(); return t ? (/^[°'"]/.test(t) ? t : '\u00a0' + t) : ''; };
  const tickText = (v, sc, a, unit) => fmt(v, a.decimals ?? sc.decimals) + unitText(unit ?? a.unit);

  // Valeurs dessinées de chaque série (bas et haut de chaque point, empilement compris) et étendue de chaque échelle.
  function stacks(c, list) {
    const n = c.labels.length;
    const mode = c.options.stack;
    const groups = new Map();
    for (const it of list) {
      it.lo = new Array(n).fill(null);
      it.hi = it.s.values.slice();
      const stacked = mode && (it.kind === 'colonnes' || it.kind === 'aire');
      it.stacked = !!stacked;
      if (!stacked) continue;
      const key = it.axis + it.kind;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }
    for (const g of groups.values()) {
      for (let i = 0; i < n; i++) {
        const total = g.reduce((a, it) => a + Math.abs(it.s.values[i] || 0), 0);
        let up = 0; let down = 0;
        for (const it of g) {
          let v = it.s.values[i];
          if (v === null) { it.hi[i] = it.kind === 'aire' ? up : null; it.lo[i] = up; continue; }
          if (mode === 'cent') v = total ? (v / total) * 100 : 0;
          if (v >= 0) { it.lo[i] = up; up += v; it.hi[i] = up; } else { it.lo[i] = down; down += v; it.hi[i] = down; }
        }
      }
    }
  }
  function extent(list, axis, a, c) {
    let lo = Infinity; let hi = -Infinity;
    let based = false;
    for (const it of list) {
      if (it.axis !== axis) continue;
      if (it.kind === 'colonnes' || it.kind === 'aire') based = true;
      for (let i = 0; i < it.hi.length; i++) {
        const v = it.hi[i];
        if (v === null) continue;
        lo = Math.min(lo, v, it.stacked && it.lo[i] !== null ? it.lo[i] : v);
        hi = Math.max(hi, v);
      }
    }
    if (lo === Infinity) return null;
    if (a.ref !== null && (!a.log || a.ref > 0)) { lo = Math.min(lo, a.ref); hi = Math.max(hi, a.ref); }
    if (c.options.stack === 'cent' && list.some((it) => it.axis === axis && it.stacked) && list.every((it) => it.axis !== axis || it.stacked)) return { lo: Math.min(0, lo), hi: Math.max(100, hi), cent: true };
    if (a.log && lo > 0) return { lo, hi };
    // Origine à zéro : toujours pour des barres et des aires ; pour des courbes, quand les valeurs en sont proches.
    const zero = a.zero === true || (a.zero === null && (based || (lo >= 0 && lo <= hi * 5 / 6) || (hi <= 0 && hi >= lo * 5 / 6)));
    if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); } else if (hi > lo) { const m = (hi - lo) * 0.06; if (lo - m >= 0 || lo < 0) lo -= m; hi += m; }
    return { lo, hi };
  }

  function cartesian(env) {
    const { c, L, base, font, muted, out, text, part, box, clip } = env;
    const n = c.labels.length;
    const list = c.series.map((s, i) => ({ s, i, kind: kindOf(c, s, i), color: colorOf(c, s, i), axis: s.axis })).filter((it) => it.s.values.some((v) => v !== null));
    const xs = c.labels.map(num);
    const numericX = (c.type === 'nuage' || c.x.proportional) && xs.filter((v) => v !== null).length >= 2;
    if (c.type === 'nuage' && !numericX) { text('Abscisses non chiffrées : première colonne à remplir de nombres', (box.x + box.r) / 2, (box.y + box.b) / 2, { anchor: 'middle', color: muted }); return; }
    stacks(c, list);
    const count = clamp(Math.round((box.b - box.y - 40) / 46), 2, 8);
    const scales = {};
    for (const [axis, a] of [['gauche', c.y], ['droite', c.y2]]) {
      const e = extent(list, axis, a, c);
      if (e) scales[axis] = { ...scaleOf(e.lo, e.hi, a.log && e.lo > 0 ? a : { ...a, log: false }, count), a, unit: e.cent ? ' %' : a.unit };
    }
    const tint = scales.gauche && scales.droite && list.filter((it) => it.axis === 'gauche').length === 1 && list.filter((it) => it.axis === 'droite').length === 1;
    const axisInk = (axis) => (tint ? mix(list.find((it) => it.axis === axis).color, L.textColor, 0.25) : muted);
    const labelsOf = (axis) => (scales[axis] && scales[axis].a.labels ? scales[axis].ticks.map((v) => tickText(v, scales[axis], scales[axis].a, scales[axis].unit)) : []);
    const lw = Math.max(0, ...labelsOf('gauche').map((t) => tw(t, base, font)));
    const rw = Math.max(0, ...labelsOf('droite').map((t) => tw(t, base, font)));
    const anyLabels = list.some((it) => it.s.labels);
    let left = box.x + (scales.gauche ? (c.y.title ? base + 10 : 0) + (lw ? lw + 8 : 4) : 8);
    let right = box.r - (scales.droite ? (c.y2.title ? base + 10 : 0) + (rw ? rw + 8 : 4) : 10);
    const top = box.y + (anyLabels ? base + 6 : base * 0.6);

    // Abscisses.
    let xDomain = null;
    let xScale = null;
    const hasBars = list.some((it) => it.kind === 'colonnes');
    if (numericX) {
      const vals = xs.filter((v) => v !== null);
      let lo = Math.min(...vals); let hi = Math.max(...vals);
      const sorted = [...new Set(vals)].sort((a, b) => a - b);
      const delta = sorted.length > 1 ? Math.min(...sorted.slice(1).map((v, i) => v - sorted[i])) : 1;
      if (c.type === 'nuage') xScale = scaleOf(lo, hi, { ...AXIS, zero: false }, clamp(Math.round((right - left) / 80), 2, 10));
      else { const m = hasBars ? delta * 0.6 : (hi - lo) * 0.02; lo -= m; hi += m; xScale = scaleOf(lo, hi, AXIS, clamp(Math.round((right - left) / 70), 2, 12), true); }
      xDomain = { delta };
    }
    const yearX = numericX && xs.every((v) => v === null || (Number.isInteger(v) && v >= 1000 && v <= 2999));
    const xLabels = numericX ? xScale.ticks.filter((v) => !yearX || Number.isInteger(v)).map((v) => ({ v, t: fmt(v, yearX ? 0 : xScale.decimals, !yearX) })) : c.labels.map((t, i) => ({ i, t }));
    let angle = 0; let every = 1; let xh = 0; let maxW = 0;
    const layoutX = () => {
      const band = (right - left) / Math.max(1, numericX ? xLabels.length : n);
      const cap = Math.min(170, (box.b - top) * 0.42);
      const shown = xLabels.map((l) => cut(l.t, cap, base, font));
      maxW = Math.max(0, ...shown.map((t) => tw(t, base, font)));
      const want = c.x.angle;
      if (!c.x.labels) { angle = 0; every = 1; xh = 4; return shown; }
      if (numericX || want === 0 || (want === 'auto' && (maxW <= band - 6 || maxW <= 48))) { angle = 0; every = Math.max(1, Math.ceil((maxW + 10) / band)); xh = base * 1.35; } else {
        angle = want === 90 ? 90 : 45;
        every = Math.max(1, Math.ceil((base * 1.25) / band));
        xh = angle === 90 ? maxW + 6 : maxW * 0.71 + base * 0.9;
      }
      return shown;
    };
    let shown = layoutX();
    if (angle === 45 && !numericX) { const need = box.x + maxW * 0.71 - (right - left) / n / 2 + 2; if (need > left) { left = Math.min(need, box.x + (box.r - box.x) * 0.3); shown = layoutX(); } }
    if (angle === 0 && c.x.labels && !scales.droite && xLabels.length) { const lastW = tw(shown[shown.length - 1], base, font); const band = (right - left) / Math.max(1, xLabels.length); const over = lastW / 2 - (numericX ? 0 : band / 2) - (box.r - right); if (over > 0) right -= Math.min(over, 30); }
    const bottom = box.b - (c.x.title ? base * 1.5 + 2 : 0) - xh - 4;
    const pw = right - left;
    const ph = bottom - top;
    if (pw < 40 || ph < 30) return;
    const band = pw / n;
    const X = (i) => (numericX ? (xs[i] === null ? null : left + xScale.at(xs[i]) * pw) : left + band * (i + 0.5));
    const Y = (axis, v) => bottom - scales[axis].at(v) * ph;

    if (L.plot !== 'none') out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${r1(pw)}" height="${r1(ph)}" fill="${L.plot}"${part('trace')}/>`);
    else if (env.part('x')) out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${r1(pw)}" height="${r1(ph)}" fill="#ffffff" fill-opacity="0"${part('trace')}/>`);
    // Quadrillage.
    const gridDash = dashOf(L.gridDash, 1.4);
    const gridAttr = `stroke="${L.gridColor}" stroke-width="1"${gridDash ? ` stroke-dasharray="${gridDash}"` : ''}`;
    const gridAxis = scales.gauche && c.y.grid ? 'gauche' : scales.droite && c.y2.grid ? 'droite' : !scales.gauche && scales.droite && c.y.grid ? 'droite' : null;
    if (gridAxis) {
      out.push(`<g ${gridAttr}${part('axe-' + (gridAxis === 'gauche' ? 'y' : 'y2'))}>`);
      for (const v of scales[gridAxis].ticks) { const y = Math.round(Y(gridAxis, v)) + 0.5; if (y > top - 1 && y < bottom - 0.6) out.push(`<path d="M${r1(left)},${y}H${r1(right)}"/>`); }
      out.push('</g>');
    }
    if (c.x.grid) {
      out.push(`<g ${gridAttr}${part('axe-x')}>`);
      if (numericX) for (const v of xScale.ticks) { const x = Math.round(left + xScale.at(v) * pw) + 0.5; out.push(`<path d="M${x},${r1(top)}V${r1(bottom)}"/>`); }
      else for (let i = 0; i < n; i += every) { const x = Math.round(X(i)) + 0.5; out.push(`<path d="M${x},${r1(top)}V${r1(bottom)}"/>`); }
      out.push('</g>');
    }

    // (Quelques pixels autour : les points posés sur un axe ne sont pas coupés.)
    out.push(`<clipPath id="${clip}"><rect x="${r1(left - 6)}" y="${r1(top - 6)}" width="${r1(pw + 12)}" height="${r1(ph + 12)}"/></clipPath>`);
    const after = [];
    const baseOf = (axis) => { const sc = scales[axis]; return sc.log ? sc.min : clamp(0, sc.min, sc.max); };
    // Aires, puis barres, puis courbes et points.
    const bars = list.filter((it) => it.kind === 'colonnes');
    const slots = [];
    for (const it of bars) { const key = it.stacked ? 'pile-' + it.axis : it.i; if (!slots.includes(key)) slots.push(key); it.slot = slots.indexOf(key); }
    const unit = numericX ? Math.max(2, (xDomain.delta / (xScale.max - xScale.min)) * pw) : band;
    const group = unit * (1 - c.options.gap / 100);
    const bw = Math.max(1, group / Math.max(1, slots.length));
    out.push(`<g clip-path="url(#${clip})">`);
    for (const it of list.filter((x) => x.kind === 'aire')) {
      const s = it.s;
      const zero = Y(it.axis, baseOf(it.axis));
      const tops = it.hi.map((v, i) => (v === null || X(i) === null ? null : [X(i), Y(it.axis, v)]));
      const lows = it.hi.map((v, i) => (v === null || X(i) === null ? null : [X(i), it.stacked ? Y(it.axis, it.lo[i] ?? 0) : zero]));
      const op = s.opacity ?? (it.stacked ? 0.75 : 0.28);
      out.push(`<g${part('serie-' + it.i)}>`);
      let k = 0;
      for (const run of runs(tops)) {
        const lowRun = lows.filter(Boolean).slice(k, k + run.length).reverse();
        k += run.length;
        out.push(`<path d="M${pt(run[0])}${follow(run, s.smooth)}L${pt(lowRun[0])}${follow(lowRun, s.smooth && it.stacked)}Z" fill="${it.color}" fill-opacity="${op}"/>`);
        out.push(`<path d="M${pt(run[0])}${follow(run, s.smooth)}" fill="none" stroke="${it.color}" stroke-width="${r1(s.width)}"${s.dash ? ` stroke-dasharray="${dashOf(s.dash, s.width)}"` : ''} stroke-linejoin="round"/>`);
      }
      out.push('</g>');
    }
    for (const it of bars) {
      const s = it.s;
      const op = s.opacity ?? 1;
      const zero = Y(it.axis, baseOf(it.axis));
      out.push(`<g fill="${it.color}"${op < 1 ? ` fill-opacity="${op}"` : ''}${part('serie-' + it.i)}>`);
      for (let i = 0; i < n; i++) {
        const v = it.hi[i];
        const cx = X(i);
        if (v === null || cx === null) continue;
        const x = cx - group / 2 + it.slot * bw;
        const y1 = Y(it.axis, v);
        const y0 = it.stacked ? Y(it.axis, it.lo[i] ?? 0) : zero;
        const h = Math.abs(y1 - y0);
        const w = Math.max(1, bw - (slots.length > 1 && bw > 6 ? 1 : 0));
        const rr = it.stacked ? 0 : Math.min(L.radius, w / 2, h);
        const y = Math.min(y0, y1);
        if (rr > 0.5) {
          const upward = y1 <= y0;
          out.push(upward
            ? `<path d="M${r1(x)},${r1(y + h)}V${r1(y + rr)}Q${r1(x)},${r1(y)} ${r1(x + rr)},${r1(y)}H${r1(x + w - rr)}Q${r1(x + w)},${r1(y)} ${r1(x + w)},${r1(y + rr)}V${r1(y + h)}Z"/>`
            : `<path d="M${r1(x)},${r1(y)}V${r1(y + h - rr)}Q${r1(x)},${r1(y + h)} ${r1(x + rr)},${r1(y + h)}H${r1(x + w - rr)}Q${r1(x + w)},${r1(y + h)} ${r1(x + w)},${r1(y + h - rr)}V${r1(y)}Z"/>`);
        } else out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(Math.max(h, 0.5))}"/>`);
        if (s.labels) {
          const sc = scales[it.axis];
          const t = tickText(it.stacked && c.options.stack === 'cent' ? v - (it.lo[i] || 0) : s.values[i], { decimals: seriesDecimals(s) }, { decimals: it.stacked && c.options.stack === 'cent' ? 0 : sc.a.decimals }, it.stacked && c.options.stack === 'cent' ? ' %' : '');
          if (it.stacked) { if (h >= base + 2 && tw(t, base - 1, font) <= w + 8) after.push(() => text(t, x + w / 2, y + h / 2 + (base - 1) * 0.35, { size: base - 1, anchor: 'middle', color: inkOn(it.color) })); } else if (y1 > y0 && y + h + base + 2 > bottom) after.push(() => text(t, x + w / 2, Math.max(y + base, y + h - 4), { size: base - 1, anchor: 'middle', color: h >= base + 2 ? inkOn(it.color) : L.textColor }));
          else after.push(() => text(t, x + w / 2, y1 <= y0 ? y - 4 : y + h + base, { size: base - 1, anchor: 'middle' }));
        }
      }
      out.push('</g>');
    }
    for (const it of list.filter((x) => x.kind === 'courbe' || x.kind === 'points' || x.kind === 'aire')) {
      const s = it.s;
      let pts = it.hi.map((v, i) => (v === null || X(i) === null ? null : [X(i), Y(it.axis, v), i]));
      if (numericX) pts = c.type === 'nuage' && it.kind === 'points' ? pts : pts.filter(Boolean).sort((a, b) => a[0] - b[0]);
      out.push(`<g${part('serie-' + it.i)}>`);
      if (it.kind === 'courbe') {
        for (const run of runs(pts)) {
          if (run.length < 2) continue;
          out.push(`<path d="M${pt(run[0])}${follow(run, s.smooth)}" fill="none" stroke="${it.color}" stroke-width="${r1(s.width)}"${s.dash ? ` stroke-dasharray="${dashOf(s.dash, s.width)}"` : ''} stroke-linejoin="round" stroke-linecap="${s.dash ? 'butt' : 'round'}"/>`);
        }
      }
      const mk = it.kind === 'aire' ? (s.marker && s.marker !== 'aucun' ? s.marker : 'aucun') : markerOf(c, s, it.kind);
      const lone = it.kind === 'courbe' ? runs(pts).filter((r) => r.length === 1).map((r) => r[0]) : [];
      if (mk !== 'aucun' || lone.length) {
        out.push(`<g fill="${it.color}" stroke="${it.color}" stroke-width="0"${it.kind === 'points' && s.opacity !== null ? ` fill-opacity="${s.opacity}"` : ''}>`);
        for (const p of mk !== 'aucun' ? pts.filter(Boolean) : lone) out.push(markerPath(mk === 'aucun' ? 'rond' : mk, p[0], p[1], s.markerSize));
        out.push('</g>');
      }
      if (s.labels && it.kind !== 'aire') for (const p of pts.filter(Boolean)) { const t = fmt(s.values[p[2]], scales[it.axis].a.decimals ?? seriesDecimals(s)); after.push(() => text(t, p[0], p[1] - (mk !== 'aucun' ? s.markerSize : 0) - 5, { size: base - 1, anchor: 'middle' })); }
      out.push('</g>');
    }
    // Courbes de tendance (droite des moindres carrés).
    for (const it of list.filter((x) => x.s.trend && !scales[x.axis].log)) {
      const P = it.s.values.map((v, i) => (v === null || X(i) === null ? null : [numericX ? xs[i] : i, v])).filter(Boolean);
      if (P.length < 2) continue;
      const mx = P.reduce((a, p) => a + p[0], 0) / P.length;
      const my = P.reduce((a, p) => a + p[1], 0) / P.length;
      const den = P.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
      if (!den) continue;
      const slope = P.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / den;
      const x0 = Math.min(...P.map((p) => p[0])); const x1 = Math.max(...P.map((p) => p[0]));
      const sx = (v) => (numericX ? left + xScale.at(v) * pw : left + band * (v + 0.5));
      const w = Math.max(1.3, it.s.width * 0.6);
      out.push(`<path d="M${r1(sx(x0))},${r1(Y(it.axis, my + slope * (x0 - mx)))}L${r1(sx(x1))},${r1(Y(it.axis, my + slope * (x1 - mx)))}" fill="none" stroke="${it.color}" stroke-width="${r1(w)}" stroke-dasharray="${r1(w * 3.5)},${r1(w * 2.5)}" opacity="0.85"${part('serie-' + it.i)}/>`);
    }
    out.push('</g>');
    after.forEach((f) => f());
    // Lignes de repère.
    for (const [axis, key] of [['gauche', 'y'], ['droite', 'y2']]) {
      const sc = scales[axis];
      if (!sc || sc.a.ref === null || (sc.log && sc.a.ref <= 0)) continue;
      const y = Math.round(Y(axis, sc.a.ref)) + 0.5;
      if (y < top - 1 || y > bottom + 1) continue;
      out.push(`<path d="M${r1(left)},${y}H${r1(right)}" stroke="${L.textColor}" stroke-width="1.2" stroke-dasharray="5,3" fill="none"${part('axe-' + key)}/>`);
      if (sc.a.refLabel) text(cut(sc.a.refLabel, pw - 12, base - 1, font), axis === 'gauche' ? right - 5 : left + 5, y - 4.5, { size: base - 1, anchor: axis === 'gauche' ? 'end' : 'start', part: 'axe-' + key });
    }

    // Axes.
    const zeroAxis = scales.gauche || scales.droite;
    const zy = zeroAxis && !zeroAxis.log && zeroAxis.min < 0 && zeroAxis.max > 0 ? Math.round(Y(scales.gauche ? 'gauche' : 'droite', 0)) + 0.5 : null;
    out.push(`<g stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-x')}><path d="M${r1(left)},${Math.round(bottom) + 0.5}H${r1(right)}"/>${zy !== null ? `<path d="M${r1(left)},${zy}H${r1(right)}"/>` : ''}</g>`);
    if (L.axisLine) {
      if (scales.gauche) out.push(`<path d="M${Math.round(left) + 0.5},${r1(top)}V${r1(bottom)}" stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-y')}/>`);
      if (scales.droite) out.push(`<path d="M${Math.round(right) - 0.5},${r1(top)}V${r1(bottom)}" stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-y2')}/>`);
    }
    for (const [axis, key] of [['gauche', 'y'], ['droite', 'y2']]) {
      const sc = scales[axis];
      if (!sc) continue;
      const a = sc.a;
      const ink = axisInk(axis);
      out.push(`<g${part('axe-' + key)}>`);
      if (a.labels) for (const v of sc.ticks) { const y = Y(axis, v); if (y < top - 2 || y > bottom + 2) continue; text(tickText(v, sc, a, sc.unit), axis === 'gauche' ? left - 7 : right + 7, y + base * 0.34, { anchor: axis === 'gauche' ? 'end' : 'start', color: ink }); }
      if (a.title) { const x = axis === 'gauche' ? box.x + base * 0.85 : box.r - base * 0.3; text(cut(a.title, ph + 30, base, font), x, top + ph / 2, { anchor: 'middle', rotate: axis === 'gauche' ? -90 : 90, color: tint ? ink : L.textColor }); }
      out.push('</g>');
    }
    out.push(`<g${part('axe-x')}>`);
    if (c.x.labels) {
      xLabels.forEach((l, k) => {
        if (!numericX && k % every) return;
        if (numericX && every > 1 && k % every) return;
        const x = numericX ? left + xScale.at(l.v) * pw : X(k);
        if (angle === 0) text(shown[k], x, bottom + base * 1.25, { anchor: 'middle', color: muted });
        else text(shown[k], x + (angle === 90 ? base * 0.33 : 3), bottom + 9, { anchor: 'end', rotate: -angle, color: muted });
      });
    }
    if (c.x.title) text(cut(c.x.title, pw + 40, base, font), left + pw / 2, box.b - base * 0.3, { anchor: 'middle' });
    out.push('</g>');
  }

  // Barres horizontales : catégories de haut en bas, valeurs vers la droite.
  function barsH(env) {
    const { c, L, base, font, muted, out, text, part, box, clip } = env;
    const n = c.labels.length;
    const list = c.series.map((s, i) => ({ s, i, kind: 'colonnes', color: colorOf(c, s, i), axis: 'gauche' })).filter((it) => it.s.values.some((v) => v !== null));
    stacks(c, list);
    const e = extent(list, 'gauche', c.y, c);
    const names = c.labels.map((t) => cut(t, (box.r - box.x) * 0.36, base, font));
    const nameW = c.x.labels ? Math.max(0, ...names.map((t) => tw(t, base, font))) : 0;
    const left = box.x + (c.x.title ? base + 10 : 0) + nameW + (nameW ? 9 : 4);
    const anyLabels = list.some((it) => it.s.labels);
    let right = box.r - (anyLabels ? 34 : 14);
    const top = box.y + 4;
    const bottom = box.b - (c.y.title ? base * 1.5 + 2 : 0) - (c.y.labels ? base * 1.35 : 4) - 4;
    const sc = scaleOf(e.lo, e.hi, c.y.log && e.lo > 0 ? c.y : { ...c.y, log: false }, clamp(Math.round((right - left) / 80), 2, 8));
    const unit = e.cent ? ' %' : c.y.unit;
    if (c.y.labels && sc.ticks.length) { const lastW = tw(tickText(sc.ticks[sc.ticks.length - 1], sc, c.y, unit), base, font); if (lastW / 2 > box.r - right) right = box.r - lastW / 2 - 2; }
    const pw = right - left;
    const ph = bottom - top;
    if (pw < 40 || ph < 30) return;
    const band = ph / n;
    const Xv = (v) => left + sc.at(v) * pw;
    if (L.plot !== 'none') out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${r1(pw)}" height="${r1(ph)}" fill="${L.plot}"${part('trace')}/>`);
    const gridDash = dashOf(L.gridDash, 1.4);
    if (c.y.grid) {
      out.push(`<g stroke="${L.gridColor}" stroke-width="1"${gridDash ? ` stroke-dasharray="${gridDash}"` : ''}${part('axe-y')}>`);
      for (const v of sc.ticks) { const x = Math.round(Xv(v)) + 0.5; if (x > left + 1) out.push(`<path d="M${x},${r1(top)}V${r1(bottom)}"/>`); }
      out.push('</g>');
    }
    const slots = [];
    for (const it of list) { const key = it.stacked ? 'pile' : it.i; if (!slots.includes(key)) slots.push(key); it.slot = slots.indexOf(key); }
    const group = band * (1 - c.options.gap / 100);
    const bh = Math.max(1, group / Math.max(1, slots.length));
    const zero = Xv(sc.log ? sc.min : clamp(0, sc.min, sc.max));
    const after = [];
    out.push(`<clipPath id="${clip}"><rect x="${r1(left - 1)}" y="${r1(top)}" width="${r1(pw + 2)}" height="${r1(ph)}"/></clipPath><g clip-path="url(#${clip})">`);
    for (const it of list) {
      const s = it.s;
      const op = s.opacity ?? 1;
      out.push(`<g fill="${it.color}"${op < 1 ? ` fill-opacity="${op}"` : ''}${part('serie-' + it.i)}>`);
      for (let i = 0; i < n; i++) {
        const v = it.hi[i];
        if (v === null) continue;
        const y = top + band * i + (band - group) / 2 + it.slot * bh;
        const x1 = Xv(v);
        const x0 = it.stacked ? Xv(it.lo[i] ?? 0) : zero;
        const w = Math.abs(x1 - x0);
        const h = Math.max(1, bh - (slots.length > 1 && bh > 6 ? 1 : 0));
        const rr = it.stacked ? 0 : Math.min(L.radius, h / 2, w);
        const x = Math.min(x0, x1);
        if (rr > 0.5 && x1 >= x0) out.push(`<path d="M${r1(x)},${r1(y)}H${r1(x + w - rr)}Q${r1(x + w)},${r1(y)} ${r1(x + w)},${r1(y + rr)}V${r1(y + h - rr)}Q${r1(x + w)},${r1(y + h)} ${r1(x + w - rr)},${r1(y + h)}H${r1(x)}Z"/>`);
        else out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(w, 0.5))}" height="${r1(h)}"${rr > 0.5 ? ` rx="${r1(rr)}"` : ''}/>`);
        if (s.labels) {
          const cent = it.stacked && c.options.stack === 'cent';
          const t = tickText(cent ? v - (it.lo[i] || 0) : s.values[i], { decimals: seriesDecimals(s) }, { decimals: cent ? 0 : c.y.decimals }, cent ? ' %' : '');
          if (it.stacked) { if (w >= tw(t, base - 1, font) + 6 && h >= base) after.push(() => text(t, x + w / 2, y + h / 2 + (base - 1) * 0.36, { size: base - 1, anchor: 'middle', color: inkOn(it.color) })); } else after.push(() => text(t, x1 >= x0 ? x + w + 4 : x - 4, y + h / 2 + (base - 1) * 0.36, { size: base - 1, anchor: x1 >= x0 ? 'start' : 'end' }));
        }
      }
      out.push('</g>');
    }
    out.push('</g>');
    after.forEach((f) => f());
    if (c.y.ref !== null && (!sc.log || c.y.ref > 0)) {
      const x = Math.round(Xv(c.y.ref)) + 0.5;
      out.push(`<path d="M${x},${r1(top)}V${r1(bottom)}" stroke="${L.textColor}" stroke-width="1.2" stroke-dasharray="5,3" fill="none"${part('axe-y')}/>`);
      if (c.y.refLabel) text(cut(c.y.refLabel, pw * 0.5, base - 1, font), x + (x > left + pw * 0.6 ? -5 : 5), top + base, { size: base - 1, anchor: x > left + pw * 0.6 ? 'end' : 'start', part: 'axe-y' });
    }
    out.push(`<path d="M${Math.round(zero) + 0.5},${r1(top)}V${r1(bottom)}" stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-x')}/>`);
    if (L.axisLine) out.push(`<path d="M${r1(left)},${Math.round(bottom) + 0.5}H${r1(right)}" stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-y')}/>`);
    out.push(`<g${part('axe-x')}>`);
    if (c.x.labels) names.forEach((t, i) => { if (band >= base * 0.95 || i % Math.ceil((base * 1.1) / band) === 0) text(t, left - 8, top + band * (i + 0.5) + base * 0.35, { anchor: 'end', color: muted }); });
    if (c.x.title) text(cut(c.x.title, ph + 30, base, font), box.x + base * 0.85, top + ph / 2, { anchor: 'middle', rotate: -90 });
    out.push(`</g><g${part('axe-y')}>`);
    if (c.y.labels) {
      let lastX = -Infinity;
      for (const v of sc.ticks) { const t = tickText(v, sc, c.y, unit); const x = Xv(v); const w = tw(t, base, font); if (x - w / 2 < lastX + 6) continue; lastX = x + w / 2; text(t, x, bottom + base * 1.25, { anchor: 'middle', color: muted }); }
    }
    if (c.y.title) text(cut(c.y.title, pw + 40, base, font), left + pw / 2, box.b - base * 0.3, { anchor: 'middle' });
    out.push('</g>');
  }

  // Histogramme : répartition des valeurs de chaque série en classes de même largeur.
  function histogram(env) {
    const { c, L, base, font, muted, out, text, part, box } = env;
    const list = c.series.map((s, i) => ({ s, i, color: colorOf(c, s, i), vals: s.values.filter((v) => v !== null) })).filter((it) => it.vals.length);
    const all = list.flatMap((it) => it.vals);
    const lo = Math.min(...all); const hi = Math.max(...all);
    const wanted = c.options.bins || clamp(Math.ceil(Math.log2(all.length) + 1), 4, 30);
    let step = lo === hi ? 1 : c.options.bins ? (hi - lo) / wanted : niceStep(hi - lo, wanted);
    let start = c.options.bins ? lo : Math.floor(lo / step + 1e-9) * step;
    let k = c.options.bins ? wanted : Math.max(1, Math.ceil((hi - start) / step - 1e-9));
    if (start + k * step <= hi && !c.options.bins) k++;
    if (lo === hi) { start = lo - 0.5; k = 1; step = 1; }
    for (const it of list) {
      it.counts = new Array(k).fill(0);
      for (const v of it.vals) it.counts[clamp(Math.floor((v - start) / step + 1e-9), 0, k - 1)]++;
      if (c.options.percent) it.counts = it.counts.map((x) => (x / it.vals.length) * 100);
    }
    const top = box.y + (list.some((it) => it.s.labels) ? base + 6 : base * 0.6);
    const sc = scaleOf(0, Math.max(...list.flatMap((it) => it.counts)), { ...c.y, log: false, min: c.y.min, max: c.y.max }, clamp(Math.round((box.b - box.y - 40) / 46), 2, 8));
    const unit = c.options.percent ? ' %' : c.y.unit;
    const labels = c.y.labels ? sc.ticks.map((v) => tickText(v, sc, c.y, unit)) : [];
    const lw = Math.max(0, ...labels.map((t) => tw(t, base, font)));
    const left = box.x + (c.y.title ? base + 10 : 0) + (lw ? lw + 8 : 4);
    const d = Math.min(6, Math.max(decimalsOf(step), decimalsOf(start)));
    const edges = Array.from({ length: k + 1 }, (_, i) => start + i * step);
    const edgeText = edges.map((v) => fmt(v, Math.min(d, 3)));
    const lastW = tw(edgeText[k], base, font);
    const right = box.r - Math.max(10, lastW / 2);
    const bottom = box.b - (c.x.title ? base * 1.5 + 2 : 0) - (c.x.labels ? base * 1.35 : 4) - 4;
    const pw = right - left; const ph = bottom - top;
    if (pw < 40 || ph < 30) return;
    const bw = pw / k;
    const Y = (v) => bottom - sc.at(v) * ph;
    if (L.plot !== 'none') out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${r1(pw)}" height="${r1(ph)}" fill="${L.plot}"${part('trace')}/>`);
    const gridDash = dashOf(L.gridDash, 1.4);
    if (c.y.grid) {
      out.push(`<g stroke="${L.gridColor}" stroke-width="1"${gridDash ? ` stroke-dasharray="${gridDash}"` : ''}${part('axe-y')}>`);
      for (const v of sc.ticks) { const y = Math.round(Y(v)) + 0.5; if (y < bottom - 0.6) out.push(`<path d="M${r1(left)},${y}H${r1(right)}"/>`); }
      out.push('</g>');
    }
    const after = [];
    list.forEach((it, j) => {
      const op = it.s.opacity ?? (list.length > 1 ? 0.6 : 1);
      const inset = list.length > 1 ? 0 : Math.min(1, bw * 0.08);
      out.push(`<g fill="${it.color}"${op < 1 ? ` fill-opacity="${op}"` : ''}${part('serie-' + it.i)}>`);
      it.counts.forEach((v, i) => {
        if (!v) return;
        const y = Y(v);
        out.push(`<rect x="${r1(left + i * bw + inset)}" y="${r1(y)}" width="${r1(Math.max(1, bw - 2 * inset))}" height="${r1(bottom - y)}"/>`);
        if (it.s.labels && j === 0) after.push(() => text(fmt(v, c.options.percent ? 1 : 0), left + (i + 0.5) * bw, y - 4, { size: base - 1, anchor: 'middle' }));
      });
      out.push('</g>');
    });
    after.forEach((f) => f());
    out.push(`<path d="M${r1(left)},${Math.round(bottom) + 0.5}H${r1(right)}" stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-x')}/>`);
    if (L.axisLine) out.push(`<path d="M${Math.round(left) + 0.5},${r1(top)}V${r1(bottom)}" stroke="${L.axisColor}" stroke-width="1" fill="none"${part('axe-y')}/>`);
    out.push(`<g${part('axe-y')}>`);
    labels.forEach((t, i) => text(t, left - 7, Y(sc.ticks[i]) + base * 0.34, { anchor: 'end', color: muted }));
    if (c.y.title) text(cut(c.y.title, ph + 30, base, font), box.x + base * 0.85, top + ph / 2, { anchor: 'middle', rotate: -90 });
    out.push(`</g><g${part('axe-x')}>`);
    if (c.x.labels) {
      const maxW = Math.max(...edgeText.map((t) => tw(t, base, font)));
      const every = Math.max(1, Math.ceil((maxW + 8) / bw));
      edgeText.forEach((t, i) => { if (i % every === 0) text(t, left + i * bw, bottom + base * 1.25, { anchor: 'middle', color: muted }); });
    }
    if (c.x.title) text(cut(c.x.title, pw + 40, base, font), left + pw / 2, box.b - base * 0.3, { anchor: 'middle' });
    out.push('</g>');
  }

  // Secteurs et anneau : les parts d'une série.
  function pie(env) {
    const { c, L, base, font, muted, paper, out, text, part, box } = env;
    const s = c.series[c.options.pieSeries] || c.series[0];
    const slices = c.labels.map((name, i) => ({ name, i, v: s.values[i], color: sliceColor(c, i) })).filter((x) => x.v !== null && x.v > 0);
    const total = slices.reduce((a, x) => a + x.v, 0);
    if (!total) { text('Aucune valeur positive', (box.x + box.r) / 2, (box.y + box.b) / 2, { anchor: 'middle', color: muted }); return; }
    const mode = c.options.pieLabels;
    const d = Math.min(2, Math.max(0, ...slices.map((x) => decimalsOf(x.v))));
    const share = (x) => { const p = (x.v / total) * 100; return fmt(p, p < 10 && Math.abs(p - Math.round(p)) > 0.05 ? 1 : 0) + ' %'; };
    const label = (x) => ({ pourcentage: share(x), valeur: fmt(x.v, d), nom: x.name, 'nom-pourcentage': `${x.name} (${share(x)})`, aucune: '' }[mode]);
    const outside = mode === 'nom' || mode === 'nom-pourcentage';
    const labelW = outside ? Math.min(150, Math.max(...slices.map((x) => tw(label(x), base, font)))) : 0;
    const cx = (box.x + box.r) / 2; const cy = (box.y + box.b) / 2;
    const R = Math.max(20, Math.min((box.r - box.x) / 2 - (outside ? labelW + 22 : mode === 'aucune' ? 4 : 30), (box.b - box.y) / 2 - (outside ? base + 4 : mode === 'aucune' ? 2 : base + 8)));
    const r0 = c.type === 'anneau' ? R * (c.options.hole / 100) : 0;
    let a = (-90 + c.options.start) * Math.PI / 180;
    const P = (ang, r) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    const outer = [];
    for (const x of slices) {
      const span = (x.v / total) * Math.PI * 2;
      const a1 = a + span;
      const big = span > Math.PI ? 1 : 0;
      let dPath;
      if (slices.length === 1) dPath = `M${pt(P(a, R))}A${r1(R)},${r1(R)} 0 1 1 ${pt(P(a + Math.PI, R))}A${r1(R)},${r1(R)} 0 1 1 ${pt(P(a, R))}Z` + (r0 ? `M${pt(P(a, r0))}A${r1(r0)},${r1(r0)} 0 1 0 ${pt(P(a + Math.PI, r0))}A${r1(r0)},${r1(r0)} 0 1 0 ${pt(P(a, r0))}Z` : '');
      else if (r0) dPath = `M${pt(P(a, R))}A${r1(R)},${r1(R)} 0 ${big} 1 ${pt(P(a1, R))}L${pt(P(a1, r0))}A${r1(r0)},${r1(r0)} 0 ${big} 0 ${pt(P(a, r0))}Z`;
      else dPath = `M${r1(cx)},${r1(cy)}L${pt(P(a, R))}A${r1(R)},${r1(R)} 0 ${big} 1 ${pt(P(a1, R))}Z`;
      out.push(`<path d="${dPath}" fill="${x.color}" fill-rule="evenodd" stroke="${paper}" stroke-width="${slices.length > 1 ? 1.5 : 0}" stroke-linejoin="round"${part('part-' + x.i)}/>`);
      const mid = a + span / 2;
      const t = label(x);
      if (t) {
        const rm = r0 ? (R + r0) / 2 : R * 0.64;
        const fits = !outside && span * rm > tw(t, base, font) + 6 && (r0 ? R - r0 : R * 0.6) > tw(t, base, font) * 0.75 && span * rm > base * 1.2;
        if (fits) { const p = P(mid, rm); x.inside = () => text(t, p[0], p[1] + base * 0.35, { anchor: 'middle', color: inkOn(x.color), part: 'part-' + x.i }); } else outer.push({ x, t, mid });
      }
      a = a1;
    }
    slices.forEach((x) => x.inside && x.inside());
    // Étiquettes dehors : écartées les unes des autres de chaque côté.
    for (const side of [1, -1]) {
      const group = outer.filter((o) => (Math.cos(o.mid) >= 0 ? 1 : -1) === side).map((o) => ({ ...o, y: cy + Math.sin(o.mid) * (R + 12) })).sort((p, q) => p.y - q.y);
      const lh = base * 1.2;
      for (let i = 1; i < group.length; i++) if (group[i].y < group[i - 1].y + lh) group[i].y = group[i - 1].y + lh;
      const over = group.length ? group[group.length - 1].y - (box.b - 2) : 0;
      if (over > 0) { group.forEach((g) => { g.y -= over; }); for (let i = group.length - 2; i >= 0; i--) if (group[i].y > group[i + 1].y - lh) group[i].y = group[i + 1].y - lh; }
      for (const g of group) {
        const p0 = P(g.mid, R + 1);
        const p1 = P(g.mid, R + 7);
        const lx = cx + side * (Math.sqrt(Math.max(0, (R + 12) ** 2 - Math.min(R + 12, Math.abs(g.y - cy)) ** 2)) + 4);
        out.push(`<path d="M${pt(p0)}L${pt(p1)}L${r1(lx - side * 2)},${r1(g.y)}" fill="none" stroke="${muted}" stroke-width="0.8"/>`);
        text(cut(g.t, Math.max(30, side > 0 ? box.r - lx - 2 : lx - box.x - 2), base, font), lx + side * 2, g.y + base * 0.35, { anchor: side > 0 ? 'start' : 'end', part: 'part-' + g.x.i });
      }
    }
    if (r0 && c.options.total) {
      const t = fmt(total, d);
      const size = Math.min(base * 1.9, (r0 * 1.5) / Math.max(1, t.length) * 1.7);
      text(t, cx, cy + size * 0.2, { anchor: 'middle', bold: true, size });
      text('Total', cx, cy + size * 0.2 + base * 1.3, { anchor: 'middle', color: muted, size: base - 1 });
    }
  }

  const dataUrl = (s) => 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(s)));

  window.FTGraphiquesDessin = {
    W,
    TYPES,
    PALETTES,
    STYLES,
    KINDS,
    DEFAULTS,
    SERIES,
    normalize,
    compact,
    svg,
    dataUrl,
    ready,
    fromRows,
    suggest,
    num,
    fmt,
    isTime,
    paletteOf,
    kindOf,
    colorOf,
    sliceColor,
    markerOf,
    isPie,
    // Police chargée après un dessin (mesures refaites) : la fenêtre redessine.
    onFont(fn) { onFont = fn; }
  };
})();
