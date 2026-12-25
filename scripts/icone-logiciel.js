// Icônes du logiciel, au choix dans Thème du logiciel (moderne par défaut) :
// - moderne : dessin de src/renderer/logo.js, composé pour chaque taille (jusqu'à 64 px, lignes et blancs
//   tombent sur des pixels entiers) → build/icon-paragraphe.ico (fichier .exe et programme d'installation),
//   src/assets/icon-paragraphe.ico (raccourcis), src/assets/icon-paragraphe.png (fenêtre, 512 px) et
//   build/icon-paragraphe.svg (pour référence) ;
// - classique (la tomate) : build/icon.svg → build/icon.ico, src/assets/icon.ico et src/assets/icon.png.
// Lancer : node scripts/icone-logiciel.js [moderne|classique] (les deux sans argument ; Playwright et
// Chromium nécessaires). Après un changement de dessin, changer aussi le nom des fichiers (src/raccourcis.js) :
// Windows garde sinon l'ancienne image en mémoire pour les raccourcis.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const logo = require('../src/renderer/logo.js');

const SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];

// Image BMP 32 bits d'une entrée ICO (en-tête, pixels BGRA de bas en haut, masque vide).
function bmpEntry(raw, s) {
  const head = Buffer.alloc(40);
  head.writeUInt32LE(40, 0);
  head.writeInt32LE(s, 4);
  head.writeInt32LE(s * 2, 8);
  head.writeUInt16LE(1, 12);
  head.writeUInt16LE(32, 14);
  head.writeUInt32LE(s * s * 4, 20);
  const px = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const o = ((s - 1 - y) * s + x) * 4;
      px[o] = raw[i + 2];
      px[o + 1] = raw[i + 1];
      px[o + 2] = raw[i];
      px[o + 3] = raw[i + 3];
    }
  }
  const mask = Buffer.alloc(Math.ceil(s / 32) * 4 * s);
  return Buffer.concat([head, px, mask]);
}

const root = path.join(__dirname, '..');

// Petites tailles : [hauteur d'une ligne, blanc entre deux lignes], en pixels.
const PIXELS = { 16: [2, 1], 20: [3, 1], 24: [3, 2], 32: [4, 2], 40: [5, 2], 48: [7, 2], 64: [9, 3] };
function paragraphe(s) {
  const [ligne, blanc] = PIXELS[s] || [s * 64 / 512, s * 24 / 512];
  const petit = !!PIXELS[s];
  // (Signe de hauteur impaire dans un côté pair : décalé d'un demi-pixel pour rester net.)
  const dx = petit && (4 * ligne + 3 * blanc) % 2 ? -0.5 : 0;
  const o = { s, ligne, blanc, dx, filet: petit ? (s < 48 ? 0.5 : 1) : s * 6 / 512, doux: petit ? 0 : s * 7 / 512 };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${logo.dessin(logo.ICONE, o)}</svg>`;
}

async function build(name, dessin) {
  if (dessin) fs.writeFileSync(path.join(root, 'build', name + '.svg'), dessin(512) + '\n');
  const svg = fs.readFileSync(path.join(root, 'build', name + '.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (s) => {
    await page.setViewportSize({ width: s, height: s });
    const src = `data:image/svg+xml;base64,${Buffer.from(dessin ? dessin(s) : svg).toString('base64')}`;
    await page.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block" width="${s}" height="${s}" src="${src}"></body></html>`);
    await page.waitForTimeout(50);
    return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } });
  };
  // Pixels bruts RGBA d'une image PNG, lus par le navigateur.
  const pixels = (png, s) => page.evaluate(async ({ b64, s }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    return Array.from(g.getImageData(0, 0, s, s).data);
  }, { b64: png.toString('base64'), s });

  const images = [];
  for (const s of SIZES) {
    const png = await shot(s);
    images.push(s >= 256 ? png : bmpEntry(Buffer.from(await pixels(png, s)), s));
  }
  fs.writeFileSync(path.join(root, 'src', 'assets', name + '.png'), await shot(512));
  await browser.close();

  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(SIZES.length, 4);
  const dir = Buffer.alloc(16 * SIZES.length);
  let offset = 6 + dir.length;
  SIZES.forEach((s, i) => {
    const e = i * 16;
    dir.writeUInt8(s >= 256 ? 0 : s, e);
    dir.writeUInt8(s >= 256 ? 0 : s, e + 1);
    dir.writeUInt16LE(1, e + 4);
    dir.writeUInt16LE(32, e + 6);
    dir.writeUInt32LE(images[i].length, e + 8);
    dir.writeUInt32LE(offset, e + 12);
    offset += images[i].length;
  });
  const ico = Buffer.concat([head, dir, ...images]);
  for (const out of [path.join(root, 'build', name + '.ico'), path.join(root, 'src', 'assets', name + '.ico')]) {
    fs.writeFileSync(out, ico);
    console.log('Écrit :', out, ico.length, 'octets');
  }
}

(async () => {
  const which = process.argv[2];
  if (!which || which === 'moderne') await build('icon-paragraphe', paragraphe);
  if (!which || which === 'classique') await build('icon');
})();
