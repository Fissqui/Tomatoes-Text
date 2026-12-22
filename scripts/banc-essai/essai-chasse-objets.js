// Chasse aux défauts de placement : un robot déplace, redimensionne, habille, légende, supprime les objets
// (images, tableaux, encadrés, citations, blocs de code, zones de texte, formules, graphiques) à la souris,
// et tape du texte entre deux gestes, dans des documents tirés au hasard. Après chaque action, des règles
// que toute mise en page doit tenir sont vérifiées sur ce qui est affiché :
// - aucune ligne de texte ni de note hors de la zone de texte d'une page (ni sur la marge du bas) ;
// - un objet qui tient sur une page n'est jamais à cheval sur deux pages, ni hors de la feuille ;
// - le texte ne passe pas sous un objet (sauf devant ou derrière le texte), deux objets ne se recouvrent pas ;
// - pas de grand blanc en bas d'une page quand la suite y tiendrait ;
// - la page se tient : la même après une attente, après une nouvelle mesure complète, et après avoir
//   enregistré puis rouvert le document (rien ne bouge seul) ;
// - un geste = une étape d'annulation au plus ; l'objet lâché est là où son double était ;
// - rien ne reste du geste (double, trait, classes) ; le document s'enregistre et se rouvre à l'identique ;
// - tout annuler rend le document de départ, tout rétablir rend le document final.
// Chaque défaut est écrit avec sa graine, son document et ses actions (CHASSE_GRAINE et CHASSE_SUITE le rejouent).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-chasse-objets.js
// Sans réglage, il rejoue des suites qui montraient un défaut avant la 2.6.9. Pour en chercher d'autres :
// CHASSE_GRAINE=<nombre>, CHASSE_N=<suites> (4), CHASSE_ACTIONS=<actions par suite> (6), CHASSE_SUITE=<n>
// (une seule suite), CHASSE_RAPPORT=<fichier .json>, CHASSE_VUES=<dossier> (une vue par défaut).
const fs = require('fs');
const path = require('path');

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ----- Documents tirés au hasard -----

const WORDS =
  'le jardin garde au matin une lumière claire et chaque plante y trouve sa place entre les allées de gravier où passent les visiteurs qui prennent des notes avec soin puis reviennent quand la saison change vraiment'.split(
    ' '
  );

function makeDoc(rand, img, { blocks = 26, objects = 7 } = {}) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const words = (n) => {
    const w = [];
    for (let i = 0; i < n; i++) w.push(pick(WORDS));
    w[0] = w[0][0].toUpperCase() + w[0].slice(1);
    return w.join(' ') + '.';
  };
  let notes = 0;
  const text = (n) => {
    const t = words(n);
    if (rand() < 0.12) {
      notes++;
      return t + `<sup class="ft-fn-ref" data-fn="n${notes}" contenteditable="false">${notes}</sup>`;
    }
    return rand() < 0.2 ? t.replace(/^(\S+ \S+)/, '<b>$1</b>') : t;
  };
  const para = () => `<p${rand() < 0.3 ? ' style="text-align: justify"' : ''}>${text(pick([6, 14, 40, 70, 110, 160]))}</p>`;
  const image = (wrap) => {
    const w = int(18, 70);
    const cap = rand() < 0.3 ? ' data-caption="bas" data-num="figure"' : '';
    const style = [`width: ${w}%`];
    if ((wrap === 'gauche' || wrap === 'droite') && rand() < 0.4) style.push(`--mx: ${int(1, Math.max(2, 95 - w))}%`);
    const inner = `<img src="${pick(img)}" alt="">` + (cap ? '<span class="ft-caption" contenteditable="true">Vue du jardin</span>' : '');
    return `<span class="ft-image" contenteditable="false"${wrap ? ` data-wrap="${wrap}"` : ''}${cap} style="${style.join('; ')}">${inner}</span>`;
  };
  const table = (extra = '') => {
    const cols = int(2, 4);
    const rows = pick([2, 3, 4, 6, 14]);
    let h = `<table class="ft-table"${extra}><tbody>`;
    for (let r = 0; r < rows; r++) {
      h += '<tr>';
      for (let c = 0; c < cols; c++) h += r ? `<td>${words(int(1, 5))}</td>` : `<th>${words(1)}</th>`;
      h += '</tr>';
    }
    return h + '</tbody></table>';
  };
  const inside = (n) => Array.from({ length: n }, () => `<p>${words(int(6, 40))}</p>`).join('');
  const side = () => ` data-wrap="${pick(['gauche', 'droite'])}" style="width: ${int(28, 55)}%"`;
  const object = () =>
    pick([
      () => image(''),
      () => image(''),
      // (Accrochée au milieu d'une phrase ; seule sur sa ligne, avec des lignes vides après elle.)
      () => `<p style="text-align: justify">${words(int(20, 70))} ${image(pick(['gauche', 'droite']))}${text(int(20, 90))}</p>`,
      () =>
        `<p style="text-align: justify">${words(int(30, 90))} <i>${words(int(4, 20))}</i>${image(pick(['gauche', 'droite']))} ${text(int(10, 60))}</p>`,
      () => `<p data-ligne-image="seule">${image(pick(['gauche', 'droite']))}</p>` + '<p></p>'.repeat(int(0, 6)),
      () => `<p>${image(pick(['gauche', 'droite']))}${text(int(30, 120))}</p>`,
      () => `<p>${image(pick(['gauche', 'droite']))}${text(int(30, 120))}</p>`,
      () => `<p>${image(pick(['devant', 'derriere']))}${text(int(30, 80))}</p>`,
      () => table(),
      () => table(side()),
      () => `<blockquote class="ft-callout" data-look="fond" data-color="vert">${inside(int(1, 4))}</blockquote>`,
      () => `<blockquote class="ft-callout" data-look="trait" data-color="bleu"${side()}>${inside(int(1, 2))}</blockquote>`,
      () => `<blockquote class="ft-callout ft-quote">${inside(int(1, 2))}<p class="ft-quote-src">Auteur</p></blockquote>`,
      () => `<blockquote>${inside(int(1, 3))}</blockquote>`,
      () =>
        `<pre class="ft-code" data-lang="python"><code>${Array.from({ length: pick([3, 8, 22]) }, (_, i) => `valeur_${i} = calcul(${i})`).join('\n')}</code></pre>`,
      () =>
        `<blockquote class="ft-callout ft-textbox" data-wrap="devant" style="width: ${int(20, 45)}%; --x: ${int(0, 300)}px; --y: ${int(-40, 80)}px"><p>${words(int(3, 14))}</p></blockquote>`,
      () => '<div class="ft-math" contenteditable="false" data-latex="\\frac{a}{b}+\\sum_{i=1}^{n} x_i" data-display="1"></div>'
    ])();
  const out = ['<h1 class="ft-title">Carnet du jardin</h1>'];
  const at = new Set();
  while (at.size < objects) at.add(int(1, blocks - 1));
  for (let i = 0; i < blocks; i++) {
    if (at.has(i)) out.push(object());
    const r = rand();
    if (r < 0.1) out.push(`<h2>${words(int(2, 5))}</h2>`);
    else if (r < 0.17) out.push(`<ul>${Array.from({ length: int(2, 5) }, () => `<li>${words(int(3, 22))}</li>`).join('')}</ul>`);
    else out.push(para());
  }
  if (notes) {
    out.push(
      '<div class="ft-footnotes"><ol>' +
        Array.from({ length: notes }, (_, i) => `<li data-fn="n${i + 1}">${words(int(4, 30))}</li>`).join('') +
        '</ol></div>'
    );
  }
  return out.join('');
}

