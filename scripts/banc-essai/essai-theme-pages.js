// Thème du document changé (version 2.5.28) : en mode avancé, les pages sont refaites avec la police, la
// taille et l'interligne du nouveau thème ; le texte de chaque page reste dans sa zone de texte (ni sur les
// marges, l'en-tête ou le pied de page) et au-dessus de ses notes, avant et après une modification du texte.
// 2.6.2 : texte devenu plus haut que sa mesure sans que rien ne le signale (style changé hors du thème) :
// le texte d'avant une coupure ne passe pas sur la marge du bas ni sur le pied de page ; la page est refaite.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-theme-pages.js
const assert = require('assert');

const LOREM = 'Le texte courant avance sur la page et la remplit de lignes successives pour que le découpage ait du travail à faire. ';

function doc(n) {
  let body = '';
  let notes = '';
  let k = 0;
  for (let i = 0; i < n; i++) {
    let p = LOREM.repeat(3);
    if (i % 3 === 0) {
      k++;
      p += `Appel<sup class="ft-fn-ref" data-fn="n${k}" contenteditable="false">${k}</sup> suite. `;
      notes += `<li data-fn="n${k}">Note ${k}. ${'Explication de la note. '.repeat(i % 2 ? 12 : 4)}</li>`;
    }
    // (Titres longs, sur deux lignes avec les grandes polices ; une image légendée de temps en temps.)
    if (i % 10 === 0) body += `<h2>Partie ${i / 10 + 1} : vers une théorie classique du niveau des prix dans le système monétaire moderne</h2>`;
    if (i % 10 === 6) body += '<p><span class="ft-image" contenteditable="false" data-caption="bas" style="width: 60%; --mx: 20%;"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="aspect-ratio: 5/3" alt=""><span class="ft-caption">Figure ' + i + '. Indices des prix de gros américains de l’once d’or et du prix de l’or en dollars américains</span></span></p>';
    body += `<p>${p}</p>`;
  }
  return body + `<div class="ft-footnotes"><ol>${notes}</ol></div>`;
}

