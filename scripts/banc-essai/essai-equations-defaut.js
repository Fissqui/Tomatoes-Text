// Équations (2.5.34) : réglages par défaut des nouvelles équations sur leur propre ligne (alignement,
// numéro, numéro de chapitre, encadrement), une équation écrite dans une ligne de texte restant dans le
// texte ; commentaires à gauche et à droite d'une équation sur sa ligne (clic droit, fenêtre), gardés à la
// modification, à l'enregistrement, au copier-coller et dans les exports Word, EPUB et PDF (écran).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-equations-defaut.js
const assert = require('assert');
const zlib = require('zlib');

function unzip(buf) {
  const out = new Map();
  let e = buf.length - 22;
  while (buf.readUInt32LE(e) !== 0x06054b50) e--;
  let p = buf.readUInt32LE(e + 16);
  for (let n = buf.readUInt16LE(e + 10); n > 0; n--) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extra = buf.readUInt16LE(p + 30);
    const comment = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    out.set(name, (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8'));
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const reset = async (html, mode = 'avance') => {
    await page.keyboard.press('Escape');
    await v(([h, m]) => {
      window.FTEditor.load({ content: { html: h }, settings: { mode: m } });
      document.getElementById('page').hidden = false;
    }, [html, mode]);
    await page.waitForTimeout(300);
  };
  const saved = () => v(() => window.FTSchema.serialize(window.FTMoteur.view.state.doc));
  // Curseur à la fin du bloc dont le texte est « at » (ou dans le premier paragraphe vide).
  const caretIn = (at) => v((at) => {
    const w = window.FTMoteur.view;
    let end = null;
    w.state.doc.forEach((n, p) => { if (end === null && n.isTextblock && n.textContent === at) end = p + n.nodeSize - 1; });
    w.dispatch(w.state.tr.setSelection(PM.state.TextSelection.create(w.state.doc, end)));
    w.focus();
  }, at);
  const maths = () => v(() => [...document.querySelectorAll('#editor .ft-math')].map((m) => ({
    block: m.tagName === 'DIV',
    latex: m.dataset.latex,
    align: m.dataset.align || '',
    numero: m.hasAttribute('data-numero'),
    chap: m.hasAttribute('data-chap'),
    eq: m.dataset.eq || '',
    box: m.dataset.box || '',
    g: m.dataset.comG || '',
    d: m.dataset.comD || ''
  })));
  const newEq = async (text) => {
    await page.keyboard.press('Alt+Equal');
    await page.waitForTimeout(250);
    await page.keyboard.type(text);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  };
  await v(() => window.FTFormules.setDefaults(null));

  // 1. Sans réglages par défaut : rien ne change (ligne vide : sur sa ligne, centrée, sans numéro).
  await reset('<h1>Chapitre</h1><p></p><p>Texte</p>');
  await caretIn('');
  await newEq('x+1');
  let m = await maths();
  assert.deepStrictEqual(m.map((x) => [x.block, x.align, x.numero]), [[true, '', false]], JSON.stringify(m));
  ok('sans réglages par défaut : équation sur sa ligne, centrée, sans numéro');

  // 2. Réglages par défaut : à gauche, numérotée avec le chapitre ; une équation écrite dans une ligne de
  //    texte reste dans le texte, sans réglages.
  await v(() => window.FTFormules.setDefaults({ block: true, align: 'gauche', numbered: true, chap: true, box: '' }));
  await reset('<h1>Chapitre</h1><p></p><p>Texte</p><p></p>');
  await caretIn('');
  await newEq('a=b');
  await caretIn('Texte');
  await newEq('y');
  m = await maths();
  assert.deepStrictEqual(m.map((x) => [x.block, x.align, x.numero, x.chap, x.eq]), [[true, 'gauche', true, true, '(1.1)'], [false, '', false, false, '']], JSON.stringify(m));
  // Mode maths : « + Équation » (insertion sur une ligne vide) suit les mêmes réglages.
  await caretIn('');
  await v(() => window.FTFormuleVue.insert('', { fresh: true }));
  await page.waitForTimeout(200);
  await page.keyboard.type('c');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  m = await maths();
  assert.deepStrictEqual(m.filter((x) => x.block).map((x) => x.eq), ['(1.1)', '(1.2)'], JSON.stringify(m));
  ok('réglages par défaut : nouvelle équation sur sa ligne à gauche, numérotée (1.1), (1.2) ; dans une ligne de texte, équation du texte');

  // 3. Fenêtre « Nouvelle équation » : réglages par défaut cochés sur une ligne vide ; dans le texte sur
  //    une ligne de texte ; bouton « Définir par défaut » grisé tant que rien ne change.
  await reset('<h1>Chapitre</h1><p></p><p>Texte</p>');
  await caretIn('');
  await v(() => window.FTFormules.open(null));
  await page.waitForTimeout(200);
  let dlg = await v(() => ({
    mode: document.querySelector('input[name="math-mode"]:checked').value,
    align: document.querySelector('input[name="math-align"]:checked').value,
    num: document.getElementById('math-numero').checked,
    chap: document.getElementById('math-chap').checked,
    def: document.getElementById('math-default').disabled,
    label: document.getElementById('math-default').textContent
  }));
  assert.deepStrictEqual(dlg, { mode: 'block', align: 'gauche', num: true, chap: true, def: true, label: 'Réglages par défaut' });
  // Encadrement coché : le bouton propose de définir ces réglages par défaut.
  await page.click('input[name="math-box"][value="cadre"]');
  assert.strictEqual(await v(() => document.getElementById('math-default').disabled), false);
  await page.click('#math-default');
  assert.strictEqual(await v(() => window.FTFormules.defaults().box), 'cadre');
  await page.click('#math-cancel');
  await caretIn('Texte');
  await v(() => window.FTFormules.open(null));
  await page.waitForTimeout(150);
  assert.strictEqual(await v(() => document.querySelector('input[name="math-mode"]:checked').value), 'inline');
  await page.click('#math-cancel');
  ok('fenêtre : réglages par défaut proposés sur une ligne vide, « Définir par défaut » enregistre les réglages choisis');

  // 4. Disposition « Sur sa propre ligne » d'une équation du texte : elle prend les réglages par défaut.
  await reset('<h1>Chapitre</h1><p>Texte <span class="ft-math" contenteditable="false" data-latex="z^2"></span></p>');
  await v(() => window.FTFormules.apply(document.querySelector('#editor span.ft-math'), { block: true }));
  await page.waitForTimeout(150);
  m = await maths();
  assert.deepStrictEqual(m.map((x) => [x.block, x.align, x.numero, x.box]), [[true, 'gauche', true, 'cadre']], JSON.stringify(m));
  ok('équation passée sur sa propre ligne : réglages par défaut');

  // 5. « Appliquer à toutes les équations sur leur ligne » : centrées et sans numéro avant, à gauche,
  //    numérotées par chapitre et encadrées après ; commentaires et équations du texte inchangés.
  await v(() => window.FTFormules.setDefaults({ block: true, align: 'gauche', numbered: true, chap: true, box: '' }));
  await reset('<h1>Un</h1><div class="ft-math" contenteditable="false" data-display="block" data-latex="a" data-com-d="hyp."></div>'
    + '<p>Texte <span class="ft-math" contenteditable="false" data-latex="b"></span></p><h1>Deux</h1>'
    + '<div class="ft-math" contenteditable="false" data-display="block" data-latex="c"></div>');
  await v(() => window.FTFormuleVue.applyDefaultsAll());
  await page.waitForTimeout(150);
  m = await maths();
  assert.deepStrictEqual(m.map((x) => [x.block, x.align, x.eq, x.d]), [[true, 'gauche', '(1.1)', 'hyp.'], [false, '', '', ''], [true, 'gauche', '(2.1)', '']], JSON.stringify(m));
  await v(() => window.FTMoteur.undo());
  await page.waitForTimeout(150);
  assert.deepStrictEqual((await maths()).map((x) => x.numero), [false, false, false], 'une seule annulation');
  ok('appliquer à toutes les équations : (1.1), (2.1) à gauche, commentaire gardé ; une annulation');

  // 6. Commentaires : à gauche et à droite, de part et d'autre de l'équation, numéro au bord droit.
  await v(() => window.FTFormules.setDefaults(null));
  const eqHtml = '<div class="ft-math" contenteditable="false" data-display="block" data-latex="250cn+12ir\\to400cn" data-numero="" data-align="gauche"></div>';
  await reset('<h1>Chapitre</h1><p>Avant.</p>' + eqHtml + '<p>Après.</p>');
  await v(() => window.FTFormules.apply(document.querySelector('#editor div.ft-math'), { comG: 'Blé', comD: 'secteur 1' }));
  await page.waitForTimeout(200);
  const geo = () => v(() => {
    const f = document.querySelector('#editor div.ft-math');
    const r = (el) => el.getBoundingClientRect();
    const g = f.querySelector('.ft-eq-com-g');
    const d = f.querySelector('.ft-eq-com-d');
    const e = f.querySelector(':scope > .ML__latex');
    const num = getComputedStyle(f, '::after');
    return {
      g: g && g.textContent, d: d && d.textContent,
      order: g && d && e ? r(g).right <= r(e).left && r(e).right <= r(d).left : false,
      leftEdge: g ? Math.abs(r(g).left - r(f).left) < 2 : false,
      oneLine: g && d && e ? Math.abs((r(g).top + r(g).bottom) / 2 - (r(e).top + r(e).bottom) / 2) < 6 && Math.abs((r(d).top + r(d).bottom) / 2 - (r(e).top + r(e).bottom) / 2) < 6 : false,
      num: num.content,
      height: r(f).height
    };
  });
  let gm = await geo();
  assert.deepStrictEqual([gm.g, gm.d, gm.order, gm.leftEdge, gm.oneLine, gm.num], ['Blé', 'secteur 1', true, true, true, '"(1)"'], JSON.stringify(gm));
  assert.ok(gm.height < 60, 'une seule ligne : ' + gm.height);
  // Centrée : l'équation reste au milieu de la ligne.
  await v(() => window.FTFormules.apply(document.querySelector('#editor div.ft-math'), { align: '' }));
  await page.waitForTimeout(200);
  const mid = await v(() => {
    const f = document.querySelector('#editor div.ft-math');
    const e = f.querySelector(':scope > .ML__latex').getBoundingClientRect();
    const b = f.getBoundingClientRect();
    return Math.abs((e.left + e.right) / 2 - (b.left + b.right) / 2);
  });
  assert.ok(mid < 3, 'centrée : ' + mid);
  gm = await geo();
  assert.ok(gm.order && gm.oneLine, JSON.stringify(gm));
  await v(() => window.FTFormules.apply(document.querySelector('#editor div.ft-math'), { align: 'gauche' }));
  await page.waitForTimeout(150);
  ok('commentaires à gauche et à droite sur la ligne de l’équation, numéro au bord droit ; centrée, l’équation reste au milieu');

  // 7. Modification sur place : commentaires gardés ; enregistrement et réouverture.
  await page.click('#editor div.ft-math > .ML__latex');
  await page.waitForTimeout(250);
  await page.keyboard.press('End');
  await page.keyboard.type('+1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  let html = await saved();
  assert.match(html, /data-com-g="Blé"/);
  assert.match(html, /data-com-d="secteur 1"/);
  assert.match(html, /400cn\+1/);
  await reset(html);
  gm = await geo();
  assert.ok(gm.g === 'Blé' && gm.d === 'secteur 1' && gm.order, JSON.stringify(gm));
  // Ancien enregistrement sans dessin : formule redessinée entre les commentaires.
  await reset('<p>x</p><div class="ft-math" contenteditable="false" data-display="block" data-latex="a+b=c" data-com-g="G" data-com-d="D"></div>');
  assert.deepStrictEqual(await v(() => [...document.querySelector('#editor div.ft-math').children].map((c) => c.className.split(' ').pop())), ['ft-eq-com-g', 'ft-math-lignes', 'ft-eq-com-d']);
  ok('commentaires gardés à la modification sur place, à l’enregistrement et à la réouverture');

  // 8. Clic droit : sous-menu « Commentaires », saisie dans la petite fenêtre ; vide : retiré.
  await reset(html);
  await page.click('#editor div.ft-math > .ML__latex', { button: 'right' });
  await page.waitForTimeout(150);
  const items = await v(() => [...document.querySelectorAll('#context-menu button, .context-menu button')].map((b) => b.textContent.trim()));
  assert.ok(items.includes('Commentaires') && items.includes('Réglages par défaut'), JSON.stringify(items));
  await page.keyboard.press('Escape');
  await v(() => window.FTFormules.apply(document.querySelector('#editor div.ft-math'), { comD: '' }));
  await page.waitForTimeout(150);
  html = await saved();
  assert.ok(/data-com-g="Blé"/.test(html) && !/data-com-d/.test(html) && !/ft-eq-com-d/.test(html));
  await v(() => window.FTFormules.apply(document.querySelector('#editor div.ft-math'), { comD: 'secteur 1' }));
  await page.waitForTimeout(150);
  ok('clic droit : « Commentaires » et « Réglages par défaut » ; commentaire vide retiré');

  // 9. Copier-coller dans le document : commentaires gardés.
  await v(() => {
    const w = window.FTMoteur.view;
    let at = null;
    w.state.doc.forEach((n, p) => { if (at === null && n.type.name === 'raw_block') at = p; });
    w.dispatch(w.state.tr.setSelection(PM.state.NodeSelection.create(w.state.doc, at)));
    const dt = new DataTransfer();
    w.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }));
    let end;
    w.state.doc.forEach((n, p) => { if (n.textContent === 'Après.') end = p + n.nodeSize - 1; });
    w.dispatch(w.state.tr.setSelection(PM.state.TextSelection.create(w.state.doc, end)));
    const d2 = new DataTransfer();
    d2.setData('text/html', dt.getData('text/html'));
    d2.setData('text/plain', dt.getData('text/plain'));
    w.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d2, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(300);
  if (await v(() => document.getElementById('paste-dialog').open)) { await v(() => document.getElementById('ps-ok').click()); await page.waitForTimeout(400); }
  m = await maths();
  assert.deepStrictEqual(m.map((x) => [x.g, x.d, x.eq]), [['Blé', 'secteur 1', '(1)'], ['Blé', 'secteur 1', '(2)']], JSON.stringify(m));
  ok('copier-coller : commentaires gardés, numéro suivant');

  // 10. Exports : Word (commentaires dans le tableau de l'équation), EPUB, PDF (même dessin qu'à l'écran).
  const xml = unzip(Buffer.from(await v(async () => Array.from(await window.FTWord.exportWord())))).get('word/document.xml');
  assert.ok(/<w:tbl>(?:(?!<\/w:tbl>)[\s\S])*Blé(?:(?!<\/w:tbl>)[\s\S])*<m:oMath(?:(?!<\/w:tbl>)[\s\S])*secteur 1(?:(?!<\/w:tbl>)[\s\S])*\(1\)/.test(xml), 'Word : Blé | équation | secteur 1 | (1)');
  const files = await v(async () => (await window.FTEpub.build()).filter((f) => f.text && /\.xhtml$/.test(f.name)).map((f) => f.text).join('\n'));
  assert.ok(/ft-eq-com-g[^>]*>Blé/.test(files) && /ft-eq-com-d[^>]*>secteur 1/.test(files), 'EPUB : commentaires');
  ok('exports : Word (Blé | équation | secteur 1 | (1) dans un tableau sans bordure), EPUB');

  await v(() => window.FTFormules.setDefaults(null));
};
