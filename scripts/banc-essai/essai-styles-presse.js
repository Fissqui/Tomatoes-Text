// Essai des styles « Presse » : quatre thèmes de document parmi les thèmes prêts, styles par élément dans les
// listes du logiciel (tableaux, encadrés, citations, titres, tirets, plans, schémas, blocs de code, lignes de
// séparation), polices Inter Tight et Newsreader, quatre pages de titre, styles gardés par le document à la
// réouverture. Et, avec les thèmes modernes de l'interface, le bouton Aide au texte à côté de « Interface note /
// Interface avancée ».
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-styles-presse.js
const assert = require('assert');

const ROUGE = 'rgb(200, 16, 46)';
const NOIR = 'rgb(14, 15, 17)';
const HTML = '<p>Le fil rouge de la journée tient en un paradoxe.</p><h1>Les budgets</h1>'
  + '<table class="ft-table" data-header=""><tbody><tr><th>Pays</th><th>Déficit</th></tr><tr><td>France</td><td>5,4 %</td></tr></tbody></table>'
  + '<blockquote class="ft-callout"><p>À retenir.</p></blockquote>'
  + '<blockquote class="ft-callout ft-quote"><p>Une citation.</p><p class="ft-quote-src">Source</p></blockquote>'
  + '<ul><li>Un point</li></ul><hr class="ft-rule"><p>Fin.</p>';

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const restart = async () => {
    await page.reload();
    await page.waitForTimeout(1500);
    await v(() => { if (window.FTWelcome.isOpen()) window.FTWelcome.hide(); });
  };
  await page.waitForTimeout(800);
  await v(() => { if (window.FTWelcome.isOpen()) window.FTWelcome.hide(); });

  // 1. Listes du logiciel, thèmes prêts, polices.
  const lists = await v(() => {
    const S = window.FTStructure;
    const ef = (list, id = (x) => x.id) => list.map(id).filter((x) => /^(ef-|Presse )/.test(x));
    return {
      tables: ef(S.tableParts().themes, (x) => x[0]), tablePresets: ef(S.tablePresets(), (x) => x[0]),
      callouts: ef(S.calloutLooks(), (x) => x[0]), calloutPresets: ef(S.calloutPresets()),
      quotes: ef(S.quoteLooks(), (x) => x[0]), quotePresets: ef(S.quotePresets()),
      headings: ef(S.headingPresets()), bullets: ef(S.bulletPresets()), rules: ef(S.RULE_STYLES, (x) => x[0]),
      toc: ef(window.FTToc.presets()), diagram: ef(window.FTDiagram.presets()), code: ef(window.FTCode.presets()),
      themes: window.FTTheme.builtins().filter((t) => /^presse-/.test(t.id)).map((t) => [t.id, t.name, t.text.font, t.table.style, t.callout.look, t.quote.look, t.toc.frame, t.diagram.link, t.code.frame]),
      fonts: [...document.querySelectorAll('#font-family option')].map((o) => o.value).filter((f) => f === 'Inter Tight' || f === 'Newsreader'),
      builtin: S.calloutLooks().length, kinds: window.FTStyles.kinds().length
    };
  });
  const COUNT = { tables: 4, tablePresets: 4, callouts: 4, calloutPresets: 4, quotes: 4, quotePresets: 4, headings: 4, toc: 4, diagram: 3, bullets: 2, rules: 2, code: 2 };
  for (const k of Object.keys(COUNT)) assert.strictEqual(lists[k].length, COUNT[k], k + ' : ' + lists[k]);
  assert.deepStrictEqual(lists.themes, [
    ['presse-article', 'Presse Article', 'Newsreader', 'ef-filets', 'ef-carte', 'ef-exergue', 'filets', '#c8102e', 'trait'],
    ['presse-note', 'Presse Note', 'Inter', 'ef-bandeau', 'ef-panneau', 'ef-filet', 'trait', '#c8102e', 'fond'],
    ['presse-rouge', 'Presse Rouge', 'Newsreader', 'ef-rouge', 'ef-rouge', 'ef-rouge', 'fond', '#c8102e', 'trait'],
    ['presse-trait', 'Presse Trait', 'Inter', 'ef-trait', 'ef-trait', 'ef-trait', 'filets', '#c8102e', 'trait']
  ]);
  assert.deepStrictEqual(lists.fonts, ['Inter Tight', 'Newsreader']);
  assert(lists.builtin > 2, 'les formes du logiciel restent');
  ok('styles Presse par élément, quatre thèmes prêts, polices');

  // 2. Thème posé sur un document : les éléments existants prennent les styles Presse. Aucun alinéa.
  await v((h) => window.FTApp.newDocumentWith('Budget presse', h), HTML);
  await page.waitForTimeout(600);
  await v(() => window.FTTheme.apply(window.FTTheme.builtins().find((t) => t.id === 'presse-article')));
  await page.waitForTimeout(500);
  const look = () => v(() => {
    const q = (s) => document.querySelector('#editor ' + s);
    const cs = (s, pseudo) => getComputedStyle(q(s), pseudo);
    return {
      table: q('.ft-table').dataset.style, tableTop: cs('.ft-table').borderTopColor, th: cs('.ft-table th').textTransform,
      callout: q('.ft-callout:not(.ft-quote)').dataset.look, calloutTop: cs('.ft-callout:not(.ft-quote)').borderTopColor, calloutW: cs('.ft-callout:not(.ft-quote)').borderTopWidth,
      quote: q('.ft-quote').dataset.qlook, quoteBar: cs('.ft-quote', '::before').backgroundColor, quoteFont: cs('.ft-quote').fontFamily,
      text: cs('p').fontFamily, indent: cs('p').textIndent, h1: cs('h1:not(.ft-title)').fontFamily, accent: getComputedStyle(document.documentElement).getPropertyValue('--doc-accent').trim()
    };
  });
  const a = await look();
  assert.strictEqual(a.table, 'ef-filets'); assert.strictEqual(a.tableTop, ROUGE); assert.strictEqual(a.th, 'uppercase');
  assert.strictEqual(a.callout, 'ef-carte'); assert.strictEqual(a.calloutTop, ROUGE); assert.strictEqual(a.calloutW, '3px');
  assert.strictEqual(a.quote, 'ef-exergue'); assert.strictEqual(a.quoteBar, ROUGE); assert.match(a.quoteFont, /Inter Tight/);
  assert.match(a.text, /^"?Newsreader/); assert.match(a.h1, /Inter Tight/); assert.strictEqual(a.indent, '0px'); assert.strictEqual(a.accent, '#c8102e');
  const loaded = await v(() => Promise.all([document.fonts.load('16px Newsreader'), document.fonts.load('700 16px "Inter Tight"')]).then((r) => r.map((x) => x.length)));
  assert(loaded.every((n) => n > 0), 'polices Newsreader et Inter Tight chargées');
  ok('thème Presse Article : tableau, encadré, citation, polices, sans alinéa');
  // Thème à dominante rouge : bandeau du tableau et citation rouges, aucun noir.
  await v(() => window.FTTheme.apply(window.FTTheme.builtins().find((t) => t.id === 'presse-rouge')));
  await page.waitForTimeout(400);
  const r = await v(() => {
    const q = (s) => document.querySelector('#editor ' + s);
    return { table: q('.ft-table').dataset.style, head: getComputedStyle(q('.ft-table th')).backgroundColor, callout: q('.ft-callout:not(.ft-quote)').dataset.look, quote: q('.ft-quote').dataset.qlook, ink: getComputedStyle(q('.ft-quote')).color, h1: getComputedStyle(q('h1:not(.ft-title)')).color };
  });
  assert.deepStrictEqual(r, { table: 'ef-rouge', head: ROUGE, callout: 'ef-rouge', quote: 'ef-rouge', ink: ROUGE, h1: ROUGE });
  ok('thème Presse Rouge : dominante rouge');
  // Thème au trait : noir et rouge, aucun fond de couleur sur le tableau, l'encadré et la citation.
  await v(() => window.FTTheme.apply(window.FTTheme.builtins().find((t) => t.id === 'presse-trait')));
  await page.waitForTimeout(400);
  const tr = await v(() => {
    const q = (s) => document.querySelector('#editor ' + s);
    const cs = (s) => getComputedStyle(q(s));
    const none = 'rgba(0, 0, 0, 0)';
    return {
      table: q('.ft-table').dataset.style, callout: q('.ft-callout:not(.ft-quote)').dataset.look, quote: q('.ft-quote').dataset.qlook,
      flat: ['.ft-table th', '.ft-table td', '.ft-callout:not(.ft-quote)', '.ft-quote'].filter((s) => cs(s).backgroundColor !== none || cs(s).backgroundImage !== 'none'),
      headLine: cs('.ft-table th').borderBottomColor, quoteLine: cs('.ft-quote').borderLeftColor, calloutLine: cs('.ft-callout:not(.ft-quote)').borderLeftColor,
      indent: cs('p').textIndent
    };
  });
  assert.deepStrictEqual(tr, { table: 'ef-trait', callout: 'ef-trait', quote: 'ef-trait', flat: [], headLine: ROUGE, quoteLine: 'rgb(14, 15, 17)', calloutLine: ROUGE, indent: '0px' });
  ok('thème Presse Trait : noir et rouge au trait, sans fond de couleur');
  await v(() => window.FTTheme.apply(window.FTTheme.builtins().find((t) => t.id === 'presse-note')));
  await page.waitForTimeout(400);
  const n = await v(() => {
    const q = (s) => document.querySelector('#editor ' + s);
    return { table: q('.ft-table').dataset.style, head: getComputedStyle(q('.ft-table th')).backgroundColor, callout: q('.ft-callout:not(.ft-quote)').dataset.look, left: getComputedStyle(q('.ft-callout:not(.ft-quote)')).borderLeftColor, quote: q('.ft-quote').dataset.qlook };
  });
  assert.deepStrictEqual(n, { table: 'ef-bandeau', head: NOIR, callout: 'ef-panneau', left: ROUGE, quote: 'ef-filet' });
  ok('thème Presse Note : bandeau noir, panneau, filet');

  // 3. Fenêtre « Styles du document » : les formes Presse sont proposées ; ligne de séparation.
  await v(() => window.FTStyles.open('encadres'));
  await page.waitForTimeout(300);
  const forms = await v(() => [...document.querySelectorAll('.ds-gallery button')].map((b) => b.title || b.textContent).filter((t) => /Presse/.test(t)));
  assert(forms.length >= 2, 'formes Presse dans les styles : ' + forms);
  await page.keyboard.press('Escape');
  await v(() => { document.querySelector('#editor hr.ft-rule').dataset.style = 'ef-filet'; });
  assert.strictEqual(await v(() => getComputedStyle(document.querySelector('#editor hr.ft-rule')).borderTopColor), ROUGE);
  ok('formes Presse dans Styles du document, ligne de séparation');

  // 4. Pages de titre : famille « Presse » dans la fenêtre des modèles ; clavier ; changement de modèle.
  await page.click('#mode-switch button[data-mode="avance"]');
  await page.waitForTimeout(1000);
  await v(() => window.FTCover.open());
  await page.waitForTimeout(300);
  const cards = await v(() => [...document.querySelectorAll('#cv-models .cv-card[data-model^="ef-"]')].map((c) => [c.dataset.model, c.querySelector('.cv-name').textContent, c.previousElementSibling.textContent]));
  assert.deepStrictEqual(cards.map((c) => c.slice(0, 2)), [['ef-une', 'Une'], ['ef-dossier', 'Dossier'], ['ef-rouge', 'Rouge'], ['ef-trait', 'Trait']]);
  assert.strictEqual(cards[0][2], 'Presse', 'titre de la famille');
  const chosen = () => v(() => [...document.querySelectorAll('#cv-models .cv-card[aria-selected="true"]')].map((c) => c.dataset.model));
  await page.click('#cv-models .cv-card[data-model="ef-dossier"]');
  assert.deepStrictEqual(await chosen(), ['ef-dossier']);
  await page.click('#cv-ok');
  await page.waitForTimeout(800);
  const cover = () => v(() => { const c = document.querySelector('#editor .ft-cover'); return c ? [c.dataset.model, getComputedStyle(c).backgroundColor] : null; });
  assert.deepStrictEqual(await cover(), ['ef-dossier', NOIR]);
  const saved = () => v(() => window.FTSchema.serialize(window.FTMoteur.view.state.doc));
  assert(/data-model="ef-dossier"/.test(await saved()), 'modèle enregistré dans le document');
  assert(!/[\uE000-\uF8FF]/.test(await saved()), 'aucun repère du moteur laissé dans le texte');
  assert.strictEqual(await v(() => document.querySelector('#editor .ft-cover [data-field="titre"]').textContent), 'Budget presse');
  // rouvert : la vignette choisie ; flèche vers la voisine ; Entrée
  await v(() => window.FTCover.open());
  await page.waitForTimeout(300);
  assert.deepStrictEqual(await chosen(), ['ef-dossier']);
  await page.keyboard.press('ArrowLeft');
  assert.deepStrictEqual(await chosen(), ['ef-une']);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  assert.strictEqual((await cover())[0], 'ef-une');
  const une = await v(() => { const c = document.querySelector('#editor .ft-cover'); return { head: getComputedStyle(c.querySelector('.ft-cover-head')).backgroundColor, title: getComputedStyle(c.querySelector('[data-field="titre"]')).fontFamily }; });
  assert.strictEqual(une.head, NOIR); assert.match(une.title, /Inter Tight/);
  ok('pages de titre Presse : quatre modèles, choix à la souris et au clavier, modèle enregistré');

  // 5. Document rouvert après un redémarrage : thème, styles et page de titre gardés.
  await page.click('#mode-switch button[data-mode="note"]');
  await page.waitForTimeout(2500);
  const file = await v(() => window.FTApp.docs().find((d) => d.title === 'Budget presse').fileName);
  await restart();
  const kept = await v(async (f) => {
    const doc = await window.frameText.readDoc(f);
    return { theme: doc.settings.theme.id, table: doc.settings.theme.table.style, quote: doc.settings.theme.quote.look, cover: /data-model="ef-une"/.test(doc.content.html) };
  }, file);
  assert.deepStrictEqual(kept, { theme: 'presse-note', table: 'ef-bandeau', quote: 'ef-filet', cover: true });
  await page.click('#doc-list >> text=Budget presse').catch(() => page.click('text=Budget presse'));
  await page.waitForTimeout(1200);
  const re = await v(() => ({ theme: window.FTTheme.get().table.style, quote: window.FTTheme.get().quote.look, table: document.querySelector('#editor .ft-table').dataset.style, head: getComputedStyle(document.querySelector('#editor .ft-table th')).backgroundColor, cover: document.querySelector('#editor .ft-cover').dataset.model }));
  assert.deepStrictEqual(re, { theme: 'ef-bandeau', quote: 'ef-filet', table: 'ef-bandeau', head: NOIR, cover: 'ef-une' });
  ok('document rouvert : thème, styles et page de titre Presse gardés');

  // 6. Thèmes modernes de l'interface : Aide au texte à côté de « Interface note / Interface avancée ».
  const aide = () => v(() => {
    const b = document.getElementById('ef-assist'); const m = document.getElementById('mode-switch').getBoundingClientRect(); const r = b.getBoundingClientRect();
    return { shown: getComputedStyle(b).display !== 'none', tool: getComputedStyle(document.getElementById('assist-toggle')).display !== 'none', after: r.left >= m.right && r.left - m.right < 30, row: Math.abs((r.top + r.bottom) / 2 - (m.top + m.bottom) / 2) < 4, pressed: b.getAttribute('aria-pressed') };
  });
  const a0 = await aide();
  assert(!a0.shown && a0.tool, 'thèmes classiques : outil dans la barre');
  await v(() => window.FTModerne.set(true));
  await page.waitForTimeout(300);
  const a1 = await aide();
  assert(a1.shown && !a1.tool && a1.after && a1.row, 'bouton à droite du choix de l’interface : ' + JSON.stringify(a1));
  assert.strictEqual(a1.pressed, 'false');
  await page.click('#ef-assist');
  await page.waitForTimeout(400);
  assert.strictEqual((await aide()).pressed, 'true');
  assert(await v(() => document.getElementById('assist-toggle').classList.contains('on')));
  await page.click('#ef-assist');
  await page.waitForTimeout(300);
  assert.strictEqual((await aide()).pressed, 'false');
  await v(() => window.FTModerne.set(false));
  const a2 = await aide();
  assert(!a2.shown && a2.tool);
  ok('Aide au texte à côté de Interface note / Interface avancée, outil de la barre remis avec les thèmes classiques');
};
