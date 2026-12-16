// Essai des figures de géométrie des schémas (diagram-geometrie.js) : boutons « Insérer » puis
// « Annuler » ; triangle construit par ses côtés ou ses angles (construction changée sans changer le
// triangle, triangle impossible refusé), triangle rectangle (hypoténuse, adjacent, opposé, angle de
// référence), c₁ c₂ c₃, hauteur, taille gardée à l'échelle ; cercle (rayon, périmètre, aire, secteur) ;
// cercle trigonométrique (cos, sin, tan, valeurs remarquables, variations) ; insertion dans le document.
const path = require('path');
const assert = require('assert');
const SHOTS = process.env.FT_SHOTS || require('os').tmpdir();

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const cur = () => page.evaluate(() => window.FTDiagram.current());
  const dlg = page.locator('#diagram-dialog');
  const set = (o) => page.evaluate((x) => window.FTDiagram.setGeo(x), o);
  const texts = () => page.evaluate(() => [...document.querySelectorAll('#diagram-dialog .dg-content [data-node] text')].map((t) => t.textContent));
  const last = async () => { const d = await cur(); return d.nodes[d.nodes.length - 1]; };
  const fresh = async () => {
    await page.evaluate(() => { const d = document.getElementById('diagram-dialog'); if (d.open) d.close(); window.FTDiagram.open(null); });
    await page.waitForTimeout(150);
    await page.click('#diagram-dialog .dg-canvas', { position: { x: 15, y: 15 } });
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    assert.strictEqual((await cur()).nodes.length, 0);
  };
  await page.evaluate(() => {
    const ed = document.getElementById('editor');
    ed.innerHTML = '<p id="p">Texte avant le schéma.</p>';
    ed.dispatchEvent(new Event('input'));
    window.FTHistory.reset();
    ed.focus();
    const r = document.createRange();
    r.selectNodeContents(document.getElementById('p'));
    r.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });

  // 1. Boutons du haut : « Insérer le schéma » avant « Annuler » ; palette Géométrie.
  await fresh();
  const acts = await page.evaluate(() => [...document.querySelectorAll('#diagram-dialog .dg-top > button')].map((b) => b.dataset.act));
  assert.deepStrictEqual(acts, ['maximize', 'ok', 'cancel']);
  const geo = await page.evaluate(() => [...document.querySelectorAll('#diagram-dialog .dg-geo button')].map((b) => b.title));
  assert.deepStrictEqual(geo, ['Triangle', 'Triangle rectangle', 'Triangle isocèle', 'Triangle équilatéral', 'Cercle : centre, rayon, périmètre, aire', 'Cercle trigonométrique']);
  ok('« Insérer le schéma » puis « Annuler » ; 6 figures dans la palette Géométrie');

  // 2. Triangle par ses trois côtés ; construction changée : même triangle ; triangle impossible refusé.
  await dlg.locator('.dg-geo button[title="Triangle"]').click();
  let n = await last();
  assert.strictEqual(n.shape, 'geo-triangle');
  let t = await texts();
  for (const s of ['A', 'B', 'C', '6 cm', '5 cm', '4 cm']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  const angles = t.filter((x) => /°$/.test(x)).map((x) => Number(x.replace('°', '').replace(',', '.')));
  assert.strictEqual(angles.length, 3);
  assert(Math.abs(angles.reduce((a, b) => a + b, 0) - 180) < 0.05, 'somme des angles ' + angles);
  const info = await page.evaluate(() => document.querySelector('#diagram-dialog .dg-props .dg-help').textContent);
  assert(/AB = 6 · BC = 5 · CA = 4/.test(info) && /Périmètre 15/.test(info), info);
  await dlg.locator('.dg-props select').first().selectOption('cac');
  n = await last();
  assert.strictEqual(n.build, 'cac');
  t = await texts();
  for (const s of ['6 cm', '5 cm', '4 cm']) assert(t.includes(s), 'même triangle : ' + s);
  await set({ build: 'cotes', ab: 6, bc: 5, ca: 4 });
  await set({ ab: 20 });
  n = await last();
  assert.strictEqual(n.ab, 6, 'longueur refusée');
  const err = await page.evaluate(() => (document.querySelector('#diagram-dialog .dg-props .dg-error') || {}).textContent || '');
  assert(/ne forment pas un triangle/.test(err), err);
  ok('triangle 6, 5, 4 : côtés et angles (somme 180°) ; autre construction, même triangle ; 20, 5, 4 refusé avec un message');

  // Taille gardée : la figure reste à l'échelle (poignée), son plus grand côté garde sa longueur à l'écran.
  await set({});
  n = await last();
  const ratio = n.w / n.h;
  // (Coin en bas à droite ; un bord tiré seul suit la même règle.)
  const h = await page.locator('#diagram-dialog .dg-handle[data-handle="se"]').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 80, h.y + 10, { steps: 5 });
  await page.mouse.up();
  const n2 = await last();
  assert(n2.w > n.w + 40 && Math.abs(n2.w / n2.h - ratio) < 0.03, JSON.stringify([n.w, n.h, n2.w, n2.h]));
  await set({ rot: 90 });
  const n3 = await last();
  assert(Math.abs(n3.w - n2.h) <= 2 && Math.abs(n3.h - n2.w) <= 2, 'tourné d’un quart : ' + JSON.stringify([n2.w, n2.h, n3.w, n3.h]));
  ok('poignée : la figure grandit à l’échelle ; rotation de 90° : largeur et hauteur échangées, même taille');

  // 3. Triangle rectangle : hypoténuse, adjacent, opposé ; angle de référence ; c₁ c₂ c₃ ; hauteur.
  await fresh();
  await dlg.locator('.dg-geo button[title="Triangle rectangle"]').click();
  t = await texts();
  for (const s of ['hypoténuse = 5 cm', 'adjacent = 4 cm', 'opposé = 3 cm', 'θ']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  const square = await page.evaluate(() => [...document.querySelectorAll('#diagram-dialog .dg-content path')].some((p) => /^M[^A]*L[^A]*L[^A]*$/.test(p.getAttribute('d')) && !/Z/.test(p.getAttribute('d'))));
  assert(square, 'angle droit marqué');
  await set({ ref: 'C' });
  t = await texts();
  for (const s of ['adjacent = 3 cm', 'opposé = 4 cm']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  await set({ sideNames: 'c', ref: 'A' });
  t = await texts();
  for (const s of ['c₁ = 4 cm', 'c₂ = 3 cm', 'c₃ = 5 cm']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  await set({ height: true, hFrom: 'B', hText: 'hlen' });
  t = await texts();
  assert(t.includes('h = 2,4 cm'), 'hauteur issue de B : ' + t.join(' | '));
  const dashed = await page.evaluate(() => document.querySelectorAll('#diagram-dialog .dg-content path[stroke-dasharray]').length);
  assert(dashed >= 1, 'hauteur en pointillés');
  await page.locator('#diagram-dialog .dg-canvas-wrap').screenshot({ path: path.join(SHOTS, 'schema-triangle-rectangle.png') });
  ok('triangle rectangle 4, 3 : hypoténuse 5, adjacent, opposé (référence en A puis en C), c₁ c₂ c₃, hauteur h = 2,4 en pointillés');

  // Isocèle : hauteur au milieu, côtés égaux codés ; équilatéral : 60°.
  await fresh();
  await dlg.locator('.dg-geo button[title="Triangle isocèle"]').click();
  n = await last();
  assert(n.height && n.hFrom === 'C');
  await fresh();
  await dlg.locator('.dg-geo button[title="Triangle équilatéral"]').click();
  t = await texts();
  assert.strictEqual(t.filter((x) => x === '60°').length, 3, t.join(' | '));
  ok('isocèle : hauteur issue du sommet ; équilatéral : trois angles de 60°');

  // 4. Cercle : rayon 2,5 ; périmètre, aire (formule et valeur) ; secteur de 90°.
  await fresh();
  await dlg.locator('.dg-geo button[title="Cercle : centre, rayon, périmètre, aire"]').click();
  await set({ r: 2.5, mCirc: true, sector: true, secAngle: 90, mArc: true, mSect: true, coords: true, cx0: 1, cy0: -2 });
  t = await texts();
  for (const s of ['r = 2,5 cm', 'O (1 ; −2)', 'Périmètre = 2πr = 5π ≈ 15,71 cm', 'Circonférence = 2πr = 5π ≈ 15,71 cm', 'Aire = πr² = 6,25π ≈ 19,63 cm²',
    'Longueur de l’arc = 2πr × 90/360 ≈ 3,93 cm', 'Aire du secteur = πr² × 90/360 ≈ 4,91 cm²', '90°']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  await set({ formulas: false, unit: 'm' });
  t = await texts();
  assert(t.includes('Aire ≈ 19,63 m²'), t.join(' | '));
  ok('cercle de rayon 2,5 : centre et coordonnées, périmètre, circonférence, aire, secteur de 90° (arc, aire), sans formules, en mètres');

  // 5. Cercle trigonométrique : θ = 30°, valeurs exactes, tangente, valeurs remarquables, variations.
  await fresh();
  await dlg.locator('.dg-geo button[title="Cercle trigonométrique"]').click();
  t = await texts();
  for (const s of ['π/6', 'π/3', 'π/2', 'π', '3π/2', '2π', 'cos θ', 'sin θ', 'M', 'O']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  n = await last();
  const h0 = n.h;
  await set({ theta: 30, vals: true, tan: true, tText: 'rad', vPiMoins: true, vPiPlus: true, vMoins: true, vDemiMoins: true, yx: true });
  t = await texts();
  for (const s of ['cos θ = √3/2', 'sin θ = 1/2', 'tan θ = √3/3', 'θ = π/6', 'π − θ', 'π + θ', '−θ', 'π/2 − θ', 'y = x']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  await set({ theta: 60 });
  n = await last();
  assert(n.h > h0 + 20, 'tan 60° : la figure s’allonge pour la tangente ' + [h0, n.h]);
  await set({ range: 'pi', write: 'deg' });
  t = await texts();
  for (const s of ['−90°', '180°', '−180°', '−30°']) assert(t.includes(s), s + ' dans ' + t.join(' | '));
  await set({ theta: 40, range: '2pi', write: 'rad', set: 'tous', tan: false });
  await page.locator('#diagram-dialog .dg-canvas-wrap').screenshot({ path: path.join(SHOTS, 'schema-cercle-trigo.png') });
  ok('cercle trigonométrique : π/6… 2π, cos, sin, tan exacts à 30°, variations π − θ, π + θ, −θ, π/2 − θ, y = x ; tangente à 60° ; de −π à π en degrés');

  // 6. Insertion dans le document : les textes sont dans le dessin, qui les contient ; double-clic : rouvert.
  // (L'unité choisie en dernier, le mètre, vaut pour la figure suivante.)
  await dlg.locator('.dg-geo button[title="Triangle rectangle"]').click();
  await page.click('#diagram-dialog [data-act="ok"]');
  await page.waitForTimeout(300);
  const doc = await page.evaluate(() => {
    const b = document.querySelector('#editor .ft-diagram');
    const d = JSON.parse(b.dataset.diagram);
    const svg = window.FTDiagram.exportSvg(d);
    const vb = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
    const box = d.nodes.map((x) => [x.x, x.y, x.x + x.w, x.y + x.h]);
    return { shapes: d.nodes.map((x) => x.shape), hyp: svg.includes('hypoténuse = 5 m'), pi: svg.includes('π/6'), vb, box };
  });
  assert.deepStrictEqual(doc.shapes, ['geo-trigo', 'geo-triangle']);
  assert(doc.hyp && doc.pi, 'textes dans le dessin');
  for (const [x0, y0, x1, y1] of doc.box) assert(doc.vb[0] < x0 && doc.vb[1] < y0 && doc.vb[0] + doc.vb[2] > x1 && doc.vb[1] + doc.vb[3] > y1, 'dessin plus grand que les figures');
  const im = await page.locator('#editor .ft-diagram img').boundingBox();
  await page.mouse.dblclick(im.x + im.width / 2, im.y + im.height / 2);
  await page.waitForTimeout(200);
  assert.strictEqual((await cur()).nodes.length, 2);
  await page.click('#diagram-dialog [data-act="cancel"]');
  ok('figures insérées dans le document (textes compris dans le dessin) ; double-clic : rouvertes');
};
