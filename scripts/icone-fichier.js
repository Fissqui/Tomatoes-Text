// Icône des documents .tmtx : feuille blanche à coin replié, titre et lignes de texte, logo moderne en bas à gauche.
// Le dessin est composé pour chaque taille : jusqu'à 48 px, les bords sont posés sur les pixels ; sous 32 px,
// les lignes de texte disparaissent et le logo grandit pour rester lisible.
// Écrit src/assets/tmtx.ico (16 à 256 px, images PNG) et build/tmtx.svg (dessin de 256 px, pour référence).
// Lancer : node scripts/icone-fichier.js (Playwright et Chromium nécessaires).
// Après un changement de dessin, monter « v » dans registerFileType (src/main.js) : l'Explorateur relit l'icône.
const fs = require('fs');
const path = require('path');
const logo = require('../src/renderer/logo.js');

const SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
const ENCRE = '#111214', LIGNE = '#c9cad0', PAPIER = '#ffffff', PLI = '#e1e2e6', BORD = '#9a9ca3';

const r2 = (n) => Math.round(n * 100) / 100;

// Logo (src/renderer/logo.js) posé sur la feuille : [côté du carré, hauteur d'une ligne, blanc], en pixels.
const LOGO = { 16: [9, 1, 1], 20: [13, 2, 1], 24: [15, 2, 1], 32: [15, 2, 1], 40: [19, 3, 1], 48: [21, 3, 1], 64: [28, 3, 2] };

const lignes = (x, y, w, pas, ep, parts) => parts.map((f, i) =>
  `<rect x="${r2(x)}" y="${r2(y + i * pas)}" width="${r2(w * f)}" height="${r2(ep)}" rx="${r2(ep / 2)}" fill="${LIGNE}"/>`).join('');

function dessin(s) {
  const g = s <= 48 ? Math.round : (n) => n;
  const petit = s <= 24;
  // Feuille.
  const x0 = g(s * 0.19), x1 = s - x0, y0 = g(s * 0.065), y1 = s - y0, w = x1 - x0, h = y1 - y0;
  const pli = g(s * (petit ? 0.25 : 0.2)), ray = petit ? (s <= 16 ? 0.5 : 1) : s * 0.045, rp = Math.min(ray, pli * 0.3);
  const contour = `M${x0 + ray} ${y0}H${x1 - pli}L${x1} ${y0 + pli}V${y1 - ray}a${ray} ${ray} 0 0 1 ${-ray} ${ray}H${x0 + ray}a${ray} ${ray} 0 0 1 ${-ray} ${-ray}V${y0 + ray}a${ray} ${ray} 0 0 1 ${ray} ${-ray}Z`;
  let o = `<path d="${contour}" fill="${PAPIER}"/>`;
  o += `<path d="M${x1 - pli} ${y0}V${y0 + pli - rp}a${rp} ${rp} 0 0 0 ${rp} ${rp}H${x1}Z" fill="${PLI}"/>`;
  o += `<path d="${contour}" fill="none" stroke="${BORD}" stroke-width="${petit ? 1 : Math.max(1, s / 128)}" stroke-linejoin="round"/>`;
  // Titre et lignes de texte.
  if (s >= 32) {
    const m = w * 0.16, ep = Math.max(1, g(s * 0.035)), pas = g(s * 0.085) || 1, y = g(y0 + h * 0.14);
    o += `<rect x="${r2(x0 + m)}" y="${r2(y)}" width="${r2(w * 0.36)}" height="${r2(ep * 1.6)}" fill="${ENCRE}"/>`;
    o += lignes(x0 + m, y + pas * 1.5, w - 2 * m, pas, ep, s >= 64 ? [1, 1, 0.7] : [1, 0.7]);
    if (s >= 64) o += lignes(x0 + w * 0.6, y1 - h * 0.3, w * 0.4 - m, pas, ep, [1, 1, 0.6]);
  }
  // Logo, à cheval sur le bord gauche et le bas de la feuille.
  const net = LOGO[s];
  const [c, ligne, blanc] = net || [s * 0.44, s * 0.44 / 8, s * 0.44 * 24 / 512];
  const px = g(x0 - s * (petit ? 0.13 : 0.11)), py = g(y1 - c + s * 0.03);
  o += `<g transform="translate(${r2(px)} ${r2(py)})">${logo.dessin(logo.ICONE, { s: c, ligne, blanc, filet: 0, doux: net ? 0 : c * 7 / 512, coin: c * (petit ? 0.16 : 0.227) })}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${o}</svg>`;
}

module.exports = { dessin, SIZES };

if (require.main === module) {
  (async () => {
    const { chromium } = require('playwright');
    const root = path.join(__dirname, '..');
    fs.writeFileSync(path.join(root, 'build', 'tmtx.svg'), dessin(256) + '\n');
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const pngs = [];
    for (const s of SIZES) {
      await page.setViewportSize({ width: s, height: s });
      await page.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block" width="${s}" height="${s}" src="data:image/svg+xml;base64,${Buffer.from(dessin(s)).toString('base64')}"></body></html>`);
      await page.waitForTimeout(50);
      pngs.push(await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } }));
    }
    await browser.close();
    // En-tête ICO, puis une entrée de 16 octets par taille, puis les images.
    const head = Buffer.alloc(6);
    head.writeUInt16LE(0, 0);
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
      dir.writeUInt32LE(pngs[i].length, e + 8);
      dir.writeUInt32LE(offset, e + 12);
      offset += pngs[i].length;
    });
    const out = path.join(root, 'src', 'assets', 'tmtx.ico');
    fs.writeFileSync(out, Buffer.concat([head, dir, ...pngs]));
    console.log('Écrit :', out, offset, 'octets');
  })();
}
