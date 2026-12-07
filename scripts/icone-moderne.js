// Icône de la fenêtre avec les thèmes modernes : build/icon-moderne.svg → src/assets/icon-moderne.png (256 px).
// Lancer : node scripts/icone-moderne.js (Playwright et Chromium nécessaires).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const root = path.join(__dirname, '..');
  const svg = fs.readFileSync(path.join(root, 'build', 'icon-moderne.svg'), 'utf8');
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const s = 256;
  await page.setViewportSize({ width: s, height: s });
  await page.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block" width="${s}" height="${s}" src="${src}"></body></html>`);
  await page.waitForTimeout(50);
  fs.writeFileSync(path.join(root, 'src', 'assets', 'icon-moderne.png'), await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } }));
  await browser.close();
})();
