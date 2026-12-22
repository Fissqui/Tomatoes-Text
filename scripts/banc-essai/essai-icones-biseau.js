// Icônes des outils des thèmes modernes (moderne-biseau.js, moderne.js) : jeu « Biseau » par défaut, choix
// « Biseau / Filaire » dans Thème du logiciel, sans effet sur les autres familles, conservé au redémarrage ;
// touche d'accent lisible sur le bandeau de chaque variation.
const assert = require('assert');

module.exports = async ({ page }) => {
  const v = (f, a) => page.evaluate(f, a);
  await v(() => { document.getElementById('welcome').hidden = true; });
  await page.waitForTimeout(300);
  // Jeu auquel appartient le dessin posé sur l'outil Image, le bouton Aide au texte et l'onglet Document.
  const jeu = () => v(() => {
    const J = window.FTModerneIcones.JEUX;
    const norm = (html) => { const x = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); x.innerHTML = html; return x.innerHTML; };
    const nom = (svg, pick) => Object.keys(J).find((k) => norm(pick(J[k])) === svg.innerHTML) || '';
    return [nom(document.querySelector('#image-btn svg'), (s) => s.TOOLS.image), nom(document.querySelector('#ef-assist svg'), (s) => s.TOOLS.assist),
      nom(document.querySelector('#tab-document > svg'), (s) => s.OTHERS.find(([q]) => q === '#tab-document > svg')[1])].join(' ');
  });
  const trois = (k) => [k, k, k].join(' ');

  await v(() => window.FTModerne.set(true, 'standard'));
  assert.strictEqual(await jeu(), trois('biseau'));
  assert.strictEqual(await v(() => document.documentElement.dataset.icones), 'biseau');
  console.log('  OK  jeu Biseau par défaut');

  await v(() => window.FTCustomize.open());
  assert.strictEqual(await v(() => document.querySelectorAll('.md-jeux button svg').length), 6);
  await page.click('.md-jeux [data-jeu="moderne"]');
  assert.strictEqual(await jeu(), trois('moderne'));
  assert.deepStrictEqual(await v(() => [...document.querySelectorAll('.md-jeux [aria-pressed="true"]')].map((b) => b.dataset.jeu)), ['moderne']);
  await v(() => window.FTModerne.setFamily('doux'));
  assert.strictEqual(await jeu(), trois('doux'));
  assert(!(await page.isVisible('.md-jeux')), 'choix propre aux thèmes modernes');
  await v(() => window.FTModerne.setFamily('moderne'));
  assert.strictEqual(await jeu(), trois('moderne'));
  assert(await page.isVisible('.md-jeux'));
  console.log('  OK  choix Biseau / Filaire, autres familles inchangées');

  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForTimeout(1500);
  assert.strictEqual(await jeu(), trois('moderne'));
  await v(() => window.FTModerne.setIcones('biseau'));
  assert.strictEqual(await jeu(), trois('biseau'));
  assert.strictEqual(await v(() => 'icones' in JSON.parse(localStorage.getItem('tomatoes-theme-moderne'))), false);
  console.log('  OK  conservé au redémarrage');

  const faibles = await v(() => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const probe = document.body.appendChild(document.createElement('i'));
    const out = [];
    for (const { id, famille } of window.FTModerne.variants()) {
      if (famille !== 'moderne') continue;
      window.FTModerne.set(true, id);
      for (const mode of ['light', 'dark']) {
        document.documentElement.dataset.theme = mode;
        window.FTModerne.set(true, id);
        const css = (name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; };
        for (const [sel, fond] of [['#tab-mindmap .fa', '--ef-band'], ['#image-btn .fa', '--ef-bg']]) {
          const n = ratio(getComputedStyle(document.querySelector(sel)).fill, css(fond));
          if (n < 2.5) out.push(`${id} ${mode} ${sel} ${n.toFixed(2)}`);
        }
      }
    }
    probe.remove();
    return out;
  });
  assert.deepStrictEqual(faibles, []);
  console.log('  OK  touche d\'accent visible sur le bandeau et dans les barres, jour et nuit');
};
