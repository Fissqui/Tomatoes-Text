// Frappe dans un paragraphe coupé par une fin de page, ou poussé en haut d'une page (mode avancé, 2.5.41) :
// le paragraphe est mesuré sur place, sans copie (une copie se mettait en page entière à chaque lettre, et
// le paragraphe caché puis réaffiché aussi : plusieurs dixièmes de seconde par lettre avec des équations).
// Vérifie : aucune copie de bloc pendant la frappe, frappe aussi rapide que dans un paragraphe entier,
// coupures de page identiques à celles d'une mise en page refaite de zéro, aucune ligne hors des pages ;
// Entrée et Retour arrière sans styles recalculés pour toutes les équations (2.5.42).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-frappe-paragraphe-coupe.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n = 2) => v((n) => new Promise((r) => {
    const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0));
    f(n);
  }), n);
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

  // Longs paragraphes (une dizaine de lignes), trois équations dans chacun, quelques titres.
  const eqs = [String.raw`\frac{p_{cn}}{v_{cn}}=\frac{0,795}{0,444}`, String.raw`x^{2}+\sqrt{a+b}`, String.raw`\sum_{i=1}^{n} x_{i}`];
  const html = await v((eqs) => {
    const F = window.FTFormules;
    const eq = (j) => {
      const box = document.createElement('div');
      box.innerHTML = `<span class="ft-math" contenteditable="false" data-latex="${eqs[j % 3].replace(/"/g, '&quot;')}"></span>`;
      F.drawInto(box.firstChild);
      return box.innerHTML;
    };
    const parts = [];
    for (let i = 0; i < 120; i++) {
      if (i % 30 === 0) parts.push(`<h2>Partie ${i / 30 + 1}</h2>`);
      const s = 'le taux de profit dépend du rapport entre le travail vivant et le travail mort, mesuré sur la période, et la concurrence égalise les taux entre les industries';
      parts.push(`<p>Paragraphe ${i} : ${s} ; soit ${eq(i)} pour la première, ${s} ; soit ${eq(i + 1)} ensuite, ${s}, ${s} ; enfin ${eq(i + 2)}, ${s}.</p>`);
      // (Et de courts paragraphes de deux lignes, poussés entiers en haut des pages.)
      if (i % 3 === 1) for (let j = 0; j < 4; j++) parts.push(`<p>Court ${i}.${j} : ${s}.</p>`);
    }
    return parts.join('');
  }, eqs);
  await v((h) => {
    window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } });
    document.getElementById('page').hidden = false;
    window.FTPages.refresh && window.FTPages.refresh();
  }, html);
  await frames(3);
  await page.waitForFunction(() => !window.FTVisibles.measuring(), null, { timeout: 60000 });
  await frames(3);
  const pages = await v(() => document.querySelectorAll('.pg-sheet').length);
  assert(pages > 30, `${pages} pages`);

  // Copies des blocs de la zone d'écriture, temps de chaque frappe (de la touche à l'image suivante).
  await v(() => {
    window.__clones = 0;
    const clone = Node.prototype.cloneNode;
    Node.prototype.cloneNode = function (...a) {
      if (this.parentNode && this.parentNode.id === 'editor') window.__clones++;
      return clone.apply(this, a);
    };
    window.__lat = [];
    document.addEventListener('keydown', () => {
      const t = performance.now();
      requestAnimationFrame(() => setTimeout(() => window.__lat.push(performance.now() - t), 0));
    }, true);
  });
  const gaps = () => v(() => {
    const view = window.FTMoteur.view;
    return [...document.querySelectorAll('#editor .ft-pg-gap')].map((g) => [view.posAtDOM(g, 0), Math.round(g.getBoundingClientRect().height)]);
  });
  // Lignes de texte hors de la zone de texte d'une page.
  const misplaced = () => v(() => {
    const pg = document.getElementById('page');
    const k = pg.currentCSSZoom || 1;
    const top = pg.getBoundingClientRect().top;
    const geo = window.FTPages._geo();
    const out = [];
    const w = document.createTreeWalker(document.getElementById('editor'), NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      if (!t.data.trim() || t.parentElement.closest('[data-pm-far], .ft-pg-gap, .ft-cover, .ft-math')) continue;
      r.selectNodeContents(t);
      for (const rc of r.getClientRects()) {
        if (!rc.height) continue;
        const y0 = (rc.top - top) / k;
        const y1 = (rc.bottom - top) / k;
        if (!geo.some((g) => y0 >= g.ct - 1 && y1 <= g.cb + 1)) out.push({ text: t.data.slice(0, 30), y0: Math.round(y0), y1: Math.round(y1) });
      }
    }
    return out;
  });
  // Curseur dans un paragraphe affiché près du milieu de l'écran : coupé par une page (cut), poussé en haut
  // d'une page (top) ou entier (plain) ; au début ou à la fin.
  const place = async (f, kind, atStart) => {
    await v((f) => { const w = document.getElementById('workspace'); w.scrollTop = f * w.scrollHeight; }, f);
    await frames(3);
    await page.waitForTimeout(200);
    return placeHere(kind, atStart);
  };
  const placeHere = (kind, atStart) => v(([kind, atStart]) => {
    const view = window.FTMoteur.view;
    const shown = [...view.dom.children].filter((e) => e.tagName === 'P' && !e.hasAttribute('data-pm-far'));
    const cut = (e) => !!e.querySelector('.ft-pg-gap');
    const pick = shown.filter((e) => (kind === 'cut' ? cut(e) : kind === 'top' ? !cut(e) && e.hasAttribute('data-pm-sp') && e.previousElementSibling && !e.previousElementSibling.hasAttribute('data-pm-far') : !cut(e) && !e.hasAttribute('data-pm-sp') && !e.hasAttribute('data-pm-sb')));
    if (!pick.length) return false;
    const mid = innerHeight / 2;
    pick.sort((a, b) => Math.abs(a.getBoundingClientRect().top - mid) - Math.abs(b.getBoundingClientRect().top - mid));
    const el = pick[0];
    const $pos = view.state.doc.resolve(view.posAtDOM(el, 0));
    view.dispatch(view.state.tr.setSelection(window.PM.state.TextSelection.create(view.state.doc, atStart ? $pos.start() : $pos.end())).scrollIntoView());
    view.focus();
    return true;
  }, [kind, atStart]);
  const typeIn = async (text) => {
    await v(() => { window.__lat = []; window.__clones = 0; });
    await page.keyboard.type(text, { delay: 60 });
    await page.waitForTimeout(400);
    return v(() => ({ lat: window.__lat.slice(1), clones: window.__clones }));
  };

  // 1. Paragraphes coupés par une page, à plusieurs endroits du document : pas de copie, mêmes coupures
  // qu'après une mise en page refaite de zéro, aucune ligne hors des pages.
  const latCut = [];
  let tried = 0;
  for (const [j, f] of [0.15, 0.35, 0.55, 0.75].entries()) {
    if (!await place(f, 'cut', j % 2 === 1)) continue;
    await frames(3);
    await page.waitForTimeout(300);
    const r = await typeIn('mots ajoutés pour faire une ligne de plus ');
    assert.strictEqual(r.clones, 0, `copies de blocs pendant la frappe (paragraphe coupé vers ${f})`);
    latCut.push(...r.lat);
    await frames(3);
    const a = await gaps();
    assert.deepStrictEqual(await misplaced(), [], `lignes hors des pages après la frappe vers ${f}`);
    await v(() => window.FTVisibles.remeasure());
    await page.waitForFunction(() => !window.FTVisibles.measuring(), null, { timeout: 60000 });
    await frames(3);
    const b = await gaps();
    // (Comparées sur la partie du document affichée les deux fois, hauteurs à 1 px près.)
    const lo = Math.max(a[0][0], b[0][0]);
    const hi = Math.min(a[a.length - 1][0], b[b.length - 1][0]);
    const ia = a.filter(([p]) => p >= lo && p <= hi);
    const ib = b.filter(([p]) => p >= lo && p <= hi);
    assert(ia.length && ia.length === ib.length && ia.every(([p, h], k) => p === ib[k][0] && Math.abs(h - ib[k][1]) <= 1), `coupures vers ${f} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`);
    tried++;
  }
  assert(tried >= 3, `${tried} paragraphes coupés essayés`);
  ok(`${tried} paragraphes coupés par une page : aucune copie pendant la frappe, coupures identiques à une mise en page refaite, aucune ligne hors des pages`);

  // 2. Paragraphe poussé en haut d'une page : pas de copie non plus.
  let top = false;
  for (const f of [0.45, 0.25, 0.65, 0.85, 0.1]) if ((top = await place(f, 'top', false))) break;
  assert(top, 'paragraphe en haut d’une page');
  await frames(3);
  await page.waitForTimeout(300);
  const rt = await typeIn('mots ajoutés ');
  assert.strictEqual(rt.clones, 0, 'copies de blocs pendant la frappe (haut de page)');
  ok('paragraphe en haut d’une page : aucune copie pendant la frappe');

  // 3. Aussi rapide que dans un paragraphe entier (mesure indicative, avec une marge large).
  assert(await place(0.6, 'plain', false), 'paragraphe entier');
  await frames(3);
  await page.waitForTimeout(300);
  const rp = await typeIn('mots ajoutés pour comparer la frappe ');
  const mc = median(latCut);
  const mp = median(rp.lat);
  console.log(`      frappe : paragraphe coupé ${Math.round(mc)} ms, paragraphe entier ${Math.round(mp)} ms (médianes)`);
  assert(mc < mp * 2.5 + 15, `paragraphe coupé ${Math.round(mc)} ms contre ${Math.round(mp)} ms`);
  ok('frappe dans un paragraphe coupé aussi rapide que dans un paragraphe entier');

  // 4. Entrée et Retour arrière (2.5.42) : seuls quelques éléments ont leurs styles recalculés. (Un sélecteur
  // de voisin finissant par une balise seule, « input:checked + span », faisait recalculer à chaque bloc
  // ajouté ou retiré tous les span de la page, ceux des équations compris, puis leur mise en page.)
  assert(await place(0.6, 'plain', false), 'paragraphe entier');
  await frames(3);
  await page.waitForTimeout(300);
  const spans = await v(() => document.querySelectorAll('#editor > :not([data-pm-far]) span').length);
  const cdp = await page.context().newCDPSession(page);
  const events = [];
  cdp.on('Tracing.dataCollected', (d) => events.push(...d.value));
  const traced = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline'] } });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(400);
  await cdp.send('Tracing.end');
  await traced;
  const restyled = Math.max(0, ...events.filter((e) => e.name === 'UpdateLayoutTree' && e.args && e.args.elementCount).map((e) => e.args.elementCount));
  console.log(`      Entrée, Retour arrière : au plus ${restyled} éléments restylés (${spans} span affichés)`);
  assert(spans > 500, `${spans} span affichés`);
  assert(restyled < spans / 5, `${restyled} éléments restylés`);
  ok('Entrée et Retour arrière : styles recalculés pour quelques éléments seulement, pas pour toutes les équations');
};
