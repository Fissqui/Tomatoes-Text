// Essai des thèmes modernes de l'interface (renderer/moderne.css, moderne.js, moderne-icones.js) : thèmes
// classiques par défaut ; avec les thèmes modernes, couleurs, police et bandeau, réglages visuels de l'aspect
// remplacés (et remis quand le thème les repose, en mode lune par exemple) ; variations (Standard, Clair, Rouge,
// Marine) ; « Thèmes classiques » rend le thème choisi ; le choix est conservé au redémarrage. Jeu d'icônes et
// logo, crépuscule à page blanche.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-moderne.js
const assert = require('assert');
module.exports = async ({ page }) => {
  const v = (fn, arg) => page.evaluate(fn, arg);
  await page.waitForTimeout(400);
  const before = await v(() => ({ ds: { ...document.documentElement.dataset }, bg: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontFamily }));
  assert(!('moderne' in before.ds), 'désactivé par défaut');
  await v(() => window.FTCustomize.init({ theme: 'cerise' }, () => {}));
  const cerise = await v(() => ({ ...document.documentElement.dataset }));
  await v(() => window.FTModerne.set(true));
  const on = await v(() => ({ ds: { ...document.documentElement.dataset }, bg: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontFamily, band: getComputedStyle(document.querySelector('.sidebar-header')).backgroundColor }));
  assert.strictEqual(on.ds.moderne, 'standard'); assert.strictEqual(on.bg, 'rgb(238, 239, 241)'); assert.match(on.font, /^Inter/); assert.strictEqual(on.band, 'rgb(14, 15, 17)');
  assert.strictEqual(on.ds.uiOnglets, 'onglets'); assert.strictEqual(on.ds.uiButtons, 'plats');
  // le thème repose ses réglages (mode lune) : ceux des thèmes modernes restent
  await v(() => document.getElementById('theme-toggle').click());
  await v(() => document.getElementById('theme-toggle').click());
  const dark = await v(() => ({ ds: { ...document.documentElement.dataset }, bg: getComputedStyle(document.body).backgroundColor }));
  assert.strictEqual(dark.ds.theme, 'dark'); assert.strictEqual(dark.ds.uiButtons, 'plats'); assert.strictEqual(dark.bg, 'rgb(15, 16, 18)');
  await v(() => document.getElementById('theme-toggle').click());
  // choix dans Thème du logiciel
  await v(() => window.FTCustomize.open());
  const choice = () => v(() => ({
    families: [...document.querySelectorAll('#custom-dialog .md-choice button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
    cards: [...document.querySelectorAll('#md-grid .theme-card')].map((b) => [b.querySelector('.theme-name').textContent, b.classList.contains('on')]),
    panel: !document.getElementById('md-panel').hidden, classic: getComputedStyle(document.getElementById('custom-panel')).display !== 'none' && getComputedStyle(document.querySelector('#custom-dialog .styles-tabs')).display !== 'none'
  }));
  assert.deepStrictEqual(await choice(), {
    families: [['Thèmes classiques', 'false'], ['Thèmes modernes', 'true']],
    cards: [['Standard', true], ['Clair', false], ['Rouge', false], ['Marine', false]], panel: true, classic: false
  });
  // variations : le bandeau et l'accent changent, le choix est gardé
  const band = () => v(() => ({ v: document.documentElement.dataset.moderne, band: getComputedStyle(document.querySelector('.sidebar-header')).backgroundColor, ink: getComputedStyle(document.querySelector('.sidebar-header h1')).color, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() }));
  const seen = {};
  for (const name of ['Clair', 'Rouge', 'Marine']) {
    await page.click(`#md-grid .theme-card[data-variant="${name.toLowerCase()}"]`);
    seen[name] = await band();
  }
  assert.deepStrictEqual(seen.Clair, { v: 'clair', band: 'rgb(255, 255, 255)', ink: 'rgb(17, 18, 20)', accent: '#c8102e' });
  assert.deepStrictEqual(seen.Rouge, { v: 'rouge', band: 'rgb(200, 16, 46)', ink: 'rgb(255, 255, 255)', accent: '#c8102e' });
  assert.deepStrictEqual(seen.Marine, { v: 'marine', band: 'rgb(19, 35, 63)', ink: 'rgb(255, 255, 255)', accent: '#1d55c4' });
  assert.deepStrictEqual((await choice()).cards, [['Standard', false], ['Clair', false], ['Rouge', false], ['Marine', true]]);
  assert.deepStrictEqual(await v(() => JSON.parse(localStorage.getItem('tomatoes-theme-moderne'))), { on: true, variant: 'marine' });
  await page.click('#md-grid .theme-card[data-variant="standard"]');
  await v(() => document.querySelector('#custom-dialog .md-choice [data-famille="classique"]').click());
  const off = await v(() => ({ ds: { ...document.documentElement.dataset }, stored: JSON.parse(localStorage.getItem('tomatoes-theme-moderne')) }));
  assert(!('moderne' in off.ds)); assert.deepStrictEqual(off.stored, { on: false, variant: 'standard' });
  const back = await choice();
  assert(!back.panel && back.classic, 'onglets des thèmes classiques de nouveau affichés');
  for (const k of ['uiOnglets', 'uiButtons', 'uiFond', 'uiWindows']) assert.strictEqual(off.ds[k], cerise[k], k);
  await v(() => document.getElementById('custom-dialog').close());
  console.log('  OK  choix de la famille, variations, réglages du thème remis, mode lune');
  // jeu d'icônes et logo : posés avec les thèmes modernes, ceux d'origine remis ensuite
  const icons = () => v(() => ({
    image: document.querySelector('#image-btn svg').innerHTML, vb: document.querySelector('#image-btn svg').getAttribute('viewBox'),
    n: document.querySelectorAll(':is(#toolbar, #toolbar2) svg.ef-ic').length, logo: document.querySelector('.brand-logo').getAttribute('viewBox'),
    mode: document.querySelector('#theme-toggle svg').getAttribute('viewBox')
  }));
  const i0 = await icons();
  assert.strictEqual(i0.n, 0); assert.strictEqual(i0.vb, '0 0 24 24'); assert.strictEqual(i0.logo, '0 0 256 256');
  await v(() => window.FTModerne.set(true));
  const i1 = await icons();
  assert(i1.n >= 45, 'icônes des barres : ' + i1.n); assert.strictEqual(i1.vb, '0 0 20 20'); assert.strictEqual(i1.logo, '0 0 512 512'); assert.strictEqual(i1.mode, '0 0 20 20');
  const box = await v(() => getComputedStyle(document.querySelector('#toolbar .tb-group')).backgroundImage.split('linear-gradient').length - 1);
  assert.strictEqual(box, 5, 'groupe dans un bloc bordé');
  // crépuscule : logiciel sombre, page blanche à l'encre noire ; l'icône du mode suit
  await v(() => document.getElementById('theme-toggle').click());
  const tw = await v(() => ({ paper: document.documentElement.dataset.paper, page: getComputedStyle(document.getElementById('page')).backgroundColor, ink: getComputedStyle(document.getElementById('editor')).color, bg: getComputedStyle(document.body).backgroundColor, mode: document.querySelector('#theme-toggle svg').classList.contains('ef-ic') }));
  assert.strictEqual(tw.paper, 'light'); assert.strictEqual(tw.page, 'rgb(255, 255, 255)'); assert.strictEqual(tw.ink, 'rgb(17, 18, 20)'); assert.strictEqual(tw.bg, 'rgb(12, 13, 15)'); assert(tw.mode);
  await v(() => { document.getElementById('theme-toggle').click(); document.getElementById('theme-toggle').click(); });
  await v(() => window.FTModerne.set(false));
  assert.deepStrictEqual(await icons(), i0);
  console.log('  OK  icônes et logo posés puis remis, crépuscule à page blanche');
  // conservé au redémarrage
  await v(() => window.FTModerne.set(true, 'clair'));
  await page.reload();
  await page.waitForTimeout(1500);
  const re = await v(() => ({ v: document.documentElement.dataset.moderne, icons: document.querySelectorAll(':is(#toolbar, #toolbar2) svg.ef-ic').length, logo: document.querySelector('.brand-logo').getAttribute('viewBox'), look: document.documentElement.dataset.uiButtons }));
  assert.strictEqual(re.v, 'clair', 'variation conservée'); assert(re.icons >= 45, 'icônes au démarrage : ' + re.icons); assert.strictEqual(re.logo, '0 0 512 512'); assert.strictEqual(re.look, 'plats');
  console.log('  OK  conservé au redémarrage');
};
