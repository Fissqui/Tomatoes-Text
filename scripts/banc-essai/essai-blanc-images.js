// Paragraphe après des images habillées par le texte (version 2.5.31) : en mode avancé, il n'est pas coupé
// trop tôt, avec un grand blanc en bas de page. Mesurés à l'ouverture sans pages, les blocs à côté d'une
// image n'avaient pas les lignes de l'écran (seconde image poussée sous la première sans pages, en haut
// d'une page sur les pages) : le découpage les croyait plus longs.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-blanc-images.js
const assert = require('assert');

module.exports = async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 1600 });
  await page.evaluate(() => window.FTLayout.setCapitalize(false));
  const img = (w, h) => page.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#bbb'; g.fillRect(0, 0, w, h); return c.toDataURL('image/png'); }, [w, h]);
  const A = await img(400, 520); const B = await img(400, 470);
  const words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua'.split(' ');
  const para = (n, s) => { let out = []; for (let i = 0; i < n; i++) out.push(words[(i * 7 + s) % words.length]); return '<p>' + out.join(' ') + '.</p>'; };
  const fig = (src, cap) => `<p><span class="ft-image" style="width: 65%; --mx: 17.5%;" data-wrap="gauche" data-caption="bas" data-align="centre"><img src="${src}" alt=""><span class="ft-caption">${cap}</span></span></p>`;
  const E = '<p><br></p>';
  const bad = () => page.evaluate(() => {
    const ed = document.querySelector('#editor'); const F = window.FTImages._.frameAt; const blocks = [...ed.children];
    const bottoms = {}; const firsts = {};
    const walk = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n;
    while ((n = walk.nextNode())) {
      if (!n.data.trim() || n.parentElement.closest('.ft-caption')) continue;
      let b = n.parentElement; while (b.parentElement !== ed) b = b.parentElement; const bi = blocks.indexOf(b);
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const rc of rg.getClientRects()) { if (rc.height < 3) continue; const f = F(rc.top + 2); if (!f || f.page < 0) continue;
        if (!(f.page in bottoms) || rc.bottom > bottoms[f.page].b) bottoms[f.page] = { b: rc.bottom, cb: f.cb, bi };
        if (!(f.page in firsts) || rc.top < firsts[f.page].t) firsts[f.page] = { t: rc.top, bi };
      }
    }
    const out = [];
    for (const p of Object.keys(bottoms)) { const b = bottoms[p]; const nx = firsts[+p + 1]; const gap = Math.round(b.cb - b.b); if (gap > 90 && nx && nx.bi === b.bi) out.push({ page: +p + 1, gap }); }
    return out;
  });
  for (const pad of [0, 7, 14, 21, 28]) {
    const html = para(60, 1) + E.repeat(pad) + para(120, 2) + fig(A, 'Figure 1. Première') + E.repeat(3) + fig(B, 'Figure 2. Seconde') + E.repeat(2) + para(420, 3) + para(300, 4);
    await page.evaluate((h) => { window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } }); document.getElementById('page').hidden = false; }, html);
    await page.waitForTimeout(1800);
    // (Défilement jusqu'à la seconde image : blocs affichés et remesurés là.)
    await page.evaluate(() => { const c = document.querySelectorAll('#editor .ft-caption'); c[1] && c[1].scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(1500);
    const r = await bad();
    assert.deepStrictEqual(r, [], `blanc en bas de page au milieu d'un paragraphe (${pad} lignes avant) : ${JSON.stringify(r)}`);
    console.log(`  OK  paragraphe après deux images habillées, sans blanc (${pad} lignes avant)`);
  }
};
