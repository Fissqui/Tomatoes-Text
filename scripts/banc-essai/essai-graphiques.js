// Outil « Graphiques » (2.6) : lecture des données (nombres à la française, en-têtes, séries en lignes),
// type conseillé, dessin des neuf types (deux échelles, empilement, tendance), fenêtre (grille, collage,
// types, réglages, annulation), données reprises d'un tableau du document ou d'un texte sélectionné,
// graphique posé dans le document comme une image (outils des images, double-clic, annulation), pose par
// un script, exports PDF et Word.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-graphiques.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  await page.setViewportSize({ width: 1440, height: 900 });
  const TABLE = '<table class="ft-table"><tbody><tr><td>Année</td><td>Investissement privé (Md€)</td><td>Taux d’investissement (%)</td></tr>'
    + [[2019, 405, 23.4], [2020, 372, 22.9], [2021, 421, 24.2], [2022, 446, 24.8], [2023, 458, 24.6]].map((r) => `<tr>${r.map((x) => `<td>${String(x).replace('.', ',')}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
  const reset = async (html) => {
    await page.keyboard.press('Escape');
    await v((h) => {
      const d = document.getElementById('chart-dialog');
      if (d.open) d.close();
      window.FTEditor.load({ content: { html: h }, settings: { mode: 'note' } });
      document.getElementById('page').hidden = false;
    }, html);
    await page.waitForTimeout(300);
  };
  const caretEnd = () => v(() => {
    const w = window.FTMoteur.view;
    w.dispatch(w.state.tr.setSelection(PM.state.TextSelection.create(w.state.doc, w.state.doc.content.size - 1)));
    w.focus();
  });
  const cur = () => v(() => window.FTGraphiques.current());
  const cells = () => v(() => window.FTGraphiques.cells());
  const svg = () => v(() => document.querySelector('#chart-dialog .gr-sheet').innerHTML);
  const tab = (id) => v((id) => document.querySelector(`#chart-dialog .gr-tabs button[data-tab="${id}"]`).click(), id);
  const type = (id) => v((id) => document.querySelector(`#chart-dialog .gr-types button[data-type="${id}"]`).click(), id);
  const fieldOf = (label) => `[...document.querySelectorAll('#chart-dialog .gr-panel .gr-field, #chart-dialog .gr-panel .gr-check')].find((f) => f.querySelector('span').textContent === ${JSON.stringify(label)})`;
  const setText = async (label, value) => {
    await page.evaluate(`(() => { const i = ${fieldOf(label)}.querySelector('input'); i.focus(); i.select(); })()`);
    await page.keyboard.type(value);
    await page.keyboard.press('Tab');
  };
  const setSelect = (label, value) => page.evaluate(`(() => { const s = ${fieldOf(label)}.querySelector('select'); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const toggle = (label) => page.evaluate(`${fieldOf(label)}.querySelector('input').click()`);
  const segPick = (label, text) => page.evaluate(`[...${fieldOf(label)}.querySelectorAll('.gr-seg button')].find((b) => b.textContent === ${JSON.stringify(text)}).click()`);
  const act = (name) => v((n) => document.querySelector(`#chart-dialog [data-act="${n}"]`).click(), name);

  // 1. Nombres et lecture d'un tableau de textes.
  await reset('<p>Texte.</p><p></p>');
  const nums = await v(() => ['1 234,5', '12 %', '−3,2', '1.5', '2,5 Md€', '(40)', '1.234.567', '1,234.5', 'abc', '', '2023', '1e3'].map(window.FTGraphiquesDessin.num));
  assert.deepStrictEqual(nums, [1234.5, 12, -3.2, 1.5, 2.5, -40, 1234567, 1234.5, null, null, 2023, 1000]);
  const shown = await v(() => [window.FTGraphiquesDessin.fmt(1234567.891, 2), window.FTGraphiquesDessin.fmt(-0.5, 1), window.FTGraphiquesDessin.fmt(2023, 0, false), window.FTGraphiquesDessin.fmt(-0.001, 1)]);
  assert.deepStrictEqual(shown, ['1 234 567,89', '−0,5', '2023', '0,0']);
  let read = await v(() => window.FTGraphiques.fromRows([['Année', 'PIB', 'Dette'], ['2020', '2 318', '2 650'], ['2021', '2 502', '2 813']]));
  assert.deepStrictEqual([read.header, read.firstColumn, read.labels, read.series.map((s) => s.name), read.series[1].values], [true, true, ['2020', '2021'], ['PIB', 'Dette'], [2650, 2813]]);
  read = await v(() => window.FTGraphiques.fromRows([['', '2020', '2021', '2022'], ['France', '1', '2', '3'], ['Italie', '4', '5', '6']]));
  assert.ok(read.transposed && read.labels.join() === '2020,2021,2022' && read.series.map((s) => s.name).join() === 'France,Italie' && read.series[1].values.join() === '4,5,6', JSON.stringify(read));
  read = await v(() => window.FTGraphiques.fromRows([['12'], ['15'], ['9'], ['14']]));
  assert.ok(!read.header && !read.firstColumn && read.series.length === 1 && read.labels.join() === '1,2,3,4', JSON.stringify(read));
  ok('nombres à la française (milliers, virgule, %, unités, négatifs), en-têtes et abscisses reconnus, séries en lignes retournées');

  // 2. Type conseillé.
  const advice = await v(() => {
    const D = window.FTGraphiquesDessin;
    const years = Array.from({ length: 12 }, (_, i) => String(2010 + i));
    return {
      temps: D.suggest({ labels: years, series: [{ values: years.map((_, i) => i * 2) }] }).type,
      periodes: D.suggest({ labels: ['2021', '2022', '2023'], series: [{ values: [1, 2, 3] }] }).type,
      parts: D.suggest({ labels: ['A', 'B', 'C'], series: [{ values: [50, 30, 20] }] }).type,
      categories: D.suggest({ labels: ['A', 'B', 'C'], series: [{ values: [5, 3, 8] }, { values: [4, 4, 4] }] }).type,
      longues: D.suggest({ labels: ['Protection sociale', 'Enseignement supérieur', 'Santé'], series: [{ values: [5, 3, 8] }] }).type,
      distribution: D.suggest({ labels: [], series: [{ values: Array.from({ length: 30 }, (_, i) => (i * 7) % 13) }] }).type,
      relation: D.suggest({ labels: ['1,2', '2,5', '3,1', '4,8', '6,0', '7,7'], series: [{ values: [3, 4, 6, 9, 12, 14] }] }).type,
      echelles: D.suggest({ labels: ['2019', '2020', '2021', '2022', '2023', '2024', '2025'], series: [{ values: [405, 372, 421, 446, 458, 460, 470] }, { values: [23, 22, 24, 24, 24, 25, 25] }] }).right
    };
  });
  assert.deepStrictEqual(advice, { temps: 'courbes', periodes: 'colonnes', parts: 'secteurs', categories: 'colonnes', longues: 'barres', distribution: 'histogramme', relation: 'nuage', echelles: [1] });
  ok('type conseillé : courbes (série temporelle), colonnes, secteurs (parts d’un total), barres (libellés longs), histogramme, nuage ; seconde échelle proposée');

  // 3. Dessin des neuf types, modèle rangé au plus court.
  const drawn = await v(() => {
    const D = window.FTGraphiquesDessin;
    const base = { labels: ['2019', '2020', '2021', '2022'], series: [{ name: 'A', values: [4, -2, 6, 5] }, { name: 'B', values: [40, 30, 20, 60], axis: 'droite', trend: true }], title: 'Titre', source: 'Source : essai' };
    const out = {};
    for (const [t] of D.TYPES) {
      const s = D.svg({ ...base, type: t, series: t === 'secteurs' || t === 'anneau' ? [{ name: 'A', values: [4, 2, 6, 5] }] : base.series });
      const doc = new DOMParser().parseFromString(s, 'image/svg+xml');
      out[t] = { ok: !doc.querySelector('parsererror'), nan: /NaN|undefined|Infinity/.test(s), rects: doc.querySelectorAll('rect').length, paths: doc.querySelectorAll('path').length, texts: [...doc.querySelectorAll('text')].map((x) => x.textContent) };
    }
    const c = D.compact({ type: 'courbes', labels: ['a', 'b'], series: [{ name: 'S', values: ['1,5', 2], color: '#FF0000', axis: 'droite' }], look: { size: 12, palette: 'inconnue' }, y: { min: '0', max: 10 } });
    return { out, c, back: D.normalize(c).series[0] };
  });
  for (const [t, d] of Object.entries(drawn.out)) {
    assert.ok(d.ok && !d.nan, `${t} : dessin valide`);
    assert.ok(d.texts.includes('Titre') && d.texts.includes('Source : essai'), `${t} : titre et source`);
  }
  assert.ok(drawn.out.colonnes.rects >= 8 && drawn.out.barres.rects >= 8, 'barres dessinées');
  assert.ok(drawn.out.secteurs.paths >= 4 && drawn.out.secteurs.texts.some((x) => /%$/.test(x)), 'parts et pourcentages');
  assert.ok(drawn.out.combine.texts.includes('60') && drawn.out.combine.texts.includes('−2'), 'deux échelles graduées : ' + drawn.out.combine.texts.join('|'));
  assert.deepStrictEqual(drawn.c, { v: 1, type: 'courbes', y: { min: 0, max: 10 }, labels: ['a', 'b'], series: [{ name: 'S', values: [1.5, 2], color: '#ff0000', axis: 'droite' }] });
  assert.ok(drawn.back.width === 2.5 && drawn.back.axis === 'droite');
  ok('neuf types dessinés (SVG valide, titre, source, deux échelles, parts en %) ; modèle rangé sans les valeurs d’origine');

  // 4. Bouton à côté de « Schéma », fenêtre et données d'exemple.
  const order = await v(() => [...document.querySelector('#toolbar2 .tb-group[data-group="objets"]').children].map((c) => c.dataset.tb));
  assert.strictEqual(order[order.indexOf('diagram') + 1], 'chart', order.join());
  await caretEnd();
  await page.click('#chart-btn');
  await page.waitForTimeout(400);
  let st = await v(() => ({ open: document.getElementById('chart-dialog').open, types: [...document.querySelectorAll('#chart-dialog .gr-types button')].map((b) => b.dataset.type), ok: document.querySelector('#chart-dialog [data-act="ok"]').textContent }));
  assert.ok(st.open && st.types.length === 9 && st.ok === 'Insérer le graphique', JSON.stringify(st));
  assert.deepStrictEqual((await cells())[0], ['', 'Série 1', 'Série 2']);
  assert.ok((await svg()).includes('Catégorie 3'));
  ok('bouton « Graphique » après « Schéma », fenêtre ouverte sur des données d’exemple, neuf types');

  // 5. Grille : frappe, nouvelle série, collage d'un tableau, intervertir, annuler.
  await v(() => { const i = document.querySelector('#chart-dialog .gr-grid input[data-r="1"][data-c="1"]'); i.focus(); i.select(); });
  await page.keyboard.type('9,5');
  await page.keyboard.press('Enter');
  assert.strictEqual((await cur()).series[0].values[0], 9.5);
  assert.ok(await v(() => document.activeElement.dataset.r === '2' && document.activeElement.dataset.c === '1'), 'Entrée : case du dessous');
  await v(() => { const i = document.querySelector('#chart-dialog .gr-grid input[data-r="0"][data-c="3"]'); i.focus(); });
  await page.keyboard.type('Série 3');
  await page.keyboard.press('Enter');
  await page.keyboard.type('7');
  await page.keyboard.press('Tab');
  st = await cur();
  assert.ok(st.series.length === 3 && st.series[2].name === 'Série 3' && st.series[2].values[0] === 7, JSON.stringify(st.series[2]));
  await act('undo');
  assert.ok((await cur()).series[2].values[0] === null, 'annuler : valeur retirée');
  await act('redo');
  assert.ok((await cur()).series[2].values[0] === 7, 'rétablir');
  // Collage d'un tableau (tableur) dans la première case : il remplace les données d'exemple encore en place ?
  // Non : elles ont été modifiées, le collage s'écrit à partir de la case.
  await act('clear');
  await v(() => {
    const i = document.querySelector('#chart-dialog .gr-grid input[data-r="0"][data-c="0"]');
    i.focus();
    const dt = new DataTransfer();
    dt.setData('text/plain', 'Trimestre\tVentes\tMarge\nT1 2024\t1 200,5\t12 %\nT2 2024\t1 350\t14 %\nT3 2024\t1 100\t9 %\n');
    i.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(150);
  st = await cur();
  assert.deepStrictEqual([st.labels, st.series.map((s) => s.name), st.series[0].values, st.series[1].values], [['T1 2024', 'T2 2024', 'T3 2024'], ['Ventes', 'Marge'], [1200.5, 1350, 1100], [12, 14, 9]]);
  await act('swap');
  st = await cur();
  assert.deepStrictEqual([st.labels, st.series.map((s) => s.name)], [['Ventes', 'Marge'], ['T1 2024', 'T2 2024', 'T3 2024']]);
  await act('undo');
  assert.deepStrictEqual((await cur()).labels, ['T1 2024', 'T2 2024', 'T3 2024']);
  ok('grille : frappe (virgule), Entrée, série ajoutée en écrivant dans la colonne libre, collage d’un tableau, intervertir, annuler et rétablir');

  // 6. Types et réglages : chaque réglage se lit dans le dessin.
  await type('courbes');
  assert.strictEqual((await cur()).type, 'courbes');
  await setText('Titre', 'Ventes par trimestre');
  await setText('Source', 'Source : comptabilité');
  let s = await svg();
  assert.ok(s.includes('>Ventes par trimestre<') && s.includes('>Source : comptabilité<'));
  await tab('series');
  await segPick('Échelle', 'Droite');
  assert.strictEqual((await cur()).series[0].axis, 'droite');
  await setSelect('Trait', 'tirets');
  await toggle('Étiquettes de valeurs');
  s = await svg();
  assert.ok(/stroke-dasharray/.test(s) && s.includes('>1 200,5<') === false && s.includes('>1200,5<'), 'tirets et étiquettes');
  await tab('axes');
  assert.ok(await v(() => [...document.querySelectorAll('#chart-dialog .gr-panel .gr-title')].map((t) => t.textContent).join('|') === 'Axe horizontal|Axe vertical de gauche|Axe vertical de droite|Traits'));
  await v(() => { const i = [...document.querySelectorAll('#chart-dialog .gr-panel .gr-pair')][0].querySelector('input'); i.focus(); i.value = '5'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.strictEqual((await cur()).y.min, 5);
  await tab('legende');
  await segPick('Position', 'Haut');
  assert.strictEqual((await cur()).legend.position, 'haut');
  await tab('general');
  await v(() => [...document.querySelectorAll('#chart-dialog .gr-styles button')].find((b) => b.title === 'Sombre').click());
  st = await cur();
  assert.ok(st.look.background === '#1f2430' && st.look.palette === 'vif', JSON.stringify(st.look));
  assert.ok((await svg()).includes('fill="#1f2430"'));
  // Clic sur une série de l'aperçu : ses réglages.
  await v(() => document.querySelector('#chart-dialog .gr-sheet [data-part="serie-1"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  assert.ok(await v(() => document.querySelector('#chart-dialog .gr-tabs button.on').dataset.tab === 'series' && document.querySelector('#chart-dialog .gr-card.open .gr-card-head span').textContent === 'Marge'));
  for (const t of st.type ? ['aires', 'colonnes', 'barres', 'combine', 'histogramme', 'secteurs', 'anneau', 'nuage', 'courbes'] : []) {
    await type(t);
    for (const p of ['general', 'series', 'axes', 'legende']) await tab(p);
    assert.ok(!/NaN|undefined/.test(await svg()), t);
  }
  ok('titre, source, échelle de droite, tirets, étiquettes, minimum, légende en haut, style « Sombre » ; clic sur une série de l’aperçu ; les neuf types et leurs réglages s’affichent');
  await act('cancel');

  // 7. Données reprises du document : tableau du curseur, cases choisies, texte sélectionné.
  await reset('<p>Avant.</p>' + TABLE + '<p>Logement : 32 %</p><p>Alimentation : 18 %</p><p>Transport : 15 %</p><p>Autres : 35 %</p><p></p>');
  await page.click('#editor table td');
  await page.waitForTimeout(150);
  let picked = await v(() => window.FTGraphiques.selectionRows());
  assert.ok(picked.from === 'tableau' && picked.rows.length === 6 && picked.rows[1].join('|') === '2019|405|23,4', JSON.stringify(picked));
  await page.click('#chart-btn');
  await page.waitForTimeout(300);
  st = await cur();
  assert.deepStrictEqual([st.labels, st.series.map((x) => x.name), st.series[1].values, st.type], [['2019', '2020', '2021', '2022', '2023'], ['Investissement privé (Md€)', 'Taux d’investissement (%)'], [23.4, 22.9, 24.2, 24.8, 24.6], 'colonnes']);
  assert.ok(await v(() => document.querySelector('#chart-dialog .gr-origin').textContent === 'Données reprises du tableau.'));
  // Conseil : seconde échelle.
  const hint = await v(() => [...document.querySelectorAll('#chart-dialog .gr-hint div span')].map((x) => x.textContent));
  assert.ok(hint.some((t) => /Ordres de grandeur différents : « Taux d’investissement \(%\) » sur l'échelle de droite\./.test(t)), hint.join(' / '));
  await v(() => [...document.querySelectorAll('#chart-dialog .gr-hint button')].pop().click());
  st = await cur();
  assert.ok(st.series[1].axis === 'droite' && st.series[1].kind === 'courbe');
  await act('cancel');
  // Cases choisies : deux colonnes, trois lignes.
  await v(() => {
    const w = window.FTMoteur.view;
    const cellsPos = [];
    w.state.doc.descendants((n, pos) => { if (n.type.spec.tableRole === 'cell' || n.type.spec.tableRole === 'header_cell') cellsPos.push(pos); });
    w.dispatch(w.state.tr.setSelection(PM.tables.CellSelection.create(w.state.doc, cellsPos[3], cellsPos[10])));
  });
  picked = await v(() => window.FTGraphiques.selectionRows());
  assert.deepStrictEqual(picked, { rows: [['2019', '405'], ['2020', '372'], ['2021', '421']], from: 'cases' });
  // Texte sélectionné : lignes « nom : valeur ».
  await v(() => {
    const w = window.FTMoteur.view;
    let from = 0; let to = 0;
    w.state.doc.descendants((n, pos) => { if (n.isTextblock && /^Logement/.test(n.textContent)) from = pos + 1; if (n.isTextblock && /^Autres/.test(n.textContent)) to = pos + 1 + n.content.size; });
    w.dispatch(w.state.tr.setSelection(PM.state.TextSelection.create(w.state.doc, from, to)));
    w.focus();
  });
  await page.click('#chart-btn');
  await page.waitForTimeout(300);
  st = await cur();
  assert.deepStrictEqual([st.labels, st.series[0].values, st.type], [['Logement', 'Alimentation', 'Transport', 'Autres'], [32, 18, 15, 35], 'secteurs']);
  assert.ok(await v(() => document.querySelector('#chart-dialog .gr-origin').textContent === 'Données reprises du texte sélectionné.'));
  ok('données reprises du tableau du curseur (seconde échelle conseillée, tracée en courbe), des cases choisies, de lignes de texte « nom : valeur » (secteurs conseillés)');

  // 8. Graphique posé dans le document : une image, avec ses données ; double-clic, modification, annulation.
  await act('ok');
  await page.waitForTimeout(500);
  let doc = await v(() => {
    const b = document.querySelector('#editor .ft-image[data-chart]');
    const img = b && b.querySelector('img');
    return b && { cls: b.className, chart: JSON.parse(b.dataset.chart), owns: window.FTImages.owns(b), w: img.naturalWidth, h: img.naturalHeight, svg: /^data:image\/svg\+xml/.test(window.FTLayout.serialize(img.src)), after: b.previousElementSibling && b.previousElementSibling.textContent };
  });
  assert.ok(doc && doc.owns && doc.svg && /\bft-chart\b/.test(doc.cls), JSON.stringify(doc));
  assert.deepStrictEqual(doc.chart, { v: 1, type: 'secteurs', labels: ['Logement', 'Alimentation', 'Transport', 'Autres'], series: [{ name: '', values: [32, 18, 15, 35] }] });
  assert.ok(doc.w === 640 && doc.h === 400, `${doc.w} × ${doc.h}`);
  const saved = await v(() => window.FTLayout.serialize(window.FTEditor.getRawHtml()));
  assert.ok(/data-chart="\{&quot;v&quot;:1/.test(saved) && /data:image\/svg\+xml;base64,/.test(saved), 'enregistré avec son dessin et ses données');
  const at = await v(() => { const r = document.querySelector('#editor .ft-image[data-chart] img').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(200);
  assert.ok(await v(() => { const t = document.getElementById('image-tools'); return t && !t.hidden; }), 'barre des images');
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.waitForTimeout(200);
  const menu = await v(() => [...document.querySelectorAll('.context-menu button')].map((b) => b.textContent));
  assert.ok(menu.includes('Modifier le graphique…') && menu.includes('Supprimer le graphique'), menu.join('|'));
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(at.x, at.y);
  await page.waitForTimeout(400);
  st = await v(() => ({ open: document.getElementById('chart-dialog').open, ok: document.querySelector('#chart-dialog [data-act="ok"]').textContent }));
  assert.ok(st.open && st.ok === 'Valider', JSON.stringify(st));
  assert.deepStrictEqual((await cells())[1], ['Logement', '32']);
  await type('anneau');
  await setText('Titre', 'Budget');
  await act('ok');
  await page.waitForTimeout(400);
  doc = await v(() => { const b = document.querySelectorAll('#editor .ft-image[data-chart]'); return { n: b.length, chart: JSON.parse(b[0].dataset.chart), alt: b[0].querySelector('img').alt }; });
  assert.ok(doc.n === 1 && doc.chart.type === 'anneau' && doc.chart.title === 'Budget' && doc.alt === 'Budget', JSON.stringify(doc));
  await v(() => window.FTMoteur.view.focus());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  assert.strictEqual(await v(() => JSON.parse(document.querySelector('#editor .ft-image[data-chart]').dataset.chart).type), 'secteurs', 'Ctrl+Z : graphique d’avant');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  assert.strictEqual(await v(() => document.querySelectorAll('#editor .ft-image[data-chart]').length), 0, 'Ctrl+Z : graphique retiré');
  ok('graphique posé comme une image (640 × 400, données dans data-chart, outils des images, clic droit « Modifier le graphique… »), rouvert au double-clic, modifié, annulé');

  // 9. Pose par un script, clic droit sur un tableau, exports.
  await reset('<p>Avant.</p>' + TABLE + '<p></p>');
  await caretEnd();
  const done = await v(() => window.FTGraphiques.insert({ rows: [['Année', 'Investissement privé'], ['2019', '405'], ['2020', '372'], ['2021', '421'], ['2022', '446'], ['2023', '458']], title: 'Investissement privé', source: 'Source : Insee', y: { unit: 'Md€' } }, { caption: 'Investissement privé, 2019-2023' }));
  await page.waitForTimeout(400);
  doc = await v(() => { const b = document.querySelector('#editor .ft-image[data-chart]'); return { chart: JSON.parse(b.dataset.chart), cap: b.querySelector('.ft-caption').textContent, num: b.dataset.num }; });
  assert.ok(done && doc.chart.type === 'colonnes' && doc.chart.title === 'Investissement privé' && doc.chart.source === 'Source : Insee' && doc.cap === 'Investissement privé, 2019-2023' && doc.num === 'figure', JSON.stringify(doc));
  const cellAt = await v(() => { const r = document.querySelector('#editor table td').getBoundingClientRect(); return { x: r.left + 10, y: r.top + 10 }; });
  await page.mouse.click(cellAt.x, cellAt.y, { button: 'right' });
  await page.waitForTimeout(250);
  assert.ok(await v(() => [...document.querySelectorAll('.context-menu button')].some((b) => b.textContent === 'Graphique du tableau…')), 'clic droit sur un tableau');
  await page.keyboard.press('Escape');
  const pdf = await v(async () => (await window.FTPdf.build()).html);
  const m = /<img[^>]*src="(data:image\/svg\+xml;base64,[^"]+)"/.exec(pdf);
  assert.ok(m, 'PDF : dessin du graphique');
  const inPdf = Buffer.from(m[1].split(',')[1], 'base64').toString('utf8');
  assert.ok(inPdf.includes('Investissement privé') && inPdf.includes('@font-face'), 'PDF : graphique avec la police du logiciel');
  const bytes = Buffer.from(await v(async () => Array.from(await window.FTWord.exportWord())));
  assert.ok(bytes.includes(Buffer.from('word/media/')) && bytes.includes(Buffer.from('.png')), 'Word : image du graphique');
  const el = await v(async () => {
    const e = await window.FTGraphiques.element({ labels: ['A', 'B'], series: [{ name: 'S', values: [1, 2] }] }, { caption: 'Essai' });
    const none = await window.FTGraphiques.element({ labels: ['A'], series: [{ name: 'S', values: [null] }] });
    return { cls: e.className, type: JSON.parse(e.dataset.chart).type, cap: e.querySelector('.ft-caption').textContent, connected: e.isConnected, none, look: typeof window.FTGraphiques.lastLook() };
  });
  assert.ok(/ft-chart/.test(el.cls) && el.type === 'colonnes' && el.cap === 'Essai' && !el.connected && el.none === null && el.look === 'object', 'objet non posé : ' + JSON.stringify(el));
  const epub = await v(async () => { const e = await window.FTEpub.build(); const f = (Array.isArray(e) ? e : e.files || []).filter((x) => /\.svg$/.test(x.name)); return { n: f.length, text: f.length ? decodeURIComponent(escape(atob(f[0].base64))) : '' }; });
  assert.ok(epub.n >= 1 && epub.text.includes('Investissement privé') && epub.text.includes('@font-face'), 'EPUB : dessin du graphique (' + epub.n + ')');
  ok('pose par un script (tableau de textes, type conseillé, légende numérotée), objet non posé (element), clic droit « Graphique du tableau… », PDF et EPUB (dessin net avec la police du logiciel), Word (image)');

  // 10. Barres d'outils rangées avant la 2.6 (réglages sans le bouton) : il prend place après « Schéma ».
  const bars = await v(() => {
    const T = window.FTToolbar;
    const before = T.layout();
    const old = JSON.parse(JSON.stringify(before));
    old.groups.objets = ['image', 'table', 'diagram', 'math', 'bio'];
    old.side = { on: true, groups: { objets: ['image', 'diagram', 'table'], blocs: [], symboles: [], notes: [], liens: [], police: [], caracteres: [], paragraphe: [] } };
    T.apply(old);
    const side = [...document.querySelector('#tb-side-l .tb-group[data-side="objets"]').children].map((c) => c.dataset.tb);
    T.setSide(false);
    const main = [...document.querySelector('#toolbar2 .tb-group[data-group="objets"]').children].map((c) => c.dataset.tb).filter(Boolean);
    // Outil retiré de la barre latérale après la 2.6 (réglages qui le connaissent) : il n'y revient pas.
    old.side.known = T.layout().side.known;
    old.side.groups.objets = ['image', 'diagram', 'table'];
    T.apply(old);
    const kept = [...document.querySelector('#tb-side-l .tb-group[data-side="objets"]').children].map((c) => c.dataset.tb);
    T.apply(before);
    return { side, main, kept };
  });
  assert.deepStrictEqual(bars, { side: ['image', 'textbox', 'diagram', 'chart', 'table'], main: ['image', 'textbox', 'table', 'diagram', 'chart', 'math', 'bio'], kept: ['image', 'diagram', 'table'] });
  ok('barres rangées par l’utilisateur avant la 2.6 : « Graphique » se place après « Schéma » (barre d’insertion et mode raccourcis), sans revenir une fois retiré');
};
