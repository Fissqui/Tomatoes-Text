// Images à part à l'ouverture, comme les parties d'un fichier Word ou LibreOffice (2.5.39) : le texte arrive
// dans la fenêtre sans les données des images, qui arrivent à part en binaire ; le fichier ne change pas,
// le texte enregistré garde ses images et le premier enregistrement ne les renvoie pas.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-images-a-part.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  // Deux photos (bruit, quelques dizaines de Ko), la première deux fois ; une petite image laissée dans le texte.
  const made = await v(async () => {
    const photo = (seed) => {
      const c = document.createElement('canvas');
      c.width = 160; c.height = 120;
      const x = c.getContext('2d');
      const d = x.createImageData(160, 120);
      let r = seed;
      for (let i = 0; i < d.data.length; i++) { r = (r * 1103515245 + 12345) & 0x7fffffff; d.data[i] = i % 4 === 3 ? 255 : r & 255; }
      x.putImageData(d, 0, 0);
      return c.toDataURL('image/png');
    };
    const a = photo(7);
    const b = photo(11);
    const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==';
    const html = `<h1>Photos</h1><p>Première <img src="${a}" alt=""> fin.</p><p>Deuxième <img src="${b}" alt=""> et encore la première <img src="${a}" alt=""> ; petite <img src="${tiny}" alt="">.</p>`;
    const api = window.frameText;
    const c = await api.createDoc('Photos');
    c.doc.content = { ...c.doc.content, html };
    await api.saveDoc(c.fileName, c.doc);
    const o = await api.createDoc('Autre');
    return { other: o.fileName, fileName: c.fileName, a, b, tiny, sizeA: a.length, sizeB: b.length };
  });
  assert(made.sizeA > 20000 && made.sizeB > 20000, JSON.stringify([made.sizeA, made.sizeB]));
  await page.reload();
  await page.waitForTimeout(1800);
  await v(() => {
    window.__sent = 0;
    window.__parts = null;
    const api = window.frameText;
    const save = api.saveImage;
    api.saveImage = (id, head, data) => { if ((data ? data.length : head.length) > 2000) window.__sent++; return save(id, head, data); };
    const open = api.openDocParts;
    api.openDocParts = async (f) => { const r = await open(f); window.__parts = { html: r.doc.content.html.length, images: r.images.map((i) => ({ id: i.id, bytes: i.bytes.byteLength })) }; return r; };
  });
  const open = async (title) => {
    if (await v(() => !document.getElementById('welcome').hidden)) await page.keyboard.press('Escape');
    await page.click(`#sidebar .doc-item .name >> text="${title}"`);
    await page.waitForFunction((t) => document.getElementById('doc-name').textContent.includes(t), title);
    await page.waitForTimeout(400);
  };

  // 1. Ouverture : texte sans les données des images, deux images à part (la répétée une seule fois), en binaire.
  await open('Photos');
  const parts = await v(() => window.__parts);
  assert(parts && parts.images.length === 2, JSON.stringify(parts));
  assert(parts.html < 2000, 'texte reçu sans les données : ' + parts.html);
  assert(parts.images.every((i) => i.bytes > 10000), JSON.stringify(parts.images));
  const shown = await v(() => [...document.querySelectorAll('#editor .ft-image img')].map((im) => ({ blob: im.src.startsWith('blob:'), w: im.naturalWidth })));
  assert.strictEqual(shown.length, 4);
  assert(shown.every((s) => s.blob && s.w > 0), JSON.stringify(shown));
  assert(!(await v(() => document.getElementById('editor').innerHTML.includes('ftimg-'))), 'aucune référence affichée');
  ok(`ouverture : texte de ${parts.html} caractères, 2 images à part en binaire (${parts.images.map((i) => Math.round(i.bytes / 1024) + ' Ko').join(', ')}), 4 images affichées`);

  // 2. Texte complet (exports, copie) : les images comme dans le fichier.
  const full = await v(() => window.FTEditor.getHtml());
  const count = (s, x) => s.split(x).length - 1;
  assert.strictEqual(count(full, made.a), 2);
  assert.strictEqual(count(full, made.b), 1);
  assert.strictEqual(count(full, made.tiny), 1);
  assert(!full.includes('ftimg-'));
  ok('texte complet : les images avec leurs données, comme dans le fichier');

  // 3. Modification puis enregistrement : images pas renvoyées (une petite image, laissée dans le texte, l'est
  // comme avant), fichier identique pour elles.
  await v(() => { const m = window.FTMoteur; m.placeCaret(3); m.view.dispatch(m.view.state.tr.insertText('Titre : ')); });
  await open('Autre');
  const sent = await v(() => window.__sent);
  assert.strictEqual(sent, 0, 'images renvoyées au premier enregistrement : ' + sent);
  const file = await v((f) => window.frameText.readDoc(f).then((d) => d.content.html), made.fileName);
  assert(/Titre : /.test(file), 'modification enregistrée');
  assert.strictEqual(count(file, made.a), 2);
  assert.strictEqual(count(file, made.b), 1);
  assert.strictEqual(count(file, made.tiny), 1);
  assert(!file.includes('ftimg-'));
  ok('enregistrement après modification : aucune image renvoyée, le fichier garde ses images');

  // 4. Fichier changé ailleurs puis rouvert : nouvelles images à part, mêmes adresses pour les images déjà vues.
  await v(async ([f, b]) => {
    const api = window.frameText;
    const d = await api.readDoc(f);
    d.content = { ...d.content, html: d.content.html + `<p>Ajout <img src="${b}" alt=""></p>` };
    await api.saveDoc(f, d);
  }, [made.fileName, made.b]);
  await open('Photos');
  const again = await v(() => ({ parts: window.__parts, imgs: [...document.querySelectorAll('#editor .ft-image img')].map((im) => im.src) }));
  assert.strictEqual(again.parts.images.length, 2, 'deux images à part (la nouvelle est déjà connue)');
  assert.strictEqual(again.imgs.length, 5);
  assert.strictEqual(new Set(again.imgs).size, 3, 'une adresse par image');
  await v(() => { const m = window.FTMoteur; m.view.dispatch(m.view.state.tr.insertText('x')); });
  await open('Autre');
  const file2 = await v((f) => window.frameText.readDoc(f).then((d) => d.content.html), made.fileName);
  assert.strictEqual(count(file2, made.b), 2);
  assert.strictEqual(count(file2, made.a), 2);
  assert(!file2.includes('ftimg-'));
  ok('fichier changé ailleurs, rouvert : images reprises, une adresse par image, enregistrement complet');

  // 5. Image recopiée de ce document dans un autre : enregistrée avec ses données.
  await open('Photos');
  await v(() => {
    const m = window.FTMoteur;
    let at = null;
    m.view.state.doc.descendants((n, p) => { if (at === null && /^image/.test(n.type.name)) at = p; });
    window.__slice = m.view.state.doc.slice(at, at + 1);
  });
  await open('Autre');
  await v(() => { const m = window.FTMoteur; m.view.dispatch(m.view.state.tr.replaceSelection(window.__slice)); });
  await open('Photos');
  const other = await v((f) => window.frameText.readDoc(f).then((d) => d.content.html), made.other);
  assert.strictEqual(count(other, made.a), 1, 'image recopiée enregistrée avec ses données');
  assert(!other.includes('ftimg-'));
  ok('image recopiée dans un autre document : enregistrée avec ses données');

  // 6. Images oubliées par le processus principal (mémoire bornée, fil d'arrière-plan relancé) : l'enregistrement
  // est refusé (FT_IMAGES) plutôt que d'écrire une référence à la place d'une image ; la fenêtre les renvoie.
  const calc = require('../../src/fichiers-calcul.js');
  const doc = (html, imageSession) => ({ content: { html }, imageSession });
  assert.throws(() => calc.unpackImages(doc('<img src="ftimg-wabcdefgh-3">')), /FT_IMAGES/);
  assert.throws(() => calc.unpackImages(doc('<img src="ftimg-abcdefgh-2">', 'ftimg-abcdefgh')), /FT_IMAGES/);
  calc.image('ftimg-wabcdefgh-4', 'data:image/png;base64,QUJD', null);
  const d = doc('<p>ftimg-mot-1</p><img src="ftimg-wabcdefgh-4">');
  calc.unpackImages(d);
  assert.strictEqual(d.content.html, '<p>ftimg-mot-1</p><img src="data:image/png;base64,QUJD">');
  ok('images oubliées : enregistrement refusé (la fenêtre les renvoie), jamais une référence à la place d’une image');
};
