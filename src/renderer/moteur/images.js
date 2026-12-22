// Images du texte (version 2.5) : chaque image a un type de déplacement, un ancrage, un centrage, une
// superposition et un encadrage (légende, cadre). Tout passe par le moteur (une étape d'annulation par geste).
//  - Déplacement par ligne : bloc entre deux paragraphes, ou entre deux lignes d'un paragraphe (coupé en deux
//    morceaux, qui se recollent quand l'image s'en va) ; le texte ne passe jamais à côté de l'image.
//  - Déplacement libre (par défaut) : l'image est accrochée au début d'une ligne ; le texte passe à côté
//    d'elle quand il y a la place (du côté le plus large), ou elle est posée devant ou derrière le texte.
//  - Ancrage mouvant (par défaut) : l'image suit le texte qui la précède. Ancrage fixe : elle reste au même
//    endroit de sa page ; le texte s'écoule autour d'elle (elle change de ligne d'accroche quand il bouge).
// Pendant un déplacement, le texte ne bouge pas (les pages restent exactes) : l'image reste pâlie à sa place,
// un double suit la souris et, par ligne, un trait montre où elle ira. Interface avancée : une image visée en
// bas d'une page où elle ne tient pas remonte à la dernière place de cette page où elle tient (le découpage
// la reporterait sinon à la page suivante) ; sous la fin du texte, des lignes vides vont jusqu'à l'endroit visé.
// Dans le texte enregistré (span.ft-image, comme dans les versions d'avant) :
//   data-wrap    (rien) : par ligne ; « gauche » / « droite » : libre, le texte passe de l'autre côté ;
//                « devant » / « derriere » : libre, superposée au texte ; « ligne » : petite image dans la
//                ligne du texte (anciens documents, collages).
//   data-align   centrage : « gauche », « centre », « droite » (par ligne : centré sans attribut).
//   --mx         libre au niveau du texte : écart avec le bord (% de la largeur du paragraphe).
//   --dy         libre : écart entre le haut de la ligne d'accroche et le haut de l'image (px).
//   --x, --y     devant ou derrière le texte : écart avec la place de l'image dans sa ligne (px).
//   data-anchor="page", data-page, --fx, --fy : ancrage fixe (page à partir de 1, place dans sa zone de texte).
//   width (% de la largeur du texte), --ar (proportions choisies).
//   Encadrage : data-caption (haut, bas, gauche, droite), data-num (figure, schema), data-cap-style
//   (fig, num, perso, aucun), data-cap-label, data-cap-chap, data-cap-b, data-cap-i, data-caption-align,
//   --cap-f, --cap-s, --cap-c, data-caption-box (--cap-bc, --cap-bg) ; data-frame (plein, pointille,
//   tirets, double), --fw, --fc, --fr, --fp, data-frame-all (cadre autour de la légende aussi), data-shadow.
(function () {
  const M = window.FTMoteur;
  const { view, schema } = M;
  const { Plugin, PluginKey, NodeSelection, TextSelection, Selection } = PM.state;
  const { Decoration, DecorationSet } = PM.view;
  const N = schema.nodes;
  const mount = view.dom;
  const page = document.getElementById('page');
  const workspace = document.getElementById('workspace');
  const app = document.getElementById('app');
  const V = () => window.FTVisibles;
  const D = () => window.FTDecoupage;
  const step = (tr) => PM.history.closeHistory(tr);
  const zoom = () => mount.currentCSSZoom || 1;
  const KEY = new PluginKey('ft-images');
  const FIX = 'ftImagesFix';
  const LOOSE = /^(gauche|droite|devant|derriere)$/;
  const EDGE = 8; // px : à moins de cette distance du bord, l'image s'y colle
  const round1 = (n) => Math.round(n * 10) / 10;

  // ----- Lecture des attributs -----

  const isImg = (n) => !!n && (n.type === N.image || n.type === N.image_inline);
  // Tableau, encadré, bloc de code (déplacés comme les images, plus bas).
  const isBoxNode = (n) => !!n && (n.type === N.table || n.type === N.blockquote || n.type === N.code_block);
  const bagOf = (n) => (n && n.attrs && n.attrs.a) || {};
  const sv = (a, prop) => M.styleValue(a.style, prop);
  const withStyle = (a, prop, value) => M.withStyleAttr(a, prop, value);
  function put(a, name, value) {
    const o = { ...a };
    if (value === null || value === undefined || value === '' || value === false) delete o[name];
    else o[name] = value === true ? '' : String(value);
    return o;
  }
  function styles(a, props) {
    let o = a;
    for (const [k, v] of Object.entries(props)) o = withStyle(o, k, v === null || v === undefined ? '' : String(v));
    return o;
  }
  // Déplacement : « ligne » (par ligne), « libre », « texte » (dans la ligne du texte, anciens documents).
  function moveOf(a) {
    const w = a['data-wrap'];
    if (w === 'ligne') return 'texte';
    return w && LOOSE.test(w) ? 'libre' : 'ligne';
  }
  const layerOf = (a) => (a['data-wrap'] === 'devant' || a['data-wrap'] === 'derriere' ? a['data-wrap'] : 'niveau');
  // (Versions d'avant : « fixé sur la page » sans numéro de page, converti quand l'image est affichée.)
  const isFixed = (a) => a['data-anchor'] === 'page';
  const isLegacyFixed = (a) => a['data-anchor'] === 'page' && a['data-page'] === undefined;
  const widthOf = (a) => { const m = /^([\d.]+)%$/.exec(sv(a, 'width') || ''); return m ? Number(m[1]) : null; };
  const pct = (v) => { const m = /^(-?[\d.]+)%$/.exec(v || ''); return m ? Number(m[1]) : null; };
  // Centrage affiché : gauche, centre ou droite (ou rien : image placée librement à la souris).
  function alignOf(a) {
    const move = moveOf(a);
    if (move === 'ligne') return a['data-align'] === 'gauche' || a['data-align'] === 'droite' ? a['data-align'] : 'centre';
    if (a['data-align'] && /^(gauche|centre|droite)$/.test(a['data-align'])) return a['data-align'];
    if (layerOf(a) === 'niveau' && !sv(a, '--mx')) return a['data-wrap'];
    return '';
  }

  // Légende en cours d'écriture (texte modifiable dans l'image, relu par moteur/objets.js).
  const inCaption = (node) => {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    return !!(el && el.closest('.ft-caption'));
  };

  // ----- Décorations : image cachée à sa place, double à l'endroit visé -----

  const ghostEl = document.createElement('span');
  ghostEl.setAttribute('contenteditable', 'false');
  let ghostSpec = null; // { pos, kind: 'block' | 'line' | 'inline' }
  let hidden = null;    // position de l'image cachée
  M.addPlugin(new Plugin({
    key: KEY,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        const meta = tr.getMeta(KEY);
        if (meta) return meta.set;
        return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
      }
    },
    props: { decorations: (state) => KEY.getState(state) }
  }));
  // Dernière modification du texte (annulation comprise) : une image fixée sur la page qui change d'accroche à
  // cause d'elle fait partie de la même étape d'annulation (attached). À part, « Annuler » laissait l'image fixée,
  // ou en faisait revenir deux.
  const LAST = new PluginKey('ft-images-derniere');
  M.addPlugin(new Plugin({
    key: LAST,
    state: {
      init: () => null,
      apply: (tr, last) => (tr.docChanged && !tr.getMeta(FIX) ? tr.getMeta('appendedTransaction') || tr : last)
    }
  }));
  function attached(tr) {
    const last = LAST.getState(view.state);
    tr.setMeta(FIX, true);
    return last ? tr.setMeta('appendedTransaction', last) : tr.setMeta('addToHistory', false);
  }
  function setDecos() {
    const doc = view.state.doc;
    const decos = [];
    if (hidden !== null) {
      const n = doc.nodeAt(hidden);
      if (n && !n.isText) decos.push(Decoration.node(hidden, hidden + n.nodeSize, { class: 'ft-img-src' }));
    }
    if (ghostSpec) {
      decos.push(Decoration.widget(ghostSpec.pos, () => ghostEl, {
        side: ghostSpec.kind === 'block' ? -1 : 1,
        key: 'ft-img-ghost:' + ghostSpec.kind + ':' + ghostSpec.pos,
        ignoreSelection: true,
        stopEvent: () => true
      }));
    }
    const set = DecorationSet.create(doc, decos);
    view.dispatch(view.state.tr.setMeta(KEY, { set }).setMeta('addToHistory', false));
  }

  // ----- Où se trouve le texte -----

  const TEXTS = 'p, h1, h2, h3, h4, h5, h6';
  const isFar = (el) => !!el.closest('[data-pm-far]');
  // Paragraphe (ou titre) où une image libre peut s'accrocher : pas dans une légende, un plan, les notes…
  const NO_ANCHOR = '.ft-caption, .ft-toc, .ft-lof, .ft-index, .ft-cover, .ft-footnotes, .ft-endnotes, .ft-biblio, pre, [contenteditable="false"], .ft-image';
  const anchorable = (el) => !!el && el.matches(TEXTS) && mount.contains(el) && !el.closest(NO_ANCHOR) && !!el.pmViewDesc && !!el.pmViewDesc.node;

  // Blocs affichés de premier niveau, dans l'ordre.
  function shownTops() {
    const out = [];
    for (const el of mount.children) {
      if (el.hasAttribute('data-pm-far') || !el.pmViewDesc || !el.pmViewDesc.node || el.classList.contains('ft-footnotes') || isAside(el)) continue;
      out.push(el);
    }
    return out;
  }
  // Objet du premier niveau hors du fil du texte : à côté du texte, devant ou derrière lui (zone de texte).
  const isAside = (el) => /^(gauche|droite|devant|derriere)$/.test(el.dataset.wrap || '') && !el.hasAttribute('data-seul');
  // Encadré à côté du texte ou zone de texte sous le pointeur (écran) : on y pose un objet en le visant lui-même.
  function asideAt(x, y) {
    let best = null;
    for (const el of mount.children) {
      if (el.tagName !== 'BLOCKQUOTE' || !isAside(el) || el.hasAttribute('data-pm-far')) continue;
      const r = el.getBoundingClientRect();
      if (r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) best = el;
    }
    return best;
  }
  // Paragraphe sous la hauteur y (écran), en descendant dans les listes, encadrés, zones en colonnes. (aside :
  // encadré hors du fil du texte où chercher, voir asideAt.)
  function textAt(y, x, aside) {
    const tops = aside ? [aside] : shownTops();
    let host = null;
    for (const el of tops) {
      const r = el.getBoundingClientRect();
      if (r.height === 0) continue;
      // (Entre deux blocs — marge, passage d'une page à l'autre — : au début du bloc qui suit.)
      if (y < r.top && !aside) { host = { el, before: true }; break; }
      host = { el, before: y > r.bottom && !aside ? 'after' : false };
      if (y <= r.bottom) break;
    }
    if (!host) return null;
    const top = host.el;
    if (host.before === true) return { top, block: top, before: true };
    if (host.before === 'after') return { top, block: top, after: true };
    // Le paragraphe du bloc qui contient y (le plus proche de x à cette hauteur).
    let best = null;
    const list = top.matches(TEXTS) ? [top] : [...top.querySelectorAll(TEXTS)];
    for (const el of list) {
      if (!anchorable(el) || el.closest('table')) continue;
      const r = el.getBoundingClientRect();
      if (!r.height) continue;
      if (aside || (y >= r.top - 1 && y <= r.bottom + 1)) {
        const d = (x === undefined ? 0 : x < r.left ? r.left - x : x > r.right ? x - r.right : 0) + (aside ? 1000 * Math.max(0, r.top - y, y - r.bottom) : 0);
        if (!best || d < best.d) best = { el, d };
      }
    }
    return { top, block: best ? best.el : top, inside: !!best };
  }
  // Début de la ligne du paragraphe à la hauteur y (écran) : { pos, top (écran) }.
  function lineAt(tb, y) {
    const desc = tb.pmViewDesc;
    const start = desc.posAtStart;
    const lines = D().linesOf(tb);
    if (!lines.length) return { pos: start, top: tb.getBoundingClientRect().top, index: 0, count: 0, height: 0 };
    let i = 0;
    while (i + 1 < lines.length && y >= (lines[i].bottom + lines[i + 1].top) / 2) i++;
    if (i === 0) return { pos: start, top: lines[0].top, index: 0, count: lines.length, height: lines[0].bottom - lines[0].top };
    const at = D().lineStart(tb, i);
    let pos = start;
    try {
      if (at) pos = at.offset < 0 ? view.posAtDOM(at.node.parentNode, [...at.node.parentNode.childNodes].indexOf(at.node)) : view.posAtDOM(at.node, at.offset);
    } catch { pos = start; }
    // (Les images déjà accrochées au début de la ligne restent devant celle qu'on pose.)
    return { pos, top: lines[i].top, index: i, count: lines.length, height: lines[i].bottom - lines[i].top };
  }
  // Fin de la ligne n° index (début de la suivante), ou fin du paragraphe.
  function lineEnd(tb, index) {
    const lines = D().linesOf(tb);
    if (index + 1 >= lines.length) return tb.pmViewDesc.posAtEnd;
    const at = D().lineStart(tb, index + 1);
    try {
      if (at) return at.offset < 0 ? view.posAtDOM(at.node.parentNode, [...at.node.parentNode.childNodes].indexOf(at.node)) : view.posAtDOM(at.node, at.offset);
    } catch { /* fin du paragraphe */ }
    return tb.pmViewDesc.posAtEnd;
  }
  // Largeur et bord gauche du texte d'un paragraphe (écran).
  function column(tb) {
    const r = tb.getBoundingClientRect();
    const cs = getComputedStyle(tb);
    const k = zoom();
    const l = r.left + (parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)) * k;
    const w = tb.clientWidth * k - (parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)) * k;
    return { left: l, width: Math.max(1, w), right: l + Math.max(1, w) };
  }
  function textColumn() {
    const r = mount.getBoundingClientRect();
    const cs = getComputedStyle(mount);
    const k = zoom();
    const l = r.left + parseFloat(cs.paddingLeft) * k;
    return { left: l, width: mount.clientWidth * k - (parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)) * k, right: r.right - parseFloat(cs.paddingRight) * k };
  }
  // Bas du texte (écran) : bas du dernier bloc affiché du fil du texte.
  function textBottom() {
    const tops = shownTops();
    for (let i = tops.length - 1; i >= 0; i--) {
      const r = tops[i].getBoundingClientRect();
      if (r.height) return r.bottom;
    }
    return mount.getBoundingClientRect().top;
  }
  const lineHeight = (el) => {
    const cs = getComputedStyle(el || mount);
    return (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5 || 24) * zoom();
  };
  // Mesure faite sans le double ni l'image cachée (le texte tel qu'il serait sans l'image).
  function bare(fn) {
    const was = ghostEl.style.display;
    view.domObserver.stop();
    ghostEl.style.display = 'none';
    try { return fn(); } finally { ghostEl.style.display = was; view.domObserver.start(); }
  }

  // ----- Poser l'image dans le texte (transactions) -----

  const emptyPara = (extra) => N.paragraph.create({ tag: 'p', a: extra || {}, bare: false });
  const SUITE_DROP = ['id', 'data-bm', 'data-pg-start', 'data-coupe', 'data-lettrine'];
  // Bloc posé à la position pos d'un paragraphe : avant ou après lui, ou entre ses deux morceaux s'il est
  // coupé là (data-coupe, data-suite : ils se recollent quand l'image s'en va). Renvoie la position du bloc.
  function placeBlock(tr, pos, block, justify) {
    let $p = tr.doc.resolve(Math.min(pos, tr.doc.content.size));
    if ($p.parent.isTextblock) {
      const tb = $p.parent;
      const before = $p.before();
      const atStart = $p.parentOffset === 0 || !tb.textBetween(0, $p.parentOffset, '', (n) => (isImg(n) && LOOSE.test(bagOf(n)['data-wrap'] || '') ? '' : 'x')).length;
      const atEnd = $p.parentOffset === tb.content.size;
      const canSplit = tb.type === N.paragraph && $p.depth === 1 && !atStart && !atEnd;
      if (atStart) return insertAt(tr, before, block);
      if (!canSplit) return insertAt(tr, $p.after(), block);
      const a = tb.attrs.a || {};
      let tail = { ...a };
      for (const k of SUITE_DROP) delete tail[k];
      tail['data-suite'] = '';
      if (a['data-coupe'] !== undefined) tail['data-coupe'] = '';
      let head = { ...a, 'data-coupe': '' };
      // (Texte justifié : la dernière ligne du premier morceau reste justifiée, comme au milieu du paragraphe.)
      if (justify) head = withStyle(head, 'text-align-last', 'justify');
      tr.split($p.pos, 1, [{ type: tb.type, attrs: { ...tb.attrs, a: tail } }]);
      tr.setNodeMarkup(before, null, { ...tb.attrs, a: head });
      // (Entre les deux morceaux : juste après la fin du premier.)
      const at = $p.pos + 1;
      tr.insert(at, block);
      return at;
    }
    return insertAt(tr, pos, block);
  }
  // Bloc inséré à pos, ou au plus près où un bloc peut aller.
  function insertAt(tr, pos, block) {
    const fits = ($a) => $a.parent.canReplaceWith($a.index(), $a.index(), block.type);
    for (let at = pos; ; ) {
      const $a = tr.doc.resolve(at);
      // (Au début d'une puce : à la fin de la puce d'avant, ou au-dessus de la liste pour la première.)
      const last = $a.nodeBefore && $a.nodeBefore.type === N.list_item ? at - 1 : null;
      if (!fits($a) && last !== null && fits(tr.doc.resolve(last))) at = last;
      else if (!fits($a)) {
        if (!$a.depth) break;
        at = $a.parentOffset === 0 ? $a.before() : $a.after();
        continue;
      }
      tr.insert(at, block);
      return at;
    }
    const end = tr.doc.content.size;
    tr.insert(end, block);
    return end;
  }
  // Ligne pour continuer à écrire après une image posée en fin de texte.
  function lineAfter(tr, pos) {
    const node = tr.doc.nodeAt(pos);
    const end = pos + node.nodeSize;
    const next = tr.doc.resolve(end).nodeAfter;
    if (!next || !(next.isTextblock || next.type === N.bullet_list || next.type === N.ordered_list)) tr.insert(end, emptyPara());
  }

  // Attributs d'une image qui passe en déplacement par ligne / libre.
  const PLACE = ['--mx', '--dy', '--x', '--y'];
  function lineAttrs(a, align) {
    let o = styles(a, Object.fromEntries(PLACE.map((p) => [p, null])));
    o = put(o, 'data-wrap', null);
    const al = align || (o['data-wrap'] === undefined && a['data-wrap'] && /^(gauche|droite)$/.test(a['data-wrap']) ? a['data-wrap'] : alignOf(a));
    o = put(o, 'data-align', al === 'gauche' || al === 'droite' ? al : null);
    return o;
  }
  function freeAttrs(a, side, layer) {
    let o = styles(a, { '--x': null, '--y': null });
    o = put(o, 'data-wrap', layer && layer !== 'niveau' ? layer : side || 'gauche');
    return o;
  }

  // Image accrochée à pos (dans un paragraphe) : nouveau nœud dans la ligne.
  function inlineNode(a, inner) { return N.image_inline.create({ a, inner }); }
  function blockNode(a, inner) { return N.image.create({ a, inner }); }

  // ----- Image sélectionnée -----

  function selectedImage() {
    const sel = view.state.selection;
    if (!(sel instanceof NodeSelection) || !isImg(sel.node)) return null;
    const dom = view.nodeDOM(sel.from);
    return { pos: sel.from, node: sel.node, a: bagOf(sel.node), dom: dom && dom.nodeType === 1 ? dom : null };
  }
  const posOfDom = (el) => (window.FTObjets ? window.FTObjets.posOf(el) : null);
  function select(pos) {
    const n = view.state.doc.nodeAt(pos);
    if (!isImg(n)) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    if (!view.hasFocus()) view.focus();
  }

  // Applique un changement d'attributs (une étape d'annulation), l'image reste sélectionnée.
  function change(pos, fn, opts = {}) {
    const node = view.state.doc.nodeAt(pos);
    if (!isImg(node)) return;
    const a = fn(bagOf(node), node);
    if (!a) return;
    const tr = view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, a });
    tr.setSelection(NodeSelection.create(tr.doc, pos));
    view.dispatch(opts.merge ? tr : step(tr));
    after(pos, opts);
  }
  // Après un changement : l'image reste en vue et sélectionnée ; correction de sa place (devant/derrière).
  function after(pos, opts = {}) {
    if (opts.want) settle(opts.want);
    placeTools();
    if (popOpen()) buildPop();
  }

  // Place voulue (écran) d'une image devant ou derrière le texte, ou libre : écarts corrigés après coup (la
  // place d'une image dans sa ligne n'est connue qu'une fois affichée). Fondu dans la même étape d'annulation.
  function settle(want) {
    for (let pass = 0; pass < 2; pass++) {
      const cur = selectedImage();
      if (!cur || !cur.dom || (layerOf(cur.a) === 'niveau' && cur.dom.hasAttribute('data-pm-out'))) return;
      V().unwedge(cur.dom);
      const r = cur.dom.getBoundingClientRect();
      const k = zoom();
      const dx = (want.left - r.left) / k;
      const dy = (want.top - r.top) / k;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      const a = cur.a;
      let o = a;
      if (layerOf(a) !== 'niveau') {
        o = styles(a, { '--x': Math.round((parseFloat(sv(a, '--x')) || 0) + dx) + 'px', '--y': Math.round((parseFloat(sv(a, '--y')) || 0) + dy) + 'px' });
      } else if (moveOf(a) === 'libre') {
        const nd = Math.max(0, Math.round((parseFloat(sv(a, '--dy')) || 0) + dy));
        o = styles(a, { '--dy': nd + 'px' });
      } else return;
      if (o === a) return;
      const tr = view.state.tr.setNodeMarkup(cur.pos, null, { ...cur.node.attrs, a: o });
      tr.setSelection(NodeSelection.create(tr.doc, cur.pos));
      view.dispatch(joined(tr));
    }
  }

  // ----- Les cinq réglages -----

  // 1. Type de déplacement.
  function setMove(move) {
    const cur = selectedImage();
    if (!cur || moveOf(cur.a) === move) return;
    const r = cur.dom ? cur.dom.getBoundingClientRect() : null;
    const tr = view.state.tr;
    const { pos, node, a } = cur;
    let at;
    if (move === 'ligne') {
      const block = blockNode(lineAttrs(a), node.attrs.inner);
      if (node.type === N.image) {
        tr.setNodeMarkup(pos, null, { ...node.attrs, a: block.attrs.a });
        at = pos;
      } else {
        tr.delete(pos, pos + node.nodeSize);
        at = placeBlock(tr, pos, block, justified(cur.dom && cur.dom.parentElement));
      }
      lineAfterIfLast(tr, at);
    } else {
      // Libre : accrochée au début du paragraphe qui suit sa place (ou de la ligne où elle était).
      const al = alignOf(a);
      const side = al === 'droite' ? 'droite' : 'gauche';
      let o = freeAttrs(styles(a, { '--dy': null }), side);
      o = put(o, 'data-align', al === 'centre' ? 'centre' : al || null);
      if (al === 'centre') o = withStyle(o, '--mx', round1((100 - (widthOf(o) || 50)) / 2) + '%');
      const inl = inlineNode(o, node.attrs.inner);
      if (node.type === N.image_inline) {
        tr.setNodeMarkup(pos, null, { ...node.attrs, a: o });
        at = pos;
      } else {
        tr.delete(pos, pos + node.nodeSize);
        at = anchorAfter(tr, pos);
        tr.insert(at, inl);
      }
    }
    tr.setSelection(NodeSelection.create(tr.doc, at));
    view.dispatch(step(tr).scrollIntoView());
    if (move === 'libre' && r) keepFixed();
    after(at);
  }
  // Paragraphe où accrocher une image libre posée à pos (entre deux blocs) : le début du paragraphe qui suit
  // (ou du précédent, en fin de texte ; une ligne vide est ajoutée s'il n'y en a pas).
  function anchorAfter(tr, pos) {
    const $p = tr.doc.resolve(Math.min(pos, tr.doc.content.size));
    if ($p.parent.isTextblock && $p.parent.type !== N.code_block) return pos;
    const found = Selection.findFrom($p, 1, true);
    if (found && found instanceof TextSelection && found.$from.parent.isTextblock && found.$from.parent.type !== N.code_block && found.$from.parentOffset === 0) return found.from;
    const at = Math.min(pos, tr.doc.content.size);
    const p = emptyPara();
    const ins = insertAt(tr, at, p);
    return ins + 1;
  }
  function lineAfterIfLast(tr, at) {
    const $a = tr.doc.resolve(at);
    if ($a.depth === 0) lineAfter(tr, at);
  }
  const justified = (el) => !!el && el.nodeType === 1 && getComputedStyle(el).textAlign === 'justify';

  // 2. Ancrage.
  function setAnchor(fixed) {
    const cur = selectedImage();
    if (!cur || isFixed(cur.a) === fixed) return;
    if (!fixed) {
      // (L'image reste où elle est.)
      const want = cur.dom ? cur.dom.getBoundingClientRect() : null;
      change(cur.pos, (a) => styles(put(put(a, 'data-anchor', null), 'data-page', null), { '--fx': null, '--fy': null }), want ? { want } : {});
      return;
    }
    const spot = pageSpot(cur.dom);
    if (!spot) return;
    change(cur.pos, (a) => styles(put(put(a, 'data-anchor', 'page'), 'data-page', spot.page + 1), { '--fx': Math.round(spot.fx) + 'px', '--fy': Math.round(spot.fy) + 'px' }));
  }
  // Page et place (dans sa zone de texte) du coin haut gauche d'un élément.
  function pageSpot(dom, rect) {
    if (!dom || !V() || !V().pageFrame) return null;
    const r = rect || dom.getBoundingClientRect();
    const k = zoom();
    const m = mount.getBoundingClientRect();
    const y = (r.top - m.top) / k;
    const p = V().pageOfY(y);
    const f = V().pageFrame(p);
    const col = textColumn();
    return { page: p, fy: y - f.ct, fx: (r.left - col.left) / k };
  }

  // 3. Centrage.
  function setAlign(al) {
    const cur = selectedImage();
    if (!cur) return;
    const a = cur.a;
    const move = moveOf(a);
    if (move === 'ligne' || move === 'texte') {
      change(cur.pos, (o) => put(o, 'data-align', al === 'centre' ? null : al));
      return;
    }
    if (layerOf(a) === 'niveau') {
      change(cur.pos, (o) => {
        let x = put(o, 'data-wrap', al === 'droite' ? 'droite' : 'gauche');
        x = put(x, 'data-align', al);
        x = withStyle(x, '--mx', al === 'centre' ? round1((100 - (widthOf(x) || 50)) / 2) + '%' : '');
        return x;
      });
      keepFixed();
      return;
    }
    // Devant ou derrière : à gauche, au centre ou à droite du texte, à la même hauteur.
    if (!cur.dom) return;
    const r = cur.dom.getBoundingClientRect();
    const col = textColumn();
    const left = al === 'gauche' ? col.left : al === 'droite' ? col.right - r.width : col.left + (col.width - r.width) / 2;
    change(cur.pos, (o) => put(o, 'data-align', al), { want: { left, top: r.top } });
    keepFixed();
  }

  // 4. Superposition (déplacement libre seulement).
  function setLayer(layer) {
    const cur = selectedImage();
    if (!cur || moveOf(cur.a) !== 'libre' || layerOf(cur.a) === layer) return;
    const r = cur.dom ? cur.dom.getBoundingClientRect() : null;
    if (layer === 'niveau') {
      // Retour au niveau du texte : du côté où elle se trouve, à la même distance du bord.
      let side = 'gauche';
      let mx = null;
      if (r && cur.dom.parentElement) {
        const col = column(cur.dom.parentElement);
        side = r.left + r.width / 2 > col.left + col.width / 2 ? 'droite' : 'gauche';
        const gap = side === 'gauche' ? r.left - col.left : col.right - r.right;
        if (gap > EDGE) mx = round1(Math.min(100, (gap / col.width) * 100)) + '%';
      }
      change(cur.pos, (a) => {
        let o = styles(a, { '--x': null, '--y': null, '--mx': mx, '--dy': null });
        o = put(o, 'data-wrap', side);
        if (o['data-align'] === 'centre' || mx) o = put(o, 'data-align', null);
        return o;
      });
      keepFixed();
      return;
    }
    // Devant ou derrière : au même endroit de la page.
    change(cur.pos, (a) => styles(put(a, 'data-wrap', layer), { '--mx': null, '--dy': null }), r ? { want: { left: r.left, top: r.top } } : {});
    keepFixed();
  }

  // Taille : largeur en %, proportions d'origine.
  function setWidth(p) {
    const cur = selectedImage();
    if (!cur) return;
    change(cur.pos, (a) => {
      let o = withStyle(a, 'width', p + '%');
      if (o['data-align'] === 'centre' && layerOf(o) === 'niveau' && moveOf(o) === 'libre') o = withStyle(o, '--mx', round1((100 - p) / 2) + '%');
      // (L'image reste dans la largeur du texte.)
      const mx = pct(sv(o, '--mx'));
      if (mx !== null && mx + p > 100) o = withStyle(o, '--mx', round1(Math.max(0, 100 - p)) + '%');
      return o;
    });
  }
  function resetRatio() {
    const cur = selectedImage();
    if (cur) change(cur.pos, (a) => withStyle(a, '--ar', ''));
  }
  function remove() {
    const cur = selectedImage();
    if (cur && window.FTObjets) window.FTObjets.removeObject(cur.dom);
  }

  // Image à ancrage fixe déplacée ou réglée : sa nouvelle place devient sa place sur la page.
  function keepFixed() {
    const cur = selectedImage();
    if (!cur || !isFixed(cur.a) || !cur.dom) return;
    if (isLegacyFixed(cur.a)) { convertLegacy({ node: cur.node }); return; }
    const spot = pageSpot(cur.dom);
    if (!spot) return;
    const a = cur.a;
    let o = put(a, 'data-page', spot.page + 1);
    o = styles(o, { '--fx': Math.round(spot.fx) + 'px', '--fy': Math.round(spot.fy) + 'px' });
    if (JSON.stringify(o) === JSON.stringify(a)) return;
    const tr = view.state.tr.setNodeMarkup(cur.pos, null, { ...cur.node.attrs, a: o });
    tr.setSelection(NodeSelection.create(tr.doc, cur.pos));
    view.dispatch(joined(tr));
  }

  // ----- Insertion -----

  // Nouvelle image (élément préparé par layout.js) au curseur : déplacement libre, accrochée au début de la
  // ligne du curseur, du côté gauche ; elle est sélectionnée. at : { x, y } (écran) pour un dépôt à la souris.
  function insert(el, at) {
    const html = el.outerHTML;
    let node0 = null;
    window.FTSchema.parse(html).descendants((n) => { if (!node0 && isImg(n)) node0 = n; return !node0; });
    if (!node0) return null;
    let a = bagOf(node0);
    const inner = node0.attrs.inner;
    a = put(a, 'contenteditable', 'false');
    let tr = view.state.tr;
    let pos = null;
    if (at) {
      const spot = bare(() => aimFree(at.x, at.y, at.x, at.y, null, at));
      if (spot && spot.kind === 'line') {
        a = freeAttrs(a, spot.side);
        if (spot.mx) a = withStyle(a, '--mx', spot.mx + '%');
        pos = spot.pos;
      } else if (spot && spot.kind === 'end') {
        a = freeAttrs(a, spot.side);
        if (spot.mx) a = withStyle(a, '--mx', spot.mx + '%');
        pos = fillTo(tr, spot);
      }
    }
    if (pos === null) {
      a = freeAttrs(a, 'gauche');
      pos = caretAnchor(tr);
    }
    tr.insert(pos, inlineNode(a, inner));
    lineUnder(tr, pos);
    tr.setSelection(NodeSelection.create(tr.doc, pos));
    view.dispatch(step(tr).scrollIntoView());
    view.focus();
    return pos;
  }
  // Début de la ligne du curseur (une ligne vide est créée si le curseur n'est pas dans un paragraphe).
  function caretAnchor(tr) {
    const sel = tr.selection;
    const ds = window.getSelection();
    if (ds.rangeCount && mount.contains(ds.anchorNode) && !view.hasFocus()) {
      try { tr.setSelection(Selection.near(tr.doc.resolve(view.posAtDOM(ds.anchorNode, ds.anchorOffset)))); } catch { /* sélection du moteur */ }
    }
    const $h = tr.selection.$head;
    if (!(tr.selection instanceof TextSelection) || !$h.parent.isTextblock || $h.parent.type === N.code_block || inNoAnchor($h)) {
      const end = sel instanceof NodeSelection ? sel.to : $h.after(1);
      const p = emptyPara();
      const at = insertAt(tr, Math.min(end, tr.doc.content.size), p);
      return at + 1;
    }
    if (!tr.selection.empty) tr.deleteSelection();
    const head = tr.selection.head;
    // Début de la ligne affichée du curseur.
    try {
      const dom = view.domAtPos(head);
      let tb = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
      tb = tb && tb.closest(TEXTS);
      if (tb && view.state.doc === tr.doc) {
        const c = view.coordsAtPos(head);
        const l = lineAt(tb, (c.top + c.bottom) / 2);
        if (l.pos <= head) return l.pos;
      }
    } catch { /* début du paragraphe */ }
    return tr.selection.$head.start();
  }
  function inNoAnchor($p) {
    for (let d = $p.depth; d > 0; d--) {
      const n = $p.node(d);
      const cls = (n.attrs && n.attrs.a && n.attrs.a.class) || '';
      if (/\bft-(footnotes|endnotes|biblio)\b/.test(cls)) return true;
    }
    return false;
  }

  // ----- Viser un endroit du texte (déplacement à la souris, dépôt d'un fichier) -----

  // Libre : la ligne du haut de l'image, le côté, l'écart avec le bord. x, y : coin haut gauche de l'image
  // (écran) ; px, py : point visé ; at : pointeur ({ x, y }, facultatif). Renvoie { kind: 'line', pos, top, side, mx, dy, tb } ou { kind: 'end', … }.
  function aimFree(x, y, px, py, size, at) {
    const w = size ? size.w : 0;
    // (Dans un encadré hors du fil du texte : seulement s'il est visé et assez large.)
    const box = at ? asideAt(at.x, at.y) : null;
    const h = textAt(y + 2, px, box && box.getBoundingClientRect().width >= w ? box : null);
    const bottom = textBottom();
    if (!h || h.after || y > bottom) {
      // Sous le texte : des lignes vides jusque-là.
      const col = textColumn();
      const sd = side(x, w, col);
      return { kind: 'end', top: Math.max(y, bottom), y, side: sd.side, mx: sd.mx, col };
    }
    let tb = h.inside ? h.block : null;
    if (!tb) {
      // Au-dessus du premier bloc ou sur un objet : le paragraphe le plus proche après lui.
      const list = shownTops();
      let k = list.indexOf(h.top);
      if (h.before === true) k = Math.max(0, k);
      for (; k < list.length && !tb; k++) {
        const el = list[k];
        if (anchorable(el)) tb = el;
        else if (!el.matches('table, .ft-image, pre, .ft-toc, .ft-lof, .ft-index, .ft-cover')) tb = [...el.querySelectorAll(TEXTS)].find((e) => anchorable(e) && !e.closest('table')) || null;
      }
      if (!tb && !aboveObject(h, y)) return { kind: 'end', top: bottom, y, ...side(x, w, textColumn()), col: textColumn() };
    }
    const l = tb ? lineAt(tb, Math.max(y + 2, tb.getBoundingClientRect().top)) : null;
    if (!h.inside) {
      // (Bas de page laissé blanc, ou tableau, objet… sans paragraphe après lui sur cette page : une ligne
      // vide est créée sur la page visée, sinon l'image partirait à la page suivante.)
      const gap = (l && gapAt(h, y, l.top, tb)) || aboveObject(h, y);
      if (gap) {
        const col = textColumn();
        const sd = side(x, w, col, y, gap.pos);
        return { kind: 'gap', pos: gap.pos, top: gap.top, side: sd.side, mx: sd.mx, next: sd.next, dy: gap.flush ? 0 : Math.max(0, (y - gap.top) / zoom()), col };
      }
    }
    // (Tableau, encadré : posé au premier niveau du texte, même visé sur les lignes d'une citation étroite.)
    const col = size && size.top ? textColumn() : column(tb);
    const sd = side(x, w, col, y, l.pos);
    return { kind: 'line', pos: l.pos, top: l.top, side: sd.side, mx: sd.mx, next: sd.next, dy: Math.max(0, (y - l.top) / zoom()), tb, col };
  }
  // Place libre à la hauteur limit au plus, sur la page dont le texte commence en ct : quand elle tombe sur un
  // tableau ou une image, l'accroche serait après lui, trop bas ; c'est alors la dernière ligne avant lui.
  function aimWithin(left, limit, size, ct) {
    let spot = aimFree(left, limit, left + 2, limit + 2, size);
    let y = limit;
    for (let i = 0; i < 12 && spot && spot.kind === 'line' && spot.top > limit + 2; i++) {
      const h = textAt(y + 2, left + 2);
      const block = h && h.top ? h.top.getBoundingClientRect() : null;
      // (Paragraphe commencé à la page d'avant : sa première ligne sur cette page.)
      let top = !block ? y : block.top - 3 < ct && block.bottom > ct ? ct : block.top - 3;
      // (Entre deux blocs, et c'est celui d'après qui a été pris : la dernière ligne de celui d'avant.)
      if (block && top >= y) {
        const list = shownTops();
        const prev = list[list.indexOf(h.top) - 1];
        if (prev) top = prev.getBoundingClientRect().bottom - 3;
      }
      if (top >= y || top < ct) return null;
      y = top;
      spot = aimFree(left, y, left + 2, y + 2, size);
      if (spot && spot.kind === 'line') spot.dy = 0;
    }
    return spot;
  }
  // Hauteur y où il n'y a rien : bas de page laissé blanc (la suite commence à la page suivante, à la hauteur
  // at), ou espace vide entre deux blocs, plus haut qu'une ligne et demie. Une ligne vide y sera créée pour
  // l'image. Renvoie { pos (après le bloc d'avant), top (son bas) } ou null.
  function gapAt(h, y, at, tb) {
    const list = shownTops();
    const prev = h.before === true ? list[list.indexOf(h.top) - 1] : h.top;
    if (!prev || !prev.pmViewDesc) return null;
    const pb = prev.getBoundingClientRect().bottom;
    if (paged()) {
      const p = frameAt(y).page;
      if (frameAt(at).page > p) return frameAt(pb - 1).page === p ? { pos: prev.pmViewDesc.posAfter, top: pb } : null;
      if (frameAt(pb - 1).page !== p) return null;
    }
    // (Même page : seulement dans un espace vide entre deux blocs, pas sur un tableau ou un objet.)
    if (h.before !== true || at - y <= 1.5 * lineHeight(tb)) return null;
    return { pos: prev.pmViewDesc.posAfter, top: pb };
  }
  // Objet lâché sur la moitié haute d'un tableau, d'une image ou d'un schéma par ligne : juste avant lui (dans la
  // moitié basse, après lui). Renvoie { pos, top, flush }, ou null.
  function aboveObject(h, y) {
    if (h.before === true || !h.top || !h.top.pmViewDesc || !h.top.pmViewDesc.node || h.top.querySelector(TEXTS) && !h.top.matches('table')) return null;
    const r = h.top.getBoundingClientRect();
    if (y - r.top >= r.bottom - y) return null;
    const pos = h.top.pmViewDesc.posBefore;
    return pos ? { pos, top: r.top, flush: true } : null;
  }
  // Côté et écart avec le bord. (y, pos : hauteur et place visées, facultatives. Un objet déjà là, à cette hauteur
  // et du même côté : l'écart se compte depuis lui, comme le navigateur le fait ; et il est réduit s'il le faut
  // pour que les deux tiennent côte à côte — sinon l'image passerait sous l'autre, loin de la place visée.)
  function side(x, w, col, y, pos) {
    const sd = x + w / 2 <= col.left + col.width / 2 ? 'gauche' : 'droite';
    let gap = sd === 'gauche' ? x - col.left : col.right - (x + w);
    gap = Math.max(0, Math.min(col.width - w, gap));
    let next = false;
    if (y !== undefined && w) {
      const near = besideAt(y, pos, col);
      next = near[sd] > 0;
      if (near.gauche || near.droite) {
        const free = col.width - near.gauche - near.droite - w - 1.6 * 16 * zoom() - 1;
        // (Même collé, il ne tient pas à côté : il passera sous l'autre, à l'écart voulu.)
        if (free >= 0) gap = Math.max(0, Math.min(gap - near[sd], free));
      }
    }
    if (gap < EDGE) gap = 0;
    return { side: sd, mx: gap ? round1((gap / col.width) * 100) : 0, next };
  }
  // Largeur prise de chaque côté du texte, à la hauteur y, par les objets placés avant pos (px écran), et haut du
  // premier d'entre eux.
  function besideAt(y, pos, col) {
    const out = { gauche: 0, droite: 0, top: null };
    const k = zoom();
    for (const el of mount.querySelectorAll('[data-wrap="gauche"], [data-wrap="droite"]')) {
      if (el.closest('[data-pm-far], .ft-pg-gap')) continue;
      const r = el.getBoundingClientRect();
      // (Commencé un peu plus bas : un objet placé après lui dans le texte ne monte pas au-dessus de lui.)
      if (!r.height || r.top > y + 24 * k || r.bottom + marginsOf(el).mb * k <= y || r.right <= col.left || r.left >= col.right) continue;
      const p = posOfDom(el);
      if (p === null || p >= pos) continue;
      if (el.dataset.wrap === 'gauche') out.gauche = Math.max(out.gauche, r.right + 1.6 * 16 * k - col.left);
      else out.droite = Math.max(out.droite, col.right - r.left + 1.6 * 16 * k);
      out.top = Math.min(r.top, out.top === null ? r.top : out.top);
    }
    return out;
  }
  // Objets déjà placés à la hauteur de cette place et qui n'y laissent pas la largeur w : haut du premier (écran), ou null.
  function blockedBy(spot, w) {
    const near = besideAt(spot.top, spot.pos, spot.col);
    return near.top !== null && near.gauche + near.droite + w > spot.col.width + 1 ? near.top : null;
  }
  // Par ligne : entre deux paragraphes ou entre deux lignes. y : pointeur (écran). Renvoie { pos, kind:
  // 'block' (entre deux blocs) | 'split' (dans un paragraphe) | 'fill' (sous la fin du texte : lignes vides
  // jusque-là), y (écran : où l'image commencera), el } ou null. Mesuré sur le texte tel qu'il est affiché.
  // (box : un tableau, un encadré ne va pas dans un encadré à côté du texte. Si celui-ci est affiché à la page qui suit sa
  // place dans le texte, avant ou après lui serait sur la page d'avant : c'est le texte à la hauteur du pointeur qui compte.)
  function aimLine(y, x, box) {
    const aside = asideAt(x, y);
    const h = textAt(y, x, box && aside && aside.hasAttribute('data-pm-out') ? null : aside);
    if (!h) return null;
    if (h.after) {
      // Sous le texte : après le dernier bloc, ou plus bas (lignes vides créées jusqu'au pointeur).
      const d = h.top.pmViewDesc;
      const bottom = h.top.getBoundingClientRect().bottom;
      if (y > bottom + lineHeight()) return { pos: d.posAfter, kind: 'fill', y };
      return { pos: d.posAfter, kind: 'block', end: true, y: bottom };
    }
    if (h.before === true) {
      // Entre deux blocs (marge, bas de page laissé blanc, passage à la page suivante) : entre les deux,
      // repère au plus près du pointeur.
      const prev = prevBlock(h.top);
      const pb = prev && prev.pmViewDesc ? prev.getBoundingClientRect().bottom : null;
      const nt = h.top.getBoundingClientRect().top;
      // (Interface avancée : sur la page du pointeur — bas de page laissé blanc : à la fin de cette page.)
      const near = pb !== null && (paged() ? frameAt(pb - 1).page === frameAt(y).page : y - pb < nt - y);
      return { pos: h.top.pmViewDesc.posBefore, kind: 'block', y: near ? pb : nt };
    }
    const el = h.inside ? h.block : h.top;
    const r = el.getBoundingClientRect();
    if (!h.inside || !el.matches('p')) {
      // Titre, tableau, objet : avant ou après lui, selon la moitié visée.
      const d = (h.inside ? el : h.top).pmViewDesc;
      const up = y < r.top + r.height / 2;
      return { pos: up ? d.posBefore : d.posAfter, kind: 'block', y: up ? r.top : r.bottom };
    }
    // Paragraphe : avant la ligne visée (moitié haute) ou après elle.
    const l = lineAt(el, y);
    const desc = el.pmViewDesc;
    if (!l.count) {
      const up = y < r.top + r.height / 2;
      return { pos: up ? desc.posBefore : desc.posAfter, kind: 'block', y: up ? r.top : r.bottom };
    }
    const lower = y > l.top + l.height / 2;
    const index = l.index + (lower ? 1 : 0);
    if (index === 0) return { pos: desc.posBefore, kind: 'block', y: r.top };
    if (index >= l.count) return { pos: desc.posAfter, kind: 'block', y: r.bottom };
    if (!lower) return { pos: l.pos, kind: 'split', el, y: l.top };
    const next = D().linesOf(el)[l.index + 1];
    return { pos: lineEnd(el, l.index), kind: 'split', el, y: next ? next.top : l.top + l.height };
  }
  // Par ligne : la dernière place qui commence au plus bas à la hauteur y (écran) — début d'une ligne ou d'un
  // bloc. Pour une image qui doit tenir avant le bas de la page.
  function aimAbove(y, x) {
    let lim = y;
    for (let i = 0; i < 8; i++) {
      const t = aimAboveOnce(lim, x);
      if (!t) return null;
      if (t.y <= y + 1) return t;
      lim = Math.min(lim, t.y) - 2;
    }
    return null;
  }
  function aimAboveOnce(y, x) {
    const h = textAt(y, x);
    if (!h) return null;
    if (h.after) return { pos: h.top.pmViewDesc.posAfter, kind: 'block', y: h.top.getBoundingClientRect().bottom };
    if (h.before === true) {
      const prev = prevBlock(h.top);
      return { pos: h.top.pmViewDesc.posBefore, kind: 'block', y: prev && prev.pmViewDesc ? prev.getBoundingClientRect().bottom : h.top.getBoundingClientRect().top };
    }
    const top = h.top;
    if (top.parentElement === mount && !top.matches(TEXTS)) {
      // Liste, encadré, tableau… : la dernière place au-dessus de y, avant ou après un de ses paragraphes,
      // où une image peut aller ; sinon avant lui.
      let best = { pos: top.pmViewDesc.posBefore, kind: 'block', y: top.getBoundingClientRect().top };
      for (const e of top.querySelectorAll(TEXTS)) {
        if (!anchorable(e) || e.closest('table')) continue;
        const r = e.getBoundingClientRect();
        for (const [pos, yy] of [[e.pmViewDesc.posBefore, r.top], [e.pmViewDesc.posAfter, r.bottom]]) {
          if (yy > y || yy < best.y || !blockFits(pos)) continue;
          best = { pos, kind: 'block', y: yy };
        }
      }
      return best;
    }
    const el = top;
    const r = el.getBoundingClientRect();
    if (!el.matches('p')) return { pos: el.pmViewDesc.posBefore, kind: 'block', y: r.top };
    const lines = D().linesOf(el);
    let i = 0;
    while (i + 1 < lines.length && lines[i + 1].top <= y) i++;
    if (!lines.length || i === 0) return { pos: el.pmViewDesc.posBefore, kind: 'block', y: r.top };
    const l = lineAt(el, lines[i].top + 1);
    return { pos: l.pos, kind: 'split', el, y: lines[i].top };
  }

  // Une image par ligne peut-elle être posée exactement à pos ?
  function blockFits(pos) {
    const $p = view.state.doc.resolve(pos);
    return $p.parent.canReplaceWith($p.index(), $p.index(), N.image);
  }

  // ----- Pages (interface avancée) : une image qui ne tient pas en bas d'une page remonte -----

  const paged = () => !!(window.FTPages && window.FTPages.isPaged() && V() && V().pageFrame);
  // Hauteur y (écran) → px depuis le haut de la zone d'écriture, sans zoom ; et inversement.
  const toDoc = (y) => (y - mount.getBoundingClientRect().top) / zoom();
  const toScreen = (y) => mount.getBoundingClientRect().top + y * zoom();
  // Page d'une hauteur (écran) et sa zone de texte (écran) : { page, ct, cb, low } (low : au-dessus de ses notes).
  // (cb : un peu au-dessus du bas, pour qu'une image posée juste au bas tienne sans arrondi qui la reporte.)
  const SAFE = 3;
  // (Dans la marge du haut d'une page : cette page, et non celle d'avant.)
  function frameAt(y) {
    const d = toDoc(y);
    let p = V().pageOfY(d);
    let f = V().pageFrame(p);
    if (d > f.cb && paged()) {
      const g = V().pageFrame(p + 1);
      if (g.ct > f.cb && d > (f.cb + g.ct) / 2) { p++; f = g; }
    }
    return { page: p, ct: toScreen(f.ct), cb: toScreen(f.cb) - SAFE, low: toScreen(f.cb - f.foot) - SAFE };
  }
  // Marges propres d'un objet (px, sans zoom) : sans la marge que le moteur donne au premier objet d'une page
  // pour l'y faire passer, et, affiché sur une autre page que sa ligne, celles qu'il a à sa place.
  function marginsOf(dom, cs) {
    const m = (dom.hasAttribute('data-pm-out') || dom.hasAttribute('data-pm-sp')) && V().objectMargins ? V().objectMargins(dom) : null;
    if (m) return m;
    const st = cs || getComputedStyle(dom);
    return { mt: parseFloat(st.marginTop) || 0, mb: parseFloat(st.marginBottom) || 0 };
  }
  // Bloc du texte affiché avant el (sans les coupures de page, ni les objets à côté, devant ou derrière le texte).
  function prevBlock(el) {
    let p = el.previousElementSibling;
    while (p && (p.classList.contains('ft-pg-gap') || isAside(p))) p = p.previousElementSibling;
    return p;
  }
  // Hauteur de l'image avec ses marges (écran) ; libre : depuis son haut (sa marge du haut est l'écart
  // avec sa ligne d'accroche).
  function boxHeight(dom, h, free) {
    const cs = getComputedStyle(dom);
    const m = marginsOf(dom, cs);
    return h + ((free ? 0 : m.mt) + m.mb) * zoom();
  }
  // Par ligne : place visée t ; si l'image (hauteur H, écran) n'y tient pas avant le bas de sa page, la
  // dernière place de cette page où elle tient (sinon le découpage la reporterait à la page suivante).
  function fitLine(g, t) {
    if (!t || !paged()) return t;
    if (t.kind === 'block' && (t.pos === g.pos || t.pos === g.pos + g.node.nodeSize)) return t;
    const f = frameAt(t.y);
    if (t.kind === 'fill') {
      if (t.y + g.H <= f.low + 1) return t;
      const y = Math.max(f.ct, f.low - g.H);
      return y < t.y ? { ...t, y } : t;
    }
    // (L'image quitte sa place : ce qui la suit sur la même page remonte d'autant.)
    const shift = g.pos < t.pos && frameAt(g.r0.top).page === f.page ? g.H : 0;
    if (t.y - shift + g.H <= f.low + 1) return t;
    const limit = f.low - g.H + shift;
    if (limit < f.ct + 1) return t;
    const t2 = aimAbove(limit, t.x);
    if (!t2 || t2.y < f.ct - 1 || t2.y > t.y) return t;
    return { ...t2, fitted: true };
  }
  // Libre : haut voulu (écran), jamais au-dessus du texte ; si l'image ne tient pas avant le bas de sa page : la
  // place la plus proche où elle tient, en remontant ou en haut de la page suivante.
  function fitTop(top, H) {
    if (!paged()) {
      const first = shownTops()[0];
      return first ? Math.max(top, Math.min(first.getBoundingClientRect().top, workspace.getBoundingClientRect().bottom)) : top;
    }
    const f = frameAt(top);
    if (top + H <= f.low + 1) return Math.max(top, f.ct);
    const low = Math.max(f.ct, f.low - H);
    const sheets = document.getElementById('pg-sheets');
    if (sheets && f.page + 1 < sheets.childElementCount) {
      const next = toScreen(V().pageFrame(f.page + 1).ct) + 0.5;
      if (next - top < top - low) return next;
    }
    return low;
  }
  // Libre : bord gauche voulu (écran), ramené dans la largeur du texte.
  function fitLeft(left, w) {
    const col = textColumn();
    return Math.max(col.left, Math.min(col.right - w, left));
  }

  // Lignes vides créées sous le texte pour une image posée plus bas (marquées : retirées si l'image remonte
  // et qu'on n'y a rien écrit). Renvoie la position d'accroche (début de la dernière ligne créée).
  const AUTO = 'data-ligne-image';
  function fillTo(tr, spot) {
    // (Pas d'une ligne vide : hauteur de ligne et écart entre paragraphes.)
    const count = Math.max(0, Math.min(200, Math.floor((spot.y - textBottom()) / autoStep())));
    // (Avant les notes de fin de document.)
    let end = tr.doc.content.size;
    const last = tr.doc.lastChild;
    if (last && /\bft-(footnotes|endnotes)\b/.test((last.attrs.a && last.attrs.a.class) || '')) end -= last.nodeSize;
    const paras = [];
    for (let i = 0; i <= count; i++) paras.push(emptyPara({ [AUTO]: '' }));
    tr.insert(end, paras);
    return end + (paras.length - 1) * 2 + 1;
  }
  // Ligne vide créée pour une image posée dans un bas de page laissé blanc, au milieu du texte (aimFree,
  // kind 'gap') : retirée quand l'image la quitte et qu'on n'y a rien écrit.
  const SEULE = 'seule';
  function anchorGap(tr, spot) {
    const p = tr.mapping.map(spot.pos);
    tr.insert(p, emptyPara({ [AUTO]: SEULE }));
    return p + 1;
  }
  // Ligne « seule » de l'image à pos (avant de la déplacer), ou null.
  function homeOf(doc, pos) {
    const $p = doc.resolve(pos);
    const par = $p.parent;
    if ($p.depth !== 1 || bagOf(par)[AUTO] !== SEULE || par.childCount !== 1) return null;
    return { pos: $p.before(), size: par.nodeSize };
  }
  // L'image retirée : sa ligne « seule » restée vide part aussi (sauf si l'image y revient : spotPos dedans).
  function leaveHome(tr, home, spotPos) {
    if (!home || (spotPos !== null && spotPos > home.pos && spotPos < home.pos + home.size)) return;
    const m = tr.mapping.map(home.pos);
    const n = tr.doc.nodeAt(m);
    if (n && n.type === N.paragraph && !n.childCount && bagOf(n)[AUTO] === SEULE) tr.delete(m, m + n.nodeSize);
  }
  // Ligne sous une image libre (au niveau du texte) seule sur sa ligne, sans texte à côté : sans elle, le
  // curseur restait à côté de l'image et Entrée la poussait vers le bas (plus moyen d'écrire dessous). Elle est
  // créée à l'insertion (sauf si quelque chose suit déjà), Entrée à côté de l'image y mène ; elle passe sous
  // l'image (CSS clear) et part avec l'image si rien n'y est écrit (sinon elle reste, en ligne ordinaire).
  const SOUS = 'sous';
  const isFloat = (n) => isImg(n) && /^(gauche|droite)$/.test(bagOf(n)['data-wrap'] || '');
  function onlyFloats(n) {
    if (!n || n.type !== N.paragraph || !n.childCount) return false;
    let only = true;
    n.forEach((c) => { if (!isFloat(c)) only = false; });
    return only;
  }
  function hasFloat(n) {
    let f = false;
    if (n && n.isTextblock) n.forEach((c) => { if (isFloat(c)) f = true; });
    return f;
  }
  // Ligne sous le paragraphe de l'image qui finit à after : la ligne vide « sous » qui suit, ou une nouvelle.
  // Renvoie le début de son contenu.
  function lineBelow(tr, after) {
    const next = tr.doc.resolve(after).nodeAfter;
    if (next && next.type === N.paragraph && !next.childCount && bagOf(next)[AUTO] === SOUS) return after + 1;
    tr.insert(after, emptyPara({ [AUTO]: SOUS }));
    return after + 1;
  }
  // Après l'insertion d'une image à pos : la ligne sous elle, si l'image est seule sur sa ligne et que rien
  // (ou seulement une ligne vide) ne suit.
  function lineUnder(tr, pos) {
    const $i = tr.doc.resolve(pos);
    if (!onlyFloats($i.parent) || !$i.depth) return;
    const after = $i.after();
    const next = tr.doc.resolve(after).nodeAfter;
    if (next && !(next.type === N.paragraph && !next.childCount)) return;
    lineBelow(tr, after);
  }
  // Lignes « sous » sans image juste avant elles (image supprimée ou déplacée) : retirées si vides, sinon
  // ordinaires. Seulement autour de ce que les modifications ont touché.
  function sousOrphans(doc, ranges) {
    const found = new Map();
    const check = (parent, i, pos) => {
      const s = parent.child(i);
      if (s.type !== N.paragraph || bagOf(s)[AUTO] !== SOUS) return;
      if (!hasFloat(i ? parent.child(i - 1) : null)) found.set(pos, s);
    };
    for (const [a, b] of ranges) {
      const from = Math.max(0, Math.min(a, b) - 1);
      const to = Math.min(doc.content.size, Math.max(a, b) + 1);
      if (from >= to) continue;
      doc.nodesBetween(from, to, (n, pos, parent, index) => {
        if (!n.isTextblock) return true;
        check(parent, index, pos);
        if (index + 1 < parent.childCount) check(parent, index + 1, pos + n.nodeSize);
        return false;
      });
    }
    return [...found].sort((x, y) => y[0] - x[0]);
  }
  M.addPlugin(new Plugin({
    props: {
      handleKeyDown(v, e) {
        if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return false;
        const sel = v.state.selection;
        // Curseur à côté de l'image, ou image choisie.
        let after = null;
        if (sel instanceof TextSelection && sel.empty && sel.$from.depth && onlyFloats(sel.$from.parent)) after = sel.$from.after();
        else if (sel instanceof NodeSelection && isFloat(sel.node) && sel.$from.depth && onlyFloats(sel.$from.parent)) after = sel.$from.after();
        if (after === null) return false;
        const tr = v.state.tr;
        const at = lineBelow(tr, after);
        tr.setSelection(TextSelection.create(tr.doc, at));
        v.dispatch(tr.scrollIntoView());
        return true;
      }
    },
    appendTransaction(trs, old, state) {
      if (!trs.some((t) => t.docChanged)) return null;
      let ranges = [];
      for (const t of trs) {
        for (const m of t.mapping.maps) {
          ranges = ranges.map(([a, b]) => [m.map(a, -1), m.map(b, 1)]);
          m.forEach((os, oe, ns, ne) => ranges.push([ns, ne]));
        }
      }
      const orphans = sousOrphans(state.doc, ranges);
      if (!orphans.length) return null;
      const tr = state.tr;
      for (const [pos, n] of orphans) {
        if (!n.childCount) tr.delete(pos, pos + n.nodeSize);
        else tr.setNodeMarkup(pos, null, { ...n.attrs, a: put(bagOf(n), AUTO, null) });
      }
      return tr;
    }
  }), true);
  function autoStep() {
    const probe = mount.querySelector(':scope > p') || mount;
    const pcs = getComputedStyle(probe);
    return lineHeight(probe) + Math.max(parseFloat(pcs.marginTop) || 0, parseFloat(pcs.marginBottom) || 0) * zoom();
  }
  // Après le dépôt sous le texte : le nombre de lignes vides est corrigé d'après leur vraie place (les
  // passages d'une page à l'autre comptent), pour que la ligne d'accroche (ou l'image par ligne) commence au
  // plus près de la hauteur voulue, sans la dépasser. pos : l'image ; y : hauteur voulue (écran).
  function fixFill(pos, y) {
    const lh = autoStep();
    let last = 0; // dernier changement : +1 lignes ajoutées, -1 retirées
    for (let pass = 0; pass < 8; pass++) {
      const node = view.state.doc.nodeAt(pos);
      if (!isImg(node) && !isBoxNode(node)) return pos;
      const $p = view.state.doc.resolve(pos);
      // Ligne d'accroche (libre) ou bloc de l'image (par ligne), et les lignes vides qui la précèdent.
      const inPara = $p.parent.isTextblock && $p.depth === 1;
      const at = inPara ? $p.before() : pos;
      const dom = view.nodeDOM(at);
      if (!dom || dom.nodeType !== 1) return pos;
      const top = dom.getBoundingClientRect().top;
      const d = (y - top) / lh;
      if (d >= -0.25 && d < 1) return pos;
      // (Ajout qui fait passer à la page suivante, puis retrait : on s'arrête au plus près, au-dessus.)
      if (d >= 1 && last < 0) return pos;
      const $at = view.state.doc.resolve(at);
      const tr = view.state.tr;
      if (d >= 1) {
        const paras = [];
        for (let i = 0; i < Math.min(200, Math.floor(d)); i++) paras.push(emptyPara({ [AUTO]: '' }));
        tr.insert(at, paras);
        last = 1;
      } else {
        // Trop bas : des lignes vides créées juste avant sont retirées (une à une après un ajout).
        let n = last > 0 ? 1 : Math.max(1, Math.ceil(-d));
        let from = at;
        for (let i = $at.index(0) - 1; i >= 0 && n > 0; i--, n--) {
          const c = view.state.doc.child(i);
          if (c.type !== N.paragraph || bagOf(c)[AUTO] !== '' || c.childCount) break;
          from -= c.nodeSize;
        }
        if (from === at) return pos;
        tr.delete(from, at);
        last = -1;
      }
      const np = tr.mapping.map(pos);
      if (isImg(tr.doc.nodeAt(np)) || isBoxNode(tr.doc.nodeAt(np))) tr.setSelection(NodeSelection.create(tr.doc, np));
      view.dispatch(joined(tr));
      pos = np;
    }
    return pos;
  }
  // Modification fondue dans l'étape d'annulation qui précède (le dépôt d'une image et ses corrections).
  const joined = (tr) => tr.setMeta('appendedTransaction', view.state.tr);

  // Lignes vides créées pour une image, restées vides et en fin de texte, sans image : retirées (la ligne
  // vide ordinaire posée après une image en fin de texte reste).
  function dropAutoLines(tr) {
    const doc = tr.doc;
    let end = doc.childCount;
    let from = null;
    let to = null;
    let pos = doc.content.size;
    let plain = 0;
    for (let i = doc.childCount - 1; i >= 0; i--) {
      const n = doc.child(i);
      pos -= n.nodeSize;
      if (/\bft-(footnotes|endnotes)\b/.test((n.attrs.a && n.attrs.a.class) || '')) { end = i; continue; }
      if (i >= end) continue;
      const empty = n.type === N.paragraph && n.childCount === 0;
      if (empty && bagOf(n)[AUTO] !== undefined && bagOf(n)[AUTO] !== SOUS) {
        from = pos;
        if (to === null) to = pos + n.nodeSize;
      } else if (empty && to === null && !plain) plain++;
      else break;
    }
    if (from === null) return;
    // (Une ligne reste au bout du texte.)
    const keepOne = doc.resolve(from).index(0) === 0;
    if (to > from && !keepOne) tr.delete(from, to);
  }

  // ----- Déplacer à la souris -----
  // Pendant le geste, le texte ne bouge pas (les pages restent exactes) : l'image reste à sa place, pâlie ;
  // un double suit la souris, et (par ligne) un trait montre où l'image ira.

  let gesture = null; // geste en cours
  const mark = document.createElement('div');
  mark.className = 'ft-img-mark';
  mark.hidden = true;

  function startMove(cur, e) {
    const a = cur.a;
    const move = moveOf(a);
    const dom = cur.dom;
    const r0 = dom.getBoundingClientRect();
    gesture = {
      kind: 'move', pos: cur.pos, node: cur.node, a, move, layer: layerOf(a), dom, r0,
      x0: e.clientX, y0: e.clientY, gx: e.clientX - r0.left, gy: e.clientY - r0.top,
      w: r0.width, h: r0.height, H: boxHeight(dom, r0.height, move === 'libre'), started: false, last: e, raf: 0, target: null, scroll: 0
    };
    const g = gesture;
    g.off = window.FTObjets.onEscape(() => { g.stop = true; onMoveUp(); });
    window.addEventListener('mousemove', onMoveMove, true);
    window.addEventListener('mouseup', onMoveUp, true);
  }
  function onMoveMove(e) {
    const g = gesture;
    if (!g || g.kind !== 'move') return;
    g.last = e;
    if (!g.started) {
      if (Math.abs(e.clientX - g.x0) < 4 && Math.abs(e.clientY - g.y0) < 4) return;
      g.started = true;
      beginMove(g);
    }
    if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; moveFrame(g); });
  }
  function beginMove(g) {
    document.body.classList.add('ft-dragging', 'ft-img-gesture');
    hideTools();
    closePop();
    if (g.layer !== 'niveau' && g.move === 'libre') {
      // Devant ou derrière : l'image suit la souris, le texte ne bouge pas.
      g.free = true;
      return;
    }
    // Double de l'image (mêmes attributs, sans ceux de sa place), qui suit la souris ; l'image est pâlie.
    ghostEl.className = 'ft-image ft-img-ghost ft-img-ghost-out';
    ghostEl.innerHTML = g.node.attrs.inner;
    ghostEl.querySelectorAll('[contenteditable]').forEach((c) => c.removeAttribute('contenteditable'));
    for (const at of [...ghostEl.attributes]) if (!/^(class|contenteditable)$/.test(at.name)) ghostEl.removeAttribute(at.name);
    for (const [k, v] of Object.entries(g.a)) if (!/^(class|contenteditable|style|data-wrap|data-align|data-anchor|data-page)$/.test(k)) ghostEl.setAttribute(k, v);
    ghostEl.style.display = '';
    hidden = g.pos;
    setDecos();
    if (mark.parentNode !== page) page.append(mark);
  }
  function autoScroll(g, e) {
    const r = workspace.getBoundingClientRect();
    const edge = 40;
    let d = 0;
    if (e.clientY < r.top + edge) d = -Math.ceil((r.top + edge - e.clientY) / 3);
    else if (e.clientY > r.bottom - edge) d = Math.ceil((e.clientY - (r.bottom - edge)) / 3);
    if (!d) { if (g.scroll) { clearInterval(g.scroll); g.scroll = 0; } return; }
    g.scrollSpeed = d;
    if (!g.scroll) g.scroll = setInterval(() => {
      workspace.scrollTop += g.scrollSpeed;
      if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; moveFrame(g); });
    }, 16);
  }
  // Double posé à l'écran (x, y : son coin haut gauche).
  function floatGhost(g, x, y) {
    const pr = page.getBoundingClientRect();
    const pk = page.currentCSSZoom || 1;
    ghostEl.style.left = (x - pr.left) / pk + 'px';
    ghostEl.style.top = (y - pr.top) / pk + 'px';
    ghostEl.style.width = g.w / pk + 'px';
    if (ghostEl.parentNode !== page) page.append(ghostEl);
  }
  // Trait de la place visée (par ligne), sur la largeur du texte.
  function showMark(g, t) {
    const same = !t || (t.kind === 'block' && (t.pos === g.pos || t.pos === g.pos + g.node.nodeSize) && g.node.type === N.image);
    if (same) { mark.hidden = true; return; }
    const pr = page.getBoundingClientRect();
    const pk = page.currentCSSZoom || 1;
    const col = t.el ? column(t.el) : textColumn();
    mark.style.left = (col.left - pr.left) / pk + 'px';
    mark.style.width = col.width / pk + 'px';
    mark.style.top = (t.y - pr.top) / pk - 1 + 'px';
    mark.hidden = false;
  }
  // Devant ou derrière : l'image reste sur la feuille, sauf si elle est plus large ou plus haute qu'elle.
  function onSheet(g, left, top) {
    const k = zoom();
    const o = view.dom.getBoundingClientRect();
    const b = window.FTLayout.sheetBounds((top + g.h / 2 - o.top) / k, 0);
    if (!b) return { left, top };
    const l = o.left + b.left * k;
    const r = o.left + b.right * k - g.w;
    const t = o.top + b.top * k;
    const d = o.top + b.bottom * k - g.h;
    return { left: r >= l ? Math.max(l, Math.min(r, left)) : left, top: d >= t ? Math.max(t, Math.min(d, top)) : top };
  }
  function moveFrame(g) {
    if (gesture !== g) return;
    const e = g.last;
    autoScroll(g, e);
    const x = e.clientX - g.gx;
    const y = e.clientY - g.gy;
    if (g.free) {
      // Devant ou derrière : déplacement au pixel près.
      const k = zoom();
      const at = onSheet(g, x, y);
      // (Place sans le déplacement en cours : elle change quand la page défile pendant le geste.)
      const now = g.dom.getBoundingClientRect();
      const dx = (at.left - now.left) / k + (g.dx || 0);
      const dy = (at.top - now.top) / k + (g.dy || 0);
      g.dx = dx;
      g.dy = dy;
      view.domObserver.stop();
      g.dom.style.translate = `${dx}px ${dy}px`;
      view.domObserver.start();
      g.target = at;
      placeFrame(g.dom);
      return;
    }
    if (g.move === 'ligne' || g.move === 'texte') {
      // Par ligne : entre les lignes, mesuré sur le texte affiché (qui ne bouge pas pendant le geste).
      const t = aimLine(e.clientY, e.clientX);
      // (Sous la fin du texte : l'image commencera au haut du double.)
      if (t && t.kind === 'fill') t.y = Math.max(y, t.y - g.gy);
      g.target = t ? fitLine(g, { ...t, x: e.clientX }) : null;
      floatGhost(g, x, y);
      showMark(g, g.target);
      placeFrame(ghostEl);
      return;
    }
    // Libre au niveau du texte : le double suit la souris (remonté s'il ne tient pas en bas de sa page).
    const top = fitTop(y, g.H);
    const left = fitLeft(x, g.w);
    floatGhost(g, left, top);
    g.target = { left, top, width: g.w, height: g.h, at: { x: e.clientX, y: e.clientY } };
    placeFrame(ghostEl);
  }
  function onMoveUp() {
    const g = gesture;
    window.removeEventListener('mousemove', onMoveMove, true);
    window.removeEventListener('mouseup', onMoveUp, true);
    if (!g) return;
    g.off();
    if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; if (g.started && !g.stop) moveFrame(g); }
    if (g.stop) g.target = null; // (Échap : l'image reste où elle était.)
    if (g.scroll) clearInterval(g.scroll);
    gesture = null;
    document.body.classList.remove('ft-dragging', 'ft-img-gesture');
    if (!g.started) { select(g.pos); placeTools(); return; }
    let want = null;
    if (g.free) {
      want = g.dom.getBoundingClientRect();
      view.domObserver.stop();
      g.dom.style.translate = '';
      view.domObserver.start();
    }
    const target = g.target;
    // Le double et le trait disparaissent ; l'image va à sa nouvelle place.
    ghostSpec = null;
    hidden = null;
    if (ghostEl.parentNode) ghostEl.remove();
    mark.hidden = true;
    setDecos();
    if (!target) { select(g.pos); placeTools(); return; }
    drop(g, target, want);
  }

  // Dépôt : une seule étape d'annulation (avec les corrections faites ensuite).
  function drop(g, t, want) {
    const doc = view.state.doc;
    const node = doc.nodeAt(g.pos);
    if (!isImg(node)) return;
    const tr = view.state.tr;
    const a = bagOf(node);
    let at = null;
    let fill = null; // hauteur voulue (écran) d'une image posée sous la fin du texte
    let page0 = null; // page visée (interface avancée)
    let aimed;        // hauteur visée d'une image libre, depuis le haut du texte
    if (g.free) {
      // Devant ou derrière : accrochée à la ligne de son nouveau haut ; place corrigée ensuite.
      const spot = withHidden(g.dom, () => aimFree(want.left, want.top, want.left, want.top, { w: want.width, h: want.height }, t.at));
      const home = homeOf(doc, g.pos);
      tr.delete(g.pos, g.pos + node.nodeSize);
      leaveHome(tr, home, spot && spot.kind === 'line' ? spot.pos : null);
      if (spot && spot.kind === 'line') {
        at = tr.mapping.map(spot.pos);
        tr.insert(at, inlineNode(put(a, 'data-align', null), node.attrs.inner));
      } else if (spot && spot.kind === 'gap') {
        at = anchorGap(tr, spot);
        tr.insert(at, inlineNode(put(a, 'data-align', null), node.attrs.inner));
      } else {
        at = fillTo(tr, { y: want.top });
        tr.insert(at, inlineNode(put(a, 'data-align', null), node.attrs.inner));
      }
    } else if (g.move === 'ligne' || g.move === 'texte') {
      const block = blockNode(lineAttrs(a, alignOf(a)), node.attrs.inner);
      if (t.kind === 'block' && (t.pos === g.pos || t.pos === g.pos + node.nodeSize) && node.type === N.image) {
        // Même place : rien ne change.
        select(g.pos);
        placeTools();
        return;
      }
      if (paged()) page0 = frameAt(t.y).page;
      tr.delete(g.pos, g.pos + node.nodeSize);
      if (t.kind === 'fill') {
        // Sous la fin du texte : des lignes vides jusqu'à la hauteur visée, l'image après elles.
        let end = fillTo(tr, { y: t.y }) - 1;
        // (fillTo ajoute la ligne d'accroche d'une image libre : ici, l'image prend sa place.)
        tr.delete(end, end + 2);
        end = Math.min(end, tr.doc.content.size);
        at = insertAt(tr, end, block);
        fill = t.y;
      } else {
        const mapped = tr.mapping.map(t.pos, t.kind === 'block' ? -1 : 1);
        at = t.kind === 'split' ? placeBlock(tr, mapped, block, justified(t.el)) : insertAt(tr, mapped, block);
      }
      lineAfterIfLast(tr, at);
    } else {
      // Libre au niveau du texte : accrochée à la ligne du haut voulu, mesuré sur le texte sans l'image.
      want = t;
      const spot = withHidden(g.dom, () => aimFree(t.left, t.top, t.left + 2, t.top + 2, { w: t.width, h: t.height }, t.at));
      if (!spot) { select(g.pos); placeTools(); return; }
      if (paged()) page0 = frameAt(t.top).page;
      aimed = (t.top - mount.getBoundingClientRect().top) / zoom();
      let o = put(a, 'data-wrap', spot.side);
      o = put(o, 'data-align', null);
      o = styles(o, { '--mx': spot.mx ? spot.mx + '%' : null, '--x': null, '--y': null });
      const home = homeOf(doc, g.pos);
      tr.delete(g.pos, g.pos + node.nodeSize);
      leaveHome(tr, home, spot.kind === 'line' ? spot.pos : null);
      if (spot.kind === 'end') {
        at = fillTo(tr, spot);
        o = withStyle(o, '--dy', null);
        fill = t.top;
      } else if (spot.kind === 'gap') {
        o = withStyle(o, '--dy', spot.dy > 0.5 ? Math.round(spot.dy) + 'px' : null);
        at = anchorGap(tr, spot);
      } else {
        o = withStyle(o, '--dy', spot.dy > 0.5 ? Math.round(spot.dy) + 'px' : null);
        at = tr.mapping.map(spot.pos, -1);
      }
      tr.insert(at, inlineNode(o, node.attrs.inner));
    }
    dropAutoLinesAround(tr, at);
    at = Math.min(at, tr.doc.content.size);
    const sel = tr.doc.nodeAt(at);
    if (isImg(sel)) tr.setSelection(NodeSelection.create(tr.doc, at));
    view.dispatch(step(tr));
    if (fill !== null) at = fixFill(at, fill);
    if (want) settle(want);
    keepFixed();
    view.focus();
    placeTools();
    if (page0 !== null && !g.free) whenShown(() => keepOnPage(page0, 3, aimed));
  }
  // Lignes vides créées pour une image et restées vides : retirées si l'image n'y est plus accrochée.
  function dropAutoLinesAround(tr) {
    const before = tr.doc.content.size;
    // (Seulement si aucune image n'est accrochée dans ces lignes.)
    let holds = false;
    tr.doc.forEach((n) => { if (bagOf(n)[AUTO] === '' && n.childCount) holds = true; });
    if (!holds) dropAutoLines(tr);
    return before !== tr.doc.content.size;
  }
  // Une fois l'image sélectionnée affichée (chargée et mise en page) : fn.
  function whenShown(fn) {
    const cur = selectedImage();
    if (!cur || !cur.dom) return;
    const imgs = [...cur.dom.getElementsByTagName('img')];
    const loads = imgs.filter((im) => !im.complete).map((im) => new Promise((ok) => { im.addEventListener('load', ok, { once: true }); im.addEventListener('error', ok, { once: true }); }));
    const timeout = new Promise((ok) => setTimeout(ok, 1500));
    Promise.race([Promise.all(loads), timeout]).then(() => requestAnimationFrame(() => requestAnimationFrame(fn)));
  }
  // Objets écrits plus haut dans le texte, partis après la page page0 faute de place : ils retiennent derrière eux
  // l'objet lâché à pos, puisque les objets gardent l'ordre du texte. L'objet lâché passe donc avant eux, comme on le
  // voit sur la page. De même s'ils sont sur cette page, à la hauteur visée y (écran) ou plus bas. Renvoie true si des
  // objets ont changé de place dans le texte.
  function overtake(pos, node, page0, y) {
    const doc = view.state.doc;
    const late = [];
    for (const el of mount.querySelectorAll('[data-pm-out]')) {
      const p = posOfDom(el);
      if (p === null || p >= pos) continue;
      const top = el.getBoundingClientRect().top;
      const page = frameAt(top).page;
      if (page < page0 || (page === page0 && (y === null || top < y - 12 * zoom()))) continue;
      const n = doc.nodeAt(p);
      if (isImg(n) || (isBoxNode(n) && doc.resolve(p).depth === 0)) late.push({ p, n });
    }
    if (!late.length || doc.resolve(pos).depth > 1) return false;
    late.sort((a, b) => a.p - b.p);
    // Une image va juste après l'objet lâché (ou au début du paragraphe qui le suit), un tableau ou un encadré après
    // le paragraphe (entier, si l'objet lâché le coupe en deux).
    const $end = doc.resolve(pos + node.nodeSize);
    let after = $end.depth ? $end.after(1) : $end.pos;
    let line = $end.depth ? $end.pos : null;
    for (let next = doc.nodeAt(after); next && bagOf(next)['data-suite'] !== undefined; next = doc.nodeAt(after)) {
      if (line === null) line = after + 1;
      after += next.nodeSize;
      const beyond = doc.nodeAt(after);
      if (bagOf(next)['data-coupe'] !== undefined && beyond) after += beyond.nodeSize;
    }
    if (line === null) { const next = doc.nodeAt(after); if (next && next.isTextblock) line = after + 1; }
    if (line === null && late.some((x) => isImg(x.n))) return false;
    const tr = view.state.tr;
    for (const x of late) {
      const home = homeOf(doc, x.p);
      const p = tr.mapping.map(x.p);
      tr.delete(p, p + x.n.nodeSize);
      leaveHome(tr, home, null);
    }
    const inline = late.filter((x) => isImg(x.n) && x.n.isInline).map((x) => x.n);
    const blocks = late.filter((x) => !x.n.isInline).map((x) => x.n);
    const to = tr.mapping.map(after);
    if (blocks.length) { tr.insert(to, blocks); lineAfterIfLast(tr, to); }
    if (inline.length) tr.insert(tr.mapping.map(line), inline);
    const at = tr.mapping.map(pos);
    if (tr.doc.nodeAt(at) && tr.doc.nodeAt(at).type === node.type) tr.setSelection(NodeSelection.create(tr.doc, at));
    view.dispatch(joined(tr));
    return true;
  }
  // Objet lâché sur la page page0, à la hauteur want (depuis le haut du texte, facultative), et affiché en r :
  // { y (hauteur visée, écran, ou null), next (reporté à une page suivante) } s'il est plus loin, sinon null.
  function heldBack(r, page0, want) {
    if (!r.height) return null;
    const y = want === undefined ? null : toScreen(want);
    const page = frameAt(r.top).page;
    if (page > page0) return { y, next: true };
    return y !== null && page === page0 && r.top > y + 1.5 * lineHeight() ? { y, next: false } : null;
  }
  // Image déposée sur la page visée mais reportée à la suivante par le découpage (elle ne tenait pas) :
  // remontée à la dernière place de cette page où elle tient. Fondu dans l'étape du dépôt.
  // (want : hauteur visée, depuis le haut du texte.)
  function keepOnPage(page0, tries, want) {
    if (gesture || !paged()) return;
    const cur = selectedImage();
    if (!cur || !cur.dom || isFar(cur.dom) || isFixed(cur.a) || layerOf(cur.a) !== 'niveau') return;
    const r = cur.dom.getBoundingClientRect();
    const held = heldBack(r, page0, want);
    if (!held) return;
    if (overtake(cur.pos, cur.node, page0, held.y)) {
      placeTools();
      if (tries > 1) whenShown(() => keepOnPage(page0, tries - 1, want));
      return;
    }
    if (!held.next) return;
    const f = V().pageFrame(page0);
    const ct = toScreen(f.ct);
    const cb = toScreen(f.cb - f.foot) - SAFE;
    const H = boxHeight(cur.dom, r.height, moveOf(cur.a) === 'libre');
    const limit = cb - H;
    if (limit < ct + 1) return;
    const { pos, node, a } = cur;
    const tr = view.state.tr;
    let at;
    if (moveOf(a) === 'libre') {
      const want = { left: r.left, top: limit, width: r.width, height: r.height };
      const spot = withHidden(cur.dom, () => {
        let t = aimWithin(want.left, want.top, { w: r.width, h: r.height }, ct);
        // (Un autre objet est là et ne lui laisse pas la largeur : elle passerait sous lui, donc encore à la page
        // suivante. Elle va juste au-dessus de lui.)
        for (let i = 0; i < 6 && t && t.kind === 'line'; i++) {
          const up = blockedBy(t, r.width);
          if (up === null) break;
          t = up - 3 > ct ? aimWithin(want.left, up - 3, { w: r.width, h: r.height }, ct) : null;
        }
        return t;
      });
      if (!spot || (spot.kind !== 'line' && spot.kind !== 'gap')) return;
      const home = homeOf(view.state.doc, pos);
      tr.delete(pos, pos + node.nodeSize);
      leaveHome(tr, home, spot.kind === 'line' ? spot.pos : null);
      at = spot.kind === 'gap' ? anchorGap(tr, spot) : tr.mapping.map(spot.pos, -1);
      tr.insert(at, inlineNode(withStyle(a, '--dy', spot.dy > 0.5 ? Math.round(spot.dy) + 'px' : null), node.attrs.inner));
      tr.setSelection(NodeSelection.create(tr.doc, at));
      view.dispatch(joined(tr));
      settle(want);
    } else {
      const same = (t) => t && (t.pos === pos || t.pos === pos + node.nodeSize);
      let t = aimAbove(limit, r.left + 2);
      // (Déjà là, mais reportée quand même : une place plus haut.)
      if (same(t)) t = aimAbove(t.y - 2, r.left + 2);
      if (!t || t.y < ct - 1 || same(t)) return;
      tr.delete(pos, pos + node.nodeSize);
      const m = tr.mapping.map(t.pos, t.kind === 'block' ? -1 : 1);
      const block = blockNode(a, node.attrs.inner);
      at = t.kind === 'split' ? placeBlock(tr, m, block, justified(t.el)) : insertAt(tr, m, block);
      dropAutoLinesAround(tr);
      at = Math.min(at, tr.doc.content.size);
      if (isImg(tr.doc.nodeAt(at))) tr.setSelection(NodeSelection.create(tr.doc, at));
      view.dispatch(joined(tr));
    }
    keepFixed();
    placeTools();
    if (tries > 1) whenShown(() => keepOnPage(page0, tries - 1, want));
  }

  // ----- Taille à la souris : huit poignées -----

  const DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  const DIR_TITLES = { n: 'Hauteur', s: 'Hauteur', e: 'Largeur', w: 'Largeur' };
  const grips = DIRS.map((dir) => {
    const el = document.createElement('div');
    el.className = 'ft-rz ft-img-rz ft-rz-' + dir;
    el.dataset.dir = dir;
    el.title = DIR_TITLES[dir] || 'Taille (proportions gardées)';
    el.hidden = true;
    el.addEventListener('mousedown', (e) => startResize(dir, e));
    page.append(el);
    return el;
  });
  // Largeur qui vaut 100 % pour l'image (texte du paragraphe, de la page ou du bloc qui la contient).
  function basis(dom) {
    const k = zoom();
    const cs = getComputedStyle(dom);
    if (cs.position === 'absolute' && !dom.hasAttribute('data-pm-out')) {
      const op = dom.offsetParent || mount;
      return op.clientWidth * k;
    }
    const parent = dom.parentElement || mount;
    const pcs = getComputedStyle(parent);
    return Math.max(1, (parent.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight)) * k);
  }
  function startResize(dir, e) {
    if (e.button !== 0) return;
    let cur = selectedImage();
    if (!cur || !cur.dom) return;
    e.preventDefault();
    e.stopPropagation();
    // (Légende en cours d'écriture : enregistrée d'abord, sinon elle serait relue après le geste.)
    if (window.FTObjets && window.FTObjets.busy()) {
      const pos = cur.pos;
      leaveCaption();
      if (!selectedImage()) select(pos);
      cur = selectedImage();
      if (!cur || !cur.dom) return;
    }
    const dom = cur.dom;
    const img = dom.querySelector('img');
    if (!img) return;
    const r0 = dom.getBoundingClientRect();
    const i0 = img.getBoundingClientRect();
    // (Image devant ou derrière ramenée dans sa feuille : elle garde la place où elle est vue.)
    const wedge = V().wedgeOf(dom);
    const full = basis(dom);
    const k = zoom();
    const a = cur.a;
    // (Dans les pages : elle tient sur une page avec sa légende, comme le veut styles.css. Déjà réduite par cette
    // règle : ses proportions sont celles du fichier.)
    const cap = parseFloat(getComputedStyle(img).maxHeight);
    const own = !sv(a, '--ar') && img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
    const maxH = Number.isFinite(cap) ? Math.max(16, cap * k) : Infinity;
    const g = {
      kind: 'resize', pos: cur.pos, dom, img, dir, x0: e.clientX, y0: e.clientY, r0, i0, full, a,
      ratio: (i0.height >= maxH - 1 && own) || i0.width / Math.max(1, i0.height), maxH, w: r0.width, h: i0.height, raf: 0, last: e,
      extra: r0.width - i0.width, mx: pct(sv(a, '--mx')), x: parseFloat(sv(a, '--x')) || 0, y: (parseFloat(sv(a, '--y')) || 0) + wedge, k
    };
    // (Devant ou derrière le texte : ses bords ne sortent pas de la feuille.)
    if (moveOf(a) === 'libre' && layerOf(a) !== 'niveau') {
      const o = view.dom.getBoundingClientRect();
      const b = window.FTLayout.sheetBounds((r0.top + r0.height / 2 - o.top) / k, 0);
      if (b) {
        g.maxW = Math.max(i0.width, (dir.includes('w') ? r0.right - o.left - b.left * k : o.left + b.right * k - r0.left) - g.extra);
        g.maxH = Math.min(maxH, Math.max(i0.height, (dir.includes('n') ? r0.bottom - o.top - b.top * k : o.top + b.bottom * k - r0.top) - (r0.height - i0.height)));
      }
    }
    gesture = g;
    if (wedge) {
      V().unwedge(dom);
      view.domObserver.stop();
      dom.style.setProperty('--y', Math.round(g.y) + 'px');
      view.domObserver.start();
    }
    document.body.classList.add('ft-resizing', 'ft-img-gesture');
    document.body.dataset.rz = dir;
    hideBar();
    const onMove = (ev) => { g.last = ev; if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; resizeFrame(g); }); };
    const doc0 = view.state.doc;
    const off = window.FTObjets.onEscape(() => { onUp(); if (g.changed) window.FTObjets.giveUp(doc0); });
    const onUp = () => {
      off();
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mouseup', onUp, true);
      if (g.raf) { cancelAnimationFrame(g.raf); resizeFrame(g); }
      document.body.classList.remove('ft-resizing', 'ft-img-gesture');
      delete document.body.dataset.rz;
      gesture = null;
      endResize(g);
    };
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mouseup', onUp, true);
  }
  function resizeFrame(g) {
    const e = g.last;
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    const d = g.dir;
    let w = g.i0.width;
    let h = g.i0.height;
    if (d.includes('e')) w += dx;
    if (d.includes('w')) w -= dx;
    if (d.includes('s')) h += dy;
    if (d.includes('n')) h -= dy;
    // (Écartée du bord : elle va de sa place au bord opposé, sans dépasser la largeur du texte.)
    const wrap = g.a['data-wrap'];
    const gap = moveOf(g.a) === 'libre' && layerOf(g.a) === 'niveau' && g.mx !== null ? (g.mx / 100) * g.full : 0;
    const pulled = (wrap === 'gauche' && d.includes('w')) || (wrap === 'droite' && d.includes('e'));
    w = Math.max(16, Math.min(gap ? (pulled ? g.i0.width + gap : g.full - g.extra - gap) : g.full - g.extra, g.maxW || Infinity, w));
    h = Math.max(16, Math.min(g.maxH, h));
    const corner = d.length === 2;
    if (corner) { w = Math.max(16, Math.min(w, g.maxH * g.ratio)); h = w / g.ratio; }
    const k = g.k;
    // Largeur de l'image entière (légende de côté comprise), en % de la largeur de base.
    const p = Math.min(100, round1(((w + g.extra) / g.full) * 100));
    const dom = g.dom;
    view.domObserver.stop();
    dom.style.width = p + '%';
    if (!corner && (d === 'n' || d === 's' || d === 'e' || d === 'w')) {
      // Côté : seule cette dimension change (proportions choisies).
      const ar = w / h;
      dom.style.setProperty('--ar', String(Math.round(ar * 1000) / 1000));
    }
    // Le bord opposé ne bouge pas.
    let mx = gap;
    const lay = layerOf(g.a);
    const move = moveOf(g.a);
    if (move === 'libre' && lay === 'niveau') {
      if (pulled) {
        mx = Math.max(0, gap - (w - g.i0.width));
        dom.style.setProperty('--mx', round1((mx / g.full) * 100) + '%');
      }
    } else if (move === 'libre') {
      if (d.includes('w')) dom.style.setProperty('--x', Math.round(g.x - (w - g.i0.width) / k) + 'px');
      if (d.includes('n')) dom.style.setProperty('--y', Math.round(g.y - (h - g.i0.height) / k) + 'px');
    }
    view.domObserver.start();
    V().sizePlace(dom, { w: (w + g.extra) / k, h: (g.r0.height + h - g.i0.height) / k, gap: mx / k });
    g.changed = true;
    placeFrame(dom);
  }
  function endResize(g) {
    const node = view.state.doc.nodeAt(g.pos);
    if (!g.changed || !isImg(node)) { placeTools(); return; }
    const st = g.dom.style;
    let o = withStyle(g.a, 'width', st.width);
    for (const p of ['--ar', '--mx', '--x', '--y']) if (st.getPropertyValue(p)) o = withStyle(o, p, st.getPropertyValue(p).trim());
    if (o['data-align'] === 'centre' && moveOf(o) === 'libre' && layerOf(o) === 'niveau') {
      const w = widthOf(o) || 50;
      o = withStyle(o, '--mx', round1((100 - w) / 2) + '%');
    } else if (moveOf(o) === 'libre' && (g.dir.includes('w') || g.dir.includes('e'))) {
      // Bord tiré à la souris : l'image n'est plus centrée par le centrage.
      if (layerOf(o) !== 'niveau' || g.dir.includes(o['data-wrap'] === 'droite' ? 'e' : 'w')) o = put(o, 'data-align', o['data-align'] === 'centre' ? null : o['data-align']);
    }
    const tr = view.state.tr.setNodeMarkup(g.pos, null, { ...node.attrs, a: o });
    tr.setSelection(NodeSelection.create(tr.doc, g.pos));
    view.dispatch(step(tr));
    keepFixed();
    placeTools();
  }

  // ----- Barre de l'image -----

  const svg = (body) => `<svg class="thin" viewBox="0 0 16 16">${body}</svg>`;
  const ICONS = {
    ligne: svg('<path d="M1.5 2h13M1.5 14h13"/><rect class="fill" x="3.5" y="4.5" width="9" height="7"/>'),
    libre: svg('<rect class="fill" x="1.5" y="3.5" width="6.5" height="6"/><path d="M10 4h4.5M10 6.6h4.5M10 9.2h4.5M1.5 12h13M1.5 14.6h9"/>'),
    mouvant: svg('<rect class="fill" x="2" y="2" width="7" height="5.5"/><path d="M2 10.2h7M2 13h7M12.5 2.5v10.8M10.6 11.4l1.9 1.9 1.9-1.9"/>'),
    fixe: svg('<rect class="fill" x="4" y="5" width="8" height="6.5"/><path d="M1.5 2.5h13M1.5 14h13M8 1v3.5M6.2 1h3.6"/>'),
    gauche: svg('<path d="M1.5 2.5h13M1.5 13.5h13"/><rect class="fill" x="1.5" y="5" width="7" height="6"/>'),
    centre: svg('<path d="M1.5 2.5h13M1.5 13.5h13"/><rect class="fill" x="4.5" y="5" width="7" height="6"/>'),
    droite: svg('<path d="M1.5 2.5h13M1.5 13.5h13"/><rect class="fill" x="7.5" y="5" width="7" height="6"/>'),
    devant: svg('<path d="M1.5 4h13M1.5 8h13M1.5 12h13"/><rect class="solid" x="4.5" y="5" width="7" height="6"/>'),
    niveau: svg('<rect class="fill" x="1.5" y="4" width="6" height="6.5"/><path d="M1.5 1.8h13M9.5 4.5h5M9.5 7.2h5M9.5 10h5M1.5 13h13"/>'),
    derriere: svg('<rect class="fill" x="4" y="2.5" width="8" height="11"/><path d="M1.5 5h13M1.5 8h13M1.5 11h13"/>'),
    encadrage: svg('<rect x="1.8" y="1.5" width="12.4" height="13" rx="0.8"/><rect class="fill" x="4.2" y="3.8" width="7.6" height="5.4"/><path d="M4.6 11.6h6.8"/>'),
    graphique: svg('<path d="M2 2v12h12"/><path class="fill" d="M4.5 14V9h2.2v5zM8 14V5.5h2.2V14zM11.5 14v-4h2.2v4z"/>'),
    supprimer: svg('<path d="M2.5 4.2h11M6.2 4.2V2.5h3.6v1.7M4 4.2l.8 9.3h6.4l.8-9.3M6.6 6.6v4.6M9.4 6.6v4.6"/>')
  };
  const MOVES = [['ligne', 'Déplacement par ligne'], ['libre', 'Déplacement libre']];
  const ANCHORS = [['mouvant', 'Ancrage mouvant (suit le texte)'], ['fixe', 'Ancrage fixe (reste sur la page)']];
  const ALIGNS = [['gauche', 'Aligner à gauche'], ['centre', 'Centrer'], ['droite', 'Aligner à droite']];
  const LAYERS = [['devant', 'Devant le texte'], ['niveau', 'Au niveau du texte'], ['derriere', 'Derrière le texte']];
  const WIDTHS = [25, 50, 75, 100];

  // Groupes d'icônes : déplacement, ancrage, centrage, superposition.
  function groups(a) {
    const move = moveOf(a);
    const free = move === 'libre';
    const al = alignOf(a);
    return [
      MOVES.map(([v, t]) => ({ v, html: ICONS[v], title: t, on: move === v, action: () => setMove(v) })),
      ANCHORS.map(([v, t]) => ({ v, html: ICONS[v], title: t, on: (v === 'fixe') === isFixed(a), action: () => setAnchor(v === 'fixe') })),
      ALIGNS.map(([v, t]) => ({ v, html: ICONS[v], title: t, on: al === v, action: () => setAlign(v) })),
      LAYERS.map(([v, t]) => ({ v, html: ICONS[v], title: free ? t : t + ' (déplacement libre seulement)', on: free && layerOf(a) === v, disabled: !free, action: () => setLayer(v) }))
    ];
  }

  const bar = document.createElement('div');
  bar.id = 'image-tools';
  bar.className = 'ft-object-bar';
  bar.hidden = true;
  page.append(bar);
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  let barKey = '';
  function button(it) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = it.html;
    b.title = it.title;
    if (it.on) b.classList.add('on');
    if (it.disabled) b.disabled = true;
    if (it.id) b.dataset.act = it.id;
    else if (it.v) b.dataset.act = it.v;
    b.addEventListener('click', () => it.action(b));
    return b;
  }
  function buildBar(cur) {
    const parts = [];
    const sep = () => Object.assign(document.createElement('span'), { className: 'sep' });
    for (const g of groups(cur.a)) {
      if (parts.length) parts.push(sep());
      parts.push(...g.map(button));
    }
    parts.push(sep());
    parts.push(button({ id: 'encadrage', html: ICONS.encadrage, title: 'Encadrage : légende et cadre', on: !!(cur.a['data-caption'] || cur.a['data-frame']), action: (b) => togglePop(b) }));
    // Graphique : ses données et ses réglages (graphiques.js).
    if (cur.a['data-chart'] !== undefined && window.FTGraphiques) parts.push(button({ id: 'graphique', html: ICONS.graphique, title: 'Modifier le graphique (données, type, réglages)', action: () => { const el = view.nodeDOM(cur.pos); if (el) window.FTGraphiques.open(el); } }));
    parts.push(sep());
    parts.push(button({ id: 'supprimer', html: ICONS.supprimer, title: cur.a['data-diagram'] !== undefined ? 'Supprimer le schéma' : cur.a['data-chart'] !== undefined ? 'Supprimer le graphique' : "Supprimer l'image", action: remove }));
    bar.replaceChildren(...parts);
  }
  function hideBar() { bar.hidden = true; }
  function hideTools() {
    bar.hidden = true;
    for (const el of grips) el.hidden = true;
  }
  // Barre et poignées de l'image sélectionnée.
  function placeTools() {
    const cur = selectedImage();
    if (!cur || !cur.dom || !cur.dom.isConnected || gesture || app.classList.contains('reading-mode') || isFar(cur.dom)) { hideTools(); return; }
    const key = JSON.stringify(cur.a) + cur.node.type.name;
    if (key !== barKey || bar.hidden) { barKey = key; buildBar(cur); }
    bar.hidden = false;
    placeFrame(cur.dom);
  }
  // Barre et poignées autour d'un élément (l'image, ou son double pendant un geste).
  function placeFrame(el) {
    const p = page.getBoundingClientRect();
    const k = page.currentCSSZoom || 1;
    const r0 = el.getBoundingClientRect();
    const r = { top: (r0.top - p.top) / k, left: (r0.left - p.left) / k, width: r0.width / k, height: r0.height / k };
    const z = zoom() / k;
    const R = { top: r.top * z, left: r.left * z, width: r.width * z, height: r.height * z };
    if (!bar.hidden) {
      const top = R.top < 44 ? R.top + R.height + 8 : R.top - 40;
      bar.style.top = top + 'px';
      bar.style.left = Math.max(0, Math.min(page.clientWidth * z - bar.offsetWidth, R.left + R.width - bar.offsetWidth + 5)) + 'px';
    }
    const gk = grips[0] && grips[0].currentCSSZoom ? k / grips[0].currentCSSZoom : 1;
    const xs = { w: R.left, e: R.left + R.width, '': R.left + R.width / 2 };
    const ys = { n: R.top, s: R.top + R.height, '': R.top + R.height / 2 };
    for (const g of grips) {
      const d = g.dataset.dir;
      g.hidden = !!(gesture && gesture.kind === 'move');
      // (Les poignées gardent leur taille à tout zoom : zoom inverse de la page, styles.css ; leur place en tient compte.)
      g.style.left = xs[d.replace(/[ns]/, '')] * gk + 'px';
      g.style.top = ys[d.replace(/[ew]/, '')] * gk + 'px';
    }
  }

  // ----- Encadrage : légende et cadre (mini-menu) -----

  const pop = document.createElement('div');
  pop.id = 'image-frame-pop';
  pop.className = 'ft-pop';
  pop.hidden = true;
  document.body.append(pop);
  let popPos = null;
  const popOpen = () => !pop.hidden;
  const el = (tag, props = {}, children = []) => {
    const x = document.createElement(tag);
    Object.assign(x, props);
    for (const c of children) x.append(c);
    return x;
  };
  const CAP_PLACES = [['', 'Aucune'], ['haut', 'Dessus'], ['bas', 'Dessous'], ['gauche', 'Gauche'], ['droite', 'Droite']];
  // (« Schéma 1 » : compté avec les schémas, dans la table des schémas ; les autres, avec les figures.)
  const CAP_STYLES = [['', 'Figure 1'], ['schema', 'Schéma 1'], ['fig', 'Fig. 1'], ['num', '1.'], ['perso', 'Autre…'], ['aucun', 'Sans numéro']];
  const CAP_SIZES = [['0.75em', 'Très petite'], ['0.82em', 'Petite'], ['', 'Normale'], ['1em', 'Grande'], ['1.15em', 'Très grande']];
  const CAP_ALIGNS = [
    ['gauche', 'Aligner à gauche', 'M2 3.5h12M2 6.5h8M2 9.5h12M2 12.5h8'],
    ['', 'Centrer', 'M2 3.5h12M4 6.5h8M2 9.5h12M4 12.5h8'],
    ['droite', 'Aligner à droite', 'M2 3.5h12M6 6.5h8M2 9.5h12M6 12.5h8'],
    ['justifie', 'Justifier', 'M2 3.5h12M2 6.5h12M2 9.5h12M2 12.5h12']
  ];
  const FRAME_STYLES = [['', 'Aucun'], ['plein', 'Plein'], ['pointille', 'Pointillés'], ['tirets', 'Tirets'], ['double', 'Double']];
  const FRAME_WIDTHS = [['1px', 'Fin'], ['2px', 'Moyen'], ['4px', 'Épais']];
  const FRAME_PADDINGS = [['0px', 'Aucune'], ['6px', 'Petite'], ['14px', 'Grande']];
  const FRAME_CORNERS = [['', 'Droits'], ['8px', 'Arrondis']];
  // Coins du contour de la légende (--cap-r ; vide = légèrement arrondis).
  const CAP_CORNERS = [['0px', 'Droits'], ['', 'Légers'], ['8px', 'Arrondis'], ['1em', 'Très arrondis']];
  const COLORS = [['', 'Automatique'], ['#1f1f1f', 'Noir'], ['#6b6b6b', 'Gris'], ['#7b4a2a', 'Marron'], ['#c0392b', 'Rouge'],
    ['#e67e22', 'Orange'], ['#27ae60', 'Vert'], ['#2e86c1', 'Bleu'], ['#1f3a93', 'Bleu marine'], ['#8e44ad', 'Violet']];

  // Changement venu du mini-menu : sur l'image sélectionnée (le mini-menu reste ouvert).
  function popChange(fn) {
    const cur = selectedImage();
    if (!cur) return;
    change(cur.pos, fn);
    if (window.FTGeneres && window.FTGeneres.now) window.FTGeneres.now();
    buildPop();
  }
  function seg(list, current, apply, cls) {
    return el('div', { className: 'seg' + (cls ? ' ' + cls : '') }, list.map(([v, t, icon]) => {
      const b = el('button', { type: 'button', title: icon ? t : '' });
      if (icon) b.innerHTML = `<svg class="thin" viewBox="0 0 16 16"><path d="${icon}"/></svg>`;
      else b.textContent = t;
      if (current === v) b.classList.add('on');
      b.dataset.v = v;
      b.addEventListener('click', () => apply(v));
      return b;
    }));
  }
  function swatchRow(current, apply) {
    const now = (window.FTCouleurs && window.FTCouleurs.norm(current)) || '';
    const set = (v) => { if (v && window.FTCouleurs) window.FTCouleurs.add(v); apply(v); };
    const box = el('div', { className: 'frame-colors' }, COLORS.map(([v, t]) => {
      const b = el('button', { type: 'button', title: t, className: 'swatch' + (now === v ? ' on' : '') + (v ? '' : ' auto') });
      if (v) b.style.background = v;
      b.addEventListener('click', () => set(v));
      return b;
    }));
    const custom = el('input', { type: 'color', className: 'swatch-custom', title: 'Autre couleur', value: /^#[0-9a-f]{6}$/.test(now) ? now : '#888888' });
    custom.addEventListener('change', () => set(custom.value));
    box.append(custom);
    if (!window.FTCouleurs) return box;
    return el('div', { className: 'swatch-group' }, [box, window.FTCouleurs.row(set, { title: '' })]);
  }
  function check(text, on, apply) {
    const box = el('input', { type: 'checkbox', checked: !!on });
    box.addEventListener('change', () => apply(box.checked));
    return el('label', { className: 'pop-check' }, [box, ' ' + text]);
  }
  const title = (t) => el('div', { className: 'pop-title', textContent: t });
  function fontSelect(current, apply) {
    const s = el('select', { title: 'Police de la légende' });
    s.append(new Option('Police du texte', ''));
    document.querySelectorAll('#font-family optgroup').forEach((group) => {
      if (group.label === 'Polices Office') return;
      const g = el('optgroup', { label: group.label });
      group.querySelectorAll('option').forEach((o) => g.append(new Option(o.value, o.value)));
      s.append(g);
    });
    const value = (current || '').replace(/^["']|["'],?.*$/g, '').trim();
    s.value = [...s.options].some((o) => o.value === value) ? value : '';
    s.addEventListener('change', () => apply(s.value));
    return s;
  }

  // Légende : ajoutée, déplacée ou retirée (dans le contenu de l'image).
  function withCaption(node, a, where) {
    const box = document.createElement('span');
    box.innerHTML = node.attrs.inner;
    let cap = box.querySelector(':scope > .ft-caption');
    const img = box.querySelector(':scope > img');
    let o = a;
    if (!where) {
      if (cap) cap.remove();
      o = put(put(put(o, 'data-caption', null), 'data-num', null), 'data-caption-align', null);
      o = put(o, 'data-caption-box', null);
      return { a: o, inner: box.innerHTML };
    }
    if (!cap) {
      cap = document.createElement('span');
      cap.className = 'ft-caption';
      cap.setAttribute('contenteditable', 'true');
      if (!o['data-num'] && o['data-cap-style'] !== 'aucun') o = put(o, 'data-num', o['data-diagram'] !== undefined ? 'schema' : 'figure');
    }
    if (img) {
      if (where === 'haut' || where === 'gauche') img.before(cap);
      else img.after(cap);
    } else box.append(cap);
    o = put(o, 'data-caption', where);
    return { a: o, inner: box.innerHTML };
  }
  function setCaption(where) {
    const cur = selectedImage();
    if (!cur) return;
    const had = !!cur.a['data-caption'];
    const { a, inner } = withCaption(cur.node, cur.a, where);
    const tr = view.state.tr.setNodeMarkup(cur.pos, null, { ...cur.node.attrs, a, inner });
    tr.setSelection(NodeSelection.create(tr.doc, cur.pos));
    view.dispatch(step(tr));
    if (window.FTGeneres && window.FTGeneres.now) window.FTGeneres.now();
    placeTools();
    buildPop();
    // Nouvelle légende : le curseur y est posé quand le mini-menu se ferme (Terminé).
    if (where && !had) pendingCaption = true;
  }
  let pendingCaption = false;

  function buildPop() {
    const cur = selectedImage();
    if (!cur) { closePop(); return; }
    popPos = cur.pos;
    const a = cur.a;
    const where = a['data-caption'] || '';
    const capCol = [title('Légende'), seg(CAP_PLACES, where, (v) => setCaption(v))];
    if (where) {
      const style = a['data-cap-style'] || (a['data-num'] === 'schema' ? 'schema' : '');
      capCol.push(title('Numérotation'), seg(CAP_STYLES, style, (v) => popChange((o) => {
        let x = put(o, 'data-cap-style', v && v !== 'schema' ? v : null);
        if (v === 'aucun') x = put(x, 'data-num', null);
        else if (v === '') x = put(x, 'data-num', 'figure');
        else if (v === 'schema') x = put(x, 'data-num', 'schema');
        else if (!x['data-num']) x = put(x, 'data-num', x['data-diagram'] !== undefined ? 'schema' : 'figure');
        if (v === 'perso' && !x['data-cap-label']) x = put(x, 'data-cap-label', 'Illustration');
        return x;
      }), 'wrap'));
      if (style === 'perso') {
        const input = el('input', { type: 'text', className: 'pop-input', value: a['data-cap-label'] || '', placeholder: 'Illustration', maxLength: 40 });
        input.addEventListener('change', () => popChange((o) => put(o, 'data-cap-label', input.value.trim() || 'Illustration')));
        capCol.push(el('label', { className: 'pop-field' }, ['Mot avant le numéro ', input]));
      }
      if (style !== 'aucun') capCol.push(check('Numéroter par chapitre (Figure 2.1)', a['data-cap-chap'] !== undefined, (on) => popChange((o) => put(o, 'data-cap-chap', on ? '' : null))));
      capCol.push(title('Police'), el('div', { className: 'pop-row' }, [
        fontSelect(sv(a, '--cap-f'), (v) => popChange((o) => withStyle(o, '--cap-f', v ? `"${v}"` : ''))),
        (() => {
          const s = el('select', { title: 'Taille de la légende' });
          for (const [v, t] of CAP_SIZES) s.append(new Option(t, v));
          s.value = sv(a, '--cap-s') || '';
          s.addEventListener('change', () => popChange((o) => withStyle(o, '--cap-s', s.value)));
          return s;
        })()
      ]));
      const bold = a['data-cap-b'] !== undefined;
      const italic = a['data-cap-i'] !== '0';
      const tg = (txt, t, on, fn) => { const b = el('button', { type: 'button', title: t, innerHTML: txt }); if (on) b.classList.add('on'); b.addEventListener('click', fn); return b; };
      capCol.push(el('div', { className: 'pop-row' }, [
        el('div', { className: 'seg compact' }, [
          tg('<b>G</b>', 'Gras', bold, () => popChange((o) => put(o, 'data-cap-b', bold ? null : ''))),
          tg('<i>I</i>', 'Italique', italic, () => popChange((o) => put(o, 'data-cap-i', italic ? '0' : null)))
        ]),
        seg(CAP_ALIGNS, a['data-caption-align'] || '', (v) => popChange((o) => put(o, 'data-caption-align', v || null)), 'icons')
      ]));
      capCol.push(title('Couleur du texte'), swatchRow(sv(a, '--cap-c'), (v) => popChange((o) => withStyle(o, '--cap-c', v))));
      capCol.push(check('Fond et contour de la légende', a['data-caption-box'] !== undefined, (on) => popChange((o) => put(o, 'data-caption-box', on ? '1' : null))));
      if (a['data-caption-box'] !== undefined) {
        capCol.push(title('Couleur du contour'), swatchRow(sv(a, '--cap-bc'), (v) => popChange((o) => withStyle(o, '--cap-bc', v))));
        capCol.push(title('Fond de la légende'), swatchRow(sv(a, '--cap-bg'), (v) => popChange((o) => withStyle(o, '--cap-bg', v))));
        capCol.push(title('Coins de la légende'), seg(CAP_CORNERS, sv(a, '--cap-r'), (v) => popChange((o) => withStyle(o, '--cap-r', v)), 'wrap'));
      }
    }
    const frame = a['data-frame'] || '';
    const frameCol = [title('Cadre'), seg(FRAME_STYLES, frame, (v) => popChange((o) => {
      let x = put(o, 'data-frame', v || null);
      if (!v) x = styles(x, { '--fw': null, '--fc': null, '--fr': null, '--fp': null });
      if (!v) x = put(x, 'data-frame-all', null);
      return x;
    }), 'wrap')];
    if (frame) {
      const get = (p, d) => sv(a, p) || d;
      frameCol.push(
        title('Épaisseur'), seg(FRAME_WIDTHS, get('--fw', '1px'), (v) => popChange((o) => withStyle(o, '--fw', v === '1px' ? '' : v))),
        title('Couleur'), swatchRow(get('--fc', ''), (v) => popChange((o) => withStyle(o, '--fc', v))),
        title('Coins'), seg(FRAME_CORNERS, get('--fr', ''), (v) => popChange((o) => withStyle(o, '--fr', v))),
        title('Marge intérieure'), seg(FRAME_PADDINGS, get('--fp', '6px'), (v) => popChange((o) => withStyle(o, '--fp', v === '6px' ? '' : v)))
      );
      if (where) frameCol.push(check('Encadrer aussi la légende', a['data-frame-all'] !== undefined, (on) => popChange((o) => put(o, 'data-frame-all', on ? '' : null))));
    }
    frameCol.push(check('Ombre légère', a['data-shadow'] !== undefined, (on) => popChange((o) => put(o, 'data-shadow', on ? '1' : null))));
    const done = el('button', { type: 'button', className: 'primary pop-done', textContent: 'Terminé' });
    done.addEventListener('click', () => closePop(true));
    pop.replaceChildren(
      el('div', { className: 'pop-cols' }, [el('div', { className: 'pop-col' }, capCol), el('div', { className: 'pop-col' }, frameCol)]),
      el('div', { className: 'pop-foot' }, [done])
    );
    if (!pop.hidden) keepInView();
  }
  function keepInView() {
    const top = parseFloat(pop.style.top) || 0;
    pop.style.top = Math.max(8, Math.min(top, window.innerHeight - pop.offsetHeight - 8)) + 'px';
    const left = parseFloat(pop.style.left) || 0;
    pop.style.left = Math.max(8, Math.min(left, window.innerWidth - pop.offsetWidth - 8)) + 'px';
  }
  function openPop(at) {
    buildPop();
    if (!selectedImage()) return;
    pop.hidden = false;
    // À côté de l'image (à droite, sinon à gauche), pour la voir changer ; sinon sous le bouton.
    const cur = selectedImage();
    const img = cur && cur.dom ? cur.dom.getBoundingClientRect() : null;
    const w = pop.offsetWidth;
    if (img && img.right + 12 + w <= window.innerWidth - 8) { pop.style.left = img.right + 12 + 'px'; pop.style.top = img.top + 'px'; }
    else if (img && img.left - 12 - w >= 8) { pop.style.left = img.left - 12 - w + 'px'; pop.style.top = img.top + 'px'; }
    else if (img) { pop.style.left = window.innerWidth - w - 8 + 'px'; pop.style.top = Math.max(8, img.top) + 'px'; }
    else {
      const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, bottom: at.y };
      pop.style.left = r.left + 'px';
      pop.style.top = r.bottom + 6 + 'px';
    }
    keepInView();
  }
  function togglePop(b) { if (popOpen()) closePop(); else openPop(b); }
  function closePop(done) {
    if (pop.hidden) return;
    pop.hidden = true;
    popPos = null;
    if (pendingCaption) {
      pendingCaption = false;
      // (Nouvelle légende : prête à être écrite.)
      const cur = selectedImage();
      const cap = cur && cur.dom && cur.dom.querySelector('.ft-caption');
      if (done && cap && !cap.textContent) focusCaption(cap);
    }
  }
  function focusCaption(cap) {
    cap.focus();
    const r = document.createRange();
    r.selectNodeContents(cap);
    r.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }
  pop.addEventListener('mousedown', (e) => { if (!e.target.closest('label, select, input')) e.preventDefault(); });
  // Un clic ailleurs ferme le mini-menu (pas un clic dans la barre de l'image ni dans un menu).
  document.addEventListener('mousedown', (e) => {
    if (pop.hidden) return;
    if (e.target.closest && e.target.closest('#image-frame-pop, #image-tools, .context-menu, #context-submenu')) return;
    closePop();
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { closePop(); e.stopPropagation(); } }, true);

  // ----- Menu du clic droit -----

  function menuItems(dom, point) {
    const cur = selectedImage();
    if (!cur) return [];
    const a = cur.a;
    const [moves, anchors, aligns, layers] = groups(a);
    const strip = (list) => list.map(({ html, title: t, on, disabled, action }) => ({ html, title: t, on, disabled, action }));
    const items = [];
    if (a['data-diagram'] !== undefined && window.FTDiagram) {
      items.push({ text: 'Modifier le schéma…', action: () => window.FTDiagram.open(dom) }, { text: 'Style…', action: () => window.FTStyles.open('schemas', dom) }, '-');
    }
    if (a['data-chart'] !== undefined && window.FTGraphiques) items.push({ text: 'Modifier le graphique…', action: () => window.FTGraphiques.open(dom) }, '-');
    items.push({ label: 'Déplacement' }, { icons: strip(moves) }, { label: 'Ancrage' }, { icons: strip(anchors) }, { label: 'Centrage' }, { icons: strip(aligns) });
    if (moveOf(a) === 'libre') items.push({ label: 'Superposition' }, { icons: strip(layers) });
    const w = widthOf(a);
    items.push({ label: 'Largeur' }, { icons: WIDTHS.map((p) => ({ html: `${p} %`, title: `${p} % de la largeur du texte`, on: w !== null && Math.round(w) === p, action: () => setWidth(p) })) });
    if (sv(a, '--ar')) items.push({ text: "Proportions d'origine", action: resetRatio });
    items.push('-', { text: 'Encadrage…', action: () => openPop(point) });
    items.push('-', { text: a['data-diagram'] !== undefined ? 'Supprimer le schéma' : a['data-chart'] !== undefined ? 'Supprimer le graphique' : "Supprimer l'image", danger: true, action: remove });
    if (window.FTObjets) items.push('-', ...window.FTObjets.insertItems(point.x, point.y));
    return items;
  }

  // ----- Souris sur une image -----

  // Une image derrière le texte se sélectionne là où il n'y a pas de lettres par-dessus.
  function overText(x, y) {
    const r = document.caretRangeFromPoint(x, y);
    if (!r || r.startContainer.nodeType !== Node.TEXT_NODE) return false;
    const n = r.startContainer;
    for (const o of [r.startOffset - 1, r.startOffset]) {
      if (o < 0 || o >= n.length) continue;
      const c = document.createRange();
      c.setStart(n, o);
      c.setEnd(n, o + 1);
      if ([...c.getClientRects()].some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)) return true;
    }
    return false;
  }
  // Quitte la légende en cours d'écriture (enregistrée, ce qui peut redessiner l'image) avant de viser l'image.
  // (Sinon, la légende relue au premier changement remettrait le curseur là où il était resté.)
  function leaveCaption() {
    if (window.FTObjets && window.FTObjets.finishCaption) window.FTObjets.finishCaption();
    const f = document.activeElement;
    if (f && f.closest && f.closest('.ft-caption') && mount.contains(f)) view.focus();
  }
  function imageAt(e) {
    const t0 = e.target && e.target.isConnected ? e.target : document.elementFromPoint(e.clientX, e.clientY);
    const t = t0 && t0.nodeType === 1 ? t0 : t0 && t0.parentElement;
    let img = t && t.closest && t.closest('.ft-image');
    if (img && (!mount.contains(img) || img.classList.contains('ft-img-ghost'))) img = null;
    if (!img) {
      for (const o of mount.querySelectorAll('.ft-image[data-wrap="derriere"]')) {
        if (isFar(o)) continue;
        const r = o.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && !overText(e.clientX, e.clientY)) { img = o; break; }
      }
    }
    return img && posOfDom(img) !== null ? img : null;
  }
  // (Écoutés sur la fenêtre, avant les outils du texte.)
  // Clic droit sur une image : elle est sélectionnée tout de suite ; le moteur ne place pas le curseur
  // à côté au relâchement (le menu s'ouvre à l'appui ou au relâchement selon le système).
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 2 || !active || !mount.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.ft-caption')) return;
    if (!imageAt(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (window.FTSidebar && window.FTSidebar.hideMenu) window.FTSidebar.hideMenu();
    leaveCaption();
    const img = imageAt(e);
    const pos = img ? posOfDom(img) : null;
    if (pos !== null) select(pos);
  }, true);
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !active || e.target.closest('.ft-rz, #image-tools, #image-frame-pop')) return;
    if (!mount.contains(e.target) && !(e.target.closest && e.target.closest('#page'))) return;
    if (e.target.closest && e.target.closest('.ft-caption')) return; // écrire dans la légende
    if (!imageAt(e)) return;
    leaveCaption();
    const img = imageAt(e);
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    const pos = posOfDom(img);
    if (pos === null) return;
    view.focus();
    select(pos);
    const cur = selectedImage();
    if (!cur || !cur.dom) return;
    placeTools();
    startMove(cur, e);
  }, true);
  window.addEventListener('contextmenu', (e) => {
    if (!active || !mount.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.ft-caption')) return;
    if (!imageAt(e)) return;
    e.preventDefault();
    e.stopPropagation();
    leaveCaption();
    const img = imageAt(e);
    const pos = img ? posOfDom(img) : null;
    if (pos === null) return;
    select(pos);
    if (!selectedImage()) return;
    placeTools();
    window.FTSidebar.showMenu(e.clientX, e.clientY, menuItems(img, { x: e.clientX, y: e.clientY }));
  }, true);
  // Double-clic sur un schéma : il s'ouvre (moteur/objets.js) ; sur une image derrière le texte : sélection.
  window.addEventListener('dblclick', (e) => {
    if (!active || !mount.contains(e.target)) return;
    const t = e.target.closest && e.target.closest('.ft-image');
    if (t) return;
    const img = imageAt(e);
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    select(posOfDom(img));
  }, true);
  // Pas de glisser natif du navigateur sur une image.
  mount.addEventListener('dragstart', (e) => { if (e.target.closest && e.target.closest('.ft-image')) e.preventDefault(); }, true);

  // L'image sélectionnée change, le texte bouge : barre et poignées suivent.
  let raf = 0;
  const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!gesture) placeTools(); }); };
  M.onUpdate(() => {
    later();
    if (!selectedImage() && !pop.hidden && !(document.activeElement && inCaption(document.activeElement))) closePop();
    scheduleFix();
  });
  document.addEventListener('ft-paginated', later);
  window.addEventListener('resize', later);
  workspace.addEventListener('scroll', later, { passive: true });
  // (Image affichée après coup : sa taille est maintenant connue.)
  mount.addEventListener('load', () => { later(); scheduleFix(); }, true);

  // ----- Ancrage fixe : l'image reste à sa place sur la page -----
  // Après chaque changement du texte (et chaque découpage en pages), une image fixée qui n'est plus à sa
  // place est accrochée à la ligne qui se trouve maintenant à cette hauteur de sa page. Hors annulation : le
  // texte s'écoule autour de l'image, qui ne bouge pas.

  let fixTimer = 0;
  let fixing = false;
  const tries = new Map(); // clé d'image → { n, t, doc } (déplacements récents : pas de va-et-vient sans fin)
  // (Un long document sans image fixée n'est pas parcouru à chaque frappe : seul le passage changé l'est.)
  let scanDoc = null;
  let hasFixed = false;
  function noteDoc() {
    const doc = view.state.doc;
    if (doc === scanDoc) return;
    if (!hasFixed) {
      let from = 0;
      let to = doc.content.size;
      if (scanDoc) {
        const a = scanDoc.content.findDiffStart(doc.content);
        const b = scanDoc.content.findDiffEnd(doc.content);
        if (a === null) { scanDoc = doc; return; }
        from = a;
        to = Math.max(a, b ? b.b : to);
      }
      doc.nodesBetween(from, Math.min(to, doc.content.size), (n) => {
        if (hasFixed) return false;
        if (isImg(n)) { if (isFixed(bagOf(n))) hasFixed = true; return false; }
        return true;
      });
    }
    scanDoc = doc;
  }
  function scheduleFix() {
    noteDoc();
    if (!hasFixed) return;
    if (fixTimer || fixing) return;
    fixTimer = setTimeout(() => { fixTimer = 0; fixAll(); }, 120);
  }
  function fixedImages() {
    const out = [];
    view.state.doc.descendants((n, pos) => {
      if (isImg(n)) { if (isFixed(bagOf(n))) out.push({ pos, node: n }); return false; }
      return !n.isTextblock || n.childCount > 0;
    });
    return out;
  }
  function fixAll() {
    if (gesture || !active || fixing || mount.offsetParent === null) return;
    if (window.FTObjets && window.FTObjets.busy()) { scheduleFix(); return; }
    const list = fixedImages();
    if (!list.length) { hasFixed = false; return; }
    fixing = true;
    try {
      for (const it of list) {
        if (isLegacyFixed(bagOf(it.node))) convertLegacy(it);
        else fixOne(it);
      }
    } finally {
      fixing = false;
    }
  }
  // Première image qui suit le texte, écrite avant dom, là où dom doit être (haut y, écran) : { pos, dy } pour passer
  // avant elle, ou null.
  function inTheWay(dom, y) {
    const h = dom.getBoundingClientRect().height;
    for (const el of mount.querySelectorAll('.ft-image[data-wrap="gauche"], .ft-image[data-wrap="droite"]')) {
      if (!(el.compareDocumentPosition(dom) & Node.DOCUMENT_POSITION_FOLLOWING)) return null;
      if (isFar(el) || !el.pmViewDesc || el.dataset.anchor === 'page' || el.hasAttribute('data-pm-out') || el.parentElement.parentElement !== mount) continue;
      const r = el.getBoundingClientRect();
      const top = r.top - (parseFloat(getComputedStyle(el).marginTop) || 0) * zoom();
      if (r.height && r.bottom > y + 1 && r.top < y + h - 1) return { pos: el.pmViewDesc.posBefore, dy: Math.max(0, (y - top) / zoom()) };
    }
    return null;
  }
  function fixOne({ node }) {
    // (Position relue : un déplacement précédent a pu la changer.)
    let pos = null;
    view.state.doc.descendants((n, p) => { if (pos !== null) return false; if (n === node) { pos = p; return false; } return true; });
    if (pos === null) return;
    const a = bagOf(node);
    const pg = Math.max(0, (parseInt(a['data-page'], 10) || 1) - 1);
    const fy = parseFloat(sv(a, '--fy')) || 0;
    const f = V().pageFrame(pg);
    const want = f.ct + fy;           // haut voulu, px depuis le haut de la zone d'écriture
    const k = zoom();
    const mr = mount.getBoundingClientRect();
    const dom = view.nodeDOM(pos);
    const shown = dom && dom.nodeType === 1 && !isFar(dom) && dom.getBoundingClientRect().height > 0;
    let now = null;
    if (shown) now = (dom.getBoundingClientRect().top - mr.top) / k;
    else {
      now = layerOf(a) === 'niveau' && moveOf(a) === 'libre' ? V().objectTop(pos) : null;
      if (now === null) now = V().yOfPos(pos);
    }
    if (now === null) return;
    const id = (a['data-page'] || '') + ':' + fy + ':' + (node.attrs.inner || '').length;
    const tr0 = tries.get(id);
    const t = Date.now();
    // (Place que rien ne donne, prise par un autre objet : elle n'est plus cherchée tant que le texte ne change pas.)
    if (tr0 && tr0.n >= 4 && (t - tr0.t < 2000 || tr0.doc === view.state.doc)) return;
    const move = moveOf(a);
    const layer = layerOf(a);
    const there = Math.abs(now - want) <= 1.5;
    // (À sa place, mais accrochée bien plus haut : le vide au-dessus d'elle revient au texte, s'il y en a.)
    const above = parseFloat(sv(a, '--dy')) || 0;
    const hollow = there && layer === 'niveau' && move === 'libre' && above > 30;
    if (there && !hollow) { tries.delete(id); return; }
    // Devant ou derrière, affichée : seul l'écart change si sa ligne d'accroche est encore sur la bonne page.
    const tr = view.state.tr;
    let target = null;
    let dy = 0;
    if (shown) {
      const y = mr.top + want * k;
      const col = textColumn();
      if (move === 'ligne') {
        const t2 = bare(() => { view.domObserver.stop(); const was = dom.style.display; dom.style.display = 'none'; try { return aimLine(y + 1, col.left + 2); } finally { dom.style.display = was; view.domObserver.start(); } });
        if (t2) target = { pos: t2.pos, kind: t2.kind, el: t2.el };
      } else {
        const t2 = withHidden(dom, () => aimFree(col.left + 1, y, col.left + 1, y, null));
        if (t2 && t2.kind === 'line') { target = { pos: t2.pos, kind: 'inline' }; dy = t2.dy; }
        // (Déjà sur cette ligne : reste l'écart mesuré ; ou un objet qui suit le texte est à sa place et la pousse
        // sous lui, elle passe avant lui.)
        if (target && layer === 'niveau' && (target.pos === pos || target.pos === pos + node.nodeSize)) {
          const first = now - want > 12 ? inTheWay(dom, y) : null;
          if (first) { target.pos = first.pos; dy = first.dy; }
          else if (above + want - now >= -1.5 && now - want <= 12) dy = Math.max(0, above + want - now);
          else if (now - want <= 12) {
            // (Le haut de cette ligne est plus bas avec elle : la ligne d'avant.)
            const up = (now - want + 4) * k;
            const t3 = withHidden(dom, () => aimFree(col.left + 1, y - up, col.left + 1, y - up, null));
            if (t3 && t3.kind === 'line') { target.pos = t3.pos; dy = t3.dy + now - want + 4; }
          }
        }
      }
    } else {
      // (Le texte tel qu'il coule sans elle, comme à l'écran : la même place, affichée ou non.)
      const s = layer === 'niveau' && move === 'libre' ? V().spotAt(want, pos) : V().spotAt(want);
      if (s && (s.text || move === 'ligne')) { target = { pos: s.pos, kind: move === 'ligne' ? (s.text && s.pos > view.state.doc.resolve(s.pos).start() ? 'split' : 'block') : 'inline' }; dy = Math.max(0, want - s.top); }
    }
    // (Vide repris d'une ligne au moins, sinon elle reste où elle est.)
    if (!target || (hollow && (target.pos === pos || target.pos === pos + node.nodeSize || dy > above - 15))) return;
    const sel = view.state.selection;
    const wasSelected = sel instanceof NodeSelection && sel.from === pos;
    let at;
    if (move === 'ligne') {
      const block = blockNode(styles(a, { '--dy': null }), node.attrs.inner);
      if (target.kind !== 'split' && (target.pos === pos || target.pos === pos + node.nodeSize)) return;
      tr.delete(pos, pos + node.nodeSize);
      const m = tr.mapping.map(target.pos, -1);
      at = target.kind === 'split' ? placeBlock(tr, m, block, justified(target.el)) : insertAt(tr, m, block);
    } else {
      let o = a;
      if (layer === 'niveau') o = withStyle(o, '--dy', dy > 0.5 ? Math.round(dy) + 'px' : '');
      const same = target.pos === pos || target.pos === pos + node.nodeSize;
      if (same && layer === 'niveau') {
        if (JSON.stringify(o) === JSON.stringify(a)) return;
        tr.setNodeMarkup(pos, null, { ...node.attrs, a: o });
        at = pos;
      } else if (same) {
        // Devant ou derrière : même ligne, l'écart vertical suffit.
        const ny = Math.round((parseFloat(sv(a, '--y')) || 0) + (want - now));
        tr.setNodeMarkup(pos, null, { ...node.attrs, a: withStyle(a, '--y', ny + 'px') });
        at = pos;
      } else {
        tr.delete(pos, pos + node.nodeSize);
        at = tr.mapping.map(target.pos, -1);
        tr.insert(at, inlineNode(o, node.attrs.inner));
      }
    }
    if (wasSelected && isImg(tr.doc.nodeAt(at))) tr.setSelection(NodeSelection.create(tr.doc, at));
    // (Seuls les vrais changements comptent : rien à changer pour l'instant, elle est revue au prochain affichage.)
    const tried = { n: (tr0 && t - tr0.t < 2000 ? tr0.n : 0) + 1, t, doc: null };
    tries.set(id, tried);
    view.dispatch(attached(tr));
    tried.doc = view.state.doc;
    // Devant ou derrière, déplacée vers une autre ligne : l'écart est corrigé quand elle est affichée.
    if (layer !== 'niveau' && move === 'libre') {
      const d2 = view.nodeDOM(at);
      if (d2 && d2.nodeType === 1 && !isFar(d2)) {
        const r = d2.getBoundingClientRect();
        const dyy = (mr.top + want * k - r.top) / k;
        const fx = parseFloat(sv(a, '--fx'));
        const col = textColumn();
        const dxx = Number.isFinite(fx) ? (col.left + fx * k - r.left) / k : 0;
        if (Math.abs(dyy) > 0.5 || Math.abs(dxx) > 0.5) {
          const n2 = view.state.doc.nodeAt(at);
          const b2 = bagOf(n2);
          const o2 = styles(b2, { '--y': Math.round((parseFloat(sv(b2, '--y')) || 0) + dyy) + 'px', '--x': Math.round((parseFloat(sv(b2, '--x')) || 0) + dxx) + 'px' });
          const tr2 = view.state.tr.setNodeMarkup(at, null, { ...n2.attrs, a: o2 });
          if (wasSelected) tr2.setSelection(NodeSelection.create(tr2.doc, at));
          view.dispatch(attached(tr2));
          tried.doc = view.state.doc;
        }
      }
    }
  }
  // Image « fixée sur la page » des versions d'avant (placée par rapport au haut du texte) : sa page et sa place
  // dans la page sont relevées, puis elle reste à la même place à l'écran.
  function convertLegacy({ node }) {
    let pos = null;
    view.state.doc.descendants((n, p) => { if (pos !== null) return false; if (n === node) { pos = p; return false; } return true; });
    if (pos === null) return;
    const dom = view.nodeDOM(pos);
    if (!dom || dom.nodeType !== 1 || isFar(dom) || !dom.getBoundingClientRect().height) return;
    const r0 = dom.getBoundingClientRect();
    const spot = pageSpot(dom, r0);
    if (!spot) return;
    const sel = view.state.selection;
    const wasSelected = sel instanceof NodeSelection && sel.from === pos;
    let o = put(bagOf(node), 'data-page', spot.page + 1);
    o = styles(o, { '--fx': Math.round(spot.fx) + 'px', '--fy': Math.round(spot.fy) + 'px', '--x': '0px', '--y': '0px' });
    const tr = view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, a: o });
    if (wasSelected) tr.setSelection(NodeSelection.create(tr.doc, pos));
    view.dispatch(tr.setMeta('addToHistory', false).setMeta(FIX, true));
    const d2 = view.nodeDOM(pos);
    if (!d2 || d2.nodeType !== 1) return;
    const r1 = d2.getBoundingClientRect();
    const k = zoom();
    const n2 = view.state.doc.nodeAt(pos);
    const o2 = styles(bagOf(n2), { '--x': Math.round((r0.left - r1.left) / k) + 'px', '--y': Math.round((r0.top - r1.top) / k) + 'px' });
    const tr2 = view.state.tr.setNodeMarkup(pos, null, { ...n2.attrs, a: o2 });
    if (wasSelected) tr2.setSelection(NodeSelection.create(tr2.doc, pos));
    view.dispatch(tr2.setMeta('addToHistory', false).setMeta(FIX, true));
  }
  function withHidden(dom, fn) {
    return bare(() => {
      view.domObserver.stop();
      const was = dom.style.display;
      // (Sa ligne « seule » garde sa hauteur : le texte qui suit ne remonte pas pendant la mesure.)
      const home = dom.parentElement && dom.parentElement.matches('p[' + AUTO + '="' + SEULE + '"]') ? dom.parentElement : null;
      const mh = home ? home.style.minHeight : '';
      if (home) home.style.minHeight = home.getBoundingClientRect().height / zoom() + 'px';
      // (Affiché sur une autre page que sa ligne : la place gardée pour lui aussi.)
      const place = V() && V().placeOf ? V().placeOf(dom) : null;
      const ps = place ? place.getAttribute('style') : '';
      // (Près de la fin du document : la feuille garde sa hauteur, sinon la vue remonterait et la place visée
      // tomberait sur une autre ligne.)
      const sheet = document.getElementById('page');
      const sheetMin = sheet.style.minHeight;
      const box = getComputedStyle(sheet);
      const inner = box.boxSizing === 'border-box' ? 0 : [box.paddingTop, box.paddingBottom, box.borderTopWidth, box.borderBottomWidth].reduce((n, x) => n + (parseFloat(x) || 0), 0);
      sheet.style.minHeight = sheet.offsetHeight - inner + 'px';
      dom.style.display = 'none';
      if (place) place.style.setProperty('display', 'none', 'important');
      try { return fn(); } finally {
        dom.style.display = was;
        if (place) place.setAttribute('style', ps);
        sheet.style.minHeight = sheetMin;
        if (home) { home.style.minHeight = mh; if (!home.getAttribute('style')) home.removeAttribute('style'); }
        view.domObserver.start();
      }
    });
  }

  // ----- Anciens documents et collages : images des versions d'avant -----
  // Les images libres sont toujours accrochées dans un paragraphe ; « position rigide » devient le
  // déplacement par ligne ; « texte mouvant » le déplacement libre ; « mouvement fixe » est retiré.

  function migrate(box) {
    const imgs = box.querySelectorAll('span.ft-image');
    if (!imgs.length) return;
    const doc = box.ownerDocument;
    const isText = (el) => !!el && el.nodeType === 1 && /^(P|H[1-6])$/.test(el.tagName) && !el.closest('.ft-caption, .ft-toc, .ft-lof, .ft-index, .ft-cover');
    const isBlock = (el) => el.nodeType === 1 && (/^(P|H[1-6]|DIV|UL|OL|LI|TABLE|TBODY|THEAD|TFOOT|TR|TD|TH|BLOCKQUOTE|PRE|HR|FIGURE)$/.test(el.tagName) || (el.classList.contains('ft-image') && !el.getAttribute('data-wrap')));
    for (const im of imgs) {
      if (im.closest('[contenteditable="false"]:not(.ft-image)') || im.closest('.ft-bio, .ft-cover')) continue;
      const w = im.getAttribute('data-wrap') || '';
      // « Mouvement fixe » / « position rigide » des versions 1.6–2.4 : retirés.
      if (im.hasAttribute('data-pos')) im.removeAttribute('data-pos');
      if (!w) {
        // Par ligne : centrage à gauche, au centre ou à droite (l'ancienne marge choisie à la souris, au plus près).
        if (im.getAttribute('data-align') === 'libre') {
          const ml = parseFloat(im.style.getPropertyValue('--ml')) || 0;
          const width = parseFloat(im.style.width) || 50;
          const opts = [['gauche', 0], ['', (100 - width) / 2], ['droite', 100 - width]];
          opts.sort((x, y) => Math.abs(x[1] - ml) - Math.abs(y[1] - ml));
          if (opts[0][0]) im.setAttribute('data-align', opts[0][0]);
          else im.removeAttribute('data-align');
          im.style.removeProperty('--ml');
        }
        continue;
      }
      if (!LOOSE.test(w)) continue;
      // Écarts en px des versions d'avant : gardés (--mx en px reste valable).
      let parent = im.parentElement;
      if (isText(parent)) continue;
      // Dans une ligne de liste ou une case de tableau, au milieu ou au début de son texte (enregistré sans
      // paragraphe) : ce texte et l'image sont un seul paragraphe. (Séparés, la ligne s'ouvrait en deux.)
      while (parent !== box && !isBlock(parent)) parent = parent.parentElement;
      if (/^(LI|TD|TH)$/.test(parent.tagName)) {
        let from = im;
        while (from.parentNode !== parent) from = from.parentNode;
        while (from.previousSibling && !isBlock(from.previousSibling)) from = from.previousSibling;
        if (!from.previousSibling) {
          const p = doc.createElement('p');
          p.setAttribute('data-pm-bare', '');
          from.before(p);
          while (p.nextSibling && !isBlock(p.nextSibling)) p.append(p.nextSibling);
          continue;
        }
      }
      // Libre posée entre deux blocs : accrochée au début du paragraphe qui suit (ou à la fin du précédent).
      let next = im.nextElementSibling;
      while (next && next.classList.contains('ft-image')) next = next.nextElementSibling;
      if (isText(next)) {
        next.prepend(im);
        // Paragraphe coupé autour de l'image : les deux morceaux sont recollés (l'image reste à la coupure).
        const head = next.previousElementSibling;
        if (head && next.hasAttribute('data-suite') && head.hasAttribute('data-coupe') && head.tagName === next.tagName) {
          head.append(...next.childNodes);
          if (!next.hasAttribute('data-coupe')) {
            head.removeAttribute('data-coupe');
            head.style.removeProperty('text-align-last');
            if (!head.getAttribute('style')) head.removeAttribute('style');
          }
          next.remove();
        }
        continue;
      }
      let prev = im.previousElementSibling;
      while (prev && prev.classList.contains('ft-image')) prev = prev.previousElementSibling;
      if (isText(prev)) { prev.append(im); continue; }
      const p = doc.createElement('p');
      im.replaceWith(p);
      p.append(im);
    }
    // Paragraphes coupés autour d'un tableau ou d'un encadré : inchangés ; autour d'une image libre déplacée
    // dans le paragraphe qui suit : recollés (le moteur recolle les morceaux côte à côte).
  }
  window.FTSchema.onPrepare(migrate);

  // ----- Tableaux, encadrés, blocs de code : déplacés comme les images (2.5.22) -----
  // Saisis par leur poignée (moteur/objets.js). Par ligne (sans data-wrap) : entre deux blocs, ou entre deux
  // lignes d'un paragraphe (coupé en deux morceaux qui se recollent quand l'objet s'en va) ; un tableau trop
  // long pour le bas de la page s'y coupe, comme dans Word. Libre (data-wrap gauche / droite) : au début de la
  // ligne du haut visé, le texte passe à côté ; remonté s'il ne tient pas en bas de sa page ; sous la fin du
  // texte, des lignes vides jusque-là. Pendant le geste, le texte ne bouge pas : l'objet reste pâli à sa place,
  // un double suit la souris et, par ligne, un trait montre où il ira. Une seule étape d'annulation.
  // (Devant ou derrière le texte, fixé, dans des colonnes : layout.js, comme avant.)
  const BOXES = 'table.ft-table, blockquote.ft-callout, pre.ft-code';
  let boxMove = null;
  const boxGhost = document.createElement('div');
  boxGhost.className = 'ft-box-ghost';
  const boxInner = document.createElement('div');
  boxGhost.append(boxInner);

  function boxOf(dom) {
    if (!active || !dom || dom.nodeType !== 1 || !dom.matches(BOXES) || dom.parentNode !== mount || mount.hasAttribute('data-cols')) return null;
    const w = dom.dataset.wrap || '';
    if ((w && !/^(gauche|droite)$/.test(w)) || dom.dataset.pos === 'fixe') return null;
    const pos = posOfDom(dom);
    if (pos === null) return null;
    const node = view.state.doc.nodeAt(pos);
    if (!isBoxNode(node) || view.state.doc.resolve(pos).depth !== 0) return null;
    return { pos, node, a: bagOf(node), dom, move: w ? 'libre' : 'ligne', quote: dom.classList.contains('ft-quote') };
  }

  // Double de l'objet : copie dont l'apparence est recopiée (hors de la zone d'écriture, ses styles ne
  // s'appliquent plus). Très grand objet : un simple cadre de sa taille.
  const LOOK = ['display', 'box-sizing', 'width', 'height', 'table-layout', 'border-collapse', 'border-spacing',
    'border-top-width', 'border-top-style', 'border-top-color', 'border-right-width', 'border-right-style', 'border-right-color',
    'border-bottom-width', 'border-bottom-style', 'border-bottom-color', 'border-left-width', 'border-left-style', 'border-left-color',
    'border-radius', 'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height',
    'text-align', 'vertical-align', 'white-space', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'margin-top', 'margin-bottom', 'text-decoration-line', 'text-indent', 'overflow-wrap'];
  function buildBoxGhost(dom) {
    boxInner.textContent = '';
    const k = zoom();
    const pk = page.currentCSSZoom || 1;
    boxInner.style.zoom = String(k / pk);
    const all = dom.getElementsByTagName('*');
    if (all.length > 1500) {
      const r = dom.getBoundingClientRect();
      const box = document.createElement('div');
      box.className = 'ft-box-ghost-plain';
      box.style.width = r.width / k + 'px';
      box.style.height = r.height / k + 'px';
      boxInner.append(box);
      return;
    }
    const copy = dom.cloneNode(true);
    const from = [dom, ...all];
    const to = [copy, ...copy.getElementsByTagName('*')];
    for (let i = 0; i < from.length; i++) {
      const cs = getComputedStyle(from[i]);
      const st = to[i].style;
      for (const p of LOOK) st.setProperty(p, cs.getPropertyValue(p));
      // (Coupé entre deux pages : le double est d'un seul tenant, sans le blanc de la coupure.)
      if (from[i].firstElementChild && from[i].querySelector('.ft-pg-gap')) { st.height = 'auto'; st.clipPath = 'none'; }
    }
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
    copy.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable'));
    // (Intercalaires de pages et en-têtes répétés : pas dans le double.)
    copy.querySelectorAll('.ft-pg-gap').forEach((x) => x.remove());
    copy.style.margin = '0';
    copy.style.float = 'none';
    copy.style.position = 'static';
    boxInner.append(copy);
  }
  function placeBoxGhost(x, y) {
    const pr = page.getBoundingClientRect();
    const pk = page.currentCSSZoom || 1;
    boxGhost.style.left = (x - pr.left) / pk + 'px';
    boxGhost.style.top = (y - pr.top) / pk + 'px';
    if (boxGhost.parentNode !== page) page.append(boxGhost);
  }

  // Saisie par la poignée : faux si l'objet n'est pas déplacé ici.
  function moveBox(dom, e) {
    const cur = boxOf(dom);
    if (!cur) return false;
    const r0 = dom.getBoundingClientRect();
    const cs = getComputedStyle(dom);
    const k = zoom();
    // (Hauteur sans les blancs des coupures de page : un tableau coupé entre deux pages n'est pas plus haut.)
    let gaps = 0;
    for (const x of dom.querySelectorAll('.ft-pg-gap')) {
      if (window.FTDecoupage.isPlace(x) || x.parentElement.closest('.ft-pg-gap')) continue;
      const r = x.getBoundingClientRect();
      gaps += x.tagName === 'SPAN' ? r.bottom - window.FTDecoupage.cutTop(x) : r.height;
    }
    boxMove = {
      ...cur, r0, x0: e.clientX, y0: e.clientY, gx: e.clientX - r0.left, gy: e.clientY - r0.top, w: r0.width, h: r0.height - gaps,
      H: r0.height - gaps + (marginsOf(dom, cs).mt + marginsOf(dom, cs).mb) * k,
      started: false, last: e, raf: 0, target: null, scroll: 0
    };
    if (window.FTObjets) window.FTObjets.selectObject(dom);
    const g = boxMove;
    g.off = window.FTObjets.onEscape(() => { g.stop = true; onBoxUp(); });
    window.addEventListener('mousemove', onBoxMove, true);
    window.addEventListener('mouseup', onBoxUp, true);
    return true;
  }
  function onBoxMove(e) {
    const g = boxMove;
    if (!g) return;
    g.last = e;
    if (!g.started) {
      if (Math.abs(e.clientX - g.x0) < 4 && Math.abs(e.clientY - g.y0) < 4) return;
      g.started = true;
      document.body.classList.add('ft-dragging', 'ft-box-gesture');
      buildBoxGhost(g.dom);
      hidden = g.pos;
      setDecos();
      if (mark.parentNode !== page) page.append(mark);
    }
    if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; boxFrame(g); });
  }
  function boxScroll(g, e) {
    const r = workspace.getBoundingClientRect();
    const edge = 40;
    let d = 0;
    if (e.clientY < r.top + edge) d = -Math.ceil((r.top + edge - e.clientY) / 3);
    else if (e.clientY > r.bottom - edge) d = Math.ceil((e.clientY - (r.bottom - edge)) / 3);
    if (!d) { if (g.scroll) { clearInterval(g.scroll); g.scroll = 0; } return; }
    g.scrollSpeed = d;
    if (!g.scroll) g.scroll = setInterval(() => {
      workspace.scrollTop += g.scrollSpeed;
      if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; boxFrame(g); });
    }, 16);
  }
  // Par ligne : place visée ramenée au premier niveau du texte (pas dans une liste, un encadré…).
  function topTarget(t, y) {
    if (!t) return null;
    const doc = view.state.doc;
    const $p = doc.resolve(Math.min(t.pos, doc.content.size));
    if (t.kind === 'split' ? $p.depth === 1 : $p.depth === 0) return t;
    const top = $p.before(1);
    const el = view.nodeDOM(top);
    if (!el || el.nodeType !== 1) return null;
    const r = el.getBoundingClientRect();
    const up = y < r.top + r.height / 2;
    return { pos: up ? top : top + doc.nodeAt(top).nodeSize, kind: 'block', y: up ? r.top : r.bottom };
  }
  const sameBox = (g, t) => !t || (t.kind === 'block' && (t.pos === g.pos || t.pos === g.pos + g.node.nodeSize));
  function boxFrame(g) {
    if (boxMove !== g) return;
    const e = g.last;
    boxScroll(g, e);
    const x = e.clientX - g.gx;
    const y = e.clientY - g.gy;
    if (g.move === 'ligne') {
      let t = aimLine(e.clientY, e.clientX, true);
      if (t && t.kind === 'fill') t.y = Math.max(y, t.y - g.gy);
      t = topTarget(t, e.clientY);
      // (Interface avancée : un objet qui tient sur une page n'est pas coupé en bas de celle visée ; il
      // remonte à la dernière place de cette page où il tient, comme une image. Plus long qu'une page : il se
      // coupe là, comme dans Word. Une citation est du texte : posée là où on la vise, elle continue sur la
      // page suivante comme un paragraphe — remontée, elle retombait à sa place ou plus haut que visé.)
      if (t && paged() && !g.quote) {
        const f = frameAt(t.y);
        if (g.H <= f.cb - f.ct) {
          const t2 = fitLine(g, { ...t, x: e.clientX });
          if (t2 !== t) t = topTarget(t2, t2.y + 1);
        }
      }
      g.target = t;
      placeBoxGhost(x, y);
      if (sameBox(g, t)) mark.hidden = true;
      else {
        const pr = page.getBoundingClientRect();
        const pk = page.currentCSSZoom || 1;
        const col = textColumn();
        mark.style.left = (col.left - pr.left) / pk + 'px';
        mark.style.width = col.width / pk + 'px';
        mark.style.top = (t.y - pr.top) / pk - 1 + 'px';
        mark.hidden = false;
      }
      return;
    }
    // Libre : le double suit la souris (remonté s'il ne tient pas en bas de sa page ; plus haut qu'une page,
    // il va où il est visé et se coupe là).
    const f = paged() ? frameAt(y) : null;
    const top = f && g.H > f.cb - f.ct ? y : fitTop(y, g.H);
    // (Un tableau peut avancer dans les marges.)
    const left = g.node.type.name === 'table' ? x : fitLeft(x, g.w);
    placeBoxGhost(left, top);
    g.target = { left, top, width: g.w, height: g.h };
  }
  function onBoxUp() {
    const g = boxMove;
    window.removeEventListener('mousemove', onBoxMove, true);
    window.removeEventListener('mouseup', onBoxUp, true);
    if (!g) return;
    g.off();
    if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; if (g.started && !g.stop) boxFrame(g); }
    if (g.stop) g.target = null; // (Échap : l'objet reste où il était.)
    if (g.scroll) clearInterval(g.scroll);
    boxMove = null;
    document.body.classList.remove('ft-dragging', 'ft-box-gesture');
    if (!g.started) return;
    hidden = null;
    if (boxGhost.parentNode) boxGhost.remove();
    boxInner.textContent = '';
    mark.hidden = true;
    setDecos();
    if (g.target) dropBox(g, g.target);
    else selectBox(g.pos);
  }
  function selectBox(pos) {
    const n = view.state.doc.nodeAt(pos);
    if (!isBoxNode(n)) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    view.focus();
  }

  // Libre : attributs à la place visée (côté, écart avec le bord). Un tableau qui déborde sur la marge
  // déborde de l'autre côté s'il change de côté.
  function besideAttrs(a, spot) {
    let o = put(a, 'data-wrap', spot.side);
    o = put(o, 'data-align', null);
    // (Bas de page laissé blanc : rien à côté de lui, le bloc suivant passe dessous — data-seul, styles.css.)
    o = put(o, 'data-seul', spot.kind === 'gap' ? true : null);
    o = styles(o, { '--mx': spot.mx ? spot.mx + '%' : null, '--x': null, '--y': null, '--ml': null });
    if (spot.out !== undefined) {
      // Tableau posé là où il est visé : son bord extérieur dans la marge de son côté (avancée en cm, sans
      // écart), sinon à l'écart visé ; plus large que le texte (bord intérieur dans l'autre marge), il garde
      // le débord.
      const outer = spot.side === 'gauche' ? '--dg' : '--dd';
      if (spot.out > 1) {
        o = styles(o, { '--mx': null, [outer]: round1(spot.out / zoom() / CM) + 'cm', [outer === '--dg' ? '--dd' : '--dg']: null });
        o = put(o, 'data-deborde', 'oui');
      } else {
        o = styles(o, { '--dg': null, '--dd': null });
        o = put(o, 'data-deborde', (widthOf(o) || 0) > 100 ? 'oui' : null);
      }
    } else if (a['data-deborde'] !== undefined && a['data-wrap'] !== spot.side) {
      const was = a['data-wrap'] === 'droite' ? sv(a, '--dd') : sv(a, '--dg');
      o = styles(o, { '--dg': spot.side === 'gauche' ? was : null, '--dd': spot.side === 'droite' ? was : null });
    }
    return o;
  }
  // Tableau à côté du texte : avancée de son bord extérieur au-delà du texte, à la place visée (px écran).
  const CM = 96 / 2.54;
  // (Un autre objet déjà là, du même côté : il se range contre lui, sans avancer dans la marge.)
  function outerOut(node, spot, left, width) {
    if (node.type.name !== 'table') return undefined;
    if (spot.next) return 0;
    const col = textColumn();
    return spot.side === 'gauche' ? col.left - left : left + width - col.right;
  }
  // Libre : l'objet posé dans tr à la place spot (mesurée sans lui). Renvoie sa position et la hauteur visée
  // (sous la fin du texte), ou null.
  function placeBeside(tr, g, node, spot) {
    const box = node.type.create({ ...node.attrs, a: besideAttrs(bagOf(node), spot) }, node.content, node.marks);
    if (spot.kind === 'end') {
      // Sous la fin du texte : des lignes vides jusqu'à la hauteur visée ; l'objet avant la dernière.
      const at = fillTo(tr, spot) - 1;
      tr.insert(at, box);
      return { at, fill: spot.top };
    }
    if (spot.kind === 'gap') {
      const at = tr.mapping.map(spot.pos);
      tr.insert(at, box);
      return { at };
    }
    const m = tr.mapping.map(spot.pos, -1);
    const $m = tr.doc.resolve(m);
    if ($m.depth > 1) return { at: insertAt(tr, $m.before(1), box) };
    return { at: placeBlock(tr, m, box, justified(spot.tb)) };
  }
  function dropBox(g, t) {
    const doc = view.state.doc;
    const node = doc.nodeAt(g.pos);
    if (!isBoxNode(node)) return;
    const tr = view.state.tr;
    let at;
    let fill = null;
    let page0 = null;
    let want = null;
    if (g.move === 'ligne') {
      if (sameBox(g, t)) { selectBox(g.pos); return; }
      tr.delete(g.pos, g.pos + node.nodeSize);
      if (t.kind === 'fill') {
        let end = fillTo(tr, { y: t.y }) - 1;
        tr.delete(end, end + 2);
        end = Math.min(end, tr.doc.content.size);
        at = insertAt(tr, end, node);
        fill = t.y;
      } else {
        const mapped = tr.mapping.map(t.pos, t.kind === 'block' ? -1 : 1);
        at = t.kind === 'split' ? placeBlock(tr, mapped, node, justified(t.el)) : insertAt(tr, mapped, node);
      }
      dropAutoLinesAround(tr);
      at = Math.min(at, tr.doc.content.size);
      lineAfterIfLast(tr, at);
    } else {
      const spot = withHidden(g.dom, () => aimFree(t.left, t.top, t.left + 2, t.top + 2, { w: t.width, h: t.height, top: true }, t.at));
      if (!spot) { selectBox(g.pos); return; }
      if (paged()) page0 = frameAt(t.top).page;
      if (spot.kind !== 'end') want = { left: t.left, top: (t.top - mount.getBoundingClientRect().top) / zoom() };
      tr.delete(g.pos, g.pos + node.nodeSize);
      const p = placeBeside(tr, g, node, { ...spot, out: outerOut(node, spot, t.left, t.width) });
      at = p.at;
      if (p.fill !== undefined) fill = p.fill;
      dropAutoLinesAround(tr);
      at = Math.min(at, tr.doc.content.size);
      lineAfterIfLast(tr, at);
    }
    if (isBoxNode(tr.doc.nodeAt(at))) tr.setSelection(NodeSelection.create(tr.doc, at));
    view.dispatch(step(tr));
    if (fill !== null) at = fixFill(at, fill);
    view.focus();
    const later = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
    const keep = () => { if (page0 !== null) keepBoxOnPage(page0, 3, want ? want.top : undefined); };
    later(() => { if (want && settleBox(want)) later(keep); else keep(); if (want) later(() => later(tuckIn)); });
  }
  // Tableau posé dans la marge et rangé contre un autre objet (le texte a coulé autrement) : il n'avance plus dans la
  // marge, il passerait sur cet objet.
  function tuckIn() {
    const sel = view.state.selection;
    if (boxMove || !(sel instanceof NodeSelection) || sel.node.type.name !== 'table') return;
    const a = bagOf(sel.node);
    const dom = view.nodeDOM(sel.from);
    const outer = a['data-wrap'] === 'gauche' ? '--dg' : a['data-wrap'] === 'droite' ? '--dd' : null;
    if (!outer || !(parseFloat(sv(a, outer)) > 0) || !dom || isFar(dom)) return;
    const r = dom.getBoundingClientRect();
    const over = (el) => {
      if (el === dom || dom.contains(el) || isFar(el)) return false;
      const q = el.getBoundingClientRect();
      return q.height > 0 && Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1;
    };
    if (![...mount.querySelectorAll(`[data-wrap="${a['data-wrap']}"]`)].some(over)) return;
    const o = put(styles(a, { [outer]: null }), 'data-deborde', (widthOf(a) || 0) > 100 ? 'oui' : null);
    const tr = view.state.tr.setNodeMarkup(sel.from, null, { ...sel.node.attrs, a: o });
    view.dispatch(joined(tr.setSelection(NodeSelection.create(tr.doc, sel.from))));
  }
  // Tableau, encadré libre affiché loin de la hauteur visée (le texte a coulé autrement une fois l'objet parti de sa
  // place d'avant) : visé une seconde fois, sur le texte tel qu'il est maintenant. want : bord gauche (écran) et haut
  // (depuis le haut du texte). Renvoie true si l'objet a changé de place.
  function settleBox(want) {
    const sel = view.state.selection;
    if (boxMove || !(sel instanceof NodeSelection) || !isBoxNode(sel.node)) return false;
    const pos = sel.from;
    const node = sel.node;
    const dom = view.nodeDOM(pos);
    if (!dom || dom.nodeType !== 1 || isFar(dom) || dom.hasAttribute('data-pm-out') || !/^(gauche|droite)$/.test(bagOf(node)['data-wrap'] || '')) return false;
    const r = dom.getBoundingClientRect();
    const y = mount.getBoundingClientRect().top + want.top * zoom();
    if (!r.height || Math.abs(r.top - y) <= 1.5 * lineHeight()) return false;
    if (paged() && frameAt(r.top).page !== frameAt(y).page) return false;
    const spot = withHidden(dom, () => aimFree(want.left, y, want.left + 2, y + 2, { w: r.width, h: r.height, top: true }));
    if (!spot || (spot.kind !== 'line' && spot.kind !== 'gap')) return false;
    // (Déjà là : la hauteur visée est prise par un autre objet, ou tombe entre deux lignes.)
    if (spot.pos >= pos && spot.pos <= pos + node.nodeSize + 1) return false;
    const tr = view.state.tr;
    tr.delete(pos, pos + node.nodeSize);
    let at = placeBeside(tr, null, node, { ...spot, out: outerOut(node, spot, want.left, r.width) }).at;
    dropAutoLinesAround(tr);
    at = Math.min(at, tr.doc.content.size);
    if (isBoxNode(tr.doc.nodeAt(at))) tr.setSelection(NodeSelection.create(tr.doc, at));
    view.dispatch(joined(tr));
    return true;
  }
  // Libre : objet déposé sur la page visée mais reporté à la suivante (il ne tenait pas) : remonté à la
  // dernière place de cette page où il tient. Fondu dans l'étape du dépôt.
  function keepBoxOnPage(page0, tries, want) {
    if (boxMove || !paged()) return;
    const sel = view.state.selection;
    if (!(sel instanceof NodeSelection) || !isBoxNode(sel.node)) return;
    const pos = sel.from;
    const node = sel.node;
    const dom = view.nodeDOM(pos);
    if (!dom || dom.nodeType !== 1 || isFar(dom) || !/^(gauche|droite)$/.test(bagOf(node)['data-wrap'] || '')) return;
    const r = dom.getBoundingClientRect();
    const held = heldBack(r, page0, want);
    if (!held) return;
    if (overtake(pos, node, page0, held.y)) {
      if (tries > 1) requestAnimationFrame(() => requestAnimationFrame(() => keepBoxOnPage(page0, tries - 1, want)));
      return;
    }
    if (!held.next) return;
    const f = V().pageFrame(page0);
    const ct = toScreen(f.ct);
    const own = marginsOf(dom);
    const H = r.height + (own.mt + own.mb) * zoom();
    const limit = toScreen(f.cb - f.foot) - SAFE - H;
    if (limit < ct + 1) return;
    const spot = withHidden(dom, () => aimWithin(r.left, limit, { w: r.width, h: r.height, top: true }, ct));
    if (!spot || (spot.kind !== 'line' && spot.kind !== 'gap')) return;
    const tr = view.state.tr;
    tr.delete(pos, pos + node.nodeSize);
    let at = placeBeside(tr, null, node, spot).at;
    dropAutoLinesAround(tr);
    at = Math.min(at, tr.doc.content.size);
    if (isBoxNode(tr.doc.nodeAt(at))) tr.setSelection(NodeSelection.create(tr.doc, at));
    view.dispatch(joined(tr));
    if (tries > 1) requestAnimationFrame(() => requestAnimationFrame(() => keepBoxOnPage(page0, tries - 1, want)));
  }

  // ----- Mise en route -----

  let active = false;
  window.FTImages = {
    insert,
    menuItems,
    // Tableau, encadré, bloc de code saisi par sa poignée (moteur/objets.js) : faux s'il n'est pas déplacé ici.
    moveBox,
    placeTools,
    hideTools,
    active: () => active,
    selected: selectedImage,
    // Pour les autres modules : l'élément est-il une image gérée ici ?
    owns: (elm) => active && !!elm && elm.nodeType === 1 && elm.classList.contains('ft-image') && mount.contains(elm),
    openFraming: (at) => openPop(at || { x: 200, y: 200 }),
    closeFraming: () => closePop(true),
    // Pour le banc d'essai.
    _: { frameAt, state: () => ({ gesture: gesture && gesture.kind, fixing, list: fixedImages().length }), setMove, setAnchor, setAlign, setLayer, setWidth, setCaption, popChange, moveOf, layerOf, alignOf, isFixed, fixAll, aimFree, aimLine, bare },
    start() {
      active = true;
      // Ancrage fixe : vérifié après chaque nouvel affichage du texte (ouverture, découpage en pages).
      if (V() && V().onSettled) V().onSettled(scheduleFix);
    }
  };
})();
