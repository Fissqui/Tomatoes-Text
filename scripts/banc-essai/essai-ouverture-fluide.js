// Ouverture des longs documents comme dans Word et LibreOffice (2.5.37) :
// - mode avancé : les pages à l'écran sont mises en page tout de suite, les autres pendant les temps morts
//   (le nombre de pages se complète, l'écran ne bouge pas) ;
// - équations dessinées seulement quand leur bloc s'affiche ou est mesuré ; le texte enregistré les garde
//   dessinées ;
// - reprise à la dernière position : les pages d'avant l'endroit sont mesurées d'abord.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-ouverture-fluide.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n = 2) => v((n) => new Promise((r) => {
    const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0));
    f(n);
  }), n);
  // Lignes de texte affichées hors de la zone de texte d'une page.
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

  // Document de 400 paragraphes, une équation (fraction) dans un paragraphe sur deux, quelques titres.
  const eqs = [String.raw`\frac{p_{cn}}{v_{cn}}=\frac{0,795}{0,444}`, String.raw`x^{2}+\sqrt{a+b}`, String.raw`\sum_{i=1}^{n} x_{i}`];
  const html = await v((eqs) => {
    const F = window.FTFormules;
    const parts = [];
    for (let i = 0; i < 400; i++) {
      if (i % 40 === 0) parts.push(`<h2>Partie ${i / 40 + 1}</h2>`);
      let p = `Paragraphe ${i} : le taux de profit dépend du rapport entre le travail vivant et le travail mort, mesuré sur la période.`;
      if (i % 2 === 0) {
        const box = document.createElement('div');
        box.innerHTML = `<span class="ft-math" contenteditable="false" data-latex="${eqs[i % 3].replace(/"/g, '&quot;')}"></span>`;
        F.drawInto(box.firstChild);
        p += ' Soit ' + box.innerHTML + ' pour cette industrie.';
      }
      parts.push(`<p>${p}</p>`);
    }
    return parts.join('');
  }, eqs);
  assert(/ML__latex/.test(html), 'équations dessinées dans le fichier');

  const open = (h) => v((h) => {
    const t0 = performance.now();
    window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } });
    document.getElementById('page').hidden = false;
    window.FTPages.refresh && window.FTPages.refresh();
    return new Promise((r) => requestAnimationFrame(() => r(performance.now() - t0)));
  }, h);

  // 1. Ouverture : équations loin de l'écran pas encore dessinées, pages complétées ensuite.
  const tOpen = await open(html);
  await frames(2);
  const early = await v(() => ({
    lazy: document.querySelectorAll('#editor [data-pm-lazy]').length,
    drawnShown: [...document.querySelectorAll('#editor > :not([data-pm-far]) .ft-math')].every((m) => m.querySelector('.ML__latex')),
    measuring: window.FTVisibles.measuring()
  }));
  console.log(`      ouverture : ${Math.round(tOpen)} ms ; ${early.lazy} équations pas encore dessinées`);
  assert(early.lazy > 100, JSON.stringify(early));
  assert(early.drawnShown, 'équations affichées dessinées');
  ok('ouverture : équations de l’écran dessinées, les autres seulement à la demande');

  const t1 = Date.now();
  await page.waitForFunction(() => !window.FTVisibles.measuring(), null, { timeout: 30000 });
  await frames(3);
  const pages1 = await v(() => document.querySelectorAll('.pg-sheet').length);
  ok(`pages hors de l’écran mesurées en arrière-plan en ${Date.now() - t1} ms : ${pages1} pages`);

  // 2. Le texte enregistré garde toutes les équations dessinées (il vient du document, pas de l'écran).
  const saved = await v(() => window.FTEditor.getHtml());
  assert.strictEqual((saved.match(/class="ft-math"/g) || []).length, 200);
  assert.strictEqual((saved.match(/ML__latex/g) || []).length, (html.match(/ML__latex/g) || []).length);
  assert(!/data-pm-lazy|data-pm-far/.test(saved));
  ok('texte enregistré : 200 équations, toutes avec leur dessin, sans marque d’affichage');

  // 3. Défilement de tout le document : aucune ligne hors des pages, équations affichées dessinées.
  const steps = await v(() => Math.ceil(document.getElementById('workspace').scrollHeight / 900));
  for (let s = 0; s < steps; s += 3) {
    await v((y) => { document.getElementById('workspace').scrollTop = y; }, s * 900);
    await frames(3);
    assert.deepStrictEqual(await misplaced(), [], 'lignes hors des pages vers ' + s * 900 + ' px');
    const undrawn = await v(() => [...document.querySelectorAll('#editor > :not([data-pm-far]) .ft-math')].filter((m) => !m.querySelector('.ML__latex')).length);
    assert.strictEqual(undrawn, 0, 'équations affichées sans dessin');
  }
  const pages2 = await v(() => document.querySelectorAll('.pg-sheet').length);
  assert.strictEqual(pages2, pages1, 'nombre de pages stable une fois tout affiché');
  ok(`défilement du début à la fin : aucune ligne hors des pages, ${pages2} pages (inchangé), équations dessinées`);

  // 4. Écran immobile pendant les mesures : document rouvert, on va au milieu tout de suite.
  await open(html);
  await v(() => { const w = document.getElementById('workspace'); w.scrollTop = w.scrollHeight / 2; });
  await frames(2);
  const anchor = await v(() => {
    const ws = document.getElementById('workspace').getBoundingClientRect();
    const el = [...document.querySelectorAll('#editor > p:not([data-pm-far])')].find((p) => p.getBoundingClientRect().top > ws.top + 50);
    return { text: el.textContent.slice(0, 16), top: Math.round(el.getBoundingClientRect().top) };
  });
  await page.waitForFunction(() => !window.FTVisibles.measuring(), null, { timeout: 30000 });
  await frames(3);
  const after = await v((t) => {
    const el = [...document.querySelectorAll('#editor > p')].find((p) => p.textContent.startsWith(t));
    return el && !el.hasAttribute('data-pm-far') ? Math.round(el.getBoundingClientRect().top) : null;
  }, anchor.text);
  assert(after !== null && Math.abs(after - anchor.top) <= 2, `« ${anchor.text} » : ${anchor.top} → ${after}`);
  ok(`écran immobile pendant les mesures (« ${anchor.text}… » reste à ${after} px)`);

  // 5. Modifier une équation loin du début : dessin et zone d'écriture.
  const opened = await v(() => {
    const m = [...document.querySelectorAll('#editor > p:not([data-pm-far]) .ft-math')].pop();
    return window.FTFormuleVue.edit(m) && !!document.querySelector('#editor math-field');
  });
  assert(opened, 'équation ouverte pour la modifier');
  await page.keyboard.press('Escape');
  ok('équation au milieu du document : ouverte pour la modifier');
};
