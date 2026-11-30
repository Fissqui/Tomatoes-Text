// Équations dans les notes de bas de page (2.5.35) : la taille imposée au contenu des notes ne touche
// plus l'intérieur des équations (elle brouillait leur dessin : barres et primes en travers du texte,
// fractions empilées les unes sur les autres) ; une équation de note a la taille du texte.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-equations-notes-lisibles.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const L = String.raw`\frac{\overline{r_{1}}}{\overline{r_{0}}}\equiv \frac{\frac{(1-\overline{{\mathrm{uc}}_{1}^{'}})}{(1-\overline{{\mathrm{uc}}_{0}^{'}})}}{\frac{\overline{k_{1}^{'}}}{\overline{k_{0}^{'}}}}`;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const eq = `<span class="ft-math" contenteditable="false" data-latex="${esc(L)}"></span>`;
  const html = `<p>Texte et équation : ${eq} avec une note.<sup class="ft-fn-ref" contenteditable="false" data-fn="n1">1</sup></p>` +
    `<div class="ft-footnotes"><ol><li data-fn="n1"><p>Dans la note :<br>${eq}<br>Fin de la note <span style="font-size: 20pt">collée en grand</span>.</p></li></ol></div>`;
  for (const mode of ['note', 'avance']) {
    await page.evaluate(([h, m]) => { window.FTEditor.load({ content: { html: h }, settings: { mode: m } }); document.getElementById('page').hidden = false; }, [html, mode]);
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const px = (el) => parseFloat(getComputedStyle(el).fontSize);
      const [inText, inNote] = [document.querySelector('#editor > p .ft-math'), document.querySelector('#editor .ft-footnotes li[data-fn] .ft-math')];
      const li = inNote.closest('li');
      // Tailles de tous les morceaux du dessin, rapportées à celle de l'équation.
      const sizes = (m) => [...m.querySelectorAll('.ML__latex *')].map((e) => Math.round(px(e) / px(m) * 100) / 100).join(',');
      return {
        text: px(document.querySelector('#editor > p')), note: px(li), eqText: px(inText), eqNote: px(inNote),
        same: sizes(inText) === sizes(inNote), smaller: Math.min(...[...inNote.querySelectorAll('.ML__latex *')].map(px)) < px(inNote),
        pasted: px([...li.querySelectorAll('span')].find((e) => e.textContent === 'collée en grand') || li)
      };
    });
    assert(r.same, 'dessin identique dans le texte et dans la note');
    assert(r.smaller, 'fractions et exposants plus petits que l’équation');
    assert.strictEqual(Math.round(r.eqNote), Math.round(r.text), JSON.stringify(r));
    assert.strictEqual(r.pasted, r.note, 'texte collé en grand : taille de la note');
    ok(`interface ${mode} : équation de note dessinée comme dans le texte, à la taille du texte (${r.eqNote} px ; note ${r.note} px) ; texte collé en grand ramené à la taille de la note`);
  }
};
