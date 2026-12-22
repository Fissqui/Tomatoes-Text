// Mode avancé du nouveau moteur : découpage du texte en pages, par le calcul.
// Chaque bloc du haut est mesuré une fois, tel qu'il s'affiche sans pages (sa hauteur, ses marges, et
// les endroits où il peut être coupé : début de chaque ligne de texte, de chaque ligne de tableau, de
// chaque bloc qu'il contient). Le découpage se fait ensuite sur ces nombres, sans toucher à l'affichage :
// il ne coûte presque rien, même sur des centaines de pages, et il est refait en entier à chaque
// modification. Les coupures ne sont dessinées que dans les blocs affichés (moteur/visibles.js) :
//   - avant un bloc du haut : une marge en haut du bloc ;
//   - au milieu d'un paragraphe : un intercalaire (.ft-pg-gap) au début de la ligne qui passe à la page
//     suivante, de toute la largeur (il occupe sa propre ligne, la justification ne change pas) ;
//   - entre deux lignes de tableau : une ligne intercalaire, puis la copie de la ligne d'en-tête si
//     elle se répète ;
//   - avant un bloc contenu dans un autre (élément de liste, paragraphe d'un encadré…) : un intercalaire.
(function () {
  const EPS = 0.5;
  // Débord toléré sur la marge du bas d'une page tournée, pour un bloc qui y garde la largeur de la page (px).
  const HANG = 30;

  const isGap = (n) => n.nodeType === 1 && n.classList.contains('ft-pg-gap');
  // Place d'un objet passé à la page suivante (visibles.js) : pas une coupure.
  const isPlace = (n) => n.classList.contains('ft-pg-fl');
  const OUT = 'data-pm-out';
  // Image à côté du texte (habillage « carré »).
  const BESIDE = '.ft-image[data-wrap="gauche"], .ft-image[data-wrap="droite"]';
  // Objets qui ne suivent pas le texte : habillage « carré », devant ou derrière le texte.
  const isLoose = (el) => ['gauche', 'droite', 'devant', 'derriere'].includes(el.dataset && el.dataset.wrap);
  const INLINE = new Set(['SPAN', 'B', 'I', 'U', 'S', 'EM', 'STRONG', 'A', 'SUB', 'SUP', 'FONT', 'MARK', 'CODE', 'SMALL', 'BIG', 'Q', 'ABBR', 'STRIKE', 'DEL', 'INS', 'LABEL', 'KBD', 'VAR', 'CITE', 'BR', 'IMG']);
  const ATOM_BLOCK = new Set(['TABLE', 'HR', 'IMG', 'FIGURE', 'PRE', 'SVG', 'VIDEO', 'CANVAS', 'IFRAME']);
  const CONTAINER = new Set(['UL', 'OL', 'LI', 'BLOCKQUOTE', 'DL', 'SECTION', 'ARTICLE', 'ASIDE', 'NAV', 'HEADER', 'FOOTER', 'MAIN', 'DIV']);

  function isBlock(el) {
    if (INLINE.has(el.tagName) && !el.classList.contains('ft-cols') && !el.classList.contains('ft-image')) return false;
    const d = getComputedStyle(el).display;
    return !d.startsWith('inline') && d !== 'contents' && d !== 'none';
  }
  const isAtom = (el) => (ATOM_BLOCK.has(el.tagName) && !el.classList.contains('ft-code')) || el.classList.contains('ft-math') || el.classList.contains('ft-cols') ||
    el.classList.contains('ft-image') || el.classList.contains('ft-cover') || el.getAttribute('contenteditable') === 'false';
  const flowKids = (el) => [...el.children].filter((c) => !isGap(c) && !isLoose(c) && isBlock(c) && !/^(absolute|fixed)$/.test(getComputedStyle(c).position));

  // Retour à la ligne ajouté par le moteur après une coupure de page restée en fin de texte (le texte vient de
  // raccourcir) : ce n'est pas une ligne.
  function afterCut(br) {
    let cut = false;
    let c = br.previousSibling;
    while (c && (isGap(c) || (c.nodeType === Node.ELEMENT_NODE && c.classList.contains('ProseMirror-separator')))) { cut = cut || isGap(c); c = c.previousSibling; }
    return cut && !!c && c.nodeName !== 'BR';
  }
  // Les morceaux d'une ligne de texte : nœuds de texte et petits objets dans la ligne.
  function leavesOf(root) {
    const out = [];
    (function walk(node) {
      for (const c of node.childNodes) {
        if (c.nodeType === Node.TEXT_NODE) { if (c.data.length) out.push(c); continue; }
        if (c.nodeType !== Node.ELEMENT_NODE || isGap(c) || isLoose(c) || c.classList.contains('ft-code-bar') || c.classList.contains('ft-code-ln')) continue;
        if (/^(IMG|BR)$/.test(c.tagName) && /^ProseMirror-/.test(c.className) && afterCut(c)) continue;
        if (c.tagName === 'IMG' || c.tagName === 'BR' || c.getAttribute('contenteditable') === 'false' || c.classList.contains('ft-image') || c.classList.contains('ft-math')) { out.push(c); continue; }
        if (isBlock(c)) continue;
        walk(c);
      }
    })(root);
    return out;
  }

  const range = document.createRange();
  function rectsOf(leaf) {
    if (leaf.nodeType === Node.TEXT_NODE) {
      range.selectNodeContents(leaf);
      return range.getClientRects();
    }
    return [leaf.getBoundingClientRect()];
  }

  // Lignes d'un bloc de texte : { top, bottom } à l'écran.
  function linesOf(el) {
    const rects = [];
    for (const leaf of leavesOf(el)) {
      for (const r of rectsOf(leaf)) if (r.height > 0) rects.push({ top: r.top, bottom: r.bottom });
    }
    rects.sort((a, b) => a.top - b.top);
    const lines = [];
    for (const r of rects) {
      const last = lines[lines.length - 1];
      if (last && r.top < last.bottom - 2) last.bottom = Math.max(last.bottom, r.bottom);
      else lines.push({ ...r });
    }
    return lines;
  }

  // Première ligne du groupe de lignes de tableau liées à la ligne k par des cases fusionnées.
  function mergedStart(rows, k) {
    let start = k;
    for (let guard = 0; guard < rows.length; guard++) {
      let moved = false;
      for (let i = 0; i < start && !moved; i++) {
        for (const c of rows[i].cells) if (c.rowSpan > 1 && i + c.rowSpan - 1 >= start) { start = i; moved = true; break; }
      }
      if (!moved) return start;
    }
    return start;
  }

  // Appels de note de bas de page d'un bloc : chacun est rangé avec l'endroit de coupure où commence sa
  // ligne (fn : identifiants des notes, dans l'ordre du texte). relY : hauteur à l'écran → px depuis le
  // haut du bloc.
  function attachNotes(el, units, relY) {
    const refs = el.querySelectorAll('sup.ft-fn-ref[data-fn]');
    for (const s of refs) {
      const r = s.getBoundingClientRect();
      if (!r.height) continue;
      const y = relY(r.top + r.height / 2);
      let x = 0;
      while (x + 1 < units.length && units[x + 1].y <= y + EPS) x++;
      (units[x].fn || (units[x].fn = [])).push(s.getAttribute('data-fn'));
    }
  }

  // Mesure d'un bloc du haut affiché tel qu'il est sans pages. Les endroits où il peut être coupé :
  // { y, b, kind, at } — y : haut de ce qui passerait à la page suivante, b : bas de son premier morceau
  // (px depuis le haut du bloc) ; kind : 'line' (ligne d'un paragraphe), 'row' (ligne de tableau),
  // 'block' (bloc contenu) ; at : l'élément (pour retrouver l'endroit dans le texte), et pour une ligne
  // son rang dans le paragraphe. Le premier endroit est le début du bloc.
  // Zone en colonnes : coupée entre ses paragraphes ; chaque page a ses colonnes, équilibrées (un
  // intercalaire de toute la largeur, voir moteur.css). Les endroits se mesurent sur la zone en une seule
  // colonne de même largeur (el est une copie : sa mise en forme peut changer), puis se divisent par le
  // nombre de colonnes ; une ligne de marge couvre l'écart de l'équilibrage.
  function measureCols(el, k) {
    const cs = getComputedStyle(el);
    const c = parseInt(cs.columnCount, 10);
    const kids = flowKids(el);
    if (!(c > 1) || kids.length < 2) return null;
    const height = el.getBoundingClientRect().height / k;
    const px = (v) => parseFloat(v) || 0;
    const head = px(cs.paddingTop) + px(cs.borderTopWidth);
    const kcs = getComputedStyle(kids[0]);
    const lh = px(kcs.lineHeight) || 1.4 * px(kcs.fontSize) || 20;
    const inner = el.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight);
    const colW = Math.max(40, (inner - (c - 1) * px(cs.columnGap)) / c);
    // (Mise en une colonne le temps de la mesure, puis remise comme avant : la zone imprimée reste en colonnes.)
    const saved = ['column-count', 'box-sizing', 'width'].map((p) => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]);
    el.style.setProperty('column-count', '1', 'important');
    el.style.setProperty('box-sizing', 'content-box', 'important');
    el.style.setProperty('width', colW + 'px', 'important');
    const top0 = el.getBoundingClientRect().top;
    const at = (v) => head + ((v - top0) / k - head) / c;
    const units = [{ y: 0, b: height, kind: 'start', at: el }];
    for (let i = 1; i < kids.length; i++) {
      const r = kids[i].getBoundingClientRect();
      const y = at(r.top);
      if (y <= units[units.length - 1].y + EPS) continue;
      units.push({ y, b: Math.min(height, at(r.bottom) + lh), kind: 'block', at: kids[i] });
    }
    if (units.length > 1) units[0].b = Math.min(height, units[1].y + lh);
    attachNotes(el, units, at);
    for (const [p, v, prio] of saved) if (v) el.style.setProperty(p, v, prio); else el.style.removeProperty(p);
    return { height, mt: px(cs.marginTop), mb: px(cs.marginBottom), units };
  }

  // Coupures affichées dans un bloc : ce que chacune ajoute à la hauteur. Renvoie { un(y), edge(a, b) } —
  // un : hauteur à l'écran → la même sans les coupures ; edge : bas de la coupure qui se trouve entre les
  // hauteurs a et b, ou null. joint(g) : distance (écran) entre les deux blocs que sépare la coupure g, sans elle.
  function cutsOf(el, joint) {
    const cuts = [];
    for (const g of el.querySelectorAll('.ft-pg-gap')) {
      if (isPlace(g) || g.classList.contains('ft-pg-rhead')) continue;
      const r = g.getBoundingClientRect();
      if (r.height < 0.5) continue;
      if (g.tagName === 'SPAN') { const top = cutTop(g); cuts.push({ top, at: r.bottom, by: r.bottom - top, line: true }); continue; }
      const e = jointOf(g);
      if (e) cuts.push({ top: r.top, at: e.next, by: e.next - e.prev - joint(g), line: false });
    }
    cuts.sort((a, b) => a.at - b.at);
    return {
      un: (y) => { let d = 0; for (const c of cuts) if (c.at <= y + EPS) d += c.by; return y - d; },
      edge: (a, b) => { const c = cuts.find((x) => x.line && x.top >= a - 2 && x.at <= b + 2); return c ? c.at : null; }
    };
  }
  const lineHeightOf = (p) => (parseFloat(getComputedStyle(p).lineHeight) || 0) * (p.currentCSSZoom || 1);
  // Bas d'une ligne avec son interligne : là où la suivante commence quand rien ne les sépare.
  const lineEnd = (line, lh) => Math.max(line.bottom, (line.top + line.bottom + lh) / 2);

  // Haut (à l'écran) d'une coupure entre deux lignes : le bas de la ligne d'avant. (L'intercalaire, large comme le
  // texte, ne tient pas à côté d'un objet : il descend sous lui, et la coupure commence plus haut que lui ; sous
  // un objet de la largeur du texte, il est à sa place, puisque aucune ligne ne tenait à côté.)
  function cutTop(g) {
    const top = g.getBoundingClientRect().top;
    let p = g.parentElement;
    while (p.parentElement && !isBlock(p)) p = p.parentElement;
    let last = null;
    for (const leaf of leavesOf(p)) {
      if (!(g.compareDocumentPosition(leaf) & Node.DOCUMENT_POSITION_PRECEDING)) break;
      for (const r of rectsOf(leaf)) if (r.height > 0 && (!last || r.bottom > last.bottom)) last = r;
    }
    if (!last) return top;
    const lh = lineHeightOf(p);
    const end = lineEnd(last, lh);
    if (top - end <= 0.6 * Math.max(lh, last.height)) return top;
    const width = g.getBoundingClientRect().width;
    const wide = [...p.children].some((f) => {
      if (!f.matches(BESIDE) || f.hasAttribute(OUT)) return false;
      const r = f.getBoundingClientRect();
      const cs = getComputedStyle(f);
      const z = f.currentCSSZoom || 1;
      const side = (at) => (parseFloat(cs[at]) || 0) * z;
      return r.width + side('marginLeft') + side('marginRight') >= width - 1 && Math.abs(r.bottom + side('marginBottom') - top) <= 2;
    });
    return wide ? top : end;
  }
  // Blocs que sépare une coupure (hors d'un paragraphe) : { prev : bas de celui d'avant, next : haut du suivant }.
  function jointOf(g) {
    let n = g.nextElementSibling;
    while (n && (isGap(n) || isLoose(n))) n = n.nextElementSibling;
    let p = g.previousElementSibling;
    while (p && (isGap(p) || isLoose(p))) p = p.previousElementSibling;
    if (!n) return null;
    return { prev: p ? p.getBoundingClientRect().bottom : g.parentElement.getBoundingClientRect().top, next: n.getBoundingClientRect().top };
  }

  // Premier morceau visible d'un texte (l'espace du début peut être restée au bout de la ligne d'avant).
  function firstRect(leaf) {
    const at = leaf.nodeType === Node.TEXT_NODE ? leaf.data.search(/\S/) : -1;
    if (at > 0) {
      range.setStart(leaf, at);
      range.setEnd(leaf, at + 1);
      const r = range.getBoundingClientRect();
      if (r.height > 0) return r;
    }
    return [...rectsOf(leaf)].find((q) => q.height > 0);
  }

  // Bord droit du dernier morceau visible d'un texte, s'il est sur la ligne line.
  function lastRight(leaf, line) {
    let r;
    if (leaf.nodeType === Node.TEXT_NODE) {
      const at = leaf.data.trimEnd().length;
      if (!at) return null;
      range.setStart(leaf, at - 1);
      range.setEnd(leaf, at);
      r = range.getBoundingClientRect();
    } else r = leaf.getBoundingClientRect();
    return r.height > 0 && r.bottom > line.top + 1 && r.top < line.bottom - 1 ? r.right : null;
  }

  // Objets à côté du texte accrochés dans un paragraphe du premier niveau : { el, line, low, room } — line :
  // ligne où l'objet est accroché ; low : accroché au milieu de cette ligne, il se pose sous elle (null : pas à
  // sa place en ce moment, il s'y poserait s'il ne tient pas dans room, la largeur libre après le texte d'avant).
  function anchored(el, lines) {
    if (!/^(P|H[1-6])$/.test(el.tagName) || !lines.length) return [];
    const list = [...el.children].filter((c) => c.matches(BESIDE) && c.dataset.anchor !== 'page');
    if (!list.length) return [];
    const leaves = leavesOf(el).filter((l) => l.nodeName !== 'BR');
    if (!leaves.length) return list.map((f) => ({ el: f, line: 0, low: false }));
    return list.map((f) => {
      // (Repères invisibles du moteur, entre deux objets à la suite : ce n'est pas du texte.)
      const seen = (l) => (l.nodeType === Node.TEXT_NODE ? /\S/.test(l.data) : !/^ProseMirror-/.test(l.className));
      const next = leaves.find((l) => f.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING && seen(l));
      const prev = leaves.findLast((l) => f.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_PRECEDING && seen(l));
      let x = lines.length - 1;
      if (next) {
        const r = firstRect(next);
        if (r) { x = 0; while (x + 1 < lines.length && lines[x + 1].top <= r.top + 1) x++; }
      }
      const text = !!next;
      // (Une coupure de page juste avant lui : il est avec la ligne qui ouvre la page, même s'il la pousse sous lui.)
      const cut = next && [...el.querySelectorAll('span.ft-pg-gap')].some((g) => !isPlace(g) && f.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_PRECEDING
        && (!prev || prev.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (cut) return { el: f, line: x, low: false, text };
      // (Assez de place au bout de la ligne d'avant : l'objet y est.)
      const out = f.hasAttribute(OUT);
      const top = out ? 0 : f.getBoundingClientRect().top - (parseFloat(getComputedStyle(f).marginTop) || 0) * (f.currentCSSZoom || 1);
      const tall = lines[x].bottom - lines[x].top;
      if (!out) while (x > 0 && top < lines[x].top - tall / 2) x--;
      const before = prev ? lastRight(prev, lines[x]) : null;
      if (before === null) return { el: f, line: x, low: false, text };
      return { el: f, line: x, low: out ? null : top > lines[x].top + tall / 2, room: el.getBoundingClientRect().right - before };
    });
  }

  // shown : le bloc est mesuré tel qu'il est affiché, avec ses coupures de page (à côté d'un objet, ses lignes
  // en dépendent) ; leur hauteur est retirée des nombres. shown.joint : voir cutsOf.
  function measure(el, k, shown) {
    if (el.classList.contains('ft-cols')) {
      const m = measureCols(el, k);
      if (m) return m;
    }
    const r0 = el.getBoundingClientRect();
    const top0 = r0.top;
    const cuts = shown ? cutsOf(el, shown.joint) : null;
    const rel = cuts ? (v) => (cuts.un(v) - top0) / k : (v) => (v - top0) / k;
    const cs = getComputedStyle(el);
    const units = [];
    const add = (u) => {
      const last = units[units.length - 1];
      // Même hauteur que l'endroit d'avant (début d'un élément de liste et de son paragraphe) : le
      // premier (le plus large) reste, avec le bas du morceau le plus petit.
      if (last && Math.abs(u.y - last.y) < EPS) { last.b = Math.min(last.b, u.b); return; }
      if (last && u.y < last.y) return;
      units.push(u);
    };
    // Haut d'une ligne : à mi-chemin entre le bas du texte de la ligne d'avant et le haut du sien ; le haut de son
    // interligne quand un objet de la largeur du texte les sépare. (Une équation haute prend l'interligne de sa ligne :
    // la limite se lit alors sur l'autre, la plus basse des deux.)
    let ruled = null;
    let rule = 0;
    const between = (a, b, p) => {
      const e = cuts ? cuts.edge(a.bottom, b.top) : null;
      if (e !== null) return e;
      if (ruled !== p) { ruled = p; rule = lineHeightOf(p); }
      const ha = a.bottom - a.top;
      const h = b.bottom - b.top;
      if (b.top - a.bottom > 1.5 * h && b.top - a.bottom > 1.5 * rule) return b.top - Math.max(0, rule - h) / 2;
      if (Math.abs(ha - h) > 1 && Math.min(ha, h) < rule) {
        const y = ha < h ? (a.top + a.bottom + rule) / 2 : (b.top + b.bottom - rule) / 2;
        return Math.max(Math.min(a.bottom, b.top), Math.min(Math.max(a.bottom, b.top), y));
      }
      return (a.bottom + b.top) / 2;
    };
    const visit = (node) => {
      if (node.tagName === 'TABLE') {
        const rows = [...node.rows].filter((r) => !isGap(r));
        for (let i = 0; i < rows.length; i++) {
          if (mergedStart(rows, i) !== i) continue;
          let j = i + 1;
          while (j < rows.length && mergedStart(rows, j) <= i) j++;
          const t = rows[i].getBoundingClientRect().top;
          let b = t;
          for (let x = i; x < j; x++) b = Math.max(b, rows[x].getBoundingClientRect().bottom);
          add({ y: rel(t), b: rel(b), kind: 'row', at: rows[i], row: i });
        }
        return;
      }
      if (isAtom(node)) return;
      const kids = CONTAINER.has(node.tagName) || node.classList.contains('ft-callout') ? flowKids(node) : [];
      if (kids.length) {
        // Texte propre au bloc avant ses blocs (début d'un élément de liste qui contient une sous-liste).
        const own = linesOf(node);
        for (let i = 0; i < own.length; i++) {
          if (own[i].top >= kids[0].getBoundingClientRect().top - EPS) break;
          add({ y: rel(i ? between(own[i - 1], own[i], node) : own[i].top), b: rel(own[i].bottom), kind: 'line', at: node, line: i });
        }
        for (const c of kids) {
          const r = c.getBoundingClientRect();
          add({ y: rel(r.top), b: rel(r.bottom), kind: 'block', at: c });
          visit(c);
        }
        return;
      }
      const lines = linesOf(node);
      lines.forEach((line, i) => {
        const y = i ? between(lines[i - 1], line, node) : node.getBoundingClientRect().top;
        add({ y: rel(y), b: rel(line.bottom), kind: 'line', at: node, line: i });
      });
    };
    const height = (cuts ? cuts.un(r0.bottom) - top0 : r0.height) / k;
    units.push({ y: 0, b: height, kind: 'start', at: el });
    visit(el);
    // Le premier morceau comprend le premier contenu (sous la bordure d'un tableau, la marge intérieure d'un
    // encadré) : une page ne finit pas par le haut vide d'un cadre.
    if (units.length > 1 && units[0].b === height) { units[0].b = units[1].b; units.splice(1, 1); }
    // (Encadré, bloc de code agrandi à la souris : le vide sous son texte tient aussi sur la page.)
    if (el.style.minHeight) units[units.length - 1].b = height;
    // Objets accrochés dans le paragraphe : le découpage les place (paginate). L'endroit de coupure de leur
    // ligne les reçoit (fl).
    const lines = el.firstElementChild ? linesOf(el) : [];
    const own = anchored(el, lines);
    for (const f of own) {
      let x = 0;
      const y = f.line ? rel(between(lines[f.line - 1], lines[f.line], el)) : 0;
      while (x + 1 < units.length && units[x + 1].y <= y + EPS) x++;
      // (end : bas de sa ligne, où il se pose s'il est accroché au milieu d'elle.)
      const end = f.low === false ? 0 : rel(lineEnd(lines[f.line], lineHeightOf(el)));
      (units[x].fl || (units[x].fl = [])).push({ el: f.el, low: f.low, room: f.room / k, end });
    }
    // (Première ligne sous un objet de la largeur du texte : bare, son bas sans lui. Il peut attendre la page
    // suivante, et le texte passer devant.)
    const heads = own.filter((f) => !f.line && !f.low && f.text);
    if (heads.length) {
      const bottom = (f) => (f.hasAttribute(OUT) ? -Infinity : f.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(f).marginBottom) || 0) * k);
      const under = heads.map((f) => bottom(f.el)).filter((b) => b > -Infinity && b <= lines[0].top + EPS);
      units[0].bare = under.length ? rel(lines[0].bottom) - rel(Math.max(...under)) : units[0].b;
    }
    // Autre image habillée par le texte (dans une liste, un encadré, seule sur sa ligne, à ancrage fixe) : la
    // ligne où elle est accrochée ne passe pas à la page suivante sans elle ; le bas de son morceau est celui
    // de l'image, qui peut dépasser du bloc. Une image ne chevauche donc jamais deux pages. (pins : celles à ancrage
    // fixe — at, y : haut de leur place et de l'image ; push : de combien le texte qui suit passe dessous.)
    const pins = [];
    for (const f of el.querySelectorAll(BESIDE)) {
      if (own.some((o) => o.el === f)) continue;
      const r = f.getBoundingClientRect();
      if (!r.height) continue;
      const fcs = getComputedStyle(f);
      const top = rel(r.top - (parseFloat(fcs.marginTop) || 0) * k);
      const bottom = rel(r.bottom + (parseFloat(fcs.marginBottom) || 0) * k);
      let x = 0;
      while (x + 1 < units.length && units[x + 1].y <= top + EPS) x++;
      if (bottom > units[x].b) { units[x].b = bottom; units[x].fb = true; }
      if (f.dataset.anchor === 'page' && f.parentElement === el) {
        const lh = lineHeightOf(el);
        const tops = lines.map((line, i) => rel(i ? between(lines[i - 1], line, el) : (line.top + line.bottom - lh) / 2));
        const under = tops.find((t) => t > top + 1);
        pins.push({ el: f, at: top, y: rel(r.top), push: under !== undefined && under >= bottom - 2 && !tops.some((t) => Math.abs(t - top) <= 1) ? under - top : 0 });
      }
    }
    attachNotes(el, units, rel);
    return {
      height,
      mt: parseFloat(cs.marginTop) || 0,
      mb: parseFloat(cs.marginBottom) || 0,
      pins,
      units: units.map((u) => ({ y: u.y, b: u.fb ? Math.max(u.b, u.y) : Math.min(height, Math.max(u.b, u.y)), kind: u.kind, at: u.at, line: u.line, fn: u.fn, fl: u.fl, fb: u.fb, bare: u.bare }))
    };
  }

  // Premier endroit d'un paragraphe (nœud, rang) qui se trouve sur sa ligne n° line.
  function lineStart(el, line) {
    const lines = linesOf(el);
    if (!lines[line]) return null;
    const lineTop = lines[line].top;
    const on = (r) => r.top >= lineTop - 1;
    for (const leaf of leavesOf(el)) {
      if (leaf.nodeType === Node.ELEMENT_NODE) {
        if (on(leaf.getBoundingClientRect())) return { node: leaf, offset: -1 };
        continue;
      }
      const rs = rectsOf(leaf);
      if (!rs.length || rs[rs.length - 1].bottom <= lineTop + 1) continue;
      const charOn = (i) => {
        range.setStart(leaf, i);
        range.setEnd(leaf, i + 1);
        const cr = [...range.getClientRects()].filter((r) => r.width > 0);
        return cr.length ? on(cr[cr.length - 1]) : false;
      };
      let lo = 0;
      let hi = leaf.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (charOn(mid)) hi = mid;
        else lo = mid + 1;
      }
      if (lo < leaf.length) return { node: leaf, offset: lo };
    }
    return null;
  }

  // Le découpage. o : {
  //   n, head (haut du premier bloc dans la zone d'écriture), slot(i) (du haut du bloc i au haut du
  //   suivant), meas(i) ({ height, units }), keep(i) (le bloc ouvre une page), keptPage(i) (facultatif :
  //   page d'un bloc gardé au découpage d'avant ; s'il y est rejoint par le texte d'avant, il le suit), legend(i) (légende d'un
  //   tableau, qui le suit), withNext(i) (facultatif : titre, qui reste avec le bloc suivant), repeat(i) (hauteur de l'en-tête répété du tableau i, ou 0),
  //   region(r) (zone de texte n° r : { page, ct, cb, full, turned }, depuis le haut de la zone d'écriture),
  //   alt(i) (facultatif : { m, slot } du bloc i à la largeur d'une page tournée),
  //   note(id) (facultatif : notes de bas de page, { h, cuts } : hauteur de la note et endroits où elle
  //   peut être coupée, haut de chacune de ses lignes après la première), sep (place du filet qui les
  //   précède), cover (le bloc 0 est la page de titre : il reste sur la première page) }
  // Renvoie { R (haut de chaque bloc, pages comprises ; R[n] : bas du texte), breaks (Map i →
  // [{ j, kind, target }] : coupures dans le bloc i, avant son morceau j ; target : où ce morceau
  // commence), pageOf (page du haut de chaque bloc), opens (blocs entiers poussés en haut d'une page),
  // alt (blocs à la largeur d'une page tournée), S (place de chaque bloc, sans pages), last (dernière
  // zone utilisée), notes (notes de chaque zone : [{ id, y0, y1 }], la partie de la note posée là), fh
  // (place prise par les notes au bas de chaque zone, filet compris) }.
  // Page tournée (versions 1.x) : un bloc qui y commence prend sa largeur s'il y tient entier ; sinon
  // il garde la largeur ordinaire et se coupe comme ailleurs. Plus haut de HANG au plus : il garde la largeur
  // de la page tournée et mord sur la marge du bas.
  // Notes de bas de page : chaque note va au bas de la zone où se trouve la ligne de son appel, et la
  // place du texte de cette zone diminue d'autant. Une note qui ne tient pas entière y laisse ses
  // premières lignes (une au moins) ; la suite passe en tête des notes de la zone suivante.
  //
  // Objets à côté du texte (images accrochées dans un paragraphe, tableaux, encadrés et blocs de code du
  // premier niveau) : un objet ne chevauche jamais deux pages. S'il ne tient pas avant le bas de la page où se
  // trouve sa ligne, il passe seul en haut de la page suivante (au premier endroit du texte qui peut l'y
  // recevoir) et le texte continue de remplir la page d'avant ; les objets qui suivent restent après lui.
  // Rien n'est changé dans le texte enregistré. En plus, dans o : {
  //   box(i) (identifiant du bloc i s'il est un objet à côté du texte, sinon null ; ses mesures sont nulles),
  //   units[x].fl (dans meas(i) : identifiants des objets accrochés à la ligne x d'un paragraphe),
  //   object(id) ({ side, w (marges comprises), h, mt, mb, mto (marge du haut en tête de page), fixed (facultatif : il reste avec sa ligne) }),
  //   para(i) (le bloc i est un paragraphe : un objet peut se placer à côté de ses lignes),
  //   under(i) (facultatif : le bloc i passe sous les objets à côté du texte ; slot(i - 1) ne le compte pas),
  //   sinks(i) (facultatif : les lignes du bloc i passent sous un objet de la largeur du texte, et meas(i) ne le compte
  //   pas),
  //   width (largeur du texte), out (facultatif : Map objet → dernière zone où il ne reste pas avec sa ligne),
  //   caps(i) (facultatif : Map zone → rang du morceau du bloc i qui ouvre au plus tard la zone suivante),
  //   hold(id, i) (facultatif : l'objet ne se pose pas à côté des lignes coupées du bloc i) }.
  // Et dans le résultat : { spots (Map id → { kind, i, j, r, top, left (zone de leur ligne), alone (seul sur sa page), mb (sa marge du bas) } : objets qui ont quitté leur ligne. kind :
  // 'line' (avant le morceau j du bloc i), 'para' (au début du bloc i), 'block' (au-dessus du bloc i),
  // 'end' (après le texte)), fend (bas des objets accrochés dans chaque bloc, 0 sans objet), tail (bas des
  // objets placés après le texte, ou 0), sides (objets à côté des lignes : { i (bloc où l'objet se trouve), side, w,
  // o0, o1 (haut et bas, marges comprises) }) }.
  function paginate(o) {
    // (Note de bas de page appelée à côté d'un objet déjà posé, et qui n'a plus la place : l'objet passe à la
    // page suivante, et le découpage est repris.)
    const out = new Map(o.out || []);
    for (let a = 0; a < 60; a++) {
      const r = paginateOnce(o, out, false);
      if (r) return r;
    }
    return paginateOnce(o, out, true);
  }
  function paginateOnce(o, evicted, final) {
    const n = o.n;
    const R = new Float64Array(n + 1);
    const pageOf = new Int32Array(n);
    const opens = new Uint8Array(n); // bloc entier poussé en haut d'une page
    const alt = new Uint8Array(n);
    const S = new Float64Array(n);
    const breaks = new Map();
    let cur = 0;
    let D = 0;       // ce que les coupures ont ajouté jusqu'ici
    let t = o.head;  // haut naturel du bloc

    // ----- Notes de bas de page -----
    const withNotes = !!o.note;
    const sep = o.sep || 0;
    const fh = [];      // place prise par les notes au bas de la zone r
    const placed = [];  // notes posées sur la zone r
    let carry = [];     // suites de notes à poser en tête de la zone suivante : { id, y0, x }
    let ready = -1;     // dernière zone préparée (suites posées)
    const noteOf = (id) => { const x = o.note(id); return x && x.h > 0 ? x : null; };
    // Dernier endroit de coupure de la note x entre from (exclu) et to (compris), ou from.
    const lastCut = (x, from, to) => {
      let c = from;
      for (const y of x.cuts) { if (y > from + EPS && y <= to + EPS) c = y; else if (y > to) break; }
      return c;
    };
    const put = (r, id, y0, y1) => {
      if (!fh[r]) fh[r] = sep;
      placed[r].push({ id, y0, y1 });
      fh[r] += y1 - y0;
    };
    function ensure(r) {
      while (ready < r) {
        ready++;
        fh[ready] = 0;
        placed[ready] = [];
        if (!carry.length) continue;
        const g = o.region(ready);
        // (Les suites prennent au plus les trois cinquièmes de la page : il reste de la place au texte.)
        const room = Math.max(60, (g.cb - g.ct) * 0.6) - sep;
        const list = carry;
        carry = [];
        let used = 0;
        for (const c of list) {
          if (carry.length) { carry.push(c); continue; }
          if (used + c.x.h - c.y0 <= room + EPS) { put(ready, c.id, c.y0, c.x.h); used += c.x.h - c.y0; continue; }
          let cut = lastCut(c.x, c.y0, c.y0 + room - used);
          if (cut <= c.y0 && !used) cut = c.x.cuts.find((y) => y > c.y0 + EPS) || c.x.h;
          if (cut > c.y0) { put(ready, c.id, c.y0, cut); used += cut - c.y0; }
          if (cut < c.x.h - EPS) carry.push({ ...c, y0: cut });
        }
      }
    }
    const reg = (r) => { if (withNotes) ensure(r); return o.region(r); };

    // ----- Objets à côté du texte -----
    const W = o.width || 0;
    const sides = [];         // objets posés sur la zone r : { id, side, w, o0, o1 (haut et bas, marges comprises), b, still }
    const spots = new Map();
    const seated = new Set(); // objets qui restent avec leur ligne, déjà posés (placeBeside)
    const fend = new Float64Array(n);
    let pend = [];            // objets qui attendent la page suivante : { id, i, from }
    let tent = [];            // objets des morceaux en cours de placement : { x, id, i, o0 } (o0 null : en attente)
    let tail = 0;
    const onPage = (r) => sides[r] || (sides[r] = []);
    // Haut (marge comprise) de l'objet f sur la zone r, à la hauteur y au plus tôt : comme le navigateur, à
    // côté des objets déjà posés s'il y a la place, sinon sous eux.
    const sit = (r, f, y) => {
      const list = onPage(r).concat(tent.filter((t) => t.o0 !== null));
      for (const p of list) if (p.o0 > y) y = p.o0;
      for (let guard = 0; guard <= list.length; guard++) {
        let left = 0;
        let right = 0;
        let next = Infinity;
        for (const p of list) {
          if (p.o1 <= y + EPS) continue;
          if (p.side === 'gauche') left += p.w; else right += p.w;
          next = Math.min(next, p.o1);
        }
        // (Comme le navigateur : un demi-pixel de trop et l'objet passe sous l'autre.)
        if (left + right + f.w <= W + 0.05 || next === Infinity) return y;
        y = next;
      }
      return y;
    };
    const floorOf = (r) => {
      let b = 0;
      for (const p of onPage(r)) b = Math.max(b, p.b);
      for (const t of tent) if (t.o0 !== null) b = Math.max(b, t.b);
      return b;
    };
    // Objet id, accroché à la hauteur y (sous la ligne x du bloc i) : il se pose sur la zone r, ou il attend.
    const tryObject = (id, i, x, r, y, room) => {
      if (seated.has(id)) return;
      const f = o.object(id);
      let o0 = null;
      // (Objet qui reste avec sa ligne, même s'il dépasse la page : export PDF.)
      if (f.fixed) o0 = sit(r, f, y + f.lo);
      else if (!pend.length && !(evicted.get(id) >= r) && !tent.some((t) => t.o0 === null)) {
        const at = sit(r, f, y + f.lo);
        // (De la largeur du texte, au début du paragraphe : la première ligne tient aussi, sous lui.)
        const { bare } = o.meas(i).units[x];
        const line = bare !== undefined && !f.lo && f.w >= W - 1 ? f.mb + bare : 0;
        if (at + f.mt + f.h + line <= room + EPS) o0 = at;
      }
      tent.push(o0 === null ? { x, id, i, o0: null } : { x, id, i, side: f.side, w: f.w, o0, o1: o0 + f.mt + f.h + f.mb, b: o0 + f.mt + f.h });
    };
    // Les objets des morceaux d'avant to restent ; les autres sont repris avec leur ligne.
    const keepObjects = (r, to) => {
      for (const t of tent) {
        if (t.x >= to) continue;
        if (t.o0 === null) pend.push({ id: t.id, i: t.i, from: r });
        else { onPage(r).push({ id: t.id, i: t.i, side: t.side, w: t.w, o0: t.o0, o1: t.o1, b: t.b, still: true }); fend[t.i] = Math.max(fend[t.i], t.b); }
      }
      tent = [];
    };
    // Objets en attente posés sur la zone r, à la hauteur y, à côté du bloc i (avant son morceau j).
    // (notes : place que demandent les notes de cette ligne.)
    const placeBeside = (kind, i, j, r, y, notes) => {
      const done = [];
      // (Ceux qui restent avec cette ligne sont déjà là : les suivants se posent après eux.)
      if (pend.length) {
        for (const id of o.meas(i).units[j].fl || []) {
          const f = o.object(id);
          if (!f.fixed || seated.has(id)) continue;
          const at = sit(r, f, y + f.lo);
          onPage(r).push({ id, i, side: f.side, w: f.w, o0: at, o1: at + f.mt + f.h + f.mb, b: at + f.mt + f.h, still: true });
          fend[i] = Math.max(fend[i], at + f.mt + f.h);
          seated.add(id);
        }
      }
      while (pend.length && pend[0].from < r) {
        const p = pend[0];
        if (kind === 'line' && o.hold && o.hold(p.id, i)) break;
        const f = o.object(p.id);
        const at = sit(r, f, y);
        const b = at + f.mto + f.h;
        // (Page déjà vide au-dessus : il s'y pose, même si la suite d'une note y prend de la place.)
        if (b > bot(r) - notes + EPS && !(onPage(r).length === 0 && y <= reg(r).ct + EPS && r - p.from > 1)) break;
        // (Objet de la largeur du texte qui prend toute la page, sans place pour une ligne sous lui : il y est
        // seul, et la ligne ouvre la page d'après.)
        let mb = f.mb;
        const alone = f.w >= W - 1 && at <= reg(r).ct + EPS && b + mb + lineHeight(i) > bot(r) - notes + EPS;
        if (alone) mb = reg(r + 1).ct - b;
        onPage(r).push({ id: p.id, i, side: f.side, w: f.w, o0: at, o1: b + mb, b, still: false });
        spots.set(p.id, { kind, i, j, r, top: b - f.h, left: p.from, alone, mb });
        fend[p.i] = Math.max(fend[p.i], b);
        pend.shift();
        done.push({ ...p, at: i });
      }
      return done;
    };
    const lineHeight = (i) => o.meas(i).units.reduce((h, u) => (u.b > u.y ? Math.min(h, u.b - u.y) : h), 40);
    const takeBack = (r, done) => {
      const ids = new Set(done.map((p) => p.id));
      for (const p of onPage(r)) if (seated.has(p.id) && done.some((d) => d.at === p.i)) { ids.add(p.id); seated.delete(p.id); }
      sides[r] = onPage(r).filter((p) => !ids.has(p.id));
      for (const id of ids) spots.delete(id);
      pend = done.concat(pend);
    };
    // Bas du texte de la zone r : au-dessus de ses notes.
    const bot = (r) => reg(r).cb - (withNotes ? fh[r] : 0);
    // Bloc plus haut que la place restante sur la page tournée c (long tableau…) : il en prend la largeur si
    // les pages qu'il occupera ensuite sont tournées aussi. (Compté large : chaque page peut perdre la hauteur
    // de son plus grand morceau, qui ne se coupe pas.)
    const turnedRun = (m, top, c) => {
      if (m.units.length < 2) return false;
      let unit = 0;
      for (const u of m.units) unit = Math.max(unit, u.b - u.y);
      let left = top + m.height - bot(c);
      for (let r = c + 1; left > EPS && r < c + 40; r++) {
        const g = reg(r);
        if (!g || !g.turned || !g.full) return false;
        left -= Math.max(0, bot(r) - g.ct - unit);
      }
      return left <= EPS;
    };
    // Place que demandent les notes de l'endroit u sur la zone r (acc : déjà demandée par les endroits
    // d'avant, sur cette zone).
    const need = (u, r, acc) => {
      if (!withNotes || !u.fn) return 0;
      let h = 0;
      for (const id of u.fn) { const x = noteOf(id); if (x) h += x.h; }
      return h && !fh[r] && !acc ? h + sep : h;
    };
    const commit = (r, units, from, to) => {
      if (!withNotes) return;
      for (let x = from; x < to; x++) {
        if (!units[x].fn) continue;
        for (const id of units[x].fn) { const nt = noteOf(id); if (nt) put(r, id, 0, nt.h); }
      }
    };
    // Endroit u (bas : bottom) dont les notes ne tiennent pas entières sur la zone r : ses notes entières
    // sauf la dernière, et le début de celle-ci, une ligne au moins. Renvoie { id, x, cut }, ou null.
    const trySplit = (u, r, acc, bottom) => {
      if (!withNotes || !u.fn) return null;
      const ids = u.fn.filter((id) => noteOf(id));
      if (!ids.length) return null;
      let room = bot(r) - acc - bottom - (fh[r] || acc ? 0 : sep);
      for (let x = 0; x < ids.length - 1; x++) room -= noteOf(ids[x]).h;
      const id = ids[ids.length - 1];
      const x = noteOf(id);
      const cut = lastCut(x, 0, room);
      return cut > EPS && cut < x.h - EPS ? { id, x, cut } : null;
    };
    const commitSplit = (r, u, sp) => {
      for (const id of u.fn) {
        const nt = noteOf(id);
        if (!nt) continue;
        if (id === sp.id) { put(r, id, 0, sp.cut); carry.push({ id, y0: sp.cut, x: nt }); } else put(r, id, 0, nt.h);
      }
    };

    let ahead = [];          // objets devant ou derrière le texte, avant le prochain bloc
    let lastFlow = -1;       // dernier bloc du fil du texte
    let lastBottom = 0;      // bas de ce bloc, marge comprise
    for (let i = 0; i < n; i++) {
      let m = o.meas(i);
      let slot = o.slot(i);
      let Y = t + D;
      const box = o.box ? o.box(i) : null;
      if (box !== null) {
        // Tableau, encadré, bloc de code à côté du texte : il ne prend pas de place dans le fil du texte.
        const y = lastFlow < 0 ? Y : lastBottom;
        let r = cur;
        while (r > 0 && reg(r).ct > y + EPS) r--;
        tryObject(box, i, 0, r, y, bot(r));
        keepObjects(r, 1);
        R[i] = Y;
        pageOf[i] = reg(r).page;
        S[i] = slot;
        t += slot;
        continue;
      }
      if (m.loose && !m.est) {
        // Objet devant ou derrière le texte : il suit le bloc d'après, à la page suivante s'il y passe.
        ahead.push(i);
        R[i] = Y;
        S[i] = slot;
        t += slot;
        continue;
      }
      if (o.under && lastFlow >= 0 && o.under(i)) {
        // Bloc qui passe sous les objets de la page où il arrive.
        let c = cur;
        while (bot(c) < Y + EPS && c < cur + 50) c++;
        let low = 0;
        for (const p of onPage(c)) low = Math.max(low, p.o1);
        if (low > Y + EPS) {
          S[lastFlow] += low - Y;
          t += low - Y;
          Y = low;
        }
      }
      if (o.alt) {
        let c = cur;
        while (bot(c) < Y + m.units[0].b - EPS && c < cur + 50) c++;
        const g = reg(c);
        if (g.turned) {
          const a = o.alt(i);
          // (Avec ses notes de bas de page : un bloc qui tient sans elles, mais pas avec, passe à la page
          // suivante, où il ne doit pas garder la largeur de la page tournée.)
          let notes = 0;
          if (a) for (const u of a.m.units) notes += need(u, c, notes);
          const over = a ? Math.max(Y, g.ct) + a.m.height + notes - bot(c) : 0;
          if (a && (over <= EPS || turnedRun(a.m, Math.max(Y, g.ct) + notes, c))) {
            m = a.m;
            slot = a.slot;
            alt[i] = 1;
          } else if (a && over <= HANG) {
            // À peine plus haut que la place qui reste (tableau d'une page pleine, ses lignes ne raccourcissent
            // pas en s'élargissant) : il garde la largeur de la page tournée, entier, et mord un peu sur la
            // marge du bas, plutôt que de reprendre la largeur ordinaire ou de laisser sa dernière ligne seule
            // sur la page suivante (qui n'est pas tournée).
            const lim = a.m.height - over;
            m = { ...a.m, height: lim, units: a.m.units.map((u) => ({ ...u, y: Math.min(u.y, lim), b: Math.min(u.b, lim) })) };
            slot = a.slot;
            alt[i] = 1;
          }
        }
      }
      // Bloc qui ouvre une page (« pages qui restent en place »), légende d'un tableau ou titre qui
      // resterait seul en bas de la page : il passe à la page suivante avec la première ligne du bloc
      // qui le suit (plusieurs titres à la suite passent ensemble).
      // (Objets en attente avant un bloc qui ouvre une page, un chapitre par exemple : ils ont leur page avant lui.)
      if (pend.length && o.keep(i)) {
        let c = Math.max(cur, pend[0].from);
        let y = Y;
        for (const p of pend) {
          const f = o.object(p.id);
          while (c <= p.from || (y > reg(c).ct + EPS && y + f.mto + f.h > bot(c) + EPS)) y = Math.max(y, reg(++c).ct);
          y = Math.max(y, reg(c).ct);
          spots.set(p.id, { kind: 'block', i, j: 0, r: c, top: y + f.mto, left: p.from });
          fend[p.i] = Math.max(fend[p.i], y + f.mto + f.h);
          y += f.mto + f.h + f.mb;
        }
        pend = [];
        D += y - Y;
        Y = y;
        cur = c;
      }
      const tied = i + 1 < n && (o.legend(i) || (o.withNext && o.withNext(i)));
      if (o.keep(i) || tied) {
        while (bot(cur) < Y + EPS) cur++;
        // (Bloc gardé rejoint sur sa page par le texte d'au-dessus, qui a grandi : il reste à sa suite.)
        let move = o.keep(i) && Y > reg(cur).ct + EPS && !(o.keptPage && o.keptPage(i) === reg(cur).page);
        if (!move && tied) {
          let ny = t + slot + D;
          let j = i + 1;
          const beyond = () => { while (j + 1 < n && o.meas(j).loose && !o.meas(j).est) j++; };
          beyond();
          while (j + 1 < n && j - i < 6 && o.withNext && o.withNext(j)) { ny += o.slot(j++); beyond(); }
          // (Lignes du bloc suivant qui doivent tenir sur la page : deux pour un paragraphe simple, qui ne
          // laisse pas sa première ligne seule en bas de page ; toutes s'il n'en a que trois ou moins.)
          const nu = o.meas(j).units;
          const simple = nu.length > 1 && nu.every((u, x) => !x || u.kind === 'line');
          const next = nu[simple ? (nu.length <= 3 ? nu.length - 1 : 1) : 0];
          move = Y > reg(cur).ct + EPS && Y < bot(cur) - EPS && ny + next.b > bot(cur) + EPS;
        }
        if (move) {
          D += reg(cur + 1).ct - Y;
          cur++;
          Y = t + D;
          opens[i] = 1;
          // (Poussé hors de la page tournée : il reprend la largeur ordinaire.)
          if (alt[i] && !reg(cur).turned) {
            alt[i] = 0;
            m = o.meas(i);
            slot = o.slot(i);
          }
        }
      }
      const units = m.units;
      let k = 0;        // premier morceau qui reste à placer
      let shift = 0;    // coupures déjà faites dans ce bloc
      // Paragraphe simple (rien que des lignes de texte) : ni sa première ligne seule en bas d'une page,
      // ni sa dernière ligne seule en haut de la suivante (comme Word et l'export PDF).
      const plain = units.length > 1 && units.every((u, x) => !x || u.kind === 'line');
      const para = !!(o.para && o.para(i));
      const caps = o.caps ? o.caps(i) : null;
      let beside = null; // objets posés au début de ce bloc
      let pushed = 0;    // hauteur d'un objet de la largeur du texte au-dessus de sa première ligne
      for (let guard = 0; guard < 2000; guard++) {
        const g = reg(cur);
        const top = Y + shift + units[k].y;
        if (top > bot(cur) - EPS) { cur++; continue; }
        if (k === 0 && top < g.ct - EPS && cur > 0) {
          // Dans la marge du haut de la page (le bloc d'avant a fini au bas de la page) : en haut de la zone.
          D += g.ct - top;
          Y = t + D;
          opens[i] = 1;
          continue;
        }
        // Objets en attente, arrivés à un bloc de leur nouvelle page : à côté de ses lignes (paragraphe), ou
        // au-dessus de lui.
        if (k === 0 && !beside && pend.length && pend[0].from < cur) {
          if (para) {
            if (top + units[0].b - units[0].y <= bot(cur) + EPS) beside = placeBeside('para', i, 0, cur, top, need(units[0], cur, 0));
          } else {
            const p = pend[0];
            const f = o.object(p.id);
            const tall = f.mto + f.h + f.mb;
            const head = top <= g.ct + EPS;
            // (À côté d'un autre objet encore : elle attend le bloc d'après.)
            const free = !onPage(cur).some((x) => x.o1 > top + EPS);
            if (head ? top + tall <= bot(cur) + EPS || cur - p.from > 1 : free && !(o.withNext && o.withNext(i)) && top + tall + units[0].b <= bot(cur) + EPS) {
              pend.shift();
              spots.set(p.id, { kind: 'block', i, j: 0, r: cur, top: top + f.mto, left: p.from });
              onPage(cur).push({ id: p.id, i, band: true, side: 'gauche', w: W, o0: top, o1: top + tall, b: top + f.mto + f.h, still: false });
              fend[p.i] = Math.max(fend[p.i], top + f.mto + f.h);
              D += tall;
              Y = t + D;
              continue;
            }
          }
        }
        // Paragraphe mesuré ailleurs, qui arrive à côté d'un objet de la largeur du texte : il commence sous lui.
        if (k === 0 && !pushed) {
          let low = top;
          for (const p of onPage(cur)) if (!p.band && p.w >= W - 1 && p.o0 <= low + 1 && p.o1 > low + EPS) low = p.o1;
          if (low > top && o.sinks && o.sinks(i)) { pushed = low - top; shift += pushed; }
        }
        let j = k;
        let acc = 0;      // place des notes des morceaux k à j - 1
        const cap = caps ? caps.get(cur) : undefined;
        let capped = false;
        tent = [];
        const lifted = []; // objets partis à la page suivante : le reste du paragraphe est remonté d'autant
        while (j < units.length) {
          const a = need(units[j], cur, acc);
          const room = bot(cur) - acc - a;
          if (Y + shift + units[j].b > room + EPS) {
            // Première ligne sous un objet de la largeur du texte : si elle tient sans lui, il attend la page
            // suivante. (Le reste du paragraphe remonte d'autant ; il sera mesuré sans l'objet.)
            const { bare, fl } = units[j];
            if (bare === undefined || bare > units[j].b - 1 || Y + shift + bare > room + EPS || !fl || fl.some((id) => o.object(id).fixed || seated.has(id))) break;
            for (const id of fl) tent.push({ x: j, id, i, o0: null });
            lifted.push({ j, by: units[j].b - bare });
            shift -= units[j].b - bare;
            acc += a;
            j++;
            continue;
          }
          // Note appelée à côté d'un objet qui va jusqu'en bas de la page : l'objet lui laisse la place.
          if (a > 0 && floorOf(cur) > room + EPS) {
            const low = onPage(cur).find((p) => p.still && p.b > room + EPS) || tent.find((p) => p.o0 !== null && p.b > room + EPS);
            if (low && !final) { evicted.set(low.id, cur); return null; }
            if (top > g.ct + EPS || j > k) break;
          }
          if (cap !== undefined && j >= cap && (j > k || (!j && top > g.ct + EPS))) { capped = true; break; }
          if (units[j].fl) for (const id of units[j].fl) tryObject(id, i, j, cur, Y + shift + units[j].y, room);
          acc += a;
          j++;
        }
        // Morceau qui tient, mais pas ses notes entières : il reste ici avec le début de sa dernière note.
        // (Sous les objets de la page aussi : la note ne passe pas sur eux.)
        let split = null;
        if (!capped && j < units.length && units[j].fn && Y + shift + units[j].b <= bot(cur) - acc + EPS) split = trySplit(units[j], cur, acc, Math.max(Y + shift + units[j].b, floorOf(cur)));
        let jj = split ? j + 1 : j;
        if (split && units[j].fl) for (const id of units[j].fl) tryObject(id, i, j, cur, Y + shift + units[j].y, bot(cur) - acc);
        if (jj === units.length) {
          commit(cur, units, k, j);
          if (split) commitSplit(cur, units[j], split);
          keepObjects(cur, jj);
          break;
        }
        if (plain && jj > k && !capped) {
          if (units.length - jj === 1 && jj - k >= 2) jj--;
          if (jj === 1 && k === 0 && Y + units[0].y > g.ct + EPS) jj = 0;
        }
        if (jj <= j) split = null;
        j = jj;
        // (La ligne de l'objet passe elle-même à la page suivante : il y va avec elle.)
        for (const x of lifted) if (x.j >= j) shift += x.by;
        // Le morceau j ne tient pas. S'il commence déjà en haut de la page, plus grand qu'elle : il dépasse.
        const uTop = Y + shift + units[j].y;
        // (Page de titre en tête du document : elle couvre la première page, même mesurée avant d'en
        // prendre la place, par exemple sous les tags du document.)
        if (uTop <= g.ct + EPS || (j === 0 && !g.full) || (i === 0 && cur === 0 && o.cover)) {
          commit(cur, units, k, j);
          if (split) commitSplit(cur, units[j - 1], split);
          keepObjects(cur, j);
          const from = cur;
          while (bot(cur) < Y + shift + units[j].b - EPS && guard++ < 2000) cur++;
          commit(cur, units, j, j + 1);
          if (units[j].fl) for (const id of units[j].fl) tryObject(id, i, j, from, Y + shift + units[j].y, bot(from));
          keepObjects(from, j + 1);
          k = j + 1;
          if (k >= units.length) break;
          continue;
        }
        if (split) {
          commit(cur, units, k, j - 1);
          commitSplit(cur, units[j - 1], split);
        } else commit(cur, units, k, j);
        keepObjects(cur, j);
        const next = reg(cur + 1);
        let target = next.ct;
        if (j === 0) {
          if (beside) { takeBack(cur, beside); beside = null; }
          D += target - (uTop - pushed);
          shift -= pushed;
          pushed = 0;
          Y = t + D;
          opens[i] = 1;
        } else {
          if (units[j].kind === 'row') target += o.repeat(i);
          shift += target - uTop;
          if (!breaks.has(i)) breaks.set(i, []);
          breaks.get(i).push({ j, kind: units[j].kind, target, gapTarget: next.ct, add: target - uTop });
        }
        cur++;
        k = j;
        // (Objets en attente : en haut de la page, à côté de la ligne qui l'ouvre.)
        if (k > 0 && para && units[k].kind === 'line' && pend.length) placeBeside('line', i, k, cur, target, need(units[k], cur, 0));
      }
      lastFlow = i;
      lastBottom = Y + shift + m.height + Math.max(0, m.mb || 0);
      R[i] = Y;
      let r = cur;
      while (r > 0 && reg(r).ct > Y + EPS) r--;
      pageOf[i] = reg(r).page;
      for (const a of ahead) { R[a] = Y; pageOf[a] = pageOf[i]; }
      ahead = [];
      D += shift;
      S[i] = slot;
      t += slot;
    }
    R[n] = t + D;
    for (const a of ahead) pageOf[a] = reg(cur).page;
    // Objets encore en attente : après le texte, l'un sous l'autre.
    if (pend.length) {
      let c = cur;
      let y = R[n];
      for (const p of pend) {
        const f = o.object(p.id);
        while (c <= p.from || (y > reg(c).ct + EPS && y + f.mto + f.h > bot(c) + EPS)) y = Math.max(y, reg(++c).ct);
        y = Math.max(y, reg(c).ct);
        const top = y + f.mto;
        spots.set(p.id, { kind: 'end', i: n, j: 0, r: c, top, left: p.from });
        tail = top + f.h;
        fend[p.i] = Math.max(fend[p.i], tail);
        y = tail + f.mb;
      }
      cur = Math.max(cur, c);
    }
    // Suites de notes après la fin du texte : sur les pages qui suivent.
    for (let guard = 0; withNotes && carry.length && guard < 500; guard++) reg(++cur);
    return { R, breaks, pageOf, opens, alt, S, last: cur, notes: withNotes ? placed : null, fh: withNotes ? fh : null, spots, sides: sides.flat().filter((p) => p && !p.band), fend, tail };
  }

  // Copie de la ligne d'en-tête d'un tableau : même apparence (styles calculés posés sur les cases),
  // sans identifiants ni marques que d'autres outils compteraient.
  const HEAD_PROPS = ['backgroundColor', 'color', 'fontWeight', 'fontStyle', 'fontSize', 'fontFamily', 'letterSpacing', 'textTransform', 'textAlign',
    'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderBottomWidth', 'borderBottomStyle', 'borderBottomColor',
    'borderLeftWidth', 'borderLeftStyle', 'borderLeftColor', 'borderRightWidth', 'borderRightStyle', 'borderRightColor',
    'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'verticalAlign'];
  function fillHeadCopy(copy, row) {
    copy.replaceChildren(...[...row.cells].map((c) => {
      const to = c.cloneNode(true);
      const cs = getComputedStyle(c);
      to.removeAttribute('style');
      for (const p of HEAD_PROPS) to.style[p] = cs[p];
      to.querySelectorAll('*').forEach((el) => {
        el.removeAttribute('id');
        for (const a of [...el.attributes]) if (a.name.startsWith('data-') || a.name === 'class') el.removeAttribute(a.name);
      });
      for (const a of [...to.attributes]) if (a.name !== 'style' && a.name !== 'colspan' && a.name !== 'rowspan') to.removeAttribute(a.name);
      return to;
    }));
  }

  window.FTDecoupage = { measure, jointOf, cutTop, lineStart, linesOf, paginate, fillHeadCopy, isGap, isPlace, EPS };
})();