module.exports = async ({ page }) => {
  const ok = (m) => console.log('  OK  ' + m);
  const v = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n = 2) => v((n) => new Promise((r) => { const f = (k) => (k ? requestAnimationFrame(() => f(k - 1)) : setTimeout(r, 0)); f(n); }), n);
  await v(() => { window.FTLayout.setCapitalize(false); });
  await v((h) => {
    window.FTEditor.load({ content: { html: h }, settings: { mode: 'avance' } });
    document.getElementById('page').hidden = false;
    window.FTNotes.sync();
  }, doc(60));
  await frames(8);
  // En-tête et pied de page : la zone de texte de chaque page commence et finit plus loin des bords.
  await v(() => window.FTPages.applyLayout({ header: 'En-tête du document', footer: 'Pied de page du document' }));
  await frames(8);

  // Bas du texte de chaque page (hors notes) et haut des notes de chaque page ; recouvrements.
  const overlaps = () => v(() => {
    const pg = document.getElementById('page');
    const k = pg.currentCSSZoom || 1;
    const top = pg.getBoundingClientRect().top;
    const geo = window.FTPages._geo();
    const y = (c) => (c - top) / k;
    const pageAt = (t) => geo.findIndex((g) => t >= g.top && t < g.top + g.h);
    const text = {};
    const notes = {};
    const bad = [];
    const w = document.createTreeWalker(document.getElementById('editor'), NodeFilter.SHOW_TEXT);
    const rg = document.createRange();
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      if (!t.data.trim() || t.parentElement.closest('[data-pm-far], .ft-footnotes')) continue;
      rg.selectNodeContents(t);
      for (const rc of rg.getClientRects()) {
        if (!rc.height) continue;
        const p = pageAt(y(rc.top));
        text[p] = Math.max(text[p] || 0, y(rc.bottom));
        // (Texte sous le bas de la zone de texte de sa page.)
        if (p >= 0 && y(rc.bottom) > geo[p].cb + 2) bad.push(`page ${p + 1} : texte sur la marge du bas (${Math.round(y(rc.bottom))} > ${Math.round(geo[p].cb)})`);
        if (p >= 0 && y(rc.top) < geo[p].ct - 2) bad.push(`page ${p + 1} : texte sur la marge du haut (${Math.round(y(rc.top))} < ${Math.round(geo[p].ct)})`);
      }
    }
    const boxes = [];
    for (const el of document.querySelectorAll('#editor .ft-footnotes :is(li[data-pm-n], .pm-fn-cont)')) {
      const r = el.getBoundingClientRect();
      if (!r.height || getComputedStyle(el).display === 'none') continue;
      const p = pageAt(y(r.top));
      notes[p] = Math.min(notes[p] ?? Infinity, y(r.top));
      // (Partie visible d'une note coupée : jusqu'au bas de sa découpe.)
      const clip = /inset\([^ ]+ [^ ]+ ([\d.]+)px/.exec(el.style.clipPath || '');
      boxes.push({ p, n: el.dataset.pmN || 'suite', top: y(r.top), bottom: y(r.bottom) - (clip ? +clip[1] : 0) });
    }
    // Notes d'une même page : l'une sous l'autre, sans se chevaucher ; la dernière dans la zone de texte.
    for (const a of boxes) {
      for (const b of boxes) if (a !== b && a.p === b.p && a.top < b.top && a.bottom > b.top + 2) bad.push(`page ${a.p + 1} : note ${a.n} sur la note ${b.n} (${Math.round(a.bottom)} > ${Math.round(b.top)})`);
      if (a.p >= 0 && a.bottom > geo[a.p].cb + 2) bad.push(`page ${a.p + 1} : note ${a.n} sur la marge du bas (${Math.round(a.bottom)} > ${Math.round(geo[a.p].cb)})`);
    }
    for (const [p, t] of Object.entries(notes)) if (text[p] > t - 4) bad.push(`page ${+p + 1} : texte sous ses notes (${Math.round(text[p])} > ${Math.round(t)})`);
    return { bad, pages: geo.length };
  });
  const allPages = async (what) => {
    const n = (await overlaps()).pages;
    const bad = [];
    for (let p = 0; p < n; p++) {
      await v((p) => window.FTVisibles.scrollToPage(p), p);
      await frames(3);
      bad.push(...(await overlaps()).bad);
    }
    assert.deepStrictEqual([...new Set(bad)], [], what);
    return n;
  };

  const n0 = await allPages('thème de départ');
  ok(`thème de départ, en-tête et pied de page : ${n0} pages, texte dans sa zone et au-dessus des notes`);

  // Thèmes prêts aux polices, tailles et interlignes différents : chacun posé à son tour.
  const themes = await v(() => window.FTTheme.builtins().map((t) => ({ id: t.id, size: t.text.size, line: t.text.line, font: t.text.font })));
  // (Retour à un thème déjà posé : ses polices sont chargées, les marges restent les mêmes.)
  const order = ['academique', 'elegant', 'academique', 'carmin', 'elegant'].map((id) => themes.find((t) => t.id === id));
  for (const t of order) {
    await v((id) => window.FTTheme.apply(window.FTTheme.builtins().find((x) => x.id === id)), t.id);
    await frames(8);
    const n = await allPages(`thème ${t.id}`);
    ok(`thème « ${t.id} » (${t.font}, ${t.size} pt, interligne ${t.line}) : ${n} pages, texte au-dessus des notes`);
    // Texte modifié en haut du document : les pages suivantes se refont.
    await v(() => window.FTVisibles.scrollToPage(0));
    await frames(3);
    await page.click('#editor p');
    await page.keyboard.type(' Ajout après le changement de thème. '.repeat(6));
    await frames(6);
    const n2 = await allPages(`thème ${t.id}, texte modifié`);
    ok(`thème « ${t.id} », texte modifié : ${n2} pages, texte au-dessus des notes`);
  }

  // Même thème, texte agrandi (police déjà chargée, mêmes marges) : les pages s'allongent.
  await v(() => {
    const t = window.FTTheme.get();
    t.text.size = Math.round(t.text.size * 1.4);
    t.text.line = 1.8;
    window.FTTheme.apply(t);
  });
  await frames(8);
  const n4 = await allPages('texte agrandi');
  ok(`même thème, texte agrandi : ${n4} pages, texte dans sa zone et au-dessus des notes`);
  await page.click('#editor p');
  await page.keyboard.type(' Ajout après le changement de taille. '.repeat(6));
  await frames(6);
  await allPages('texte agrandi puis modifié');
  ok('texte agrandi puis modifié : texte dans sa zone et au-dessus des notes');

  // Réglage du thème changé (styles des titres, fenêtre « Styles du document ») : titres agrandis.
  await v(() => {
    const t = window.FTTheme.part('titres');
    for (const h of t.headings) h.size = Math.round((h.size || 14) * 1.6);
    window.FTTheme.setPart('titres', t);
  });
  await frames(8);
  const n3 = await allPages('titres agrandis');
  ok(`titres agrandis par les styles du document : ${n3} pages, texte au-dessus des notes`);

  // Texte agrandi sans prévenir le découpage (feuille de style ajoutée) : à l'affichage de chaque page, le
  // texte d'avant une coupure qui dépasse sa place fait remesurer son bloc ; rien sur la marge du bas.
  await v(() => {
    const st = document.createElement('style');
    st.id = 'essai-agrandi';
    st.textContent = '#editor p { line-height: 2.3 !important; }';
    document.head.append(st);
  });
  await frames(4);
  const n5 = await allPages('texte agrandi hors du thème');
  await v(() => document.getElementById('essai-agrandi').remove());
  ok(`texte agrandi hors du thème : ${n5} pages, rien sur la marge du bas ni sur les notes`);
};
