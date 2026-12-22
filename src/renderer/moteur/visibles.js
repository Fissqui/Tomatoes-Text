// Affichage du texte par le nouveau moteur : très longs documents et mode avancé (pages).
// - Très long document : seuls les blocs autour de l'écran (et ceux de la sélection) sont affichés. Les
//   autres sont retirés de l'affichage (display: none), et la place qu'ils occupaient est rendue par une
//   marge sur le bloc affiché qui les suit : la hauteur du texte, la barre de défilement et la position
//   de chaque bloc restent celles du document entier. Le navigateur ne met plus en page et ne relit plus
//   (pour la saisie au clavier) que quelques pages : le coût d'une touche ne dépend plus de la longueur.
// - Mode avancé : le découpage en pages est calculé (moteur/decoupage.js) ; ses coupures ne sont
//   dessinées que dans les blocs affichés.
// - Double page (zoom.js, zoom sous 60 %) : seuls les blocs des deux pages affichées (et un de chaque
//   côté) sont affichés ; la zone d'écriture devient une suite de colonnes de la taille d'une page, et
//   chaque coupure du découpage y force une nouvelle colonne : les pages sont exactement celles du mode
//   avancé, et le coût ne dépend pas de la longueur du document.
// - Pages tournées : un bloc qui commence sur une page tournée et y tient entier en prend la largeur
//   (mesuré à cette largeur sur une copie, à la demande) ; il est affiché avec la marque data-pm-alt.
// - Export Word : tous les blocs sont affichés, avec leurs coupures, le temps de l'export (showAll).
// - Objets à côté du texte (images, tableaux, encadrés, blocs de code) : le découpage donne leur page. Un
//   objet qui ne tient pas au bas de la page de sa ligne s'affiche en haut de la suivante : une place de sa
//   taille y est gardée dans le texte (.ft-pg-fl), et l'objet s'y pose (data-pm-out). Le texte enregistré
//   ne change pas : l'objet reste accroché à sa ligne, et y revient dès qu'il y a la place.
// - Les lignes à côté d'un objet dépendent de sa place : ces blocs sont mesurés tels qu'ils sont affichés,
//   avec leurs coupures, et remesurés dès que l'objet a bougé par rapport à eux (contexts).
// Chaque bloc a sa « place » : la distance entre son haut et celui du bloc suivant, sans pages, mesurée
// quand il est affiché (estimée d'après son texte tant qu'il ne l'a pas été). Les marques posées sur les
// blocs (data-pm-far, data-pm-sp…) et les intercalaires n'appartiennent pas au texte : ils ne sont
// jamais lus ni enregistrés.
(function () {
  const M = window.FTMoteur;
  const D = window.FTDecoupage;
  const view = M.view;
  const mount = view.dom;
  const workspace = document.getElementById('workspace');
  const pageEl = document.getElementById('page');
  const { Plugin, PluginKey, Selection, TextSelection } = PM.state;
  const { Decoration, DecorationSet } = PM.view;

  const MIN_BLOCKS = 120;   // en dessous, tout reste affiché
  const MARGIN = 1.5;       // hauteurs d'écran affichées au-dessus et au-dessous de l'écran
  const FAR = 'data-pm-far'; // bloc retiré de l'affichage
  const SP = 'data-pm-sp';   // marge du haut (px) : la place des blocs retirés juste avant, ou la coupure de page
  const SB = 'data-pm-sb';   // marge du bas (px) : la place des blocs retirés à la fin
  const CS = 'data-pm-cs';   // numéros des titres (compteurs) repris après des blocs retirés
  const BRK = 'data-pm-brk'; // double page : le bloc ouvre une page (nouvelle colonne)
  const SPREAD = 'pm-spread'; // double page : classe de la zone d'écriture
  const ALT = 'data-pm-alt'; // bloc à la largeur d'une page tournée
  // Les marges sont écrites en deux parties (pixels entiers, puis le reste) : une seule longueur lue
  // dans un attribut est arrondie à 6 chiffres, soit au pixel près au-delà de 100 000 px.
  const SOUS = 'data-pm-sous'; // bloc sous une bande d'objets (placeSpecs) : il commence à son bas
  const MINH = 'data-pm-minh'; // encadré, code agrandi à la souris et coupé entre deux pages : hauteur, coupures comprises
  const FULL = 'data-pm-plein'; // objet presque aussi large que le texte : marge sans texte à côté (cote.js)
  const MARKS = [FAR, SP, SP + 'f', SB, SB + 'f', CS, BRK, ALT, SOUS, MINH];
  // Valeur de la marque ALT : largeur choisie (% de la largeur du texte) d'un tableau, d'un encadré ou d'un bloc
  // de code, reprise à la largeur de la page tournée (styles.css) ; vide sinon.
  const altValue = (el) => {
    if (!el.matches('.ft-table, .ft-callout, pre.ft-code')) return '';
    const m = /^([\d.]+)%$/.exec(el.style.width || '');
    return m ? m[1] : '';
  };
  const OUT = 'data-pm-out';  // objet affiché à la place gardée pour lui sur une autre page (numéro de la place)
  const OUTW = 'data-pm-outw'; // … et sa largeur (px)
  const PLAT = 'data-pm-plat'; // tableau, encadré à côté du texte plus haut qu'une page : dans le fil du texte
  const MARKED = [FAR, SP, SB, CS, BRK, ALT, SOUS, MINH].map((at) => `:scope > [${at}]`).join(', ');
  const setLen = (el, at, v) => {
    v = Math.max(0, v);
    const whole = Math.floor(v);
    el.setAttribute(at, whole + 'px');
    el.setAttribute(at + 'f', (v - whole).toFixed(4) + 'px');
  };
  const lenOf = (el, at) => (parseFloat(el.getAttribute(at)) || 0) + (parseFloat(el.getAttribute(at + 'f')) || 0);
  const unset = (el, ...ats) => { for (const at of ats) for (const a of [at, at + 'f']) if (el.hasAttribute(a)) el.removeAttribute(a); };

  // Mesures de chaque bloc (nœud du document), valables pour une largeur de texte (gen) :
  // slots : { h, next, gen } — place mesurée (du haut du bloc au haut du suivant, next) ;
  // meas : { height, mt, mb, units, gen } — hauteur, marges, endroits où le bloc peut être coupé.
  let gen = 1;
  const slots = new WeakMap();
  const meas = new WeakMap();
  // Blocs remesurés parce que leur texte dépassait sa place avant une coupure (apply, 4.).
  const retried = new WeakMap();
  const drifted = new WeakMap(); // de même, pour la place d'un bloc relevée sur l'affichage
  const OVER = 1.5;
  let epoch = 0;            // change à chaque modification du texte et à chaque nouvelle série de mesures
  let moreGen = -1;
  let moreRuns = 0;
  const measAlt = new WeakMap(); // { m, slot, gen, shift } : mesure à la largeur d'une page tournée
  const estimates = new WeakMap();
  const lineStarts = new WeakMap(); // nœud → Map(« largeur:ligne:position du paragraphe » → position)
  // Blocs qui débordent sur les suivants (image habillée par le texte, lettrine) : hauteur de ce qui
  // dépasse, mesurée depuis le haut du bloc. Ces blocs sont toujours affichés avec ceux qu'ils touchent.
  const floatH = new WeakMap();
  // Objets devant ou derrière le texte (posés par-dessus) : hors du fil du texte, ils ne prennent pas de place.
  const LOOSE = '[data-wrap="devant"], [data-wrap="derriere"]';
  const FLOAT = '[data-wrap="gauche"], [data-wrap="droite"], ' + LOOSE;
  // Notes de bas de page au pied de leur page (mode avancé) : le bloc des notes, à la fin du texte, sort
  // du fil du texte (moteur.css, classe pm-fn-pages) ; chacune de ses notes est posée au bas de la page
  // de son appel (décorations du moteur, voir placeNotes). Pour le découpage, le bloc ne prend pas de place.
  const FN_OUT = 'pm-fn-pages';
  let fnOut = false;
  const isFootBox = (node) => node.type.name === 'container' && !!node.attrs.a && / ft-footnotes /.test(' ' + (node.attrs.a.class || '') + ' ');
  const looseNode = (node) => {
    if (fnOut && isFootBox(node)) return true;
    const a = node.attrs.a;
    const w = a && a['data-wrap'];
    return w === 'devant' || w === 'derriere' || (paged && !!w && isBeside(node));
  };
  // Tableau, encadré, bloc de code du premier niveau à côté du texte. (Interface avancée : le découpage lui
  // donne sa page, il ne prend pas de place dans le fil du texte. Posé seul dans un bas de page — data-seul —
  // ou plus haut qu'une page, il reste dans le fil du texte.)
  let tallBoxes = new WeakSet();
  const isBeside = (node) => {
    const a = node.attrs.a;
    return !!a && (a['data-wrap'] === 'gauche' || a['data-wrap'] === 'droite') && a['data-seul'] === undefined &&
      /^(table|blockquote|code_block)$/.test(node.type.name) && !tallBoxes.has(node);
  };
  // Posé seul dans un bas de page (data-seul) : dans le fil du texte, mais jamais coupé s'il tient sur une page.
  const isAlone = (node) => {
    const a = node.attrs.a;
    return !!a && a['data-seul'] !== undefined && (a['data-wrap'] === 'gauche' || a['data-wrap'] === 'droite');
  };
  const wholes = new WeakMap(); // mesure → la même, d'un seul morceau
  function wholeOf(m, page) {
    const u = m.units;
    if (u.length < 2 || m.height > page.cb - page.ct || u.some((x) => x.fn)) return m;
    let w = wholes.get(m);
    if (!w) wholes.set(m, w = { ...m, units: [{ ...u[0], b: Math.max(...u.map((x) => x.b)), kind: 'block', line: undefined }] });
    return w;
  }
  // Premier bloc du fil du texte : un objet devant ou derrière posé en tête de document n'en donne pas le haut.
  const flowStart = () => {
    let i = 0;
    while (i < nodes.length - 1 && looseNode(nodes[i])) i++;
    return i;
  };
  const ZERO = { height: 0, mt: 0, mb: 0, units: [{ y: 0, b: 0, kind: 'start' }], loose: true };
  let floats = [];          // index des blocs qui débordent
  let shownBefore = new Set(); // éléments affichés
  let shownList = null; // [index, élément] des blocs affichés, dans l'ordre (null : inconnu)
  let marked = new Set();   // éléments portant une marge ou des compteurs
  let fresh = [];           // éléments créés par le moteur depuis le dernier passage
  const known = new WeakSet();
  const headings = new WeakMap();
  let head = 0;             // haut du premier bloc dans la zone d'écriture

  let els = [];             // éléments des blocs de premier niveau, dans l'ordre du document
  let indexOfEl = null;     // élément d'un bloc → sa place (faite à la demande)
  const layoutFns = [];     // appelés quand le découpage en pages change (numéros de page du plan…)
  const modeFns = [];       // appelés après un passage en mode note ou avancé, ou de nouveaux réglages des pages
  let nodes = [];           // nœuds correspondants
  let starts = [];          // position de chaque bloc dans le texte
  let nat = null;           // haut naturel (sans pages) de chaque bloc ; nat[n] : hauteur du texte
  let lay = null;           // découpage : { R, breaks, push, inner, pageOf, last } (R : haut de chaque bloc)
  let layDoc = null;        // document dont les blocs sont listés
  let pageCount = 0;        // nombre de pages pas encore donné à pages.js
  let virtual = false;      // affichage partiel
  let paged = false;        // mode avancé
  let lastKey = '';
  let seq = 0;              // change à chaque nouvelle liste de blocs
  let pendingScroll = false;
  let scrollEdge = '';      // Ctrl+Début, Ctrl+Fin : tout en haut ou tout en bas
  let off = false;          // essais : tout afficher
  let busy = false;
  let held = 0;             // gestes en cours sur un objet (objets.js) : rien n'est touché
  let pagesApi = null;      // pages.js : zones de texte des pages
  let needAll = false;      // mode avancé : tout mesurer au prochain passage
  const extra = new Set();  // blocs affichés en plus, le temps d'y aller (scrollIntoView)
  let spreadAt = null;      // double page : première page affichée (paire), ou null
  let spreadHead = -1;      // double page : place du curseur au dernier passage (la vue suit le curseur)
  const spreadFns = [];     // double page : appelés quand les pages affichées changent
  let brkEls = new Set();   // double page : blocs marqués comme ouvrant une page
  let altEls = new Set();   // blocs affichés à la largeur d'une page tournée
  let all = false;          // export : tous les blocs affichés

  const counterSheet = document.createElement('style');
  counterSheet.id = 'pm-visibles';
  document.head.append(counterSheet);

  const zoom = () => mount.currentCSSZoom || 1;
  const active = () => virtual || paged;

  // Les marques sont posées hors de la surveillance du moteur (sinon il relirait ces blocs).
  function mutate(fn) {
    const obs = view.domObserver;
    obs.stop();
    try { fn(); } finally { obs.start(); }
  }

  // Double page : les mesures se font sur la zone d'écriture sans colonnes (le temps de la mesure, seuls
  // quelques blocs sont affichés : c'est rapide).
  function flat(fn) {
    const on = mount.classList.contains(SPREAD);
    if (on) mount.classList.remove(SPREAD);
    try { return fn(); } finally { if (on) mount.classList.add(SPREAD); }
  }
  const spreading = () => spreadAt !== null && paged;

  // Zone de texte de la page p (mode avancé) ; hauteur du texte d'une page (pages fictives de l'interface note).
  function regionOfPage(p) {
    if (!(paged && lay && lay.region)) return null;
    let r = Math.max(0, Math.min(p, 20000));
    let g = lay.region(r);
    while (r > 0 && g.page > p) g = lay.region(--r);
    while (g.page < p && r < 20000) g = lay.region(++r);
    return g.page === p ? { r, ct: g.ct, cb: g.cb } : null;
  }
  function noteHeight() {
    try {
      const g = pagesApi && pagesApi.region ? pagesApi.region(0) : null;
      if (g && g.cb > g.ct) return g.cb - g.ct;
    } catch { /* réglages des pages pas encore posés */ }
    return 1000;
  }
  const settledFns = [];

  // ----- Intercalaires des coupures de page (décorations du moteur) -----

  const pagesKey = new PluginKey('ft-pages');
  const gapEls = new Map();   // clé → élément de l'intercalaire
  let decoSig = '';
  let decoDoc = null;       // texte pour lequel ils ont été posés
  let decoLost = false;     // des intercalaires sont partis avec un bloc remplacé (tableau redimensionné, annulation)
  let gapPositions = new Set(); // positions des intercalaires au milieu d'une ligne de texte
  M.addPlugin(new Plugin({
    key: pagesKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) => {
        const next = tr.getMeta(pagesKey);
        if (next) return next;
        if (!tr.docChanged) return set;
        const moved = set.map(tr.mapping, tr.doc, { onRemove: () => { decoLost = true; } });
        // (Paragraphe coupé en deux là où il passait à la page suivante : la coupure se retrouve au bout du premier, où
        // elle n'a plus de ligne à pousser ; elle y ferait compter une ligne vide de trop.)
        const ends = moved.find().filter((d) => {
          if (!/^(pg:line|fl:)/.test(d.spec.stem || '')) return false;
          const $p = tr.doc.resolve(d.from);
          return $p.parent.isTextblock && $p.parentOffset > 0 && $p.parentOffset === $p.parent.content.size;
        });
        if (ends.length) decoLost = true;
        return ends.length ? moved.remove(ends) : moved;
      }
    },
    props: {
      decorations: (state) => pagesKey.getState(state),
      // Flèches de part et d'autre d'un intercalaire : le curseur avance d'un caractère (sinon le
      // navigateur passe l'intercalaire, à la même place dans le texte, et le curseur semble bloqué).
      handleKeyDown(v, e) {
        if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.ctrlKey || e.altKey || e.metaKey || !gapPositions.size) return false;
        const sel = v.state.selection;
        if (!gapPositions.has(sel.head)) return false;
        const to = sel.head + (e.key === 'ArrowLeft' ? -1 : 1);
        if (to < 0 || to > v.state.doc.content.size) return false;
        const $to = v.state.doc.resolve(to);
        if (!$to.parent.isTextblock) return false;
        v.dispatch(v.state.tr.setSelection(e.shiftKey ? TextSelection.create(v.state.doc, sel.anchor, to) : TextSelection.create(v.state.doc, to)).scrollIntoView());
        return true;
      }
    }
  }));

  function gapWidget(pos, kind, key, height, stem) {
    return Decoration.widget(pos, () => {
      planned.set(key, height);
      let el;
      if (kind === 'row') {
        el = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 99;
        td.style.height = Math.max(1, height) + 'px';
        el.append(td);
      } else if (kind === 'head') {
        el = document.createElement('tr');
        el.className = 'ft-pg-rhead';
      } else {
        el = document.createElement(kind === 'line' ? 'span' : 'div');
        el.style.height = Math.max(1, height) + 'px';
      }
      el.classList.add('ft-pg-gap');
      el.contentEditable = 'false';
      el.setAttribute('aria-hidden', 'true');
      gapEls.set(key, el);
      return el;
    }, { side: kind === 'head' ? -1 : -2, key, stem, ignoreSelection: true, stopEvent: () => true });
  }
  const gapHeight = (el) => parseFloat((el.tagName === 'TR' ? el.firstChild : el).style.height) || 0;
  const setGapHeight = (el, h) => { (el.tagName === 'TR' ? el.firstChild : el).style.height = Math.max(1, h) + 'px'; };

  // Place gardée pour des objets passés à une autre page. À côté des lignes d'un paragraphe : un élément
  // flottant de la taille de l'objet. Au-dessus d'un autre bloc, ou après le texte : une bande de toute la
  // largeur (sa marge du haut va jusqu'au haut de la page), avec la place de chaque objet, l'une sous l'autre.
  // L'objet s'y accroche (anchor-name, voir outSheet).
  function placeWidget(s) {
    return Decoration.widget(s.pos, () => {
      planned.set(s.key, s.height);
      const line = s.kind === 'beside';
      const el = document.createElement(line ? 'span' : 'div');
      el.className = 'ft-pg-gap ft-pg-fl' + (line ? '' : ' ft-pg-band');
      el.contentEditable = 'false';
      el.setAttribute('aria-hidden', 'true');
      const box = (x, g, mt) => {
        x.style.setProperty('width', g.bw.toFixed(3) + 'px', 'important');
        x.style.height = g.h.toFixed(3) + 'px';
        x.style.setProperty('margin', `${mt.toFixed(3)}px ${g.mr.toFixed(3)}px ${g.mb.toFixed(3)}px ${g.ml.toFixed(3)}px`, 'important');
        x.style.setProperty('anchor-name', '--ft-out-' + g.no);
      };
      if (line) {
        el.style.setProperty('float', s.items[0].side === 'droite' ? 'right' : 'left', 'important');
        box(el, s.items[0], s.items[0].mto);
      } else {
        let y = null;
        for (const g of s.items) {
          const x = document.createElement('i');
          x.className = g.side === 'droite' ? 'ft-pg-at-right' : '';
          if (g.opens) x.classList.add('ft-pg-opens');
          box(x, { ...g, ml: g.side === 'droite' ? 0 : g.ml, mr: g.side === 'droite' ? g.mr : 0 }, y === null ? 0 : g.top - y);
          if (g.side === 'droite') x.style.setProperty('margin-left', 'auto', 'important');
          el.append(x);
          y = g.top + g.h + g.mb;
        }
        if (s.rest > D.EPS) {
          const x = document.createElement('i');
          x.style.height = s.rest.toFixed(3) + 'px';
          el.append(x);
        }
        el.style.setProperty('margin-top', Math.max(0, s.height) + 'px', 'important');
      }
      placeEls.set(s.key, el);
      return el;
    }, { side: s.side, key: s.key, stem: s.stem, ignoreSelection: true, stopEvent: () => true });
  }
  const placeEls = new Map(); // clé → élément de la place gardée
  let underEls = new Set();   // blocs marqués SOUS
  const outEls = new Map();   // objet affiché sur une autre page → numéro de sa place
  // (Numéros de place : une règle par numéro, écrite une fois.)
  const PLACES = 400;
  const outSheet = document.createElement('style');
  outSheet.id = 'pm-places';
  outSheet.textContent = Array.from({ length: PLACES }, (_, x) => `#editor [${OUT}="${x + 1}"] { position-anchor: --ft-out-${x + 1}; }`).join('\n');
  document.head.append(outSheet);

  // Clé d'un intercalaire : ce qu'il est (stem) et un numéro. Déjà là, au même endroit du texte (les positions
  // suivent ce que l'on tape) : il garde sa clé, donc son élément, et rien n'est à refaire dans la page.
  let serial = 0;
  function nameSpecs(specs) {
    const have = new Map();
    for (const d of pagesKey.getState(view.state).find()) if (d.spec.stem) have.set(d.from + d.spec.stem, d.spec.key);
    for (const s of specs) {
      const at = s.pos + s.stem;
      s.key = have.get(at) || `${s.stem}#${++serial}`;
      have.delete(at);
    }
  }
  // Hauteur prévue de chaque intercalaire (marge du haut d'une bande) : quand elle change, la sienne la suit, et
  // garde ce qui l'a ajustée au pixel près.
  const planned = new Map(); // clé → hauteur
  function followPlan(specs) {
    const fixes = [];
    for (const s of specs) {
      if (s.kind === 'beside') continue;
      const was = planned.get(s.key);
      const el = (s.items ? placeEls : gapEls).get(s.key);
      if (was === undefined || !el || !el.isConnected || Math.abs(s.height - was) <= 0.05) continue;
      planned.set(s.key, s.height);
      fixes.push(() => {
        if (s.items) el.style.setProperty('margin-top', Math.max(0, (parseFloat(el.style.marginTop) || 0) + s.height - was) + 'px', 'important');
        else setGapHeight(el, gapHeight(el) + s.height - was);
      });
    }
    for (const k of planned.keys()) if (!placeEls.has(k) && !gapEls.has(k)) planned.delete(k);
    if (fixes.length) mutate(() => { for (const f of fixes) f(); });
  }
  // Intercalaires encore à leur place après un changement du texte (l'annulation remet un bloc entier : une place
  // gardée devant lui peut se retrouver derrière).
  function decosThere(specs) {
    const have = pagesKey.getState(view.state).find().map((d) => d.from).sort((a, b) => a - b);
    const want = specs.flatMap((s) => (s.head ? [s.pos, s.pos] : [s.pos])).sort((a, b) => a - b);
    return have.length === want.length && have.every((p, x) => p === want[x]);
  }
  function setDecorations(specs) {
    nameSpecs(specs);
    const sig = specs.map((s) => s.key).join('|');
    const doc = view.state.doc;
    gapPositions = new Set(specs.filter((s) => s.kind === 'line' || s.kind === 'beside').map((s) => s.pos));
    if (sig === decoSig && !decoLost && (doc === decoDoc || decosThere(specs))) { decoDoc = doc; return false; }
    decoSig = sig;
    decoLost = false;
    decoDoc = doc;
    const decos = [];
    for (const s of specs) {
      if (s.items) { decos.push(placeWidget(s)); continue; }
      decos.push(gapWidget(s.pos, s.kind, s.key, s.height, s.stem));
      if (s.head) decos.push(gapWidget(s.pos, 'head', s.key + ':h', 0));
    }
    for (const k of [...placeEls.keys()]) if (!specs.some((s) => k === s.key)) placeEls.delete(k);
    for (const k of [...gapEls.keys()]) if (!specs.some((s) => k === s.key || k === s.key + ':h')) gapEls.delete(k);
    const set = DecorationSet.create(doc, decos);
    busy = true;
    try {
      view.updateState(view.state.apply(view.state.tr.setMeta(pagesKey, set).setMeta('addToHistory', false)));
    } finally {
      busy = false;
    }
    renewEls();
    if (!specs.length) cutBoxes();
    return true;
  }

  // Citations et encadrés coupés par une fin de page : leur filet, leur fond ou leur cadre ne traverse pas
  // le bas de la page, l'espace entre les pages et le haut de la page suivante. Chacun est découpé
  // (clip-path) à la hauteur de chaque intercalaire qu'il contient ; le texte n'est pas touché.
  const BOX = 'blockquote, .ft-callout';
  const cutEls = new Map(); // élément découpé → clip-path posé
  function cutBoxes() {
    const want = new Map();
    if (paged && !off && !spreading()) {
      const k = zoom();
      const gaps = new Map(); // encadré → intercalaires
      for (const g of mount.querySelectorAll('.ft-pg-gap:not(.ft-pg-rhead, .ft-pg-fl)')) {
        for (let x = g.parentElement; x && x !== mount; x = x.parentElement) {
          if (!x.matches(BOX) || x.closest('[' + FAR + ']')) continue;
          if (!gaps.has(x)) gaps.set(x, []);
          gaps.get(x).push(g);
        }
      }
      for (const [el, list] of gaps) {
        const b = el.getBoundingClientRect();
        if (!b.height) continue;
        const rs = list.map((g) => g.getBoundingClientRect()).filter((r) => r.height > 0.5).sort((p, q) => p.top - q.top);
        if (!rs.length) continue;
        // (Bandes au-dessus, entre et au-dessous des intercalaires, débordant largement sur les côtés :
        // guillemets et ombres restent visibles.)
        const L = -80;
        const W = (b.width / k + 80).toFixed(1);
        let y = L;
        let d = '';
        for (const r of rs) {
          const t = (r.top - b.top) / k;
          if (t > y + 0.5) d += `M${L} ${y.toFixed(1)}H${W}V${t.toFixed(1)}H${L}Z`;
          y = Math.max(y, (r.bottom - b.top) / k);
        }
        d += `M${L} ${y.toFixed(1)}H${W}V${(b.height / k + 80).toFixed(1)}H${L}Z`;
        want.set(el, `path('${d}')`);
      }
    }
    const fixes = [];
    // (Style de l'élément refait par le moteur : découpe perdue, reposée.)
    for (const el of cutEls.keys()) if (!want.has(el)) fixes.push(() => { el.style.removeProperty('clip-path'); cutEls.delete(el); });
    for (const [el, v] of want) if (cutEls.get(el) !== v || !el.style.clipPath) fixes.push(() => { el.style.clipPath = v; cutEls.set(el, v); });
    if (fixes.length) mutate(() => { for (const f of fixes) f(); });
  }

  // ----- Blocs et places -----

  function collect() {
    indexOfEl = null;
    els = [];
    nodes = [];
    starts = [];
    const dv = view.docView;
    for (const el of mount.children) {
      const d = el.pmViewDesc;
      if (d && d.parent === dv && d.node && d.dom === el) {
        els.push(el);
        nodes.push(d.node);
        if (!known.has(el)) { known.add(el); fresh.push(el); }
      }
    }
    // Le moteur garde l'élément d'un bloc refait à l'identique (Ctrl+Z…) avec l'ancien nœud : les
    // blocs sont ceux du document, et leurs mesures passent de l'un à l'autre.
    const doc = view.state.doc;
    if (nodes.length === doc.childCount) {
      const was = nodes;
      let moved = false;
      nodes = [];
      for (let i = 0; i < was.length; i++) {
        const node = doc.child(i);
        nodes.push(node);
        if (node === was[i]) continue;
        moved = true;
        // (Et l'élément reçoit le nœud du document : sans cela, aux coupures de page suivantes, le moteur
        // prenait des paragraphes vides l'un pour l'autre et refaisait les blocs entre eux.)
        const d = els[i].pmViewDesc;
        if (d.node === was[i] && node.eq(was[i])) d.node = node;
        for (const cache of [meas, estimates, lineStarts, floatH, headings, slots]) {
          if (cache.has(was[i]) && !cache.has(node)) cache.set(node, cache.get(was[i]));
        }
      }
      if (moved) {
        for (let i = 0; i < nodes.length; i++) {
          const sl = slots.get(nodes[i]);
          if (sl && i + 1 < nodes.length && sl.next !== nodes[i + 1] && sl.next === was[i + 1]) slots.set(nodes[i], { ...sl, next: nodes[i + 1] });
        }
      }
    }
    let pos = 0;
    for (const node of nodes) { starts.push(pos); pos += node.nodeSize; }
    listFloats();
    layDoc = view.state.doc;
    seq++;
    nat = null;
    lay = null;
    return nodes.length === view.state.doc.childCount;
  }

  function listFloats() {
    floats = [];
    for (let i = 0; i < els.length; i++) if (floatHeight(i)) floats.push(i);
  }
  // Éléments refaits par le moteur sans que le texte change : la liste les reprend, le découpage reste.
  function renewEls() {
    if (els.every((el) => el.isConnected)) return;
    const dv = view.docView;
    const list = [...mount.children].filter((el) => el.pmViewDesc && el.pmViewDesc.parent === dv && el.pmViewDesc.node && el.pmViewDesc.dom === el);
    if (list.length !== els.length) return;
    indexOfEl = null;
    els = list;
    for (const el of els) if (!known.has(el)) { known.add(el); fresh.push(el); }
    listFloats();
  }

  // Place estimée d'un bloc jamais affiché : ses lignes de texte (environ 85 caractères par ligne).
  function estimate(node) {
    let h = estimates.get(node);
    if (h !== undefined) return h;
    const name = node.type.name;
    if (name === 'image') h = 300;
    else if (name === 'raw_block') {
      // Image ou schéma, autre objet.
      const html = node.attrs.html || '';
      h = /<(img|svg)[\s>]/.test(html) ? 300 : 90;
    } else if (name === 'table') h = node.childCount * 30 + 16;
    else if (node.isTextblock) h = Math.max(1, Math.ceil(node.content.size / 85)) * 25.6 + 9.6;
    else {
      h = 9.6;
      node.descendants((c) => {
        if (c.isTextblock) { h += Math.max(1, Math.ceil(c.content.size / 80)) * 25.6; return false; }
        return true;
      });
    }
    estimates.set(node, h);
    return h;
  }

  function floatHeight(i) {
    const node = nodes[i];
    let h = floatH.get(node);
    if (h !== undefined) return h;
    const el = els[i];
    h = el.matches(FLOAT) || el.querySelector(FLOAT) ? 300 : el.hasAttribute('data-lettrine') ? 100 : 0;
    floatH.set(node, h);
    return h;
  }
  // Objets devant ou derrière le texte (images, zones de texte), affichés : placés par rapport à leur ligne, ils
  // peuvent tomber entre deux feuilles quand le texte bouge. Celui qui serait à cheval est ramené en entier sur
  // la feuille où se trouve son milieu (affichage seul : sa place enregistrée ne change pas, et il la reprend
  // dès qu'elle convient).
  const CALE = 'data-pm-cale';
  let wedged = new Set();
  function wedge() {
    const now = new Set();
    const set = [];
    if (paged && lay && lay.region && shownList && !spreading()) {
      const k = zoom();
      const mtop = mount.getBoundingClientRect().top;
      for (const f of floats) {
        const el = els[f];
        if (!el || !el.isConnected || el.hasAttribute(FAR)) continue;
        for (const x of el.matches(LOOSE) ? [el] : el.querySelectorAll(LOOSE)) {
          const q = x.getBoundingClientRect();
          if (!q.height) continue;
          const was = wedgeOf(x);
          const t = (q.top - mtop) / k - was;
          const h = q.height / k;
          const g = sheetAt(t + h / 2);
          let d = 0;
          if (h <= g.bottom - g.top) d = t < g.top ? g.top - t : t + h > g.bottom ? g.bottom - t - h : 0;
          if (Math.abs(d) < 0.5) d = 0;
          if (d) now.add(x);
          if (Math.abs(d - was) > 0.25) set.push([x, d]);
        }
      }
    }
    for (const x of wedged) if (!now.has(x) && x.hasAttribute(CALE)) set.push([x, 0]);
    wedged = now;
    if (set.length) mutate(() => { for (const [x, d] of set) if (d) x.setAttribute(CALE, d.toFixed(2) + 'px'); else x.removeAttribute(CALE); });
  }
  const wedgeOf = (el) => parseFloat(el.getAttribute(CALE)) || 0;
  // Feuille où se trouve la hauteur y (px depuis le haut de la zone d'écriture), ou la plus proche.
  function sheetAt(y) {
    let r = 0;
    while (r < 20000 && lay.region(r).bottom <= y) r++;
    const g = lay.region(r);
    if (r > 0 && y < g.top && y - lay.region(r - 1).bottom < g.top - y) return lay.region(r - 1);
    return g;
  }

  // Dernier bloc touché par ce qui dépasse du bloc f.
  function reach(f) {
    const R = lay.R;
    const n = nodes.length;
    // (Objet affiché après le texte.)
    if (lay.fend && lay.fend[f] >= R[n]) return n - 1;
    const bottom = Math.max(R[f] + floatHeight(f), lay.fend && lay.fend[f] ? lay.fend[f] + 1 : 0);
    let lo = f;
    let hi = nodes.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R[mid] < bottom) lo = mid; else hi = mid - 1; }
    return lo;
  }

  const current = (x) => (x && x.gen === gen ? x : null);
  // Marges qui se touchent : la plus grande des deux (ou leur somme si l'une est négative).
  // Bloc qui passe sous les objets à côté du texte (styles.css, clear : ligne d'une image seule).
  const under = (i) => i < nodes.length && nodes[i].type.name === 'paragraph' && !!(nodes[i].attrs.a || {})['data-ligne-image'];
  const collapse = (a, b) => (a >= 0 && b >= 0 ? Math.max(a, b) : a < 0 && b < 0 ? Math.min(a, b) : a + b);
  function slotOf(i) {
    if (looseNode(nodes[i])) return 0;
    const s = current(slots.get(nodes[i]));
    const m = current(meas.get(nodes[i]));
    let j = i + 1; // bloc suivant dans le fil du texte
    while (j < nodes.length && looseNode(nodes[j])) j++;
    const m2 = m && j < nodes.length ? current(meas.get(nodes[j])) : null;
    // (Suivi d'un bloc qui passe sous les objets : ce que les objets y ajoutent dépend de leur place dans les
    // pages, et c'est le découpage qui le compte.)
    if (paged && m2 && under(j)) return m.height + collapse(m.mb, m2.mt);
    if (s && s.next === (nodes[i + 1] || null)) return s.h;
    if (m) {
      if (j >= nodes.length) return s ? s.h : m.height + Math.max(0, m.mb);
      if (m2) return m.height + collapse(m.mb, m2.mt);
      if (s) return s.h;
      return m.height + Math.max(m.mb, 9.6);
    }
    if (s) return s.h;
    // (Place mesurée avant de tout remesurer — polices chargées, retour du mode lecture — : plus juste
    // que l'estimation d'après le texte, en attendant la nouvelle mesure.)
    const old = slots.get(nodes[i]);
    return old ? old.h : estimate(nodes[i]);
  }
  // Mesure d'un bloc pour le découpage (estimée d'après sa place s'il n'a jamais été affiché).
  function measOf(i) {
    if (looseNode(nodes[i])) return ZERO;
    const m = current(meas.get(nodes[i]));
    if (m) return m;
    const h = Math.max(1, slotOf(i) - 9.6);
    const node = nodes[i];
    const units = [{ y: 0, b: Math.min(h, 25.6), kind: 'start' }];
    if (node.isTextblock) for (let y = 25.6; y + 25.6 <= h; y += 25.6) units.push({ y, b: y + 25.6, kind: 'line', est: true });
    if (fnOut) { const f = fnIdsOf(node); if (f.length) units[0].fn = f; }
    return { height: h, mt: 0, mb: 9.6, units, est: true };
  }

  // Appels de note de bas de page d'un bloc jamais mesuré (identifiants, dans l'ordre du texte).
  const fnIds = new WeakMap();
  const FN_REF = /^<sup\b[^>]*\bclass="[^"]*\bft-fn-ref\b/;
  function fnIdsOf(node) {
    let list = fnIds.get(node);
    if (list) return list;
    list = [];
    node.descendants((c) => {
      if (c.type.name !== 'raw_inline') return true;
      const m = FN_REF.test(c.attrs.html) && / data-fn="([^"]+)"/.exec(c.attrs.html);
      if (m) list.push(m[1]);
      return false;
    });
    fnIds.set(node, list);
    return list;
  }

  // Taille et marges d'un objet à côté du texte (px, sans zoom), à sa place dans le texte. (Affiché sur une
  // autre page, ou dans le fil du texte, il a d'autres marges : elles sont relues sans la marque.)
  const geos = new WeakMap(); // nœud de l'objet → { side, bw, w, h, mt, mb, ml, mr, mto, gen }
  // (copy : élément de la copie d'un bloc retiré de l'affichage, où l'objet peut être lu.)
  function geoOf(node, el, copy) {
    const g = geos.get(node);
    if (g && g.gen === gen) return g;
    if (copy) el = copy;
    if (!el || !el.isConnected || el.closest('[' + FAR + ']')) return g || null;
    const read = () => {
      const k = zoom();
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const px = (v) => parseFloat(v) || 0;
      const x = { side: el.dataset.wrap === 'droite' ? 'droite' : 'gauche', bw: r.width / k, h: r.height / k, mt: px(cs.marginTop), mb: px(cs.marginBottom), ml: px(cs.marginLeft), mr: px(cs.marginRight), gen };
      x.w = Math.max(0, x.bw + x.ml + x.mr);
      // (En haut d'une page : l'écart choisi avec sa ligne ne compte plus.)
      x.mto = Math.max(0, Math.min(x.mt, 5));
      return x;
    };
    const put = [OUT, PLAT].filter((a) => el.hasAttribute(a)).map((a) => [a, el.getAttribute(a)]);
    const block = !copy && el.parentElement === mount;
    let v;
    if (!put.length && !(block && (el.hasAttribute(SP) || el.hasAttribute(SB) || el.querySelector('.ft-pg-gap')))) v = read();
    else {
      mutate(() => {
        for (const [a] of put) el.removeAttribute(a);
        try { v = block ? bare(el, read) : read(); } finally { for (const [a, x] of put) el.setAttribute(a, x); }
      });
    }
    // (Image pas encore chargée : relue au chargement.)
    if (!imagesReady(el)) v.gen = 0;
    geos.set(node, v);
    return v;
  }
  // Objets presque aussi larges que le texte : la bande trop étroite à côté d'eux reste sans texte (cote.js).
  // Blocs affichés seulement, revus quand leurs objets, ceux des blocs voisins ou la mise en page changent (pas le
  // texte : une frappe ne coûte rien ; paragraphe refait autour d'un objet, touche Entrée : sa marque est reposée).
  // Renvoie vrai si un objet change : son bloc est alors à mesurer de nouveau.
  const besides = new WeakMap(); // nœud d'un bloc → ses objets à côté du texte (nœuds, dans l'ordre)
  function besidesOf(node) {
    if (!node) return NONE;
    let list = besides.get(node);
    if (list) return list;
    list = [];
    const look = (x) => { const w = x.attrs.a && x.attrs.a['data-wrap']; if (w === 'gauche' || w === 'droite') list.push(x); };
    look(node);
    node.descendants(look);
    besides.set(node, list = list.length ? list : NONE);
    return list;
  }
  const sameList = (a, b) => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));
  const sided = new WeakMap(); // objet (son nœud) → { gen, own, prev, next, alt, look, full }
  const sidesIn = (el) => (el.matches(WRAP) ? [el] : [...el.querySelectorAll(WRAP)]).filter((x) => !x.closest('.ft-pg-gap'));
  // Bloc refait par le moteur (Entrée, Ctrl+Z…) : ses objets ont perdu leur marque, remise avant de le mesurer.
  function keepSides(i) {
    const own = besidesOf(nodes[i]);
    if (!own.length || !own.every((x) => sided.has(x))) return;
    const objects = sidesIn(els[i]);
    if (own.length !== objects.length || objects.every((x, j) => x.getAttribute(FULL) === sided.get(own[j]).full)) return;
    mutate(() => objects.forEach((x, j) => { const v = sided.get(own[j]).full; if (v === null) x.removeAttribute(FULL); else x.setAttribute(FULL, v); }));
  }
  function fillSides(list) {
    let changed = false;
    for (const i of list) {
      if (!floatHeight(i)) continue;
      const el = els[i];
      if (!el.isConnected || el.hasAttribute(FAR)) continue;
      const own = besidesOf(nodes[i]);
      const objects = sidesIn(el);
      const known = own.length === objects.length;
      const at = { gen: imagesReady(el) ? gen : 0, own, prev: besidesOf(nodes[i - 1]), next: besidesOf(nodes[i + 1]), alt: el.hasAttribute(ALT), look: JSON.stringify(nodes[i].attrs) };
      const same = (s) => s && s.gen === gen && s.alt === at.alt && s.look === at.look && sameList(s.own, own) && sameList(s.prev, at.prev) && sameList(s.next, at.next);
      if (known && own.every((x) => same(sided.get(x)))) {
        keepSides(i);
        continue;
      }
      let now = false;
      mutate(() => { now = window.FTCote.fill(el); });
      if (known) own.forEach((x, j) => sided.set(x, { ...at, full: objects[j].getAttribute(FULL) }));
      if (!now) continue;
      geos.delete(nodes[i]);
      nodes[i].descendants((x) => { geos.delete(x); });
      meas.delete(nodes[i]);
      slots.delete(nodes[i]);
      changed = true;
    }
    return changed;
  }
  // Interface note, document court : rien n'est découpé ni retiré de l'affichage, mais le texte ne s'écrit pas non
  // plus dans une bande étroite à côté d'un objet.
  function fillPlain() {
    const doc = view.state.doc;
    if ((nodes.length !== doc.childCount || nodes.some((x, i) => x !== doc.child(i))) && !collect()) return;
    const list = [];
    nodes.forEach((x, i) => { if (besidesOf(x).length) list.push(i); });
    if (list.length) fillSides(list);
  }
  // Hauteur du texte d'une page : un objet plus haut ne peut pas rester entier à côté du texte.
  let pageH = 0;
  const readPageH = () => { const g = pagesApi && pagesApi.region ? pagesApi.region(1) : null; pageH = g ? g.cb - g.ct : 0; return pageH; };
  const tooTall = (g) => !!g && pageH > 0 && g.mto + g.h > pageH - 1;
  // Objets du premier niveau à côté du texte plus hauts qu'une page : dans le fil du texte (coupés entre deux
  // lignes ou deux paragraphes, comme les autres). Renvoie vrai si l'un d'eux vient de changer.
  function checkTall(list) {
    if (!paged || !floats.length) return false;
    readPageH();
    let changed = false;
    for (const i of list) {
      if (!isBeside(nodes[i])) continue;
      if (!tooTall(geoOf(nodes[i], els[i]))) continue;
      tallBoxes.add(nodes[i]);
      slots.delete(nodes[i]);
      meas.delete(nodes[i]);
      for (let j = i - 1; j >= 0; j--) { slots.delete(nodes[j]); if (!looseNode(nodes[j])) break; }
      changed = true;
    }
    if (changed) markPlat(list);
    return changed;
  }
  const markPlat = (list) => {
    const on = (i) => paged && tallBoxes.has(nodes[i]);
    const todo = list.filter((i) => els[i].hasAttribute(PLAT) !== on(i));
    if (todo.length) mutate(() => { for (const i of todo) els[i].toggleAttribute(PLAT, on(i)); });
  };
  // Objets donnés au découpage : identifiant (place dans le texte et taille) → { i, rel, g }.
  const GEO0 = { side: 'gauche', bw: 200, w: 220, h: 200, mt: 5, mb: 8, ml: 0, mr: 20, mto: 5 };
  // (lo : distance entre le haut de sa ligne et sa place, quand il est accroché au milieu de la ligne ; hors de
  // l'identifiant, elle change avec les lignes.)
  function objectId(objs, i, rel, g, lo) {
    const id = [i, rel, g.side[0], g.w.toFixed(1), g.h.toFixed(1), g.mt.toFixed(1), g.mb.toFixed(1), g.ml.toFixed(1)].join(':');
    objs.set(id, { i, rel, g: { ...g, lo: lo || 0 } });
    return id;
  }

  // Hauteur d'un bloc dans le découpage (à la largeur d'une page tournée, s'il y est).
  const heightOf = (i) => (lay && lay.alt && lay.alt[i] ? altOf(i).m.height : measOf(i).height);

  // Mesure d'un bloc à la largeur d'une page tournée (pages tournées une à une) : faite à la demande, sur
  // une copie, pour les seuls blocs qui commencent sur une page tournée. Sa place garde l'écart d'avec
  // le bloc suivant.
  let altShift = '';
  function altOf(i) {
    const node = nodes[i];
    const a = measAlt.get(node);
    if (a && a.gen === gen && a.shift === altShift) return a;
    if (looseNode(node) || !els[i] || !els[i].isConnected) return null;
    const m = measureBlock(i, zoom(), true);
    const base = measOf(i);
    const r = { m, slot: Math.max(0, slotOf(i) - base.height + m.height), gen, shift: altShift };
    measAlt.set(node, r);
    return r;
  }

  // Dernier découpage et ce qui l'a donné : refait seulement si une place, une mesure ou une règle de
  // bloc a changé (la plupart des touches ne changent pas la hauteur du paragraphe : rien à redécouper).
  let memo = null;
  const sameUnits = (a, b) => {
    if (a.length !== b.length) return false;
    for (let j = 0; j < a.length; j++) if (a[j].y !== b[j].y || a[j].b !== b[j].b || a[j].kind !== b[j].kind || String(a[j].fn || '') !== String(b[j].fn || '') || String(a[j].fl || '') !== String(b[j].fl || '') || a[j].lo !== b[j].lo) return false;
    return true;
  };
  const sameMeas = (a, b) => a === b || (!!a && !!b && a.height === b.height && a.mt === b.mt && a.mb === b.mb && sameUnits(a.units, b.units));

  // Règles de découpage propres à un bloc : 1 page qui reste en place, 2 légende, 4 en-tête répété.
  const ruleBits = new WeakMap();
  function rulesOf(node) {
    let f = ruleBits.get(node);
    if (f === undefined) {
      f = 0;
      const a = node.attrs.a;
      if (a) {
        if (a['data-pg-start']) f |= 1;
        if (a.class && /\bft-legend\b/.test(a.class)) f |= 2;
        if (node.type.name === 'table' && a['data-header'] !== undefined && a['data-repeat'] !== undefined) f |= 4;
      } else if (node.type.name === 'raw_block' && /^<[^>]*\sdata-pg-start=/.test(node.attrs.html)) {
        // Objet fermé (plan…) posé en haut d'une page par un modèle de mise en page (modeles.js).
        f |= 1;
      }
      if (node.type.name === 'heading') f |= 16;
      ruleBits.set(node, f);
    }
    return f;
  }

  // Titre qui commence toujours une page (réglages des pages, « Nouvelle page avant ») : bit 32.
  const isChapter = (node) => {
    const c = pagesApi && pagesApi.chapters ? pagesApi.chapters() : 0;
    return !!c && node.type.name === 'heading' && node.attrs.level <= c && !/\bft-title\b/.test(node.attrs.a.class || '');
  };

  // Paragraphe à côté duquel un objet venu de la page d'avant peut se placer.
  const canHost = (node) => {
    if (node.type.name !== 'paragraph') return false;
    const a = node.attrs.a || {};
    return a['data-lettrine'] === undefined && (a['data-ligne-image'] === undefined || a['data-ligne-image'] === '') && !/\bft-legend\b/.test(a.class || '');
  };

  // Découpage qui ne se stabilise pas (chaque place d'un objet change les lignes d'à côté, qui changent sa
  // place…) : jusqu'à la modification suivante, les objets affichés déjà passés à la page suivante y restent, et
  // chaque bloc affiché finit chaque page au plus tôt des endroits essayés. Par suite de blocs affichés (runs) :
  // { i, R (premier bloc de la suite et sa place : si elle change, tout est à refaire), out (Map objet → dernière
  // zone où il ne reste pas avec sa ligne), caps (rang d'un bloc → Map zone → place dans le bloc du morceau qui
  // ouvre la page d'après, 0 : le bloc entier) }.
  let sticky = null; // { runs, n, epoch }
  // Objets qui ne se posent pas à côté des lignes d'un paragraphe coupé (voir fullerBreak), jusqu'à la modification
  // suivante : { at (identifiant → { i, R, over } du paragraphe), n, epoch, drops }.
  let after = null;
  // Fins de page fixées à partir de la zone r : elles ne valent plus (un objet quitte cette page, ou elle finit
  // ailleurs).
  function freeCaps(r) {
    for (const run of sticky.runs) for (const [i, c] of run.caps) {
      for (const z of c.keys()) if (z >= r) c.delete(z);
      if (!c.size) run.caps.delete(i);
    }
  }
  function stick(wide) {
    if (!sticky) sticky = { runs: [], n: 0, epoch };
    sticky.n++;
    const shown = (shownList || []).map((x) => x[0]);
    for (let a = 0, b; a < shown.length; a = b) {
      b = a + 1;
      while (b < shown.length && shown[b] === shown[b - 1] + 1) b++;
      const first = shown[a];
      const last = shown[b - 1];
      let run = sticky.runs.find((x) => x.i === first);
      if (!run) sticky.runs.push(run = { i: first, R: lay.R[first], out: new Map(), caps: new Map() });
      for (const [id, sp] of lay.spots) {
        if (sp.from < first || sp.from > last || run.out.get(id) >= sp.r - 1) continue;
        run.out.set(id, sp.r - 1);
        freeCaps(sp.r - 1);
      }
      // (Seulement à la fin des pages qu'un objet a quittées ; partout si cela n'a pas suffi.)
      const hot = new Set();
      for (const sp of lay.spots.values()) if (sp.from >= first && sp.from <= last) hot.add(sp.r - 1);
      const cap = (i, r, rel) => {
        if (!wide && !hot.has(r)) return;
        let c = run.caps.get(i);
        if (!c) run.caps.set(i, c = new Map());
        if (!c.has(r) || rel < c.get(r)) c.set(r, rel);
      };
      for (let i = first; i <= last; i++) {
        if (lay.opens[i] && i > first && !looseNode(nodes[i])) cap(i, zoneOf(lay.R[i]) - 1, 0);
        for (const br of lay.breaks.get(i) || []) {
          const rel = unitPos(i, br.j);
          if (rel !== null) cap(i, zoneOf(br.gapTarget) - 1, rel);
        }
      }
    }
  }
  // Fin de chaque page affichée du découpage en cours : cuts (Map zone → { i, rel } : premier texte de la page
  // d'après, dans le bloc i ; rel 0 : le bloc entier), out (Map identifiant → zone que l'objet a quittée).
  function ends() {
    const cuts = new Map();
    const out = new Map();
    const shown = new Set((shownList || []).map((x) => x[0]));
    for (const i of shown) {
      if (lay.opens[i] && !looseNode(nodes[i])) cuts.set(zoneOf(lay.R[i]) - 1, { i, rel: 0 });
      for (const br of lay.breaks.get(i) || []) {
        const rel = unitPos(i, br.j);
        if (rel !== null) cuts.set(zoneOf(br.gapTarget) - 1, { i, rel });
      }
    }
    for (const [id, sp] of lay.spots) if (shown.has(sp.from)) out.set(id, sp.r - 1);
    return { cuts, out };
  }
  const zoneOf = (y) => { let r = lay.last; while (r > 0 && lay.region(r).ct > y + 1) r--; return r; };
  // Découpages entre lesquels la mise en page tourne en rond : seul le premier endroit où ils diffèrent est fixé
  // (un objet passé à la page suivante y reste ; sinon la page finit au plus tard à l'un des endroits essayés : le
  // plus bas d'abord, puis, si elle tourne encore en rond, celui d'avant), la suite du texte se replace
  // d'elle-même. Renvoie faux s'ils ne diffèrent nulle part.
  function pin(states) {
    let first = Infinity;
    let tried = [];
    let ids = [];
    const at = (r) => { if (r < first) { first = r; tried = []; ids = []; } return r === first; };
    const before = (a, b) => a.i < b.i || (a.i === b.i && a.rel < b.rel);
    for (const s of states) {
      for (const [id, r] of s.out) if (states.some((x) => !x.out.has(id)) && at(r)) ids.push(id);
      for (const [r, c] of s.cuts) {
        if (states.every((x) => { const d = x.cuts.get(r); return d && d.i === c.i && d.rel === c.rel; }) || !at(r)) continue;
        tried.push(c);
      }
    }
    if (!tried.length && !ids.length) return false;
    // (Objet qui a déjà quitté cette page, que sa ligne y soit ou non : c'est la fin de la page qui reste à fixer.)
    const gone = (id) => !!sticky && sticky.runs.some((x) => x.out.get(id) >= first);
    ids = [...new Set(ids)].filter((id) => !tried.length || !gone(id));
    tried.sort((a, b) => (before(a, b) ? 1 : -1));
    const fixed = sticky ? sticky.runs.flatMap((x) => [...x.caps].filter(([, c]) => c.has(first)).map(([i, c]) => ({ i, rel: c.get(first) }))) : [];
    const cut = tried.find((c) => fixed.every((x) => before(c, x))) || tried[tried.length - 1] || null;
    const run = runOf(cut ? cut.i : 0, ids);
    if (!run) return false;
    sticky.n++;
    freeCaps(first);
    if (ids.length) for (const id of ids) run.out.set(id, gone(id) ? (run.out.get(id) || first) + 1 : first);
    else {
      if (!run.caps.has(cut.i)) run.caps.set(cut.i, new Map());
      run.caps.get(cut.i).set(first, cut.rel);
    }
    return true;
  }
  // Suite de blocs affichés où se trouve le bloc i (ou la ligne des objets ids).
  function runOf(i, ids) {
    if (!sticky) sticky = { runs: [], n: 0, epoch };
    for (const id of ids) { const sp = lay.spots.get(id); if (sp) i = sp.from; else i = Number(id.split(':')[0]); }
    const shown = (shownList || []).map((x) => x[0]);
    let j = shown.indexOf(i);
    if (j < 0) return null;
    while (j > 0 && shown[j - 1] === shown[j] - 1) j--;
    const first = shown[j];
    let run = sticky.runs.find((x) => x.i === first);
    if (!run) sticky.runs.push(run = { i: first, R: lay.R[first], out: new Map(), caps: new Map() });
    return run;
  }
  const capsAt = (i) => { for (const run of sticky ? sticky.runs : []) if (run.caps.has(i)) return run.caps.get(i); return null; };
  // Le texte d'au-dessus a bougé depuis (des blocs jamais mesurés le sont) : ce qui a été fixé plus bas ne vaut plus.
  function unstick(R) {
    const moved = (x) => Math.abs(R[x.i] - x.R) > 0.5;
    let any = false;
    if (sticky && sticky.runs.some(moved)) { sticky.runs = sticky.runs.filter((x) => !moved(x)); sticky.n++; any = true; }
    // (Un objet posé au-dessus de ce paragraphe depuis : il ne tient peut-être plus sur sa page.)
    const covered = (x) => after.drops < 20 && !sameCtx(overOf(x.i), x.over);
    if (after) for (const [id, x] of after.at) if (moved(x) || covered(x)) { after.at.delete(id); after.n++; after.drops++; any = true; }
    return any;
  }
  // Objets qui commencent au-dessus du bloc i et descendent à côté de lui (voir ctxOf).
  function overOf(i) {
    const c = measOf(i).ctx || NONE;
    const out = [];
    for (let j = 0; j < c.length; j += 4) if (c[j] < 3 && c[j + 1] < 1) out.push(c[j], c[j + 1], c[j + 2], c[j + 3]);
    return out;
  }
  // Place dans le bloc i de son endroit de coupure j (dans le texte), ou null.
  function unitPos(i, j) {
    const u = measOf(i).units[j];
    if (!j) return 0;
    if (!u || u.est || u.rel === undefined) return null;
    return u.kind === 'line' && u.line ? lineStartPos(i, u.rel, u.line) : u.rel;
  }
  // Endroits de coupure imposés du bloc i : Map zone → rang du morceau (au plus tard). (Le rang est gardé avec la
  // mesure : une fois le bloc retiré de l'affichage, ses lignes à côté d'un objet ne peuvent plus être relues.)
  const capRanks = new WeakMap(); // morceaux d'un bloc → Map place dans le bloc → rang
  function capsOf(i) {
    const c = capsAt(i);
    if (!c) return null;
    const m = measOf(i);
    const n = m.units.length;
    let ranks = capRanks.get(m.units);
    if (!ranks) capRanks.set(m.units, ranks = new Map());
    const out = new Map();
    for (const [r, rel] of c) {
      if (ranks.has(rel)) { out.set(r, ranks.get(rel)); continue; }
      if (rel > 0 && m.ctx && m.ctx.length && els[i].hasAttribute(FAR)) continue;
      let lo = 0;
      let hi = n - 1;
      while (rel > 0 && lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        const p = unitPos(i, mid);
        if (p === null) { lo = n; break; }
        if (p <= rel) lo = mid; else hi = mid - 1;
      }
      if (lo < n) { out.set(r, lo); ranks.set(rel, lo); }
    }
    return out;
  }

  // Page de chaque bloc gardé au découpage d'avant : un bloc gardé que le texte d'au-dessus rejoint sur sa
  // page (texte qui grandit et déborde) y reste à la suite s'il y tient, au lieu de passer à la page d'après.
  const keptAt = new WeakMap();
  let relayouts = 0;
  let reused = 0;
  let cutWithout = null; // le même découpage, sans l'objet accroché en rel dans le bloc i (images à ancrage fixe)
  function relayout() {
    relayouts++;
    if (sticky && sticky.epoch !== epoch) sticky = null;
    if (after && after.epoch !== epoch) after = null;
    const n = nodes.length;
    const sl = new Float64Array(n);
    nat = new Float64Array(n + 1);
    nat[0] = head;
    for (let i = 0; i < n; i++) { sl[i] = slotOf(i); nat[i + 1] = nat[i] + sl[i]; }
    if (!paged || !pagesApi) {
      lay = { R: nat, breaks: new Map(), push: null, inner: null, pageOf: null, last: 0 };
      cutWithout = null;
      return;
    }
    const off = pagesApi.offset();
    const keepOn = pagesApi.keep();
    const turned = !!(pagesApi.turned && pagesApi.turned());
    const cover = !!(pagesApi.cover && pagesApi.cover());
    if (turned) altShift = getComputedStyle(pageEl).getPropertyValue('--pg-shift').trim();
    const ms = new Array(n);
    const fl = new Uint8Array(n);
    const objs = new Map();
    const boxes = new Map(); // bloc du premier niveau à côté du texte → identifiant
    // Nouvelle page avant chaque titre de niveau 1 (ou 1 et 2) : 32 (réglages des pages, « Nouvelle page avant »).
    for (let i = 0; i < n; i++) {
      ms[i] = measOf(i);
      if (ms[i].objects) ms[i] = { ...ms[i], units: ms[i].units.map((u) => (u.fl ? { ...u, fl: u.fl.map((x) => objectId(objs, i, x.rel, geos.get(x.node) || x.geo, x.lo)), lo: u.fl.map((x) => Math.round(x.lo)).join() } : u)) };
      else if (ms[i] === ZERO && isBeside(nodes[i])) {
        const id = objectId(objs, i, 0, geoOf(nodes[i], els[i]) || { ...GEO0, h: estimate(nodes[i]) });
        boxes.set(i, id);
        ms[i] = { ...ZERO, units: [{ ...ZERO.units[0], fl: [id] }] };
      }
      else if (isAlone(nodes[i])) ms[i] = wholeOf(ms[i], pagesApi.region(0));
      fl[i] = rulesOf(nodes[i]) | (i + 1 < n && nodes[i + 1].type.name === 'table' ? 8 : 0);
      if (isChapter(nodes[i])) fl[i] |= 32;
      if (ms[i].ctx && wideBeside(ms[i])) fl[i] |= 64;
    }
    if (fnOut) measureNotes();
    const sigOf = () => (fnOut ? noteSig : '') + (sticky ? '|' + sticky.n : '') + (after ? '/' + after.n : '');
    const nSig = sigOf();
    if (memo && !turned && memo.gen === gen && memo.n === n && memo.head === head && memo.off === off && memo.keepOn === keepOn && memo.cover === cover && memo.nSig === nSig) {
      let same = true;
      // (Places à un quart de pixel près, comme les mesures enregistrées.)
      for (let i = 0; i < n && same; i++) same = Math.abs(sl[i] - memo.sl[i]) <= 0.25 && fl[i] === memo.fl[i] && sameMeas(ms[i], memo.ms[i]);
      if (same) {
        reused++;
        lay = memo.lay;
        memo.ms = ms;
        return;
      }
    }
    const regionCache = [];
    const region = (r) => {
      if (!regionCache[r]) {
        const g = pagesApi.region(r);
        regionCache[r] = { page: g.page, ct: g.ct - off, cb: g.cb - off, top: g.top - off, bottom: g.bottom - off, full: true, turned: !!g.turned };
      }
      return regionCache[r];
    };
    const cut = () => D.paginate({
      n,
      head,
      cover,
      slot: (i) => sl[i],
      meas: (i) => ms[i],
      keep: (i) => (keepOn && !!(fl[i] & 1)) || !!(fl[i] & 32),
      keptPage: (i) => (fl[i] & 32 ? undefined : keptAt.get(nodes[i])),
      legend: (i) => (fl[i] & 10) === 10,
      withNext: (i) => !!(fl[i] & 16),
      repeat: (i) => {
        if (!(fl[i] & 4)) return 0;
        const u = ms[i].units;
        return u[1] && u[1].kind === 'row' ? u[1].y - u[0].y : u[0].b;
      },
      region,
      alt: turned ? (i) => altOf(i) : null,
      note: fnOut && noteInfo.size ? (id) => noteInfo.get(id) : null,
      sep: sepH,
      width: measuredWidth || mount.clientWidth,
      box: (i) => (boxes.has(i) ? boxes.get(i) : null),
      object: (id) => objs.get(id).g,
      para: (i) => canHost(nodes[i]),
      under,
      // (Une ligne vide n'est pas repoussée : rien n'y manque de place.)
      sinks: (i) => !(fl[i] & 64) && nodes[i].content.size > 0 && !alone(i),
      out: sticky ? sticky.runs.flatMap((x) => [...x.out]) : null,
      caps: sticky ? capsOf : null,
      hold: after ? (id, i) => after.at.has(id) && after.at.get(id).i === i : null
    });
    cutWithout = (i, rel) => {
      const was = ms[i];
      const pin = (was.pins || []).find((x) => x.rel === rel);
      const other = (id) => !id.startsWith(`${i}:${rel}:`);
      const units = was.units.map((u, j) => {
        if (pin && u.y > pin.at + 0.5) return { ...u, y: u.y - pin.push, b: u.b - pin.push };
        // (Sa ligne, sans elle : jusqu'à la suivante.)
        const next = was.units[j + 1];
        if (pin && (!next || next.y > pin.at + 0.5)) return { ...u, b: next ? Math.min(u.b, next.y - pin.push) : u.b - pin.push };
        return u.fl && !u.fl.every(other) ? { ...u, fl: u.fl.filter(other) } : u;
      });
      ms[i] = { ...was, units };
      if (pin) sl[i] -= pin.push;
      try { return { ...cut(), of: i, units }; } finally { ms[i] = was; if (pin) sl[i] += pin.push; }
    };
    let result = cut();
    for (let a = 0; a < 3 && unstick(result.R); a++) result = cut();
    for (const [id, sp] of result.spots) { const x = objs.get(id); sp.id = id; sp.from = x.i; sp.rel = x.rel; sp.g = sp.alone ? { ...x.g, mb: sp.mb } : x.g; }
    // Ce que chaque bloc reçoit avant lui (coupure avant le bloc) et dans le bloc (coupures au milieu).
    const push = new Float64Array(n);
    const inner = new Float64Array(n);
    for (let i = 0, p = -1; i < n; i++) {
      push[i] = result.R[i] - (p >= 0 ? result.R[p] + result.S[p] + inner[p] : head);
      if (!looseNode(nodes[i])) p = i;
      for (const br of result.breaks.get(i) || []) inner[i] += br.add;
    }
    lay = { ...result, push, inner, region };
    for (let i = 0; i < n; i++) if (fl[i] & 1) keptAt.set(nodes[i], result.pageOf[i]);
    memo = { gen, n, head, off, keepOn, cover, sl, ms, fl, lay, nSig: sigOf() };
    for (const fn of layoutFns) fn();
    // Nombre de pages donné à pages.js à la fin du passage (un découpage intermédiaire, fait avec la
    // place estimée d'un bloc modifié, ferait redessiner toutes les feuilles pour rien).
    pageCount = Math.max(1, region(result.last).page + 1);
  }

  // ----- Notes de bas de page au pied des pages (mode avancé) -----

  const noteMeas = new WeakMap(); // nœud d'une note → { h, cuts, gen } (px, taille réelle)
  let noteInfo = new Map();       // identifiant → { h, cuts, node, pos }
  let noteSig = '';
  let sepH = 0;                   // place du filet au-dessus des notes d'une page
  let sepGen = 0;
  let foots = [];                 // index des blocs de notes (un seul, sauf le temps de les réunir : notes.js)
  let footsSeq = -1;
  const footList = () => {
    if (footsSeq !== seq) {
      footsSeq = seq;
      foots = [];
      for (let i = 0; i < nodes.length; i++) if (isFootBox(nodes[i])) foots.push(i);
    }
    return foots;
  };

  function setFnOut(on) {
    if (on === fnOut) return;
    fnOut = on;
    mutate(() => mount.classList.toggle(FN_OUT, on));
    // (Seule la place du bloc qui précède les notes change, et celle des blocs autour d'un objet à côté du texte.)
    for (const fi of footList()) if (fi > 0) slots.delete(nodes[fi - 1]);
    for (const f of floats) {
      if (!isBeside(nodes[f]) && !tallBoxes.has(nodes[f])) continue;
      slots.delete(nodes[f]);
      meas.delete(nodes[f]);
      for (let j = f - 1; j >= 0; j--) { slots.delete(nodes[j]); if (!isBeside(nodes[j])) break; }
    }
    nat = null;
    lay = null;
    memo = null;
    lastKey = '';
    noteInfo = new Map();
    noteSig = '';
    if (!on) setNoteDecorations([]);
  }

  // Hauteur de chaque note, et ses endroits de coupure (haut de chaque ligne après la première). Seules
  // les notes modifiées depuis la dernière fois sont mesurées.
  function measureNotes() {
    noteInfo = new Map();
    let sig = '';
    const k = zoom();
    for (const fi of footList()) {
      const el = els[fi];
      if (el.hasAttribute(FAR)) mutate(() => el.removeAttribute(FAR));
      // (Équations des notes encore à dessiner, document qui s'ouvre : dessinées avant la mesure, sinon
      // une note est mesurée sans elles, trop courte, et la note suivante se pose dessus.)
      draw(el);
      if (sepGen !== gen) {
        sepGen = gen;
        sepH = Math.round((parseFloat(getComputedStyle(el).fontSize) || 13) * 1.4);
      }
      const base = starts[fi] + 1;
      nodes[fi].forEach((ol, off) => {
        if (ol.type.name !== 'ordered_list') return;
        ol.forEach((li, off2) => {
          const id = li.attrs.a['data-fn'];
          if (!id || noteInfo.has(id)) return;
          const pos = base + off + 1 + off2;
          let m = noteMeas.get(li);
          if (!m || m.gen !== gen) {
            const dom = view.nodeDOM(pos);
            if (!dom || dom.nodeType !== 1) return;
            const r = dom.getBoundingClientRect();
            const cuts = noteLines(dom).slice(1).map((l) => (l.top - r.top) / k).filter((y) => y > 1);
            m = { h: r.height / k, cuts, gen };
            noteMeas.set(li, m);
          }
          noteInfo.set(id, { h: m.h, cuts: m.cuts, node: li, pos });
          sig += id + ':' + m.h.toFixed(2) + ';';
        });
      });
    }
    noteSig = sig;
  }

  // Lignes d'une note (tous ses paragraphes) : { top, bottom } à l'écran.
  const noteRange = document.createRange();
  function noteLines(li) {
    const rects = [];
    const w = document.createTreeWalker(li, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let x = w.nextNode(); x; x = w.nextNode()) {
      let list;
      if (x.nodeType === 3) {
        if (!x.data.length) continue;
        noteRange.selectNodeContents(x);
        list = noteRange.getClientRects();
      } else if (x.tagName === 'IMG' || x.tagName === 'BR' || x.getAttribute('contenteditable') === 'false') list = [x.getBoundingClientRect()];
      else continue;
      for (const r of list) if (r.height > 0) rects.push({ top: r.top, bottom: r.bottom });
    }
    rects.sort((a, b) => a.top - b.top);
    const lines = [];
    for (const r of rects) {
      const last = lines[lines.length - 1];
      if (last && r.top < last.bottom - 2) last.bottom = Math.max(last.bottom, r.bottom);
      else lines.push({ ...r });
    }
    // (Haut d'une ligne : à mi-chemin du bas de la ligne d'avant.)
    for (let i = 1; i < lines.length; i++) lines[i].top = (lines[i - 1].bottom + lines[i].top) / 2;
    return lines;
  }

  // Décorations des notes : place de chaque note (et le haut de sa partie visible), suites des notes
  // coupées (copie de la fin de la note en tête des notes de la page suivante), filet au-dessus des
  // notes de chaque page, numéro.
  const notesKey = new PluginKey('ft-notes-pages');
  let noteDecoSig = '';
  M.addPlugin(new Plugin({
    key: notesKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) => {
        const next = tr.getMeta(notesKey);
        if (next) return next;
        return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
      }
    },
    props: { decorations: (state) => notesKey.getState(state) }
  }));
  function setNoteDecorations(specs) {
    const sig = specs.map((s) => s.sig).join('|');
    // (Même place, mais décoration perdue : note remplacée par une modification, la première lettre tapée
    // dans une note vide par exemple. La note resterait cachée en haut du texte.)
    if (sig === noteDecoSig && notesKey.getState(view.state).find().length === specs.length) return;
    noteDecoSig = sig;
    const decos = [];
    for (const s of specs) {
      if (s.node) decos.push(Decoration.node(s.pos, s.pos + s.node.nodeSize, s.attrs));
      else decos.push(Decoration.widget(s.pos, () => contWidget(s), { key: s.sig, side: 1, ignoreSelection: true, stopEvent: () => true }));
    }
    const set = DecorationSet.create(view.state.doc, decos);
    busy = true;
    try {
      view.updateState(view.state.apply(view.state.tr.setMeta(notesKey, set).setMeta('addToHistory', false)));
    } finally {
      busy = false;
    }
  }
  // Suite d'une note coupée : la fin de la note, recopiée (sans numéro).
  function contWidget(s) {
    const wrap = document.createElement('div');
    wrap.className = 'pm-fn-cont' + (s.first ? ' pm-fn-top' : '');
    wrap.contentEditable = 'false';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = s.style;
    const clip = document.createElement('div');
    clip.className = 'pm-fn-clip';
    const inner = document.createElement('div');
    inner.style.marginTop = -s.y0 + 'px';
    clip.append(inner);
    const li = view.nodeDOM(s.liPos);
    if (li && li.nodeType === 1) {
      inner.innerHTML = li.innerHTML;
      inner.querySelectorAll('[contenteditable]').forEach((e) => e.removeAttribute('contenteditable'));
    }
    wrap.append(clip);
    // Clic : le curseur va dans la note.
    wrap.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const info = noteInfo.get(s.id);
      if (!info) return;
      view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(info.pos + info.node.nodeSize - 1), -1)));
      view.focus();
    });
    return wrap;
  }

  // Les notes posées d'après le découpage : chacune au bas de la page de son appel.
  function placeNotes() {
    const fl = fnOut ? footList() : [];
    if (!lay || !lay.notes || !fl.length) { setNoteDecorations([]); return; }
    const specs = [];
    const spread = spreading();
    let stride = 0;
    let base = 0;
    let colW = 0;
    if (spread) {
      const cs = getComputedStyle(mount);
      const gap = parseFloat(cs.columnGap) || 0;
      colW = (mount.clientWidth - gap) / 2;
      stride = colW + gap;
      base = shownList && shownList.length ? lay.pageOf[shownList[0][0]] : spreadAt;
    }
    let num = 0;
    const order = new Map();
    for (const id of noteInfo.keys()) order.set(id, ++num);
    const last = fl[fl.length - 1];
    const end = starts[last] + nodes[last].nodeSize - 1;
    lay.notes.forEach((list, r) => {
      if (!list || !list.length) return;
      const g = lay.region(r);
      let y = g.cb - lay.fh[r] + sepH;
      let x = '';
      if (spread) {
        if (g.page < spreadAt || g.page > spreadAt + 1) return;
        y -= g.ct;
        x = `left: calc(${((g.page - base) * stride).toFixed(2)}px + 1.8em); right: auto; width: calc(${colW.toFixed(2)}px - 1.8em);`;
      }
      list.forEach((p, k) => {
        const info = noteInfo.get(p.id);
        if (!info) return;
        const top = `top: ${y.toFixed(2)}px;${x}`;
        if (p.y0 < 0.5) {
          const clip = p.y1 < info.h - 0.5 ? `clip-path: inset(-2em -3em ${(info.h - p.y1).toFixed(2)}px -3em);` : '';
          const attrs = { style: top + clip, 'data-pm-n': String(order.get(p.id)) };
          if (!k) attrs.class = 'pm-fn-top';
          specs.push({ node: info.node, pos: info.pos, attrs, sig: `n:${info.pos}:${top}${clip}:${k ? '' : 't'}:${attrs['data-pm-n']}` });
        } else {
          const style = top + `height: ${(p.y1 - p.y0).toFixed(2)}px;`;
          specs.push({ pos: end, liPos: info.pos, id: p.id, y0: p.y0, style, first: !k, sig: `c:${p.id}:${p.y0.toFixed(2)}:${style}:${k ? '' : 't'}:${noteSig.length}:${info.node.content.size}` });
        }
        y += p.y1 - p.y0;
      });
    });
    // (Une note dont l'appel n'est pas encore placé reste cachée.)
    setNoteDecorations(specs);
    checkNotes(spread);
  }
  // Note affichée plus haute que sa mesure (style changé sans que rien ne le signale) : elle passerait sur
  // la marge du bas. Elle est remesurée et les pages refaites ; deux fois au plus par note et par série.
  function checkNotes(spread) {
    if (spread || busy) return;
    const k = zoom();
    let again = false;
    for (const info of noteInfo.values()) {
      const dom = view.nodeDOM(info.pos);
      if (!dom || dom.nodeType !== 1 || !dom.hasAttribute('data-pm-n')) continue;
      const h = dom.getBoundingClientRect().height / k;
      if (!h || Math.abs(h - info.h) <= OVER) continue;
      const r = retried.get(info.node);
      if (r && r.gen === epoch && r.n >= 2) continue;
      retried.set(info.node, { gen: epoch, n: r && r.gen === epoch ? r.n + 1 : 1 });
      noteMeas.delete(info.node);
      again = true;
    }
    if (!again) return;
    nat = null;
    lay = null;
    lastKey = '';
    requestAnimationFrame(() => { if (!busy) update(); });
  }

  // Titres contenus dans un bloc (niveaux 1 à 5), pour reprendre leur numérotation.
  function headingLevels(node) {
    let list = headings.get(node);
    if (list) return list;
    list = [];
    const visit = (c) => {
      if (c.type.name === 'heading') {
        if (!/\bft-title\b/.test(c.attrs.a.class || '')) list.push(c.attrs.level);
        return false;
      }
      return !c.isTextblock;
    };
    if (visit(node)) node.descendants(visit);
    headings.set(node, list);
    return list;
  }
  function countHeadings(node, counts) {
    for (const lv of headingLevels(node)) {
      if (lv < 1 || lv > 5) continue;
      counts[lv - 1]++;
      for (let j = lv; j < 5; j++) counts[j] = 0;
    }
  }
  // Valeur des compteurs posée sur un bloc (counter-set s'applique après counter-increment : un titre
  // reçoit les valeurs qui le comptent déjà, un autre bloc celles d'avant lui).
  const counterValue = (counts) => counts.map((c, j) => `fth${j + 1} ${c}`).join(' ');

  // ----- Ce qui est affiché -----

  // Blocs à afficher autour de l'écran : [a, b] (index).
  function windowRange() {
    const n = nodes.length;
    if (all) return [0, n - 1];
    if (spreading() && lay.pageOf) return spreadRange();
    if (!virtual) return [0, n - 1];
    const R = lay.R;
    const k = zoom();
    const mr = mount.getBoundingClientRect();
    const v = workspace.getBoundingClientRect();
    const vh = v.height / k;
    const y0 = (v.top - mr.top) / k - vh * MARGIN;
    const y1 = (v.bottom - mr.top) / k + vh * MARGIN;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (R[mid + 1] <= y0) lo = mid + 1; else hi = mid; }
    const a = lo;
    lo = a;
    hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R[mid] < y1) lo = mid; else hi = mid - 1; }
    return [a, Math.max(a, lo)];
  }

  // Double page : les blocs des pages spreadAt et spreadAt + 1, plus un bloc de chaque côté (le curseur
  // peut y passer aux flèches ; leurs colonnes sont hors de la vue).
  function spreadRange() {
    const n = nodes.length;
    const P = lay.pageOf;
    const p = spreadAt;
    // Premier bloc qui commence sur la page p ou après, et dernier qui commence au plus sur la page p + 1.
    let lo = 0;
    let hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (P[mid] < p) lo = mid + 1; else hi = mid; }
    const first = lo;
    lo = first;
    hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (P[mid] <= p + 1) lo = mid + 1; else hi = mid; }
    const a = Math.max(0, first - 1);
    return [Math.min(a, n - 1), Math.min(n - 1, Math.max(a, lo))];
  }

  // Page (à partir de 0) d'une position du texte, d'après le découpage.
  function pageOfPos(pos) {
    if (!lay || !lay.pageOf || !nodes.length) return null;
    const doc = view.state.doc;
    const i = Math.min(doc.resolve(Math.min(pos, doc.content.size)).index(0), nodes.length - 1);
    if (lay.spots && lay.spots.size) for (const sp of lay.spots.values()) if (sp.from === i && starts[i] + sp.rel === pos) return lay.region(sp.r).page;
    let p = lay.pageOf[i];
    const b = lay.breaks.get(i);
    if (b) {
      const u = measOf(i).units;
      for (const br of b) {
        const unit = u[br.j];
        if (unit && unit.rel !== undefined && starts[i] + unit.rel < pos) p++;
      }
    }
    return p;
  }

  function setSpread(p) {
    if (p === spreadAt) return;
    spreadAt = p;
    lastKey = '';
    for (const fn of spreadFns) fn(p);
  }

  function selectionBlocks() {
    const { $from, $to } = view.state.selection;
    const n = nodes.length;
    return new Set([Math.min($from.index(0), n - 1), Math.min($to.index(0), n - 1)]);
  }

  function deactivate() {
    lastKey = '';
    setFnOut(false);
    const had = virtual || shownBefore.size || marked.size || decoSig || outEls.size;
    virtual = false;
    if (!had) return;
    mutate(() => {
      for (const el of mount.querySelectorAll(MARKED)) {
        for (const at of MARKS) el.removeAttribute(at);
      }
      clearObjects();
    });
    counterSheet.textContent = '';
    shownBefore = new Set();
    shownList = null;
    marked = new Set();
    fresh = [];
    setDecorations([]);
  }

  function update(force) {
    if (off || busy || held || mount.offsetParent === null) return;
    if (pagesApi && pagesApi.pending()) { pagesApi.prepare(); return; }
    paged = !!(pagesApi && pagesApi.paged());
    if (paged !== fnOut) setFnOut(paged);
    // Éléments des blocs refaits par le moteur sans nouvelle liste (Ctrl+Z après une note ajoutée…) : la
    // liste est refaite, sinon les places mesurées sur des éléments retirés de la page seraient fausses.
    if (els.length && els.some((el) => !el.isConnected)) collect();
    if (!nat || !lay) {
      if (nodes.length !== view.state.doc.childCount || !nodes.length) collect();
      if (nodes.length !== view.state.doc.childCount) { deactivate(); return; }
    }
    const wasVirtual = virtual;
    virtual = nodes.length >= MIN_BLOCKS || spreading();
    if (!virtual && !paged) { deactivate(); fillPlain(); return; }
    if (paged && needAll) { measureAll(); return; }
    if (!lay) relayout();
    // Passage à l'affichage partiel : tous les blocs sont à revoir.
    if (virtual && !wasVirtual) fresh = els.slice();
    // Double page : le curseur a bougé (frappe, flèches, clic) hors des pages affichées : la vue le suit.
    if (spreading() && !all) {
      const h = view.state.selection.head;
      if (h !== spreadHead) {
        spreadHead = h;
        const pg = pageOfPos(h);
        if (pg !== null && (pg < spreadAt || pg > spreadAt + 1)) setSpread(pg - (pg % 2));
      }
    }
    const ranges = wantedRanges();
    const key = seq + ':' + paged + ':' + ranges.map((r) => r.join('-')).join(',');
    if (key === lastKey && !force) { sendCount(); placeNotes(); cutBoxes(); return; }
    lastKey = key;
    busy = true;
    try {
      const more = settle(ranges);
      // (Découpage pas encore stable, par exemple des blocs remesurés : un autre tour à l'image suivante,
      // quelques fois au plus par série de mesures.)
      if (more && (moreGen !== gen || moreRuns < 4)) {
        if (moreGen !== gen) { moreGen = gen; moreRuns = 0; }
        moreRuns++;
        requestAnimationFrame(() => { if (!busy) { lastKey = ''; update(); } });
      } else if (!more) moreRuns = 0;
    } finally {
      busy = false;
    }
    sendCount();
    placeNotes();
    cutBoxes();
    wedge();
    if (flowCheck) noteFlowing();
    for (const fn of settledFns) fn();
    zonesLater();
  }
  // Passages jusqu'à ce que le découpage et l'affichage soient d'accord. Renvoie vrai s'ils ne le sont pas
  // encore au bout du compte. zone : blocs à afficher aussi, loin de l'écran (settleZone).
  const PASSES = 24;
  function settle(ranges, zone, last) {
    const kept = new Set(sticky && sticky.epoch === epoch ? sticky.runs : []);
    let states = [];
    let same = 0;
    let more = true;
    for (let pass = 0; pass < PASSES && more; pass++) {
      // (Un objet qui change de page peut toucher d'autres blocs : les blocs à afficher sont revus.)
      if (pass) ranges = wantedRanges(zone);
      more = apply(ranges, pass < PASSES - 1);
      if (!more || more === 'mesure' || !paged || !lay || !lay.spots || !shownList) continue;
      const sig = pushSig(shownList.map((x) => x[0])) + [...lay.spots.keys()].join() + ctxSig();
      const at = states.findIndex((x) => x.sig === sig);
      // (Même découpage deux fois de suite : des mesures se précisent. Revenu après un autre : il tourne en rond.)
      same = at >= 0 && at === states.length - 1 ? same + 1 : 0;
      if (at >= 0 && !same && pass < 18 && pin(states.slice(at))) {
        states = [];
        relayout();
      } else if ((at >= 0 && !same) || same > 3 || pass > 15) {
        stick(pass > 19);
        relayout();
      }
      if (at < 0) states.push({ sig, ...ends() });
    }
    // (Fins de page fixées pendant que des mesures se précisaient : elles sont relâchées une fois, pour que la
    // mise en page ne dépende pas du chemin suivi. Si elle tourne encore en rond, elles sont fixées de nouveau.)
    if (!more && !last && sticky && sticky.runs.some((x) => !kept.has(x))) {
      sticky.runs = sticky.runs.filter((x) => kept.has(x));
      sticky.n++;
      relayout();
      return settle(wantedRanges(zone), zone, true);
    }
    return more;
  }
  // Entourage des blocs affichés, tel qu'ils viennent d'être mesurés.
  function ctxSig() {
    let s = '';
    if (floats.length) for (const [i] of shownList) { const m = meas.get(nodes[i]); if (m && m.ctx && m.ctx.length) s += `|${i}:${m.ctx.map(Math.round)}`; }
    return s;
  }
  // Blocs à afficher : autour de l'écran, la sélection, et ceux qui vont avec eux.
  function wantedRanges(zone) {
    const ranges = [windowRange()];
    // (Le bloc des notes, sorti du fil du texte, est toujours affiché.)
    if (fnOut) for (const fi of footList()) ranges.push([fi, fi]);
    if (!spreading()) {
      for (const i of selectionBlocks()) ranges.push([i, i]);
      for (const i of extra) if (i < nodes.length) ranges.push([i, i]);
    }
    if (zone) ranges.push([Math.max(0, zone[0]), Math.min(nodes.length - 1, zone[1])]);
    // Un bloc touché par une image habillée (ou une lettrine) s'affiche avec elle, et inversement.
    for (const r of ranges) {
      for (let was = null; was !== r.join();) {
        was = r.join();
        for (let k = floats.length - 1; k >= 0; k--) {
          const f = floats[k];
          if (f < r[0] && reach(f) >= r[0]) r[0] = f;
        }
        for (const f of floats) if (f >= r[0] && f <= r[1]) r[1] = Math.max(r[1], reach(f));
        // Une image habillée ne peut pas porter la place des blocs retirés (sa marge ne repousse pas le
        // texte qui suit) : le bloc d'avant, ou d'après, est affiché aussi (avec ce qui descend à côté de lui).
        while (r[0] > 0 && els[r[0]].matches(FLOAT)) r[0]--;
        while (r[1] < nodes.length - 1 && els[r[1]].matches(FLOAT)) r[1]++;
      }
    }
    return ranges;
  }
  function sendCount() {
    if (!pageCount) return;
    const n = pageCount;
    pageCount = 0;
    if (paged && pagesApi.setCount) pagesApi.setCount(n);
  }

  // Position d'un endroit mesuré dans un bloc (élément de la page) : la position du nœud dans le texte.
  function posBefore(el) {
    const d = el && el.pmViewDesc;
    return d && d.node && d.dom === el ? d.posBefore : null;
  }

  // Images pas encore chargées : la place du bloc n'est pas encore la bonne (il est remesuré au chargement).
  const stale = new WeakSet();
  function imagesReady(el) {
    for (const im of el.getElementsByTagName('img')) if (!im.complete) return false;
    return true;
  }

  // Mesure d'un bloc affiché, tel qu'il serait sans coupures de page : sur le bloc lui-même s'il n'en a
  // pas, sinon sur une copie sans intercalaires posée à sa place le temps de la mesure.
  // (Double page : le texte y est affiché au zoom de la double page ; ces mesures sont refaites au retour.)
  const spreadMeasured = new Set();
  // (wide : à la largeur d'une page tournée.)
  const measureBlock = (i, k, wide, here) => {
    if (spreading() && !wide) spreadMeasured.add(nodes[i]);
    return flat(() => measureBlockNow(i, k, wide, here));
  };
  // ----- Lignes à côté d'un objet -----
  // Un bloc à côté duquel descend une image, un tableau… (ou qui en contient) a des lignes plus courtes, et
  // leur nombre dépend de la place de l'objet : il est mesuré tel qu'il est affiché (measureShown), et son
  // entourage est noté avec sa mesure (ctx : hauteurs de chaque objet et de chaque coupure depuis son haut, place de
  // la coupure dans le texte). Dès
  // que l'entourage change (texte d'au-dessus modifié, bloc ou objet passé à une autre page), il est remesuré.
  const WRAP = '[data-wrap="gauche"], [data-wrap="droite"]';
  // Objets affichés à côté du texte, avec leurs marges : { i, el, right, o0, o1, w } (px depuis le haut de la
  // zone d'écriture, sans zoom). has(i) : le bloc i est affiché.
  function sideObjects(has, k) {
    const out = [];
    if (!floats.length && !placeEls.size) return out;
    const mtop = mount.getBoundingClientRect().top;
    const add = (i, el) => {
      const r = el.getBoundingClientRect();
      if (!r.height) return;
      const cs = getComputedStyle(el);
      if (cs.float === 'none') return;
      const px = (v) => parseFloat(v) || 0;
      const mt = el.hasAttribute(SP) ? 0 : px(cs.marginTop);
      out.push({ i, el, right: cs.float === 'right', o0: (r.top - mtop) / k - mt, o1: (r.bottom - mtop) / k + (el.hasAttribute(SB) ? 0 : px(cs.marginBottom)), w: r.width / k + px(cs.marginLeft) + px(cs.marginRight) });
    };
    for (const f of floats) {
      if (!has(f)) continue;
      const el = els[f];
      if (el.matches(WRAP)) { if (!el.hasAttribute(OUT) && !el.hasAttribute(PLAT)) add(f, el); } else for (const x of el.querySelectorAll(WRAP)) if (!x.hasAttribute(OUT)) add(f, x);
    }
    for (const el of placeEls.values()) {
      if (!el.isConnected || el.classList.contains('ft-pg-band')) continue;
      const b = window.FTVisibles.blockOf(el);
      if (b && has(b.i)) add(b.i, el);
    }
    return out;
  }
  // Entourage du bloc affiché i (vide : aucun objet ne le touche), ou null s'il ne se mesure pas ainsi
  // (tableau, zone en colonnes : leurs lignes ne passent pas à côté d'un objet).
  const alone = (i) => looseNode(nodes[i]) || els[i].tagName === 'TABLE' || els[i].classList.contains('ft-cols') || els[i].hasAttribute(ALT) || els[i].matches(WRAP);
  function ctxOf(i, objects, k) {
    if (!objects.length || alone(i)) return [];
    const r = els[i].getBoundingClientRect();
    const mtop = mount.getBoundingClientRect().top;
    const t = (r.top - mtop) / k;
    const b = (r.bottom - mtop) / k;
    const ctx = [];
    for (const x of objects) if (x.i === i || (x.i < i && x.o1 > t + 0.5 && x.o0 < b)) ctx.push(x.right ? 2 : 1, x.o0 - t, x.o1 - t, x.w);
    if (ctx.length) {
      for (const g of els[i].querySelectorAll('.ft-pg-gap')) {
        if (D.isPlace(g)) continue;
        const gr = g.getBoundingClientRect();
        if (gr.height <= 0.5) continue;
        const top = g.tagName === 'SPAN' ? D.cutTop(g) : gr.top;
        ctx.push(3, (top - r.top) / k, (gr.bottom - top) / k, g.pmViewDesc ? g.pmViewDesc.posBefore - starts[i] : 0);
      }
    }
    return ctx;
  }
  // Objets à côté du texte dans le bloc i, affichés avec leur ligne.
  const ownObjects = (i) => {
    if (!floatHeight(i)) return 0;
    let n = 0;
    for (const x of els[i].querySelectorAll(WRAP)) if (!x.hasAttribute(OUT)) n++;
    return n;
  };
  const NONE = [];
  // Bloc déjà mesuré à côté d'un objet de la largeur du texte ?
  function wideBeside(m) {
    const c = m.ctx || NONE;
    for (let j = 0; j < c.length; j += 4) if (c[j] !== 3 && c[j + 3] >= (measuredWidth || mount.clientWidth) - 1.5 && c[j + 2] > 1) return true;
    return false;
  }
  const sameCtx = (a, b) => a.length === b.length && a.every((v, j) => Math.abs(v - b[j]) <= 0.75);
  // Bloc affiché, mesuré tel qu'il est, avec ses coupures (retirées des nombres). (Entre deux blocs d'une liste
  // ou d'un encadré coupés, l'écart d'origine est relu sans les coupures : leurs marges s'y touchent.)
  function measureShown(i, k, ctx) {
    const el = els[i];
    draw(el);
    const joints = new Map();
    const gaps = [...el.querySelectorAll('.ft-pg-gap')].filter((g) => g.tagName !== 'SPAN' && !D.isPlace(g) && !g.classList.contains('ft-pg-rhead'));
    const old = meas.get(nodes[i]);
    // (Marges du bloc déjà lues, et pas de coupure entre ses paragraphes : rien à mesurer sans elles.)
    let mt = old && old.gen === gen && !gaps.length ? [old.mt, old.mb] : null;
    if (!mt && (gaps.length || el.hasAttribute(SP) || el.hasAttribute(SB))) {
      mutate(() => bare(el, () => {
        for (const g of gaps) { const e = D.jointOf(g); joints.set(g, e ? e.next - e.prev : 0); }
        const cs = getComputedStyle(el);
        mt = [parseFloat(cs.marginTop) || 0, parseFloat(cs.marginBottom) || 0];
      }));
    }
    const m = D.measure(el, k, { joint: (g) => joints.get(g) || 0 });
    if (mt) { m.mt = mt[0]; m.mb = mt[1]; }
    const r = finishMeasure(i, m, null);
    if (ctx.length) r.ctx = ctx;
    r.starts = new Map();
    if (ctx.length && !recut(i, r.starts)) {
      const whole = measureBlock(i, k);
      whole.ctx = [];
      for (let j = 0; j < ctx.length; j += 4) if (ctx[j] !== 3) whole.ctx.push(...ctx.slice(j, j + 4));
      whole.starts = new Map();
      return whole;
    }
    return old && old.gen === gen && sameUnitsNear(r.units, old.units) && Math.abs(r.height - old.height) <= 0.5 ? { ...old, ctx: r.ctx, starts: r.starts, own: r.own } : r;
  }
  // Coupures affichées dans un paragraphe dont les lignes ont changé depuis (objet déplacé, légende…) : la ligne
  // d'avant la coupure peut être restée courte, alors que des mots d'après y tiennent maintenant. Vrai début de la
  // ligne qui suit chaque coupure, noté dans at ; faux si un paragraphe tient sans sa coupure.
  function recut(i, at) {
    const el = els[i];
    const gaps = [...el.querySelectorAll('span.ft-pg-gap')];
    for (const g of gaps) {
      if (D.isPlace(g) || !g.pmViewDesc) continue;
      let tb = g.parentElement;
      while (tb !== el && !(tb.pmViewDesc && tb.pmViewDesc.node && tb.pmViewDesc.node.isTextblock)) tb = tb.parentElement;
      const rel = posBefore(tb);
      if (rel === null) continue;
      const cut = g.pmViewDesc.posBefore;
      const y = g.getBoundingClientRect().top + 1;
      const n = D.linesOf(tb).filter((l) => l.bottom <= y).length;
      if (!n) continue;
      const hide = gaps.filter((x) => x === g || (D.isPlace(x) && g.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING));
      let pos = null;
      mutate(() => {
        const was = hide.map((x) => x.getAttribute('style'));
        for (const x of hide) x.style.setProperty('display', 'none', 'important');
        try {
          const s = D.lineStart(tb, n);
          pos = s ? domPos(s) : -1;
        } catch { pos = null; } finally { hide.forEach((x, j) => { if (was[j] === null) x.removeAttribute('style'); else x.setAttribute('style', was[j]); }); }
      });
      if (pos === null) continue;
      if (pos < 0) return false;
      pos = beforeImages(pos, i);
      if (pos > cut) at.set(rel - starts[i] + ':' + n, pos - starts[i]);
    }
    return true;
  }
  // Mesure d'un bloc, avec son entourage s'il est affiché. (Affiché en haut d'une page, sans objet à côté : aussi
  // tel qu'il est ; sans la marge qui l'y amène, il se retrouverait à côté des objets de la page d'avant.)
  function measureHere(i, k) {
    keepSides(i);
    if (paged && !spreading() && els[i].isConnected && !els[i].hasAttribute(FAR) && (floats.length || placeEls.size)) {
      const ctx = ctxOf(i, sideObjects((j) => j <= i && i - j < 80 && !els[j].hasAttribute(FAR), k), k);
      if (ctx.length || (els[i].hasAttribute(SP) && !alone(i))) return measureShown(i, k, ctx);
    }
    return measureBlock(i, k);
  }
  const empty = (node) => node.type.name === 'paragraph' && !node.childCount;
  // Blocs affichés dont l'entourage a changé depuis leur mesure : remesurés. Renvoie vrai si une mesure change.
  function contexts(list, k) {
    if (spreading()) return false;
    const shown = new Set(list);
    const objects = sideObjects((i) => shown.has(i), k);
    let changed = false;
    for (const i of list) {
      const old = current(meas.get(nodes[i]));
      if (!old || alone(i) || (!objects.length && !old.ctx && !old.own)) continue;
      const ctx = ctxOf(i, objects, k);
      if ((sameCtx(ctx, old.ctx || NONE) && old.own === ownObjects(i)) || !imagesReady(els[i])) continue;
      // (Ligne vide : elle tient à côté de tout objet, sa hauteur ne change pas.)
      const m = empty(nodes[i]) && old.units.length === 1 && !els[i].hasAttribute(SP) ? { ...old, ctx, own: 0, starts: new Map() }
        : ctx.length || els[i].hasAttribute(SP) ? measureShown(i, k, ctx) : measureBlock(i, k);
      const same = m.units === old.units || (sameUnitsNear(m.units, old.units) && Math.abs(m.height - old.height) <= 0.5);
      meas.set(nodes[i], same ? { ...m, units: old.units, height: old.height } : m);
      // (Mêmes hauteurs, mais peut-être pas les mêmes mots au début de la ligne coupée.)
      if (same && !lay.breaks.has(i)) continue;
      if (!same) slots.delete(nodes[i]);
      changed = true;
    }
    return changed;
  }
  // Bloc tel qu'il serait sans coupures de page ni marges du moteur, le temps de fn (sans copie : le reste
  // de sa mise en page sert encore).
  const BARE = 'data-pm-mesure';
  const EDGE = [SP, SP + 'f', SB, SB + 'f'];
  function bare(el, fn) {
    const saved = EDGE.filter((a) => el.hasAttribute(a)).map((a) => [a, el.getAttribute(a)]);
    for (const [a] of saved) el.removeAttribute(a);
    el.setAttribute(BARE, '');
    try { return fn(); } finally {
      el.removeAttribute(BARE);
      for (const [a, v] of saved) el.setAttribute(a, v);
    }
  }
  function measureBlockNow(i, k, wide, here) {
    const el = els[i];
    draw(el);
    fillSides([i]);
    // (Une marge posée par le moteur fausserait aussi la mesure des marges du bloc ; une zone en colonnes
    // se mesure sur une copie mise en une colonne.)
    const plain = !wide && !el.classList.contains('ft-cols') && !el.hasAttribute(FAR) && !el.querySelector('.ft-pg-gap') && !el.hasAttribute(SP) && !el.hasAttribute(SB) && !el.hasAttribute(ALT);
    // Bloc affiché coupé par une page, ou poussé par une marge du moteur : mesuré sur place, intercalaires
    // et marges du moteur retirés le temps de la mesure. (Une copie se mettait en page entière, et le bloc
    // caché puis réaffiché aussi : deux fois tout le paragraphe à chaque frappe, très lent avec des équations.)
    const inPlace = !plain && !wide && !el.classList.contains('ft-cols') && !el.hasAttribute(FAR) && !el.hasAttribute(ALT) && !(here && el.hasAttribute(SP));
    let m;
    let map = null;
    if (plain) m = D.measure(el, k);
    else if (inPlace) mutate(() => bare(el, () => { m = D.measure(el, k); }));
    else {
      mutate(() => {
        const copy = el.cloneNode(true);
        for (const at of MARKS) copy.removeAttribute(at);
        if (wide) copy.setAttribute(ALT, altValue(el));
        copy.querySelectorAll('.ft-pg-gap').forEach((g) => g.remove());
        const a = [...el.querySelectorAll('*')].filter((x) => !x.closest('.ft-pg-gap'));
        const b = [...copy.querySelectorAll('*')];
        map = new Map(b.map((x, j) => [x, a[j]]));
        map.set(copy, el);
        const wasFar = el.hasAttribute(FAR);
        // (Mesure à la place affichée : la copie garde la marge posée par le moteur, ce qui l'entoure
        // ne change pas ; ses propres marges sont relevées sans elle.)
        const shownTop = here && !wasFar && el.hasAttribute(SP) ? getComputedStyle(el).marginTop : null;
        el.before(copy);
        if (!wide) el.setAttribute(FAR, '');
        if (wasFar && floatHeight(i) && window.FTCote.fill(copy)) {
          for (const [x, y] of map) if (y && x.hasAttribute(FULL)) y.setAttribute(FULL, x.getAttribute(FULL));
        }
        try {
          let mt = null;
          if (shownTop !== null) {
            mt = parseFloat(getComputedStyle(copy).marginTop) || 0;
            copy.style.setProperty('margin-top', shownTop, 'important');
          }
          m = D.measure(copy, k);
          if (mt !== null) m.mt = mt;
          for (const u of m.units) for (const x of u.fl || []) {
            const o = map.get(x.el);
            if (posBefore(o) !== null) geoOf(o.pmViewDesc.node, o, x.el);
          }
        } finally {
          copy.remove();
          if (!wasFar && !wide) el.removeAttribute(FAR);
        }
      });
    }
    return finishMeasure(i, m, map);
  }
  // Mesure relevée sur le bloc ou sur sa copie (map : élément de la copie → élément du bloc) : endroits de
  // coupure rapportés aux positions du texte.
  function finishMeasure(i, m, map) {
    const el = els[i];
    const base = starts[i];
    const units = [];
    // Objets accrochés à une ligne : leur place dans le texte et leur taille. (Plus haut qu'une page : l'objet
    // reste avec sa ligne, qui va jusqu'à son bas.)
    let objects = 0;
    if (pageH === 0 && paged) readPageH();
    const anchorsOf = (u) => {
      const list = [];
      for (const x of u.fl || []) {
        const o = map ? map.get(x.el) : x.el;
        const p = posBefore(o);
        const node = p === null ? null : o.pmViewDesc.node;
        const g = node && geoOf(node, o);
        if (!g) continue;
        if (tooTall(g)) { u.b = Math.max(u.b, u.y + g.mt + g.h + g.mb); continue; }
        const low = x.low === null ? g.w > x.room + 1 : x.low;
        list.push({ rel: p - base, node, geo: g, lo: low ? x.end - u.y : 0 });
      }
      objects += list.length;
      return list.length ? list : undefined;
    };
    for (const u of m.units) {
      const fl = anchorsOf(u);
      if (u.kind === 'start') { units.push({ y: u.y, b: u.b, kind: 'start', fn: u.fn, fl, bare: u.bare }); continue; }
      const orig = map ? map.get(u.at) : u.at;
      const p = posBefore(orig);
      if (p === null) {
        // (Ses appels de note et ses objets vont avec l'endroit d'avant.)
        const last = units[units.length - 1];
        if (u.fn) last.fn = (last.fn || []).concat(u.fn);
        if (fl) last.fl = (last.fl || []).concat(fl);
        continue;
      }
      units.push({ y: u.y, b: u.b, kind: u.kind, rel: p - base, line: u.line, fn: u.fn, fl });
    }
    if (imagesReady(el)) stale.delete(nodes[i]);
    else stale.add(nodes[i]);
    const pins = [];
    for (const x of m.pins || []) {
      const p = posBefore(map ? map.get(x.el) : x.el);
      if (p !== null) pins.push({ rel: p - base, at: x.at, y: x.y, push: x.push });
    }
    return { height: m.height, mt: m.mt, mb: m.mb, units, gen, objects, own: ownObjects(i), pins: pins.length ? pins : undefined };
  }

  const sameUnitsNear = (a, b) => a.length === b.length && a.every((u, j) => Math.abs(u.y - b[j].y) <= 0.5 && Math.abs(u.b - b[j].b) <= 0.5 && u.kind === b[j].kind && u.rel === b[j].rel && String(u.fn || '') === String(b[j].fn || '') && sameObjects(u.fl, b[j].fl));
  const sameObjects = (a, b) => (a ? a.length : 0) === (b ? b.length : 0) && (!a || a.every((x, j) => x.node === b[j].node && x.rel === b[j].rel && Math.abs(x.lo - b[j].lo) <= 0.5));

  // Place dans le texte d'un endroit trouvé par lineStart ({ node, offset }, offset -1 : l'élément lui-même).
  const domPos = (at) => (at.offset < 0 ? view.posAtDOM(at.node.parentNode, [...at.node.parentNode.childNodes].indexOf(at.node)) : view.posAtDOM(at.node, at.offset));
  // Image accrochée au début de la ligne (moteur/images.js) : elle passe à la page suivante avec la ligne.
  function beforeImages(pos, i) {
    const doc = view.state.doc;
    for (let guard = 0; guard < 16 && pos > starts[i]; guard++) {
      const before = doc.resolve(pos).nodeBefore;
      if (!before || before.type.name !== 'image_inline' || !/^(gauche|droite|devant|derriere)$/.test((before.attrs.a || {})['data-wrap'] || '')) break;
      pos -= before.nodeSize;
    }
    return pos;
  }

  // Début de la ligne n° line d'un paragraphe (rel : sa position dans le bloc), sans coupures : position.
  const lineStartPos = (i, rel, line) => flat(() => lineStartPosNow(i, rel, line));
  function lineStartPosNow(i, rel, line) {
    const node = nodes[i];
    // (À côté d'un objet, les lignes sont celles de l'affichage : gardées avec la mesure du bloc.)
    const here = current(meas.get(node));
    const shown = !!(here && here.ctx && here.ctx.length) && !els[i].hasAttribute(FAR);
    let cache = shown ? { map: here.starts } : lineStarts.get(node);
    if (!cache || (!shown && cache.gen !== gen)) { cache = { gen, map: new Map() }; lineStarts.set(node, cache); }
    const ck = rel + ':' + line;
    if (cache.map.has(ck)) return cache.map.get(ck);
    const el = els[i];
    draw(el);
    const tb = view.nodeDOM(starts[i] + rel);
    if (!tb || !el.contains(tb)) return null;
    let pos = null;
    const find = () => {
      try {
        const at = D.lineStart(tb, line);
        if (at) pos = domPos(at);
      } catch {
        pos = null;
      }
    };
    // (Bloc affiché : sur place, comme sa mesure ; sinon sur une copie.)
    if (shown) find();
    else if (!el.hasAttribute(FAR) && !el.hasAttribute(ALT) && !el.classList.contains('ft-cols')) mutate(() => bare(el, find));
    else mutate(() => {
      const copy = el.cloneNode(true);
      for (const at of MARKS) copy.removeAttribute(at);
      copy.querySelectorAll('.ft-pg-gap').forEach((g) => g.remove());
      // L'élément du paragraphe dans la copie, et ses textes (dans l'ordre) avec ceux de l'original.
      const path = [];
      for (let x = tb; x !== el; x = x.parentNode) path.unshift([...x.parentNode.childNodes].filter((c) => !(c.nodeType === 1 && c.classList.contains('ft-pg-gap'))).indexOf(x));
      let ctb = copy;
      for (const j of path) ctb = [...ctb.childNodes][j];
      const texts = (root, skipGaps) => {
        const out = [];
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
          acceptNode: (x) => (skipGaps && x.nodeType === 1 && x.classList.contains('ft-pg-gap') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
        });
        for (let x = w.nextNode(); x; x = w.nextNode()) out.push(x);
        return out;
      };
      const a = texts(tb, true);
      const b = texts(ctb, false);
      el.before(copy);
      const wasFar = el.hasAttribute(FAR);
      el.setAttribute(FAR, '');
      try {
        const at = D.lineStart(ctb, line);
        if (at) {
          const orig = a[b.indexOf(at.node)];
          if (orig) pos = at.offset < 0 ? view.posAtDOM(orig.parentNode, [...orig.parentNode.childNodes].indexOf(orig)) : view.posAtDOM(orig, at.offset);
        }
      } catch {
        pos = null;
      } finally {
        copy.remove();
        if (!wasFar) el.removeAttribute(FAR);
      }
    });
    if (pos !== null) pos = beforeImages(pos, i);
    const rel2 = pos === null ? null : pos - starts[i];
    if (rel2 !== null) cache.map.set(ck, rel2);
    return rel2;
  }

  // Équations dessinées à la demande (moteur/formules.js) : celles d'un bloc qui s'affiche ou se mesure.
  const draw = (el) => { const F = window.FTFormuleVue; if (F && F.lazyLeft()) F.drawLazy(el); };

  const guesses = new WeakMap(); // élément → marge prévue par le découpage, pour celle qu'il porte (SP)
  // Un passage : blocs affichés ou retirés, coupures dessinées, mesures, places ajustées au pixel près.
  // Renvoie true si les mesures ont changé le découpage des blocs affichés (un autre passage suit).
  function apply(ranges, canRetry) {
    const n = nodes.length;
    const k = zoom();
    const R = lay.R;
    // 1. Blocs affichés ou retirés ; marges : place des blocs retirés, coupures avant un bloc.
    let last = -1;
    let flow = -1; // (dans le fil du texte)
    const counts = [0, 0, 0, 0, 0];
    const counterRules = new Set();
    // Seuls les blocs qui changent d'état sont touchés : ceux affichés maintenant ou avant, et ceux
    // que le moteur vient de créer (le reste garde sa marque) : le coût ne dépend pas de la longueur.
    const shownNow = [];
    for (const [a, b] of ranges) for (let i = a; i <= b; i++) shownNow.push(i);
    shownNow.sort((x, y) => x - y);
    const list = [];
    const now = new Set();
    const wanted = new Map();   // élément → { guess, cv } (bloc placé par une marge)
    let c = 0;
    for (let j = 0; j < shownNow.length; j++) {
      const i = shownNow[j];
      if (j && shownNow[j - 1] === i) continue;
      list.push(i);
      now.add(els[i]);
      // (Bloc des notes sorti du fil du texte : ni marge, ni place.)
      if (fnOut && isFootBox(nodes[i])) continue;
      const after = last !== i - 1;
      if (after || (paged && lay.push[i] > D.EPS)) {
        const p = flow;
        const guess = R[i] - (p >= 0 ? R[p] + heightOf(p) + (lay.inner ? lay.inner[p] : 0) : 0);
        let cv = null;
        if (after) {
          // Numéros des titres à cet endroit : les titres comptés jusqu'ici (lui compris s'il en est un).
          for (; c < i; c++) countHeadings(nodes[c], counts);
          if (nodes[i].type.name === 'heading') countHeadings(nodes[i], counts);
          cv = counterValue(counts);
          if (nodes[i].type.name === 'heading') c = i + 1;
          counterRules.add(cv);
        }
        wanted.set(els[i], { guess, cv });
      }
      last = i;
      if (!looseNode(nodes[i])) flow = i;
    }
    // Dernier bloc du fil du texte (le bloc des notes de bas de page, sorti du fil, vient après lui).
    let end = n - 1;
    while (fnOut && end > 0 && isFootBox(nodes[end])) end--;
    mutate(() => {
      for (const el of now) { if (el.hasAttribute(FAR)) el.removeAttribute(FAR); draw(el); }
      placeObjects(now);
      for (const el of shownBefore) if (!now.has(el)) el.setAttribute(FAR, '');
      for (const el of fresh) { if (!now.has(el)) el.setAttribute(FAR, ''); }
      fresh = [];
      for (const el of marked) {
        const w = wanted.get(el);
        if (!w) unset(el, SP, CS);
        else if (!w.cv) unset(el, CS);
        unset(el, SB);
      }
      for (const [el, w] of wanted) {
        // (Déjà posée : elle suit la place prévue, et garde ce qui l'a ajustée au pixel près. Les objets et les
        // lignes d'à côté se retrouvent ainsi en face dès ce passage.)
        const was = guesses.get(el);
        if (!el.hasAttribute(SP)) setLen(el, SP, w.guess);
        else if (was !== undefined && Math.abs(w.guess - was) > 0.05) setLen(el, SP, lenOf(el, SP) + w.guess - was);
        guesses.set(el, w.guess);
        if (w.cv && el.getAttribute(CS) !== w.cv) el.setAttribute(CS, w.cv);
      }
      marked = new Set(wanted.keys());
      if (flow >= 0 && last < end) {
        setLen(els[flow], SB, R[n] - (R[flow] + heightOf(flow) + (lay.inner ? lay.inner[flow] : 0)));
        marked.add(els[flow]);
      }
      // Double page : blocs qui ouvrent une page (nouvelle colonne), colonne de la première page affichée.
      const brk = new Set();
      if (spreading() && list.length) {
        // (Bande d'objets au-dessus du bloc, sur la même page : c'est elle qui ouvre la page.)
        const banded = new Map();
        for (const sp of lay.spots.values()) if (sp.kind === 'block') banded.set(sp.i, lay.region(sp.r).page);
        for (const i of list) if (i !== list[0] && lay.push[i] > D.EPS && banded.get(i) !== lay.pageOf[i]) brk.add(els[i]);
        const col0 = String(spreadAt - lay.pageOf[list[0]]);
        if (mount.style.getPropertyValue('--pm-col0') !== col0) mount.style.setProperty('--pm-col0', col0);
      }
      for (const el of brkEls) if (!brk.has(el)) el.removeAttribute(BRK);
      for (const el of brk) if (!el.hasAttribute(BRK)) el.setAttribute(BRK, '');
      brkEls = brk;
      // Blocs sur une page tournée, à sa largeur.
      const alt = new Set();
      if (paged && lay.alt) for (const i of list) if (lay.alt[i]) alt.add(els[i]);
      for (const el of altEls) if (!alt.has(el)) el.removeAttribute(ALT);
      for (const el of alt) { const v = altValue(el); if (el.getAttribute(ALT) !== v) el.setAttribute(ALT, v); }
      altEls = alt;
    });
    shownBefore = now;
    shownList = list.map((i) => [i, els[i]]);
    // (Feuille réécrite seulement si elle change : chaque réécriture fait recalculer les styles de tout
    // le document.)
    const sheet = [...counterRules].map((v) => `#editor > [${CS}="${v}"] { counter-set: ${v} !important; }`).join('\n');
    if (counterSheet.textContent !== sheet) counterSheet.textContent = sheet;
    if (fillSides(list) && canRetry) { relayout(); return true; }

    // Mode avancé : les blocs affichés jamais mesurés (bloc modifié…) le sont avant de dessiner les
    // coupures, qui sont ainsi justes du premier coup.
    if (paged) {
      let measured = false;
      flat(() => {
        for (const i of list) {
          if (looseNode(nodes[i]) || !unmeasured(i)) continue;
          meas.set(nodes[i], measureHere(i, k));
          doubt.delete(nodes[i]);
          measured = true;
        }
      });
      // (Un bloc qui vient d'être mesuré peut pousser un bloc affiché en haut de la page suivante : un
      // autre passage lui pose sa marge, sinon il restait en bas de la page d'avant, hors de la feuille.)
      if (measured) {
        const before = pushSig(list);
        relayout();
        if (pushSig(list) !== before) return true;
        // (Nouveau découpage : ses objets passés à une autre page retrouvent leur numéro.)
        mutate(() => placeObjects(shownBefore));
      }
    }

    // (Tableau ou encadré à côté du texte devenu plus haut qu'une page.)
    if (paged && checkTall(list)) { relayout(); return true; }
    if (paged && pullText(k)) return true;

    // 2. Coupures au milieu des blocs affichés (mode avancé) : intercalaires.
    const specs = [];
    const cutAt = new Map(); // 'bloc:morceau' → place de la coupure
    const missed = [];
    if (paged) {
      for (const i of list) {
        const b = lay.breaks.get(i);
        const min = b ? parseFloat(els[i].style.minHeight) || 0 : 0;
        const high = min ? (min + b.reduce((h, x) => h + x.add, 0)).toFixed(1) + 'px' : null;
        if (els[i].getAttribute(MINH) !== high) mutate(() => { if (high) els[i].setAttribute(MINH, high); else els[i].removeAttribute(MINH); });
        if (!b) continue;
        const u = measOf(i).units;
        for (const br of b) {
          const unit = u[br.j];
          if (unit.est || unit.rel === undefined) continue;
          let pos;
          if (unit.kind === 'line') {
            const rel = unit.line ? lineStartPos(i, unit.rel, unit.line) : unit.rel + 1;
            // (Ligne qui n'existe pas dans l'affichage du moment : le bloc est remesuré plus bas.)
            if (rel === null) { missed.push(i); continue; }
            const fuller = unit.line ? fullerBreak(i, br, b) : 0;
            if (fuller < 0) { relayout(); return true; }
            pos = starts[i] + Math.max(rel, fuller);
          } else pos = starts[i] + unit.rel;
          const kind = unit.kind === 'row' ? 'row' : unit.kind === 'line' && unit.line ? 'line' : 'block';
          const repeat = kind === 'row' && br.target > br.gapTarget + D.EPS;
          cutAt.set(i + ':' + br.j, pos);
          specs.push({ i, br, kind, pos, stem: `pg:${kind}${repeat ? ':t' : ''}`, height: br.add - (repeat ? br.target - br.gapTarget : 0), head: repeat });
        }
      }
    }
    const places = paged ? placeSpecs(list, cutAt) : [];
    setDecorations(specs.concat(places));
    followPlan(specs.concat(places));
    const bands = new Map(); // bloc → bande d'objets au-dessus de lui
    for (const s of places) if (s.kind === 'band' && s.i < n) bands.set(s.i, s);
    if (bands.size || underEls.size) {
      const under = new Set([...bands.keys()].map((i) => els[i]));
      mutate(() => {
        for (const el of underEls) if (!under.has(el)) el.removeAttribute(SOUS);
        for (const el of under) if (!el.hasAttribute(SOUS)) el.setAttribute(SOUS, '');
      });
      underEls = under;
    }
    // Double page : les blocs sont dans des colonnes, leurs places à l'écran ne se comparent pas au
    // découpage (il est déjà juste : chaque coupure ouvre une colonne).
    if (spreading()) return false;

    // 3. Mesures des blocs affichés : leur place (quand le bloc suivant est affiché juste après, sans
    // marge posée), et en mode avancé leurs endroits de coupure.
    const mtop = mount.getBoundingClientRect().top;
    const top = new Map();
    for (const i of list) if (els[i].isConnected) top.set(i, (els[i].getBoundingClientRect().top - mtop) / k);
    let changed = false;
    let again = false; // lignes à côté d'un objet remesurées
    const record = (i, h) => {
      if (!imagesReady(els[i]) || els[i].hasAttribute(ALT)) return;
      const s = current(slots.get(nodes[i]));
      if (!s || Math.abs(s.h - h) > 0.25 || s.next !== (nodes[i + 1] || null)) {
        if (!s || Math.abs(s.h - h) > 0.25) changed = true;
        slots.set(nodes[i], { h, next: nodes[i + 1] || null, gen });
      }
    };
    const hasGaps = (i) => !!(lay.breaks.get(i) && paged);
    // (Bloc coupé, à côté d'un objet : ce que ses coupures ajoutent est retiré.)
    const inside = (i) => {
      const m = current(meas.get(nodes[i]));
      return m && m.ctx && m.ctx.length ? els[i].getBoundingClientRect().height / k - m.height : null;
    };
    for (const [i, t] of top) {
      if (looseNode(nodes[i])) continue;
      // (Jusqu'au bloc suivant dans le fil du texte : un objet devant ou derrière n'y est pas.)
      let j = i + 1;
      while (j < n && looseNode(nodes[j]) && top.has(j) && !els[j].hasAttribute(SP)) j++;
      if (!(j < n && top.has(j) && !els[j].hasAttribute(SP))) continue;
      const d = hasGaps(i) ? inside(i) : 0;
      if (d !== null) record(i, top.get(j) - t - d);
    }
    if (top.has(n - 1) && !looseNode(nodes[n - 1]) && !hasGaps(n - 1) && !els[n - 1].hasAttribute(SB) && !(lay.tail > 0)) record(n - 1, lastEnd(n - 1, top.get(n - 1), (mount.getBoundingClientRect().bottom - mtop) / k, k) - top.get(n - 1));
    const f = flowStart();
    if (top.has(f) && !els[f].hasAttribute(SP)) {
      const h0 = top.get(f);
      if (Math.abs(h0 - head) > 0.25) { head = h0; changed = true; }
    }
    if (paged) {
      for (const i of list) {
        const old = current(meas.get(nodes[i]));
        if (old || looseNode(nodes[i])) continue;
        meas.set(nodes[i], measureHere(i, k));
        changed = true;
      }
      if (contexts(list, k)) again = true;
    }
    // Ce qui dépasse des blocs affichés (images habillées, lettrines).
    for (const f of floats) {
      if (!top.has(f)) continue;
      const el = els[f];
      const tf = top.get(f) * k + mtop;
      let bottom = tf;
      for (const x of el.matches(FLOAT) ? [el] : el.querySelectorAll(FLOAT)) {
        const r = x.getBoundingClientRect();
        // (Sa marge du bas, sauf si elle porte la place des blocs retirés après elle.)
        const cs = getComputedStyle(x);
        const mb = x.hasAttribute(SB) ? 0.7 * parseFloat(cs.fontSize) : parseFloat(cs.marginBottom) || 0;
        bottom = Math.max(bottom, r.bottom + mb);
      }
      if (el.hasAttribute('data-lettrine')) bottom = Math.max(bottom, el.getBoundingClientRect().bottom, tf + 100 * k);
      const h = Math.max(1, (bottom - tf) / k);
      if (Math.abs(h - floatHeight(f)) > 0.5) { floatH.set(nodes[f], h); lastKey = ''; }
    }
    if (changed || again) {
      const before = paged ? breakSig(list) : '';
      relayout();
      if (paged && (again || breakSig(list) !== before)) return true;
    }

    // 4. Places ajustées au pixel près, de haut en bas : chaque bloc placé par une marge est à sa place,
    // chaque intercalaire a la hauteur qui met la suite en haut de la page suivante.
    const R2 = lay.R;
    const bySpec = new Map();
    for (const s of specs) { if (!bySpec.has(s.i)) bySpec.set(s.i, []); bySpec.get(s.i).push(s); }
    // (Texte plus haut que mesuré avant une coupure — mesure dépassée, quelle qu'en soit la cause : il
    // passerait sur la marge du bas, le pied de page et ses notes. Le bloc est remesuré et le découpage
    // refait ; deux fois au plus par bloc et par série de mesures.)
    const stale = new Set();
    const tooLow = (j) => {
      if (!canRetry || j < 0 || looseNode(nodes[j])) return;
      const r = retried.get(nodes[j]);
      if (r && r.gen === epoch && r.n >= 2) return;
      stale.add(j);
    };
    missed.forEach(tooLow);
    let cum = 0;
    const fixes = [];
    // Bloc que rien ne pousse, affiché ailleurs que prévu : la place du bloc d'avant est fausse (tableau qui passe
    // sous un objet, par exemple, faute de tenir à côté). Elle est relevée sur l'affichage.
    const drifts = [];
    // Bande d'objets au-dessus d'un bloc ou après le texte : sa marge va jusqu'à la hauteur prévue. (Le bloc la
    // suit, sa propre marge ne compte pas.)
    const adjustBand = (s) => {
      const el = placeEls.get(s.key);
      const first = el && el.isConnected ? el.firstChild : null;
      if (!first) return;
      const d = s.items[0].top - ((first.getBoundingClientRect().top - mtop) / k + cum);
      if (Math.abs(d) <= 0.05) return;
      const h = Math.max(0, (parseFloat(el.style.marginTop) || 0) + d);
      fixes.push(() => el.style.setProperty('margin-top', h + 'px', 'important'));
      if (s.i < n) cum += d;
    };
    let prev = -1;
    flow = -1;
    for (const i of list) {
      const el = els[i];
      if (bands.has(i)) adjustBand(bands.get(i));
      else if (el.hasAttribute(SP) && wanted.has(el)) {
        // (Objet devant ou derrière le texte : son propre écart avec sa ligne s'ajoute, et il ne pousse rien.)
        const free = looseNode(nodes[i]);
        const own = free ? (parseFloat(getComputedStyle(el).marginTop) || 0) - lenOf(el, SP) : 0;
        const d = R2[i] + own - (top.get(i) + cum);
        if (!free && paged && d < -OVER && prev === i - 1 && lay.push[i] > D.EPS) tooLow(flow);
        if (Math.abs(d) > 0.05) {
          const h = free ? 0 : heldBy(el, k);
          fixes.push(() => setLen(el, SP, lenOf(el, SP) + d + h));
          if (!free) cum += d;
        }
      } else if (paged && canRetry && prev === i - 1 && flow >= 0 && !looseNode(nodes[i]) && !wanted.has(el)) {
        const d = top.get(i) + cum - R2[i];
        const r = drifted.get(nodes[flow]);
        if (Math.abs(d) > OVER && !(r && r.gen === epoch && r.n >= 3)) drifts.push([flow, lay.S[flow] + d]);
      }
      prev = i;
      if (wanted.has(el)) guesses.set(el, R2[i] - (flow >= 0 ? R2[flow] + heightOf(flow) + (lay.inner ? lay.inner[flow] : 0) : 0));
      if (!looseNode(nodes[i])) flow = i;
      for (const s of bySpec.get(i) || []) {
        const g = gapEls.get(s.key);
        if (!g || !g.isConnected) continue;
        let got;
        let want;
        if (s.kind === 'block') {
          const target = view.nodeDOM(s.pos);
          if (!target || target.nodeType !== 1) continue;
          got = (target.getBoundingClientRect().top - mtop) / k;
          want = s.br.target;
        } else {
          const gr = g.getBoundingClientRect();
          got = (gr.bottom - mtop) / k;
          want = s.br.gapTarget;
          // (Haut de l'intercalaire : bas du texte d'avant, à la place prévue par le découpage.)
          if (s.kind === 'line' && (gr.top - mtop) / k + cum > s.br.target - s.br.add + OVER) tooLow(i);
        }
        const d = want - (got + cum);
        if (Math.abs(d) > 0.05) {
          const h = gapHeight(g) + d;
          fixes.push(() => setGapHeight(g, h));
          cum += d;
        }
        if (s.head) {
          const copy = gapEls.get(s.key + ':h');
          const table = g.closest('table');
          const row = table && [...table.rows].find((r) => !r.classList.contains('ft-pg-gap'));
          if (copy && row && !copy.cells.length) fixes.push(() => D.fillHeadCopy(copy, row));
        }
      }
    }
    const tail = places.find((s) => s.kind === 'band' && s.i >= n);
    if (last >= 0 && last < end) {
      const want = R2[n];
      const got = (tail ? els[last].getBoundingClientRect().bottom - mtop + lenOf(els[last], SB) * k : mount.getBoundingClientRect().bottom - mtop) / k + cum;
      const d = want - got;
      if (Math.abs(d) > 0.05) fixes.push(() => setLen(els[last], SB, lenOf(els[last], SB) + d));
    }
    if (tail) adjustBand(tail);
    if (stale.size) {
      for (const j of stale) {
        const r = retried.get(nodes[j]);
        retried.set(nodes[j], { gen: epoch, n: r && r.gen === epoch ? r.n + 1 : 1 });
        // (À côté d'un objet : tel qu'il est affiché, sinon il serait mesuré sans lui et tout serait redécoupé.)
        const m = current(meas.get(nodes[j]));
        if (m && m.ctx && m.ctx.length && els[j].isConnected && !els[j].hasAttribute(FAR)) meas.set(nodes[j], measureHere(j, k));
        else meas.delete(nodes[j]);
        slots.delete(nodes[j]);
      }
      relayout();
      return 'mesure';
    }
    if (fixes.length) mutate(() => { for (const f of fixes) f(); });
    if (drifts.length) {
      const [j, h] = drifts[0];
      const r = drifted.get(nodes[j]);
      drifted.set(nodes[j], { gen: epoch, n: r && r.gen === epoch ? r.n + 1 : 1 });
      slots.set(nodes[j], { h, next: nodes[j + 1] || null, gen });
      relayout();
      return true;
    }
    // (Places corrigées : un objet a pu bouger par rapport aux lignes d'à côté.)
    if (paged && fixes.length && canRetry && contexts(list, k)) { relayout(); return true; }
    return false;
  }
  // Bloc qui ne tient pas à côté d'un objet et passe dessous (un tableau) : hauteur dont l'objet le pousse, que sa
  // marge du haut contient déjà sans effet.
  function heldBy(el, k) {
    let p = el.previousElementSibling;
    while (p && (p.matches('.ft-pg-gap, .ft-pg-band, .ft-pg-fl') || getComputedStyle(p).float !== 'none' || getComputedStyle(p).position === 'absolute')) p = p.previousElementSibling;
    if (!p || p === el.previousElementSibling) return 0;
    const mb = parseFloat(getComputedStyle(p).marginBottom) || 0;
    const mt = parseFloat(getComputedStyle(el).marginTop) || 0;
    const free = p.getBoundingClientRect().bottom / k + collapse(mb, mt);
    return Math.max(0, el.getBoundingClientRect().top / k - free);
  }
  // Paragraphe qui ouvre une page à côté d'un objet venu de la page d'avant, alors que ses premières lignes, sans
  // l'objet, tiendraient sur la page d'avant (il a été mesuré avec l'objet) : le texte passe d'abord. Renvoie
  // { i, room (place restante) }, ou null. far : parmi les blocs retirés de l'affichage, sinon parmi les autres.
  let pulls = new WeakMap(); // blocs déjà vus : nœud → { epoch, room, no, gen }
  const LEAST = 15;          // une ligne de texte ordinaire (px)
  // (Revu si la page d'avant a gagné de la place depuis.)
  // (no : ses premières lignes, mesurées sans objet, n'y tiennent pas ; vrai tant que sa largeur ne change pas.)
  const pulled = (i, room) => { const p = pulls.get(nodes[i]); return !!p && (p.epoch === epoch || (p.no && p.gen === gen)) && room <= p.room + 1; };
  function pullable(far) {
    if (!lay || !lay.spots || !lay.spots.size || !lay.opens) return null;
    for (const sp of lay.spots.values()) {
      const i = sp.i;
      if (sp.kind !== 'para' || i >= nodes.length || els[i].hasAttribute(FAR) !== far) continue;
      // (Les titres juste au-dessus le suivent.)
      let a = i;
      while (a > 0 && !lay.opens[a] && (rulesOf(nodes[a - 1]) & 16)) a--;
      let j = a - 1;
      while (j >= 0 && looseNode(nodes[j])) j--;
      if (!lay.opens[a] || j < 0) continue;
      let r = lay.last;
      while (r > 0 && lay.region(r).ct > lay.R[a] + 1) r--;
      if (r < 1) continue;
      const y = lay.R[j] + lay.S[j] + lay.inner[j];
      const room = lay.region(r - 1).cb - (lay.fh ? lay.fh[r - 1] || 0 : 0) - y - (lay.R[i] - lay.R[a]);
      if (y > lay.region(r - 1).ct && room > LEAST && !pulled(i, room)) return { i, room };
    }
    return null;
  }
  function pullText(k) {
    let any = false;
    for (let x = pullable(false); x; x = pullable(false)) {
      const { i, room } = x;
      pulls.set(nodes[i], { epoch, room });
      const el = els[i];
      let m = null;
      mutate(() => bare(el, () => { el.setAttribute(BARE, 'seul'); m = D.measure(el, k); }));
      if (m.units[Math.min(1, m.units.length - 1)].b > room + D.EPS) {
        if (imagesReady(el)) pulls.set(nodes[i], { epoch, room, no: true, gen });
        continue;
      }
      meas.set(nodes[i], { ...finishMeasure(i, m, null), ctx: [], starts: new Map() });
      slots.delete(nodes[i]);
      any = true;
    }
    for (let x = besideRoom(); x; x = besideRoom()) {
      const { a, i, room } = x;
      pulls.set(nodes[i], { epoch, room });
      let m = null;
      mutate(() => bare(els[a], () => {
        m = finishMeasure(i, D.measure(els[i], k), null);
        const shown = new Set(shownList.map((y) => y[0]));
        m.ctx = ctxOf(i, sideObjects((y) => shown.has(y), k), k);
      }));
      if (!m.ctx.length || m.units[Math.min(1, m.units.length - 1)].b > room + D.EPS) continue;
      m.starts = new Map();
      meas.set(nodes[i], m);
      slots.delete(nodes[i]);
      any = true;
    }
    if (any) relayout();
    return any;
  }
  // Paragraphe qui ouvre une page alors que la page d'avant finit à côté d'un objet : il a été mesuré sans cet
  // objet, et ses lignes, plus courtes, s'y couperaient peut-être autrement (trois lignes ne se coupent pas, quatre
  // si). Sans la marge qui le pousse, il est affiché là : il y est mesuré, une fois par modification.
  function besideRoom() {
    if (!lay || !lay.sides || !lay.sides.length || !lay.opens || !shownList || spreading()) return null;
    const shown = new Set(shownList.map((x) => x[0]));
    for (const i of shown) {
      if (els[i].tagName !== 'P' || els[i].querySelector('.ft-pg-fl')) continue;
      let a = i;
      while (a > 0 && !lay.opens[a] && shown.has(a - 1) && (rulesOf(nodes[a - 1]) & 16)) a--;
      if (!lay.opens[a] || (rulesOf(nodes[a]) & 1) || isChapter(nodes[a]) || capsAt(a) || capsAt(i)) continue;
      let j = a - 1;
      while (j >= 0 && looseNode(nodes[j])) j--;
      if (j < 0 || !shown.has(j)) continue;
      const r = zoneOf(lay.R[a]);
      if (r < 1) continue;
      const y = lay.R[j] + lay.S[j] + lay.inner[j];
      const g = lay.region(r - 1);
      const room = g.cb - (lay.fh ? lay.fh[r - 1] || 0 : 0) - y - (lay.R[i] - lay.R[a]);
      if (y > g.ct && room > LEAST && !pulled(i, room) && lay.sides.some((o) => o.o0 < g.cb && o.o1 > y + 1 && o.o0 >= g.ct - 1)) return { a, i, room };
    }
    return null;
  }
  // Paragraphe coupé là où se pose un objet venu de la page d'avant : ses lignes d'après la coupure, plus courtes,
  // sont à côté de l'objet, et la page en contient moins de mots que la page d'avant n'en a la place. Début
  // (place dans le bloc) de la ligne qui passe à la page suivante quand le texte remplit la page d'avant de lignes
  // entières, ou 0. (Sans cela, la coupure n'avancerait que d'une ligne par passage.) Paragraphe qui y tient alors
  // tout entier : il n'est coupé qu'à cause de l'objet, qui se posera après lui (after) ; -1.
  const fullers = new WeakMap(); // nœud → { gen, room, rel } : la même place donne la même ligne
  function fullerBreak(i, br, list) {
    if (!lay.spots.size || capsAt(i) || els[i].tagName !== 'P') return 0;
    const here = [...lay.spots.values()].filter((sp) => sp.kind === 'line' && sp.i === i && sp.j === br.j);
    if (!here.length || !els[i].querySelector('.ft-pg-fl')) return 0;
    let r = lay.last;
    while (r > 0 && lay.region(r).ct > br.gapTarget + 1) r--;
    if (r < 1) return 0;
    let room = lay.region(r - 1).cb - (lay.fh ? lay.fh[r - 1] || 0 : 0) - lay.R[i];
    for (const b of list) { if (b === br) break; room -= b.add; }
    const done = fullers.get(nodes[i]);
    if (done && done.gen === gen && Math.abs(done.room - room) < 0.05) return done.rel;
    let rel = 0;
    const k = zoom();
    const el = els[i];
    mutate(() => {
      el.setAttribute(BARE, 'tout');
      try {
        const top = el.getBoundingClientRect().top;
        const lines = D.linesOf(el);
        let x = 0;
        while (x < lines.length && (lines[x].bottom - top) / k <= room + D.EPS) x++;
        if (x && x === lines.length) { rel = -1; return; }
        if (lines.length - x === 1) x--;
        if (x < 2 || x >= lines.length) return;
        const at = D.lineStart(el, x);
        if (at) rel = domPos(at) - starts[i];
      } catch { rel = 0; } finally { el.removeAttribute(BARE); }
    });
    if (rel < 0) {
      if (!after) after = { at: new Map(), n: 0, epoch, drops: 0 };
      after.n++;
      for (const sp of here) after.at.set(sp.id, { i, R: lay.R[i], over: overOf(i) });
    } else if (imagesReady(el)) fullers.set(nodes[i], { gen, room, rel });
    return rel;
  }
  // Objets affichés sur une autre page que leur ligne : marqués (numéro de leur place) ; les autres reprennent
  // leur place. (Appelé sans surveillance du moteur.)
  function placeObjects(now) {
    const want = new Map();
    if (paged && lay.spots) {
      for (const sp of lay.spots.values()) {
        if (!els[sp.from] || !now.has(els[sp.from])) continue;
        const el = objectEl(sp.from, sp.rel);
        if (el) want.set(el, sp);
      }
    }
    for (const [el] of outEls) if (!want.has(el)) { el.removeAttribute(OUT); el.removeAttribute(OUTW); outEls.delete(el); }
    const used = new Set(outEls.values());
    for (const [el, sp] of want) {
      let no = outEls.get(el);
      if (!no) { no = 1; while (used.has(no)) no++; used.add(no); outEls.set(el, no); }
      sp.no = no;
      if (el.getAttribute(OUT) !== String(no)) el.setAttribute(OUT, no);
      const w = sp.g.bw.toFixed(3) + 'px';
      if (el.getAttribute(OUTW) !== w) el.setAttribute(OUTW, w);
    }
    for (const f of floats) {
      const on = paged && tallBoxes.has(nodes[f]);
      if (now.has(els[f]) && els[f].hasAttribute(PLAT) !== on) els[f].toggleAttribute(PLAT, on);
    }
  }
  function clearObjects() {
    for (const el of wedged) el.removeAttribute(CALE);
    wedged = new Set();
    for (const el of mount.querySelectorAll('[' + OUT + ']')) { el.removeAttribute(OUT); el.removeAttribute(OUTW); }
    outEls.clear();
    for (const el of mount.querySelectorAll(':scope > [' + PLAT + ']')) el.removeAttribute(PLAT);
  }
  // Élément d'un objet du bloc i (rel : sa place dans le bloc, 0 : le bloc lui-même).
  function objectEl(i, rel) {
    if (!rel) return els[i];
    const el = view.nodeDOM(starts[i] + rel);
    return el && el.nodeType === 1 && els[i].contains(el) ? el : null;
  }
  // Places à dessiner pour les objets passés à une autre page, dans les blocs affichés.
  function placeSpecs(list, cutAt) {
    const out = [];
    if (!lay.spots || !lay.spots.size) return out;
    const n = nodes.length;
    const shown = new Set(list);
    const bands = new Map();
    let x = 0;
    for (const sp of lay.spots.values()) {
      x++;
      const host = Math.min(sp.i, n - 1);
      if (!shown.has(host) || !shown.has(sp.from) || !sp.no) continue;
      const item = { ...sp.g, no: sp.no, top: sp.top, page: lay.region(sp.r).page };
      const key = () => [sp.no, item.side[0], item.bw.toFixed(1), item.h.toFixed(1), item.ml.toFixed(1), item.mr.toFixed(1)].join(',');
      if (sp.kind === 'line' || sp.kind === 'para') {
        let pos = starts[sp.i] + 1;
        if (sp.kind === 'line') {
          // (Au début de la ligne qui ouvre la page : juste après la coupure.)
          const at = cutAt.get(sp.i + ':' + sp.j);
          if (at === undefined) continue;
          pos = at;
        }
        out.push({ kind: 'beside', i: sp.i, pos, items: [item], side: -1 + x * 0.001, stem: `fl:${key()}` });
        continue;
      }
      if (!bands.has(sp.i)) {
        // (Après le texte : avant le bloc des notes de bas de page.)
        let at = sp.i;
        if (at >= n && fnOut) for (const fi of footList()) at = Math.min(at, fi);
        bands.set(sp.i, { kind: 'band', i: sp.i, pos: at < n ? starts[at] : view.state.doc.content.size, items: [], side: -1, stem: 'band' });
        out.push(bands.get(sp.i));
      }
      const band = bands.get(sp.i);
      const prev = band.items[band.items.length - 1];
      item.opens = prev ? prev.page !== item.page : sp.i >= n ? lay.pageOf[n - 1] !== item.page : true;
      band.items.push(item);
      band.stem += `:${key()},${prev ? (item.top - prev.top).toFixed(1) : ''}`;
    }
    // (Le bloc sous la bande ne tient pas sur la même page : la bande va jusqu'en haut de la suivante.)
    for (const b of bands.values()) {
      let p = Math.min(b.i, n) - 1;
      while (p >= 0 && looseNode(nodes[p])) p--;
      b.height = b.items[0].top - (p >= 0 ? lay.R[p] + heightOf(p) + (lay.inner ? lay.inner[p] : 0) : 0);
      if (b.i >= n) continue;
      const end = b.items[b.items.length - 1];
      b.rest = Math.max(0, lay.R[b.i] - (end.top + end.h + end.mb));
      if (b.rest > D.EPS) b.stem += ':' + b.rest.toFixed(1);
    }
    return out;
  }
  function pushSig(list) {
    let s = breakSig(list);
    if (lay.push) for (const i of list) s += lay.push[i] > D.EPS ? i + '^' : '';
    return s;
  }
  function breakSig(list) {
    let s = '';
    for (const i of list) {
      const b = lay.breaks.get(i);
      if (b) s += i + ':' + b.map((x) => x.j + '/' + Math.round(x.target)).join(',') + ';';
      s += Math.round(lay.R[i]) + ' ';
    }
    // (Objets passés à une autre page : le bloc d'où ils viennent, l'endroit où ils sont.)
    if (lay.spots) for (const x of lay.spots.values()) s += `@${x.from}.${x.rel}>${x.i}.${x.j}`;
    return s;
  }

  // Mode avancé : tout remesurer (à l'ouverture, au passage en mode avancé, quand la largeur du texte ou les
  // polices changent). Les blocs sont mesurés tels qu'ils sont sans pages. Un document court l'est d'un coup.
  // Un long document fait comme Word et LibreOffice : les blocs affichés (l'écran) sont mesurés tout de
  // suite, les autres gardent une place estimée et sont mesurés ensuite, par petits morceaux, quand le
  // logiciel ne fait rien d'autre (measureLater) ; le nombre de pages se complète au fil de ces mesures, et
  // l'écran ne bouge pas.
  const measureAll = () => flat(measureAllNow);
  function measureAllNow() {
    needAll = false;
    zones = null;
    if (!nodes.length || nodes.length !== view.state.doc.childCount) collect();
    gen++;
    epoch++;
    busy = true;
    try {
      setDecorations([]);
      mutate(() => {
        for (const el of mount.querySelectorAll(MARKED)) {
          for (const at of MARKS) if (virtual ? at !== FAR : true) el.removeAttribute(at);
        }
        clearObjects();
      });
      tallBoxes = new WeakSet();
      counterSheet.textContent = '';
      // (Blocs refaits par le moteur en retirant les intercalaires : la liste des éléments est refaite.)
      if (els.some((el) => !el.isConnected)) collect();
      shownBefore = new Set(els.filter((el) => !el.hasAttribute(FAR)));
      shownList = null;
      marked = new Set();
      fresh = [];
      measuredWidth = mount.clientWidth;
      fullGen = gen;
      const shown = [];
      for (let i = 0; i < els.length; i++) if (!els[i].hasAttribute(FAR)) { draw(els[i]); shown.push(i); }
      measureInFlow(shown, (i) => !looseNode(nodes[i]));
      for (const f of floats) floatH.delete(nodes[f]);
    } finally {
      busy = false;
    }
    nat = null;
    lay = null;
    lastKey = '';
    relayout();
    update(true);
    if (virtual) measureLater();
  }
  // Bas du dernier bloc du fil du texte (top : son haut ; bottom : bas de la zone d'écriture, qui descend jusqu'au bas
  // des objets à côté du texte : en pages, le découpage les place à part).
  function lastEnd(i, top, bottom, k) {
    if (!paged || !floats.length) return bottom;
    return top + els[i].getBoundingClientRect().height / k + Math.max(0, parseFloat(getComputedStyle(els[i]).marginBottom) || 0);
  }
  // Mesure de blocs affichés à la suite les uns des autres, sans pages ni marges posées : leur place (jusqu'au
  // bloc suivant, s'il est affiché juste après) et leurs endroits de coupure. (want(i) : bloc à mesurer.)
  function measureInFlow(list, want) {
    if (!list.length) return;
    const k = zoom();
    const n = nodes.length;
    // (Objet dont la marge change : son bloc est à mesurer aussi.)
    const again = fillSides(list) ? new Set(list.filter((i) => !looseNode(nodes[i]) && !current(meas.get(nodes[i])))) : null;
    checkTall(list);
    const mtop = mount.getBoundingClientRect().top;
    const top = new Map(list.map((i) => [i, (els[i].getBoundingClientRect().top - mtop) / k]));
    const bottom = (mount.getBoundingClientRect().bottom - mtop) / k;
    if (top.has(flowStart())) head = top.get(flowStart());
    const done = list.filter((i) => want(i) || (again && again.has(i)));
    for (const i of done) {
      // (Jusqu'au bloc suivant dans le fil du texte : un objet devant ou derrière n'y est pas.)
      let j = i + 1;
      while (j < n && looseNode(nodes[j]) && top.has(j)) j++;
      const end = j < n ? (top.has(j) && !els[j].hasAttribute(SP) ? top.get(j) : null) : lastEnd(i, top.get(i), bottom, k);
      if (end !== null && imagesReady(els[i])) slots.set(nodes[i], { h: end - top.get(i), next: nodes[i + 1] || null, gen });
      meas.set(nodes[i], measureBlock(i, k));
      doubt.delete(nodes[i]);
    }
    if (!floats.length || !paged) return;
    // Entourage des blocs à côté d'un objet, tels qu'ils viennent d'être mesurés.
    const objects = sideObjects((i) => top.has(i), k);
    for (const i of done) {
      const m = current(meas.get(nodes[i]));
      const ctx = m ? ctxOf(i, objects, k) : NONE;
      if (ctx.length) { m.ctx = ctx; m.starts = new Map(); }
    }
  }

  // ----- Mesures en arrière-plan (long document, mode avancé) -----
  // Blocs jamais mesurés depuis la dernière remise à zéro, du début à la fin du texte : chaque passage
  // affiche une suite de blocs retirés le temps de la mesure (une seule mise en page pour toute la suite,
  // rien n'est peint entre-temps), puis refait le découpage en gardant l'écran à sa place.
  const SLICE = 12;         // ms de mesures par passage au moins (plus quand le logiciel n'a rien d'autre à faire)
  let run = 24;             // blocs mesurés ensemble (suit le temps que prend un bloc : 8 à 200)
  let perBlock = 0.4;       // ms par bloc mesuré (moyenne glissante)
  let lastRelayout = 0;
  let bgGen = 0;            // remise à zéro en cours
  let bgNext = 0;           // premier bloc pas encore vu
  let bgTimer = 0;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(() => fn({ timeRemaining: () => SLICE }), 30));
  function measureLater() {
    bgGen = gen;
    bgNext = 0;
    later();
  }
  function later() { if (!bgTimer) bgTimer = idle(backgroundStep, { timeout: 150 }); }
  // (doubt : blocs refaits qui gardent la mesure de ceux qu'ils remplacent, en attendant la leur : measureChanged.)
  const doubt = new WeakSet();
  const unmeasured = (i) => (looseNode(nodes[i]) ? paged && isBeside(nodes[i]) && !geos.has(nodes[i]) : doubt.has(nodes[i]) || !current(meas.get(nodes[i])));
  const hidden = (i) => { const el = els[i]; return !!el && el.isConnected && el.hasAttribute(FAR) && !el.hasAttribute(ALT); };
  // Blocs touchés par une image habillée ou une lettrine (le bloc f et ceux d'après, à côté d'elle) :
  // mesurés avec elle, dans le fil du texte.
  const zoneEnd = (f) => Math.max(reach(f), f + 6);
  // Une suite à mesurer à partir du bloc i : [i, j[ (j === i : rien à mesurer ici).
  function runFrom(i) {
    const n = nodes.length;
    let j = i;
    let min = 0;
    while (j < n && (j - i < run || j < min) && unmeasured(j) && hidden(j)) {
      if (floats.includes(j)) min = Math.max(min, zoneEnd(j) + 1);
      j++;
    }
    return j;
  }
  function backgroundStep(deadline) {
    bgTimer = 0;
    if (bgGen !== gen || !paged || off || !lay || spreading()) return;
    if (busy || held || mount.offsetParent === null || (pagesApi && pagesApi.pending())) { later(); return; }
    if (nodes.length !== view.state.doc.childCount || els.some((el) => !el.isConnected)) { collect(); bgNext = 0; }
    const t0 = performance.now();
    const budget = Math.min(40, Math.max(SLICE, deadline && deadline.timeRemaining ? deadline.timeRemaining() - 2 : SLICE));
    const lastShown = shownList && shownList.length ? shownList[shownList.length - 1][0] : -1;
    let changed = false;
    busy = true;
    try {
      flat(() => {
        while (bgNext < nodes.length && performance.now() - t0 < budget) {
          const i = bgNext;
          run = Math.max(8, Math.min(200, Math.floor((budget - (performance.now() - t0)) / perBlock)));
          const j = unmeasured(i) ? runFrom(i) : i;
          // (Bloc affiché : mesuré là où il est.)
          if (j === i) { bgNext++; continue; }
          const t = performance.now();
          measureRun(i, j - 1);
          perBlock = 0.7 * perBlock + 0.3 * Math.max(0.05, (performance.now() - t) / (j - i));
          bgNext = j;
          if (i <= lastShown) changed = 'above';
          else if (!changed) changed = true;
        }
      });
    } finally {
      busy = false;
    }
    const done = bgNext >= nodes.length;
    // Découpage refait si l'écran en dépend (blocs d'au-dessus), sinon de temps en temps (nombre de pages) et à la fin.
    if (changed && (changed === 'above' || done || performance.now() - lastRelayout > 400)) {
      lastRelayout = performance.now();
      keepingView(() => relayout());
    }
    // (Terminé : un bloc ajouté ensuite est mesuré quand il est affiché, sans relancer l'attente.)
    if (done) bgNext = Infinity;
    else later();
  }
  // Découpage refait sans que l'écran bouge : si la place des blocs d'au-dessus a changé, le défilement suit.
  function keepingView(fn) {
    const first = shownList && shownList.length ? shownList[0][0] : null;
    const before = first !== null && lay ? lay.R[first] : null;
    fn();
    if (before !== null && lay && first < nodes.length) {
      const d = (lay.R[first] - before) * zoom();
      if (Math.abs(d) > 0.5) workspace.scrollTop += d;
    }
    lastKey = '';
    update(true);
  }
  // Mesure des blocs a…b (retirés de l'affichage) : affichés le temps de la mesure, avec le bloc suivant
  // (pour la place du dernier) et, s'ils sont à côté d'une image habillée, depuis le bloc de l'image.
  function measureRun(a, b) {
    const n = nodes.length;
    let first = a;
    for (const f of floats) if (f < first && a <= zoneEnd(f)) first = f;
    const last = Math.min(b + 1, n - 1);
    const list = [];
    for (let i = first; i <= last; i++) list.push(i);
    const wasHidden = list.filter((i) => els[i].hasAttribute(FAR));
    const counts = [0, 0, 0, 0, 0];
    for (let c = 0; c < first; c++) countHeadings(nodes[c], counts);
    const el0 = els[first];
    const css = el0.style.getPropertyValue('counter-set');
    mutate(() => {
      for (const i of wasHidden) els[i].removeAttribute(FAR);
      for (const i of list) draw(els[i]);
      // (Numéros des titres : ceux du texte à cet endroit.)
      if (!el0.hasAttribute(CS)) el0.style.setProperty('counter-set', counterValue(counts));
    });
    try {
      measureInFlow(list, (i) => i >= a && i <= b && unmeasured(i));
    } finally {
      mutate(() => {
        for (const i of wasHidden) els[i].setAttribute(FAR, '');
        if (!el0.hasAttribute(CS)) {
          if (css) el0.style.setProperty('counter-set', css);
          else { el0.style.removeProperty('counter-set'); if (!el0.getAttribute('style')) el0.removeAttribute('style'); }
        }
      });
    }
  }
  // ----- Objets loin de l'écran -----
  // Un objet près d'une fin de page change les lignes d'à côté (il passe à la page suivante, ou la page finit
  // au milieu d'elles) : leur nombre n'est juste qu'une fois affichés ainsi. Chaque objet dans ce cas est affiché
  // un moment avec ses blocs, quand le logiciel ne fait rien d'autre, sans que l'écran bouge : le nombre de
  // pages et la place de tout ce qui suit ne changent plus quand on y arrive.
  let zones = null;          // blocs vérifiés : nœud → { seen (entourage essayé → mesure donnée), epoch, n }
  let zonesTimer = 0;
  let edited = -Infinity;    // dernière modification du texte
  const QUIET = 600;         // ms
  // Entourage du bloc i d'après le découpage (comme ctxOf, qui le lit à l'écran).
  function plannedCtx(i) {
    const t = lay.R[i];
    const b = t + heightOf(i) + (lay.inner ? lay.inner[i] : 0);
    const ctx = [];
    for (const x of lay.sides) if (x.i === i || (x.i < i && x.o1 > t + 0.5 && x.o0 < b)) ctx.push(x.side === 'droite' ? 2 : 1, x.o0 - t, x.o1 - t, x.w);
    if (ctx.length) {
      const u = measOf(i).units;
      let d = 0;
      for (const br of lay.breaks.get(i) || []) { ctx.push(3, u[br.j].y + d, br.add, 0); d += br.add; }
    }
    return ctx;
  }
  // Écart entre l'entourage prévu du bloc i et celui de sa mesure (had) : signature, vide s'ils s'accordent.
  function ctxGap(i, had) {
    const a = byPlace(plannedCtx(i));
    const b = byPlace(had.map((v, j) => (j % 4 === 3 && had[j - 3] === 3 ? 0 : v)));
    if (a.length === b.length && a.every((v, j) => Math.abs(v - b[j]) <= 1.5)) return '';
    return a.map(Math.round).join() + ';' + b.map(Math.round).join();
  }
  const byPlace = (ctx) => {
    const list = [];
    for (let j = 0; j < ctx.length; j += 4) list.push(ctx.slice(j, j + 4));
    return list.sort((a, b) => a[0] - b[0] || a[1] - b[1]).flat();
  };
  // Bloc loin de l'écran dont les lignes n'ont pas été mesurées avec l'entourage que lui donne le découpage : son
  // rang, ou -1. (Une fois par entourage et par mesure : ce que l'affichage donne ensuite l'emporte.)
  function nextZone(look) {
    if (!paged || off || !virtual || !lay || !lay.sides || spreading() || !floats.length) return -1;
    if (!zones) zones = new WeakMap();
    const pull = pullable(true);
    if (pull) return pull.i;
    const near = new Set();
    for (const x of lay.sides) {
      let lo = x.i;
      while (lo < nodes.length && (lo === x.i || lay.R[lo] < x.o1)) near.add(lo++);
    }
    for (let i = 0; i < nodes.length; i++) {
      const m = current(meas.get(nodes[i]));
      const had = m && m.ctx && m.ctx.length ? m.ctx : NONE;
      if (!had.length && !near.has(i)) continue;
      if (!els[i] || !els[i].hasAttribute(FAR) || alone(i) || (empty(nodes[i]) && m && m.units.length === 1)) continue;
      const sig = ctxGap(i, had);
      if (!sig) continue;
      let done = zones.get(nodes[i]);
      if (done && ((done.seen.has(sig) && done.seen.get(sig) === m) || (done.epoch === epoch && done.n > 3))) continue;
      if (look) return i;
      if (!done) zones.set(nodes[i], done = { seen: new Map(), epoch, n: 0 });
      if (done.epoch !== epoch) { done.epoch = epoch; done.n = 0; }
      done.n++;
      done.seen.set(sig, m);
      return i;
    }
    return -1;
  }
  function zonesLater() {
    if (zonesTimer || !virtual || !paged || !floats.length || needAll) return;
    // (Après la frappe : le texte loin de l'écran attend que l'on s'arrête d'écrire.)
    const wait = edited + QUIET - performance.now();
    if (wait > 0) zonesTimer = setTimeout(() => { zonesTimer = 0; zonesLater(); }, wait);
    else zonesTimer = idle(zoneStep, { timeout: 400 });
  }
  function zoneStep() {
    zonesTimer = 0;
    if (!paged || off || !lay || spreading()) return;
    if (busy || held || mount.offsetParent === null || view.composing || (pagesApi && pagesApi.pending()) || (bgGen === gen && bgNext < nodes.length)) { if (!held) zonesLater(); return; }
    if (layDoc !== view.state.doc || els.some((el) => !el.isConnected)) return;
    const f = nextZone();
    if (f < 0) return;
    settleZone(f);
    zonesLater();
  }
  function settleZone(f) {
    const node = nodes[f];
    // (Le premier bloc à l'écran ne bouge pas.)
    const k = zoom();
    const y = (workspace.getBoundingClientRect().top - mount.getBoundingClientRect().top) / k;
    const R0 = lay.R;
    let lo = 0;
    let hi = nodes.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R0[mid] <= y) lo = mid; else hi = mid - 1; }
    const before = R0[lo];
    const zone = [f - 1, Math.min(nodes.length - 1, reach(f) + 1)];
    busy = true;
    try { settle(wantedRanges(zone), zone); } finally { busy = false; }
    const d = (lay.R[lo] - before) * k;
    if (Math.abs(d) > 0.5) workspace.scrollTop += d;
    lastKey = '';
    update(true);
    // (Mesure que donne l'affichage : elle n'est plus à refaire, même si elle s'écarte de ce qui était prévu.)
    const m = current(meas.get(node));
    const done = zones && zones.get(node);
    if (m && done && nodes[f] === node) done.seen.set(ctxGap(f, m.ctx || NONE), m);
  }

  // Mesures faites jusqu'à la hauteur y du texte (et une hauteur d'écran au-delà) : avant d'y aller.
  function measureUpTo(y) {
    if (!paged || !lay || bgGen !== gen || off) return;
    const k = zoom();
    const limit = y / k + (workspace.clientHeight / k) * (1 + MARGIN);
    // Bloc à cet endroit : il reste à l'écran une fois les blocs d'au-dessus mesurés (le défilement suit).
    const R0 = lay.R;
    let lo = 0;
    let hi = nodes.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R0[mid] <= y / k) lo = mid; else hi = mid - 1; }
    const anchor = lo;
    const before = R0[anchor];
    let changed = false;
    let since = 0;
    busy = true;
    try {
      flat(() => {
        while (bgNext < nodes.length && lay.R[bgNext] < limit) {
          const i = bgNext;
          const j = unmeasured(i) ? runFrom(i) : i;
          if (j === i) { bgNext++; continue; }
          measureRun(i, j - 1);
          since += j - i;
          bgNext = j;
          changed = true;
          if (since > 64) { relayout(); since = 0; }
        }
      });
    } finally {
      busy = false;
    }
    if (changed) {
      relayout();
      const d = (lay.R[anchor] - before) * k;
      if (Number.isFinite(d) && Math.abs(d) > 0.5) workspace.scrollTop += d;
      lastKey = '';
      update(true);
    }
  }

  // ----- Pages qui restent en place (mode avancé) -----
  // Comme dans les versions 1.x : après une modification, chaque page qui suit et qui commence par un
  // bloc entier garde ce bloc en haut (data-pg-start, enregistré avec le texte). Si le texte d'avant
  // grandit et déborde sur sa page, ce bloc suit ce texte (et passe à la page suivante s'il n'y tient
  // plus) ; s'il raccourcit, la page garde son début. Une page qui vient de se former parce que le texte d'au-dessus a débordé
  // (« flowing ») suit le texte, sinon chaque touche ajouterait une page.
  const KEEP = 'data-pg-start';
  // Pages gardées d'elles-mêmes après chaque modification (versions 1.1.5 à 2.5.26) : retirées à la demande de
  // l'auteur (2.5.27), elles laissaient des blancs quand le texte d'avant raccourcissait. Leurs marques sont
  // ôtées à l'ouverture ; celles d'un modèle de mise en page (sommaire sur sa page : « m… ») restent.
  const AUTO_KEEP = false;
  const wantedKeep = (id) => /^m[0-9a-z]{8,}$/.test(id || '');
  window.FTSchema.onPrepare((box) => {
    for (const el of box.querySelectorAll('[' + KEEP + ']')) if (!wantedKeep(el.getAttribute(KEEP))) el.removeAttribute(KEEP);
  });
  const keepKey = new PluginKey('ft-keep');
  const flowing = new WeakSet();
  let keepSeq = Date.now() % 100000;
  let flowCheck = null;     // { old : nœuds qui ouvraient une page, from : premier bloc après la modification }
  const opensPage = (i) => i > 0 && lay.opens[i] === 1 && !els[i].matches(FLOAT);
  const keptId = (node) => node.attrs.a && node.attrs.a[KEEP];
  const withKeep = (node, id) => {
    const a = { ...node.attrs.a };
    if (id) a[KEEP] = id;
    else delete a[KEEP];
    return { ...node.attrs, a };
  };

  // Blocs refaits sans changement de mise en page (seule la marque de page gardée change, Ctrl+Z
  // compris : le contenu reste le même objet) : leurs mesures passent au nouveau nœud.
  const sameBag = (x, y) => {
    const kx = Object.keys(x).filter((k) => k !== KEEP);
    return kx.length === Object.keys(y).filter((k) => k !== KEEP).length && kx.every((k) => x[k] === y[k]);
  };
  function sameLayout(o, nw) {
    if (o.type !== nw.type || o.content !== nw.content) return false;
    for (const k in nw.attrs) if (k === 'a' ? !sameBag(o.attrs.a, nw.attrs.a) : o.attrs[k] !== nw.attrs[k]) return false;
    return true;
  }
  function carryOver(a, b) {
    if (a === b) return;
    const pairs = [];
    const na = a.childCount;
    const nb = b.childCount;
    // Depuis le début, puis depuis la fin, tant que les blocs sont les mêmes ou refaits à l'identique.
    let i = 0;
    for (; i < na && i < nb; i++) {
      const o = a.child(i);
      const nw = b.child(i);
      if (o === nw) continue;
      if (!sameLayout(o, nw)) break;
      pairs.push([o, nw, i]);
    }
    for (let k = 1; na - k >= i && nb - k >= i; k++) {
      const o = a.child(na - k);
      const nw = b.child(nb - k);
      if (o === nw) continue;
      if (!sameLayout(o, nw)) break;
      pairs.push([o, nw, nb - k]);
    }
    if (!pairs.length) return;
    const map = new Map(pairs.map(([o, nw]) => [o, nw]));
    for (const cache of [meas, estimates, lineStarts, floatH, headings]) {
      for (const [o, nw] of pairs) if (cache.has(o) && !cache.has(nw)) cache.set(nw, cache.get(o));
    }
    for (const [o, nw] of pairs) {
      const sl = slots.get(o);
      if (sl && !slots.has(nw)) slots.set(nw, { ...sl, next: map.get(sl.next) || sl.next });
    }
    for (const [o, nw, k] of pairs) {
      const prev = k > 0 ? b.child(k - 1) : null;
      const ps = prev && slots.get(prev);
      if (ps && ps.next === o) slots.set(prev, { ...ps, next: nw });
    }
  }

  function noteFlowing() {
    const { old, from } = flowCheck;
    if (!paged || !lay || !lay.opens || layDoc !== view.state.doc) { if (!paged) flowCheck = null; return; }
    flowCheck = null;
    const k = from ? nodes.indexOf(from) : -1;
    const now = new Set();
    for (let i = 1; i < nodes.length; i++) if (opensPage(i)) now.add(nodes[i]);
    if (k >= 0) for (let i = k; i < nodes.length; i++) if (now.has(nodes[i]) && !old.has(nodes[i])) flowing.add(nodes[i]);
    for (const node of old) if (!now.has(node)) flowing.delete(node);
  }

  // Un bloc qui reçoit ou perd la marque garde son élément (une image refaite serait rechargée, et
  // mesurée avant de l'être) : seul l'attribut change.
  function keepView(node, accept) {
    const { dom, contentDOM } = PM.model.DOMSerializer.renderSpec(document, node.type.spec.toDOM(node));
    let cur = node;
    return {
      dom,
      contentDOM,
      update(nw) {
        if (nw.type !== cur.type) return false;
        let same = true;
        for (const k in nw.attrs) if (k === 'a' ? !sameBag(cur.attrs.a, nw.attrs.a) : cur.attrs[k] !== nw.attrs[k]) same = false;
        if (!same && !(accept && accept(nw, cur, dom))) return false;
        const id = keptId(nw);
        if (id) dom.setAttribute(KEEP, id);
        else dom.removeAttribute(KEEP);
        cur = nw;
        return true;
      }
    };
  }
  const keepViews = {};
  for (const [name, type] of Object.entries(view.state.schema.nodes)) {
    if (type.isBlock && type.spec.attrs && type.spec.attrs.a && type.spec.toDOM) keepViews[name] = (node) => keepView(node);
  }

  M.addPlugin(new Plugin({
    key: keepKey,
    props: { nodeViews: keepViews },
    appendTransaction(trs, oldState, newState) {
      if (!trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta(keepKey) || t.getMeta('addToHistory') === false)) return null;
      const a = oldState.doc;
      const b = newState.doc;
      const end = a.content.findDiffEnd(b.content);
      const begin = a.content.findDiffStart(b.content);
      if (!end || begin === null) return null;
      const dn = b.childCount - a.childCount;
      let tr = null;
      const pairs = new Map();
      // Entrée au milieu d'un bloc gardé recopie sa marque sur le nouveau bloc : on n'en garde qu'une,
      // sur le bloc qui a du texte (le premier si les deux en ont).
      const i0 = Math.max(0, b.resolve(Math.min(begin, b.content.size)).index(0) - 1);
      const i1 = Math.min(b.childCount - 1, b.resolve(Math.min(end.b, b.content.size)).index(0) + 1);
      const seen = new Map();
      const empty = (n) => !n.textContent.trim() && !/<(img|table|hr)\b|ft-image|ft-math/.test(n.attrs.html || '') && n.childCount <= 1 && !(n.firstChild && !n.firstChild.isText);
      for (let i = i0, pos = posOf(b, i0); i <= i1; pos += b.child(i).nodeSize, i++) {
        const node = (tr ? tr.doc : b).child(i);
        const id = keptId(node);
        if (!id) continue;
        const prev = seen.get(id);
        if (!prev) { seen.set(id, { i, pos }); continue; }
        tr = tr || newState.tr;
        const pn = tr.doc.child(prev.i);
        if (empty(pn) && !empty(node)) {
          tr.setNodeMarkup(prev.pos, null, withKeep(pn, null));
          seen.set(id, { i, pos });
        } else tr.setNodeMarkup(pos, null, withKeep(node, null));
      }
      // Ligne effacée juste avant un bloc gardé, curseur à son début (Retour arrière) : le bloc suit le
      // texte et remonte.
      const sel = newState.selection;
      const $h = sel.$head;
      if (b.content.size < a.content.size && sel.empty && $h.depth === 1 && $h.parentOffset === 0 && begin <= $h.pos) {
        const node = (tr ? tr.doc : b).child($h.index(0));
        if (keptId(node)) {
          tr = tr || newState.tr;
          tr.setNodeMarkup($h.before(1), null, withKeep(node, null));
        }
      }
      // Les pages d'après la modification gardent leur début (découpage du texte d'avant).
      // (Depuis la 2.5.27, plus aucune page n'est gardée d'elle-même : tout suit le texte. Seuls les débuts de
      // page voulus, posés par un modèle de mise en page, restent.)
      if (AUTO_KEEP && paged && lay && lay.opens && layDoc === a && pagesApi.keep() && nodes.length === a.childCount) {
        // (Fin de la modification faite au clavier d'après ses étapes : entre des lignes vides identiques,
        // la comparaison des deux textes la place trop tôt, et des pages d'avant la modification restaient
        // en place. Les modifications ajoutées ensuite, numéros des notes…, ne comptent pas.)
        const own = trs[0].mapping.maps;
        let endA = end.a;
        own.forEach((m, k) => m.forEach((os, oe) => {
          let p = oe;
          for (let q = k - 1; q >= 0; q--) p = own[q].invert().map(p, 1);
          endA = Math.max(endA, p);
        }));
        let i = 0;
        while (i < nodes.length && starts[i] < endA) i++;
        const old = new Set();
        for (let j = 1; j < nodes.length; j++) if (opensPage(j)) old.add(nodes[j]);
        // (Le bloc juste après la modification, curseur à son début, suit le texte : Retour arrière qui
        // efface la ligne vide d'au-dessus, le bloc remonte.)
        const atHead = sel.empty && $h.depth === 1 && $h.parentOffset === 0 ? $h.index(0) - dn : -1;
        for (let j = i; j < nodes.length; j++) {
          const node = nodes[j];
          if (j === atHead) continue;
          if (!old.has(node) || flowing.has(node) || !node.attrs.a || keptId(node) || isChapter(node)) continue;
          tr = tr || newState.tr;
          tr.setNodeMarkup(starts[j] + end.b - end.a, null, withKeep(node, (++keepSeq).toString(36)));
          pairs.set(node, tr.doc.child(j + dn));
        }
        const from = i < nodes.length ? nodes[i] : null;
        flowCheck = { old: new Set([...old].map((n) => pairs.get(n) || n)), from: pairs.get(from) || from };
      }
      return tr && tr.setMeta(keepKey, true);
    }
  }));
  // Retour arrière au début d'un bloc gardé en haut de sa page alors que la page d'avant finit en blanc
  // (texte d'au-dessus raccourci) : le bloc et la suite reprennent leur place à la suite du texte, sans
  // effacer quoi que ce soit ; les Retours arrière suivants effacent les lignes vides d'au-dessus une à
  // une. (Sinon chaque Retour arrière effaçait une ligne vide sans que rien ne bouge, puis le bloc
  // rejoignait d'un coup le paragraphe d'avant.)
  M.addPlugin(PM.keymap.keymap({
    Backspace: (state, dispatch) => {
      const { selection: sel, doc } = state;
      if (!paged || !sel.empty || sel.$from.depth !== 1 || sel.$from.parentOffset !== 0) return false;
      const i = sel.$from.index(0);
      const node = doc.child(i);
      if (!i || !keptId(node) || !lay || !lay.push || layDoc !== doc || nodes[i] !== node) return false;
      // (Place pour au moins deux lignes du bloc au bas de la page d'avant : sinon il n'y remonterait pas.)
      const m = measOf(i);
      const u = m.units;
      const end = lay.R[i] - lay.push[i];
      let r = 0;
      while (r < lay.last && lay.region(r).cb < end) r++;
      if (lay.region(r).cb - end < (m.mt || 0) + u[Math.min(1, u.length - 1)].b) return false;
      if (dispatch) {
        const tr = state.tr;
        let pos = sel.$from.before(1);
        for (let k = i; k < doc.childCount; pos += doc.child(k).nodeSize, k++) {
          if (keptId(doc.child(k))) tr.setNodeMarkup(pos, null, withKeep(doc.child(k), null));
        }
        dispatch(tr.setMeta(keepKey, true).scrollIntoView());
      }
      return true;
    }
  }), true);
  function posOf(doc, i) {
    let pos = 0;
    for (let k = 0; k < i; k++) pos += doc.child(k).nodeSize;
    return pos;
  }
  // Nombre de pages gardées, et « Remettre le texte à la suite » (Réglages des pages).
  function keptCount() {
    let n = 0;
    view.state.doc.forEach((node) => { if (keptId(node)) n++; });
    return n;
  }
  function releaseAll() {
    const tr = view.state.tr;
    view.state.doc.forEach((node, pos) => { if (keptId(node)) tr.setNodeMarkup(pos, null, withKeep(node, null)); });
    if (tr.docChanged) view.dispatch(tr.setMeta(keepKey, true));
  }

  // ----- Suivi -----

  workspace.addEventListener('scroll', () => {
    if (!virtual) return;
    extra.clear();
    // Mode avancé, saut au-delà des pages déjà mesurées (barre de défilement tirée, Ctrl+Fin…) : comme Word,
    // les pages d'avant sont mesurées d'abord, sinon l'endroit atteint bougerait ensuite.
    if (paged && lay && bgGen === gen && bgNext < nodes.length && !busy && !held) {
      const k = zoom();
      const bottom = (workspace.scrollTop + workspace.clientHeight * (1 + MARGIN)) / k;
      if (lay.R[bgNext] < bottom) { measureUpTo(workspace.scrollTop); return; }
    }
    update();
  }, { passive: true });

  // Aller à un élément du texte (plan, carte du temps…) : son bloc est d'abord affiché à sa place.
  const scrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args) {
    if (virtual && this !== mount && mount.contains(this)) {
      let el = this;
      while (el.parentElement !== mount) el = el.parentElement;
      if (el.hasAttribute(FAR)) {
        const i = els.indexOf(el);
        if (i >= 0) { extra.add(i); lastKey = ''; update(); }
      }
    }
    return scrollIntoView.apply(this, args);
  };
  window.addEventListener('resize', () => { if (active()) { lastKey = ''; update(); } });
  // Largeur du texte ou polices chargées : les mesures sont à refaire (toutes d'un coup en mode avancé,
  // au fil de l'affichage sinon).
  let width = 0;
  let measuredWidth = 0;    // largeur du texte lors de la dernière mesure complète
  let fullGen = 0;          // mesures de la dernière mesure complète
  function invalidate(fonts) {
    if (!fonts && paged && mount.clientWidth === measuredWidth && !needAll) return;
    gen++;
    epoch++;
    if (paged) needAll = true;
    nat = null;
    lay = null;
    lastKey = '';
    update();
  }
  new ResizeObserver(() => {
    // (Mode lecture, double page : la zone change de forme le temps de cette vue, pas la largeur du texte.)
    if (off || mount.classList.contains(SPREAD)) return;
    const w = mount.clientWidth;
    if (w === width) return;
    const had = width;
    width = w;
    if (had && active()) invalidate();
  }).observe(mount);
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { if (active()) invalidate(true); });
  // Image chargée après coup (document ouvert, image insérée) : le bloc qui la contient est remesuré,
  // même retiré de l'affichage (il est affiché le temps de la mesure).
  const loaded = new Set();
  let loadFrame = 0;
  mount.addEventListener('load', (e) => {
    if (e.target.tagName !== 'IMG') return;
    let el = e.target;
    while (el && el.parentElement !== mount) el = el.parentElement;
    if (!el) return;
    loaded.add(el);
    if (!loadFrame) loadFrame = requestAnimationFrame(remeasureLoaded);
  }, true);
  function remeasureLoaded() {
    loadFrame = 0;
    // Seuls les blocs mesurés avant le chargement sont à remesurer ; les autres le sont en s'affichant.
    const list = [...loaded].map((el) => els.indexOf(el)).filter((i) => i >= 0 && stale.has(nodes[i]));
    loaded.clear();
    if (!active() || busy || !lay) return;
    if (!list.length) { lastKey = ''; update(); return; }
    const k = zoom();
    const hidden = list.filter((i) => els[i].hasAttribute(FAR));
    busy = true;
    try {
      if (hidden.length) mutate(() => { for (const i of hidden) els[i].removeAttribute(FAR); });
      for (const i of list) {
        slots.delete(nodes[i]);
        floatH.delete(nodes[i]);
        const forget = (x) => { const d = x.pmViewDesc; if (d && d.node) geos.delete(d.node); };
        if (els[i].matches(WRAP)) forget(els[i]);
        els[i].querySelectorAll(WRAP).forEach(forget);
        meas.set(nodes[i], hidden.includes(i) ? measureBlock(i, k) : measureHere(i, k));
      }
      if (hidden.length) mutate(() => { for (const i of hidden) els[i].setAttribute(FAR, ''); });
    } finally {
      busy = false;
    }
    nat = null;
    lay = null;
    lastKey = '';
    update();
  }

  // Mode avancé : blocs modifiés loin de l'écran (numéros des légendes, renvois, notes renumérotées…),
  // mesurés tout de suite (sur une copie affichée) : sinon leur place n'est qu'estimée, et les coupures
  // de page voisines ne seraient justes qu'une fois le bloc affiché. (Des centaines de légendes ou de notes
  // renumérotées d'un coup : au bout d'un court moment, les autres gardent la mesure d'avant, presque toujours la
  // même, et sont vérifiés quand le logiciel ne fait rien d'autre.)
  const MEASURE_MAX = 100;
  const MEASURE_TIME = 60; // ms
  function measureChanged(a, b) {
    if (off || !paged || a.childCount !== b.childCount || nodes.length !== b.childCount) return 0;
    const k = zoom();
    const t0 = performance.now();
    let done = 0;
    let later = false;
    busy = true;
    try {
      flat(() => {
        for (let i = 0; i < nodes.length; i++) {
          if (a.child(i) === nodes[i] || looseNode(nodes[i]) || current(meas.get(nodes[i]))) continue;
          if ((done >= MEASURE_MAX || performance.now() - t0 > MEASURE_TIME) && els[i].hasAttribute(FAR)) {
            const old = current(meas.get(a.child(i)));
            const slot = slots.get(a.child(i));
            if (old && old.units.length) { meas.set(nodes[i], { ...old }); doubt.add(nodes[i]); }
            if (slot) slots.set(nodes[i], { ...slot, next: nodes[i + 1] || null });
            later = true;
            continue;
          }
          meas.set(nodes[i], measureHere(i, k));
          done++;
        }
      });
    } finally {
      busy = false;
    }
    if (later) measureLater();
    return done;
  }

  // Blocs refaits par le moteur loin de l'écran (numéros des légendes, plan…) : retirés tout de suite, comme ceux
  // qu'ils remplacent. Sinon la première mesure mettrait en page des centaines de blocs jamais montrés.
  function hideFresh(had) {
    if (!virtual || !fresh.length) return;
    const sel = [...selectionBlocks()];
    const far = had.length === els.length ? (j) => had[j] !== els[j] && had[j].hasAttribute(FAR)
      : (j) => fresh.length > FRESH_MAX && sel.every((x) => Math.abs(x - j) > FRESH_MAX);
    const made = new Set(fresh);
    const list = els.filter((el, j) => made.has(el) && !sel.includes(j) && far(j));
    if (list.length) mutate(() => { for (const el of list) el.setAttribute(FAR, ''); });
  }
  const FRESH_MAX = 60;

  // Le curseur ou la sélection vont dans un bloc retiré : il est réaffiché avant que le moteur n'y
  // pose la sélection (sa place exacte est rendue juste après).
  M.beforeUpdate((tr, state) => {
    if (!virtual || busy) return;
    const sel = state.selection;
    for (const pos of [sel.from, sel.to]) {
      const node = state.doc.child(Math.min(state.doc.resolve(pos).index(0), state.doc.childCount - 1));
      const i = nodes.indexOf(node);
      if (i >= 0 && els[i].hasAttribute(FAR)) mutate(() => els[i].removeAttribute(FAR));
    }
  });

  M.onUpdate((tr) => {
    if (busy) return;
    if (tr.docChanged) {
      epoch++;
      carryOver(tr.before, view.state.doc);
      // Blocs modifiés mesurés avant le découpage : il est fait une fois, avec leur vraie place.
      const had = els;
      collect();
      hideFresh(had);
      edited = performance.now();
      measureChanged(tr.before, view.state.doc);
      lastKey = '';
      update();
    }
    else if (active()) update();
    if (pendingScroll) {
      pendingScroll = false;
      scrollToSelection();
    }
  });

  // Défilement jusqu'à la sélection : une fois les blocs à leur place (le moteur le ferait trop tôt).
  function scrollToSelection() {
    const edgeTo = scrollEdge;
    scrollEdge = '';
    if (edgeTo) {
      workspace.scrollTop = edgeTo === 'start' ? 0 : workspace.scrollHeight;
      update();
    }
    let c;
    try { c = view.coordsAtPos(view.state.selection.head); } catch { return; }
    const v = workspace.getBoundingClientRect();
    const m = 5;
    if (c.top < v.top + m) workspace.scrollTop -= v.top + m - c.top;
    else if (c.bottom > v.bottom - m) workspace.scrollTop += c.bottom - (v.bottom - m);
    update();
  }

  // Début et fin du texte : le navigateur s'arrêterait aux blocs affichés.
  const edge = (end, extend) => (state, dispatch) => {
    if (!virtual) return false;
    const target = end ? Selection.atEnd(state.doc) : Selection.atStart(state.doc);
    const sel = extend ? TextSelection.create(state.doc, state.selection.anchor, target.head) : target;
    if (dispatch) {
      scrollEdge = end ? 'end' : 'start';
      dispatch(state.tr.setSelection(sel).scrollIntoView());
    }
    return true;
  };
  M.addPlugin(PM.keymap.keymap({
    'Ctrl-Home': edge(false, false),
    'Ctrl-End': edge(true, false),
    'Shift-Ctrl-Home': edge(false, true),
    'Shift-Ctrl-End': edge(true, true)
  }));

  M.addPlugin(new Plugin({
    props: {
      handleScrollToSelection() {
        if (!active()) return false;
        pendingScroll = true;
        return true;
      }
    }
  }));

  // Document ouvert : avant toute mise en page, seuls les premiers blocs sont affichés.
  M.onLoad(() => {
    virtual = false;
    lastKey = '';
    head = 0;
    decoSig = '';
    gapEls.clear();
    placeEls.clear();
    mutate(clearObjects);
    zones = null;
    gapPositions = new Set();
    if (off) { for (const el of mount.children) draw(el); return; }
    // Le moteur peut garder des éléments du document précédent : leurs marques sont toutes reprises.
    const ok = collect() && nodes.length >= MIN_BLOCKS;
    if (ok) {
      nat = new Float64Array(nodes.length + 1);
      for (let i = 0; i < nodes.length; i++) nat[i + 1] = nat[i] + slotOf(i);
    }
    const limit = (window.innerHeight || 800) * (1 + MARGIN);
    mutate(() => {
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        unset(el, SP, SB, CS, MINH);
        if (el.hasAttribute(PLAT)) el.removeAttribute(PLAT);
        if (ok && nat[i] > limit) el.setAttribute(FAR, '');
        else if (el.hasAttribute(FAR)) el.removeAttribute(FAR);
      }
    });
    nat = null;
    for (const el of els) if (!el.hasAttribute(FAR)) draw(el);
    shownBefore = new Set(els.filter((el) => !el.hasAttribute(FAR)));
    shownList = null;
    marked = new Set();
    fresh = [];
    counterSheet.textContent = '';
    virtual = ok;
    needAll = true;
    requestAnimationFrame(() => { lastKey = ''; update(); });
  });

  let restyleFrame = 0;
  window.FTVisibles = {
    update: () => { lastKey = ''; update(); },
    // Mesures en arrière-plan : faites jusqu'à la hauteur y du texte (avant d'y aller), ou toutes (essais).
    measureUpTo: (y) => measureUpTo(y),
    finishMeasures: () => {
      measureUpTo(Infinity);
      for (let a = 0; a < 500; a++) { const f = nextZone(); if (f < 0 || busy || held) break; settleZone(f); }
    },
    measuring: () => paged && (needAll || (bgGen === gen && bgNext < nodes.length) || nextZone(true) >= 0),
    // Pendant qu'il est redimensionné : la place gardée prend sa taille (px, sans zoom ; gap : écart avec le bord
    // du texte de son côté), et le texte d'à côté se remet en lignes. Le découpage suivant refait la place.
    sizePlace(el, { w, h, gap }) {
      const place = el.hasAttribute(OUT) ? window.FTVisibles.placeOf(el) : null;
      if (!place) { mutate(() => { window.FTCote.fill(el); }); return; }
      mutate(() => {
        place.style.setProperty('width', w + 'px', 'important');
        el.setAttribute(OUTW, w.toFixed(3) + 'px');
        place.style.height = h + 'px';
        place.style.setProperty(el.dataset.wrap === 'droite' ? 'margin-right' : 'margin-left', gap + 'px', 'important');
      });
    },
    // Le même objet remis à côté de sa ligne le temps de fn (export Word : c'est là qu'il est ancré).
    atHome(el, fn) {
      if (!el || !el.hasAttribute(OUT)) return fn();
      const no = el.getAttribute(OUT);
      let r;
      mutate(() => { el.removeAttribute(OUT); try { r = fn(); } finally { el.setAttribute(OUT, no); } });
      return r;
    },
    // fn pendant que le bloc du premier niveau qui contient el est mis en page seul : ni coupures de page, ni objets
    // des autres blocs, ses propres objets à côté de leur ligne (export Word : hauteur d'un objet dans son paragraphe).
    byItself(el, fn) {
      let top = el;
      while (top && top.parentElement !== mount) top = top.parentElement;
      if (!top) return fn();
      const outs = [...top.querySelectorAll('[' + OUT + ']')].map((x) => [x, x.getAttribute(OUT)]);
      let r;
      mutate(() => {
        for (const [x] of outs) x.removeAttribute(OUT);
        try { r = bare(top, () => { top.setAttribute(BARE, 'seul'); return fn(); }); } finally { for (const [x, no] of outs) x.setAttribute(OUT, no); }
      });
      return r;
    },
    // Objet à côté du texte affiché sur une autre page que sa ligne : la place gardée pour lui (élément), ou null.
    placeOf(el) {
      if (!el || !el.hasAttribute(OUT)) return null;
      const name = '--ft-out-' + el.getAttribute(OUT);
      for (const p of placeEls.values()) {
        if (!p.isConnected) continue;
        for (const x of [p, ...p.children]) if (x.style.getPropertyValue('anchor-name') === name) return x;
      }
      return null;
    },
    // Marges d'un objet à côté du texte, à sa place dans le texte (px, sans zoom), ou null.
    objectMargins(el) {
      const node = el && el.pmViewDesc && el.pmViewDesc.node;
      const g = node && geoOf(node, el);
      return g ? { mt: g.mt, mb: g.mb, ml: g.ml, mr: g.mr } : null;
    },
    // Tout remesurer (retour du mode lecture : blocs et notes ont pu y être mesurés avec ses styles).
    remeasure() {
      gen++;
      epoch++;
      if (paged) needAll = true;
      nat = null;
      lay = null;
      lastKey = '';
      update(true);
    },
    active: () => virtual,
    // Thème du document changé (police, taille, interligne, styles des titres…) : toutes les mesures sont
    // à refaire, sinon les pages seraient coupées avec les hauteurs de l'ancien thème et le texte passerait
    // sous les notes. Refait une fois le thème posé (marges comprises : une mise en page refaite entre-temps
    // remesure tout elle-même).
    restyled() {
      gen++;
      epoch++;
      if (paged) needAll = true;
      nat = null;
      lay = null;
      lastKey = '';
      if (!restyleFrame) restyleFrame = requestAnimationFrame(() => { restyleFrame = 0; if (!lastKey) update(); });
    },
    // Mode avancé (pages.js) : pages.js donne les zones de texte des pages et reçoit le nombre de pages.
    usePages(api) { pagesApi = api; },
    // Réglages des pages changés, passage en mode avancé ou retour en mode note : tout est refait.
    repaginate() {
      paged = !!(pagesApi && pagesApi.paged());
      memo = null;
      // Tout est remesuré si la largeur du texte a changé depuis la dernière mesure complète (format,
      // marges, passage en mode avancé) ; sinon (numéros, en-tête…) seule la page de titre l'est.
      // (Double page : largeur du texte sans les colonnes.)
      if (paged && (fullGen !== gen || flat(() => mount.clientWidth) !== measuredWidth)) {
        gen++;
        epoch++;
        needAll = true;
      } else if (paged && nodes[0] && /\bft-cover\b/.test(nodes[0].attrs.html || '')) {
        slots.delete(nodes[0]);
        meas.delete(nodes[0]);
      }
      nat = null;
      lay = null;
      lastKey = '';
      if (!paged) setDecorations([]);
      update(true);
      for (const fn of modeFns) fn(paged);
    },
    // Export Word : tous les blocs affichés (coupures de page comprises) le temps de fn.
    async showAll(fn) {
      if (off || !active()) return fn();
      all = true;
      lastKey = '';
      update(true);
      try {
        return await fn();
      } finally {
        all = false;
        lastKey = '';
        update(true);
      }
    },
    // Marges propres d'un bloc de premier niveau placé par une marge du moteur, ou null.
    marginsOf(el) {
      if (!el.hasAttribute(SP) && !el.hasAttribute(SB)) return null;
      const b = window.FTVisibles.blockOf(el);
      if (!b) return null;
      const m = current(meas.get(nodes[b.i])) || measureBlock(b.i, zoom());
      return { mt: m.mt, mb: m.mb };
    },
    // Page (à partir de 0) du haut d'un bloc du texte, mode avancé.
    pageOfBlock: (i) => (lay && lay.pageOf ? lay.pageOf[i] : null),
    // Bloc de premier niveau d'un nœud affiché : { el, i, far } (null hors du texte).
    blockOf(node) {
      let el = node && (node.nodeType === 1 ? node : node.parentNode);
      while (el && el.parentNode !== mount) el = el.parentNode;
      if (!el) return null;
      if (!indexOfEl) indexOfEl = new Map(els.map((e, k) => [e, k]));
      const i = indexOfEl.get(el);
      return i === undefined ? null : { el, i, far: el.hasAttribute(FAR) };
    },
    // Page (à partir de 0) du bloc d'un nœud, mode avancé.
    pageOfNode(node) {
      const b = window.FTVisibles.blockOf(node);
      return b && lay && lay.pageOf ? lay.pageOf[b.i] : null;
    },
    // Le bloc d'un nœud est affiché tout de suite (s'il était retiré de l'affichage) : sa place à l'écran
    // peut être lue.
    show(node) {
      const b = window.FTVisibles.blockOf(node);
      if (!b) return;
      // Double page : on passe aux pages de l'élément.
      if (spreading()) {
        let pg = lay.pageOf[b.i];
        try { pg = pageOfPos(view.posAtDOM(node, 0)); } catch { /* place du bloc */ }
        if (pg !== null && (pg < spreadAt || pg > spreadAt + 1)) { setSpread(pg - (pg % 2)); update(); }
        return;
      }
      if (!b.far || !virtual) return;
      extra.add(b.i);
      lastKey = '';
      update();
    },
    // Haut du bloc d'un nœud à l'écran (px), même retiré de l'affichage.
    topOf(node) {
      const b = window.FTVisibles.blockOf(node);
      if (!b) return null;
      if (!b.far || !lay) return node.getBoundingClientRect ? node.getBoundingClientRect().top : b.el.getBoundingClientRect().top;
      return mount.getBoundingClientRect().top + lay.R[b.i] * zoom();
    },
    onLayout(fn) { layoutFns.push(fn); },
    onRepaginate(fn) { modeFns.push(fn); },
    // Double page (zoom.js) : pages p et p + 1 affichées côte à côte (p paire), ou retour à la vue
    // ordinaire (null).
    spread(p) {
      if (p === null || p === undefined) {
        if (spreadAt === null) return;
        spreadAt = null;
        spreadHead = -1;
        mutate(() => {
          mount.classList.remove(SPREAD);
          mount.style.removeProperty('--pm-col0');
          for (const el of brkEls) el.removeAttribute(BRK);
        });
        brkEls = new Set();
        lastKey = '';
        update(true);
        // Blocs mesurés pendant la double page : remesurés à l'affichage ordinaire.
        if (spreadMeasured.size && paged && nodes.length === view.state.doc.childCount) {
          const k = zoom();
          busy = true;
          try {
            for (let i = 0; i < nodes.length; i++) if (spreadMeasured.has(nodes[i])) meas.set(nodes[i], measureBlock(i, k));
          } finally {
            busy = false;
          }
          spreadMeasured.clear();
          nat = null;
          lay = null;
          lastKey = '';
          update(true);
        }
        spreadMeasured.clear();
        return;
      }
      if (spreadAt === null) {
        mount.classList.add(SPREAD);
        spreadHead = view.state.selection.head;
      }
      setSpread(Math.max(0, p - (p % 2)));
      // Le curseur va au début des pages affichées s'il n'y est pas : resté dans un bloc retiré de
      // l'affichage, le navigateur parcourrait à chaque image tout le texte qui le suit pour le placer.
      const pg = pageOfPos(view.state.selection.head);
      if (lay && lay.pageOf && nodes.length && (pg === null || pg < spreadAt || pg > spreadAt + 1)) {
        let i = spreadRange()[0];
        while (i < nodes.length - 1 && lay.pageOf[i] < spreadAt) i++;
        const sel = Selection.near(view.state.doc.resolve(Math.min(starts[i] + 1, view.state.doc.content.size)));
        spreadHead = sel.head;
        view.dispatch(view.state.tr.setSelection(sel));
      }
      update(true);
    },
    // Double page : appelé avec la première page affichée quand elle change (le curseur l'a fait changer…).
    onSpread(fn) { spreadFns.push(fn); },
    spreadPage: () => spreadAt,
    // Page (à partir de 0) d'une position du texte, mode avancé.
    pageOfPos,
    // Page (à partir de 0) d'un point de la vue ordinaire (le haut de l'écran…), mode avancé.
    pageAtY(clientY) {
      if (!lay || !lay.pageOf || !nodes.length) return null;
      const y = (clientY - mount.getBoundingClientRect().top) / zoom();
      const R = lay.R;
      let lo = 0;
      let hi = nodes.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R[mid] <= y) lo = mid; else hi = mid - 1; }
      // (Dans l'espace entre deux pages : la page qui suit.)
      if (lo + 1 < nodes.length && y > R[lo] + heightOf(lo) + (lay.inner ? lay.inner[lo] : 0)) lo++;
      return lay.pageOf[lo];
    },
    // Vue ordinaire amenée au haut de la page p (mode avancé).
    scrollToPage(p) {
      if (!lay || !lay.pageOf || !nodes.length) return;
      let i = 0;
      while (i < nodes.length - 1 && lay.pageOf[i] < p) i++;
      const box = workspace.getBoundingClientRect();
      workspace.scrollTop += mount.getBoundingClientRect().top + lay.R[i] * zoom() - box.top - 40;
      lastKey = '';
      update();
    },
    // Blocs affichés : [index, élément] dans l'ordre (null : tous, ou pas encore connus).
    shownBlocks: () => (virtual ? shownList : null),
    keptCount,
    releaseAll,
    // Geste sur un objet (objets.js) : l'affichage ne bouge pas pendant le geste.
    hold(on) {
      held = Math.max(0, held + (on ? 1 : -1));
      if (!held) { lastKey = ''; update(); }
    },
    // Vue d'un bloc qui garde son élément quand seule la marque « page gardée » change (objets.js s'en sert
    // pour les images). accept(nouveau, ancien, dom) : autre changement accepté sans refaire l'élément.
    keepView,
    // Pour les essais : index des blocs qui ouvrent une page.
    pageStarts: () => (lay && lay.opens ? nodes.map((n, i) => i).filter(opensPage) : []),
    // Tout afficher, sans marques ni coupures (false : mode lecture, essais), ou revenir à l'affichage
    // autour de l'écran (true). Au retour, les blocs sont d'abord tous retirés : seuls ceux autour de
    // l'écran sont ensuite remis en page (et pas tout le document).
    enable(on) {
      if (off === !on) return;
      off = !on;
      if (off) { deactivate(); return; }
      if (els.length >= MIN_BLOCKS) mutate(() => { for (const el of els) el.setAttribute(FAR, ''); });
      nat = null;
      lay = null;
      lastKey = '';
      update();
    },
    tops: () => lay && [...lay.R],
    // Objet devant ou derrière le texte ramené dans sa feuille : écart d'affichage (px), et retour à sa place
    // enregistrée (avant un geste qui la change).
    wedgeOf,
    unwedge(el) { if (el && el.hasAttribute(CALE)) mutate(() => el.removeAttribute(CALE)); wedged.delete(el); },
    // Pour les essais : découpage, mesure et objets de chaque bloc.
    // Pour les essais : découpage et mesures.
    _: { lay: () => lay, meas: (i) => meas.get(nodes[i]), node: (i) => nodes[i], el: (i) => els[i] },
    // ----- Images à ancrage fixe (moteur/images.js) -----
    // Zone de texte de la page p (à partir de 0) : { ct, cb } en px depuis le haut de la zone d'écriture,
    // sans zoom (foot : hauteur prise en bas par ses notes). Interface note : pages fictives de la hauteur du texte d'une page, les unes sous les autres.
    pageFrame(p) {
      const g = regionOfPage(p);
      if (g) return { ct: g.ct, cb: g.cb, foot: (lay.fh && lay.fh[g.r]) || 0 };
      const H = noteHeight();
      return { ct: head + p * H, cb: head + (p + 1) * H, foot: 0 };
    },
    // Page (à partir de 0) de la hauteur y (px depuis le haut de la zone d'écriture, sans zoom).
    pageOfY(y) {
      if (paged && lay && lay.region) {
        let r = 0;
        while (r < 20000 && lay.region(r + 1).ct <= y) r++;
        return lay.region(r).page;
      }
      return Math.max(0, Math.floor((y - head) / noteHeight()));
    },
    // Endroit du texte à la hauteur y d'après le découpage, sans affichage : { pos, top, text } — pos : début
    // de la ligne (text : dans un paragraphe) ou du bloc qui s'y trouve ; top : son haut. null si inconnu. (without :
    // position d'un objet à ne pas compter, le texte coule comme s'il n'était pas là.)
    spotAt(y, without) {
      if (!lay || layDoc !== view.state.doc || nodes.length !== view.state.doc.childCount || !nodes.length) return null;
      const w = without === undefined || !cutWithout ? -1 : view.state.doc.resolve(without).index(0);
      const plan = w < 0 ? lay : cutWithout(w, without - starts[w]);
      const R = plan.R;
      const n = nodes.length;
      if (y >= R[n]) return { pos: view.state.doc.content.size, top: R[n], text: false, end: true };
      let lo = 0;
      let hi = n - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R[mid] <= y) lo = mid; else hi = mid - 1; }
      let i = lo;
      while (i > 0 && looseNode(nodes[i])) i--;
      const units = plan.of === i ? plan.units : measOf(i).units;
      const brs = (plan.breaks && plan.breaks.get(i)) || [];
      const shift = (j) => { let s = 0; for (const b of brs) if (b.j <= j) s += b.add; return s; };
      let best = 0;
      let top = R[i];
      for (let j = 1; j < units.length; j++) {
        const t = R[i] + units[j].y + shift(j);
        if (t > y + 0.5) break;
        best = j;
        top = t;
      }
      const u = units[best];
      const node = nodes[i];
      let pos = starts[i] + (node.isTextblock ? 1 : 0);
      let text = node.isTextblock;
      if (best > 0 && u.rel !== undefined) {
        if (u.kind === 'line') {
          const r = lineStartPos(i, u.rel, u.line);
          pos = starts[i] + (r === null ? u.rel + 1 : r);
          text = true;
        } else if (u.kind === 'block') {
          pos = starts[i] + u.rel;
          const c = view.state.doc.nodeAt(pos);
          text = !!(c && c.isTextblock);
          if (text) pos++;
        } else text = false;
      }
      return { pos, top, text, i };
    },
    // Haut (px depuis le haut de la zone d'écriture, sans zoom) d'un objet à côté du texte, d'après le découpage ; null
    // s'il n'y est pas.
    objectTop(pos) {
      if (!lay || layDoc !== view.state.doc || nodes.length !== view.state.doc.childCount) return null;
      const i = view.state.doc.resolve(pos).index(0);
      const m = measOf(i);
      const pin = (m.pins || []).find((x) => x.rel === pos - starts[i]);
      if (pin) {
        let s = 0;
        for (const b of (lay.breaks && lay.breaks.get(i)) || []) if (m.units[b.j].y <= pin.at + 0.5) s += b.add;
        return lay.R[i] + pin.y + s;
      }
      const x = (lay.sides || []).find((o) => o.id.startsWith(`${i}:${pos - starts[i]}:`));
      return x ? x.b - Number(x.id.split(':')[4]) : null;
    },
    // Haut (px depuis le haut de la zone d'écriture, sans zoom) de la ligne d'une position, d'après le découpage.
    yOfPos(pos) {
      if (!lay || layDoc !== view.state.doc || nodes.length !== view.state.doc.childCount || !nodes.length) return null;
      const doc = view.state.doc;
      const i = Math.min(doc.resolve(Math.min(pos, doc.content.size)).index(0), nodes.length - 1);
      const units = measOf(i).units;
      const brs = (lay.breaks && lay.breaks.get(i)) || [];
      let top = lay.R[i];
      for (let j = 1; j < units.length; j++) {
        const u = units[j];
        if (u.rel === undefined) break;
        const r = u.kind === 'line' ? lineStartPos(i, u.rel, u.line) : u.rel;
        if (starts[i] + (r === null ? u.rel : r) > pos) break;
        let s = 0;
        for (const b of brs) if (b.j <= j) s += b.add;
        top = lay.R[i] + u.y + s;
      }
      return top;
    },
    // Appelé à la fin de chaque passage (blocs affichés, coupures posées).
    onSettled(fn) { settledFns.push(fn); },
    // Pour les essais : découpages faits jusqu'ici.
    relayouts: () => ({ relayouts, reused }),
    // Pour les essais : index des blocs affichés.
    shown: () => els.map((el, i) => (el.hasAttribute(FAR) ? -1 : i)).filter((i) => i >= 0)
  };
})();
