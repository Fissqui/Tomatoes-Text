// Zones de texte (2.6.8, moteur/zones-texte.js) : tracées à la souris n'importe où sur la page, écrites
// aussitôt, déplacées par leur bord (dans les marges aussi, jamais hors de la feuille), contour et fond
// réglables, une étape d'annulation par geste ; enregistrées et relues à la même place ; exportées en vraies
// zones de texte Word et à leur place dans le PDF (marges élargies si une zone est dans une marge).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-zones-texte.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, a) => page.evaluate(fn, a);
  const frames = (n = 3) => v((n) => new Promise((r) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0)); f(n); }), n);
  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ';
  const doc = (extra = '', at = 1) => { let h = ''; for (let i = 0; i < 10; i++) h += (i === at ? extra : '') + '<p>P' + i + ' ' + LOREM.repeat(3) + '</p>'; return h; };
  const load = async (html, mode = 'avance') => {
    await v(([h, m]) => { window.FTEditor.load({ content: { html: h }, settings: { mode: m } }); document.getElementById('page').hidden = false; }, [html, mode]);
    await page.waitForTimeout(800);
    await v(() => { document.getElementById('workspace').scrollTop = 0; });
    await frames(10);
  };
  const boxes = () => v(() => [...document.querySelectorAll('#editor > blockquote.ft-textbox')].map((b) => {
    const r = b.getBoundingClientRect();
    return { l: r.left, t: r.top, w: r.width, h: r.height, text: b.textContent, style: b.getAttribute('style') || '', prev: b.previousElementSibling ? b.previousElementSibling.textContent.slice(0, 3) : '' };
  }));
  const tops = () => v(() => [...document.querySelectorAll('#editor > p')].map((p) => Math.round(p.getBoundingClientRect().top)));
  const undoDepth = () => v(() => PM.history.undoDepth(window.FTMoteur.view.state));
  const html = () => v(() => window.FTEditor.getHtml());
  const near = (a, b, d, what) => assert(Math.abs(a - b) <= d, `${what} : ${a} au lieu de ${b}`);
  const drag = async (x0, y0, x1, y1, n = 10) => {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= n; i++) { await page.mouse.move(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); await page.waitForTimeout(20); }
    await page.mouse.up();
    await frames(8);
    await page.waitForTimeout(150);
  };
  await page.setViewportSize({ width: 1300, height: 1000 });
  await v(() => window.FTLayout.setCapitalize(false));

  // 1. Tracer : la zone prend le rectangle tracé, le curseur y est, une seule étape d'annulation.
  await load(doc());
  const p0 = await tops();
  await page.waitForTimeout(500);
  assert.deepStrictEqual(await tops(), p0, 'texte en place avant l’essai');
  let d0 = await undoDepth();
  await page.click('#textbox-btn');
  assert(await v(() => window.FTZonesTexte.drawing()), 'mode tracé');
  await drag(700, 520, 940, 620);
  let b = (await boxes())[0];
  assert(b, 'zone créée');
  near(b.l, 700, 2, 'gauche'); near(b.t, 520, 2, 'haut'); near(b.w, 240, 2, 'largeur'); near(b.h, 100, 2, 'hauteur');
  assert(!(await v(() => window.FTZonesTexte.drawing())), 'mode tracé fini');
  assert.strictEqual(await undoDepth(), d0 + 1, 'une étape');
  assert.deepStrictEqual(await tops(), p0, 'le texte ne bouge pas');
  await page.keyboard.type('Texte de la zone');
  await frames(3);
  assert(/<blockquote class="ft-callout ft-textbox" data-wrap="devant" style="[^"]*width: 39\.\d%[^"]*"><p>Texte de la zone<\/p><\/blockquote>/.test(await html()), 'enregistrée : ' + (await html()).slice(0, 600));
  ok('tracée à la souris, écrite aussitôt, le texte autour ne bouge pas');

  // 2. Déplacée par son bord (pas par sa poignée de taille du milieu) ; dans la marge : arrêtée à 0,5 cm du
  // bord de la feuille.
  b = (await boxes())[0];
  await page.mouse.move(b.l + b.w * 0.3, b.t + 1);
  await frames(2);
  assert(await v(() => !document.querySelector('.ft-tb-edge').hidden), 'bande du bord affichée');
  d0 = await undoDepth();
  await drag(b.l + b.w * 0.3, b.t + 1, b.l + b.w * 0.3 - 150, b.t + 1 + 220);
  let m = (await boxes())[0];
  near(m.l, b.l - 150, 3, 'déplacée à gauche'); near(m.t, b.t + 220, 3, 'déplacée en bas');
  assert.strictEqual(await undoDepth(), d0 + 1, 'un geste = une étape');
  assert.deepStrictEqual(await tops(), p0, 'le texte ne bouge pas');
  const sheet = await v(() => { const r = document.querySelector('#pg-sheets > .pg-sheet').getBoundingClientRect(); return { l: r.left, r: r.right }; });
  await page.mouse.move(m.l + m.w * 0.3, m.t + 1);
  await frames(2);
  await drag(m.l + m.w * 0.3, m.t + 1, m.l + m.w * 0.3 - 600, m.t + 1);
  m = (await boxes())[0];
  near(m.l, sheet.l + 96 / 2.54 / 2, 2, 'arrêtée dans la marge de gauche');
  ok('déplacée par son bord, dans la marge jusqu’à 0,5 cm du bord de la feuille, une étape d’annulation');

  // 3. Relue à la même place.
  const saved = await html();
  await load(saved);
  const again = (await boxes())[0];
  near(again.l, m.l, 1, 'relue : gauche'); near(again.t, m.t, 1, 'relue : haut');
  ok('enregistrée et relue à la même place');

  // 4. Un simple clic : zone de 6 cm ; Échap la sélectionne, Suppr la retire.
  await page.click('#textbox-btn');
  await page.mouse.click(760, 400);
  await frames(6);
  const list = await boxes();
  assert.strictEqual(list.length, 2, 'deuxième zone');
  const k = await v(() => document.getElementById('editor').currentCSSZoom || 1);
  near(list.find((x) => !x.text).w, (6 * 96 / 2.54) * k, 2, 'largeur ordinaire');
  await page.keyboard.press('Escape');
  await frames(2);
  assert(await v(() => window.FTMoteur.view.state.selection instanceof PM.state.NodeSelection), 'Échap : zone sélectionnée');
  await page.keyboard.press('Delete');
  await frames(4);
  assert.strictEqual((await boxes()).length, 1, 'Suppr : zone retirée');
  ok('un clic : zone ordinaire de 6 cm ; Échap puis Suppr la retirent');

  // 5. Contour et fond.
  await load(doc('<blockquote class="ft-callout ft-textbox" data-wrap="devant" style="width: 40%; --x: 300px; --y: 6px;"><p>Zone sur le texte.</p></blockquote>'));
  b = (await boxes())[0];
  await page.mouse.click(b.l + b.w / 2, b.t + b.h / 2);
  await frames(3);
  await page.click('#object-tools button[title="Contour et fond"]');
  await frames(2);
  const pick = async (sel) => { await page.click('#textbox-pop ' + sel); await frames(2); };
  await pick('button:text-is("Épais")');
  await pick('.swatch[title="Rouge"]');
  await pick('.swatch[title="Sans fond"]');
  await pick('button:text-is("Arrondis")');
  const look = await v(() => { const x = document.querySelector('#editor > .ft-textbox'); const cs = getComputedStyle(x); return [cs.borderTopWidth, cs.borderTopColor, cs.backgroundColor, cs.borderTopLeftRadius, x.dataset.contour, x.dataset.coins]; });
  assert.deepStrictEqual(look, ['3px', 'rgb(192, 57, 43)', 'rgba(0, 0, 0, 0)', '8px', 'epais', 'ronds']);
  await pick('button:text-is("Terminé")');
  assert(await v(() => document.getElementById('textbox-pop').hidden), 'fenêtre fermée');
  ok('contour, couleur, sans fond et coins arrondis');

  // 6. Clic droit sur la zone (posée sur des mots soulignés par le correcteur) : le menu de la zone.
  await page.mouse.click(5, 5);
  await page.mouse.click(b.l + b.w / 2, b.t + b.h / 2, { button: 'right' });
  await frames(2);
  const menu = await v(() => document.getElementById('context-menu').innerText);
  assert(/Contour et fond…/.test(menu) && /Supprimer la zone de texte/.test(menu), 'menu : ' + menu);
  await page.keyboard.press('Escape');
  ok('clic droit : menu de la zone (pas celui des mots qu’elle cache)');

  // 7. Encadré dans une zone : la zone reste, l'encadré se pose dedans.
  await page.mouse.click(b.l + b.w / 2, b.t + b.h / 2);
  await frames(2);
  await v(() => window.FTBlocs.toggleCallout());
  await frames(3);
  assert(/<blockquote class="ft-callout ft-textbox"[^>]*><blockquote class="ft-callout"/.test(await html()), 'encadré dans la zone : ' + (await html()).slice(0, 400));
  ok('Encadré dans une zone : posé dedans, la zone reste');

  // 8. Exports : zone de texte Word ; PDF avec des marges de 5 mm si une zone est dans une marge.
  await load(doc('<blockquote class="ft-callout ft-textbox" data-wrap="devant" data-contour="epais" style="width: 35%; --x: -60px; --y: 30px; --zt-c: #c0392b; --zt-f: #fff3c4;"><p>Zone dans la marge.</p></blockquote>', 3));
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(Buffer.from(await v(async () => Array.from(await window.FTWord.exportWord()))));
  const xml = await zip.file('word/document.xml').async('string');
  const shape = /<wp:anchor[^>]*>.*?<\/wp:anchor>/s.exec(xml);
  assert(shape, 'forme ancrée');
  const s = shape[0];
  assert(/<wps:cNvSpPr txBox="1"\/>/.test(s) && /<w:txbxContent>.*Zone dans la marge\..*<\/w:txbxContent>/s.test(s), 'zone de texte Word avec son texte');
  assert(/<wp:positionH relativeFrom="column"><wp:posOffset>-\d+<\/wp:posOffset>/.test(s), 'dans la marge de gauche');
  assert(/<wp:wrapNone\/>/.test(s) && /<a:spAutoFit\/>/.test(s), 'devant le texte, agrandie si besoin');
  assert(/<a:solidFill><a:srgbClr val="FFF3C4"\/><\/a:solidFill><a:ln w="\d+"><a:solidFill><a:srgbClr val="C0392B"\/>/.test(s), 'fond et contour');
  const before = xml.indexOf('<w:t xml:space="preserve">P3 ');
  assert(before > 0 && xml.lastIndexOf('<w:p>', xml.indexOf('<wp:anchor')) < before + 1 && xml.indexOf('<wp:anchor') > before, 'ancrée au paragraphe qui la suit');
  const pdf = await v(async () => (await window.FTPdf.build({ typo: false })).page.margins);
  assert(pdf.left === 5 && pdf.right === 5, 'PDF : ' + JSON.stringify(pdf));
  ok('exports : zone de texte Word (place, contour, fond) ; PDF aux marges de 5 mm');

  // 9. Interface note : tracée de la même façon.
  await load(doc(), 'note');
  await page.click('#textbox-btn');
  await drag(700, 450, 900, 520);
  b = (await boxes())[0];
  assert(b, 'zone en interface note');
  near(b.l, 700, 2, 'gauche'); near(b.t, 450, 2, 'haut');
  ok('interface note : tracée à l’endroit voulu');
};
