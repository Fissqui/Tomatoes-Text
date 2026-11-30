// Essai des lettres mathématiques (2.5.35) : toutes les familles Unicode dans « Caractères spéciaux »
// (calligraphiques, double barre, gothiques, grasses…), insertion dans le texte, dessin par la police
// des lettres mathématiques (STIX Two Math) quelle que soit la police du texte, et passage par Word :
// import d'un .docx (lettres en Cambria Math, comme Word les écrit), collage depuis Word, export Word.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-lettres-maths.js
const zlib = require('zlib');
const assert = require('assert');

function zip(files) {
  const parts = [];
  const central = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text, 'utf8');
    const n = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    parts.push(local, n, data);
    central.push(c, n);
    off += 30 + n.length + data.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(size, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, ...central, end]);
}

// Lettres écrites dans Word avec la police Cambria Math (comme dans un document de Word).
const LETTRES = 'ℍℛℳ𝓋ℬ𝒞𝒮𝒟𝒫𝓝ℒ𝔡𝕞𝕣𝕕𝔻𝔹©𝕎';
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const DOCX = zip({
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>` +
    `<w:p><w:r><w:t xml:space="preserve">Monnaie : </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><w:t>${LETTRES}</w:t></w:r></w:p>` +
    '</w:body></w:document>'
});

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const body = () => v(() => window.FTEditor.getHtml());

  // 1. Palette : toutes les familles, sections repliables.
  await v(() => window.FTEditor.load({ content: { html: '<p id="here">Soit </p>' }, settings: { mode: 'note' } }));
  await page.waitForTimeout(400);
  await page.click('#chars-btn');
  await page.waitForTimeout(200);
  const pal = await v(() => {
    const m = document.querySelector('#chars-pop .chars-maths');
    return {
      groups: [...m.querySelectorAll('summary')].map((s) => s.textContent),
      open: [...m.querySelectorAll('details[open] > summary')].map((s) => s.textContent),
      chars: [...m.querySelectorAll('button.char')].map((b) => b.textContent),
      title: [...m.querySelectorAll('button.char')].find((b) => b.textContent === 'ℳ').title
    };
  });
  assert.strictEqual(pal.groups.length, 19, JSON.stringify(pal.groups));
  assert.deepStrictEqual(pal.open, ['Calligraphiques', 'Double barre', 'Autres lettres']);
  for (const c of [...LETTRES].filter((c) => c !== '©')) assert(pal.chars.includes(c), 'absent : ' + c);
  const block = [];
  for (let cp = 0x1D400; cp <= 0x1D7FF; cp++) if (/\p{L}|\p{N}|\p{S}/u.test(String.fromCodePoint(cp))) block.push(String.fromCodePoint(cp));
  const missing = block.filter((c) => !pal.chars.includes(c));
  assert.deepStrictEqual(missing, [], 'lettres du bloc absentes de la palette : ' + missing.join(' '));
  assert.strictEqual(pal.title, 'Calligraphique M (U+2133)');
  ok(`palette : ${pal.groups.length} familles, ${pal.chars.length} lettres (tout le bloc Unicode, ${block.length} caractères), lettres du fichier d’exemple comprises`);

  // Insertion par un clic.
  await v(() => {
    const t = document.querySelector('#editor p').firstChild;
    const r = document.createRange();
    r.setStart(t, t.data.length); r.collapse(true);
    getSelection().removeAllRanges(); getSelection().addRange(r);
  });
  await page.click('#chars-pop .chars-maths button.char:text-is("ℳ")');
  await page.click('#chars-pop .chars-maths button.char:text-is("𝒞")');
  await page.waitForTimeout(200);
  assert((await body()).includes('Soit ℳ𝒞'), await body());
  ok('clic : « ℳ𝒞 » inséré dans le texte');
  await v(() => window.FTSpell.now());
  await page.waitForTimeout(500);
  assert.deepStrictEqual(await v(() => window.FTSpell.spelled()), []);
  ok('lettres mathématiques jamais soulignées comme des fautes');
  await page.keyboard.press('Escape');

  // 2. Dessin : la police des lettres mathématiques, quelle que soit la police du texte.
  const widths = await v(async (s) => {
    await document.fonts.load('40px "Tomatoes Maths"', s);
    await document.fonts.ready;
    const c = document.createElement('canvas').getContext('2d');
    const w = (font) => { c.font = font; return Math.round(c.measureText(s).width * 10) / 10; };
    const out = {};
    for (const f of ['Tomatoes Maths', 'Source Serif 4', 'Archivo', 'Lora', 'Inter']) {
      await document.fonts.load(`40px "${f}"`, s);
      out[f] = w(`40px "${f}", Georgia, serif`);
    }
    return out;
  }, '𝒞ℳℛ𝕕𝔡');
  console.log('      largeurs :', JSON.stringify(widths));
  for (const f of Object.keys(widths)) assert.strictEqual(widths[f], widths['Tomatoes Maths'], f);
  ok('lettres dessinées par STIX Two Math dans Source Serif 4, Archivo, Lora, Inter');

  // 3. Word : import d'un .docx, collage, export.
  const r = await v(async (b64) => {
    const bin = atob(b64);
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return window.FTWordImport.convert(a.buffer, 'lettres.docx');
  }, DOCX.toString('base64'));
  assert(r.html.includes(LETTRES), r.html);
  ok('import Word : toutes les lettres gardées');

  await v(() => window.FTEditor.load({ content: { html: '<p id="here"><br></p>' }, settings: { mode: 'note' } }));
  await page.waitForTimeout(300);
  await v(() => {
    const p = document.querySelector('#editor p');
    const r = document.createRange();
    r.setStart(p, 0); r.collapse(true);
    getSelection().removeAllRanges(); getSelection().addRange(r);
  });
  const word = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p class="MsoNormal"><span style="font-family:Calibri">Monnaie : </span><span style='font-family:"Cambria Math",serif;mso-bidi-font-family:"Cambria Math"'>${LETTRES}</span></p></body></html>`;
  await v((d) => {
    const dt = new DataTransfer();
    for (const [k, x] of Object.entries(d)) dt.setData(k, x);
    document.getElementById('editor').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, { 'text/html': word, 'text/plain': 'Monnaie : ' + LETTRES });
  await page.waitForTimeout(800);
  if (await v(() => document.getElementById('paste-dialog').open)) await page.click('#ps-ok');
  await page.waitForTimeout(300);
  const pasted = await body();
  assert(pasted.includes('Monnaie : ' + LETTRES), pasted);
  ok('collage depuis Word : toutes les lettres gardées');

  const xml = await v(async () => {
    const bytes = await window.FTWord.exportWord();
    return Array.from(bytes);
  });
  const buf = Buffer.from(xml);
  let e = buf.length - 22;
  while (e > 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  let p = buf.readUInt32LE(e + 16);
  let doc = '';
  for (let i = 0; i < buf.readUInt16LE(e + 10); i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + nameLen) === 'word/document.xml') {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      doc = (method ? zlib.inflateRawSync(data) : data).toString('utf8');
    }
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  const text = (doc.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('');
  assert(text.includes(LETTRES), text);
  ok('export Word : toutes les lettres écrites dans le document');
};
