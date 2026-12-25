// Essai de la fenêtre de chargement (src/chargement.js, renderer/chargement.html, chargement-theme.js) :
// étapes annoncées par l'interface, fenêtre principale montrée une fois prête, couleurs du thème du logiciel
// gardées pour le lancement suivant, étapes cochées seulement une fois terminées.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-chargement.js (FT_SHOTS=<dossier> : captures)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
module.exports = async ({ page, electron, calls }) => {
  const ok = (text) => console.log('  ✓ ' + text);
  const wait = (ms) => page.waitForTimeout(ms);
  const file = path.join(electron.app.getPath('userData'), 'chargement.json');
  const saved = () => JSON.parse(fs.readFileSync(file, 'utf8'));

  // 1. Démarrage
  const start = calls.filter((c) => c === 'app:step' || c === 'app:ready' || c === 'library:load');
  assert.deepStrictEqual(start.slice(0, 3), ['app:step', 'library:load', 'app:step'], start.join(', '));
  assert.strictEqual(calls.filter((c) => c === 'app:ready').length, 1);
  assert(electron.BrowserWindow.all[0].shown, 'fenêtre principale montrée');
  assert.strictEqual(await page.evaluate(() => document.body.classList.contains('ft-starting')), false);
  ok('étapes annoncées dans l’ordre, fenêtre principale montrée une fois l’interface prête');

  // 2. Couleurs selon le thème
  const themes = {};
  const take = async (name) => { await wait(750); themes[name] = saved(); };
  await take('Classique');
  assert.strictEqual(themes.Classique.tomate, true);
  for (const id of ['standard', 'clair', 'rouge', 'marine', 'sable', 'graphite', 'doux-ciel', 'doux-peche', 'compact-sapin', 'compact-tomate', 'compact-craie']) {
    await page.evaluate((v) => window.FTModerne.set(true, v), id);
    await take(id);
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; window.FTModerne.set(true, 'doux-sauge'); });
  await take('doux-sauge nuit');
  await page.evaluate(() => window.FTModerne.set(false));
  await take('Classique nuit');
  assert.deepStrictEqual(themes.standard, { fond: '#0e0f11', texte: '#ffffff', accent: '#c8102e', logo: '#c8102e', encre: '#ffffff', page: '#eeeff1', tomate: false });
  assert.deepStrictEqual(themes.rouge, { fond: '#c8102e', texte: '#ffffff', accent: '#ffffff', logo: '#ffffff', encre: '#c8102e', page: '#eeeff1', tomate: false });
  assert.strictEqual(themes.marine.accent, '#6f9df5');
  assert.strictEqual(themes['doux-ciel'].fond, '#e1eaf5');
  assert.strictEqual(themes['compact-sapin'].fond, '#14382d');
  assert.notStrictEqual(themes['Classique nuit'].fond, themes.Classique.fond);
  ok('couleurs du thème, de la variation et du mode nuit gardées pour le lancement suivant');

  // 3. Fenêtre de chargement elle-même
  const win = await page.context().browser().newPage();
  await win.setViewportSize({ width: 640, height: 360 });
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  win.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const src = process.env.FT_SRC || path.join(__dirname, '..', '..', 'src');
  const load = (c) => win.goto('file://' + path.join(src, 'renderer', 'chargement.html') + '?' + new URLSearchParams({ couleurs: JSON.stringify(c), version: 'Camone 2.7.1' }));
  const state = () => win.evaluate(() => ({ ...window.FTChargement.etat(), txt: document.querySelector('.pct').textContent, cours: [...document.querySelectorAll('.etape.cours')].map((n) => n.textContent) }));
  await load(themes.standard);
  for (const [n, name] of [[0, 'Réglages'], [1, 'Interface'], [2, 'Projets'], [3, 'Document']]) {
    await win.evaluate((i) => window.FTChargement.etape(i), n);
    await win.waitForTimeout(n === 1 ? 4000 : 700);
    const s = await state();
    assert.strictEqual(s.faites, n, `étape ${name} : ${JSON.stringify(s)}`);
    assert.deepStrictEqual(s.cours, [name]);
  }
  await win.evaluate(() => window.FTChargement.fin());
  await win.waitForTimeout(280);
  const end = await state();
  assert(end.p > 98 && end.faites === 4, JSON.stringify(end));
  ok('une étape longue n’est pas cochée avant sa fin ; barre au bout en moins de 280 ms à la fin du chargement');

  // Lisible dans tous les thèmes (dépassements, contraste du texte secondaire).
  const dir = process.env.FT_SHOTS;
  for (const [name, c] of Object.entries(themes)) {
    await load(c);
    await win.evaluate(() => { window.FTChargement.etape(3); return document.fonts.ready; });
    await win.waitForTimeout(500);
    const r = await win.evaluate(() => {
      const out = [...document.querySelectorAll('text')].filter((t) => { const b = t.getBoundingClientRect(); return b.left < 20 || b.right > 630 || b.top < 10 || b.bottom > 350; }).map((t) => t.textContent);
      return { out, muted: document.querySelector('.sous').getAttribute('fill') };
    });
    assert.deepStrictEqual(r.out, [], name);
    const lum = (h) => { const [a, b, d] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * d; };
    const [x, y] = [lum(r.muted), lum(c.fond)].sort((a, b) => b - a);
    assert((x + 0.05) / (y + 0.05) >= 4, `${name} : texte secondaire ${r.muted} sur ${c.fond} (${((x + 0.05) / (y + 0.05)).toFixed(2)})`);
    if (dir) { fs.mkdirSync(dir, { recursive: true }); await win.screenshot({ path: path.join(dir, name.replace(/ /g, '-') + '.png') }); }
  }
  assert.deepStrictEqual(errors, []);
  ok(`${Object.keys(themes).length} thèmes : textes dans la fenêtre et lisibles`);
  await win.close();
};
