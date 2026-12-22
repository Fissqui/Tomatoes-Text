// Pages de l'impression (export PDF, export livre) : tourne dans la page cachée que Chromium met en pages
// (main.js, livre.js), après la composition des paragraphes. Chromium ne sait ni poser une note au bas d'une
// page, ni remplir le bas d'une page dont une image passe à la suivante : le découpage est fait ici, comme à
// l'écran (moteur/decoupage.js), sur la page cachée affichée à la largeur du texte. Chaque fin de page
// devient un intercalaire (.np-gap) qui remplit le bas de la page et force la page suivante ; les notes
// de la page y sont posées, au bas, sous un filet. Une note trop longue continue en tête des notes de la
// page suivante. Le bloc des notes, à la fin du texte, n'est pas imprimé (o.foot faux : les notes restent à
// la fin du texte, interface note).
// run() peut être refait (export livre : pages blanches posées avant les chapitres) : le passage
// d'avant est d'abord défait.
(function () {
  const PX = 96 / 25.4;
  const SAFE = 2; // px laissés au bas de chaque page (arrondis de Chromium)
  const GAP = 1000; // px entre deux pages, dans le calcul seulement
  const ed = () => document.getElementById('editor');
  let done = null; // passage fait : { box }

  const css = document.createElement('style');
  css.textContent = `
  html.np-on #editor *, html.np-on #editor { break-before: auto !important; break-after: auto !important; break-inside: auto !important; orphans: 1 !important; widows: 1 !important; }
  html.np-on #editor [data-pm-out] { position: absolute !important; visibility: hidden !important; }
  html.np-on #editor > [data-pm-alt] { position: relative; left: calc(-1 * var(--pg-shift, 0px)); margin-left: var(--pg-shift, 0px); margin-right: var(--pg-shift, 0px); }
  html.np-foot #editor > .ft-footnotes { display: none !important; }
  html.np-on #editor .np-gap { display: block; position: relative; margin: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; text-indent: 0 !important; break-after: page !important; }
  html.np-on #editor .np-gap.np-end { break-after: auto !important; }
  html.np-on #editor .np-top { margin-top: 0 !important; }
  html.np-on #editor .np-bottom { margin-bottom: 0 !important; }
  html.np-on #editor tr.np-gap { display: table-row; }
  html.np-on #editor tr.np-gap > td { position: relative; padding: 0 !important; border: 0 !important; background: none !important; }
  #editor .np-notes { position: absolute; bottom: 0; font-size: 0.8em; line-height: 1.45; text-indent: 0; text-align: left; font-weight: normal; font-style: normal; text-transform: none; letter-spacing: normal; color: #1f1f1f; }
  #editor .np-notes::before { content: ''; position: absolute; left: 0; top: -0.8em; width: 30%; border-top: 0.75pt solid #777; }
  #editor .np-note { display: flow-root; position: relative; padding-left: 2em; margin: 0; }
  #editor .np-note, #editor .np-note :not(.ft-math, .ft-math *) { font-size: inherit !important; }
  #editor .np-note .ft-math { font-size: 1.25em; }
  #editor :is(.np-note > div, .np-clip) { margin: 0 !important; }
  #editor .np-note > .np-n { position: absolute; left: 0; width: 1.4em; text-align: right; }
  #editor .np-clip { overflow: hidden; }
  #editor .np-split { margin-top: 0 !important; text-indent: 0 !important; }
  #editor .np-cut { margin-bottom: 0 !important; text-align-last: justify; }
  #editor .np-cut:not([style*="text-align"]):is(p) { text-align-last: auto; }
  `;
  document.head.append(css);

  // ----- Passage d'avant défait -----

  function undo() {
    const root = ed();
    for (const g of [...root.querySelectorAll('.np-gap, .np-head')]) g.remove();
    for (const t of [...root.querySelectorAll('.np-top, .np-bottom')]) t.classList.remove('np-top', 'np-bottom');
    // Paragraphes coupés : la suite revient dans le premier morceau.
    for (const b of [...root.querySelectorAll('[data-np-split]')].reverse()) {
      const a = b.previousElementSibling;
      if (a && a.hasAttribute('data-np-cut')) {
        a.append(...b.childNodes);
        a.removeAttribute('data-np-cut');
        a.classList.remove('np-cut');
        b.remove();
        a.normalize();
      }
    }
    document.documentElement.classList.remove('np-on', 'np-foot');
    done = null;
  }

  // ----- Notes -----

  // Lignes d'un élément : { top, bottom } (px, à l'écran).
  const range = document.createRange();
  function lines(el) {
    const rects = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let x = w.nextNode(); x; x = w.nextNode()) {
      let list;
      if (x.nodeType === 3) {
        if (!x.data.length) continue;
        range.selectNodeContents(x);
        list = range.getClientRects();
      } else if (x.tagName === 'IMG' || x.tagName === 'BR') list = [x.getBoundingClientRect()];
      else continue;
      for (const r of list) if (r.height > 0) rects.push({ top: r.top, bottom: r.bottom });
    }
    rects.sort((a, b) => a.top - b.top);
    const out = [];
    for (const r of rects) {
      const last = out[out.length - 1];
      if (last && r.top < last.bottom - 2) last.bottom = Math.max(last.bottom, r.bottom);
      else out.push({ ...r });
    }
    for (let i = 1; i < out.length; i++) out[i].top = (out[i - 1].bottom + out[i].top) / 2;
    return out;
  }

  // Une note imprimée : numéro, puis le texte de la note.
  function noteEl(li, n) {
    const d = document.createElement('div');
    d.className = 'np-note';
    const num = document.createElement('span');
    num.className = 'np-n';
    num.textContent = n + '.';
    const body = document.createElement('div');
    body.innerHTML = li.innerHTML;
    body.style.cssText = li.style.cssText;
    d.append(num, body);
    return d;
  }
  // Couche des notes d'une page, avec l'alignement et les couleurs donnés au bloc des notes.
  function notesEl(box) {
    const d = document.createElement('div');
    d.className = 'np-notes';
    d.style.cssText = box.style.cssText;
    return d;
  }

  // ----- Coupures -----

  const HEAD = 'data-np-tete'; // objet passé en tête de page, devant la ligne qui l'ouvre (objects)

  // Début de la ligne n° line d'un bloc de texte : un endroit avant lequel rien de la ligne ne se trouve
  // (remonté hors des éléments dont c'est le début : ligne composée…).
  function lineStartPoint(el, line) {
    const at = window.FTDecoupage.lineStart(el, line);
    if (!at) return null;
    let node = at.node;
    let offset = at.offset;
    if (offset < 0) { offset = [...node.parentNode.childNodes].indexOf(node); node = node.parentNode; }
    // (Objet posé devant cette ligne, en tête de page : elle commence avant lui.)
    const heads = () => { while (offset > 0 && node.childNodes[offset - 1].nodeType === 1 && node.childNodes[offset - 1].hasAttribute(HEAD)) offset--; };
    if (node.nodeType === 1) heads();
    while (node !== el && offset === 0 && node.parentNode) {
      offset = [...node.parentNode.childNodes].indexOf(node);
      node = node.parentNode;
      heads();
    }
    return { node, offset };
  }

  // Intercalaire avant le morceau qui ouvre une page : un élément de bloc (ou une ligne de tableau).
  function gapBefore(target) {
    let g;
    if (target.tagName === 'TR') {
      g = document.createElement('tr');
      const td = document.createElement('td');
      // (Le nombre exact de colonnes : au-delà, le tableau en aurait d'autres, vides, et les siennes seraient réduites.)
      td.colSpan = Math.max(1, ...[...target.closest('table').rows].filter((x) => !x.classList.contains('np-gap')).map((x) => [...x.cells].reduce((c, y) => c + y.colSpan, 0)));
      g.append(td);
    } else g = document.createElement('div');
    g.className = 'np-gap';
    g.setAttribute('aria-hidden', 'true');
    target.before(g);
    // Le bloc qui ouvre la page la commence sans sa marge du haut (comme une coupure ordinaire : le
    // découpage a compté la page à partir de son bord).
    // Le bloc qui finit la page, sans sa marge du bas : elle ferait passer l'intercalaire, et la coupure,
    // sur la page suivante.
    if (target.tagName !== 'TR') {
      target.classList.add('np-top');
      if (g.previousElementSibling) g.previousElementSibling.classList.add('np-bottom');
    }
    // (Même page nommée que ce qui précède : un changement ajouterait une page.)
    const prev = g.previousElementSibling;
    if (prev && g.parentElement === ed()) g.style.page = getComputedStyle(prev).page;
    return g;
  }

  // Paragraphe coupé avant sa ligne n° line : le reste passe dans une copie du paragraphe, après lui.
  function splitAt(el, line) {
    const p = lineStartPoint(el, line);
    if (!p) return null;
    const r = document.createRange();
    r.setStart(p.node, p.offset);
    r.setEnd(el, el.childNodes.length);
    const rest = el.cloneNode(false);
    rest.removeAttribute('id');
    for (const a of [...rest.attributes]) if (a.name.startsWith('data-lv')) rest.removeAttribute(a.name);
    rest.append(r.extractContents());
    rest.setAttribute('data-np-split', '');
    rest.classList.add('np-split');
    if (el.tagName === 'LI') { rest.style.listStyleType = 'none'; rest.style.counterIncrement = 'list-item 0'; }
    el.setAttribute('data-np-cut', '');
    el.classList.add('np-cut');
    el.after(rest);
    return rest;
  }

  // ----- Objets à côté du texte -----
  // (Comme à l'écran : celui qui ne tient pas au bas de sa page passe seul en haut de la suivante, et le texte
  // remplit la page d'avant. Ici, la page cachée ne sert qu'à l'impression : l'objet y est vraiment déplacé.)
  const SIDE = '[data-wrap="gauche"], [data-wrap="droite"]';
  const objectOf = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const px = (v) => parseFloat(v) || 0;
    const mt = px(cs.marginTop);
    const ml = px(cs.marginLeft);
    const mr = px(cs.marginRight);
    return { side: cs.float === 'right' ? 'droite' : 'gauche', w: Math.max(0, r.width + ml + mr), h: r.height, mt, mb: px(cs.marginBottom), mto: Math.max(0, Math.min(mt, 5)), ml, mr, lo: 0 };
  };

  // Découpage du texte tel qu'il est dans la page cachée. o : voir run. stay (objets qui restent avec leur ligne,
  // même s'ils la font passer à la page suivante), outs (objets sortis du texte le temps de trouver leur place :
  // élément → ses dimensions ; ils passent à la page suivante), known (mesures déjà faites : bloc → mesure).
  // Renvoie null s'il n'y a rien à découper.
  function layout(o, box, lis, stay, outs = new Map(), known = null) {
    const root = ed();
    const D = window.FTDecoupage;
    const turned = new Set(o.turned || []); // pages tournées (numéros à partir de 0)
    const heightOf = (r) => (turned.has(r) ? o.turnedHeight : o.height) * PX;
    // Les blocs (sans le bloc des notes), mesurés avant toute coupure.
    document.documentElement.classList.add('np-on');
    document.documentElement.classList.toggle('np-foot', !!box);
    for (const el of root.querySelectorAll(':scope > [data-pm-alt]')) el.removeAttribute('data-pm-alt');
    // (En-tête répété d'un tableau : remis en tête du corps ; il est recopié à chaque coupure.)
    for (const t of root.querySelectorAll('table > thead')) {
      const body = t.tBodies[0];
      if (!body) continue;
      const pad = body.rows[0] && body.rows[0].style.display === 'none' ? body.rows[0] : null;
      if (pad) pad.remove();
      body.prepend(...t.rows);
      t.tHead.remove();
    }
    const blocks = [...root.children].filter((el) => {
      if (el === box) return false;
      const { display, position } = getComputedStyle(el);
      return outs.has(el) || (display !== 'none' && !/^(absolute|fixed)$/.test(position));
    });
    const n = blocks.length;
    if (!n) return null;
    const y0 = window.scrollY;
    const top = (el) => el.getBoundingClientRect().top + y0;
    const tops = blocks.map(top);
    const end = root.getBoundingClientRect().bottom + y0 - (parseFloat(getComputedStyle(root).paddingBottom) || 0);
    for (let i = n - 1; i >= 0; i--) if (outs.has(blocks[i])) tops[i] = i + 1 < n ? tops[i + 1] : end;
    const read = (el) => {
      let m = known && known.get(el);
      if (!m) { m = D.measure(el, 1); if (known) known.set(el, m); }
      return { ...m, units: m.units.map((u) => ({ ...u })) };
    };
    const meas = blocks.map(read);
    // Page de titre : elle occupe sa page entière ; un dépassement d'une fraction de pixel (arrondis)
    // ne doit pas la faire déborder sur une page blanche.
    const fit = heightOf(0) - SAFE - 1;
    blocks.forEach((el, i) => {
      if (!el.classList.contains('ft-cover')) return;
      const h = Math.min(meas[i].height, fit);
      meas[i] = { height: h, mt: 0, mb: 0, units: [{ y: 0, b: h, kind: 'start', at: el }] };
      if (i + 1 < n) tops[i + 1] = Math.min(tops[i + 1], tops[i] + fit);
    });
    // Objets : ceux d'une ligne (units[].fl), et ceux du premier niveau, hors du fil du texte. (Plus haut qu'une
    // page : il reste avec sa ligne ou dans le fil du texte.)
    const geo = new Map();
    const boxes = new Set();
    const fits = (g) => g.mto + g.h <= fit;
    const anchor = ({ units }, blockTop) => units.forEach((u, j) => {
      if (!u.fl) return;
      const next = units[j + 1];
      if (next) {
        // (Objet devant la ligne qui ouvre une page : il la suit, et non la ligne au-dessus de lui.)
        const topOf = (x) => x.el.getBoundingClientRect().top + y0 - blockTop - objectOf(x.el).mt;
        const heads = u.fl.filter((x) => x.el.hasAttribute(HEAD) && topOf(x) > u.y + 8);
        if (heads.length) {
          next.y = Math.min(next.y, ...heads.map(topOf));
          next.fl = heads.map((x) => ({ ...x, low: false })).concat(next.fl || []);
          u.fl = u.fl.filter((x) => !heads.includes(x));
        }
      }
      const list = [];
      for (const x of u.fl) {
        const g = outs.get(x.el) || objectOf(x.el);
        const fixed = stay.has(x.el);
        if (!fits(g) || fixed) u.b = Math.max(u.b, x.el.getBoundingClientRect().bottom + y0 - blockTop);
        if (fits(g)) {
          // (Accroché au milieu de sa ligne : il se pose sous elle.)
          const low = x.low === null ? g.w > x.room + 1 : x.low;
          g.lo = low ? x.end - u.y : 0;
          geo.set(x.el, { ...g, fixed });
          list.push(x.el);
        }
      }
      u.fl = list.length ? list : undefined;
    });
    blocks.forEach((el, i) => {
      if (el.matches(SIDE) && (outs.has(el) || getComputedStyle(el).float !== 'none')) {
        const g = outs.get(el) || objectOf(el);
        if (!fits(g)) return;
        if (stay.has(el)) {
          const next = meas[i + 1];
          if (next) next.units[0].b = Math.max(next.units[0].b, tops[i] + g.h - tops[i + 1]);
        }
        geo.set(el, { ...g, fixed: stay.has(el) });
        boxes.add(i);
        meas[i] = { height: 0, mt: 0, mb: 0, loose: true, units: [{ y: 0, b: 0, kind: 'start', at: el, fl: [el] }] };
        return;
      }
      anchor(meas[i], tops[i]);
    });
    // Bloc à la largeur d'une page tournée, comme à l'écran (moteur/visibles.js, altOf).
    const wide = new Map();
    const altOf = (i) => {
      const el = blocks[i];
      if (outs.has(el) || meas[i].loose) return null;
      let a = wide.get(i);
      if (!a) {
        const pct = el.matches('.ft-table, .ft-callout, pre.ft-code') ? /^([\d.]+)%$/.exec(el.style.width || '') : null;
        const value = pct ? pct[1] : '';
        el.setAttribute('data-pm-alt', value);
        const m = D.measure(el, 1);
        anchor(m, top(el));
        el.removeAttribute('data-pm-alt');
        a = { m, slot: Math.max(0, (i + 1 < n ? tops[i + 1] : end) - tops[i] - meas[i].height + m.height), value };
        wide.set(i, a);
      }
      return a;
    };
    // Notes : mesurées dans une couche à la largeur du texte (celle des notes posées).
    const cs = getComputedStyle(root);
    const ox = root.getBoundingClientRect().left + (parseFloat(cs.paddingLeft) || 0);
    const width = root.getBoundingClientRect().width - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const layer = notesEl(box || root);
    layer.style.cssText += ';position:absolute;left:0;top:0;bottom:auto;visibility:hidden;width:' + width + 'px';
    root.append(layer);
    const notes = new Map();
    lis.forEach((li, k) => {
      const el = noteEl(li, k + 1);
      layer.append(el);
      notes.set(li.dataset.fn, { el, n: k + 1 });
    });
    for (const nt of notes.values()) {
      const r = nt.el.getBoundingClientRect();
      nt.h = r.height;
      nt.cuts = lines(nt.el).slice(1).map((l) => l.top - r.top).filter((y) => y > 1);
    }
    const sep = Math.round((parseFloat(getComputedStyle(layer).fontSize) || 12) * 1.4);
    layer.remove();
    // Règles de chaque bloc.
    const isCover = (el) => el.classList.contains('ft-cover');
    const keep = (i) => {
      const el = blocks[i];
      const prev = blocks[i - 1];
      if (!i) return false;
      if (isCover(prev) || el.classList.contains('lv-blanc') || prev.classList.contains('lv-blanc')) return true;
      if (el.classList.contains('lv-chap') && !el.classList.contains('lv-premier')) return true;
      if (o.keep && el.hasAttribute('data-pg-start')) return true;
      if (o.chapters && el.matches(o.chapters > 1 ? 'h1, h2' : 'h1') && !el.classList.contains('ft-title')) return true;
      return false;
    };
    const starts = []; // haut de chaque page
    const result = D.paginate({
      n,
      head: tops[0],
      slot: (i) => (i + 1 < n ? tops[i + 1] : end) - tops[i],
      meas: (i) => meas[i],
      keep,
      legend: (i) => blocks[i].matches('p.ft-legend') && i + 1 < n && blocks[i + 1].tagName === 'TABLE',
      withNext: (i) => /^H[1-6]$/.test(blocks[i].tagName),
      repeat: (i) => {
        const t = blocks[i];
        if (t.tagName !== 'TABLE' || !t.hasAttribute('data-header') || !t.hasAttribute('data-repeat') || !t.rows[0]) return 0;
        return t.rows[0].getBoundingClientRect().height;
      },
      // (Pages écartées, comme à l'écran : la marge d'un bloc qui finit au bas d'une page ne compte pas sur la suivante.)
      region: (r) => {
        while (starts.length <= r) starts.push(starts.length ? starts[starts.length - 1] + heightOf(starts.length - 1) + GAP : 0);
        return { page: r, ct: starts[r], cb: starts[r] + heightOf(r) - SAFE, full: true, turned: turned.has(r) };
      },
      alt: turned.size ? altOf : null,
      note: (id) => notes.get(id) || null,
      sep,
      width,
      box: (i) => (boxes.has(i) ? blocks[i] : null),
      object: (el) => geo.get(el),
      // (Les mêmes paragraphes qu'à l'écran : moteur/visibles.js, canHost.)
      para: (i) => blocks[i].tagName === 'P' && !blocks[i].matches('.ft-legend, [data-lettrine], [data-ligne-image]:not([data-ligne-image=""])'),
      out: [...outs.keys()]
    });
    blocks.forEach((el, i) => { if (result.alt[i]) { meas[i] = wide.get(i).m; el.setAttribute('data-pm-alt', wide.get(i).value); } });
    return { blocks, n, tops, meas, notes, result, geo, heightOf, turned, width, ox, top };
  }
  const footLis = (o) => {
    const box = o.foot === false ? null : ed().querySelector(':scope > .ft-footnotes');
    return { box, lis: box ? [...box.querySelectorAll('li[data-fn]')] : [] };
  };

  // Objets qui ne tiennent pas au bas de leur page, passés à la suivante : avant la composition des paragraphes
  // (un paragraphe à côté d'un objet garde les lignes du navigateur). Page après page : les objets d'une page qui
  // doivent la quitter sortent du texte, qui reprend toute sa largeur ; ils se posent ensuite, à l'endroit où la
  // page suivante commence. Ils restent alors avec leur ligne (stays).
  let stays = new Set();
  function objects(o = {}) {
    stays = new Set();
    if (!window.FTDecoupage || !ed().querySelector(SIDE)) return 0;
    const { box, lis } = footLis(o);
    const known = new Map();
    const outs = new Map();
    let moved = 0;
    // Blocs à remesurer : ceux à côté desquels un objet était, ou est maintenant.
    const forget = (l, list) => {
      const rects = list.map((el) => el.getBoundingClientRect());
      const y0 = Math.min(...rects.map((r) => r.top)) + window.scrollY - 60;
      const y1 = Math.max(...rects.map((r) => r.bottom)) + window.scrollY + 60;
      for (const b of l.blocks) {
        const r = b.getBoundingClientRect();
        if (r.bottom + window.scrollY >= y0 && r.top + window.scrollY <= y1) known.delete(b);
      }
      for (const el of list) for (const b of l.blocks) if (b.contains(el)) known.delete(b);
    };
    for (let turn = 0; turn < 2000; turn++) {
      const l = layout(o, box, lis, stays, outs, known);
      if (!l || !l.result.spots.size) break;
      const first = Math.min(...[...l.result.spots.values()].map((sp) => sp.r));
      // (Un seul endroit à la fois : les objets posés là changent les lignes d'après, où d'autres se posent.)
      const onFirst = [...l.result.spots].filter(([, sp]) => sp.r === first);
      const host = onFirst.reduce((a, [, sp]) => (sp.i < a.i || (sp.i === a.i && sp.j < a.j) ? sp : a), onFirst[0][1]);
      const spots = onFirst.filter(([, sp]) => sp.i === host.i && sp.j === host.j);
      // (Avec ceux qui quittent aussi une page d'avant, pour une page plus loin.)
      const fresh = [...l.result.spots].filter(([el, sp]) => sp.left < first && !outs.has(el)).map(([el]) => el);
      if (fresh.length) {
        forget(l, fresh);
        for (const el of fresh) {
          // (Largeur et texte gardés : ils peuvent dépendre du bloc où il se trouve.)
          const cs = getComputedStyle(el);
          const keep = { 'font-size': cs.fontSize, 'line-height': cs.lineHeight, 'text-align': cs.textAlign, 'text-indent': '0', width: el.getBoundingClientRect().width + 'px' };
          for (const [k, v] of Object.entries(keep)) el.style.setProperty(k, v);
          outs.set(el, l.geo.get(el));
        }
        for (const el of fresh) el.setAttribute('data-pm-out', '');
        continue;
      }
      // (Tous les endroits sont repérés avant de déplacer le premier.)
      const list = [];
      const marks = new Map(); // endroit → dernière marque posée (plusieurs objets au même endroit : dans l'ordre)
      for (const [el, sp] of spots) {
        const mark = document.createComment('');
        const key = sp.kind + sp.i + ':' + sp.j;
        const prev = marks.get(key);
        marks.set(key, mark);
        if (prev) prev.after(mark);
        else if (sp.kind === 'line' && sp.alone) {
          // (Seul sur sa page : le paragraphe est coupé en deux autour de lui.)
          const u = l.meas[sp.i].units[sp.j];
          const rest = splitAt(u.at, u.line);
          if (rest) rest.before(mark); else l.blocks[sp.i].after(mark);
        } else if (sp.kind === 'line') {
          const u = l.meas[sp.i].units[sp.j];
          const p = lineStartPoint(u.at, u.line);
          if (p) {
            const r = document.createRange();
            r.setStart(p.node, p.offset);
            // (Au premier niveau du paragraphe, et non dans un mot en italique ou un lien, coupé là en deux.)
            if (p.node === u.at || p.node.parentNode === u.at) r.insertNode(mark);
            else {
              r.setEnd(u.at, u.at.childNodes.length);
              const rest = r.extractContents();
              u.at.append(mark, rest);
            }
          } else l.blocks[sp.i].prepend(mark);
        } else if (sp.kind === 'para' && !sp.alone) l.blocks[sp.i].prepend(mark);
        else if (sp.kind === 'block' || sp.kind === 'para') l.blocks[sp.i].before(mark);
        else if (box) box.before(mark); else ed().append(mark);
        list.push([el, sp, mark]);
      }
      for (const [el, sp, mark] of list) {
        const g = l.geo.get(el);
        for (const b of l.blocks) if (b.contains(el)) known.delete(b);
        el.style.setProperty('margin-top', g.mto + 'px', 'important');
        let put = el;
        if (sp.alone || sp.kind === 'block' || sp.kind === 'end') {
          // (Dans une bande, qui garde sa marge du haut en tête de page.)
          put = document.createElement('div');
          put.style.cssText = `padding: ${g.mto}px 0 0; text-indent: 0`;
          put.append(el);
          el.style.setProperty('margin-top', '0', 'important');
          el.style.setProperty('float', 'none', 'important');
          el.style.setProperty('margin-left', g.side === 'droite' ? 'auto' : g.ml + 'px', 'important');
          el.style.setProperty('margin-right', g.side === 'droite' ? g.mr + 'px' : 'auto', 'important');
        }
        mark.replaceWith(put);
        el.toggleAttribute(HEAD, sp.kind === 'line' && !sp.alone);
        el.removeAttribute('data-pm-out');
        outs.delete(el);
        stays.add(el);
        moved++;
      }
      forget(l, list.map(([el]) => el));
    }
    document.documentElement.classList.remove('np-foot');
    return moved;
  }

  // Page tournée : page nommée « ft-tournee » (pdf.js) pour tout ce qui se trouve entre deux fins de page, la
  // seconde comprise.
  function name(node, from, to) {
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    for (const c of node.children) {
      if (from && (c === from || (after(c, from) && !c.contains(from)))) continue;
      if (c !== to && after(to, c)) break;
      if ((from && c.contains(from)) || (c !== to && c.contains(to))) name(c, from, to);
      else c.style.page = 'ft-tournee';
    }
  }

  // o : { height (mm, hauteur de la zone de texte d'une page), turned (numéros des pages tournées), turnedHeight (la leur), keep (pages qui restent en place),
  // chapters (nouvelle page avant les titres de niveau 1, ou 1 et 2), foot (faux : notes à la fin du texte) }.
  function run(o = {}) {
    if (done) undo();
    const root = ed();
    const { box, lis } = footLis(o);
    if (!window.FTDecoupage) return { notes: 0 };
    const D = window.FTDecoupage;
    // (Objet qui doit encore changer de page, une fois les paragraphes composés : il emmène sa ligne.)
    const stay = new Set(stays);
    let l = null;
    for (let turn = 0; turn < 6; turn++) {
      l = layout(o, box, lis, stay);
      if (!l || !l.result.spots.size) break;
      for (const el of l.result.spots.keys()) stay.add(el);
    }
    if (!l) { undo(); return { notes: 0 }; }
    const { blocks, n, meas, notes, result, heightOf, turned, width, ox, top } = l;
    // Fins de page : avant un bloc (place ajoutée avant lui), ou dans un bloc (coupure). Dans l'ordre du
    // texte : { page (page qui finit), at (élément de bloc ou ligne de tableau qui ouvre la suivante, ou
    // { el, line } : ligne d'un paragraphe), head (ligne d'en-tête à recopier) }.
    const ends = [];
    let page = 0;
    for (let i = 0; i < n; i++) {
      while (page < result.pageOf[i]) ends.push({ page: page++, at: blocks[i] });
      for (const br of result.breaks.get(i) || []) {
        const u = meas[i].units[br.j];
        const at = u.kind === 'line' && u.line ? { el: u.at, line: u.line } : u.at;
        const head = u.kind === 'row' && br.target > br.gapTarget + D.EPS ? blocks[i].rows[0] : null;
        ends.push({ page: page++, at, head });
      }
    }
    // (Pages de suites de notes après la fin du texte.)
    while (page < result.last) ends.push({ page: page++, at: null });
    // Intercalaires posés de la fin vers le début (les lignes d'un paragraphe restent comptées comme mesurées).
    const gaps = new Array(ends.length);
    let tail = null; // (intercalaires des pages de suites de notes, à la fin, dans l'ordre)
    for (let k = ends.length - 1; k >= 0; k--) {
      const e = ends[k];
      let target = e.at;
      if (target && !(target instanceof Element)) target = splitAt(target.el, target.line);
      if (target && e.head && target.tagName === 'TR') {
        const copy = e.head.cloneNode(true);
        copy.classList.add('np-head');
        copy.removeAttribute('id');
        copy.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
        target.before(copy);
        target = copy;
      }
      if (target) gaps[k] = gapBefore(target);
      else {
        const g = document.createElement('div');
        g.className = 'np-gap';
        if (tail) tail.before(g); else root.append(g);
        tail = g;
        gaps[k] = g;
      }
    }
    const last = document.createElement('div');
    last.className = 'np-gap np-end';
    root.append(last);
    gaps.push(last);
    // Hauteurs, de haut en bas : chaque intercalaire remplit le bas de sa page (moins la marge de sûreté) ;
    // la page suivante commence juste après lui. Les notes de la page y sont posées.
    const shift = parseFloat(getComputedStyle(root).getPropertyValue('--pg-shift')) || 0;
    let start = 0;
    gaps.forEach((g, r) => {
      const cell = g.tagName === 'TR' ? g.firstChild : g;
      const gt = top(g);
      const h = Math.max(0, start + heightOf(r) - SAFE - gt);
      cell.style.height = h + 'px';
      const list = result.notes[r] || [];
      if (list.length) {
        const box2 = notesEl(box);
        box2.style.left = (ox - cell.getBoundingClientRect().left) + 'px';
        box2.style.width = width - (turned.has(r) ? 2 * shift : 0) + 'px';
        for (const p of list) {
          const nt = notes.get(p.id);
          if (!nt) continue;
          const el = noteEl(lis[nt.n - 1], nt.n);
          if (p.y0 > 0.5 || p.y1 < nt.h - 0.5) {
            // Partie d'une note coupée (sans numéro pour la suite).
            const clip = document.createElement('div');
            clip.className = 'np-clip';
            clip.style.height = (p.y1 - p.y0) + 'px';
            el.style.marginTop = -p.y0 + 'px';
            if (p.y0 > 0.5) el.firstChild.textContent = '';
            clip.append(el);
            box2.append(clip);
          } else box2.append(el);
        }
        cell.append(box2);
      }
      start = gt + h;
    });
    for (const r of turned) if (r < gaps.length) name(root, gaps[r - 1] || null, gaps[r]);
    done = { box };
    return { notes: lis.length, pages: ends.length + 1 };
  }

  window.FTNotesPied = { objects, run, undo };
})();
