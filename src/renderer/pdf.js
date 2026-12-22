// Export PDF : le texte du document (contenu, notes) est remis en page par Chromium dans une
// fenêtre cachée, au format et aux marges du document, avec les numéros de page, l'en-tête et le pied
// de page des réglages des pages. La page elle-même est préparée ici ; main.js en fait le PDF, après la
// composition des paragraphes dans la page cachée (composition.js : coupure des mots, justification).
(function () {
  let editor = document.getElementById('editor');

  const NUMBER_TEXT = {
    page: 'Page <span class="pageNumber"></span>',
    'page-sur': 'Page <span class="pageNumber"></span> sur <span class="totalPages"></span>',
    sur: '<span class="pageNumber"></span> / <span class="totalPages"></span>',
    tirets: '- <span class="pageNumber"></span> -',
    p: 'p. <span class="pageNumber"></span>'
  };

  // Styles ajoutés par le logiciel (titres, tirets, thème…) : repris tels quels.
  const liveStyles = () => [...document.querySelectorAll('head style')].map((s) => s.textContent).join('\n');

  // En-tête ou pied de page de Chromium : un petit HTML à styles en ligne.
  function band(html, numbers, top, m) {
    const c = numbers;
    const align = c && c.on ? c.pos.split('-')[1] : null;
    const num = c && c.on && c.pos.startsWith(top ? 'haut' : 'bas')
      ? `<div style="text-align:${{ gauche: 'left', centre: 'center', droite: 'right' }[align]};${c.font ? `font-family:'${c.font}';` : ''}${c.color ? `color:${c.color};` : ''}${c.bold ? 'font-weight:700;' : ''}${c.italic ? 'font-style:italic;' : ''}">${NUMBER_TEXT[c.format] || '<span class="pageNumber"></span>'}</div>`
      : '';
    const text = html ? `<div>${html}</div>` : '';
    return `<div style="width:100%;font-size:${c && c.size ? c.size : 9}pt;font-family:Georgia,serif;color:#444;padding:0 ${m.right}mm 0 ${m.left}mm;box-sizing:border-box;">${top ? text + num : num + text}</div>`;
  }

  // Espaces en tête d'un paragraphe ou à la suite : gardées comme à l'écran (une page HTML ordinaire les réduit
  // à une seule, ou les ôte).
  function keepSpaces(box) {
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let block = null;
    let space = true; // le texte d'avant finit par une espace, ou rien avant
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement.closest('p, h1, h2, h3, h4, h5, h6, li, td, th');
      if (!p || !n.data || n.parentElement.closest('.ft-math, pre, svg') || (!n.data.trim() && !/^[PH]/.test(p.tagName))) continue;
      if (p !== block) { block = p; space = true; }
      let s = n.data.replace(/ {2,}/g, (m) => '\u00a0'.repeat(m.length - 1) + ' ');
      if (space && s[0] === ' ') s = '\u00a0' + s.slice(1);
      space = s.endsWith(' ');
      if (s !== n.data) n.data = s;
    }
  }

  // Contenu du document pour l'impression : sans les numéros de page du plan (Chromium refait les pages
  // à sa façon ; keepPages : l'export livre les récrit), sans marques du moteur. cls : classes du
  // document, sans celles de l'affichage.
  function content({ keepPages = false } = {}) {
    const box = document.createElement('div');
    box.innerHTML = window.FTEditor.getHtml();
    if (!keepPages) box.querySelectorAll('.ft-toc-page, .ft-lof-page').forEach((e) => e.remove());
    box.querySelectorAll('[contenteditable]').forEach((e) => e.removeAttribute('contenteditable'));
    keepSpaces(box);
    // Équation enregistrée sans son dessin (import, texte repris d'un autre logiciel) : dessinée comme à l'écran.
    if (window.FTFormules) box.querySelectorAll('.ft-math[data-latex]').forEach((el) => { if (!el.querySelector('.ML__latex')) window.FTFormules.drawInto(el); });
    // Paragraphe qui ne contient qu'un objet hors de ses lignes : il garde sa ligne vide, comme à l'écran.
    const off = '[data-wrap="gauche"], [data-wrap="droite"], [data-wrap="devant"], [data-wrap="derriere"]';
    box.querySelectorAll('p, h1, h2, h3, h4, h5, h6').forEach((p) => {
      if (p.firstElementChild && [...p.childNodes].every((c) => (c.nodeType === Node.ELEMENT_NODE ? c.matches(off) : !c.data.trim()))) p.append(document.createElement('br'));
    });
    // Blocs de code : leurs couleurs (refaites à l'affichage, jamais enregistrées).
    if (window.FTCode) window.FTCode.colorize(box);
    // En-tête répété : la première ligne passe dans un <thead>, que Chromium répète sur chaque page. Une
    // ligne cachée la remplace en tête du corps, pour que la deuxième ligne garde son style (bandes comprises).
    box.querySelectorAll('table.ft-table[data-header][data-repeat]').forEach((t) => {
      const body = t.tBodies[0];
      if (!body || body.rows.length < 2) return;
      t.createTHead().append(body.rows[0]);
      const pad = document.createElement('tr');
      pad.style.display = 'none';
      body.prepend(pad);
    });
    // (Sans les classes de l'affichage : moteur, double page, objet sélectionné.)
    const cls = editor.className.replace(/\b(object-selected|ProseMirror\S*|pm-\S+)/g, '').replace(/\s+/g, ' ').trim();
    return { box, cls };
  }

  // Langue de chaque paragraphe (document en plusieurs langues) : attribut lang, pour la coupure des mots.
  async function markLanguages(box) {
    const L = window.FTLang;
    if (!L || L.get().length < 2) return;
    const blocks = [...box.querySelectorAll('p, li, blockquote, td, th, dd, dt')].filter((b) => !b.closest('[lang]') && b.textContent.trim());
    try {
      const segs = await L.segment(blocks.map((block) => ({ block, text: block.textContent, fixed: null })));
      blocks.forEach((b, i) => {
        const s = segs[i];
        if (!s || !s.length) return;
        // (Langue du plus long passage du paragraphe.)
        const main = s.reduce((x, y) => (y.end - y.start > x.end - x.start ? y : x));
        if (main.lang && main.lang !== L.principal()) b.setAttribute('lang', L.TAG[main.lang] || main.lang);
      });
    } catch { /* langue principale */ }
  }

  // Scripts de la composition (coupure des mots, justification), pour les langues du document.
  const CESURE = ['fr', 'en', 'de', 'es', 'it', 'pt'];
  function composeScripts() {
    const langs = window.FTLang ? window.FTLang.get() : ['fr'];
    return CESURE.filter((c) => langs.includes(c)).map((c) => `<script src="vendor/cesure/cesure-${c}.js"></script>`).join('') +
      '<script src="cesure.js"></script><script src="composition.js"></script>';
  }
  // Scripts des pages et de leurs notes (notes-pied.js), posées après la composition.
  const NOTES_SCRIPTS = '<script src="moteur/decoupage.js"></script><script src="notes-pied.js"></script>';
  const hasFootnotes = (box) => !!box.querySelector(':scope > .ft-footnotes li[data-fn]');
  // Un objet a du texte à côté de lui.
  const hasSide = (box) => !!box.querySelector('[data-wrap="gauche"], [data-wrap="droite"]');
  const docLang = () => (window.FTLang ? window.FTLang.TAG[window.FTLang.principal()] || 'fr' : 'fr');

  // Page HTML complète : styles du logiciel et du document, puis css propre à l'export.
  function pageHtml({ box, cls, css, head = '', scripts = '' }) {
    // (Équations : leur dessin, fractions et exposants, tient aux styles et aux polices de MathLive.)
    const maths = box.querySelector('.ft-math') ? '<link rel="stylesheet" href="vendor/mathlive/mathlive-fonts.css"><link rel="stylesheet" href="vendor/mathlive/mathlive-static.css">' : '';
    const page = `<!doctype html><html lang="${docLang()}" data-theme="light"><head><meta charset="utf-8">
<base href="${location.href.replace(/[^/]*$/, '')}">
<link rel="stylesheet" href="fonts/fonts-impression.css"><link rel="stylesheet" href="fonts/maths-impression.css">${maths}<link rel="stylesheet" href="styles.css">
<style>${liveStyles()}</style>
<style>${css}</style>${head}<script src="moteur/cote.js"></script>${scripts}</head>
<body><div class="ft-print"><div id="editor" class="${cls}"></div></div></body></html>`;
    // Le contenu entre par le DOM (pas de texte collé dans le HTML).
    const doc = new DOMParser().parseFromString(page, 'text/html');
    doc.getElementById('editor').innerHTML = box.innerHTML;
    return '<!doctype html>' + doc.documentElement.outerHTML;
  }

  // Styles communs aux exports imprimés.
  const PRINT_CSS = `
  html, body { background: #ffffff !important; margin: 0; padding: 0; height: auto !important; min-height: 0 !important; overflow: visible !important; display: block !important; }
  body { color: #1f1f1f; }
  #editor { min-height: 0; color: #1f1f1f; }
  #editor .ft-toc { break-inside: avoid; }
  #editor p.ft-legend { break-after: avoid; }
  #editor span.ft-xref { color: inherit; border-bottom: 0; }
  #editor .ft-index-entry.absent { opacity: 1; }
  #editor .ft-index-letter { break-after: avoid; }
  #editor .ft-caption:empty::before, #editor p.ft-legend::after { content: none !important; }
  #editor .ft-caption[data-cap]:empty::before { content: attr(data-cap) !important; }
  #editor h1, #editor h2, #editor h3, #editor h4, #editor h5 { break-after: avoid; }
  #editor table, #editor .ft-image, #editor .ft-callout { break-inside: avoid; }
  #editor .ft-pg-gap { display: none !important; }
  #editor .ft-cover .ft-cover-field:empty { display: none; }
  #editor .ft-cover .ft-cover-field { outline: none !important; }
`;

  // Place (mm, 2 px) que notes-pied.js laisse au bas de chaque page pour les arrondis de Chromium : prise sur la
  // marge du bas, la zone de texte garde la hauteur de l'écran.
  const SAFE = 2 * 25.4 / 96;

  // opts.typo : coupure des mots et justification par paragraphe entier (composition.js).
  async function build(opts = {}) {
    const info = window.FTPages.exportInfo();
    info.cleanup();
    const c = info.cfg;
    const custom = info.mode === 'avance' || c.custom;
    const [w, h] = custom ? info.size(info.mode === 'avance' ? c.orient : 'portrait') : [210, 297];
    const m = custom ? { ...c.margins, ...(info.mode === 'avance' ? info.zone() : null) } : { top: 25, bottom: 25, left: 25, right: 25 };
    // Pages tournées (paysage dans un document en portrait, ou l'inverse).
    const turned = info.pages.flatMap((p, i) => (p.orient !== c.orient ? [i] : []));
    const { box, cls } = content();
    if (window.FTDiagram) await window.FTDiagram.fontifyAll(box);
    // (Pages tournées : coupures de l'écran gardées telles quelles, sinon un tableau large quitterait la sienne.)
    const typo = opts.typo !== false && !turned.length;
    if (typo) await markLanguages(box);
    // Interface avancée : pages coupées comme à l'écran, chaque note de bas de page au pied de la sienne
    // (notes-pied.js). Interface note : quand un objet a du texte à côté de lui.
    const laid = info.mode === 'avance' || hasSide(box);
    const css = PRINT_CSS + `
  .ft-print { --pg-ml: ${m.left}mm; --pg-mr: ${m.right}mm; --pg-shift: ${((w - h) / 2 * 96 / 25.4).toFixed(3)}px;${info.mode === 'avance' ? ` --pg-zone: ${(h - m.top - m.bottom).toFixed(3)}mm; --pg-zone-t: ${(w - m.top - m.bottom).toFixed(3)}mm;` : ''} }
${turned.length ? `  @page { size: ${w}mm ${h}mm; }\n  @page ft-tournee { size: ${h}mm ${w}mm; }\n` : ''}  #editor .ft-cover { aspect-ratio: auto !important; height: ${(h - m.top - m.bottom - 1).toFixed(1)}mm !important; margin: 0 !important; break-after: page; }
  html.ft-cover-bleed #editor .ft-cover { height: ${(h - 0.5).toFixed(1)}mm !important; }
${info.mode === 'avance' ? '' : '  #editor .ft-cover { display: none !important; }\n'}${info.mode === 'avance' && c.keep ? '  #editor > [data-pg-start] { break-before: page; }\n' : ''}${info.mode === 'avance' && c.chapters ? `  #editor > :is(h1${c.chapters > 1 ? ', h2' : ''}):not(.ft-title) { break-before: page; }\n` : ''}${typo || laid ? `  .ft-print { width: ${(w - m.left - m.right).toFixed(2)}mm; }\n  html.ft-cover-bleed .ft-print { width: auto; }\n` : ''}`;
    // Tableau qui déborde sur les marges : Chromium n'imprime rien hors de la zone de texte ; les marges de
    // gauche et de droite de l'impression passent à 5 mm et le texte reprend sa place par un retrait.
    // (Même chose pour une zone de texte posée dans une marge, moteur/zones-texte.js.)
    const er = editor.getBoundingClientRect();
    const boxOut = [...editor.querySelectorAll(':scope > blockquote.ft-textbox:is([data-wrap="devant"], [data-wrap="derriere"])')]
      .some((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.left < er.left - 1 || r.right > er.right + 1); });
    const wide = (boxOut || !!box.querySelector(':scope > table.ft-table[data-deborde]:not([data-wrap="devant"]):not([data-wrap="derriere"])')) && !editor.hasAttribute('data-cols');
    const pm = wide ? { ...m, left: Math.min(m.left, 5), right: Math.min(m.right, 5) } : m;
    const wideCss = wide ? `  .ft-print { box-sizing: content-box; padding: 0 ${m.right - pm.right}mm 0 ${m.left - pm.left}mm; }\n  html.ft-cover-bleed .ft-print { padding: 0; }\n` : '';
    const html = pageHtml({ box, cls, css: css + wideCss, scripts: (typo ? composeScripts() : '') + (laid ? NOTES_SCRIPTS : '') });
    const header = c.header.on && c.header.html ? c.header.html : '';
    const footer = c.footer.on && c.footer.html ? c.footer.html : '';
    return {
      html,
      page: { width: w, height: h, margins: laid ? { ...pm, bottom: pm.bottom - SAFE } : pm, turned: turned.length > 0 },
      header: band(header, c.numbers, true, m),
      footer: band(footer, c.numbers, false, m),
      firstDifferent: !!c.firstDifferent,
      // Page de titre en tête (mode avancé) : la première page est imprimée sans marges, à fond perdu.
      cover: info.mode === 'avance' && !!box.firstElementChild && box.firstElementChild.classList.contains('ft-cover'),
      // Composition dans la page cachée, avant l'impression (pages coupées comme à l'écran : mêmes nombres de lignes).
      compose: typo ? { lang: docLang(), sameLines: info.mode === 'avance' } : null,
      // Pages : hauteur de la zone de texte (mm), règles des pages, notes au pied des pages ou à la fin.
      notes: laid ? { height: h - m.top - m.bottom + SAFE, turned, turnedHeight: w - m.top - m.bottom + SAFE, keep: info.mode === 'avance' && !!c.keep, chapters: info.mode === 'avance' ? c.chapters || 0 : 0, foot: info.mode === 'avance' } : null
    };
  }

  window.FTPdf = {
    build,
    // Pour l'export livre (livre.js) et l'EPUB (epub.js).
    content,
    markLanguages,
    composeScripts,
    NOTES_SCRIPTS,
    hasFootnotes,
    hasSide,
    pageHtml,
    docLang,
    PRINT_CSS,
    // Moteur 2.0 : la zone d'écriture du nouveau moteur.
    useEngine(mount) { editor = mount; }
  };
})();
