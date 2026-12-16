// Objets à côté du texte (version 2.6.7) : une liste à côté d'un schéma, d'une image ou d'un encadré ne prend
// plus les clics faits sur l'objet. Le moteur met les éléments de liste en position relative : ils passaient
// au-dessus des objets flottants, qui ne se sélectionnaient plus que par un coin.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-clic-objets-a-cote.js
const assert = require('assert');

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  await page.setViewportSize({ width: 1400, height: 1100 });
  const svg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="150" height="210" viewBox="0 0 150 210"><path d="M75 10 L140 190 L10 190 Z" fill="none" stroke="#000"/></svg>');
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 240; const g = c.getContext('2d'); g.fillStyle = '#9ab'; g.fillRect(0, 0, 300, 240); return c.toDataURL('image/png'); });
  const list = (k) => `<p><strong>Caractéristiques ${k} :</strong></p><ul><li><p>Premier point de la liste</p></li><li><p>Deuxième point</p></li><li><p>Troisième point</p></li><li><p>Quatrième point</p></li><li><p>Cinquième point</p></li></ul>`;
  const html = '<h2>Schéma à gauche</h2>'
    + `<p><span class="ft-image" style="width: 22%;" data-wrap="gauche" data-diagram="{}"><img src="${svg}" alt=""></span></p>` + list(1)
    + '<p><br></p><h2>Image à droite</h2>'
    + `<p><span class="ft-image" style="width: 30%;" data-wrap="droite"><img src="${png}" alt=""></span></p>` + list(2)
    + '<p><br></p><p>Fin.</p>';
  for (const mode of ['note', 'avance']) {
    await page.evaluate(([h, m]) => { window.FTEditor.load({ content: { html: h }, settings: { mode: m } }); document.getElementById('page').hidden = false; }, [html, mode]);
    await page.waitForTimeout(1500);
    // 1. Partout sur l'objet, le clic tombe sur l'objet (grille de 8 × 8 points).
    const miss = await page.evaluate(() => [...document.querySelectorAll('#editor .ft-image')].map((im) => {
      im.scrollIntoView({ block: 'center' });
      const r = im.getBoundingClientRect(); const out = [];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const e = document.elementFromPoint(r.left + (x + 0.5) * r.width / 8, r.top + (y + 0.5) * r.height / 8);
        if (!e || e.closest('.ft-image') !== im) out.push(e ? e.tagName : 'rien');
      }
      return out;
    }));
    assert.deepStrictEqual(miss, [[], []], `${mode} : points de l'objet pris par un autre élément ${JSON.stringify(miss)}`);
    // 2. Un vrai clic au milieu du schéma, là où la liste passe dessous, le sélectionne.
    for (const [k, name] of [[0, 'schéma'], [1, 'image']]) {
      // (Point : milieu de l'objet en largeur, hauteur du premier élément de liste qui passe sous lui.)
      const r = await page.evaluate((k) => {
        const im = document.querySelectorAll('#editor .ft-image')[k]; im.scrollIntoView({ block: 'center' }); const b = im.getBoundingClientRect(); const x = b.left + b.width / 2;
        const li = [...document.querySelectorAll('#editor li')].find((l) => { const c = l.getBoundingClientRect(); const y = c.top + c.height / 2; return y > b.top + 4 && y < b.bottom - 4 && x > c.left && x < c.right; });
        return li ? { x, y: li.getBoundingClientRect().top + li.getBoundingClientRect().height / 2 } : null;
      }, k);
      assert(r, `${mode} : la liste passe bien sous le ${name} (cas du défaut)`);
      await page.mouse.click(r.x, r.y);
      await page.waitForTimeout(150);
      const sel = await page.evaluate(() => { const s = window.FTMoteur.view.state.selection; return s.node ? s.node.type.name : s.constructor.name; });
      assert(/^image/.test(sel), `${mode} : clic au milieu du ${name} → sélection ${sel}`);
    }
    // 3. Le texte de la liste, à côté, reste cliquable (curseur dans l'élément de liste).
    const t = await page.evaluate(() => { const p = document.querySelectorAll('#editor li p')[2]; p.scrollIntoView({ block: 'center' }); const rg = document.createRange(); rg.selectNodeContents(p.firstChild); const b = rg.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await page.mouse.click(t.x, t.y);
    await page.waitForTimeout(150);
    const inLi = await page.evaluate(() => { const v = window.FTMoteur.view; const $h = v.state.selection.$head; for (let d = $h.depth; d > 0; d--) if ($h.node(d).type.name === 'list_item') return $h.parent.textContent; return null; });
    assert.strictEqual(inLi, 'Troisième point', `${mode} : clic sur le texte de la liste`);
    ok(`interface ${mode === 'note' ? 'note' : 'avancée'} : schéma et image à côté d'une liste sélectionnables partout, texte de la liste cliquable`);
  }
};
