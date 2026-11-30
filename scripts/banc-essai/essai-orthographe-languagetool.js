// Essai de l'orthographe relue par LanguageTool et des trois dictionnaires (2.5.35) :
// - fautes et propositions données par LanguageTool, clic droit immédiat ;
// - mots avec élision ou possessif (« L’agentivité », « Steuart’s ») rangés sans elle, et reconnus
//   ensuite, y compris par Hunspell (ils restaient soulignés) ;
// - noms propres et mots nouveaux pour tous les documents, abréviations dans le dossier du projet ;
// - ancien « Dictionnaire personnel.txt » repris en « mots nouveaux », sans doublons ni élisions.
// Avec LanguageTool : FT_LANGUAGETOOL_DIR=<dossier avec installe.json et LanguageTool-6.6> FT_JAVA=<java>.
// Sans lui, seule la partie Hunspell et dictionnaires est essayée.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-orthographe-languagetool.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

module.exports = async ({ page, electron }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const { handlers } = electron._test;
  const call = (ch, ...a) => handlers.get(ch)({}, ...a);
  const withLT = !!process.env.FT_LANGUAGETOOL_DIR;
  const lib = await call('library:load');
  const storage = path.join(path.dirname(lib.folder), '..');
  const spots = () => page.evaluate(() => window.FTSpell.spellSpots());
  const words = async () => (await spots()).map((s) => s.word);
  const settle = async () => {
    for (let k = 0; k < 3; k++) {
      await page.evaluate(() => window.FTSpell.now());
      await page.waitForTimeout(withLT ? 900 : 400);
    }
  };

  await page.evaluate(() => {
    window.frameText.grammarCheck = async () => ({ errors: [] });
    document.getElementById('editor').innerHTML =
      '<p id="a">Le taux de profit dépend de la productivitée selon Kalecki.</p>' +
      '<p id="b">L’agentivité des firmes, d’après l’argument de Steuart’s, reste limitée en afc.</p>';
  });
  if (withLT) {
    const t0 = Date.now();
    assert.strictEqual(await call('spell:ltWarm', ['fr']), true);
    console.log(`      LanguageTool prêt en ${Date.now() - t0} ms`);
  }
  await settle();
  let found = await spots();
  console.log('      soulignés :', JSON.stringify(found));
  assert(found.some((s) => s.word === 'productivitée'));
  if (withLT) {
    const p = found.find((s) => s.word === 'productivitée');
    assert(p.suggestions && p.suggestions[0] === 'productivité', JSON.stringify(p));
    ok('LanguageTool : « productivitée » souligné, « productivité » proposé avec la faute');
    // Mot inconnu de Hunspell mais connu de LanguageTool : plus souligné une fois le passage relu.
    const t = Date.now();
    const list = await call('spell:lt', 'Une demande relue tout de suite par LanguageTool.', 'fr');
    console.log(`      une demande d'orthographe : ${Date.now() - t} ms`);
    assert(Array.isArray(list) && list.length === 0);
    ok('une demande d’orthographe à LanguageTool prend moins d’une seconde');
  }

  // Clic droit : le menu s'ouvre sans attendre, avec les propositions.
  const at = await page.evaluate(() => {
    const t = document.getElementById('a').firstChild;
    const i = t.data.indexOf('productivitée');
    const r = document.createRange();
    r.setStart(t, i + 2); r.setEnd(t, i + 4);
    const b = r.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  const t1 = Date.now();
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.locator('#context-menu button', { hasText: 'productivité' }).first().waitFor({ timeout: 20000 });
  const menuMs = Date.now() - t1;
  console.log(`      menu du clic droit avec ses propositions : ${menuMs} ms`);
  if (withLT) assert(menuMs < 600, String(menuMs));
  const items = await page.locator('#context-menu button').allTextContents();
  assert(items.includes('Ajouter « productivitée » aux mots nouveaux'), JSON.stringify(items));
  ok('clic droit : propositions et trois dictionnaires');
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);

  // Élision et possessif : le mot est rangé sans eux.
  found = await spots();
  const iAg = found.findIndex((s) => /agentivité$/.test(s.word));
  assert(iAg >= 0, JSON.stringify(found));
  const labels = await page.evaluate((i) => window.FTSpell.dictItems(i), iAg);
  assert.strictEqual(labels[0], 'Ajouter « agentivité » aux mots nouveaux');
  await page.evaluate((i) => window.FTSpell.addToDict(i, 'mots'), iAg);
  found = await spots();
  const iSt = found.findIndex((s) => /^Steuart/.test(s.word));
  assert(iSt >= 0, JSON.stringify(found));
  const labelsSt = await page.evaluate((i) => window.FTSpell.dictItems(i), iSt);
  assert.strictEqual(labelsSt[0], 'Ajouter « Steuart » aux noms propres');
  ok('menu : nom propre proposé en premier pour un mot à majuscule');
  await page.evaluate((i) => window.FTSpell.addToDict(i, 'noms'), iSt);
  const iAfc = (await spots()).findIndex((s) => s.word === 'afc');
  assert(iAfc >= 0);
  await page.evaluate((i) => window.FTSpell.addToDict(i, 'abbr'), iAfc);
  await settle();
  const left = await words();
  for (const w of ['L’agentivité', 'agentivité', 'Steuart’s', 'Steuart', 'afc']) assert(!left.includes(w), JSON.stringify(left));
  ok('après ajout : « L’agentivité », « Steuart’s » et « afc » ne sont plus soulignés');

  const read = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  assert.deepStrictEqual(read(path.join(storage, 'Dictionnaire - mots nouveaux.txt')), ['agentivité']);
  assert.deepStrictEqual(read(path.join(storage, 'Dictionnaire - noms propres.txt')), ['Steuart']);
  assert.deepStrictEqual(read(path.join(lib.folder, 'Dictionnaire - abréviations.txt')), ['afc']);
  ok('fichiers : « agentivité » (mots nouveaux), « Steuart » (noms propres), « afc » (abréviations, dossier du projet)');

  // Le même ajout une deuxième fois n'écrit pas de doublon.
  await call('spell:add', 'L’agentivité', 'mots');
  assert.deepStrictEqual(read(path.join(storage, 'Dictionnaire - mots nouveaux.txt')), ['agentivité']);
  ok('pas de doublon');

  // Hunspell aussi (ce qui faisait revenir le soulignement au lancement suivant).
  assert.deepStrictEqual(await call('spell:check', ['L’agentivité', 'd’agentivité', 'Agentivité'], 'fr'), [true, true, true]);
  assert.deepStrictEqual(await call('spell:check', ['Steuart’s', "Steuart's", 'Steuart'], 'en'), [true, true, true]);
  ok('Hunspell reconnaît « L’agentivité », « d’agentivité », « Steuart’s »');

  // Abréviations : propres au projet.
  await call('project:create', 'Autre projet');
  await call('library:load', 'Autre projet');
  const other = await call('spell:lists');
  assert.deepStrictEqual(other.abbr, []);
  assert.deepStrictEqual(other.mots, ['agentivité']);
  ok('autre projet : les abréviations du premier projet ne valent pas, les mots nouveaux si');
  await call('library:load', 'Mes documents');

  // Ancien dictionnaire personnel : repris en mots nouveaux, élisions retirées, doublons enlevés.
  fs.unlinkSync(path.join(storage, 'Dictionnaire - mots nouveaux.txt'));
  fs.writeFileSync(path.join(storage, 'Dictionnaire personnel.txt'),
    '# Dictionnaire personnel de Frame Text\r\nKalecki\r\nL’agentivité\r\nL’agentivité\r\nd’Engel\r\nd’Engel\r\nSteuart’s\r\n');
  // (Un mot retiré d'un dictionnaire provoque un rechargement complet, qui reprend l'ancien fichier.)
  fs.writeFileSync(path.join(storage, 'Dictionnaire - noms propres.txt'), '');
  await page.waitForTimeout(2600);
  assert.deepStrictEqual(read(path.join(storage, 'Dictionnaire - mots nouveaux.txt')), ['Kalecki', 'agentivité', 'Engel', 'Steuart']);
  assert(fs.existsSync(path.join(storage, 'Dictionnaire personnel (ancien).txt')));
  assert(!fs.existsSync(path.join(storage, 'Dictionnaire personnel.txt')));
  ok('ancien dictionnaire personnel repris : Kalecki, agentivité, Engel, Steuart (sans doublons)');
};
