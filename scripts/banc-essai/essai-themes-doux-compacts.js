// Essai des thèmes doux et compacts de l'interface (renderer/doux.css, compact.css, moderne.js,
// moderne-jeux.js) : choix de la famille et dernière variation retrouvée, un dessin pour chaque outil dans
// chaque jeu d'icônes, réglages personnels proposés, une seule ligne en haut de la fenêtre et par barre
// d'outils, contraste des textes le jour et la nuit, rien de superposé en haut de la fenêtre, retour aux
// thèmes modernes et classiques, choix conservé au redémarrage.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-themes-doux-compacts.js
const assert = require('assert');
module.exports = async ({ page }) => {
  const v = (fn, arg) => page.evaluate(fn, arg);
  await v(() => { document.getElementById('welcome').hidden = true; });
  await page.waitForTimeout(300);
  const origin = await v(() => ({ image: document.querySelector('#image-btn svg').innerHTML, groupes: document.documentElement.dataset.uiGroupes }));

  // jeux d'icônes : les mêmes outils et les mêmes emplacements que celui des thèmes modernes
  const sets = await v(() => {
    const J = window.FTModerneIcones.JEUX;
    return Object.fromEntries(Object.entries(J).map(([k, s]) => [k, { tools: Object.keys(s.TOOLS).sort(), others: s.OTHERS.map(([q]) => q).sort(), modes: Object.keys(s.MODES).sort(), logo: s.LOGO, distinct: new Set(Object.values(s.TOOLS)).size }]));
  });
  assert.deepStrictEqual(Object.keys(sets).sort(), ['biseau', 'compact', 'doux', 'moderne']);
  for (const k of ['biseau', 'doux', 'compact']) {
    for (const part of ['tools', 'others', 'modes']) assert.deepStrictEqual(sets[k][part], sets.moderne[part], `${k} : ${part}`);
    assert.strictEqual(sets[k].distinct, sets[k].tools.length, `${k} : un dessin par outil`);
    assert(sets[k].logo && (k === 'biseau') === (sets[k].logo === sets.moderne.logo), `${k} : logo`);
  }
  console.log('  OK  quatre jeux d\'icônes complets');

  // choix de la famille, dernière variation de chacune
  await v(() => window.FTCustomize.open());
  const state = () => v(() => ({
    famille: document.documentElement.dataset.famille || '', variation: document.documentElement.dataset.moderne || '',
    on: [...document.querySelectorAll('#custom-dialog .md-choice [aria-pressed="true"]')].map((b) => b.dataset.famille),
    cards: [...document.querySelectorAll('#md-grid .theme-card:not([hidden])')].map((b) => b.dataset.variant),
    fields: [...document.querySelectorAll('#md-perso label')].filter((l) => l.offsetParent || l.getClientRects().length || getComputedStyle(l).display === 'contents').map((l) => l.firstChild.data),
    font: getComputedStyle(document.body).fontFamily.split(',')[0].replace(/"/g, '')
  }));
  const family = (f) => page.click(`#custom-dialog .md-choice [data-famille="${f}"]`);
  await family('doux');
  let s = await state();
  assert.strictEqual(s.famille, 'doux'); assert.strictEqual(s.variation, 'doux-ciel'); assert.deepStrictEqual(s.on, ['doux']); assert.strictEqual(s.font, 'Nunito');
  assert.strictEqual(s.cards.length, 6); assert(s.cards.every((id) => id.startsWith('doux-')));
  assert.deepStrictEqual(s.fields, ['Fond', 'Accent', 'Police de l\'interface', 'Police des titres']);
  await page.click('#md-grid [data-variant="doux-peche"]');
  await family('compact');
  s = await state();
  assert.strictEqual(s.variation, 'compact-sapin'); assert.strictEqual(s.font, 'Archivo'); assert.strictEqual(s.cards.length, 6);
  assert.deepStrictEqual(s.fields, ['Colonne', 'Accent', 'Fond', 'Police de l\'interface', 'Police des titres']);
  assert.strictEqual(await v(() => document.documentElement.dataset.uiGroupes), 'masques');
  await family('moderne');
  s = await state();
  assert.strictEqual(s.variation, 'standard'); assert.strictEqual(s.famille, ''); assert.strictEqual(s.cards.length, 12);
  assert.strictEqual(await v(() => document.documentElement.dataset.uiGroupes), origin.groupes, 'noms des groupes remis');
  await family('doux');
  assert.strictEqual((await state()).variation, 'doux-peche', 'dernière variation de la famille');
  // réglage personnel : la teinte du fond
  await v(() => { const i = document.querySelector('#md-perso [data-k="band"]'); i.value = '#d9efe9'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.strictEqual(await v(() => getComputedStyle(document.body).backgroundColor), 'rgb(217, 239, 233)');
  await page.click('#md-perso .md-reset');
  assert.strictEqual(await v(() => getComputedStyle(document.body).backgroundColor), 'rgb(248, 229, 216)');
  await v(() => document.getElementById('custom-dialog').close());
  console.log('  OK  familles, variations, réglages personnels');

  // contraste des textes de chaque variation, le jour et la nuit
  const low = await v(async () => {
    const out = [];
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const px = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = (c) => { const [r, g, b] = px(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const val = (el, k) => getComputedStyle(el).getPropertyValue(k).trim();
    const root = document.documentElement;
    for (const theme of ['light', 'dark']) {
      root.dataset.theme = theme;
      for (const { id, famille } of window.FTModerne.variants()) {
        if (famille === 'moderne') continue;
        window.FTModerne.set(true, id);
        await new Promise((r) => setTimeout(r));
        const side = document.getElementById('sidebar');
        for (const [el, fg, bg, min] of [
          [root, '--ef-ink', '--ef-bg', 7], [root, '--ef-ink', '--ef-page', 7], [root, '--ef-mute', '--ef-page', 4.5], [root, '--ef-mute', '--ef-bg', 4.5], [root, '--ef-red', '--ef-bg', 4.5], [root, '--ef-red', '--ef-redbg', 3.8],
          [root, '--ef-on', '--ef-red', 4.5], [side, '--ef-ink', '--ef-page', 7], [side, '--ef-mute', '--ef-page', 4.5], [side, '--ef-ink', '--ef-bandl', 4]
        ]) {
          const r = ratio(val(el, fg), val(el, bg));
          if (r < min) out.push(`${id} ${theme} ${el.id || 'fenêtre'} ${fg}/${bg} ${r.toFixed(2)} < ${min}`);
        }
      }
    }
    root.dataset.theme = 'light';
    return out;
  });
  assert.deepStrictEqual(low, []);
  console.log('  OK  contrastes, jour et nuit');

  // disposition : rien ne se superpose en haut, barres sur une ligne
  for (const [id, width, top] of [['doux-ciel', 1920, 1], ['doux-ciel', 1600, 1], ['doux-ciel', 1366, 2], ['compact-sapin', 1920, 1], ['compact-sapin', 1600, 1], ['compact-sapin', 1366, 2], ['compact-sapin', 1100, 2], ['doux-ciel', 1100, 2]]) {
    await page.setViewportSize({ width, height: 850 });
    await v((x) => window.FTModerne.set(true, x), id);
    await page.waitForTimeout(350);
    const lay = await v(() => {
      const tabs = document.getElementById('view-tabs');
      const boxes = [...tabs.children].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
      const hits = [];
      for (const a of boxes) for (const b of boxes) if (a.id < b.id && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) hits.push(a.id + ' / ' + b.id);
      const edge = tabs.getBoundingClientRect().right - parseFloat(getComputedStyle(tabs).paddingRight);
      const lines = (bar) => new Set([...document.querySelectorAll(`#${bar} .tb-group`)].filter((g) => g.getClientRects().length).map((g) => Math.round(g.getBoundingClientRect().top / 8))).size;
      return { hits, out: boxes.filter((b) => b.r > edge + 1).map((b) => b.id), rows: new Set(boxes.map((b) => (b.t < tabs.getBoundingClientRect().top + 40 ? 1 : 2))).size, l1: lines('toolbar'), l2: lines('toolbar2'), wide: document.documentElement.scrollWidth <= innerWidth };
    });
    const name = `${id} à ${width}`;
    assert.deepStrictEqual(lay.hits, [], name + ' : superposition'); assert.deepStrictEqual(lay.out, [], name + ' : sous les boutons de la fenêtre'); assert(lay.wide, name + ' : débordement');
    assert.strictEqual(lay.rows, top, name + ' : lignes du haut');
    if (width >= 1366) assert.deepStrictEqual([lay.l1, lay.l2], [1, 1], name + ' : une ligne par barre');
  }
  await page.setViewportSize({ width: 1300, height: 850 });
  console.log('  OK  haut de la fenêtre et barres, de 1100 à 1920 pixels');

  // conservé au redémarrage ; retour aux thèmes classiques
  await v(() => window.FTModerne.set(true, 'compact-encre'));
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForTimeout(1500);
  const re = await v(() => ({ f: document.documentElement.dataset.famille, id: document.documentElement.dataset.moderne, icon: (() => { const x = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); x.innerHTML = window.FTModerneIcones.JEUX.compact.TOOLS.image; return document.querySelector('#image-btn svg').innerHTML === x.innerHTML; })(), last: JSON.parse(localStorage.getItem('tomatoes-theme-moderne')).last }));
  assert.deepStrictEqual(re, { f: 'compact', id: 'compact-encre', icon: true, last: { doux: 'doux-ciel', compact: 'compact-encre', moderne: 'standard' } });
  await v(() => window.FTModerne.setFamily('classique'));
  const off = await v(() => ({ f: document.documentElement.dataset.famille || '', m: document.documentElement.dataset.moderne || '', image: document.querySelector('#image-btn svg').innerHTML, groupes: document.documentElement.dataset.uiGroupes }));
  assert.deepStrictEqual(off, { f: '', m: '', image: origin.image, groupes: origin.groupes });
  console.log('  OK  conservé au redémarrage, thèmes classiques remis');
};
