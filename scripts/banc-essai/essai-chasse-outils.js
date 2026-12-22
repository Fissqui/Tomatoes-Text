// Chasse aux défauts des outils de texte : un robot sélectionne au hasard dans de petits documents tirés au
// hasard (titres, listes, citations, encadrés, tableaux, code, cases à cocher), puis clique un bouton de mise
// en forme, coupe, copie, colle, tape ou annule. Après chaque action :
// - aucune erreur, document valide, texte affiché identique à celui du document ;
// - ce qui est enregistré se rouvre à l'identique ;
// - à la fin, tout annuler rend le document de départ et tout rétablir rend le document final.
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-chasse-outils.js
// Réglages : CHASSE_N=<suites> (15), CHASSE_GRAINE=<nombre> (1), CHASSE_ACTIONS=<actions par suite> (10).
module.exports = async ({ page }) => {
  let seed = +(process.env.CHASSE_GRAINE || 1);
  const suites = +(process.env.CHASSE_N || 15);
  const acts = +(process.env.CHASSE_ACTIONS || 10);
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.evaluate(() => {
    window.FTLayout.setCapitalize(false);
  });
  const P = (t) => `<p>${t}</p>`;
  const L = 'Le jardin public ouvre chaque matin à huit heures, et les visiteurs passent entre les allées.';
  const doc = () => {
    const pool = [
      P(L),
      P('Un texte <b>gras</b> et <i>penché</i>, <u>souligné</u>.'),
      '<h2>Partie du texte</h2>',
      '<h3>Sous-partie</h3>',
      P(''),
      '<ul><li>un</li><li>deux<ul><li>deux bis</li></ul></li><li>trois</li></ul>',
      '<ol><li>premier</li><li>second</li></ol>',
      '<blockquote><p>Une citation du jardin.</p><p>Deuxième ligne.</p></blockquote>',
      '<blockquote class="ft-callout"><p>Un encadré du jardin.</p></blockquote>',
      '<table><tbody><tr><td>a un</td><td>b un</td></tr><tr><td>a deux</td><td>b deux</td></tr></tbody></table>',
      '<pre class="ft-code"><code>let a = 1;\nlet b = 2;</code></pre>',
      '<p style="text-align: center">Ligne centrée.</p>',
      '<ul class="ft-check"><li>à faire</li><li data-checked="1">fait</li></ul>',
      P(L + ' ' + L)
    ];
    let h = '<h1 class="ft-title">Le jardin</h1>';
    const n = 5 + Math.floor(rnd() * 8);
    for (let i = 0; i < n; i++) h += pick(pool);
    return h + P('Fin du texte.');
  };
  const BUT = [
    'bold',
    'italic',
    'underline',
    'strike',
    'smallcaps',
    'align-center',
    'align-justify',
    'align-left',
    'align-right',
    'bullets',
    'check',
    'indent',
    'quote',
    'callout',
    'code',
    'note',
    'endnote',
    'lettrine',
    'highlight',
    'color',
    'toc',
    'lof',
    'undo',
    'redo',
    'median',
    'quotes',
    'track'
  ];
  const check = () =>
    page.evaluate(() => {
      const out = [];
      const v = window.FTMoteur.view;
      const d = v.state.doc;
      try {
        d.check();
      } catch (e) {
        out.push('document invalide : ' + e.message.slice(0, 200));
      }
      // Aller-retour : ce qui est enregistré se rouvre à l'identique.
      try {
        const F = window.FTSchema;
        const html = F.serialize(d);
        const back = window.PM.model.DOMParser.fromSchema(window.FTMoteur.schema).parse(F.prepare(html), { preserveWhitespace: true });
        const c = F.canonical(html);
        const c2 = F.canonical(F.serialize(back));
        if (c !== c2) {
          let i = 0;
          while (c[i] === c2[i]) i++;
          out.push('aller-retour différent : ' + c.slice(Math.max(0, i - 80), i + 80) + ' ≠ ' + c2.slice(Math.max(0, i - 80), i + 80));
        }
      } catch (e) {
        out.push('aller-retour : ' + e.stack.slice(0, 300));
      }
      const a = document.activeElement;
      const open = [...document.querySelectorAll('dialog[open]')].map((x) => x.id);
      // Le texte affiché est celui du document.
      const s = v.state.selection;
      if (s.from < 0 || s.to > d.content.size) out.push('sélection hors du document');
      let dt = '';
      d.descendants((n) => {
        if (n.isText) dt += n.text;
      });
      let vt = '';
      const walk = (desc) => {
        if (desc.node && desc.node.isText) {
          vt += desc.nodeDOM ? desc.nodeDOM.nodeValue || '' : '';
          return;
        }
        for (const c of desc.children) walk(c);
      };
      walk(v.docView);
      if (vt !== dt) {
        let i = 0;
        while (vt[i] === dt[i]) i++;
        out.push('texte affiché différent : « ' + vt.slice(Math.max(0, i - 20), i + 30) + ' » ≠ « ' + dt.slice(Math.max(0, i - 20), i + 30) + ' »');
      }
      return { out, open, focus: a && (a.id || a.tagName) };
    });
  let bad = 0;
  for (let s = 0; s < suites; s++) {
    const html = doc();
    const adv = rnd() < 0.5;
    const log = [];
    await page.evaluate(
      ([h, m]) => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        window.FTEditor.load({ content: { html: h }, settings: { mode: m } });
        document.getElementById('page').hidden = false;
        window.FTMoteur.view.focus();
      },
      [html, adv ? 'avance' : 'note']
    );
    await page.waitForTimeout(250);
    const start = await page.evaluate(() => window.FTMoteur.view.state.doc.toString() + '');
    const say = (list, what) => {
      bad++;
      console.log(
        `  DÉFAUT ${bad} graine ${process.env.CHASSE_GRAINE || 1} suite ${s} [${adv ? 'avancé' : 'note'} | ${log.join(' | ')}]\n      ${what} : ${list.join('\n      ')}`
      );
    };
    let broken = false;
    for (let a = 0; a < acts && !broken; a++) {
      const r = rnd();
      if (r < 0.75) {
        // Sélection au hasard dans le texte.
        const [f, w] = [rnd(), rnd()];
        const got = await page.evaluate(
          ([f, w]) => {
            const v = window.FTMoteur.view;
            const S = window.PM.state.TextSelection;
            const n = v.state.doc.content.size;
            const a = S.near(v.state.doc.resolve(Math.floor(f * n)));
            const len = w < 0.4 ? 0 : w < 0.7 ? Math.floor((w - 0.4) * 60) : Math.floor((w - 0.7) * n);
            const b = S.near(v.state.doc.resolve(Math.min(n, a.from + len)), -1);
            v.dispatch(v.state.tr.setSelection(S.between(v.state.doc.resolve(a.from), v.state.doc.resolve(Math.max(a.from, b.head)))));
            v.focus();
            return [v.state.selection.from, v.state.selection.to];
          },
          [f, w]
        );
        log.push(`sél ${got}`);
      }
      const q = rnd();
      if (q < 0.5) {
        const b = pick(BUT);
        log.push(b);
        await page.evaluate((b) => {
          const e = document.querySelector(`button[data-tb="${b}"], [data-tb="${b}"] button, #${b}-btn`);
          if (e) {
            e.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            e.click();
          }
        }, b);
      } else if (q < 0.62) {
        const k = pick(['Control+Alt+1', 'Control+Alt+2', 'Control+Alt+0', 'Control+b', 'Shift+F3', 'Control+Shift+K', 'Tab', 'Shift+Tab']);
        log.push(k);
        await page.keyboard.press(k);
      } else if (q < 0.74) {
        const k = pick(['x', 'c', 'v', 'v']);
        log.push('Ctrl+' + k);
        await page.evaluate((k) => {
          const v = window.FTMoteur.view;
          const type = { x: 'cut', c: 'copy', v: 'paste' }[k];
          if (k !== 'v') window.__dt = new DataTransfer();
          const e = new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: window.__dt || new DataTransfer() });
          v.dom.dispatchEvent(e);
        }, k);
      } else if (q < 0.86) {
        const k = pick(['Enter', 'Backspace', 'Delete', 'Enter', 'Shift+Enter', 'Control+Backspace', 'Control+a']);
        log.push(k);
        await page.keyboard.press(k);
      } else if (q < 0.93) {
        log.push('type');
        await page.keyboard.type(pick(['abc ', '- ', 'mot^', '> ', '# ', '1. ', '[] ']));
      } else {
        const k = pick(['Control+z', 'Control+z', 'Control+y']);
        log.push(k);
        await page.keyboard.press(k);
      }
      await page.waitForTimeout(40);
      const c = await check();
      if (errors.length) {
        say(errors.splice(0).slice(0, 2), 'erreur');
        broken = true;
      }
      if (c.out.length) {
        say(c.out, 'document');
        broken = true;
      }
      if (c.open.length) {
        log.push('dialogue ' + c.open);
        await page.keyboard.press('Escape');
        await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      }
      await page.evaluate(() => {
        if (!window.FTMoteur.view.hasFocus()) window.FTMoteur.view.focus();
      });
    }
    if (broken) continue;
    // Annuler jusqu'au bout, puis rétablir.
    const r = await page.evaluate(() => {
      const M = window.FTMoteur;
      const v = M.view;
      const H = window.PM.history;
      const end = v.state.doc;
      let n = 0;
      while (n < 400 && H.undo(v.state, (tr) => v.dispatch(tr))) n++;
      const first = v.state.doc.toString();
      let m = 0;
      while (m < n && H.redo(v.state, (tr) => v.dispatch(tr))) m++;
      const last = v.state.doc;
      const same = last.eq(end);
      let at = '';
      if (!same) {
        const p = last.content.findDiffStart(end.content);
        at =
          p === null
            ? 'attributs'
            : JSON.stringify(last.resolve(Math.min(p, last.content.size)).parent.toString().slice(0, 120)) +
              ' ≠ ' +
              JSON.stringify(end.resolve(Math.min(p, end.content.size)).parent.toString().slice(0, 120));
      }
      return { n, m, first, same, at };
    });
    if (r.first !== start) {
      let i = 0;
      while (r.first[i] === start[i]) i++;
      say(
        [`${r.first.slice(Math.max(0, i - 60), i + 90)}\n      ≠ ${start.slice(Math.max(0, i - 60), i + 90)}`],
        `annuler (${r.n} fois) ne rend pas le départ`
      );
    } else if (!r.same) say([r.at], `rétablir (${r.m}) ne rend pas la fin`);
    if (errors.length) say(errors.splice(0).slice(0, 2), 'erreur');
  }
  if (bad) throw new Error(`${bad} défaut(s) en ${suites} suites`);
  console.log(`  OK  ${suites} suites sans défaut`);
};
