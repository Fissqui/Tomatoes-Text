// Essai des thèmes modernes de l'interface (renderer/moderne.css, moderne.js, moderne-icones.js) : thème
// moderne Standard pour une nouvelle installation, thème classique gardé par une installation qui l'avait réglé
// (le banc part des thèmes classiques, run.js) ; icône du logiciel (fenêtre et raccourcis, raccourcis.js) ; avec les thèmes modernes, couleurs, police et bandeau, réglages visuels de l'aspect
// remplacés (et remis quand le thème les repose, en mode lune par exemple) ; variations (Standard, Clair, Rouge,
// Marine… Papier, douze) ; personnalisation d'une variation ; volet de navigation sous le bandeau ; « Thèmes classiques » rend le thème choisi ; le choix est conservé au redémarrage. Jeu d'icônes et
// logo, crépuscule à page blanche.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-moderne.js
const assert = require('assert');
const NAMES = ['Standard', 'Clair', 'Rouge', 'Marine', 'Ardoise', 'Pétrole', 'Forêt', 'Bordeaux', 'Aubergine', 'Graphite', 'Sable', 'Papier'];
module.exports = async ({ page }) => {
  const v = (fn, arg) => page.evaluate(fn, arg);
  await page.waitForTimeout(400);
  const before = await v(() => ({ ds: { ...document.documentElement.dataset }, bg: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontFamily }));
  assert(!('moderne' in before.ds), 'thèmes classiques enregistrés (banc)');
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
    cards: [...document.querySelectorAll('#md-grid .theme-card:not([hidden])')].map((b) => [b.querySelector('.theme-name').textContent, b.classList.contains('on')]),
    panel: !document.getElementById('md-panel').hidden, classic: getComputedStyle(document.getElementById('custom-panel')).display !== 'none' && getComputedStyle(document.querySelector('#custom-dialog .styles-tabs')).display !== 'none'
  }));
  assert.deepStrictEqual(await choice(), {
    families: [['Thèmes modernes', 'true'], ['Thèmes doux', 'false'], ['Thèmes compacts', 'false'], ['Thèmes classiques', 'false']],
    cards: NAMES.map((n) => [n, n === 'Standard']), panel: true, classic: false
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
  assert.deepStrictEqual((await choice()).cards, NAMES.map((n) => [n, n === 'Marine']));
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
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForTimeout(1500);
  const re = await v(() => ({ v: document.documentElement.dataset.moderne, icons: document.querySelectorAll(':is(#toolbar, #toolbar2) svg.ef-ic').length, logo: document.querySelector('.brand-logo').getAttribute('viewBox'), look: document.documentElement.dataset.uiButtons }));
  assert.strictEqual(re.v, 'clair', 'variation conservée'); assert(re.icons >= 45, 'icônes au démarrage : ' + re.icons); assert.strictEqual(re.logo, '0 0 512 512'); assert.strictEqual(re.look, 'plats');
  console.log('  OK  conservé au redémarrage');

  // nouvelle installation (aucun choix enregistré) : thème moderne Standard, choix enregistré
  // (localStorage est enregistré un peu après l'écriture : attente avant de recharger la page.)
  await v(() => { localStorage.removeItem('tomatoes-theme-moderne'); });
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForTimeout(1500);
  const fresh = await v(() => ({ v: document.documentElement.dataset.moderne, logo: document.querySelector('.brand-logo').getAttribute('viewBox'), band: getComputedStyle(document.querySelector('.sidebar-header')).backgroundColor, stored: JSON.parse(localStorage.getItem('tomatoes-theme-moderne')) }));
  assert.deepStrictEqual(fresh, { v: 'standard', logo: '0 0 512 512', band: 'rgb(14, 15, 17)', stored: { on: true, variant: 'standard' } });
  // installation antérieure sans choix, avec un thème classique réglé : il reste
  await v(async () => {
    const s = await window.frameText.loadSettings();
    await window.frameText.saveSettings({ ...s, appearance: { theme: 'cerise', font: '', size: 0, colors: { light: {}, dark: {} }, look: {}, image: '' } });
    localStorage.removeItem('tomatoes-theme-moderne');
  });
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForTimeout(1500);
  const kept = await v(() => ({ moderne: 'moderne' in document.documentElement.dataset, stored: JSON.parse(localStorage.getItem('tomatoes-theme-moderne')) }));
  assert.deepStrictEqual(kept, { moderne: false, stored: { on: false, variant: 'standard' } });
  // choix enregistré : jamais remplacé
  await page.reload();
  await page.waitForTimeout(1200);
  assert.strictEqual(await v(() => 'moderne' in document.documentElement.dataset), false);
  console.log('  OK  thème moderne par défaut, thème classique réglé gardé, choix respecté');

  // icône du logiciel : moderne par défaut ; « Classique » change la fenêtre et l'enregistre
  const electron = require('electron');
  const fs = require('fs');
  const path = require('path');
  const userData = electron._test.paths.userData;
  await v(() => window.FTCustomize.open());
  const pressed = () => v(() => [...document.querySelectorAll('#custom-dialog .modal-actions .md-icone button')].map((b) => [b.dataset.icone, b.getAttribute('aria-pressed'), b.querySelector('img').naturalWidth > 0]));
  assert.deepStrictEqual(await pressed(), [['classique', 'false', true], ['moderne', 'true', true]]);
  assert.strictEqual(await v(() => window.frameText.appIcon()), 'moderne');
  await page.click('#custom-dialog .modal-actions .md-icone [data-icone="classique"]');
  await page.waitForTimeout(200);
  assert.deepStrictEqual(await pressed(), [['classique', 'true', true], ['moderne', 'false', true]]);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(userData, 'icone.json'), 'utf8')), { icone: 'classique' });
  assert.match(String(electron._test.icon), /assets[\\/]icon\.png$/);
  await page.click('#custom-dialog .modal-actions .md-icone [data-icone="moderne"]');
  await page.waitForTimeout(200);
  assert.match(String(electron._test.icon), /assets[\\/]icon-paragraphe\.png$/);
  assert.strictEqual(await v(() => window.frameText.appIcon()), 'moderne');
  await v(() => document.getElementById('custom-dialog').close());
  // raccourcis de Windows (faux shell) : seuls ceux qui lancent le logiciel changent d'icône, une fois
  const icone = require(path.join(process.env.FT_SRC || path.join(__dirname, '..', '..', 'src'), 'raccourcis.js'));
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ft-lnk-'));
  const links = { 'Tomatoes Text.lnk': { target: 'C:\\App\\Tomatoes Text.exe' }, 'Autre.lnk': { target: 'C:\\Autre\\autre.exe' }, 'Copie.lnk': { target: 'C:\\App\\Tomatoes Text.exe', icon: 'C:\\x.ico', iconIndex: 0 } };
  for (const n of Object.keys(links)) fs.writeFileSync(path.join(tmp, n), '');
  fs.writeFileSync(path.join(tmp, 'note.txt'), '');
  const writes = [];
  const shell = {
    readShortcutLink: (f) => ({ ...links[path.basename(f)] }),
    writeShortcutLink: (f, op, o) => { writes.push([path.basename(f), op, o.icon, o.iconIndex, o.target]); Object.assign(links[path.basename(f)], o); return true; }
  };
  const files = icone.iconFiles('C:\\App\\resources\\app\\src\\assets', 'moderne');
  assert.strictEqual(icone.syncShortcuts({ dirs: [tmp, path.join(tmp, 'absent')], exe: 'C:\\App\\Tomatoes Text.exe', ico: files.ico, shell }), 2);
  assert.deepStrictEqual(writes.map((w) => w[0]).sort(), ['Copie.lnk', 'Tomatoes Text.lnk']);
  assert(writes.every((w) => w[1] === 'update' && /icon-paragraphe\.ico$/.test(w[2]) && w[3] === 0 && w[4] === 'C:\\App\\Tomatoes Text.exe'));
  assert.strictEqual(icone.syncShortcuts({ dirs: [tmp], exe: 'C:\\App\\Tomatoes Text.exe', ico: files.ico, shell }), 0, 'rien à refaire');
  assert.strictEqual(icone.syncShortcuts({ dirs: [tmp], exe: 'C:\\App\\Tomatoes Text.exe', ico: icone.iconFiles('C:\\A', 'classique').ico, shell }), 2);
  assert.deepStrictEqual(icone.shortcutDirs((k) => '/' + k).map((d) => d.split(path.sep).slice(-2).join('/')), ['/desktop', 'Start Menu/Programs', 'Internet Explorer/Quick Launch', 'User Pinned/TaskBar', 'User Pinned/StartMenu']);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('  OK  icône du logiciel : choix, fenêtre, raccourcis');

  // variations calculées (Forêt) : couleurs posées sur :root, recalculées la nuit ; volet de navigation sur le bandeau
  await v(() => window.FTModerne.set(true, 'foret'));
  await v(() => document.getElementById('navpane-toggle').click());
  await page.waitForTimeout(500);
  const bands = () => v(() => ({
    side: getComputedStyle(document.querySelector('.sidebar-header')).backgroundColor,
    nav: getComputedStyle(document.querySelector('#navpane .nav-header')).backgroundColor,
    navH: document.querySelector('#navpane .nav-header').getBoundingClientRect().height,
    sideH: document.querySelector('.sidebar-header').getBoundingClientRect().height,
    title: getComputedStyle(document.querySelector('#navpane .nav-title')).color,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  }));
  const day = await bands();
  assert.deepStrictEqual(day, { side: 'rgb(24, 58, 43)', nav: 'rgb(24, 58, 43)', navH: 64, sideH: 64, title: 'rgb(255, 255, 255)', accent: '#2c7a4b' });
  await v(() => document.getElementById('theme-toggle').click());
  await v(() => document.getElementById('theme-toggle').click());
  const night = await bands();
  assert.strictEqual(night.nav, night.side); assert.notStrictEqual(night.side, day.side); assert.notStrictEqual(night.accent, day.accent);
  await v(() => document.getElementById('theme-toggle').click());
  // classiques : plus de couleurs posées
  await v(() => window.FTModerne.set(false));
  assert.strictEqual(await v(() => document.documentElement.style.getPropertyValue('--ef-band')), '');
  await v(() => window.FTModerne.set(true, 'standard'));
  assert.strictEqual(await v(() => document.documentElement.style.getPropertyValue('--ef-band')), '', 'Standard : couleurs de moderne.css');
  assert.strictEqual((await bands()).nav, 'rgb(14, 15, 17)');
  console.log('  OK  douze variations, couleurs calculées jour et nuit, volet de navigation sur le bandeau');

  // personnaliser Standard : bandeau, accent, hauteur, police ; gardé au redémarrage ; « Rétablir »
  await v(() => window.FTCustomize.open());
  const setField = (k, val) => v(([k, val]) => {
    const el = document.querySelector(`#md-perso [data-k="${k}"]`);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [k, val]);
  assert.strictEqual(await v(() => document.querySelector('#md-perso .md-perso-title').textContent), 'Personnaliser « Standard »');
  assert.strictEqual(await v(() => document.querySelector('#md-perso .md-reset').disabled), true);
  await setField('band', '#203040');
  await setField('accent', '#008060');
  await setField('hauteur', 'compacte');
  await setField('police', 'Roboto');
  const custom = () => v(() => ({
    band: getComputedStyle(document.querySelector('.sidebar-header')).backgroundColor,
    h: document.querySelector('.sidebar-header').getBoundingClientRect().height,
    navH: document.querySelector('#navpane .nav-header').getBoundingClientRect().height,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    font: getComputedStyle(document.body).fontFamily,
    thumb: document.querySelector('#md-grid [data-variant="standard"] .md-prev').style.getPropertyValue('--m-band'),
    reset: document.querySelector('#md-perso .md-reset').disabled,
    stored: JSON.parse(localStorage.getItem('tomatoes-theme-moderne'))
  }));
  const c1 = await custom();
  assert.deepStrictEqual(c1, {
    band: 'rgb(32, 48, 64)', h: 52, navH: 52, accent: '#008060', font: c1.font, thumb: '#203040', reset: false,
    stored: { on: true, variant: 'standard', custom: { standard: { band: '#203040', accent: '#008060', hauteur: 'compacte', police: 'Roboto' } } }
  });
  assert.match(c1.font, /^"?Roboto/);
  // valeur d'origine choisie : réglage retiré
  await setField('police', 'Inter');
  assert.deepStrictEqual((await custom()).stored.custom.standard, { band: '#203040', accent: '#008060', hauteur: 'compacte' });
  // les autres variations gardent leurs couleurs
  await page.click('#md-grid .theme-card[data-variant="clair"]');
  assert.strictEqual(await v(() => document.querySelector('#md-perso [data-k="band"]').value), '#ffffff');
  assert.strictEqual((await custom()).band, 'rgb(255, 255, 255)');
  await page.click('#md-grid .theme-card[data-variant="standard"]');
  await v(() => document.getElementById('custom-dialog').close());
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForTimeout(1500);
  const c2 = await custom();
  assert.strictEqual(c2.band, 'rgb(32, 48, 64)'); assert.strictEqual(c2.h, 52); assert.strictEqual(c2.accent, '#008060');
  await v(() => window.FTCustomize.open());
  assert.strictEqual(await v(() => document.querySelector('#md-perso [data-k="hauteur"]').value), 'compacte');
  await page.click('#md-perso .md-reset');
  const c3 = await custom();
  assert.strictEqual(c3.band, 'rgb(14, 15, 17)'); assert.strictEqual(c3.h, 64); assert.strictEqual(c3.reset, true);
  assert.deepStrictEqual(c3.stored, { on: true, variant: 'standard' });
  assert(!/--ef-(?!logo-(haut|bas|lisere|opacite|clair|vif):)/.test(await v(() => document.documentElement.getAttribute('style') || '')), 'aucune variable --ef- restée (sauf celles du logo, posées pour tout thème moderne)');
  await v(() => document.getElementById('custom-dialog').close());
  console.log('  OK  personnalisation : bandeau, accent, hauteur, police, par variation, gardée au redémarrage, Rétablir');
  // logo : signe lisible sur son carré dans toutes les variations, le jour et la nuit
  const logos = await v(() => {
    const lum = (h) => { const n = parseInt(h.slice(1), 16); const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const out = [];
    const variants = [...document.querySelectorAll('#md-grid button[data-variant]')].map((b) => b.dataset.variant);
    for (const theme of ['light', 'dark']) for (const id of variants) {
      document.documentElement.dataset.theme = theme;
      window.FTModerne.set(true, id);
      const s = document.documentElement.style;
      const [a, b] = [lum(s.getPropertyValue('--ef-logo-vif')), lum(s.getPropertyValue('--ef-logo-haut'))].sort((p, q) => q - p);
      out.push([theme + ' ' + id, (a + 0.05) / (b + 0.05)]);
    }
    document.documentElement.dataset.theme = 'light';
    window.FTModerne.set(true, 'standard');
    return out;
  });
  assert(logos.length >= 48 && logos.every(([, c]) => c >= 3), JSON.stringify(logos.filter(([, c]) => !(c >= 3))));
  console.log('  OK  logo : signe lisible sur son carré dans toutes les variations, le jour et la nuit');
};
