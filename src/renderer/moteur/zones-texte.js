// Zones de texte (2.6.8) : cadres de texte posés n'importe où sur la page, comme dans Word. Le bouton
// « Zone de texte » fait tracer le cadre à la souris (un simple clic : cadre de taille ordinaire) ; on écrit
// aussitôt dedans. La zone se déplace en la prenant par son bord, se redimensionne par ses poignées, et suit
// les réglages de position et d'habillage des autres objets (layout.js) : devant le texte par défaut, au niveau
// du texte (le texte l'entoure), derrière, ou fixée sur la page.
// Dans le texte enregistré : <blockquote class="ft-callout ft-textbox" data-wrap="devant" style="width: …%;
// --x: …; --y: …"> et ses paragraphes. Contour et fond (fenêtre « Contour et fond ») :
//   data-contour  « aucun », « moyen », « epais » (fin sans l'attribut) ; --zt-c : couleur du contour ;
//   --zt-f        couleur du fond (« transparent » : sans fond ; couleur de la page sans la propriété) ;
//   data-coins="ronds", data-marge « etroite » / « large », data-ombre.
(function () {
  const M = () => window.FTMoteur;
  const O = () => window.FTObjets;
  const L = () => window.FTLayout;
  // (Zone d'écriture du moteur : posée au démarrage, après ce fichier.)
  const zone = () => (M() && M().view ? M().view.dom : document.getElementById('editor'));
  const page = document.getElementById('page');
  const workspace = document.getElementById('workspace');
  const app = document.getElementById('app');
  const CM = 96 / 2.54;
  // Cadre posé d'un simple clic (cm) ; plus petit cadre tracé.
  const DEFAULT = { w: 6, h: 2 };
  const MIN = 1;
  const BOXES = ':scope > blockquote.ft-textbox:not([data-pm-far])';

  const el = (tag, props, kids) => {
    const e = Object.assign(document.createElement(tag), props || {});
    if (kids) e.append(...kids);
    return e;
  };
  const zoom = () => zone().currentCSSZoom || 1;
  const isBox = (x) => !!x && x.nodeType === 1 && x.matches('blockquote.ft-textbox');
  // Feuilles de la page (interface avancée) ou la page (interface note), à l'écran.
  function sheets() {
    const list = page.classList.contains('paged') ? [...page.querySelectorAll('#pg-sheets > .pg-sheet')] : [page];
    return list.map((s) => s.getBoundingClientRect()).filter((r) => r.width && r.height);
  }
  const sheetAt = (x, y) => sheets().find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) || null;

  // ----- Tracer une zone -----

  let draw = null;
  const hint = 'Tracer la zone de texte sur la page (Échap : annuler)';

  function start() {
    if (draw) return stop();
    if (page.hidden || app.classList.contains('reading-mode') || !O() || !L()) return;
    closePop();
    const cover = el('div', { id: 'ft-tb-draw', title: hint });
    const tip = el('div', { className: 'ft-tb-draw-tip', textContent: hint });
    const rect = el('div', { className: 'ft-tb-draw-rect', hidden: true });
    cover.append(tip, rect);
    document.body.append(cover);
    draw = { cover, rect, from: null, sheet: null };
    place();
    cover.addEventListener('wheel', (e) => workspace.scrollBy({ top: e.deltaY, left: e.deltaX }), { passive: true });
    cover.addEventListener('mousedown', down);
    cover.addEventListener('contextmenu', (e) => { e.preventDefault(); stop(); });
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', place);
    document.getElementById('textbox-btn')?.classList.add('active');
  }
  function stop() {
    if (!draw) return;
    draw.cover.remove();
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('resize', place);
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    draw = null;
    document.getElementById('textbox-btn')?.classList.remove('active');
  }
  // Le voile couvre la zone du document (les barres d'outils restent utilisables).
  function place() {
    if (!draw) return;
    const r = workspace.getBoundingClientRect();
    Object.assign(draw.cover.style, { left: r.left + 'px', top: r.top + 'px', width: workspace.clientWidth + 'px', height: workspace.clientHeight + 'px' });
  }
  function key(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  }
  function down(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const sheet = sheetAt(e.clientX, e.clientY);
    if (!sheet) return stop();
    draw.from = { x: e.clientX, y: e.clientY };
    draw.sheet = sheet;
    draw.last = { x: e.clientX, y: e.clientY };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }
  // Rectangle tracé, gardé dans la feuille où il a commencé.
  function drawn() {
    const s = draw.sheet;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const x0 = clamp(draw.from.x, s.left, s.right);
    const y0 = clamp(draw.from.y, s.top, s.bottom);
    const x1 = clamp(draw.last.x, s.left, s.right);
    const y1 = clamp(draw.last.y, s.top, s.bottom);
    return { left: Math.min(x0, x1), top: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) };
  }
  function move(e) {
    draw.last = { x: e.clientX, y: e.clientY };
    const r = drawn();
    const c = draw.cover.getBoundingClientRect();
    draw.rect.hidden = false;
    Object.assign(draw.rect.style, { left: r.left - c.left + 'px', top: r.top - c.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }
  function up(e) {
    draw.last = { x: e.clientX, y: e.clientY };
    const r = drawn();
    stop();
    create(r);
  }

  // ----- Créer la zone -----

  // r : rectangle à l'écran (largeur et hauteur nulles : cadre ordinaire, son coin en haut à gauche en r).
  function create(r) {
    const o = O();
    const l = L();
    if (!o || !l || page.hidden) return;
    const k = zoom();
    const clicked = r.width < 8 && r.height < 8;
    const w = clicked ? DEFAULT.w * CM * k : Math.max(r.width, MIN * CM * k);
    const h = clicked ? DEFAULT.h * CM * k : r.height;
    const box = el('blockquote', { className: 'ft-callout ft-textbox' });
    box.dataset.wrap = 'devant';
    box.style.width = Math.round((w / k / zone().clientWidth) * 1000) / 10 + '%';
    if (h >= 0.6 * CM * k) box.style.minHeight = Math.round(h / k) + 'px';
    const p = el('p', null, [document.createElement('br')]);
    box.append(p);
    // Posée d'abord près du bloc affiché à cette hauteur ; placeFree la rattache ensuite au bon bloc.
    let near = null;
    for (const b of zone().children) {
      if (b.hasAttribute('data-pm-far') || b.classList.contains('ft-footnotes') || (b.dataset.wrap === 'devant' || b.dataset.wrap === 'derriere')) continue;
      if (!near) near = b;
      if (b.getBoundingClientRect().top <= r.top) near = b;
      else break;
    }
    o.checkpoint();
    if (near) near.before(box);
    else {
      const notes = zone().querySelector(':scope > .ft-footnotes');
      if (notes) notes.before(box);
      else zone().append(box);
    }
    const ed = zone().getBoundingClientRect();
    l.placeFree(box, r.left - ed.left, r.top - ed.top);
    o.placeCaret(p, false);
    o.changed();
  }

  // Clic droit « Insérer > Zone de texte » : cadre ordinaire à l'endroit cliqué.
  function insertAt(x, y) {
    const s = sheetAt(x, y) || sheets()[0];
    if (!s) return;
    create({ left: Math.max(s.left, Math.min(x, s.right)), top: Math.max(s.top, Math.min(y, s.bottom)), width: 0, height: 0 });
  }

  // ----- Déplacer par le bord -----
  // Une bande posée sur le bord survolé porte le curseur de déplacement (comme la bande des bords des
  // tableaux, layout.js) ; elle passe sous les poignées de taille.

  const OUT = 4;
  const IN = 5;
  const edge = el('div', { className: 'ft-tb-edge', hidden: true, title: 'Glisser pour déplacer' });
  document.body.append(edge);
  let hit = null;

  function hitAt(x, y) {
    if (app.classList.contains('reading-mode')) return null;
    for (const g of page.querySelectorAll(':scope > .ft-rz:not([hidden])')) {
      const r = g.getBoundingClientRect();
      if (r.width && x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3) return null;
    }
    const list = [...zone().querySelectorAll(BOXES)];
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i].getBoundingClientRect();
      if (x < r.left - OUT || x > r.right + OUT || y < r.top - OUT || y > r.bottom + OUT) continue;
      const d = { w: x - r.left, e: r.right - x, n: y - r.top, s: r.bottom - y };
      const side = Object.keys(d).reduce((a, b) => (Math.abs(d[a]) <= Math.abs(d[b]) ? a : b));
      if (d[side] > IN) return null;
      return { box: list[i], side };
    }
    return null;
  }
  function placeEdge(h) {
    hit = h;
    edge.hidden = !h;
    if (!h) return;
    const r = h.box.getBoundingClientRect();
    const t = OUT + IN;
    const band = {
      n: [r.left - OUT, r.top - OUT, r.width + 2 * OUT, t],
      s: [r.left - OUT, r.bottom - IN, r.width + 2 * OUT, t],
      w: [r.left - OUT, r.top - OUT, t, r.height + 2 * OUT],
      e: [r.right - IN, r.top - OUT, t, r.height + 2 * OUT]
    }[h.side];
    Object.assign(edge.style, { left: band[0] + 'px', top: band[1] + 'px', width: band[2] + 'px', height: band[3] + 'px' });
  }
  page.addEventListener('mousemove', (e) => { if (!e.buttons && !draw) placeEdge(hitAt(e.clientX, e.clientY)); });
  edge.addEventListener('mousemove', (e) => { if (!e.buttons) placeEdge(hitAt(e.clientX, e.clientY)); });
  edge.addEventListener('mouseleave', (e) => { if (!e.buttons && !page.contains(e.relatedTarget)) placeEdge(null); });
  workspace.addEventListener('scroll', () => { if (hit) placeEdge(null); }, { passive: true });
  edge.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !hit) return;
    e.preventDefault();
    const box = hit.box;
    placeEdge(null);
    if (box.isConnected) O().dragObject(box, e);
  });
  edge.addEventListener('contextmenu', (e) => {
    const box = hit && hit.box;
    placeEdge(null);
    if (!box || !box.isConnected) return;
    e.preventDefault();
    // Menu de l'objet, comme un clic droit sur la zone.
    box.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
  });

  // ----- Contour et fond -----

  const CONTOURS = [['aucun', 'Aucun'], ['', 'Fin'], ['moyen', 'Moyen'], ['epais', 'Épais']];
  const LINES = [['', 'Couleur du texte'], ['#1f1f1f', 'Noir'], ['#6b6b6b', 'Gris'], ['#7b4a2a', 'Marron'], ['#c0392b', 'Rouge'],
    ['#e67e22', 'Orange'], ['#27ae60', 'Vert'], ['#2e86c1', 'Bleu'], ['#1f3a93', 'Bleu marine'], ['#8e44ad', 'Violet']];
  const FILLS = [['', 'Couleur de la page'], ['transparent', 'Sans fond'], ['#f2f2f2', 'Gris clair'], ['#fff3c4', 'Jaune pâle'],
    ['#e2effa', 'Bleu pâle'], ['#e2f3e5', 'Vert pâle'], ['#fbe3df', 'Rose pâle'], ['#ece4f5', 'Mauve pâle'], ['#1f1f1f', 'Noir']];
  const CORNERS = [['', 'Droits'], ['ronds', 'Arrondis']];
  const MARGINS = [['etroite', 'Étroite'], ['', 'Normale'], ['large', 'Large']];

  const pop = el('div', { id: 'textbox-pop', className: 'ft-pop', hidden: true });
  document.body.append(pop);
  pop.addEventListener('mousedown', (e) => { if (!e.target.closest('input, select')) e.preventDefault(); });
  let popEl = null;

  const styleBox = document.createElement('span');
  function styleGet(a, prop) {
    styleBox.setAttribute('style', a.style || '');
    return styleBox.style.getPropertyValue(prop).trim();
  }
  function styleSet(a, prop, value) {
    styleBox.setAttribute('style', a.style || '');
    if (value) styleBox.style.setProperty(prop, value);
    else styleBox.style.removeProperty(prop);
    const out = { ...a };
    const s = styleBox.getAttribute('style');
    if (s) out.style = s;
    else delete out.style;
    return out;
  }
  function attrSet(a, name, value) {
    const out = { ...a };
    if (value === null || value === undefined || value === '') delete out[name];
    else out[name] = String(value);
    return out;
  }

  // Zone de la fenêtre, dans le modèle : { pos, node } (null si elle n'est plus affichée).
  function target() {
    const view = M() && M().view;
    const pos = view && popEl ? O().posOf(popEl) : null;
    if (pos === null || pos === undefined) return null;
    const node = view.state.doc.nodeAt(pos);
    return node && node.type.name === 'blockquote' && String(node.attrs.a.class || '').split(/\s+/).includes('ft-textbox') ? { pos, node, view } : null;
  }
  function change(fn) {
    const t = target();
    if (!t) return closePop();
    const { view, pos, node } = t;
    const a = fn({ ...node.attrs.a });
    const wasNode = view.state.selection instanceof PM.state.NodeSelection && view.state.selection.from === pos;
    const tr = view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, a });
    if (wasNode) tr.setSelection(PM.state.NodeSelection.create(tr.doc, pos));
    view.dispatch(tr);
    popEl = view.nodeDOM(pos);
    build();
  }

  function seg(list, current, apply) {
    return el('div', { className: 'seg' }, list.map(([v, t]) => {
      const b = el('button', { type: 'button', textContent: t });
      if (current === v) b.classList.add('on');
      b.addEventListener('click', () => apply(v));
      return b;
    }));
  }
  function swatches(list, current, apply) {
    const C = window.FTCouleurs;
    const now = current === 'transparent' ? current : (C ? C.norm(current) : current) || '';
    const set = (v) => { if (v && v !== 'transparent' && C) C.add(v); apply(v); };
    const box = el('div', { className: 'frame-colors' }, list.map(([v, t]) => {
      const b = el('button', { type: 'button', title: t, className: 'swatch' + (now === v ? ' on' : '') + (v ? '' : ' auto') + (v === 'transparent' ? ' none' : '') });
      if (v && v !== 'transparent') b.style.background = v;
      b.addEventListener('click', () => set(v));
      return b;
    }));
    const custom = el('input', { type: 'color', className: 'swatch-custom', title: 'Autre couleur', value: /^#[0-9a-f]{6}$/.test(now) ? now : '#888888' });
    custom.addEventListener('change', () => set(custom.value));
    box.append(custom);
    return C ? el('div', { className: 'swatch-group' }, [box, C.row(set, { title: '' })]) : box;
  }
  const title = (t) => el('div', { className: 'pop-title', textContent: t });
  function check(text, on, apply) {
    const c = el('input', { type: 'checkbox', checked: !!on });
    c.addEventListener('change', () => apply(c.checked));
    return el('label', { className: 'pop-check' }, [c, ' ' + text]);
  }

  function build() {
    const t = target();
    if (!t) return closePop();
    const a = t.node.attrs.a;
    const contour = a['data-contour'] || '';
    const parts = [
      title('Contour'),
      seg(CONTOURS, contour, (v) => change((o) => attrSet(o, 'data-contour', v)))
    ];
    if (contour !== 'aucun') parts.push(title('Couleur du contour'), swatches(LINES, styleGet(a, '--zt-c'), (v) => change((o) => styleSet(o, '--zt-c', v))));
    parts.push(
      title('Fond'), swatches(FILLS, styleGet(a, '--zt-f'), (v) => change((o) => styleSet(o, '--zt-f', v))),
      title('Coins'), seg(CORNERS, a['data-coins'] || '', (v) => change((o) => attrSet(o, 'data-coins', v))),
      title('Marge intérieure'), seg(MARGINS, a['data-marge'] || '', (v) => change((o) => attrSet(o, 'data-marge', v))),
      check('Ombre légère', a['data-ombre'] !== undefined, (on) => change((o) => attrSet(o, 'data-ombre', on ? '1' : null)))
    );
    const done = el('button', { type: 'button', className: 'primary pop-done', textContent: 'Terminé' });
    done.addEventListener('click', closePop);
    pop.replaceChildren(...parts, el('div', { className: 'pop-foot' }, [done]));
    if (!pop.hidden) keepInView();
  }
  function keepInView() {
    pop.style.top = Math.max(8, Math.min(parseFloat(pop.style.top) || 0, window.innerHeight - pop.offsetHeight - 8)) + 'px';
    pop.style.left = Math.max(8, Math.min(parseFloat(pop.style.left) || 0, window.innerWidth - pop.offsetWidth - 8)) + 'px';
  }

  // Fenêtre « Contour et fond » d'une zone, à côté d'elle (at : bouton ou point du clic droit).
  function openPop(box, at) {
    popEl = box;
    build();
    if (!target()) return;
    pop.hidden = false;
    const r = box.getBoundingClientRect();
    const w = pop.offsetWidth;
    if (r.right + 12 + w <= window.innerWidth - 8) { pop.style.left = r.right + 12 + 'px'; pop.style.top = r.top + 'px'; }
    else if (r.left - 12 - w >= 8) { pop.style.left = r.left - 12 - w + 'px'; pop.style.top = r.top + 'px'; }
    else {
      const p = at instanceof Element ? at.getBoundingClientRect() : at ? { left: at.x, bottom: at.y } : { left: r.left, bottom: r.bottom };
      pop.style.left = p.left + 'px';
      pop.style.top = p.bottom + 6 + 'px';
    }
    keepInView();
  }
  function closePop() {
    pop.hidden = true;
    popEl = null;
  }
  window.addEventListener('mousedown', (e) => {
    if (pop.hidden || pop.contains(e.target) || e.target.closest('#object-tools, .ft-rz, .ft-menu, .ctx-menu')) return;
    if (popEl && popEl.contains(e.target)) return;
    closePop();
  }, true);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); closePop(); } }, true);

  // ----- Bouton -----

  const btn = document.getElementById('textbox-btn');
  if (btn) {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', start);
  }

  window.FTZonesTexte = { start, stop, create, insertAt, openPop, closePop, isBox, drawing: () => !!draw };
})();
