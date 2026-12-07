// Essai de la fenêtre sans barre de titre (renderer/fenetre.js, main.js) : place gardée aux boutons de
// fenêtre (à droite des onglets, ou en haut du volet de droite), leurs couleurs selon ce qui occupe l'angle
// (thème classique, thème moderne, volet, accueil, boîte ouverte), régions qui déplacent la fenêtre, et menu
// du logiciel dans l'interface (bouton « Menu », touche Alt, clavier, cases cochées).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-fenetre.js
const assert = require('assert');
module.exports = async ({ page, electron }) => {
  const v = (fn, arg) => page.evaluate(fn, arg);
  const ok = (text) => console.log('  ✓ ' + text);
  const wait = (ms) => page.waitForTimeout(ms);
  const overlay = async () => { await wait(650); return electron._test.overlay; };
  const region = (sel, pseudo) => v(([s, p]) => { const el = document.querySelector(s); return el ? getComputedStyle(el, p || undefined).getPropertyValue('app-region') || getComputedStyle(el, p || undefined).webkitAppRegion : null; }, [sel, pseudo]);
  await wait(400);
  await v(() => { if (window.FTWelcome.isOpen()) window.FTWelcome.hide(); });
  await v(() => window.FTApp.newDocumentWith('Fenêtre', '<p>Un texte à couper.</p>'));

  // 1. Place et couleurs des boutons de fenêtre, thème classique
  const base = await v(() => {
    const tabs = document.getElementById('view-tabs');
    const last = Array.from(tabs.children).filter((c) => c.offsetParent).reduce((m, c) => Math.max(m, c.getBoundingClientRect().right), 0);
    return { cls: document.documentElement.classList.contains('sans-cadre'), w: getComputedStyle(document.documentElement).getPropertyValue('--win-ctl-w').trim(), last, width: window.innerWidth, bg: getComputedStyle(tabs).backgroundColor };
  });
  assert(base.cls, 'classe sans-cadre');
  assert.strictEqual(base.w, '138px');
  assert(base.last <= base.width - 138, `le dernier bouton du haut (${base.last}) laisse la place des boutons de fenêtre`);
  let o = await overlay();
  assert.deepStrictEqual(o, { color: '#f4f1ea', symbolColor: '#2b2823', height: 32 }, JSON.stringify(o));
  ok('thème classique : 138 px gardés à droite des onglets, boutons de fenêtre aux couleurs du fond et de l’encre');

  // 2. Régions qui déplacent la fenêtre
  assert.strictEqual(await region('#view-tabs'), 'drag');
  assert.strictEqual(await region('.sidebar-header'), 'drag');
  for (const sel of ['#menu-btn', '#tab-document', '#palette-btn', '#theme-toggle', '.brand', '#mode-switch', '#custom-dialog', '#context-menu', '#app-menu']) assert.strictEqual(await region(sel), 'no-drag', sel);
  ok('bandeau : prise de la fenêtre ; boutons, onglets, recherche, boîtes et menus hors de la prise');

  // 3. Menu du logiciel
  assert.strictEqual(await v(() => document.getElementById('menu-btn').hidden), false);
  await page.click('#menu-btn');
  await wait(150);
  const menu = await v(() => ({
    open: !document.getElementById('app-menu').hidden,
    cols: Array.from(document.querySelectorAll('#app-menu .am-col > h3')).map((h) => h.textContent),
    file: Array.from(document.querySelectorAll('#app-menu .am-col:first-child .am-label')).map((n) => n.textContent),
    keys: Object.fromEntries(Array.from(document.querySelectorAll('#app-menu .am-item')).filter((b) => b.querySelector('.am-key')).map((b) => [b.querySelector('.am-label').textContent, b.querySelector('.am-key').textContent])),
    checks: Object.fromEntries(Array.from(document.querySelectorAll('#app-menu [role="menuitemcheckbox"]')).map((b) => [b.querySelector('.am-label').textContent, b.getAttribute('aria-checked')])),
    sub: Array.from(document.querySelectorAll('#app-menu .am-sub .am-label')).map((n) => n.textContent),
    box: (() => { const r = document.getElementById('app-menu').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight; })(),
    focus: document.activeElement && document.activeElement.id
  }));
  assert(menu.open);
  assert.deepStrictEqual(menu.cols, ['Fichier', 'Édition', 'Affichage', 'Aide']);
  assert.deepStrictEqual(menu.file.slice(0, 3), ['Accueil', 'Nouveau document', 'Nouveau document depuis un modèle…']);
  assert.strictEqual(menu.file[menu.file.length - 1], 'Quitter');
  assert.strictEqual(menu.keys['Enregistrer une copie sous…'], 'Ctrl+Maj+S');
  assert.strictEqual(menu.keys.Couper, 'Ctrl+X'); assert.strictEqual(menu.keys['Plein écran'], 'F11'); assert.strictEqual(menu.keys['Zoom avant'], 'Ctrl++');
  assert.strictEqual(menu.checks['Vérifier la grammaire'], 'true'); assert.strictEqual(menu.checks['Mode présentation'], 'false');
  assert.deepStrictEqual(menu.sub, ['Noms propres', 'Mots nouveaux', 'Abréviations du projet']);
  assert(menu.box, 'menu dans la fenêtre');
  assert.notStrictEqual(menu.focus, 'menu-btn', 'le texte garde le curseur');
  ok('bouton « Menu » : Fichier, Édition, Affichage et Aide côte à côte, raccourcis et cases cochées du menu du logiciel');

  // Une entrée : la commande part, le menu se ferme
  await page.click('#app-menu .am-item:has(.am-label:text-is("Thème du logiciel…"))');
  await wait(300);
  assert.strictEqual(await v(() => document.getElementById('custom-dialog').open), true);
  assert.strictEqual(await v(() => window.FTFenetre.menu.isOpen()), false);
  o = await overlay();
  assert.notStrictEqual(o.color, '#f4f1ea', 'angle assombri par le voile de la boîte');
  await v(() => document.getElementById('custom-dialog').close());
  o = await overlay();
  assert.strictEqual(o.color, '#f4f1ea');
  ok('entrée « Thème du logiciel… » : boîte ouverte, menu fermé ; les boutons de fenêtre suivent le voile de la boîte');

  // Case à cocher et rôle du système
  await page.click('#menu-btn'); await wait(150);
  await page.click('#app-menu .am-item:has(.am-label:text-is("Afficher les tags au-dessus des documents"))');
  await wait(300);
  await page.click('#menu-btn'); await wait(150);
  assert.strictEqual(await v(() => Array.from(document.querySelectorAll('#app-menu [role="menuitemcheckbox"]')).find((b) => /tags/.test(b.textContent)).getAttribute('aria-checked')), 'false');
  await page.click('#app-menu .am-item:has(.am-label:text-is("Afficher les tags au-dessus des documents"))');
  await page.click('#menu-btn'); await wait(150);
  await page.click('#app-menu .am-item:has(.am-label:text-is("Copier"))');
  await wait(150);
  assert.deepStrictEqual((electron._test.roles || []).slice(-1), ['copy']);
  ok('case décochée puis recochée par le menu ; « Copier » transmis au système');

  // Clavier : Alt ouvre sur la première entrée, flèches, première lettre, Entrée, Échap
  await page.click('#editor p');
  await page.keyboard.press('Alt');
  await wait(200);
  const active = () => v(() => { const a = document.querySelector('#app-menu .am-item.active'); return a ? a.querySelector('.am-label').textContent : null; });
  assert.strictEqual(await active(), 'Accueil');
  await page.keyboard.press('ArrowDown'); assert.strictEqual(await active(), 'Nouveau document');
  await page.keyboard.press('ArrowRight'); assert.strictEqual(await active(), 'Rétablir');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); assert.strictEqual(await active(), 'Abréviations du projet');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Home'); assert.strictEqual(await active(), 'Thème du document…');
  await page.keyboard.press('r'); assert.strictEqual(await active(), 'Raccourcis clavier…');
  const text = () => v(() => document.querySelector('#editor p').textContent);
  assert.strictEqual(await text(), 'Un texte à couper.', 'les touches ne vont pas au texte');
  await page.keyboard.press('Escape'); await wait(100);
  assert.strictEqual(await v(() => window.FTFenetre.menu.isOpen()), false);
  await page.keyboard.press('Alt'); await wait(200);
  await page.keyboard.press('Alt'); await wait(100);
  assert.strictEqual(await v(() => window.FTFenetre.menu.isOpen()), false, 'Alt referme');
  // AltGr (Ctrl+Alt droite), Alt+touche et Alt+clic n'ouvrent rien
  await page.keyboard.down('Control'); await page.keyboard.down('AltRight'); await page.keyboard.up('AltRight'); await page.keyboard.up('Control');
  await page.keyboard.down('Alt'); await page.keyboard.press('ArrowLeft'); await page.keyboard.up('Alt');
  await page.keyboard.down('Alt'); await page.mouse.click(700, 500); await page.keyboard.up('Alt');
  await wait(150);
  assert.strictEqual(await v(() => window.FTFenetre.menu.isOpen()), false);
  // Clic ailleurs : fermé
  await page.click('#menu-btn'); await wait(150);
  await page.mouse.click(700, 843); await wait(100);
  assert.strictEqual(await v(() => window.FTFenetre.menu.isOpen()), false);
  ok('clavier : Alt ouvre et referme, flèches entre les entrées et les menus, première lettre, Échap ; AltGr, Alt+touche et Alt+clic sans effet');

  // 4. Volet de droite : les boutons de fenêtre passent au-dessus de lui
  await v(() => window.FTAssistant.toggle(true));
  await wait(500);
  const pane = await v(() => {
    const tabs = document.getElementById('view-tabs');
    const a = document.getElementById('assist');
    return { pad: getComputedStyle(tabs).paddingRight, top: Math.round(a.querySelector('.assist-inner').getBoundingClientRect().top), strip: getComputedStyle(a, '::before').height, width: a.offsetWidth };
  });
  assert.strictEqual(pane.pad, '12px'); assert.strictEqual(pane.top, 32); assert.strictEqual(pane.strip, '32px'); assert(pane.width >= 300);
  assert.strictEqual(await region('#assist', '::before'), 'drag');
  o = await overlay();
  assert.deepStrictEqual(o, { color: '#ebe6db', symbolColor: '#2b2823', height: 32 }, JSON.stringify(o));
  ok('volet « Aide au texte » ouvert : son contenu commence sous les boutons de fenêtre, qui prennent sa couleur');

  // 5. Thèmes modernes : boutons sur le bandeau, qui se prolonge au-dessus du volet
  await v(() => window.FTModerne.set(true, 'standard'));
  o = await overlay();
  assert.deepStrictEqual(o, { color: '#0e0f11', symbolColor: '#e4e4e7', height: 32 }, JSON.stringify(o));
  const band = await v(() => { const a = document.getElementById('assist'); return { top: Math.round(a.querySelector('.assist-inner').getBoundingClientRect().top), bg: getComputedStyle(a, '::before').backgroundColor }; });
  assert.strictEqual(band.top, 64); assert.strictEqual(band.bg, 'rgb(14, 15, 17)');
  await v(() => window.FTAssistant.toggle(false));
  await wait(500);
  const modern = await v(() => {
    const tabs = document.getElementById('view-tabs');
    const row = Array.from(tabs.children).filter((c) => c.offsetParent && c.getBoundingClientRect().top < 60);
    const b = document.getElementById('menu-btn').getBoundingClientRect();
    return { last: row.reduce((m, c) => Math.max(m, c.getBoundingClientRect().right), 0), width: window.innerWidth, first: row.every((c) => c.id === 'menu-btn' || c.getBoundingClientRect().left >= b.right), h: Math.round(b.height) };
  });
  assert(modern.last <= modern.width - 138, 'bandeau : place des boutons de fenêtre');
  assert(modern.first, '« Menu » en tête du bandeau'); assert.strictEqual(modern.h, 40);
  o = await overlay();
  assert.strictEqual(o.color, '#0e0f11');
  for (const [variant, color] of [['clair', '#ffffff'], ['rouge', '#c8102e'], ['marine', '#0f1f3d']]) {
    await v((x) => window.FTModerne.set(true, x), variant);
    o = await overlay();
    if (variant === 'marine') assert.match(o.color, /^#[0-9a-f]{6}$/); else assert.strictEqual(o.color, color, variant);
    assert.notStrictEqual(o.color, o.symbolColor);
  }
  await page.click('#menu-btn'); await wait(150);
  assert.deepStrictEqual(await v(() => Array.from(document.querySelectorAll('#app-menu .am-col > h3')).map((h) => h.textContent)), ['Fichier', 'Édition', 'Affichage', 'Aide']);
  await page.keyboard.press('Escape');
  ok('thèmes modernes : « Menu » en tête du bandeau, boutons de fenêtre aux couleurs du bandeau (Standard, Clair, Rouge, Marine), bandeau prolongé au-dessus du volet');

  // 6. Accueil et mode lecture : une bande pour déplacer la fenêtre, couleurs de l'angle
  await v(() => window.FTModerne.set(false));
  await v(() => window.FTWelcome.show());
  await wait(300);
  assert.strictEqual(await region('#welcome > .win-prise'), 'drag');
  assert.strictEqual(await region('#welcome .wl-box'), 'no-drag');
  o = await overlay();
  assert.strictEqual(o.color, '#f4f1ea');
  await v(() => window.FTWelcome.hide());
  assert.strictEqual(await v(() => getComputedStyle(document.getElementById('win-prise')).display), 'none');
  await v(() => window.FTReading.toggle());
  await wait(600);
  if (await v(() => document.getElementById('app').classList.contains('reading-mode'))) {
    assert.strictEqual(await region('#win-prise'), 'drag');
    o = await overlay();
    assert.notStrictEqual(o.color, '#f4f1ea', 'fond du mode lecture');
    await page.keyboard.press('Alt'); await wait(150);
    assert.strictEqual(await v(() => window.FTFenetre.menu.isOpen()), false, 'pas de menu en mode lecture');
    await v(() => window.FTReading.toggle());
    await wait(400);
    ok('accueil et mode lecture : bande de prise en haut de la fenêtre, boutons aux couleurs du fond');
  } else ok('accueil : bande de prise en haut de la fenêtre (mode lecture non essayé)');
  o = await overlay();
  assert.strictEqual(o.color, '#f4f1ea');
};
