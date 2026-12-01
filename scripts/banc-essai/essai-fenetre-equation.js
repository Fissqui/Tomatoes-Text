// Fenêtre d'équation (2.5.40) : onglets au-dessus de l'équation (ruban de symboles sur trois rangées, sans
// défilement), onglet « Lettres » (19 styles de lettres mathématiques, puis les lettres du style choisi),
// recherche (Ctrl+F) qui trouve aussi ces lettres, réglages sur une ligne (encadrement en liste, couleur
// comprise), onglet et style retrouvés à la réouverture, lettres dessinées par la police du logiciel.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-fenetre-equation.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  await page.setViewportSize({ width: 1300, height: 850 });
  const reset = async (html) => {
    await page.keyboard.press('Escape');
    await v((h) => {
      window.FTEditor.load({ content: { html: h }, settings: { mode: 'note' } });
      document.getElementById('page').hidden = false;
    }, html);
    await page.waitForTimeout(250);
  };
  const caretEnd = () => v(() => {
    const w = window.FTMoteur.view;
    w.dispatch(w.state.tr.setSelection(PM.state.TextSelection.create(w.state.doc, w.state.doc.content.size - 1)));
    w.focus();
  });
  const value = () => v(() => document.getElementById('math-input').value);
  const tab = (id) => v((id) => document.querySelector(`#math-cats button[data-cat="${id}"]`).click(), id);
  const titles = () => v(() => [...document.querySelectorAll('#math-palette .math-grid button')].map((b) => b.title));

  // 1. Onglets et ruban : dix onglets, chacun tient dans la largeur de la fenêtre.
  await reset('<p>Texte.</p><p></p>');
  await caretEnd();
  await v(() => window.FTFormules.open(null));
  await page.waitForTimeout(300);
  const ids = await v(() => [...document.querySelectorAll('#math-cats button')].map((b) => b.dataset.cat));
  assert.deepStrictEqual(ids, ['recents', 'structures', 'operateurs', 'fonctions', 'matrices', 'relations', 'fleches', 'ensembles', 'grec', 'lettres']);
  const tabsFit = await v(() => { const t = document.getElementById('math-cats'); return t.scrollWidth <= t.clientWidth + 1; });
  assert.ok(tabsFit, 'onglets dans la largeur');
  for (const id of ids) {
    await tab(id);
    const fit = await v(() => { const p = document.getElementById('math-palette'); return [p.scrollWidth, p.clientWidth, p.scrollHeight, p.clientHeight]; });
    assert.ok(fit[0] <= fit[1] + 1 && fit[2] <= fit[3] + 1, `${id} : ruban ${fit.join(' ')}`);
  }
  await tab('structures');
  const grid = await v(() => getComputedStyle(document.querySelector('#math-palette .math-grid')).gridTemplateRows.split(' ').length);
  assert.strictEqual(grid, 3, 'trois rangées');
  ok('dix onglets, ruban sur trois rangées : chaque onglet tient dans la fenêtre, sans défilement');

  // 2. Lettres : 19 styles, lettres du style choisi, insérées en Unicode.
  await tab('lettres');
  const styles = await v(() => [...document.querySelectorAll('#math-palette .math-styles button')].map((b) => b.title));
  assert.strictEqual(styles.length, 19, styles.join(', '));
  assert.ok(styles.includes('Calligraphique') && styles.includes('Double barre') && styles.includes('Gothique') && styles.includes('Autres lettres'));
  await v(() => [...document.querySelectorAll('#math-palette .math-styles button')].find((b) => b.title === 'Gothique').click());
  let letters = await titles();
  assert.ok(letters.includes('R gothique') && letters.includes('a gothique'), letters.slice(0, 5).join(', '));
  assert.ok(await v(() => document.querySelector('#math-palette .math-grp-cap').textContent === 'Style : Gothique'));
  await v(() => [...document.querySelectorAll('#math-palette .math-styles button')].find((b) => b.title === 'Calligraphique').click());
  await v(() => [...document.querySelectorAll('#math-palette .math-letters button')].find((b) => b.title === 'M calligraphique').click());
  await page.keyboard.type('=');
  await v(() => [...document.querySelectorAll('#math-palette .math-letters button')].find((b) => b.title === 'C calligraphique').click());
  assert.strictEqual(await value(), 'ℳ=𝒞');
  // Style appliqué aux lettres tapées ensuite, arrêté par un second clic.
  const styleBtn = () => v(() => [...document.querySelectorAll('#math-palette button')].find((b) => b.title === 'Style double barre').click());
  await styleBtn();
  await page.keyboard.type('R');
  await styleBtn();
  await page.keyboard.type('a');
  assert.strictEqual(await value(), 'ℳ=𝒞\\mathbb{R}a');
  // Lettres dessinées par la police du logiciel (STIX Two Math), dans la fenêtre comme dans le texte.
  const face = await v(() => [...document.fonts].some((f) => f.family.replace(/["']/g, '') === 'KaTeX_Main' && /1D400/i.test(f.unicodeRange)));
  assert.ok(face, 'police des lettres pour les équations');
  ok('onglet « Lettres » : 19 styles (Gothique : R, a…), ℳ = 𝒞 insérés en Unicode, style double barre appliqué à R tapé ensuite puis arrêté');

  // 3. Recherche : Ctrl+F, lettres comprises ; un mot d'une lettre est un mot entier.
  await v(() => document.getElementById('math-input').focus());
  await page.keyboard.press('Control+f');
  assert.strictEqual(await v(() => document.activeElement.id), 'math-search');
  await page.keyboard.type('R double barre');
  await page.waitForTimeout(100);
  let found = await titles();
  assert.deepStrictEqual(found, ['R double barre', 'r double barre']);
  await page.keyboard.press('Enter');
  // (MathLive écrit ℝ en \mathbb{R} : même dessin, même export.)
  assert.ok(/^ℳ=𝒞\\mathbb\{R\}a(ℝ|\\mathbb\{R\})$/.test(await value()), await value());
  await v(() => { const s = document.getElementById('math-search'); s.value = 'alpha gras'; s.dispatchEvent(new Event('input')); });
  found = await titles();
  assert.ok(found.includes('alpha grecque grasse') && found.includes('Alpha grecque grasse'), found.join(', '));
  await v(() => { const s = document.getElementById('math-search'); s.value = 'integrale'; s.dispatchEvent(new Event('input')); });
  found = await titles();
  assert.ok(found.length >= 5 && found.every((t) => /intégr/i.test(t)), found.join(', '));
  ok(`recherche : Ctrl+F, « R double barre » (ℝ, 𝕣), Entrée insère le premier ; « alpha gras » (lettres grecques grasses) ; « integrale » (${found.length})`);

  // 4. Réglages sur une ligne : encadrement coloré vert, numéro, alignement ; équation centrée au milieu de la zone.
  await v(() => { document.getElementById('math-input').value = 'x^2'; });
  await v(() => { const r = document.querySelector('input[name="math-mode"][value="block"]'); r.checked = true; r.dispatchEvent(new Event('change')); });
  assert.ok(await v(() => document.getElementById('math-input').classList.contains('math-field-block')), 'centrée');
  await page.selectOption('#math-box', 'colore:vert');
  await v(() => { const c = document.getElementById('math-numero'); c.checked = true; c.dispatchEvent(new Event('change')); });
  assert.strictEqual(await v(() => document.querySelector('input[name="math-align"]:checked').value), 'gauche', 'numérotée : à gauche');
  assert.ok(!await v(() => document.getElementById('math-input').classList.contains('math-field-block')), 'à gauche');
  await v(() => document.getElementById('math-ok').click());
  await page.waitForTimeout(250);
  const eq = await v(() => { const m = document.querySelector('#editor div.ft-math'); return m && { box: m.dataset.box, color: m.dataset.color, align: m.dataset.align, num: m.hasAttribute('data-numero'), eq: m.dataset.eq }; });
  assert.deepStrictEqual(eq, { box: 'colore', color: 'vert', align: 'gauche', num: true, eq: '(1)' });
  await v(() => window.FTFormules.open(document.querySelector('#editor div.ft-math')));
  await page.waitForTimeout(200);
  const back = await v(() => ({ box: document.getElementById('math-box').value, num: document.getElementById('math-eq-num').textContent, title: document.getElementById('math-title').textContent }));
  assert.deepStrictEqual(back, { box: 'colore:vert', num: '(1)', title: 'Modifier l’équation' });
  // Dans le texte : alignement, numérotation et commentaires grisés.
  await v(() => { const r = document.querySelector('input[name="math-mode"][value="inline"]'); r.checked = true; r.dispatchEvent(new Event('change')); });
  assert.ok(await v(() => document.getElementById('math-dialog').classList.contains('math-inline-mode')));
  await page.click('#math-cancel');
  ok('réglages : encadré vert, numérotée (1) à gauche, retrouvés à la modification ; dans le texte, réglages de ligne grisés');

  // 5. Onglet et style retrouvés à la réouverture.
  await caretEnd();
  await v(() => window.FTFormules.open(null));
  await page.waitForTimeout(200);
  const again = await v(() => ({ tab: document.querySelector('#math-cats button.on').dataset.cat, style: document.querySelector('#math-palette .math-styles button.on').title }));
  assert.deepStrictEqual(again, { tab: 'lettres', style: 'Calligraphique' });
  await page.click('#math-cancel');
  ok('onglet « Lettres » et style calligraphique retrouvés à la réouverture');
};
