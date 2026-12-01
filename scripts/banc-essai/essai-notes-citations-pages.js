// Notes et citations dans leurs pages (mode avancé, 2.5.43).
// 1. Notes contenant de grandes équations : à l'ouverture d'un document, les équations ne sont dessinées
//    qu'à l'affichage (2.5.37) ; les notes étaient mesurées avant, trop courtes : la note suivante se posait
//    dessus et la dernière débordait sous le bas de la page, dans l'espace entre les pages.
// 2. Citation coupée par une fin de page : son filet ne traverse plus le bas de la page, l'espace entre
//    les pages et le haut de la page suivante (la citation est découpée à la hauteur de la coupure).
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-notes-citations-pages.js
const assert = require('assert');

const LOREM = 'Le taux de profit dépend du rapport entre le travail vivant et le travail mort, et la concurrence égalise les taux de profit entre les industries. ';

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n = 2) => v((n) => new Promise((r) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0)); f(n); }), n);
  const load = async (html) => {
    await v((h) => {
      window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } });
      document.getElementById('page').hidden = false;
      window.FTPages.refresh && window.FTPages.refresh();
    }, html);
    await frames(3);
    await page.waitForFunction(() => !window.FTVisibles.measuring(), null, { timeout: 60000 });
    await frames(4);
  };
  // Chaque note de la vue : page, haut et bas (partie visible) ; zone de texte des pages.
  const notes = () => v(() => {
    const pg = document.getElementById('page');
    const k = pg.currentCSSZoom || 1;
    const top = pg.getBoundingClientRect().top;
    const geo = window.FTPages._geo();
    const y = (c) => (c - top) / k;
    return [...document.querySelectorAll('#editor .ft-footnotes li[data-pm-n]')].map((li) => {
      const r = li.getBoundingClientRect();
      const clip = /inset\([^ ]+ [^ ]+ ([\d.]+)px/.exec(li.style.clipPath || '');
      const t = y(r.top);
      const p = geo.findIndex((g) => t >= g.top && t < g.top + g.h);
      return { n: li.dataset.pmN, top: t, bottom: y(r.bottom) - (clip ? +clip[1] : 0), page: p, cb: p >= 0 ? geo[p].cb : 0 };
    }).filter((x) => x.page >= 0).sort((a, b) => a.top - b.top);
  });
  const checkNotes = async (what) => {
    const pages = await v(() => window.FTPages._geo().length);
    const seen = new Set();
    for (let p = 0; p < pages; p++) {
      await v((p) => window.FTVisibles.scrollToPage(p), p);
      await frames(3);
      const list = await notes();
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const b = list[i + 1];
        seen.add(a.n);
        assert(a.bottom <= a.cb + 1, `${what} : note ${a.n} sous le bas de la page ${a.page + 1} (${Math.round(a.bottom - a.cb)} px)`);
        if (b && b.page === a.page) assert(a.bottom <= b.top + 1, `${what} : note ${a.n} sous la note ${b.n}, page ${a.page + 1} (${Math.round(a.bottom - b.top)} px)`);
      }
    }
    return seen.size;
  };

  // 1. Notes avec de grandes équations, appelées en bas de page.
  const big = String.raw`\frac{\overline{r_{1}}}{\overline{r_{0}}}\equiv \frac{\frac{(1-\overline{uc_{1}})}{(1-\overline{uc_{0}})}}{\frac{\overline{k_{1}}}{\overline{k_{0}}}}=\frac{1+a\left(\frac{\overline{uc_{0}}}{\left(1-\overline{uc_{0}}\right)}\right)}{1+b}`;
  const small = String.raw`\overline{uc_{t}}=\overline{uc_{0}}{\left(1-a\right)}^{t}`;
  const html = await v(([big, small, LOREM]) => {
    const F = window.FTFormules;
    const eq = (latex) => {
      const box = document.createElement('div');
      box.innerHTML = `<span class="ft-math" contenteditable="false" data-latex="${latex.replace(/"/g, '&quot;')}"></span>`;
      F.drawInto(box.firstChild);
      return box.innerHTML;
    };
    let body = '';
    let list = '';
    let k = 0;
    for (let i = 0; i < 200; i++) {
      let p = LOREM.repeat(3);
      if (i % 12 === 2) {
        for (let j = 0; j < 2; j++) {
          k++;
          p += `appel<sup class="ft-fn-ref" data-fn="n${k}" contenteditable="false">${k}</sup> ${LOREM}`;
          list += j
            ? `<li data-fn="n${k}"><p>Le chemin du taux de profit dépend de la première étape :<br>${eq(big)}</p><p>De sorte que :<br>${eq(big)}</p></li>`
            : `<li data-fn="n${k}"><p>La spécification ${eq(small)} garantit que les marges restent positives tandis que ${eq(small)} décline, ${eq(small)}.</p></li>`;
        }
      }
      body += `<p>${p}</p>`;
    }
    return body + `<div class="ft-footnotes"><ol>${list}</ol></div>`;
  }, [big, small, LOREM]);
  // (Polices déjà chargées, comme dans le logiciel après un premier document : aucune mesure refaite après coup.)
  await load(html);
  await load('<p>Autre document.</p>');
  await load(html);
  const lazy = await v(() => window.FTFormuleVue.lazyLeft());
  const seen = await checkNotes('ouverture');
  assert(seen >= 25 && seen === await v(() => document.querySelectorAll('#editor .ft-footnotes li').length), `${seen} notes vues`);
  ok(`notes avec équations : ${seen} notes, aucune superposée ni sous le bas de sa page (équations encore à dessiner à la fin : ${lazy})`);

  // 2. Citation coupée par une fin de page.
  const qhtml = Array.from({ length: 40 }, (_, i) => (i % 6 === 3
    ? `<blockquote class="ft-callout ft-quote" data-qlook="detachee">${`<p>${LOREM.repeat(4)}</p>`.repeat(3)}</blockquote>`
    : `<p>${LOREM.repeat(3)}</p>`)).join('');
  await load(qhtml);
  const pages = await v(() => window.FTPages._geo().length);
  let cut = 0;
  for (let p = 0; p < pages; p++) {
    await v((p) => window.FTVisibles.scrollToPage(p), p);
    await frames(3);
    const r = await v(() => {
      const out = [];
      for (const q of document.querySelectorAll('#editor > blockquote')) {
        if (q.hasAttribute('data-pm-far')) continue;
        const gaps = [...q.querySelectorAll('.ft-pg-gap')].map((g) => g.getBoundingClientRect()).filter((g) => g.height > 0.5);
        const b = q.getBoundingClientRect();
        const k = document.getElementById('editor').currentCSSZoom || 1;
        // Bandes visibles de la citation (clip-path : rectangles « M x y H x V y H x Z »).
        const bands = [...(q.style.clipPath || '').matchAll(/M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*H\s*(-?[\d.]+)\s*V\s*(-?[\d.]+)/g)].map((m) => [b.top + +m[2] * k, b.top + +m[4] * k]);
        out.push({ gaps: gaps.map((g) => [g.top, g.bottom]), bands, text: q.textContent.length });
      }
      return out;
    });
    for (const q of r) {
      if (!q.gaps.length) { assert.strictEqual(q.bands.length, 0, 'citation entière : pas de découpe'); continue; }
      cut++;
      assert.strictEqual(q.bands.length, q.gaps.length + 1, 'une bande de plus que de coupures');
      // Aucune bande visible ne recouvre l'intercalaire (bas de page, espace entre les pages, haut de page).
      for (const [t, b] of q.gaps) for (const [bt, bb] of q.bands) assert(bb <= t + 1.5 || bt >= b - 1.5, `bande ${Math.round(bt)}–${Math.round(bb)} sur la coupure ${Math.round(t)}–${Math.round(b)}`);
    }
  }
  assert(cut >= 2, `${cut} citations coupées vues`);
  ok(`citations coupées par une page : ${cut} vues, filet arrêté au bas de la page et repris en haut de la suivante`);
};
