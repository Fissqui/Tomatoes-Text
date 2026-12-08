// Thèmes modernes de l'interface : bandeau en haut, onglet actif souligné, gris clair, angles droits, Inter et
// Inter Tight, jeu d'icônes au trait (moderne-icones.js). Choix dans Affichage > Thème du logiciel… :
// « Thèmes classiques » (thème global, aspect, police et couleurs, customize.js) ou « Thèmes modernes », avec
// leurs variations. Par défaut (depuis 2.6.3) : thème moderne Standard. Enregistré sur cet ordinateur. Le
// texte des documents garde sa propre police. Même fenêtre : icône du logiciel (fenêtre et raccourcis).
// Feuille de style : moderne.css (règles sous :root[data-moderne], la valeur nomme la variation).
(function () {
  const KEY = 'tomatoes-theme-moderne';
  const root = document.documentElement;
  if (window.FTModerne) return;

  // [identifiant, nom, description, couleurs de la vignette : bandeau, texte du bandeau, filet, soulignement, logo, accent]
  const VARIANTS = [
    ['standard', 'Standard', 'Bandeau noir, accent rouge.', ['#0e0f11', '#ffffff', '#0e0f11', '#c8102e', '#c8102e', '#c8102e']],
    ['clair', 'Clair', 'Bandeau blanc souligné d\'un filet, accent rouge.', ['#ffffff', '#111214', '#111214', '#c8102e', '#c8102e', '#c8102e']],
    ['rouge', 'Rouge', 'Bandeau rouge, onglet souligné de blanc.', ['#c8102e', '#ffffff', '#c8102e', '#ffffff', '#ffffff', '#c8102e']],
    ['marine', 'Marine', 'Bandeau bleu nuit, accent bleu.', ['#13233f', '#ffffff', '#13233f', '#6f9df5', '#1d55c4', '#1d55c4']]
  ];
  const isVariant = (id) => VARIANTS.some(([v]) => v === id);

  // Réglages visuels de l'onglet « Aspect » remplacés tant qu'un thème moderne est choisi (ceux de disposition,
  // densité, taille des icônes, info-bulles, restent ceux de l'utilisateur).
  const LOOK = {
    uiOnglets: 'onglets', uiFond: 'uni', uiOmbre: 'douce', uiPapier: 'lisse', uiIcons: 'trait', uiFamille: 'familles',
    uiButtons: 'plats', uiWindows: 'ombre', uiAnim: 'discretes', uiAccueilFond: 'uni', uiArbre: 'sobre',
    uiDefil: 'fines', uiMenus: 'doux', uiControles: 'theme', uiLogo: 'couleurs'
  };

  // Sans choix enregistré : thème moderne Standard (voir aussi firstChoice, pour les installations
  // antérieures qui avaient réglé un thème classique).
  let on = true;
  let variant = 'standard';
  let chosen = false;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      chosen = true;
      on = !!saved.on;
      if (isVariant(saved.variant)) variant = saved.variant;
    }
  } catch { /* stockage indisponible */ }

  function forceLook() {
    if (!on) return;
    for (const [k, v] of Object.entries(LOOK)) if (root.dataset[k] !== v) root.dataset[k] = v;
  }
  // Le thème du logiciel repose ses réglages à chaque changement (mode jour / nuit, thème, aspect) : ceux
  // des thèmes modernes sont remis aussitôt, avant l'affichage.
  new MutationObserver(forceLook).observe(root, { attributes: true, attributeFilter: Object.keys(LOOK).map((k) => 'data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())) });

  let started = false;
  function apply() {
    if (on) root.dataset.moderne = variant;
    else delete root.dataset.moderne;
    if (on) forceLook();
    else if (started && window.FTCustomize) window.FTCustomize.apply();
    started = true;
    if (window.FTModerneIcones) window.FTModerneIcones.apply(on);
    renderChoice();
  }

  function save() {
    chosen = true;
    try { localStorage.setItem(KEY, JSON.stringify({ on, variant })); } catch { /* stockage indisponible */ }
  }
  // Premier lancement de 2.6.3 ou plus, sans choix enregistré : une installation qui avait réglé un thème
  // classique (thème global, police, couleurs, aspect, image) le garde ; les autres passent au thème moderne.
  function firstChoice(appearance) {
    if (chosen) return;
    const a = appearance && typeof appearance === 'object' ? appearance : null;
    const tuned = !!a && ((a.theme && a.theme !== 'classique') || !!a.font || Number(a.size) > 0 || !!a.image
      || Object.keys(a.look || {}).length > 0 || ['light', 'dark'].some((m) => Object.keys((a.colors || {})[m] || {}).length > 0));
    set(!tuned);
  }
  function set(value, id) {
    on = !!value;
    if (isVariant(id)) variant = id;
    save();
    apply();
  }

  // ----- Choix dans « Thème du logiciel » -----
  const dialog = document.getElementById('custom-dialog');
  const choice = dialog && dialog.querySelector('.md-choice');
  const panel = document.getElementById('md-panel');
  const grid = document.getElementById('md-grid');
  if (choice && panel && grid) {
    for (const [id, name, hint, c] of VARIANTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'theme-card';
      b.dataset.variant = id;
      const prev = document.createElement('span');
      prev.className = 'md-prev';
      prev.setAttribute('aria-hidden', 'true');
      const vars = { band: c[0], fg: c[1], rule: c[2], under: c[3], logo: c[4], acc: c[5], page: '#eeeff1', bg: '#ffffff', ink: '#111214', line: '#d9dade' };
      for (const [k, v] of Object.entries(vars)) prev.style.setProperty('--m-' + k, v);
      prev.innerHTML = '<span class="md-band"><i></i><i></i><i></i></span><span class="md-side"><i></i><i></i><i></i><i></i></span><span class="md-sheet"><i></i><i></i><i></i><i></i></span>';
      const label = document.createElement('span');
      label.className = 'theme-name';
      label.textContent = name;
      const note = document.createElement('span');
      note.className = 'theme-note';
      note.textContent = hint;
      b.append(prev, label, note);
      grid.append(b);
    }
    choice.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-famille]');
      if (b) set(b.dataset.famille === 'moderne');
    });
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-variant]');
      if (b) set(true, b.dataset.variant);
    });
    // À l'ouverture, le curseur va à l'onglet ou à la variation en cours (pas au premier bouton du choix).
    new MutationObserver(() => {
      if (!dialog.open || !choice.contains(document.activeElement)) return;
      const target = on ? grid.querySelector('.theme-card.on') : dialog.querySelector('.styles-tabs button.on');
      if (target) target.focus({ preventScroll: true });
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }

  function renderChoice() {
    if (!choice || !panel) return;
    for (const b of choice.querySelectorAll('button[data-famille]')) b.setAttribute('aria-pressed', String((b.dataset.famille === 'moderne') === on));
    for (const b of grid.querySelectorAll('button[data-variant]')) {
      const current = on && b.dataset.variant === variant;
      b.classList.toggle('on', current);
      b.setAttribute('aria-pressed', String(current));
    }
    panel.hidden = !on;
    // Les onglets des thèmes classiques laissent la place aux variations.
    for (const el of [dialog.querySelector('.styles-tabs'), document.getElementById('custom-panel')]) if (el) el.classList.toggle('md-hidden', on);
  }

  // ----- Aide au texte : à côté de « Interface note / Interface avancée » -----
  // Un second bouton, sur la bande grise, qui actionne l'outil de la barre (masqué avec les thèmes modernes
  // par moderne.css : il garde sa place dans la disposition des barres et revient avec les thèmes classiques).
  const tabs = document.getElementById('view-tabs');
  const modes = document.getElementById('mode-switch');
  const tool = document.getElementById('assist-toggle');
  if (tabs && modes && tool && !document.getElementById('ef-assist')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'ef-assist';
    b.title = tool.title;
    const icon = window.FTModerneIcones && window.FTModerneIcones.TOOLS.assist;
    b.innerHTML = (icon ? `<svg class="ef-ic" viewBox="0 0 20 20" aria-hidden="true">${icon}</svg>` : '') + '<span>Aide au texte</span>';
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => tool.click());
    const sync = () => b.setAttribute('aria-pressed', String(tool.classList.contains('on')));
    new MutationObserver(sync).observe(tool, { attributes: true, attributeFilter: ['class'] });
    sync();
    tabs.append(b);
    // Placé juste après le choix de l'interface, dont la largeur change avec la taille du texte.
    const place = () => {
      tabs.style.setProperty('--ef-mode-w', modes.offsetWidth + 'px');
      tabs.style.setProperty('--ef-assist-w', b.offsetWidth + 'px');
    };
    const sizes = new ResizeObserver(place);
    sizes.observe(modes);
    sizes.observe(b);
    place();
  }

  // ----- Icône du logiciel (fenêtre, raccourcis du Bureau, du menu Démarrer et de la barre des tâches) -----
  const iconGroup = dialog && dialog.querySelector('.md-icone');
  const api = window.frameText;
  if (iconGroup && api && api.appIcon && api.setAppIcon) {
    const show = (choice) => {
      for (const b of iconGroup.querySelectorAll('button[data-icone]')) b.setAttribute('aria-pressed', String(b.dataset.icone === choice));
    };
    api.appIcon().then(show).catch(() => {});
    iconGroup.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-icone]');
      if (!b) return;
      show(b.dataset.icone);
      api.setAppIcon(b.dataset.icone).catch(() => {});
    });
  } else if (iconGroup) iconGroup.hidden = true;

  apply();
  window.FTModerne = {
    set,
    get: () => on,
    variant: () => variant,
    variants: () => VARIANTS.map(([id, name]) => ({ id, name })),
    firstChoice,
    // Après le démarrage (app.js) : les icônes des outils posés entre-temps.
    refresh() { if (on && window.FTModerneIcones) window.FTModerneIcones.apply(true); }
  };
})();