// ----- Outils posés dans la page -----

function install() {
  const M = window.FTMoteur;
  const mount = M.view.dom;
  const pg = document.getElementById('page');
  const OBJ = '.ft-image, table.ft-table, blockquote.ft-callout, pre.ft-code, .ft-math-block, div.ft-math';
  const wrapOf = (el) => el.dataset.wrap || '';
  const loose = (el) => /^(devant|derriere)$/.test(wrapOf(el));
  const kindOf = (el) =>
    el.matches('.ft-image')
      ? el.classList.contains('ft-chart')
        ? 'graphique'
        : 'image'
      : el.tagName === 'TABLE'
        ? 'tableau'
        : el.tagName === 'PRE'
          ? 'code'
          : el.matches('.ft-textbox')
            ? 'zone'
            : el.matches('.ft-quote')
              ? 'citation'
              : el.tagName === 'BLOCKQUOTE'
                ? 'encadré'
                : 'formule';
  const name = (el) => `${kindOf(el)}${wrapOf(el) ? ' ' + wrapOf(el) : ' par ligne'}`;
  // Objets de premier rang (pas dans un autre objet), affichés.
  const objects = () =>
    [...mount.querySelectorAll(OBJ)].filter((el) => {
      if (el.closest('[data-pm-far], .ft-pg-gap, .ft-footnotes, .ft-endnotes, .ft-img-ghost, .ft-toc, .ft-cover')) return false;
      const up = el.parentElement.closest('.ft-image, table, blockquote, pre');
      return !up;
    });
  window.__co = {
    objects: () =>
      objects().map((el, i) => {
        const r = el.getBoundingClientRect();
        return { i, name: name(el), kind: kindOf(el), wrap: wrapOf(el), l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
      }),
    at: (i) => objects()[i],
    rect(i) {
      const el = objects()[i];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      // (Image avec légende : le milieu de l'image elle-même.)
      const q = ((el.matches('.ft-image') && el.querySelector('img')) || el).getBoundingClientRect();
      return {
        l: r.left,
        t: r.top,
        r: r.right,
        b: r.bottom,
        w: r.width,
        h: r.height,
        name: name(el),
        mx: q.left + q.width / 2,
        my: q.top + q.height / 2
      };
    },
    show(i) {
      const el = objects()[i];
      if (!el) return;
      const w = document.getElementById('workspace');
      const r = el.getBoundingClientRect();
      const wr = w.getBoundingClientRect();
      if (r.top < wr.top + 60 || r.bottom > wr.bottom - 60) w.scrollTop += r.top - wr.top - wr.height / 3;
    },
    view: () => {
      const r = document.getElementById('workspace').getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    },
    column: () => {
      const r = mount.getBoundingClientRect();
      return { l: r.left, r: r.right };
    },
    // (Un style réécrit par le moteur finit par un point-virgule.)
    html: () =>
      window.FTEditor.getHtml()
        .replace(/;"/g, '"')
        .replace(/ style=""/g, ''),
    // Bloc du texte qui finit au-dessus de la hauteur y (l'objet déplacé et les objets libres ne comptent pas).
    above(y, moved) {
      let best = null;
      for (const c of mount.children) {
        if (
          c.hasAttribute('data-pm-far') ||
          c.classList.contains('ft-pg-gap') ||
          c.matches('.ft-footnotes') ||
          c.classList.contains('ProseMirror-widget') ||
          c === moved ||
          c.contains(moved) ||
          wrapOf(c)
        )
          continue;
        const r = c.getBoundingClientRect();
        if (r.height && (r.top + r.bottom) / 2 < y) best = c;
      }
      return best;
    },
    // Trait de dépôt : le bloc qui le précède.
    markAfter() {
      const m = document.querySelector('.ft-img-mark');
      const s = window.FTObjets.selected() || document.querySelector('.ft-moving');
      this.mark = null;
      if (!m || m.hidden || !m.isConnected) return;
      const r = m.getBoundingClientRect();
      const y = r.top + r.height / 2;
      const b = this.above(y, s);
      // (Au milieu d'un paragraphe : l'objet le coupe en deux, son début est alors avant l'objet.)
      const cut = [...mount.children].find(
        (c) => c.tagName === 'P' && c !== s && c.getBoundingClientRect().top < y - 3 && c.getBoundingClientRect().bottom > y + 3
      );
      this.mark = { y, text: b ? b.textContent.slice(0, 60) : '', all: b ? b.textContent.trim() : '', cut: cut ? cut.textContent : null };
    },
    dropAfter() {
      const s = window.FTObjets.selected();
      if (!s || !this.mark) return null;
      let top = s;
      while (top.parentElement !== mount) {
        if (!top.parentElement) return null;
        top = top.parentElement;
      }
      const was = this.mark;
      this.mark = null;
      if (top !== s && top.textContent.trim() !== s.textContent.trim()) return null; // (dans une liste, un encadré…)
      let p = top.previousElementSibling;
      while (
        p &&
        (p.classList.contains('ProseMirror-widget') ||
          p.classList.contains('ft-pg-gap') ||
          wrapOf(p) ||
          (p.dataset.ligneImage !== undefined && p.textContent.trim() !== was.all))
      )
        p = p.previousElementSibling;
      const got = p ? p.textContent.slice(0, 60) : '';
      // (Paragraphe vide au trait : devant ou derrière lui, c'est pareil.)
      if (!was.text.trim() && top.nextElementSibling && top.nextElementSibling.tagName === 'P' && !top.nextElementSibling.textContent.trim())
        return null;
      // (Trait sous un paragraphe vide, ou sous la ligne vide d'une image : sans repère à comparer.)
      if (!was.all) return null;
      // (Sous la fin du texte : à la hauteur du trait, sur des lignes vides ajoutées.)
      const line = top.previousElementSibling;
      if (line && line.dataset.ligneImage !== undefined && Math.abs(top.getBoundingClientRect().top - was.y) < 40) return null;
      // (Paragraphe que l'objet coupait en deux : recollé une fois l'objet parti.)
      if (p && was.all && p.textContent.trim().endsWith(was.all)) return null;
      // (Trait dans le second morceau : l'objet suit le début de ce morceau, recollé au premier.)
      if (p && was.cut) {
        const end = p.textContent.trim().slice(-20);
        if (was.cut.includes(end)) return null;
      }
      return { want: was.cut !== null && was.cut.startsWith(got.trim()) ? got : was.text, got };
    },
    // Texte avant une place du document, sans celui de l'objet déplacé (nombre de caractères) : la ligne visée
    // (au haut du double), puis celle où l'objet est accroché une fois lâché.
    // (Cherchée dans les textes affichés : le double et les repères du geste cachent la page aux clics.)
    lineAt(x, y) {
      const s = window.FTObjets.selected() || document.querySelector('.ft-moving');
      if (!s) return null;
      const range = document.createRange();
      let best = null;
      for (const c of mount.children) {
        if (c === s || c.hasAttribute('data-pm-far') || wrapOf(c)) continue;
        const b = c.getBoundingClientRect();
        if (b.bottom < y - 60 || b.top > y + 60) continue;
        const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
        for (let t = w.nextNode(); t; t = w.nextNode()) {
          if (s.contains(t) || t.parentElement.closest('.ft-pg-gap, .ft-math, [contenteditable="false"]')) continue;
          range.selectNodeContents(t);
          for (const r of range.getClientRects()) {
            const d = 20 * Math.max(0, r.top - y, y - r.bottom) + Math.max(0, r.left - x, x - r.right);
            if (r.width && (!best || d < best.d)) best = { d, t, r };
          }
        }
      }
      if (!best) return null;
      let at = 0;
      let near = Infinity;
      for (let o = 0; o < best.t.length; o++) {
        range.setStart(best.t, o);
        range.setEnd(best.t, o + 1);
        const r = range.getBoundingClientRect();
        const d = 20 * Math.abs(r.top - best.r.top) + Math.abs(r.left - x);
        if (d < near) {
          near = d;
          at = o;
        }
      }
      return this.textBefore(M.view.posAtDOM(best.t, at), s);
    },
    textBefore(pos, s) {
      const doc = M.view.state.doc;
      const at = window.FTObjets.posOf(s);
      const own = at !== null && at < pos && doc.nodeAt(at) ? doc.nodeAt(at).textContent.length : 0;
      return doc.textBetween(0, Math.min(pos, doc.content.size)).length - own;
    },
    lineNow() {
      const s = window.FTObjets.selected();
      const at = s && window.FTObjets.posOf(s);
      return at === null || at === undefined || at === false ? null : this.textBefore(at, s);
    },
    // Autres objets à côté du texte, à la hauteur de l'objet choisi.
    nearby() {
      const s = window.FTObjets.selected();
      const r = s.getBoundingClientRect();
      return [...mount.querySelectorAll('[data-wrap="gauche"], [data-wrap="droite"]')].some((e) => {
        if (e === s || e.contains(s) || s.contains(e)) return false;
        const q = e.getBoundingClientRect();
        return q.height && q.top < r.bottom + 30 && q.bottom > r.top - 30;
      });
    },
    undo: () => PM.history.undoDepth(M.view.state),
    // Relevé de la page : pages des blocs, place de chaque bloc et de chaque objet (px sans zoom).
    layout() {
      const k = pg.currentCSSZoom || 1;
      const p = pg.getBoundingClientRect();
      const n = M.view.state.doc.childCount;
      const V = window.FTVisibles;
      const pages = [];
      for (let i = 0; i < n; i++) pages.push(V.pageOfBlock(i));
      const near = (el) => !el.hasAttribute('data-pm-far') && !el.classList.contains('ft-pg-gap');
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return [Math.round((r.left - p.left) / k), Math.round((r.top - p.top) / k), Math.round(r.width / k), Math.round(r.height / k)];
      };
      return {
        ends: this.ends(),
        pages: pages.join(','),
        sheets: document.querySelectorAll('#pg-sheets > .pg-sheet').length,
        blocks: [...mount.children].filter(near).map((el) => {
          const b = V.blockOf(el);
          return [b ? b.i : -1, el.tagName, ...box(el)];
        }),
        objects: objects().map((el) => {
          const b = V.blockOf(el);
          return [name(el), ...box(el), (b ? b.i : -1) + '.' + (b ? [...b.el.querySelectorAll('.ft-image')].indexOf(el) : 0)];
        })
      };
    },
    // Fin de chaque page : [bloc.endroit qui ouvre la suivante, ce qui manque (ou reste) à une ligne près pour
    // que la coupure soit ailleurs, en px].
    ends() {
      const api = window.FTVisibles._;
      const lay = api.lay();
      if (!pg.classList.contains('paged') || !lay || !lay.breaks) return [];
      const geo = window.FTPages._geo();
      const off = pg.getBoundingClientRect();
      const head = (mount.getBoundingClientRect().top - off.top) / (pg.currentCSSZoom || 1);
      const n = M.view.state.doc.childCount;
      const units = (i) => (api.meas(i) || {}).units || [];
      const out = [];
      const add = (i, j, y) => {
        // (y : haut qu'aurait l'endroit j du bloc i s'il restait sur la page.)
        const r = out.length;
        if (!geo[r]) return;
        const limit = geo[r].cb - head - ((lay.fh && lay.fh[r]) || 0);
        let slack = Infinity;
        const at = (u, base) => {
          slack = Math.min(slack, Math.abs(base + u.b - limit));
        };
        const u = units(i);
        for (let x = Math.max(0, j - 2); x < Math.min(u.length, j + 4); x++) at(u[x], y - (u[j] ? u[j].y : 0));
        let base = y - (u[j] ? u[j].y : 0) + (lay.S ? lay.S[i] : 0);
        for (let q = i + 1; q < Math.min(n, i + 4); q++) {
          for (const x of units(q).slice(0, 4)) at(x, base);
          base += lay.S ? lay.S[q] : 0;
        }
        out.push([i + '.' + j, slack]);
      };
      for (let i = 0; i < n; i++) {
        if (lay.opens[i] && i) add(i, 0, lay.R[i - 1] + (lay.S ? lay.S[i - 1] : 0) + (lay.breaks.get(i - 1) || []).reduce((a, b) => a + b.add, 0));
        let shift = 0;
        for (const b of lay.breaks.get(i) || []) {
          add(i, b.j, lay.R[i] + shift + units(i)[b.j].y);
          shift += b.add;
        }
      }
      return out;
    },
    // Restes d'un geste.
    leftovers() {
      const out = [];
      if (document.querySelector('.ft-img-ghost, .ft-box-ghost, .ft-moving')) out.push('double ou objet pâli resté');
      const m = document.querySelector('.ft-img-mark');
      if (m && !m.hidden && m.isConnected) out.push('trait de dépôt resté');
      for (const c of ['ft-dragging', 'ft-resizing', 'ft-img-gesture']) if (document.body.classList.contains(c)) out.push('classe restée : ' + c);
      if (window.FTObjets.busy()) out.push('geste resté ouvert');
      return out;
    },
    health() {
      const out = [];
      const S = window.FTSchema;
      const doc = M.view.state.doc;
      try {
        doc.check();
      } catch (e) {
        out.push('document invalide : ' + e.message);
      }
      const html = S.serialize(doc);
      try {
        const html2 = S.serialize(S.parser.parse(S.prepare(html), { preserveWhitespace: true }));
        if (html2 !== html) {
          let i = 0;
          while (html[i] === html2[i]) i++;
          out.push('réouverture différente : ' + html.slice(Math.max(0, i - 80), i + 120) + ' ≠ ' + html2.slice(Math.max(0, i - 80), i + 120));
        }
      } catch (e) {
        out.push('réouverture impossible : ' + e.message);
      }
      return out;
    },
    // Règles de mise en page, sur ce qui est affiché.
    audit() {
      const out = [];
      const k = pg.currentCSSZoom || 1;
      const p = pg.getBoundingClientRect();
      const paged = window.FTPages.isPaged();
      const geo = paged ? window.FTPages._geo() : [];
      const Y = (y) => (y - p.top) / k;
      const X = (x) => (x - p.left) / k;
      const ed = mount.getBoundingClientRect();
      const col = { l: X(ed.left), r: X(ed.right) };
      const zone = (y) => geo.findIndex((g) => y >= g.ct - 2 && y <= g.cb + 2);
      const objs = objects()
        .map((el) => {
          // (Formule : son bloc a toute la largeur du texte, sans fond ; c'est la formule qui compte.)
          const r = ((el.matches('.ft-math') && el.querySelector('.ML__latex, .katex')) || el).getBoundingClientRect();
          return { el, name: name(el), l: X(r.left), r: X(r.right), t: Y(r.top), b: Y(r.bottom) };
          // (Objet passé à une page pas encore affichée : gardé loin de la page, comme son texte.)
        })
        .filter((o) => o.b - o.t > 0.5 && o.b > -50000);
      // Lignes de texte.
      // (Note coupée en deux pages : ses dernières lignes, cachées ici, sont recopiées sur la page d'après.)
      const clipped = (note, el) => {
        for (let e = el; e && e !== note; e = e.parentElement) {
          const m = /^inset\(\S+ \S+ ([\d.]+)px/.exec(getComputedStyle(e).clipPath);
          if (m) return e.getBoundingClientRect().bottom - parseFloat(m[1]) * k;
        }
        return Infinity;
      };
      const lines = [];
      const w = document.createTreeWalker(mount, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let t = w.nextNode(); t; t = w.nextNode()) {
        if (!t.data.trim()) continue;
        const pe = t.parentElement;
        if (pe.closest('[data-pm-far], .ft-pg-gap, .ft-cover, .ft-img-ghost, .katex, math, .ML__latex, svg, .ft-math')) continue;
        range.selectNodeContents(t);
        const note = pe.closest('.ft-footnotes');
        const obj = pe.closest(OBJ);
        let top = obj;
        while (top && top.parentElement.closest(OBJ)) top = top.parentElement.closest(OBJ);
        const cut = note ? clipped(note, pe) : Infinity;
        const em = parseFloat(getComputedStyle(pe).fontSize) * 0.4;
        for (const rc of range.getClientRects()) {
          if (rc.height < 2 || rc.width < 2 || rc.top >= cut - 2 || rc.top < -20000) continue;
          lines.push({
            s: t.data.trim().slice(0, 30),
            sp: /\s/.test(t.data) ? em : 0,
            l: X(rc.left),
            r: X(rc.right),
            t: Y(rc.top),
            b: Y(rc.bottom),
            note: !!note,
            obj: top,
            loose: !!(top && loose(top))
          });
        }
      }
      if (paged) {
        for (const l of lines) {
          if (l.loose) continue;
          if (!geo.some((g) => l.t >= g.ct - 1.5 && l.b <= g.cb + 1.5))
            out.push(
              `ligne hors de la zone de texte${l.note ? ' (note)' : ''}${l.obj ? ' dans ' + name(l.obj) : ''} « ${l.s} » [${Math.round(l.t)}, ${Math.round(l.b)}]`
            );
        }
      }
      // (Un texte à la ligne dans la largeur : 2 px pour l'italique ; l'espace de fin de ligne pend dans la marge.)
      for (const l of lines)
        if (!l.loose && !l.obj && (l.l < col.l - 3 || l.r > col.r + 3 + l.sp)) out.push(`ligne hors de la largeur du texte « ${l.s} »`);
      const inner = (el) => el.getBoundingClientRect();
      for (const o of objs) {
        const free = loose(o.el);
        const h = o.b - o.t;
        if (paged) {
          const pageH = geo[0] ? geo[0].cb - geo[0].ct : Infinity;
          const split = /tableau|encadré|citation|code/.test(o.name) && !free;
          const gt = zone(o.t + 1);
          const gb = zone(o.b - 1);
          if (free) {
            // Devant ou derrière : dans une feuille.
            const sheets = [...document.querySelectorAll('#pg-sheets > .pg-sheet')]
              .map((s) => s.getBoundingClientRect())
              .map((r) => ({ t: Y(r.top), b: Y(r.bottom), l: X(r.left), r: X(r.right) }));
            if (!sheets.some((s) => o.t >= s.t - 1 && o.b <= s.b + 1 && o.l >= s.l - 1 && o.r <= s.r + 1) && h < pageH)
              out.push(
                `objet hors de la feuille ou à cheval : ${o.name} [${Math.round(o.t)}, ${Math.round(o.b)}] (${Math.round(o.l)} à ${Math.round(o.r)})`
              );
          } else if (!split && h < pageH) {
            if (gt < 0 || gt !== gb)
              out.push(`objet à cheval sur deux pages ou hors de la zone de texte : ${o.name} [${Math.round(o.t)}, ${Math.round(o.b)}]`);
          } else if (split) {
            // Coupé : jamais au milieu d'une ligne de tableau ; à côté du texte : jamais coupé.
            // (La marge intérieure et le bord d'un encadré peuvent dépasser un peu dans la marge, comme dans Word.)
            if (gt < 0 || (gb < 0 && zone(o.b - 18) < 0))
              out.push(`objet hors de la zone de texte : ${o.name} [${Math.round(o.t)}, ${Math.round(o.b)}]`);
            if (wrapOf(o.el) && gt !== gb && h < pageH)
              out.push(`objet à côté du texte à cheval sur deux pages : ${o.name} [${Math.round(o.t)}, ${Math.round(o.b)}]`);
            if (o.el.tagName === 'TABLE') {
              for (const tr of o.el.rows) {
                if (tr.classList.contains('ft-pg-gap')) continue;
                const r = inner(tr);
                if (r.height && r.height / k < pageH * 0.9 && zone(Y(r.top) + 1) !== zone(Y(r.bottom) - 1)) {
                  out.push(`ligne de tableau à cheval : ${o.name}`);
                  break;
                }
              }
            }
          }
        }
        if (!free && !o.el.hasAttribute('data-deborde') && (o.l < col.l - 3 || o.r > col.r + 3))
          out.push(`objet hors de la largeur du texte : ${o.name} [${Math.round(o.l - col.l)}, ${Math.round(o.r - col.r)}]`);
        // Texte sous l'objet.
        if (!free) {
          for (const l of lines) {
            if (l.loose || l.note || (l.obj && (o.el.contains(l.obj) || l.obj.contains(o.el)))) continue;
            const dx = Math.min(l.r, o.r) - Math.max(l.l, o.l);
            const dy = Math.min(l.b, o.b) - Math.max(l.t, o.t);
            // (L'interligne d'une police dépasse un peu de ses lettres.)
            if (dx > 3 && dy > 6 && !(paged && zone((l.t + l.b) / 2) !== zone(o.t + 1) && zone(o.t + 1) !== zone(o.b - 1))) {
              out.push(`texte sous un objet : ${o.name} et « ${l.s} » (${Math.round(dx)} × ${Math.round(dy)} px)`);
              break;
            }
          }
          for (const q of objs) {
            if (q === o || loose(q.el) || q.el.contains(o.el) || o.el.contains(q.el) || objs.indexOf(q) < objs.indexOf(o)) continue;
            const dx = Math.min(q.r, o.r) - Math.max(q.l, o.l);
            const dy = Math.min(q.b, o.b) - Math.max(q.t, o.t);
            if (dx > 3 && dy > 3) out.push(`objets l'un sur l'autre : ${o.name} et ${q.name} (${Math.round(dx)} × ${Math.round(dy)} px)`);
          }
        }
      }
      // Notes sous le texte de leur page ; blanc en bas de page.
      if (paged) {
        const items = [
          ...lines.filter((l) => !l.loose),
          ...objs.filter((o) => !loose(o.el) && !/tableau|encadré|citation|code/.test(o.name)).map((o) => ({ ...o, box: true }))
        ];
        const per = geo.map(() => ({ body: 0, note: Infinity, first: null }));
        for (const it of items) {
          const z = zone((it.t + it.b) / 2);
          if (z < 0) continue;
          const q = per[z];
          if (it.note) q.note = Math.min(q.note, it.t);
          else {
            if (it.b > q.body) q.body = it.b;
            if (!q.first || it.t < q.first.t - 1) q.first = it;
          }
        }
        // (Image dans un encadré, une citation, une liste.)
        for (const im of mount.querySelectorAll('blockquote .ft-image, li .ft-image')) {
          if (im.closest('[data-wrap], [data-pm-far]')) continue;
          const r = im.getBoundingClientRect();
          const q = per[zone(Y((r.top + r.bottom) / 2))];
          if (q && r.height) q.body = Math.max(q.body, Y(r.bottom));
        }
        // (Lignes vides : elles occupent la page comme du texte.)
        for (const el of mount.children) {
          if (el.tagName !== 'P' || el.textContent || el.hasAttribute('data-pm-far') || el.querySelector('.ft-image')) continue;
          const r = el.getBoundingClientRect();
          const q = per[zone(Y((r.top + r.bottom) / 2))];
          if (q && r.height) q.empty = Math.max(q.empty || 0, Y(r.bottom));
        }
        per.forEach((q, i) => {
          if (q.note < Infinity && q.body > q.note + 3) out.push(`texte sur les notes, page ${i + 1} (${Math.round(q.body - q.note)} px)`);
        });
        const V = window.FTVisibles;
        for (let i = 0; i + 1 < per.length; i++) {
          const q = per[i];
          const nx = per[i + 1];
          if (!nx.first || !q.body) continue;
          const room = Math.min(q.note, geo[i].cb) - Math.max(q.body, q.empty || 0);
          if (room < 90) continue;
          // Ce qui commence la page suivante : la hauteur qu'il lui faudrait ici.
          const el = nx.first.box
            ? nx.first.el
            : (() => {
                for (const c of mount.children) {
                  if (c.hasAttribute('data-pm-far') || c.classList.contains('ft-pg-gap')) continue;
                  const r = c.getBoundingClientRect();
                  if (Y(r.top) - 1 <= nx.first.t && Y(r.bottom) + 1 >= nx.first.b) return c;
                }
                return null;
              })();
          if (!el) continue;
          const b = V.blockOf(el);
          if (!b || b.el.classList.contains('ft-cover') || b.el.matches('.ft-page-break, hr.ft-page-break, [data-page-break]')) continue;
          let need = 0;
          let be = b.el;
          // (Zone de texte devant ou derrière : c'est le bloc d'après qui commence la page.)
          while (/^(devant|derriere)$/.test(be.dataset.wrap || '') && be.nextElementSibling) be = be.nextElementSibling;
          // (Blocs retirés de l'affichage entre les deux : la page d'avant n'est pas affichée jusqu'en bas.)
          if (be.previousElementSibling && be.previousElementSibling.hasAttribute('data-pm-far')) continue;
          const hOf = (e) => e.getBoundingClientRect().height / k;
          if (be.querySelector('.ft-image') || be.matches('.ft-image, pre, .ft-math, div.ft-math, h1, h2, h3, h4, h5, h6'))
            need = Infinity; // (objet ou titre : gardé entier avec la suite)
          else if (/^(gauche|droite)$/.test(be.dataset.wrap || '')) need = hOf(be) + 16;
          else if (be.tagName === 'TABLE') need = hOf(be.rows[0]) + (be.rows[1] ? hOf(be.rows[1]) : 0) + 30;
          else need = 90;
          // (Avec les notes appelées là, qui passent à la page suivante avec leur ligne.)
          if (nx.note < Infinity) need += geo[i + 1].cb - nx.note;
          // (Un titre au-dessus suit son paragraphe : la page d'avant finit avant lui.)
          if (room > need + 40)
            out.push(
              `grand blanc en bas de la page ${i + 1} : ${Math.round(room)} px, la page suivante commence par ${be.tagName.toLowerCase()}${be.dataset.wrap ? ' ' + be.dataset.wrap : ''} « ${nx.first.s || nx.first.name} »`
            );
        }
      }
      return [...new Set(out)];
    }
  };
}

const sortOf = (kind) =>
  kind
    .replace(/«[^»]*»/g, '«»')
    .replace(/-?\d+/g, '#')
    .slice(0, 110);

// Suites qui ont montré un défaut, corrigé depuis : [graine, suite].
const KNOWN = [[214, 1], [307, 2], [409, 2], [1002, 1], [1007, 1], [1103, 2], [1106, 0], [1110, 2], [1207, 2], [1301, 2], [1405, 2], [1504, 0], [1505, 2], [1610, 0], [1702, 0], [1702, 2], [1803, 0], [1804, 0]];

module.exports = async ({ page, errors }) => {
  const N = Number(process.env.CHASSE_N || 4);
  let SEED = Number(process.env.CHASSE_GRAINE || 0);
  const LEN = Number(process.env.CHASSE_ACTIONS || 6);
  const ONLY = process.env.CHASSE_SUITE ? Number(process.env.CHASSE_SUITE) : null;
  const VIEWS = process.env.CHASSE_VUES || '';
  const v = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n = 3) =>
    v(
      (n) =>
        new Promise((r) => {
          const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0));
          f(n);
        }),
      n
    );
  await page.setViewportSize({ width: 1400, height: 1500 });
  await v(install);
  await v(() => window.FTLayout.setCapitalize(false));
  const img = await v(() =>
    [
      [320, 200],
      [200, 320],
      [480, 480],
      [900, 260]
    ].map(([w, h], i) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = ['#7fa7c9', '#c98f7f', '#8fc97f', '#b9a7d9'][i];
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#333';
      g.fillRect(4, 4, w - 8, 6);
      return c.toDataURL('image/png');
    })
  );

  const total = { actions: 0, drops: [], waits: [] }; // waits : attente des mesures de fond (ms)
  const settled = async () => {
    await frames(4);
    // (Numéros des légendes, refaits un peu après chaque changement.)
    await v(() => window.FTGeneres.now());
    const t0 = Date.now();
    let spent = 0;
    // (Un passage de plus peut suivre la dernière mesure.)
    for (let calm = 0; calm < 2 && Date.now() - t0 < 12000; calm++) {
      const t = Date.now();
      while (Date.now() - t0 < 12000 && (await v(() => window.FTVisibles.measuring()))) {
        calm = 0;
        await page.waitForTimeout(40);
      }
      spent += Date.now() - t;
      await page.waitForTimeout(120);
    }
    total.waits.push(spent);
    await frames(3);
  };
  const load = async (html, settings) => {
    await v(
      ([h, s]) => {
        window.FTEditor.load({ content: { html: h }, settings: s });
        document.getElementById('page').hidden = false;
      },
      [html, settings]
    );
    await settled();
  };
  // (Une ligne qui tient sur la page à moins d'un pixel près peut changer de page d'une mesure à l'autre : le
  // premier écart est là, le reste suit.)
  const tight = (a, b) => {
    const r = a.ends.findIndex((x, j) => !b.ends[j] || b.ends[j][0] !== x[0]);
    return r >= 0 && (a.ends[r][1] < 1 || (b.ends[r] && b.ends[r][1] < 1));
  };
  const sheetCount = () => v(() => document.querySelectorAll('#pg-sheets > .pg-sheet').length);
  const cmp = (a, b, tol = 2) => {
    const out = [];
    if (tight(a, b)) return out;
    {
      const r = a.ends.findIndex((x, j) => !b.ends[j] || b.ends[j][0] !== x[0]);
      if (r >= 0)
        console.log('   FINS', r, JSON.stringify(a.ends.slice(Math.max(0, r - 1), r + 2)), JSON.stringify(b.ends.slice(Math.max(0, r - 1), r + 2)));
    }
    if (a.sheets !== b.sheets) out.push(`nombre de pages ${a.sheets} → ${b.sheets}`);
    if (a.pages !== b.pages) {
      const x = a.pages.split(',');
      const y = b.pages.split(',');
      const i = x.findIndex((p, j) => p !== y[j]);
      out.push(`bloc ${i} : page ${x[i]} → ${y[i]}`);
    }
    const by = new Map(b.blocks.map((r) => [r[0], r]));
    for (const r of a.blocks) {
      const s = by.get(r[0]);
      if (s && (Math.abs(r[3] - s[3]) > tol || Math.abs(r[5] - s[5]) > tol)) {
        out.push(`bloc ${r[0]} (${r[1]}) : haut ${r[3]} → ${s[3]}, hauteur ${r[5]} → ${s[5]}`);
        break;
      }
    }
    const same = new Map(b.objects.map((r) => [r[5], r]));
    for (const r of a.objects) {
      const s = same.get(r[5]);
      if (s && [1, 2, 3, 4].some((j) => Math.abs(r[j] - s[j]) > tol)) {
        out.push(`${r[0]} : [${r.slice(1, 5)}] → [${s.slice(1, 5)}]`);
        break;
      }
    }
    return out;
  };

  const found = [];
  const seen = new Map();
  let run = -1;
  let log = [];
  let start = '';
  let views = 0;
  const report = async (kind) => {
    const key = sortOf(kind);
    seen.set(key, (seen.get(key) || 0) + 1);
    if (seen.get(key) > 3) return;
    const n = found.length + 1;
    found.push({ n, kind, suite: run, actions: log.slice(), depart: start });
    console.log(`  DÉFAUT ${n}  suite ${run} [${log.join(' | ')}]\n      ${kind}`);
    if (VIEWS && views < 60) {
      views++;
      fs.mkdirSync(VIEWS, { recursive: true });
      await page.screenshot({ caret: 'initial', path: path.join(VIEWS, `defaut-${SEED}-${n}.png`) });
    }
  };

  const suites = SEED ? Array.from({ length: N }, (_, i) => [SEED, i]).filter((x) => ONLY === null || x[1] === ONLY) : KNOWN;
  for ([SEED, run] of suites) {
    const rand = rng(SEED * 1000 + run);
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
    log = [];
    const mode = rand() < 0.8 ? 'avance' : 'note';
    const zoom = pick([60, 60, 75, 100]);
    const big = rand() < 0.2;
    start = makeDoc(rand, img, big ? { blocks: 150, objects: 24 } : { blocks: int(10, 30), objects: int(3, 9) });
    await v((z) => window.FTZoom.set(z), zoom);
    // (Ouvert une première fois : numéros des légendes, écriture du moteur. C'est ce document-là qui est essayé.)
    await load(start, { mode });
    await page.waitForTimeout(600);
    start = await v(() => window.FTEditor.getHtml());
    await load(start, { mode });
    log.push(`${mode} ${zoom} %${big ? ' long' : ''}`);
    const before = errors.length;
    // Ce qui est vu à l'écran respecte les règles, et se tient.
    const check = async (full) => {
      for (const m of await v(() => window.__co.leftovers())) await report(m);
      for (const m of await v(() => window.__co.health())) await report(m);
      for (const m of await v(() => window.__co.audit())) await report(m);
      const a = await v(() => window.__co.layout());
      await page.waitForTimeout(350);
      const b = await v(() => window.__co.layout());
      for (const m of cmp(a, b, 1)) await report('bouge tout seul : ' + m);
      if (!full) return;
      await settled();
      const c = await v(() => window.__co.layout());
      for (const m of cmp(b, c)) await report('change après une nouvelle mesure : ' + m);
    };
    await check(true);
    const html0 = await v(() => window.__co.html());
    const undo0 = await v(() => window.__co.undo());
    for (let step = 0; step < LEN; step++) {
      const list = await v(() => window.__co.objects());
      const depth = await v(() => window.__co.undo());
      const act = pick(['drag', 'drag', 'drag', 'drag', 'resize', 'resize', 'wrap', 'type', 'enter', 'back', 'delete', 'undo']);
      const o = list.length ? pick(list) : null;
      let gesture = false;
      if (['drag', 'resize', 'wrap', 'delete'].includes(act) && !o) continue;
      if (o && ['drag', 'resize', 'wrap', 'delete'].includes(act)) {
        await v((i) => window.__co.show(i), o.i);
        await settled();
      }
      const view = await v(() => window.__co.view());
      if (act === 'drag' || act === 'resize') {
        const r = await v((i) => window.__co.rect(i), o.i);
        if (!r || r.name !== o.name || r.t < view.t || r.t > view.b - 20) continue;
        const image = /image|graphique/.test(o.kind);
        if (act === 'drag') {
          let x0 = r.mx;
          let y0 = Math.min(r.my, view.b - 30);
          if (o.kind === 'zone') {
            x0 = r.l + r.w * 0.3;
            y0 = r.t + 1;
          } else if (!image) {
            await page.mouse.move(r.l + Math.min(12, r.w / 4), r.t + 5);
            await frames(2);
            const h = await v(() => {
              const e = document.getElementById('block-handle');
              const q = e && !e.hidden && e.getBoundingClientRect();
              return q && q.width ? { x: q.left, y: q.top } : null;
            });
            // (Coin couvert par un objet posé devant le texte : c'est lui qui répond.)
            if (
              await v(
                ([x, y, i]) => {
                  const o = window.__co.at(i);
                  return [...document.querySelectorAll('#editor [data-wrap="devant"]')].some((f) => {
                    const q = f.getBoundingClientRect();
                    return (
                      q.width && f !== o && !f.contains(o) && !o.contains(f) && x > q.left - 8 && x < q.right + 8 && y > q.top - 8 && y < q.bottom + 8
                    );
                  });
                },
                [r.l + Math.min(12, r.w / 4), r.t + 5, o.i]
              )
            )
              continue;
            if (!h) {
              log.push('poignée absente : ' + o.name);
              if (o.kind !== 'formule') await report('poignée de déplacement absente : ' + o.name);
              continue;
            }
            x0 = h.x + 5;
            y0 = h.y + 5;
          }
          const colr = await v(() => window.__co.column());
          const x1 = colr.l + rand() * (colr.r - colr.l) - (rand() < 0.5 ? r.w / 2 : 0) + (x0 - r.l);
          const y1 = view.t + 70 + rand() * (view.b - view.t - 140);
          await page.mouse.move(x0, y0);
          await frames(1);
          await page.mouse.down();
          for (let i = 1; i <= 7; i++) {
            await page.mouse.move(x0 + ((x1 - x0) * i) / 7, y0 + ((y1 - y0) * i) / 7);
            await page.waitForTimeout(18);
          }
          await frames(2);
          const mid = await v(() => {
            const g = document.querySelector('.ft-img-ghost-out, .ft-box-ghost');
            const m = document.querySelector('.ft-img-mark');
            const q = (e) => {
              const r = e.getBoundingClientRect();
              return { l: r.left, t: r.top, w: r.width, h: r.height };
            };
            // (Tableau, image ou bloc de code seul sur sa ligne sous la place visée : l'objet va après lui, sinon avant.)
            const y = g ? q(g).t + 2 : 0;
            const under =
              g &&
              [...document.getElementById('editor').children].find(
                (e) =>
                  e.matches('table, .ft-image, pre, blockquote, .ft-math, [data-pm-plat]') &&
                  (!e.dataset.wrap || e.hasAttribute('data-pm-plat')) &&
                  !e.contains(window.FTObjets.selected()) &&
                  e.getBoundingClientRect().top <= y &&
                  e.getBoundingClientRect().bottom > y
              );
            const c = window.__co.column();
            const line = g ? window.__co.lineAt(Math.max(c.l + 4, q(g).l + 2), q(g).t + 6) : null;
            // (Haut visé dans la marge du haut d'une page : l'objet va au premier endroit du texte de cette page.)
            const top = document.getElementById('page').getBoundingClientRect().top;
            const k = document.getElementById('page').currentCSSZoom || 1;
            const geo = document.getElementById('page').classList.contains('paged') ? window.FTPages._geo() : [];
            const first =
              g &&
              geo.find((z, i) => {
                const gy = (q(g).t - top) / k;
                return i && gy < z.ct && gy > (geo[i - 1].cb + z.ct) / 2;
              });
            // (Autres objets à côté du texte sous la place visée : l'objet passe sous ceux qui ne lui laissent pas la largeur.)
            let past = 0;
            if (g) {
              const b = q(g);
              const sel = window.FTObjets.selected();
              const sides = [...document.querySelectorAll('#editor [data-wrap="gauche"], #editor [data-wrap="droite"]')]
                .filter((e) => e !== sel && !e.contains(sel) && !e.closest('[data-pm-far]'))
                .map(q);
              for (let guard = 0; guard < 20; guard++) {
                const low = sides.find((o) => o.h && o.t < b.t + past + b.h && o.t + o.h > b.t + past + 2 && o.w + b.w > (c.r - c.l) * 0.9);
                if (!low) break;
                past = low.t + low.h - b.t;
              }
            }
            // (Sous eux, il ne tient plus sur cette page : il ouvre la suivante.)
            if (past && geo.length) {
              const at = (q(g).t + past - top) / k;
              const i = geo.findIndex((z) => at < z.cb);
              if (i >= 0 && i + 1 < geo.length && at + q(g).h / k > geo[i].cb - 60) past = Math.max(past, top + geo[i + 1].ct * k - q(g).t + 40);
            }
            return {
              past,
              aim: first ? top + first.ct * k : g ? q(g).t : 0,
              ghost: g ? q(g) : null,
              mark: m && !m.hidden && m.isConnected ? q(m) : null,
              line,
              under: under ? under.getBoundingClientRect().height : 0
            };
          });
          await v(() => window.__co.markAfter());
          // (Page que l'objet occupait seul : elle disparaît avec lui, tout remonte.)
          const sheets = await sheetCount();
          await page.mouse.up();
          gesture = true;
          log.push(
            `déplacer ${o.name} de [${Math.round(r.l)}, ${Math.round(r.t)}] vers [${Math.round(x1 - x0 + r.l)}, ${Math.round(y1 - y0 + r.t)}]`
          );
          await settled();
          // L'objet lâché, là où le double (libre) ou le trait (par ligne) était.
          const now = await v(() => {
            const s = window.FTObjets.selected();
            if (!s) return null;
            const r = s.getBoundingClientRect();
            return { l: r.left, t: r.top, w: r.width, h: r.height, wrap: s.hasAttribute('data-pm-plat') ? 'plat' : s.dataset.wrap || '' };
          });
          const put = await v(() => window.__co.dropAfter());
          if (now && now.wrap && !/^(ligne|plat)$/.test(now.wrap) && mid.ghost) {
            const dy = Math.round((now.t - mid.aim) / (zoom / 100));
            total.drops.push(dy);
            // (Accroché à la ligne visée, à trois lignes près : le texte a coulé autrement une fois l'objet retiré de sa
            // place d'avant, ou l'objet ne tient pas au bas de la page. Haut de l'objet hors de la fenêtre : la ligne visée
            // ne se lit pas.)
            const line = await v(() => window.__co.lineNow());
            const near = await v(() => window.__co.nearby());
            // (Posé juste sous un objet à côté duquel il ne tient pas.)
            const pushed =
              (await v(() => {
                const sel = window.FTObjets.selected();
                const r = sel.getBoundingClientRect();
                const c = window.__co.column();
                const k = document.getElementById('page').currentCSSZoom || 1;
                return [...document.querySelectorAll('#editor [data-wrap="gauche"], #editor [data-wrap="droite"]')].some((e) => {
                  if (e === sel || e.contains(sel)) return false;
                  const q = e.getBoundingClientRect();
                  return q.height && Math.abs(q.bottom - r.top) < 34 * k && q.width + r.width > (c.r - c.l) * 0.84;
                });
              })) && now.t > mid.aim;
            const right = line !== null && mid.line !== null && Math.abs(line - mid.line) <= 330;
            if (
              !right &&
              !pushed &&
              mid.ghost.t >= view.t &&
              mid.ghost.t < view.b - 20 &&
              (mid.line !== null || sheets === (await sheetCount())) &&
              Math.abs(dy) > (mid.line === null && !image ? 200 : 70) + Math.max(mid.under, mid.past) / (zoom / 100)
            )
              await report(`lâché loin de la place montrée : ${o.name}, ${dy} px (ligne visée ${mid.line}, ligne prise ${line})`);
            if (!near && Math.abs(now.l - mid.ghost.l) > 44 * (zoom / 100) && mid.ghost.l >= colr.l && mid.ghost.l + mid.ghost.w <= colr.r)
              await report(`lâché de travers : ${o.name}, ${Math.round(now.l - mid.ghost.l)} px`);
          } else if (now && put && put.want !== put.got)
            await report(`lâché ailleurs que le trait : ${o.name}, après « ${put.got.slice(0, 30)} », attendu après « ${put.want.slice(0, 30)} »`);
        } else {
          // Objet choisi, puis une poignée de taille.
          if (o.kind === 'formule') continue;
          if (image) await page.mouse.click(r.mx, Math.min(r.my, view.b - 30));
          else if (o.kind === 'zone') await page.mouse.click(r.l + r.w * 0.3, r.t + 1);
          else {
            await page.mouse.move(r.l + Math.min(12, r.w / 4), r.t + 5);
            await frames(2);
            const h = await v(() => {
              const e = document.getElementById('block-handle');
              const q = e && !e.hidden && e.getBoundingClientRect();
              return q && q.width ? { x: q.left, y: q.top } : null;
            });
            if (!h) continue;
            await page.mouse.click(h.x + 5, h.y + 5);
          }
          await frames(4);
          const dir = pick(['e', 'w', 'se', 's', 'ne', 'n']);
          const g = await v((d) => {
            for (const e of document.querySelectorAll(`.ft-rz-${d}, .ft-img-rz-${d}, [data-dir="${d}"]`)) {
              const r = e.getBoundingClientRect();
              if (r.width && !e.hidden) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            }
            return null;
          }, dir);
          if (!g || g.y < view.t + 5 || g.y > view.b - 5) {
            log.push(`pas de poignée ${dir} : ${o.name}`);
            continue;
          }
          let dx = int(-160, 160);
          const dy = int(-120, 120);
          // (Pas d'encadré de quelques lettres de large : ses mots s'y coupent à une fraction de pixel près.)
          if (!image && /[ew]/.test(dir)) {
            const least = (/tableau/.test(o.name) ? 0 : 150) * (zoom / 100) - r.w;
            dx = dir.includes('e') ? Math.max(dx, least) : Math.min(dx, -least);
          }
          await page.mouse.move(g.x, g.y);
          await page.mouse.down();
          for (let i = 1; i <= 5; i++) {
            await page.mouse.move(g.x + (dx * i) / 5, g.y + (dy * i) / 5);
            await page.waitForTimeout(18);
          }
          await page.mouse.up();
          gesture = true;
          log.push(`tirer ${dir} ${o.name} de ${dx}, ${dy}`);
          await settled();
        }
      } else if (act === 'wrap' && /image|graphique/.test(o.kind)) {
        const r = await v((i) => window.__co.rect(i), o.i);
        if (!r || r.name !== o.name || r.t < view.t || r.t > view.b - 20) continue;
        const at = [r.mx, Math.min(r.my, view.b - 30)];
        // (Couverte à cet endroit par un objet posé devant le texte : c'est lui qui est choisi.)
        if (
          await v(
            ([x, y, i]) => {
              const e = document.elementFromPoint(x, y);
              const f = e && e.closest('[data-wrap="devant"]');
              return !!f && !f.contains(window.__co.at(i)) && !window.__co.at(i).contains(f);
            },
            [...at, o.i]
          )
        )
          continue;
        await page.mouse.click(...at);
        await frames(3);
        const what = pick([
          ['setMove', 'ligne'],
          ['setMove', 'libre'],
          ['setAnchor', true],
          ['setAnchor', false],
          ['setAlign', 'centre'],
          ['setAlign', 'droite'],
          ['setLayer', 'devant'],
          ['setLayer', 'niveau'],
          ['setWidth', 50],
          ['setCaption', 'bas'],
          ['setCaption', 'droite']
        ]);
        const did = await v(([f, x]) => {
          if (!window.FTImages.selected()) return false;
          window.FTImages._[f](x);
          return true;
        }, what);
        if (!did) {
          log.push('image non choisie au clic : ' + o.name);
          if (o.wrap !== 'derriere') await report('image non choisie au clic : ' + o.name);
          continue;
        }
        await v(() => window.FTImages.closeFraming());
        gesture = true;
        log.push(`${what.join(' ')} sur ${o.name}`);
        await settled();
      } else if (act === 'delete') {
        const r = await v((i) => window.__co.rect(i), o.i);
        if (!r || !/image/.test(o.kind) || r.t < view.t || r.t > view.b - 20) continue;
        await page.mouse.click(r.l + r.w / 2, r.t + Math.min(r.h / 2, view.b - r.t - 30));
        await frames(2);
        if (!(await v(() => !!window.FTImages.selected()))) continue;
        await page.keyboard.press('Delete');
        gesture = true;
        log.push('supprimer ' + o.name);
        await settled();
      } else if (act === 'undo') {
        if ((await v(() => window.__co.undo())) <= undo0) continue;
        await page.keyboard.press('Escape');
        await v(() => window.FTMoteur.view.focus());
        await page.keyboard.press('Control+z');
        log.push('annuler');
        await settled();
      } else if (['type', 'enter', 'back'].includes(act)) {
        const at = await v((x) => {
          const M = window.FTMoteur;
          const spots = [];
          M.view.state.doc.descendants((n, pos) => {
            if (n.isTextblock) {
              if (n.type.name === 'paragraph') spots.push([pos + 1, n.content.size]);
              return false;
            }
            return true;
          });
          const [a, size] = spots[Math.floor(x * spots.length)];
          const q = a + Math.floor(((x * 7919) % 1) * (size + 1));
          M.view.dispatch(M.view.state.tr.setSelection(PM.state.TextSelection.near(M.view.state.doc.resolve(q))).scrollIntoView());
          M.view.focus();
          return q;
        }, rand());
        await settled();
        if (act === 'type') await page.keyboard.type('Quelques mots de plus dans cette ligne, assez pour passer à la suivante. ');
        else for (let i = 0; i < int(1, 6); i++) await page.keyboard.press(act === 'enter' ? 'Enter' : 'Backspace');
        log.push(`${act} à ${at}`);
        await settled();
      } else continue;
      total.actions++;
      if (gesture) {
        const d = await v(() => window.__co.undo());
        if (d > depth + 1) await report(`${d - depth} étapes d'annulation pour un geste`);
      }
      await check(step === LEN - 1);
      if (errors.length > before) {
        await report('erreur dans la console : ' + errors.slice(before).join(' / ').slice(0, 400));
        errors.length = before;
      }
    }
    // Enregistré puis rouvert : la même page.
    const last = await v(() => {
      document.getElementById('workspace').scrollTop = 0;
      return window.__co.html();
    });
    await settled();
    const la = await v(() => window.__co.layout());
    const dfn = () => {
      const V = window.FTVisibles._;
      const L = V.lay();
      if (!L) return [];
      const n = window.FTMoteur.view.state.doc.childCount;
      const o = [];
      for (let i = 0; i < n; i++) {
        const m = V.meas(i) || {};
        o.push(
          [
            Math.round(L.R[i] * 10) / 10,
            Math.round(m.height * 10) / 10,
            'ctx' + (m.ctx || []).map(Math.round).join('/'),
            'S' + (L.S ? Math.round(L.S[i] * 10) / 10 : ''),
            (L.breaks.get(i) || []).map((b) => b.j).join('/'),
            [...(L.spots || new Map()).values()]
              .filter((s) => s.from === i)
              .map((s) => s.kind + s.i + '.' + s.j)
              .join(),
            V.el(i).hasAttribute('data-pm-far') ? 'far' : 'vu',
            V.node(i).type.name
          ].join(' ')
        );
      }
      return o;
    };
    const avant = await v(dfn);
    // Tout annuler, tout rétablir.
    const undone = await v(() => {
      const M = window.FTMoteur;
      let i = 0;
      while (i < 200 && PM.history.undoDepth(M.view.state) > 0) {
        PM.history.undoNoScroll(M.view.state, M.view.dispatch);
        i++;
      }
      return i;
    });
    await settled();
    const back = await v(() => window.__co.html());
    if (back !== html0) {
      let i = 0;
      while (back[i] === html0[i]) i++;
      await report(
        'tout annuler ne rend pas le document de départ : ' +
          html0.slice(Math.max(0, i - 60), i + 100) +
          ' ≠ ' +
          back.slice(Math.max(0, i - 60), i + 100)
      );
    }
    await v((n) => {
      const M = window.FTMoteur;
      for (let i = 0; i < n; i++) PM.history.redoNoScroll(M.view.state, M.view.dispatch);
    }, undone);
    await settled();
    const redo = await v(() => window.__co.html());
    if (redo !== last) {
      let i = 0;
      while (redo[i] === last[i]) i++;
      await report(
        'tout rétablir ne rend pas le document final : ' + last.slice(Math.max(0, i - 60), i + 100) + ' ≠ ' + redo.slice(Math.max(0, i - 60), i + 100)
      );
    }
    await load(last, { mode });
    await v(() => {
      document.getElementById('workspace').scrollTop = 0;
    });
    await settled();
    const lb = await v(() => window.__co.layout());
    if (cmp(la, lb).length) {
      const ap = await v(dfn);
      let c = 0;
      for (let i = 0; i < ap.length && c < 12; i++)
        if (ap[i].replace(/^\S+/, '') !== avant[i].replace(/^\S+/, '')) {
          c++;
          console.log('   ', i, avant[i], '=>', ap[i]);
        }
    }
    for (const m of cmp(la, lb)) await report('change une fois rouvert : ' + m);
    if (errors.length > before) {
      await report('erreur dans la console : ' + errors.slice(before).join(' / ').slice(0, 400));
      errors.length = before;
    }
  }
  if (process.env.CHASSE_RAPPORT) fs.writeFileSync(process.env.CHASSE_RAPPORT, JSON.stringify({ found, seen: [...seen] }, null, 1));
  console.log(
    `  ${total.actions} actions, ${found.length} défaut(s) écrits, attente au plus ${Math.max(0, ...total.waits)} ms, ${[...seen.values()].reduce((a, b) => a + b, 0)} en tout.`
  );
  for (const [k, n] of [...seen].sort((a, b) => b[1] - a[1])) console.log(`    ${String(n).padStart(4)}  ${k}`);
  if (found.length) throw new Error(found.length + ' défaut(s) de placement');
};
