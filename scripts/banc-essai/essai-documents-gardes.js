// Derniers documents gardés ouverts, comme dans Word et LibreOffice (2.5.38) : revenir à l'un des trois
// derniers documents quittés ne relit pas son fichier ; un fichier changé entre-temps sur le disque est relu ;
// les modifications, les images et l'enregistrement suivent.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-documents-gardes.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==';
  const files = await v(async (png) => {
    const api = window.frameText;
    const make = async (title, html) => {
      const c = await api.createDoc(title);
      c.doc.content = { ...c.doc.content, html };
      c.doc.settings = { ...c.doc.settings, mode: 'avance' };
      await api.saveDoc(c.fileName, c.doc);
      return c.fileName;
    };
    let long = '';
    for (let i = 0; i < 80; i++) long += `<p>Paragraphe ${i} du premier document, assez long pour remplir quelques pages.</p>`;
    return {
      a: await make('Alpha', `<p>Début <img src="${png}"> fin.</p>` + long),
      b: await make('Bravo', '<p>Texte de Bravo.</p>'),
      c: await make('Charlie', '<p>Texte de Charlie.</p>'),
      d: await make('Delta', '<p>Texte de Delta.</p>'),
      e: await make('Echo', '<p>Texte de Echo.</p>')
    };
  }, PNG);
  await page.reload();
  await page.waitForTimeout(1800);
  await v(() => {
    window.__reads = [];
    const orig = window.frameText.readDoc;
    window.frameText.readDoc = (f) => { window.__reads.push(f); return orig(f); };
    // (Ouverture avec les images à part, 2.5.39.)
    const parts = window.frameText.openDocParts;
    if (parts) window.frameText.openDocParts = (f) => { window.__reads.push(f); return parts(f); };
  });
  const open = async (title) => {
    if (await v(() => !document.getElementById('welcome').hidden)) await page.keyboard.press('Escape');
    await v(() => { window.__reads.length = 0; });
    await page.click(`#sidebar .doc-item .name >> text="${title}"`);
    await page.waitForFunction((t) => document.getElementById('doc-name').textContent.includes(t), title);
    await page.waitForTimeout(300);
    return v(() => window.__reads.length);
  };
  const text = () => v(() => window.FTEditor.getHtml());

  // 1. Retour à un document quitté : pas de relecture, même texte, image affichée.
  assert.strictEqual(await open('Alpha'), 1, 'première ouverture : fichier lu');
  const alpha = await text();
  assert.strictEqual(await open('Bravo'), 1);
  assert.strictEqual(await open('Alpha'), 0, 'retour : fichier pas relu');
  assert.strictEqual(await text(), alpha, 'même texte');
  const img = await v(() => { const im = document.querySelector('#editor img'); return im && im.complete && im.naturalWidth; });
  assert(img, 'image affichée');
  ok('retour à un document quitté : fichier pas relu, même texte, image affichée');

  // 2. Modification, autre document, retour : la modification est là et enregistrée avec l'image.
  await v(() => {
    const m = window.FTMoteur;
    const p = [...document.querySelectorAll('#editor p')].find((e) => e.textContent.startsWith('Paragraphe 3 '));
    m.placeCaret(m.view.posAtDOM(p, 0));
    m.view.dispatch(m.view.state.tr.insertText('AJOUT '));
  });
  assert.strictEqual(await open('Bravo'), 0, 'Bravo gardé ouvert aussi');
  assert.strictEqual(await open('Alpha'), 0);
  assert(/AJOUT Paragraphe 3 /.test(await text()), 'modification gardée');
  const saved = await v(async (f) => (await window.frameText.readDoc(f)).content.html, files.a);
  assert(/AJOUT Paragraphe 3 /.test(saved) && /data:image\/png;base64,/.test(saved), 'enregistrée, avec l’image');
  // Nouvelle modification après le retour : enregistrée elle aussi.
  await v(() => { const m = window.FTMoteur; m.view.dispatch(m.view.state.tr.insertText('ENCORE ')); });
  assert.strictEqual(await open('Bravo'), 0);
  const saved2 = await v(async (f) => (await window.frameText.readDoc(f)).content.html, files.a);
  assert(/AJOUT ENCORE Paragraphe 3 /.test(saved2) && /data:image\/png;base64,/.test(saved2), 'deuxième modification enregistrée');
  ok('modification, autre document, retour : modification gardée, enregistrée avec l’image (et la suivante aussi)');

  // 3. Fichier changé sur le disque pendant qu'un autre document est ouvert : relu au retour.
  await v(async (f) => {
    const api = window.frameText;
    const d = await api.readDoc(f);
    d.content = { ...d.content, html: d.content.html + '<p>Ajouté ailleurs.</p>' };
    await api.saveDoc(f, d);
  }, files.a);
  assert.strictEqual(await open('Alpha'), 1, 'fichier changé : relu');
  assert(/Ajouté ailleurs\./.test(await text()), 'texte changé affiché');
  ok('fichier changé sur le disque entre-temps : relu au retour');

  // 4. Trois documents gardés : le plus ancien quitté est relu.
  await open('Charlie');
  await open('Delta');
  await open('Echo'); // quittés, du plus récent au plus ancien : Delta, Charlie, Alpha (Bravo sorti)
  assert.strictEqual(await open('Alpha'), 0, 'Alpha gardé');
  assert.strictEqual(await open('Bravo'), 1, 'Bravo, le plus ancien, relu');
  ok('trois derniers documents gardés : le plus ancien est relu');
};
