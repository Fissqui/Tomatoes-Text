// Second jeu d'icônes des thèmes modernes, « Biseau » : contours francs de 1,8 à un angle coupé, barres pleines
// taillées en oblique comme la barre du logo, une pièce pleine de la couleur d'accent par dessin. Grille de 20.
// S'ajoute à FTModerneIcones.JEUX ; le choix entre les deux jeux est dans Thème du logiciel (moderne.js).
// Classes : f plein à l'encre, fa plein à l'accent, a trait à l'accent, k trait épais, p et m (ajout, retrait).
(function () {
  const icones = window.FTModerneIcones;
  if (!icones) return;

  const r = (n) => Math.round(n * 100) / 100;
  const trait = (d) => `<path d="${d}"/>`;
  const plein = (d) => `<path class="f" d="${d}"/>`;
  const accent = (d) => `<path class="fa" d="${d}"/>`;
  const fil = (d) => `<path class="a k" d="${d}"/>`;
  // Barre : bout droit coupé en oblique ; lame : les deux bouts.
  const b = (x, y, w, h = 2) => `M${x} ${y}h${w}l${r(-0.36 * h)} ${h}H${x}z`;
  const l = (x, y, w, h = 2) => `M${r(x + 0.36 * h)} ${y}H${r(x + w)}l${r(-0.36 * h)} ${h}H${x}z`;

  const CARTE = trait('M2.9 3.9h14.2v8.6l-3.6 3.6H2.9z');
  const PAGE = trait('M4.9 2.9h6.6l3.6 3.6v10.6H4.9z');
  const LOUPE = '<circle cx="8.3" cy="8.3" r="5.2"/><path class="a kk" d="M12.3 12.3l4.9 4.9"/>';
  const LIVRE = trait('M10 5.7 2.9 3.7v11.1l7.1 2 7.1-2V3.7zM10 5.7v11.1');
  const RACINE = trait('M1.8 11.2h2.4l2.7 5.4L10.6 3.7h7.2');

  const TOOLS = {
    sidebar: trait('M2.7 16.1V3.9h5l1.8 2.5h7.8v6.2l-3.5 3.5z') + accent(l(5.2, 10, 7)),
    navpane: CARTE + plein('M2.9 3.9h4.6v12.2H2.9z') + accent(b(9.6, 7, 5.2, 1.8)) + plein(b(9.6, 10.6, 3.6, 1.8)),
    find: LOUPE,
    undo: plein('M7.6 2.2v8.4L2.2 6.4z') + trait('M7 6.4h5.1a4.8 4.8 0 0 1 0 9.6H6'),
    redo: plein('M12.4 2.2v8.4l5.4-4.2z') + trait('M13 6.4H7.9a4.8 4.8 0 0 0 0 9.6H14'),
    smallcaps: trait('M1.8 16.2 6 4h.7l4.2 12.2M3.4 12h5.9') + '<path class="a" d="M11.6 16.2l2.8-7.6h.4l2.8 7.6M12.7 13.6h3.9"/>',
    highlight: trait('M12.4 2.8l4.8 4.8-5.6 5.6H6.8V8.4zM9.4 5.8l4.8 4.8') + accent(l(2.8, 15.4, 11, 2.4)),
    'align-left': plein(b(3, 3, 14) + b(3, 11, 14) + b(3, 15, 9)) + accent(b(3, 7, 9)),
    'align-center': plein(l(3, 3, 14) + l(3, 11, 14) + l(5.5, 15, 9)) + accent(l(5.5, 7, 9)),
    'align-right': plein(l(3, 3, 14) + l(3, 11, 14) + l(8, 15, 9)) + accent(l(8, 7, 9)),
    'align-justify': plein(b(3, 3, 14) + b(3, 11, 14) + b(3, 15, 14)) + accent(b(3, 7, 14)),
    indent: accent('M3 1.4v5.2L7.2 4z') + plein(b(9.4, 3, 7.6) + b(3, 7.6, 14) + b(3, 11.3, 14) + b(3, 15, 9)),
    bullets: accent(l(2.4, 2.7, 3.8, 2.8) + l(2.4, 8.6, 3.8, 2.8) + l(2.4, 14.5, 3.8, 2.8)) + plein(b(8.4, 3.1, 9) + b(8.4, 9, 9) + b(8.4, 14.9, 9)),
    check: fil('M2.4 5.4l2.3 2.3 4-5.3') + trait('M3.3 12.3h4.6v4.6H3.3z') + plein(b(11, 4.4, 6.6) + b(11, 13.6, 6.6)),
    structure: plein(b(3, 2.7, 14) + b(3, 15.3, 14)) + trait('M3.9 7.6h5.8v4.8H3.9z') + fil('M14.8 6.8v6.4M11.6 10H18'),
    capitalize: trait('M1.8 16.2 6 4h.7l4.2 12.2M3.4 12h5.9') + accent('M15 3.1l3.5 5h-2.4v8.1h-2.2V8.1h-2.4z'),
    comment: trait('M2.9 3.4h14.2v7.3l-3.2 3.2H9.6l-3.5 3.3v-3.3H2.9z') + accent(b(5.8, 6.1, 8, 1.8)) + plein(b(5.8, 9.3, 5, 1.8)),
    track: '<path class="p k" d="M5.6 2.4v6.4M2.4 5.6h6.4"/><path class="m k" d="M11.4 5.6h6.2"/>' + plein(b(3, 11.2, 14) + b(3, 15.2, 9)),
    assist: accent(l(2.4, 3, 7) + l(2.4, 7, 4.4)) + plein('M14.5 2.6l2.9 2.9-8.5 8.5-3.8.9.9-3.8z' + l(9.4, 15.2, 8)),
    table: accent('M2.9 3.9h14.2v3.9H2.9z') + CARTE + '<path class="fin" d="M2.9 7.8h14.2M2.9 11.9h14.2M7.6 7.8v8.3M12.4 7.8v8.3"/>',
    image: CARTE + plein('M3.6 15.4l4.3-6 3.1 4 1.8-1.9 2.3 2-1.9 1.9z') + '<circle class="fa" cx="13.2" cy="7.5" r="1.8"/>',
    textbox: CARTE + accent('M6 6.3h8v2.2h-2.9v5.2H8.9V8.5H6z'),
    diagram: trait('M10 6.6V10M5.3 13v-3h9.4v3') + accent('M6.8 2.4h6.4v4.8H6.8z') + trait('M2.9 13h4.8v4.1H2.9zM12.3 13h4.8v4.1h-4.8z'),
    chart: trait('M2.9 2.4v14.7h14.7') + plein('M5.8 11.4l2.6-1.2v5H5.8zM9.6 8.8l2.6-1.2v7.6H9.6z') + accent('M13.4 4.9L16 3.7v11.5h-2.6z'),
    math: RACINE + fil('M11.6 8.6l5 7M16.6 8.6l-5 7'),
    bio: CARTE + '<circle class="f" cx="7.4" cy="7.8" r="1.9"/>' + plein('M4.2 14.4c.2-2.4 1.4-3.7 3.2-3.7s3 1.3 3.2 3.7z') + accent(b(12, 6.8, 3.4, 1.8) + b(12, 10, 3, 1.8)),
    quote: plein('M2.8 4.2h5.8v5.6l-2.4 5.8H3.4l1.8-5.6H2.8z') + accent('M11.2 4.2H17v5.6l-2.4 5.8h-2.8l1.8-5.6h-2.4z'),
    callout: accent('M2.9 3.9h3.8v12.2H2.9z') + CARTE + plein(b(8.6, 7, 6, 1.8) + b(8.6, 10.8, 4, 1.8)),
    code: trait('M6.4 5 1.9 10l4.5 5M13.6 5l4.5 5-4.5 5') + accent('M11 3.2h2.2L9 16.8H6.8z'),
    lettrine: fil('M2.2 11.6 5.6 3.2h.7l3.4 8.4M3.7 9h4.5') + plein(b(12, 3, 5.6) + b(12, 6.8, 5.6) + b(12, 10.6, 5.6) + b(2.6, 15, 15)),
    date: trait('M3.4 4.9h13.2v8.7l-3.5 3.5H3.4z') + plein('M3.4 4.9h13.2v3.5H3.4zM6 2h2v3H6zM12 2h2v3h-2z') + accent(l(6, 10.6, 4.4, 3.4)),
    note: plein(b(3, 4, 7.4) + b(3, 11, 14) + b(3, 15, 9)) + accent('M14 1.8h2.2v7H14V4.6l-1.6.7V3z'),
    endnote: trait('M7.4 2.9h9.7v11.3') + trait('M2.9 5.9h10.3v7.8l-3.4 3.4H2.9z') + accent(b(5.3, 8.4, 5.6, 1.8)) + plein(b(5.3, 11.7, 3.4, 1.8)),
    cite: LIVRE + accent('M11.8 7.2l3.6-1v7.4l-3.6 1z'),
    'pdf-source': trait('M6.7 9.4V2.9H12l3.9 3.9v10.3H6.7v-1.7') + accent(l(1.8, 9.2, 11, 5)),
    weblink: trait('M8.6 11.4a3.2 3.2 0 0 0 4.5 0l2.9-2.9A3.2 3.2 0 0 0 11.5 4l-1.2 1.2') + fil('M11.4 8.6a3.2 3.2 0 0 0-4.5 0L4 11.5A3.2 3.2 0 0 0 8.5 16l1.2-1.2'),
    xref: trait('M11.9 7.9h5.2v9.2h-5.2z') + accent('M2.4 16.8V8.2h3.4V4.8l4.4 4.5-4.4 4.5v-3.4H4.6v6.4z'),
    bookmarks: accent('M5.4 2.9h9.2v5H5.4z') + trait('M5.4 2.9h9.2v13.7L10 13.1l-4.6 3.5z'),
    cover: accent('M4.4 5.4h11.2v3.8H4.4z') + trait('M4.4 2.9h11.2v10.8l-3.4 3.4H4.4z') + plein(b(7, 11.6, 4.4, 1.8)),
    toc: plein(b(3, 3.4, 8.8) + b(5.6, 9, 6.2) + b(5.6, 14.6, 6.2)) + accent(l(14, 3.4, 3.8) + l(14, 9, 3.8) + l(14, 14.6, 3.8)),
    lof: accent('M2.8 2.6h4.4V7H2.8z') + plein('M2.8 7.8h4.4v4.4H2.8zM2.8 13h4.4v4.4H2.8z' + b(9.6, 3.8, 8) + b(9.6, 9, 8) + b(9.6, 14.2, 8)),
    index: trait('M2.4 8.6 5.2 2.4h.5l2.8 6.2M3.4 6.6h4.1M2.8 11.4h5L3 17.1h5.2') + accent('M13.5 2.6h2.2v8.6h2.8l-3.9 5.6-3.9-5.6h2.8z'),
    modele: trait('M11.6 6.5h5.5v7.2l-3.4 3.4H8.3v-3.4') + trait('M2.9 2.9h8.7v10.8H2.9z') + accent(b(5.2, 5.6, 4.4, 1.8)) + plein(b(5.2, 9, 4.4, 1.8)),
    doctheme: accent('M2.4 2.6h11.4v4.8H2.4z') + trait('M13.8 5h3.3v5H9.3v2.6') + plein('M7.9 12h2.8v5.6H7.9z'),
    docstyles: plein('M2.2 3.2h9.6v2.3H8.2v8.1H5.8V5.5H2.2z' + b(2.2, 15.4, 15.4)) + accent('M11.4 7.8h6.4v2h-2.1v3.8h-2.2V9.8h-2.1z'),
    pages: trait('M2.9 2.9h9.2v10.8l-3.4 3.4H2.9z') + plein(b(5.3, 6, 4.6, 1.8) + b(5.3, 9.4, 3.2, 1.8)) + accent('M16.4 1.9l2.5 4h-1.6v8.2h1.6l-2.5 4-2.5-4h1.6V5.9h-1.6z'),
    pagenum: PAGE + '<path class="a fin" d="M9.1 7.9l-1 7M12.1 7.9l-1 7M7.2 10.2h6M6.8 12.8h6"/>',
    layout: plein(b(2.6, 3, 6.4) + b(2.6, 7, 6.4) + b(2.6, 11, 6.4) + b(2.6, 15, 6.4)) + accent(l(11, 3, 6.4) + l(11, 7, 6.4) + l(11, 11, 6.4) + l(11, 15, 6.4)),
    tags: trait('M3.1 3.1h7l7.1 7.1-7 7-7.1-7.1z') + accent('M5.6 5.6h3v3h-3z')
  };

  const DEUX_PAGES = trait('M11.9 6.5h5.2v7.2l-3.4 3.4H8.3v-2.6');
  const OTHERS = [
    ['#tab-document > svg', PAGE + accent(b(7.4, 8.6, 5, 1.8)) + plein(b(7.4, 12, 3.6, 1.8))],
    ['#tab-mindmap > svg', trait('M4.4 4.4l11.2 11.2M15.6 4.4 4.4 15.6') + plein('M2.4 2.4h3.8v3.8H2.4zM13.8 2.4h3.8v3.8h-3.8zM2.4 13.8h3.8v3.8H2.4zM13.8 13.8h3.8v3.8h-3.8z') + accent('M7.2 7.2h5.6v5.6H7.2z')],
    ['#tab-timeline > svg', trait('M1.8 10h16.4M5 10V2.6M11.6 10v7.4') + accent('M5 2.6h7l-1.6 4H5z') + plein('M11.6 13.4h6l-1.6 4h-4.4z')],
    ['#palette-btn > svg', LOUPE],
    ['#reading-btn > svg', LIVRE + plein('M11.8 7.2l3.6-1v7.4l-3.6 1z')],
    ['#sidemode-switch [data-side="off"] svg', CARTE + plein('M2.9 3.9h14.2v4H2.9z')],
    ['#sidemode-switch [data-side="on"] svg', trait('M2.9 3.9h14.2v12.2H2.9z') + plein('M2.9 3.9h3.8v12.2H2.9zM13.3 3.9h3.8v12.2h-3.8z')],
    ['#mathmode-switch [data-maths="off"] svg', plein(b(3, 4.4, 14) + b(3, 9, 14) + b(3, 13.6, 8.4))],
    ['#mathmode-switch [data-maths="on"] svg', RACINE + fil('M11.6 8.6l5 7M16.6 8.6l-5 7')],
    ['#mode-switch [data-mode="note"] svg', trait('M4.4 2.9h11.2v10.8l-3.4 3.4H4.4z') + plein('M4.4 2.9h3v14.2h-3z' + b(9.4, 6.4, 4, 1.8) + b(9.4, 9.8, 3, 1.8))],
    ['#mode-switch [data-mode="avance"] svg', DEUX_PAGES + trait('M2.9 2.9h9v11.2h-9z') + plein('M2.9 2.9h9v3.6h-9z')]
  ];

  const MODES = {
    light: '<circle class="f" cx="10" cy="10" r="3.9"/><path d="M10 1.4v3M10 15.6v3M1.4 10h3M15.6 10h3M3.9 3.9 6 6M14 14l2.1 2.1M3.9 16.1 6 14M14 6l2.1-2.1"/>',
    twilight: '<path class="f" d="M5 12.2a5 5 0 0 1 10 0z"/><path d="M1.6 14h16.8M5 17.2h10M10 2.4v3M3.2 6l2.1 2.1M16.8 6l-2.1 2.1"/>',
    dark: '<path class="f" d="M17 12.4A7.4 7.4 0 0 1 7.6 3a7.4 7.4 0 1 0 9.4 9.4z"/>'
  };

  icones.JEUX.biseau = { TOOLS, OTHERS, MODES, LOGO: icones.LOGO };
})();
