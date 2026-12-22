// Échap pendant un geste à la souris : l'objet déplacé ou redimensionné retrouve sa place et sa taille, comme
// dans les autres logiciels, et le bouton relâché ensuite ne change rien. Le geste suivant marche normalement.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-echap-gestes.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  await page.setViewportSize({ width: 1400, height: 1200 });
  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ';
  const para = (n) => '<p>' + LOREM.repeat(n) + '</p>';
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#9ab'; g.fillRect(0, 0, 300, 200); return c.toDataURL(); });
  const image = (attrs) => `<span class="ft-image" style="width: 30%;"${attrs}><img src="${png}" alt=""></span>`;
  const table = (attrs) => `<table class="ft-table"${attrs}><tbody>` + '<tr><td>a</td><td>b</td><td>c</td></tr>'.repeat(3) + '</tbody></table>';
  const callout = '<blockquote class="ft-callout"><p>Encadré court.</p></blockquote>';
  const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0)); f(n); }), n);
  const saved = () => page.evaluate(() => window.FTEditor.getHtml());
  const rect = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
  const busy = () => page.evaluate(() => ({ body: /ft-(dragging|resizing|img-gesture|box-gesture)/.test(document.body.className), left: !!document.querySelector('.ft-img-ghost-out, .ft-box-ghost'), session: window.FTObjets.busy() }));

  const cases = [
    ['image par ligne', `<p>${LOREM}</p>${`<p>${image('')}</p>`}`, '#editor .ft-image'],
    ['image libre à droite', `<p>${image(' data-wrap="droite"')}${LOREM.repeat(4)}</p>`, '#editor .ft-image'],
    ['image devant le texte', `<p>${image(' data-wrap="devant"')}${LOREM.repeat(4)}</p>`, '#editor .ft-image'],
    ['tableau par ligne', table(''), '#editor > table'],
    ['tableau à gauche du texte', table(' data-wrap="gauche" style="width: 40%;"') + para(4), '#editor > table'],
    ['encadré', callout, '#editor > blockquote']
  ];
  for (const [name, html, sel] of cases) {
    await page.evaluate((h) => { window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } }); document.getElementById('page').hidden = false; }, para(3) + html + para(5) + para(5));
    await page.waitForTimeout(700);
    const image = /^image/.test(name);
    const before = await saved();
    const r0 = await rect(sel);
    // Point de prise : l'image elle-même, sinon la poignée du bloc.
    const hold = async () => {
      const r = await rect(sel);
      if (image) return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      await page.mouse.move(r.x + 30, r.y + 5);
      await frames(2);
      const h = await page.locator('#block-handle').boundingBox();
      assert(h, `${name} : poignée affichée`);
      return { x: h.x + 5, y: h.y + 5 };
    };
    const go = async (from, dx, dy, escape) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let i = 1; i <= 6; i++) { await page.mouse.move(from.x + (dx * i) / 6, from.y + (dy * i) / 6); await page.waitForTimeout(20); }
      await frames(2);
      if (escape) { await page.keyboard.press('Escape'); await frames(2); await page.mouse.move(from.x + dx + 9, from.y + dy + 9); }
      await page.mouse.up();
      await frames(8);
    };
    const same = async (what) => {
      assert.deepStrictEqual(await busy(), { body: false, left: false, session: false }, `${name}, ${what} : geste terminé`);
      assert.strictEqual(await saved(), before, `${name}, ${what} : document inchangé`);
      const r = await rect(sel);
      for (const k of ['x', 'y', 'w', 'h']) assert(Math.abs(r[k] - r0[k]) <= 1, `${name}, ${what} : ${k} ${r[k]} au lieu de ${r0[k]}`);
    };
    await go(await hold(), 60, 330, true);
    await same('déplacement abandonné');
    // Taille : poignée du coin bas droit de l'objet choisi.
    const p = await hold();
    await page.mouse.click(p.x, p.y);
    await frames(4);
    const corner = () => page.evaluate(() => { for (const e of document.querySelectorAll('[data-dir="se"], .ft-rz-se, .ft-img-rz-se')) { const r = e.getBoundingClientRect(); if (r.width && !e.hidden) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } return null; });
    const c = await corner();
    assert(c, `${name} : poignée de taille affichée`);
    await go(c, -70, -40, true);
    await same('taille abandonnée');
    // Le même geste, sans Échap, garde son résultat.
    await page.mouse.click(p.x, p.y);
    await frames(4);
    await go(await corner(), -70, 30, false);
    assert.notStrictEqual(await saved(), before, `${name} : le geste suivant est gardé`);
    ok(name + ' : déplacement et taille abandonnés avec Échap');
  }
};
