// Premier jeu d'icônes (« Filaire ») et logo des thèmes modernes de l'interface (moderne.js) ; le second,
// « Biseau » (moderne-biseau.js), et ceux des thèmes doux et compacts (moderne-jeux.js) s'ajoutent à JEUX. Grille de 20, trait de 1,6, angles
// droits, encre et une seule touche de la couleur d'accent. Posés à la place des dessins d'origine tant qu'un
// thème moderne est choisi, puis ceux d'origine sont remis. Chargé avant moderne.js, qui appelle
// FTModerneIcones.apply().
(function () {
  if (window.FTModerneIcones) return;

  const LOUPE = '<circle cx="8.5" cy="8.5" r="5.2"/><path d="M12.3 12.3 17.2 17.2"/>';
  const LIVRE = '<path d="M10 5.3 2.5 3.8v11.4l7.5 1.5 7.5-1.5V3.8zM10 5.3v11.4"/>';
  const PAGE = '<path d="M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15"/>';

  // Outils des barres, par nom (data-tb).
  const TOOLS = {
    sidebar: '<path d="M2.5 15.5v-11h5.3l1.6 2.2h8.1v8.8z"/><path class="a" d="M5.5 12.3h5.5"/>',
    navpane: '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M8 3.5v13M10.5 7.2H15M10.5 10H15M10.5 12.8h3"/><path class="a" d="M4.5 7.2H6M4.5 10H6M4.5 12.8H6"/>',
    find: LOUPE,
    undo: '<path d="M7.2 3.8 3.4 7.6l3.8 3.8"/><path d="M3.8 7.6h8.1a4.1 4.1 0 0 1 0 8.2H8.6"/>',
    redo: '<path d="M12.8 3.8l3.8 3.8-3.8 3.8"/><path d="M16.2 7.6H8.1a4.1 4.1 0 0 0 0 8.2h3.3"/>',
    smallcaps: '<path d="M1.8 15.8 6 4.6h.4l4.2 11.2M3.3 12h5.8"/><path d="M11.9 15.8l2.7-6.9h.4l2.7 6.9M12.9 13.4h3.8"/>',
    highlight: '<path d="M12.2 3.2l4.6 4.6-6.4 6.4H5.8V9.6zM9.9 5.5l4.6 4.6"/><path d="M3 17h6"/>',
    'align-left': '<path d="M3 4.5h14M3 8.2h9M3 11.8h14M3 15.5h9"/>',
    'align-center': '<path d="M3 4.5h14M5.5 8.2h9M3 11.8h14M5.5 15.5h9"/>',
    'align-right': '<path d="M3 4.5h14M8 8.2h9M3 11.8h14M8 15.5h9"/>',
    'align-justify': '<path d="M3 4.5h14M3 8.2h14M3 11.8h14M3 15.5h14"/>',
    indent: '<path d="M9.5 4.5H17M3 8.2h14M3 11.8h14M3 15.5h9"/><path class="a" d="M2.8 4.5h4M5.2 2.6l1.9 1.9-1.9 1.9"/>',
    bullets: '<path d="M8 4.5h9M8 10h9M8 15.5h9"/><path class="fa" d="M3 3.2h2.6v2.6H3zM3 8.7h2.6v2.6H3zM3 14.2h2.6v2.6H3z"/>',
    check: '<rect x="3" y="3" width="5.4" height="5.4" rx=".5"/><rect x="3" y="11.6" width="5.4" height="5.4" rx=".5"/><path d="M11 5.7h6M11 14.3h6"/><path class="a" d="M4.3 5.7l1.1 1.1 1.8-2.2"/>',
    structure: '<path d="M3 4.2h14M3 15.8h14"/><rect x="3" y="7.3" width="8.5" height="5.4" rx=".5"/><path class="a" d="M15 7.5v5M12.5 10h5"/>',
    capitalize: '<path d="M2 15.8 6.2 4.6h.4l4.2 11.2M3.5 12h5.8"/><path class="a" d="M14.8 15.8V6M12 8.8 14.8 6l2.8 2.8"/>',
    comment: '<path d="M2.8 3.5h14.4v10.2H9.6l-3.4 3v-3H2.8z"/><path d="M5.8 7.2h8.4"/><path class="a" d="M5.8 10.2h5"/>',
    track: '<path d="M3 12.2h14M3 15.8h9"/><path class="p" d="M5.6 3v5.2M3 5.6h5.2"/><path class="m" d="M11.8 5.6H17"/>',
    assist: '<path d="M3 4.5h8M3 8.2h5M3 15.5h3.5"/><path d="M8.8 15.8l.7-3.2 6.6-6.6 2.5 2.5-6.6 6.6z"/><path class="a" d="M14.3 7.8l2.5 2.5"/>',
    table: '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M2.5 12.2h15M7.5 3.5v13M12.5 7.8v8.7"/><path class="a" d="M2.5 7.8h15"/>',
    image: '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M2.5 14.2l4.4-4.4 3.6 3.6 2.4-2.4 4.6 4.6"/><circle class="fa" cx="13.2" cy="7.4" r="1.5"/>',
    textbox: '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path class="a" d="M6.6 7.3h6.8M10 7.3v6"/>',
    diagram: '<rect x="7" y="2.5" width="6" height="4.5" rx=".5"/><rect x="2.5" y="13" width="6" height="4.5" rx=".5"/><rect x="11.5" y="13" width="6" height="4.5" rx=".5"/><path class="a" d="M10 7v3M5.5 13v-3h9v3"/>',
    chart: '<path d="M3 2.8v14.2h14.2"/><path d="M6.6 14v-4.2M10.2 14V7.4"/><path class="a" d="M13.8 14V4.4"/>',
    math: '<path d="M2.2 11.4l2.1-.9 2.7 6.3L10.6 3.6h7"/><path class="a" d="M11.6 9.6l4.8 6.2M16.4 9.6l-4.8 6.2"/>',
    bio: '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><circle cx="7.4" cy="8.4" r="2"/><path d="M4.2 14.1c.5-2 1.6-3 3.2-3s2.7 1 3.2 3"/><path class="a" d="M12.6 7.6h2.6M12.6 10.6h2.6"/>',
    quote: '<path class="fa" d="M3.5 4.8h5v5.4l-2.4 4.6H3.9l1.9-4.6H3.5zM11.2 4.8h5v5.4l-2.4 4.6h-2.2l1.9-4.6h-2.3z"/>',
    callout: '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M8.6 7.4h6M8.6 10h6M8.6 12.6h3.8"/><path class="a" d="M5.6 6.5v7" stroke-width="2.2"/>',
    code: '<path d="M6.8 5.4 2.4 10l4.4 4.6M13.2 5.4l4.4 4.6-4.4 4.6"/><path class="a" d="M11.4 3.8 8.6 16.2"/>',
    lettrine: '<path d="M12 4.5h5.5M12 8h5.5M12 11.5h5.5M2.5 15.5h15"/><path class="a" d="M2.6 11.8 5.7 4h.4l3.1 7.8M3.8 9.2h4.2"/>',
    date: '<rect x="3" y="4.5" width="14" height="12.5" rx="1"/><path d="M3 8.5h14M7 2.5v4M13 2.5v4"/><path class="fa" d="M11.4 11.4h2.8v2.8h-2.8z"/>',
    note: '<path d="M3 6.2h7.5M3 9.8h13.5M3 13.6h4.5M3 16.8h9"/><path class="a" d="M12.9 3.6l1.7-.9v5"/>',
    endnote: '<path d="M7.5 2.5H17v12.4"/><rect x="3" y="5.2" width="11" height="12.3" rx=".5"/><path d="M5.6 8.6h5.8M5.6 11.4h5.8"/><path class="a" d="M5.6 14.4h3.2"/>',
    cite: LIVRE + '<path class="a" d="M12.4 8.6l2.8-.6M12.4 11.4l2.8-.6"/>',
    'pdf-source': '<path d="M6.5 9.4V2.5h6L16 6v11.5H6.5v-1.9M12.5 2.5V6H16"/><path class="fa" d="M2.5 10h9.5v5H2.5z"/>',
    weblink: '<path d="M8.6 11.4a3.1 3.1 0 0 0 4.4 0l2.7-2.7a3.1 3.1 0 0 0-4.4-4.4l-1 1"/><path class="a" d="M11.4 8.6a3.1 3.1 0 0 0-4.4 0L4.3 11.3a3.1 3.1 0 0 0 4.4 4.4l1-1"/>',
    xref: '<rect x="11" y="7.5" width="6.5" height="9.5" rx=".5"/><path d="M13.2 10.8h2.2M13.2 13.5h2.2"/><path class="a" d="M2.6 15.5c0-5 2.6-8.3 7.2-8.3M7.3 4.5l2.7 2.7-2.7 2.7"/>',
    bookmarks: '<path d="M5.5 2.5h9v15L10 14l-4.5 3.5z"/>',
    cover: '<rect x="4" y="2.5" width="12" height="15" rx="1"/><path d="M8 11.2h4"/><path class="a" d="M6.8 7.6h6.4" stroke-width="2.2"/>',
    toc: '<path d="M3 4.8h8.5M5.5 10h6M5.5 15.2h6"/><path class="a" d="M14.8 4.8H17M14.8 10H17M14.8 15.2H17"/>',
    lof: '<rect x="3" y="3.2" width="4.2" height="3.4" rx=".4"/><rect x="3" y="8.3" width="4.2" height="3.4" rx=".4"/><rect x="3" y="13.4" width="4.2" height="3.4" rx=".4"/><path d="M9.8 4.9H17M9.8 10H17M9.8 15.1H17"/>',
    index: '<path d="M3 9.2 5.7 2.8h.2L8.6 9.2M4 6.9h3.6M3.3 11.4h4.9L3.3 17.2h4.9"/><path class="a" d="M14 3.5v12.5M11.2 13.2 14 16l2.8-2.8"/>',
    modele: '<rect x="3" y="2.5" width="9" height="11.5" rx=".5"/><path d="M12 6h5v11.5H8V14M5.5 5.8h4M5.5 8.6h4"/>',
    doctheme: '<rect x="4" y="2.5" width="12" height="15" rx="1"/><path d="M6.8 11.8h6.4M6.8 14.4h4"/><path class="fa" d="M6.8 5.2H10v3.2H6.8z"/><path class="f" d="M11 5.2h2.2v3.2H11z" opacity=".35"/>',
    docstyles: '<path d="M2.8 4.5h8.4M7 4.5v9.7M12.3 9.3h5M14.8 9.3v4.9"/><path class="a" d="M2.8 17h14.5"/>',
    pages: '<rect x="3" y="2.5" width="10" height="13.5" rx=".5"/><path d="M5.5 6h5M5.5 8.8h5"/><path class="a" d="M16.5 3.2v12.1M14.7 5 16.5 3.2 18.3 5M14.7 13.5l1.8 1.8 1.8-1.8"/>',
    pagenum: PAGE + '<path class="a" d="M8.5 9.8v5.4M11.5 9.8v5.4M7.2 11.5h5.6M7.2 13.5h5.6"/>',
    layout: '<path d="M3 4.5h6M3 8.2h6M3 11.8h6M3 15.5h6M11 4.5h6M11 8.2h6M11 11.8h6M11 15.5h6"/>',
    tags: '<path d="M3 3h7.2L17.5 10.3 10.3 17.5 3 10.2z"/><circle class="fa" cx="6.9" cy="6.9" r="1.4"/>'
  };

  // Autres dessins, par sélecteur du <svg>.
  const OTHERS = [
    ['#tab-document > svg', PAGE + '<path d="M7.5 10h5M7.5 13h5"/>'],
    ['#tab-mindmap > svg', '<rect x="2.5" y="3" width="4.4" height="4.4"/><rect x="13.1" y="2.5" width="4.4" height="4.4"/><rect x="7.8" y="12.8" width="4.4" height="4.4"/><path d="M6.9 5h6.2M5.5 7.4l3.4 5.4M14.5 6.9l-3.4 5.9"/>'],
    ['#tab-timeline > svg', '<path d="M2 10h16M5.5 10V5.2h4M12.5 10v4.8h4"/><path class="f" d="M4 8.5h3v3H4zM11 8.5h3v3h-3z"/>'],
    ['#palette-btn > svg', LOUPE],
    ['#reading-btn > svg', LIVRE],
    ['#sidemode-switch [data-side="off"] svg', '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M2.5 7.8h15"/>'],
    ['#sidemode-switch [data-side="on"] svg', '<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M6.8 3.5v13M13.2 3.5v13"/>'],
    ['#mathmode-switch [data-maths="off"] svg', '<path d="M4 5.8h12M4 10h12M4 14.2h7.5"/>'],
    ['#mathmode-switch [data-maths="on"] svg', '<path d="M2.2 11.4l2.1-.9 2.7 6.3L10.6 3.6h7M11.6 9.6l4.8 6.2M16.4 9.6l-4.8 6.2"/>'],
    ['#mode-switch [data-mode="note"] svg', '<path d="M4.5 2v16M15.5 2v16M7.5 6h5M7.5 9.5h5M7.5 13h3.2"/>'],
    ['#mode-switch [data-mode="avance"] svg', '<rect x="3" y="2.5" width="8.5" height="11" rx=".5"/><path d="M11.5 6.5H17v11H8.5V13.5"/>']
  ];

  // Mode jour, crépuscule, lune.
  const MODES = {
    light: '<circle cx="10" cy="10" r="3.6"/><path d="M10 1.8v2.1M10 16.1v2.1M1.8 10h2.1M16.1 10h2.1M4.2 4.2l1.5 1.5M14.3 14.3l1.5 1.5M4.2 15.8l1.5-1.5M14.3 5.7l1.5-1.5"/>',
    twilight: '<path d="M5.5 13.5a4.5 4.5 0 0 1 9 0"/><path d="M1.8 13.5h16.4M4.5 16.5h11M10 3.5v2.4M3.6 7.1l1.6 1.6M16.4 7.1l-1.6 1.6"/>',
    dark: '<path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7z"/>'
  };

  // Logo (logo.js), aux couleurs posées par moderne.js selon le bandeau et l'accent ; signe plus grand et
  // blancs plus larges que sur l'icône, pour rester net à 32 px.
  const v = (nom) => `var(--ef-logo-${nom})`;
  const LOGO = window.FTLogo.dessin({ haut: v('haut'), bas: v('bas'), lisere: v('lisere'), opacite: v('opacite'), clair: v('clair'), vif: v('vif') }, { id: 'ft-logo-bandeau', ligne: 68, blanc: 32, filet: 9 });

  // Jeux d'icônes, par nom.
  const JEUX = { moderne: { TOOLS, OTHERS, MODES, LOGO } };
  const saved = new WeakMap();
  let on = false;
  let jeu = 'biseau';

  function put(svg, inner, viewBox) {
    if (!svg) return;
    if (!saved.has(svg)) saved.set(svg, { inner: svg.innerHTML, viewBox: svg.getAttribute('viewBox') });
    svg.setAttribute('viewBox', viewBox || '0 0 20 20');
    svg.innerHTML = inner;
    svg.classList.add('ef-ic');
  }
  function restore(svg) {
    const s = svg && saved.get(svg);
    if (!s) return;
    svg.innerHTML = s.inner;
    if (s.viewBox) svg.setAttribute('viewBox', s.viewBox);
    svg.classList.remove('ef-ic');
    delete svg.dataset.jeu;
    saved.delete(svg);
  }

  // Dessin d'un outil : celui de son bouton principal (pas ceux de ses menus).
  function toolSvg(el) {
    const btn = el.matches('button') ? el : el.querySelector(':scope > button:not(.caret-btn)');
    return btn ? btn.querySelector(':scope > svg') : null;
  }

  function modeIcon() {
    const btn = document.getElementById('theme-toggle');
    const svg = btn && btn.querySelector('svg');
    if (!svg) return;
    const drawing = JEUX[jeu].MODES[btn.dataset.mode];
    if (!on) restore(svg);
    else if (svg.dataset.jeu !== jeu && drawing) { put(svg, drawing); svg.dataset.jeu = jeu; }
  }

  function apply(value, nom) {
    on = !!value;
    jeu = JEUX[nom] ? nom : 'moderne';
    const set = JEUX[jeu];
    const targets = [];
    for (const el of document.querySelectorAll('[data-tb]')) {
      const inner = set.TOOLS[el.dataset.tb];
      if (inner) targets.push([toolSvg(el), inner]);
    }
    for (const [sel, inner] of set.OTHERS) targets.push([document.querySelector(sel), inner]);
    targets.push([document.querySelector('.sidebar-header .brand-logo'), set.LOGO, '0 0 512 512']);
    for (const [svg, inner, viewBox] of targets) {
      if (on) put(svg, inner, viewBox);
      else restore(svg);
    }
    modeIcon();
  }

  // Le bouton du mode est redessiné par l'application à chaque changement de mode.
  const toggle = document.getElementById('theme-toggle');
  if (toggle) new MutationObserver(modeIcon).observe(toggle, { childList: true });

  window.FTModerneIcones = { apply, JEUX, TOOLS, OTHERS, MODES, LOGO };
})();
