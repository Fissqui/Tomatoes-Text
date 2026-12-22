// Objet lâché à un endroit où il pourrait atterrir ailleurs : entre deux puces, après un objet qui attend la page
// suivante, tout en bas d'un document. Et, dans l'interface note aussi, pas de texte dans une bande étroite à côté
// d'un objet large.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-depots.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (f, a) => page.evaluate(f, a);
  const svg = (w, h, color) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/></svg>`).toString('base64');
  const image = (w, h, width, wrap) => `<span class="ft-image" contenteditable="false"${wrap ? ` data-wrap="${wrap}"` : ''} style="width: ${width}%"><img src="${svg(w, h, '#58a')}" alt=""></span>`;
  const LOREM = 'Le jardin se visite au printemps, quand les allées sont encore fraîches et que les premières fleurs paraissent. ';
  const para = (n, name) => `<p>${name} ${LOREM.repeat(n)}</p>`;
  const open = async (html, mode) => {
    await v(([h, m]) => { window.FTEditor.load({ content: { html: h }, settings: { mode: m } }); document.getElementById('page').hidden = false; }, [html, mode]);
    await page.waitForTimeout(900);
  };
  const drag = async (from, to) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 5, from.y + 15, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(1200);
  };
  const middle = (sel) => v((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);

  // 1. Entre deux puces : là où le trait le montre, et non après la liste.
  await page.setViewportSize({ width: 1400, height: 1000 });
  const list = `${image(200, 80, 25)}<p>Avant.</p><h2>Titre</h2><ul><li>Une</li><li>Deux</li><li>Trois</li></ul><p>Après.</p>`;
  const text = () => v(() => window.FTEditor.getHtml().replace(/<span class="ft-image".*?<\/span>/g, '[image]').replace(/<(\/?\w+)[^>]*>/g, '<$1>'));
  for (const [item, want] of [
    [1, '<h2>Titre</h2>[image]<ul><li>Une</li><li>Deux</li><li>Trois</li></ul>'],
    [2, '<h2>Titre</h2><ul><li>Une[image]</li><li>Deux</li><li>Trois</li></ul>'],
    [3, '<h2>Titre</h2><ul><li>Une</li><li>Deux[image]</li><li>Trois</li></ul>']
  ]) {
    await open(list, 'avance');
    const to = await v((i) => { const r = document.querySelector(`#editor li:nth-child(${i})`).getBoundingClientRect(); return { x: r.left + 60, y: r.top + 3 }; }, item);
    await drag(await middle('#editor .ft-image'), to);
    const got = await text();
    assert(got.includes(want), `image lâchée au-dessus de la puce ${item} : ${got}`);
  }
  ok('image lâchée entre deux puces : à la place du trait');

  // 2. Une grande image attend la page suivante ; une petite, lâchée après elle dans le texte mais sur la page
  // d'avant, y reste. Un seul Ctrl+Z remet tout.
  await page.setViewportSize({ width: 1400, height: 1500 });
  const big = para(4, 'A') + para(4, 'B') + para(4, 'C') + `<p>${image(300, 560, 45, 'gauche')}D ${LOREM.repeat(5)}</p>` + para(5, 'E') + para(5, 'F') + `<p>${image(200, 150, 25, 'droite')}G ${LOREM.repeat(5)}</p>` + para(5, 'H');
  await open(big, 'avance');
  const places = () => v(() => [...document.querySelectorAll('#editor .ft-image')].map((e) => ({ side: e.dataset.wrap, top: e.getBoundingClientRect().top })));
  const small = '#editor .ft-image[data-wrap="droite"]';
  await v((s) => document.querySelector(s).scrollIntoView({ block: 'end' }), small);
  await page.waitForTimeout(500);
  const start = await text();
  const from = await middle(small);
  const line = await v(() => { const r = [...document.querySelectorAll('#editor > p')].find((p) => p.textContent.startsWith('E ')).getBoundingClientRect(); return { x: r.right - 60, y: r.top + 80 }; });
  await drag(from, line);
  const after = await places();
  const moved = after.find((x) => x.side === 'droite');
  const waiting = after.find((x) => x.side === 'gauche');
  assert(Math.abs(moved.top - line.y) < 120, `petite image sur la page visée (${Math.round(moved.top)} pour ${Math.round(line.y)})`);
  assert(waiting.top > moved.top + 150, 'grande image toujours à la page suivante');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(700);
  assert.strictEqual(await text(), start, 'un seul Ctrl+Z');
  ok('image lâchée avant une autre qui attend la page suivante : elle reste sur la page visée');

  // 3. Interface note, vue en bas du document : l'objet mesuré sans sa place ne fait pas remonter la vue.
  await page.setViewportSize({ width: 1400, height: 900 });
  const rows = '<tr><td>a</td><td>b</td></tr>'.repeat(9);
  await open(para(3, 'A') + para(3, 'B') + para(3, 'C') + para(3, 'D') + `<table class="ft-table" data-wrap="gauche" style="width: 40%"><tbody>${rows}</tbody></table>` + para(1, 'E'), 'note');
  await v(() => { const w = document.getElementById('workspace'); w.scrollTop = w.scrollHeight; });
  await page.waitForTimeout(400);
  const cell = await v(() => { const r = document.querySelector('#editor > table').getBoundingClientRect(); return { x: r.left + 30, y: r.top + 6, left: r.left, top: r.top }; });
  await page.mouse.move(cell.x, cell.y);
  await page.waitForTimeout(150);
  const handle = await page.locator('#block-handle').boundingBox();
  assert(handle, 'poignée du tableau affichée');
  const hold = { x: handle.x + 5, y: handle.y + 5 };
  const goal = await v(() => { const r = [...document.querySelectorAll('#editor > p')].find((p) => p.textContent.startsWith('D ')).getBoundingClientRect(); return r.top + r.height / 2; });
  await drag(hold, { x: hold.x + 200, y: hold.y + goal - cell.top });
  const before = await v(() => { const t = document.querySelector('#editor > table'); const p = t.previousElementSibling; return { text: p.textContent.slice(0, 1), cut: p.hasAttribute('data-coupe') }; });
  assert.deepStrictEqual(before, { text: 'D', cut: true }, 'tableau posé dans le paragraphe visé');
  ok('tableau lâché en bas d’un document : dans le paragraphe visé');

  // 4. Pas de texte dans une bande étroite, dans les deux interfaces ; rien dans le document enregistré.
  for (const mode of ['note', 'avance']) {
    await open(`<p>${image(400, 200, 88, 'gauche')}${LOREM.repeat(6)}</p>`, mode);
    const free = await v(() => {
      const box = document.querySelector('#editor .ft-image').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#editor p'));
      return [...range.getClientRects()].filter((r) => r.left > box.right && r.top < box.bottom - 4 && r.bottom > box.top + 4 && r.width > 1).length;
    });
    assert.strictEqual(free, 0, `interface ${mode} : aucun mot à côté de l'image`);
    assert(!/data-pm-/.test(await v(() => window.FTEditor.getHtml())), 'aucune marque dans le document');
  }
  ok('objet presque aussi large que le texte : rien à côté de lui, dans les deux interfaces');
};
