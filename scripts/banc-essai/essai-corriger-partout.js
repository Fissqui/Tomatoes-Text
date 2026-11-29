// Essai « Corriger partout dans le document » (2.5.31) : au clic droit sur une faute, la correction
// choisie est faite à chaque occurrence du document, en une seule modification (Ctrl+Z la défait).
// Orthographe : même mot, casse reportée (« Chatt » → « Chat », « CHATT » → « CHAT »).
// Grammaire (faux correcteur) : seulement là où le correcteur fait la même remarque.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-corriger-partout.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const text = () => page.evaluate(() => [...document.querySelectorAll('#editor p')].map((p) => p.textContent));
  const rightClick = async (id, word, nth = 0) => {
    const at = await page.evaluate(([id, word, nth]) => {
      const t = document.getElementById(id).firstChild;
      let i = -1;
      for (let k = 0; k <= nth; k++) i = t.data.indexOf(word, i + 1);
      const r = document.createRange();
      r.setStart(t, i); r.setEnd(t, i + 2);
      const b = r.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }, [id, word, nth]);
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await page.waitForTimeout(400);
  };

  // ----- Orthographe -----
  await page.evaluate(() => {
    window.frameText.grammarCheck = async () => ({ errors: [] });
    document.getElementById('editor').innerHTML =
      '<p id="a">Le chatt dort sur le canapé du salon.</p>' +
      '<p id="b">Chatt noir, chatt blanc : CHATT gris.</p>' +
      '<p id="c">Un chat est déjà bien écrit ici.</p>';
  });
  await page.evaluate(() => window.FTSpell.now());
  await page.waitForTimeout(600);
  assert.deepStrictEqual(await page.evaluate(() => window.FTSpell.spelled()), ['chatt', 'Chatt', 'chatt', 'CHATT']);
  await rightClick('a', 'chatt');
  const item = page.locator('#context-menu button', { hasText: 'Corriger partout dans le document' });
  assert.strictEqual(await item.textContent(), 'Corriger partout dans le document (4)');
  ok('menu : « Corriger partout dans le document (4) »');
  await item.hover();
  await page.waitForTimeout(200);
  await page.locator('#context-submenu button', { hasText: /^chat$/ }).first().click();
  await page.waitForTimeout(500);
  assert.deepStrictEqual(await text(), [
    'Le chat dort sur le canapé du salon.',
    'Chat noir, chat blanc : CHAT gris.',
    'Un chat est déjà bien écrit ici.'
  ]);
  ok('quatre occurrences corrigées, casse reportée');
  const caret = await page.evaluate(() => window.FTMoteur.view.state.selection.head);
  assert.strictEqual(caret, 1 + 'Le chat'.length);
  ok('curseur après le mot cliqué');
  await page.evaluate(() => window.FTSpell.now());
  await page.waitForTimeout(400);
  assert.deepStrictEqual(await page.evaluate(() => window.FTSpell.spelled()), []);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  assert.deepStrictEqual(await text(), [
    'Le chatt dort sur le canapé du salon.',
    'Chatt noir, chatt blanc : CHATT gris.',
    'Un chat est déjà bien écrit ici.'
  ]);
  ok('Ctrl+Z défait toutes les corrections d’un coup');

  // Mot présent une seule fois : pas d'entrée « partout ».
  await page.evaluate(() => {
    document.getElementById('editor').innerHTML = '<p id="a">Une seule fautte dans ce paragraphe assez long.</p>';
  });
  await page.evaluate(() => window.FTSpell.now());
  await page.waitForTimeout(500);
  await rightClick('a', 'fautte');
  assert.strictEqual(await page.locator('#context-menu button', { hasText: 'Corriger partout' }).count(), 0);
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  ok('mot présent une seule fois : pas d’entrée « Corriger partout »');

  // ----- Grammaire -----
  await page.evaluate(() => {
    window.__asked = [];
    // Faux correcteur : « ils mange » → « ils mangent », sauf dans le paragraphe qui contient « hier ».
    window.frameText.grammarCheck = async (t) => {
      window.__asked.push(t);
      await new Promise((r) => setTimeout(r, 100));
      const errors = [];
      if (t.includes('hier')) return { errors };
      for (let i = t.indexOf('ils mange'); i >= 0; i = t.indexOf('ils mange', i + 1)) {
        if (/\p{L}/u.test(t.charAt(i + 9))) continue;
        errors.push({ start: i, end: i + 9, correction: 'ils mangent', explication: 'Accord.' });
      }
      return { errors };
    };
    window.FTSpell.resetGrammar();
    let html = '<p id="a">Le soir venu, ils mange des pommes dans le jardin.</p>' +
      '<p id="b">Le matin aussi ils mange du pain avec de la confiture.</p>' +
      '<p id="h">Je disais hier que ils mange trop vite à table.</p>';
    // Paragraphes de remplissage : le dernier passage est loin du premier.
    for (let i = 0; i < 60; i++) html += '<p>Un paragraphe de remplissage pour allonger le document assez.</p>';
    html += '<p id="z">À la fin, ils mange encore des cerises du verger.</p>';
    document.getElementById('editor').innerHTML = html;
    window.FTSpell.setGrammar(true);
  });
  await page.waitForTimeout(2500);
  await rightClick('a', 'ils mange');
  const gitem = page.locator('#context-menu button', { hasText: 'Corriger partout dans le document' });
  assert.strictEqual(await gitem.count(), 1);
  await gitem.hover();
  await page.waitForTimeout(200);
  await page.locator('#context-submenu button', { hasText: 'Remplacer par « ils mangent »' }).click();
  await page.waitForTimeout(1500);
  const after = await text();
  assert.strictEqual(after[0], 'Le soir venu, ils mangent des pommes dans le jardin.');
  assert.strictEqual(after[1], 'Le matin aussi ils mangent du pain avec de la confiture.');
  assert.strictEqual(after[2], 'Je disais hier que ils mange trop vite à table.');
  assert.strictEqual(after[after.length - 1], 'À la fin, ils mangent encore des cerises du verger.');
  ok('grammaire : corrigé partout où le correcteur fait la même remarque, pas ailleurs');
  await page.waitForTimeout(800);
  const g = await page.evaluate(() => window.FTSpell.grammar());
  assert(!g.some((s) => s.includes('mangent')), JSON.stringify(g));
  ok('pas de nouvelle remarque sur les passages corrigés');
};
