// Image à ancrage fixe (page et place dans la page) dans un long document : elle reste à sa place et la suite du
// texte ne bouge pas, qu'elle soit affichée ou loin de la vue.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-ancrage-fixe.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (f, a) => page.evaluate(f, a);
  const LOREM = 'Le jardin se visite au printemps, quand les allées sont encore fraîches et que les premières fleurs paraissent. ';
  const src = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="100%" height="100%" fill="#58a"/></svg>').toString('base64');
  const image = `<span class="ft-image" contenteditable="false" data-wrap="gauche" data-anchor="page" data-page="4" style="width: 64%; --mx: 18%; --fx: 115px; --fy: 262px; --dy: 18px"><img src="${src}" alt=""></span>`;
  const para = (i) => `<p>${i === 40 ? image : ''}${i} ${LOREM.repeat(3 + (i % 5))}</p>`;
  const html = Array.from({ length: 150 }, (_, i) => para(i)).join('');

  // Fin des mesures et des découpages, y compris ceux qui attendent que la vue se repose.
  const calm = async () => {
    let was = '';
    for (let i = 0, still = 0; i < 80 && still < 6; i++) {
      await page.waitForTimeout(150);
      const now = await v(() => window.FTVisibles.measuring() + JSON.stringify(window.FTVisibles.relayouts()));
      still = now === was && now.startsWith('false') ? still + 1 : 0;
      was = now;
    }
  };
  const plan = () => v(() => ({ pages: document.getElementById('pg-sheets').childElementCount, tops: window.FTVisibles.tops().map(Math.round) }));
  const goTo = (part) => v((x) => { const w = document.getElementById('workspace'); w.scrollTop = (w.scrollHeight - w.clientHeight) * x; }, part);

  await v((h) => { window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } }); document.getElementById('page').hidden = false; }, html);
  await calm();
  // Une première lecture en entier : chaque passage est mesuré tel qu'il s'affiche.
  for (let x = 0; x <= 1; x += 0.05) { await goTo(x); await page.waitForTimeout(120); }
  await calm();
  const start = await plan();
  const saved = await v(() => window.FTEditor.getHtml());
  for (const x of [0, 0.9, 0.15, 0.5, 0.1, 1]) {
    await goTo(x);
    await calm();
    const now = await plan();
    const moved = now.tops.filter((t, i) => Math.abs(t - start.tops[i]) > 2).length;
    assert(now.pages === start.pages && !moved, `vue à ${x * 100} % : ${moved} paragraphes déplacés, ${now.pages} pages au lieu de ${start.pages}`);
  }
  assert.strictEqual(await v(() => window.FTEditor.getHtml()), saved, 'document inchangé par le défilement');
  ok('défilement : aucun paragraphe ne bouge, document inchangé');

  await v(() => document.querySelector('#editor .ft-image').scrollIntoView({ block: 'center' }));
  await calm();
  const at = await v(() => {
    const zoom = document.getElementById('page').currentCSSZoom || 1;
    const top = (document.querySelector('#editor .ft-image').getBoundingClientRect().top - document.getElementById('editor').getBoundingClientRect().top) / zoom;
    const frame = window.FTVisibles.pageFrame(3);
    return { page: window.FTVisibles.pageOfY(top), dy: top - frame.ct };
  });
  assert(at.page === 3 && Math.abs(at.dy - 262) <= 2, `image page ${at.page + 1}, à ${Math.round(at.dy)} px du haut`);
  ok('image à sa place : page 4, à 262 px du haut du texte');
};
