// Essai de la fusion et du fractionnement des cellules comme dans Word (2.5.36) : depuis la barre
// « Tableau » ou le clic droit, la cellule du curseur fusionnée avec sa voisine de droite ou du dessous,
// toute sa ligne ou toute sa colonne (bloc agrandi pour ne couper aucune case déjà fusionnée) ; cellule
// fractionnée en 2, 3 ou 4 colonnes ou lignes (les autres cases s'étendent sur les colonnes ou lignes
// ajoutées) ; « Défaire la fusion » ; Ctrl+Z ; mode avancé ; export Word régulier (gridSpan, vMerge).
const assert = require('assert');
const JSZip = require('jszip');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const grid3 = '<h1>Essai</h1><p>Avant.</p><table class="ft-table"><tbody>'
    + ['1', '2', '3'].map((r) => '<tr>' + ['a', 'b', 'c'].map((c) => `<td><p>${c}${r}</p></td>`).join('') + '</tr>').join('')
    + '</tbody></table><p>Après.</p>';
  const load = async (html, mode = 'note') => {
    await page.evaluate(([h, m]) => window.FTEditor.load({ content: { html: h }, settings: { mode: m } }), [html, mode]);
    await page.waitForTimeout(700);
  };
  const clickIn = async (text, opts) => {
    const b = await page.evaluate((t) => {
      const c = [...document.querySelectorAll('#editor td, #editor th')].find((x) => x.textContent.trim().startsWith(t));
      const r = c.getBoundingClientRect();
      return { x: r.left + 12, y: r.top + Math.min(14, r.height / 2) };
    }, text);
    await page.mouse.click(b.x, b.y, opts);
    await page.waitForTimeout(150);
  };
  const btn = async (title) => { await page.click(`#object-tools button[title="${title}"]`); await page.waitForTimeout(200); };
  const menuClick = async (text) => { await page.locator('.context-menu:not([hidden]) button', { hasText: text }).first().click(); await page.waitForTimeout(200); };
  const menuOff = (text) => page.locator('.context-menu:not([hidden]) button', { hasText: text }).first().isDisabled();
  const undo = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(250); };
  // Tableau : lignes de cases « texte:colspanxrowspan » ; largeur de chaque ligne de la grille.
  const shape = () => page.evaluate(() => {
    const t = [...document.querySelectorAll('#editor table')].find((x) => !x.closest('[data-pm-gap]'));
    const rows = [...t.rows].filter((r) => r.cells.length && !r.hasAttribute('data-pm-gap'));
    const cover = rows.map(() => 0);
    rows.forEach((r, y) => { for (const c of r.cells) for (let i = 0; i < c.rowSpan; i++) if (y + i < rows.length) cover[y + i] += c.colSpan; });
    return { cells: rows.map((r) => [...r.cells].map((c) => c.textContent.trim() + ':' + c.colSpan + 'x' + c.rowSpan).join(' ')), widths: cover };
  });
  const regular = (s, w) => assert(s.widths.every((x) => x === w), 'grille irrégulière : ' + JSON.stringify(s));
  const merge = async (cell, item) => { await clickIn(cell); await btn('Fusionner les cellules'); await menuClick(item); };
  const split = async (cell, item) => { await clickIn(cell); await btn('Fractionner la cellule'); await menuClick(item); };

  // 1. Fusion depuis la barre, sans choisir de cases à la souris.
  await load(grid3);
  await merge('b1', 'Avec la cellule de droite');
  let s = await shape();
  assert.deepStrictEqual(s.cells[0], 'a1:1x1 b1c1:2x1', JSON.stringify(s));
  regular(s, 3);
  await undo();
  await merge('a2', 'Toute la ligne');
  s = await shape();
  assert.deepStrictEqual(s.cells[1], 'a2b2c2:3x1', JSON.stringify(s));
  await undo();
  await merge('b1', 'Toute la colonne');
  s = await shape();
  assert.deepStrictEqual(s.cells, ['a1:1x1 b1b2b3:1x3 c1:1x1', 'a2:1x1 c2:1x1', 'a3:1x1 c3:1x1'], JSON.stringify(s));
  regular(s, 3);
  await undo();
  await merge('a1', 'Avec la cellule du dessous');
  s = await shape();
  assert.deepStrictEqual(s.cells[0], 'a1a2:1x2 b1:1x1 c1:1x1', JSON.stringify(s));
  // a1:a2 fusionnée, puis b1 avec sa voisine du dessous, puis a1 avec sa voisine de droite : bloc 2x2.
  await merge('b1', 'Avec la cellule du dessous');
  await merge('a1', 'Avec la cellule de droite');
  s = await shape();
  assert.deepStrictEqual(s.cells, ['a1a2b1b2:2x2 c1:1x1', 'c2:1x1', 'a3:1x1 b3:1x1 c3:1x1'], JSON.stringify(s));
  regular(s, 3);
  ok('barre « Tableau » : fusion avec la cellule de droite, du dessous, toute la ligne, toute la colonne ; bloc 2x2 par étapes');

  // Choix impossibles grisés : pas de voisine de droite en dernière colonne.
  await clickIn('c3');
  await btn('Fusionner les cellules');
  assert(await menuOff('Avec la cellule de droite'), 'voisine de droite proposée en dernière colonne');
  assert(await menuOff('Avec la cellule du dessous'), 'voisine du dessous proposée en dernière ligne');
  assert(!(await menuOff('Toute la ligne')), 'toute la ligne grisée');
  await page.keyboard.press('Escape');
  ok('voisine absente (dernière colonne, dernière ligne) : choix grisé');

  // 2. Fractionnement.
  await load(grid3);
  await split('b2', 'En 3 colonnes');
  s = await shape();
  assert.deepStrictEqual(s.cells, ['a1:1x1 b1:3x1 c1:1x1', 'a2:1x1 b2:1x1 :1x1 :1x1 c2:1x1', 'a3:1x1 b3:3x1 c3:1x1'], JSON.stringify(s));
  regular(s, 5);
  await undo();
  s = await shape();
  assert.deepStrictEqual(s.cells, ['a1:1x1 b1:1x1 c1:1x1', 'a2:1x1 b2:1x1 c2:1x1', 'a3:1x1 b3:1x1 c3:1x1'], 'Ctrl+Z');
  await split('b2', 'En 2 lignes');
  s = await shape();
  assert.deepStrictEqual(s.cells, ['a1:1x1 b1:1x1 c1:1x1', 'a2:1x2 b2:1x1 c2:1x2', ':1x1', 'a3:1x1 b3:1x1 c3:1x1'], JSON.stringify(s));
  regular(s, 3);
  await undo();
  // Case fusionnée sur toute la ligne, coupée en 3 colonnes : aucune colonne ajoutée.
  await merge('a1', 'Toute la ligne');
  await split('a1', 'En 3 colonnes');
  s = await shape();
  assert.deepStrictEqual(s.cells[0], 'a1b1c1:1x1 :1x1 :1x1', JSON.stringify(s));
  regular(s, 3);
  // Case fusionnée : « Défaire la fusion » ; absent d'une case simple.
  await merge('a2', 'Toute la colonne');
  await clickIn('a1b1c1a2');
  await btn('Fractionner la cellule');
  await menuClick('Défaire la fusion');
  s = await shape();
  assert.strictEqual(s.cells.length, 3, JSON.stringify(s));
  regular(s, 3);
  await clickIn('c3');
  await btn('Fractionner la cellule');
  assert.strictEqual(await page.locator('.context-menu:not([hidden]) button', { hasText: 'Défaire la fusion' }).count(), 0, 'Défaire la fusion sur une case simple');
  await page.keyboard.press('Escape');
  ok('fractionnement en 3 colonnes et en 2 lignes (les cases voisines s’étendent), Ctrl+Z, « Défaire la fusion »');

  // 3. Couleur de fond et alignement gardés dans les morceaux.
  await load(grid3.replace('<td><p>b2</p></td>', '<td style="background-color: rgb(222, 234, 246)" data-valign="milieu"><p style="text-align: center">b2</p></td>'));
  await split('b2', 'En 2 colonnes');
  const kept = await page.evaluate(() => [...document.querySelector('#editor table').rows[1].cells].slice(1, 3).map((c) => [c.style.backgroundColor, c.dataset.valign, c.querySelector('p').style.textAlign].join('|')));
  assert.deepStrictEqual(kept, ['rgb(222, 234, 246)|milieu|center', 'rgb(222, 234, 246)|milieu|center'], JSON.stringify(kept));
  ok('morceaux d’une case fractionnée : même couleur de fond, même alignement');

  // 4. Clic droit : sous-menus Fusionner et Fractionner.
  await load(grid3);
  await clickIn('a3', { button: 'right' });
  await page.locator('.context-menu:not([hidden]) button', { hasText: 'Fusionner les cellules' }).first().hover();
  await page.waitForTimeout(250);
  await menuClick('Toute la ligne');
  s = await shape();
  assert.deepStrictEqual(s.cells[2], 'a3b3c3:3x1', JSON.stringify(s));
  await clickIn('a1', { button: 'right' });
  await page.locator('.context-menu:not([hidden]) button', { hasText: 'Fractionner la cellule' }).first().hover();
  await page.waitForTimeout(250);
  await menuClick('En 2 colonnes');
  s = await shape();
  regular(s, 4);
  ok('clic droit : sous-menus « Fusionner les cellules » et « Fractionner la cellule »');

  // 5. Mode avancé (pages), puis export Word : grille régulière.
  await load(grid3, 'avance');
  await merge('a1', 'Toute la colonne');
  await split('c2', 'En 3 lignes');
  await split('b1', 'En 2 colonnes');
  s = await shape();
  regular(s, 4);
  const bytes = await page.evaluate(async () => Array.from(await window.FTWord.exportWord()));
  const xml = await (await JSZip.loadAsync(Buffer.from(bytes))).file('word/document.xml').async('string');
  const tbl = xml.slice(xml.indexOf('<w:tbl>'), xml.indexOf('</w:tbl>'));
  const cols = (tbl.match(/<w:gridCol /g) || []).length;
  const rows = tbl.split('<w:tr>').slice(1).map((r) => r.split('<w:tc>').slice(1).reduce((n, c) => n + +((/<w:gridSpan w:val="(\d+)"/.exec(c) || [0, 1])[1]), 0));
  assert.strictEqual(cols, 4, 'colonnes de la grille Word : ' + cols);
  assert(rows.length === 5 && rows.every((n) => n === 4), 'lignes Word : ' + JSON.stringify(rows));
  assert(/<w:vMerge w:val="restart"\/>/.test(tbl), 'vMerge');
  ok('mode avancé : fusion d’une colonne, fractionnement en lignes et en colonnes ; export Word régulier (4 colonnes, 5 lignes)');
};
