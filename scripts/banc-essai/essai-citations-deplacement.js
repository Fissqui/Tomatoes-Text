// Citations déplacées par leur poignée (2.5.27).
// Une citation est du texte : visée en bas d'une page où elle ne tient pas entière, elle se pose là où on la
// vise et continue sur la page suivante, comme un paragraphe. (Avant, elle était remontée comme un tableau :
// elle restait à sa place, ou se posait plus haut que visé.) Même chose après un changement de thème qui
// change la forme des citations. Un tableau, lui, remonte toujours (essai-tableaux-deplacement).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-citations-deplacement.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, a) => page.evaluate(fn, a);
  const frames = (n = 3) => v((n) => new Promise((r) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0)); f(n); }), n);
  await v(() => window.FTLayout.setCapitalize(false));
  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ';
  const para = (i, n) => '<p>P' + i + ' ' + LOREM.repeat(n) + '</p>';
  const QUOTE = '<blockquote class="ft-callout ft-quote" id="mv"><p>Une citation assez longue pour tenir sur deux lignes au moins, avec quelques mots de plus.</p><p>Encore une ligne de citation pour la hauteur, et une autre encore.</p><p class="ft-quote-src">Buffon</p></blockquote>';
  const TABLE = '<table class="ft-table" id="mv"><tbody>' + '<tr><td>a</td><td>b</td></tr>'.repeat(5) + '</tbody></table>';
  const load = async (obj, at = 3) => {
    let html = '';
    for (let i = 0; i < 14; i++) html += (i === at ? obj : '') + para(i, 2 + (i % 3));
    await v((h) => { window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } }); document.getElementById('page').hidden = false; }, html);
    await page.waitForTimeout(500);
    await v(() => { window.FTZoom.set(60); document.getElementById('workspace').scrollTop = 0; });
    await frames(8);
  };
  const box = () => v(() => {
    const t = document.querySelector('#editor > #mv');
    const r = t.getBoundingClientRect();
    const prev = t.previousElementSibling;
    return { l: r.left, t: r.top, b: r.bottom, prev: prev ? prev.textContent.slice(0, 2) : '', coupe: !!(prev && prev.hasAttribute('data-coupe')) };
  });
  // Dernier paragraphe qui finit sur la page 1 (ou, ends = false, le dernier qui y commence : il peut
  // continuer sur la suivante), bas de sa dernière ligne sur la page et bas de la page.
  const lastOfPage = (ends = true) => v((ends) => {
    const m = document.getElementById('editor');
    const k = m.currentCSSZoom || 1;
    const cb = m.getBoundingClientRect().top + window.FTVisibles.pageFrame(0).cb * k;
    const ps = [...document.querySelectorAll('#editor > p')].filter((p) => (ends ? p.getBoundingClientRect().bottom <= cb + 1 : p.getBoundingClientRect().top < cb));
    const p = ps[ps.length - 1];
    const range = document.createRange();
    range.selectNodeContents(p);
    const rs = [...range.getClientRects()].filter((r) => r.height && r.bottom <= cb + 1);
    const continues = p.getBoundingClientRect().bottom > cb + 1;
    return { name: p.textContent.slice(0, 2), bottom: Math.max(...rs.map((r) => r.bottom)), cb, continues };
  }, ends);
  const undoDepth = () => v(() => PM.history.undoDepth(window.FTMoteur.view.state));
  const drag = async (y) => {
    const b = await box();
    await page.mouse.move(b.l + 30, b.t + 5); await frames(2);
    await page.mouse.move(b.l + 40, b.t + 8); await frames(2);
    const h = await page.locator('#block-handle').boundingBox();
    assert(h, 'poignée affichée');
    const x0 = h.x + 5;
    const y0 = h.y + 5;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(x0, y0 + ((y - y0) * i) / 10); await page.waitForTimeout(25); }
    await frames(2);
    const mark = await v(() => { const m = document.querySelector('.ft-img-mark'); return m && !m.hidden ? m.getBoundingClientRect().top : null; });
    await page.mouse.up();
    await frames(10);
    await page.waitForTimeout(200);
    return mark;
  };
  await page.setViewportSize({ width: 1300, height: 1400 });

  // 1. Prise sur la page 2, visée sous le dernier paragraphe de la page 1, où elle ne tient pas : posée
  // après lui (pas remontée entre ses lignes).
  await load(QUOTE, 10);
  let last = await lastOfPage();
  const qh = (await box()).b - (await box()).t;
  assert(last.bottom + qh > last.cb, 'la citation ne tient pas sous ' + last.name + ' : ' + JSON.stringify([last, qh]));
  let d0 = await undoDepth();
  let mark = await drag(last.bottom - 3);
  let b = await box();
  assert(mark !== null && Math.abs(mark - last.bottom) < 12, 'trait sous le paragraphe visé : ' + mark + ' / ' + last.bottom);
  assert.strictEqual(b.prev, last.name, 'posée après ' + last.name + ' (après ' + b.prev + ')');
  assert(!last.continues && !b.coupe, 'après le paragraphe entier, pas entre ses lignes : ' + JSON.stringify([last, b]));
  assert.strictEqual(await undoDepth(), d0 + 1, 'un geste = une étape');
  ok('visée en bas de page : posée sous le paragraphe visé, continue sur la page suivante');

  // 2. Remontée de quelques paragraphes, puis redescendue au même endroit : elle bouge chaque fois.
  const p1 = await v(() => document.querySelectorAll('#editor > p')[1].getBoundingClientRect().bottom);
  await drag(p1 - 3);
  b = await box();
  assert.strictEqual(b.prev, 'P1', 'remontée après P1 : ' + b.prev);
  last = await lastOfPage();
  await drag(last.bottom - 3);
  b = await box();
  assert.strictEqual(b.prev, last.name, 'redescendue après ' + last.name + ' : ' + b.prev);
  assert(!b.coupe, 'après le paragraphe entier');
  ok('remontée puis redescendue en bas de page : elle va chaque fois là où on la vise');

  // 3. Après un changement de thème qui change la forme des citations (plus hautes) : idem.
  await v(() => window.FTTheme.apply(window.FTTheme.builtins()[2]));
  await page.waitForTimeout(500);
  await v(() => { document.getElementById('workspace').scrollTop = 0; });
  await frames(8);
  const look = await v(() => document.querySelector('#editor > #mv').dataset.qlook || '');
  await drag(p1 - 3);
  last = await lastOfPage(false);
  mark = await drag(last.bottom - 3);
  b = await box();
  // (Paragraphe qui continue sur la page suivante : le trait est en haut de celle-ci, la citation coupe
  // le paragraphe après sa dernière ligne de la page.)
  assert(mark !== null && (Math.abs(mark - last.bottom) < 12 || (last.continues && mark > last.cb)), 'trait sous la ligne visée (thème) : ' + mark + ' / ' + last.bottom);
  assert(b.coupe === !!last.continues, 'coupé seulement si le paragraphe continue : ' + JSON.stringify([last, b]));
  assert.strictEqual(b.prev, last.name, 'thème ' + look + ' : posée après ' + last.name + ' (après ' + b.prev + ')');
  ok('après un changement de thème (citation « ' + look + ' ») : posée là où on la vise');

  // 4. Un tableau qui tient sur une page remonte toujours à la dernière place de la page où il tient.
  await load(TABLE);
  last = await lastOfPage();
  mark = await drag(last.bottom - 3);
  b = await box();
  const tb = await v(() => { const m = document.getElementById('editor'); return m.getBoundingClientRect().top + window.FTVisibles.pageFrame(0).cb * (m.currentCSSZoom || 1); });
  assert(b.b <= tb + 2, 'tableau entier sur la page : ' + b.b + ' / ' + tb);
  ok('tableau : toujours remonté pour tenir entier sur la page visée');
};
