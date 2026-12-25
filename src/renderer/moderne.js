// Thèmes de l'interface dessinés pour elle, en trois familles : modernes, doux et compacts.
// Modernes : bandeau en haut, onglet actif souligné, gris clair, angles droits, Inter et
// Inter Tight, icônes au choix (Biseau, moderne-biseau.js ; Filaire, moderne-icones.js). Doux (doux.css) : panneaux arrondis posés sur un fond
// teinté, Nunito, icônes à deux tons. Compacts (compact.css) : colonne de couleur sur toute la hauteur, outils
// sur des lignes serrées, Archivo, icônes pleines. Les icônes de ces deux familles : moderne-jeux.js. Choix dans
// Affichage > Thème du logiciel… : une de ces familles, avec ses variations, ou « Thèmes classiques » (thème
// global, aspect, police et couleurs, customize.js). Par défaut (depuis 2.6.3) : thème moderne Standard. Enregistré sur cet ordinateur. Le
// texte des documents garde sa propre police. Même fenêtre : icône du logiciel (fenêtre et raccourcis).
// Feuille de style commune : moderne.css (règles sous :root[data-moderne], la valeur nomme la variation) ;
// data-famille (doux, compact) ajoute les règles de la famille.
(function () {
  const KEY = 'tomatoes-theme-moderne';
  const root = document.documentElement;
  if (window.FTModerne) return;

  // [identifiant, nom, description, base : bandeau, accent, fond (FONDS), filet sous le bandeau (aucun, encre,
  // accent)]. Les quatre premières ont leurs couleurs dans moderne.css (vignette donnée : bandeau, texte du
  // bandeau, filet, soulignement, logo, accent) ; les autres, et toute variation personnalisée, sont calculées
  // ici (tokens) et posées sur :root.
  const VARIANTS = [
    ['standard', 'Standard', 'Bandeau noir, accent rouge.', { band: '#0e0f11', accent: '#c8102e', fond: 'gris', filet: 'aucun', css: ['#0e0f11', '#ffffff', '#0e0f11', '#c8102e', '#c8102e', '#c8102e'] }],
    ['clair', 'Clair', 'Bandeau blanc souligné d\'un filet, accent rouge.', { band: '#ffffff', accent: '#c8102e', fond: 'gris', filet: 'encre', css: ['#ffffff', '#111214', '#111214', '#c8102e', '#c8102e', '#c8102e'] }],
    ['rouge', 'Rouge', 'Bandeau rouge, onglet souligné de blanc.', { band: '#c8102e', accent: '#c8102e', fond: 'gris', filet: 'aucun', css: ['#c8102e', '#ffffff', '#c8102e', '#ffffff', '#ffffff', '#c8102e'] }],
    ['marine', 'Marine', 'Bandeau bleu nuit, accent bleu.', { band: '#13233f', accent: '#1d55c4', fond: 'gris', filet: 'aucun', css: ['#13233f', '#ffffff', '#13233f', '#6f9df5', '#1d55c4', '#1d55c4'] }],
    ['ardoise', 'Ardoise', 'Bandeau gris bleu, accent bleu acier.', { band: '#2a3340', accent: '#2f6fb0', fond: 'bleute', filet: 'aucun' }],
    ['petrole', 'Pétrole', 'Bandeau bleu-vert profond, accent sarcelle.', { band: '#0c3b46', accent: '#0d7c8a', fond: 'bleute', filet: 'aucun' }],
    ['foret', 'Forêt', 'Bandeau vert sombre, fond chaud.', { band: '#183a2b', accent: '#2c7a4b', fond: 'chaud', filet: 'aucun' }],
    ['bordeaux', 'Bordeaux', 'Bandeau lie-de-vin, accent grenat.', { band: '#5c1022', accent: '#a51d3a', fond: 'chaud', filet: 'aucun' }],
    ['aubergine', 'Aubergine', 'Bandeau violet sombre, accent violet.', { band: '#2a1d3d', accent: '#6d3fc4', fond: 'gris', filet: 'aucun' }],
    ['graphite', 'Graphite', 'Bandeau gris anthracite, accent orange.', { band: '#3b3d43', accent: '#c4541a', fond: 'gris', filet: 'aucun' }],
    ['sable', 'Sable', 'Bandeau crème souligné d\'un filet, accent terre cuite.', { band: '#efe9dd', accent: '#b04a1a', fond: 'chaud', filet: 'encre' }],
    ['papier', 'Papier', 'Tout blanc, filet rouge sous le bandeau.', { band: '#ffffff', accent: '#c8102e', fond: 'blanc', filet: 'accent' }],
    // Thèmes doux : band est la teinte du fond de la fenêtre.
    ['doux-ciel', 'Ciel', 'Fond bleu clair, accent bleu.', { famille: 'doux', band: '#e1eaf5', accent: '#2460c8' }],
    ['doux-sauge', 'Sauge', 'Fond vert pâle, accent vert.', { famille: 'doux', band: '#e1eae1', accent: '#2b7549' }],
    ['doux-peche', 'Pêche', 'Fond abricot pâle, accent orange brûlé.', { famille: 'doux', band: '#f8e5d8', accent: '#b8451a' }],
    ['doux-lilas', 'Lilas', 'Fond mauve pâle, accent violet.', { famille: 'doux', band: '#e9e3f3', accent: '#6845b5' }],
    ['doux-rose', 'Rose', 'Fond rose pâle, accent framboise.', { famille: 'doux', band: '#f7e0e7', accent: '#b32255' }],
    ['doux-brume', 'Brume', 'Fond gris clair, accent tomate.', { famille: 'doux', band: '#e7e9ec', accent: '#c4281c' }],
    // Thèmes compacts : band est la couleur de la colonne.
    ['compact-sapin', 'Sapin', 'Colonne vert sombre, accent tomate.', { famille: 'compact', band: '#14382d', accent: '#c93d22', fond: 'gris', filet: 'aucun' }],
    ['compact-encre', 'Encre', 'Colonne bleu encre, accent bleu.', { famille: 'compact', band: '#1d2547', accent: '#3552c4', fond: 'gris', filet: 'aucun' }],
    ['compact-prune', 'Prune', 'Colonne prune, accent magenta.', { famille: 'compact', band: '#3b1a38', accent: '#a12a72', fond: 'gris', filet: 'aucun' }],
    ['compact-tomate', 'Tomate', 'Colonne rouge tomate, accent vert tige.', { famille: 'compact', band: '#a42a1e', accent: '#2c7a3c', fond: 'gris', filet: 'aucun' }],
    ['compact-acier', 'Acier', 'Colonne gris bleu, accent sarcelle.', { famille: 'compact', band: '#2c3641', accent: '#0b7585', fond: 'bleute', filet: 'aucun' }],
    ['compact-craie', 'Craie', 'Colonne gris clair, accent bleu.', { famille: 'compact', band: '#eceef1', accent: '#1f5fd0', fond: 'gris', filet: 'aucun' }]
  ];
  const specOf = (id) => (VARIANTS.find(([v]) => v === id) || VARIANTS[0])[3];
  const familyOf = (id) => specOf(id).famille || 'moderne';

  // Tons du fond (page, blocs, panneaux, filets, texte), le jour et la nuit.
  const FONDS = {
    gris: ['Gris', { page: '#eeeff1', bg: '#ffffff', panel: '#f4f4f6', line: '#e1e2e6', ink: '#111214', mute: '#61646c' }, { page: '#0f1012', bg: '#16171a', panel: '#1c1d21', line: '#2a2c31', ink: '#ececee', mute: '#9a9ca3' }],
    chaud: ['Chaud', { page: '#f1eee8', bg: '#fffdf9', panel: '#f7f4ee', line: '#e5e0d6', ink: '#1c1a17', mute: '#6b665d' }, { page: '#12110f', bg: '#1a1816', panel: '#201e1b', line: '#2f2c28', ink: '#eeebe6', mute: '#a29d94' }],
    bleute: ['Bleuté', { page: '#ecf0f4', bg: '#ffffff', panel: '#f3f6f9', line: '#dde3ea', ink: '#10151c', mute: '#5d6773' }, { page: '#0e1116', bg: '#151a21', panel: '#1b2129', line: '#28303b', ink: '#e8edf3', mute: '#96a0ad' }],
    blanc: ['Blanc', { page: '#f8f8f9', bg: '#ffffff', panel: '#fafafb', line: '#e6e7ea', ink: '#111214', mute: '#61646c' }, { page: '#0f1012', bg: '#16171a', panel: '#1c1d21', line: '#2a2c31', ink: '#ececee', mute: '#9a9ca3' }]
  };
  const FILETS = [['aucun', 'Aucun'], ['encre', 'Encre'], ['accent', 'Accent']];
  const HAUTEURS = [['compacte', 'Compacte', 52], ['normale', 'Normale', 64], ['haute', 'Haute', 76]];
  const POLICES = ['Inter', 'Inter Tight', 'Roboto', 'Open Sans', 'Nunito', 'Montserrat', 'Archivo', 'Atkinson Hyperlegible', 'Segoe UI', 'Source Serif 4', 'Lora'];
  const TITRES = ['Inter Tight', 'Inter', 'Montserrat', 'Archivo', 'Nunito', 'Roboto', 'Playfair Display', 'Newsreader', 'Source Serif 4', 'Lora'];
  const fontStack = (name) => `"${name}", Inter, "Segoe UI", system-ui, sans-serif`;

  // Calcul des couleurs : #rrggbb, mélange, luminance et contraste (WCAG).
  const HEX = /^#[0-9a-f]{6}$/i;
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const B = rgb(b); return toHex(rgb(a).map((v, i) => v + (B[i] - v) * t)); };
  const lum = (h) => {
    const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  // Texte posé sur une couleur.
  const inkOn = (c) => (contrast('#ffffff', c) >= 4.5 || contrast('#ffffff', c) > contrast('#111214', c) ? '#ffffff' : '#111214');
  // Thèmes doux : la teinte du fond donne aussi les filets, les creux et le texte ; panneaux blancs.
  function softTokens(spec, dark) {
    const [B, A] = [spec.band, spec.accent];
    const acc = dark ? mix(A, '#ffffff', 0.42) : A;
    const F = dark
      ? { page: mix('#0f1114', A, 0.08), bg: mix('#1a1d22', A, 0.06), panel: mix('#262a31', A, 0.08), line: mix('#333840', A, 0.1), ink: '#eaecf0', mute: '#a3a9b3' }
      : { page: B, bg: '#ffffff', panel: mix(B, '#ffffff', 0.55), line: mix(B, '#1a2230', 0.07), ink: mix('#171b22', A, 0.1), mute: mix(mix('#171b22', A, 0.1), B, 0.33) };
    return {
      '--ef-page': F.page, '--ef-bg': F.bg, '--ef-panel': F.panel, '--ef-line': F.line, '--ef-ink': F.ink, '--ef-mute': F.mute,
      '--ef-red': acc, '--ef-redbg': mix(F.bg, acc, dark ? 0.2 : 0.12), '--ef-acc-day': A, '--ef-accbg-day': mix('#ffffff', A, 0.12),
      '--ef-band': F.page, '--ef-bandk': F.bg, '--ef-bandl': F.line, '--ef-bandt': F.mute,
      '--ef-band-fg': F.ink, '--ef-band-fg2': F.ink, '--ef-band-fg3': F.ink, '--ef-band-mute': F.mute,
      '--ef-band-hl': F.mute, '--ef-band-hl2': F.line, '--ef-band-rule': F.page, '--ef-band-acc': acc,
      '--ef-logo': A, '--ef-logo-ink': inkOn(A), '--ef-on': inkOn(acc), '--ef-ton': mix(F.bg, acc, dark ? 0.32 : 0.2)
    };
  }
  // Variables --ef-… d'une base (bandeau, accent, fond, filet), le jour ou la nuit.
  function tokens(spec, dark) {
    if (spec.famille === 'doux') return softTokens(spec, dark);
    const F = (FONDS[spec.fond] || FONDS.gris)[dark ? 2 : 1];
    const A = spec.accent;
    const acc = dark ? mix(A, '#ffffff', 0.3) : A;
    const light = lum(spec.band) > 0.4;
    // La nuit, un bandeau clair prend la couleur des blocs et un bandeau coloré s'assombrit.
    const B = !dark ? spec.band : light ? F.bg : lum(spec.band) < 0.02 ? spec.band : mix(spec.band, '#000000', 0.2);
    const fg = lum(B) > 0.4 ? '#111214' : dark ? '#ececee' : '#ffffff';
    let under = acc;
    // (Colonne des thèmes compacts : l'accent n'est éclairci que du nécessaire.)
    if (spec.famille === 'compact') for (let i = 1; i < 7 && contrast(under, B) < 3; i++) under = mix(acc, lum(B) > 0.4 ? '#000000' : '#ffffff', i * 0.08);
    if (contrast(under, B) < 3) under = mix(acc, lum(B) > 0.4 ? '#000000' : '#ffffff', 0.35);
    if (contrast(under, B) < 3) under = fg;
    const logo = contrast(A, B) >= 2.5 ? A : fg;
    const logoInk = logo === fg ? B : contrast(logo, '#ffffff') >= 2.5 ? '#ffffff' : '#111214';
    const accbg = mix('#ffffff', A, 0.09);
    return {
      '--ef-page': F.page, '--ef-bg': F.bg, '--ef-panel': F.panel, '--ef-line': F.line, '--ef-ink': F.ink, '--ef-mute': F.mute,
      '--ef-red': acc, '--ef-redbg': dark ? mix(F.bg, acc, 0.18) : accbg, '--ef-acc-day': A, '--ef-accbg-day': accbg,
      '--ef-band': B, '--ef-bandk': mix(B, fg, 0.08), '--ef-bandl': mix(B, fg, 0.2), '--ef-bandt': mix(B, fg, 0.66),
      '--ef-band-fg': fg, '--ef-band-fg2': mix(B, fg, 0.9), '--ef-band-fg3': mix(B, fg, 0.8), '--ef-band-mute': mix(B, fg, 0.55),
      '--ef-band-hl': mix(B, fg, 0.42), '--ef-band-hl2': mix(B, fg, 0.3),
      '--ef-band-rule': spec.filet === 'encre' ? fg : spec.filet === 'accent' ? acc : B,
      '--ef-band-acc': under, '--ef-logo': logo, '--ef-logo-ink': logoInk,
      ...(spec.famille === 'compact' ? { '--ef-on': inkOn(acc), '--ef-bandt': mix(B, fg, 0.78) } : {})
    };
  }
  // Vignette d'une variation : bandeau, texte du bandeau, filet, soulignement, logo, accent.
  function thumb(spec) {
    if (spec.css) return spec.css;
    const t = tokens(spec, false);
    return [t['--ef-band'], t['--ef-band-fg'], t['--ef-band-rule'], t['--ef-band-acc'], t['--ef-logo'], spec.accent];
  }
  // (Réglages personnels compris.)
  function paintThumb(prev, id) {
    const base = specOf(id);
    const own = custom[id] || {};
    const colours = ['band', 'accent', 'fond', 'filet'].some((k) => own[k]);
    const spec = colours ? { ...base, ...own, css: null } : base;
    const c = thumb(spec);
    const soft = spec.famille === 'doux' ? softTokens(spec, false) : null;
    const F = soft ? { page: soft['--ef-page'], bg: '#ffffff', ink: soft['--ef-ink'], line: soft['--ef-line'] } : (FONDS[spec.fond] || FONDS.gris)[1];
    prev.dataset.famille = spec.famille || 'moderne';
    const vars = { band: c[0], fg: c[1], rule: c[2], under: c[3], logo: c[4], acc: c[5], page: F.page, bg: F.bg, ink: F.ink, line: F.line };
    for (const [k, v] of Object.entries(vars)) prev.style.setProperty('--m-' + k, v);
  }
  const isVariant = (id) => VARIANTS.some(([v]) => v === id);

  // Réglages visuels de l'onglet « Aspect » remplacés tant qu'un thème moderne est choisi (ceux de disposition,
  // densité, taille des icônes, info-bulles, restent ceux de l'utilisateur).
  const LOOK_BASE = {
    uiOnglets: 'onglets', uiFond: 'uni', uiOmbre: 'douce', uiPapier: 'lisse', uiIcons: 'trait', uiFamille: 'familles',
    uiButtons: 'plats', uiWindows: 'ombre', uiAnim: 'discretes', uiAccueilFond: 'uni', uiArbre: 'sobre',
    uiDefil: 'fines', uiMenus: 'doux', uiControles: 'theme', uiLogo: 'couleurs'
  };
  // Thèmes doux : info-bulles aux couleurs du thème, animations souples. Compacts : groupes d'outils sans nom.
  const LOOKS = {
    moderne: LOOK_BASE,
    doux: { ...LOOK_BASE, uiAnim: 'douces' },
    compact: { ...LOOK_BASE, uiGroupes: 'masques' }
  };

  // Sans choix enregistré : thème moderne Standard (voir aussi firstChoice, pour les installations
  // antérieures qui avaient réglé un thème classique).
  let on = true;
  let variant = 'standard';
  let chosen = false;
  // Dernière variation choisie dans chaque famille.
  let last = {};
  // Icônes des outils dans les thèmes modernes : « biseau » (moderne-biseau.js) ou « moderne » (les filaires).
  const ICONES = ['biseau', 'moderne'];
  let icones = 'biseau';
  const jeuOf = (famille) => (famille === 'moderne' ? icones : famille);
  // Réglages personnels, par variation : { band, accent, fond, filet, hauteur, police, titres }.
  let custom = {};
  const cleanCustom = (c) => {
    const o = {};
    if (!c || typeof c !== 'object') return o;
    for (const k of ['band', 'accent']) if (HEX.test(c[k] || '')) o[k] = c[k].toLowerCase();
    if (FONDS[c.fond]) o.fond = c.fond;
    if (FILETS.some(([v]) => v === c.filet)) o.filet = c.filet;
    if (HAUTEURS.some(([v]) => v === c.hauteur)) o.hauteur = c.hauteur;
    if (POLICES.includes(c.police)) o.police = c.police;
    if (TITRES.includes(c.titres)) o.titres = c.titres;
    return o;
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      chosen = true;
      on = !!saved.on;
      if (isVariant(saved.variant)) variant = saved.variant;
      if (ICONES.includes(saved.icones)) icones = saved.icones;
      if (saved.last && typeof saved.last === 'object') for (const [f, id] of Object.entries(saved.last)) if (isVariant(id) && familyOf(id) === f) last[f] = id;
      if (saved.custom && typeof saved.custom === 'object') {
        for (const [id, c] of Object.entries(saved.custom)) if (isVariant(id) && Object.keys(cleanCustom(c)).length) custom[id] = cleanCustom(c);
      }
    }
  } catch { /* stockage indisponible */ }

  // Variables posées sur :root pour la variation en cours (rien pour une des quatre premières sans réglage
  // de couleur : moderne.css les donne).
  let inline = [];
  function paint() {
    const style = {};
    if (on) {
      const base = specOf(variant);
      const own = custom[variant] || {};
      const spec = { ...base, ...own };
      if (!base.css || ['band', 'accent', 'fond', 'filet'].some((k) => own[k])) Object.assign(style, tokens(spec, root.dataset.theme === 'dark'));
      const h = HAUTEURS.find(([v]) => v === own.hauteur);
      if (h) style['--ef-band-h'] = h[2] + 'px';
      if (own.police) style['--ef-fu'] = fontStack(own.police);
      if (own.titres) style['--ef-fh'] = fontStack(own.titres);
    }
    for (const k of inline) if (!(k in style)) root.style.removeProperty(k);
    for (const [k, v] of Object.entries(style)) root.style.setProperty(k, v);
    // Couleurs du logo (logo.js), d'après le bandeau et l'accent du thème.
    if (on && window.FTLogo) {
      const cs = getComputedStyle(root);
      const [bandeau, logo, encre] = [['--ef-band', '#0e0f11'], ['--ef-logo', '#c8102e'], ['--ef-logo-ink', '#ffffff']].map(([k, other]) => { const v = cs.getPropertyValue(k).trim(); return HEX.test(v) ? v : other; });
      for (const [k, v] of Object.entries(window.FTLogo.tons(bandeau, logo, encre))) { style['--ef-logo-' + k] = String(v); root.style.setProperty('--ef-logo-' + k, String(v)); }
    }
    inline = Object.keys(style);
  }
  // Mode jour / nuit : couleurs recalculées.
  new MutationObserver(() => { if (inline.length) paint(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  function forceLook() {
    if (!on) return;
    for (const [k, v] of Object.entries(LOOKS[familyOf(variant)])) if (root.dataset[k] !== v) root.dataset[k] = v;
  }
  // Le thème du logiciel repose ses réglages à chaque changement (mode jour / nuit, thème, aspect) : ceux
  // des thèmes modernes sont remis aussitôt, avant l'affichage.
  new MutationObserver(forceLook).observe(root, { attributes: true, attributeFilter: Object.keys(LOOKS.compact).map((k) => 'data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())) });

  let started = false;
  let shown = '';
  function apply() {
    const famille = on ? familyOf(variant) : 'classique';
    if (on) root.dataset.moderne = variant;
    else delete root.dataset.moderne;
    if (on && famille !== 'moderne') root.dataset.famille = famille;
    else delete root.dataset.famille;
    if (on) root.dataset.icones = jeuOf(famille);
    else delete root.dataset.icones;
    paint();
    // (D'une famille à l'autre, les réglages de l'aspect que la nouvelle ne remplace pas sont remis.)
    if (started && window.FTCustomize && famille !== shown) window.FTCustomize.apply();
    forceLook();
    started = true;
    shown = famille;
    if (window.FTModerneIcones) window.FTModerneIcones.apply(on, jeuOf(famille));
    assistIcon(famille);
    renderChoice();
  }

  function save() {
    chosen = true;
    const out = { on, variant };
    if (Object.keys(last).some((f) => last[f] !== variant)) out.last = last;
    if (icones !== 'biseau') out.icones = icones;
    if (Object.keys(custom).length) out.custom = custom;
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* stockage indisponible */ }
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
    if (on && (familyOf(variant) !== 'moderne' || Object.keys(last).length)) last[familyOf(variant)] = variant;
    save();
    apply();
  }

  function setIcones(jeu) {
    if (!ICONES.includes(jeu)) return;
    icones = jeu;
    save();
    apply();
  }

  // Une famille : sa dernière variation choisie, sinon la première.
  function setFamily(famille) {
    if (famille === 'classique') { set(false); return; }
    if (familyOf(variant) === famille) { set(true); return; }
    if (!last[familyOf(variant)]) last[familyOf(variant)] = variant;
    set(true, last[famille] || VARIANTS.find(([id]) => familyOf(id) === famille)[0]);
  }

  // ----- Choix dans « Thème du logiciel » -----
  const dialog = document.getElementById('custom-dialog');
  const choice = dialog && dialog.querySelector('.md-choice');
  const panel = document.getElementById('md-panel');
  const grid = document.getElementById('md-grid');
  if (choice && panel && grid) {
    for (const [id, name, hint] of VARIANTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'theme-card';
      b.dataset.variant = id;
      const prev = document.createElement('span');
      prev.className = 'md-prev';
      prev.setAttribute('aria-hidden', 'true');
      paintThumb(prev, id);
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
      if (b) setFamily(b.dataset.famille);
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

  // ----- Icônes des outils (thèmes modernes) : chaque bouton montre trois dessins de son jeu -----
  const jeux = dialog && dialog.querySelector('.md-jeux');
  if (jeux && window.FTModerneIcones) {
    for (const b of jeux.querySelectorAll('button[data-jeu]')) {
      const set = window.FTModerneIcones.JEUX[b.dataset.jeu];
      if (set) b.insertAdjacentHTML('afterbegin', ['table', 'image', 'highlight'].map((k) => `<svg class="ef-ic" data-trait="${b.dataset.jeu}" viewBox="0 0 20 20" aria-hidden="true">${set.TOOLS[k]}</svg>`).join(''));
    }
    jeux.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-jeu]');
      if (b) setIcones(b.dataset.jeu);
    });
  }

  // ----- Personnaliser la variation en cours -----
  const perso = document.getElementById('md-perso');
  const persoTitle = perso && perso.querySelector('.md-perso-title');
  const DEFAULTS = {
    moderne: { hauteur: 'normale', police: 'Inter', titres: 'Inter Tight' },
    doux: { police: 'Nunito', titres: 'Nunito' },
    compact: { police: 'Archivo', titres: 'Archivo' }
  };
  // Réglages proposés : ceux du bandeau n'existent que dans les thèmes modernes.
  const BAND_LABEL = { moderne: 'Bandeau', doux: 'Fond', compact: 'Colonne' };
  const HIDDEN = { moderne: [], doux: ['fond', 'filet', 'hauteur'], compact: ['filet', 'hauteur'] };
  if (perso) {
    const fields = perso.querySelector('.md-perso-grid');
    const field = (label, k, control) => {
      control.dataset.k = k;
      const l = document.createElement('label');
      l.className = 'custom-field';
      l.append(label, control);
      fields.append(l);
    };
    const select = (list) => {
      const sel = document.createElement('select');
      for (const [v, t] of list) sel.append(new Option(t, v));
      return sel;
    };
    const colour = () => { const i = document.createElement('input'); i.type = 'color'; return i; };
    field('Bandeau', 'band', colour());
    field('Accent', 'accent', colour());
    field('Fond', 'fond', select(Object.entries(FONDS).map(([v, f]) => [v, f[0]])));
    field('Filet sous le bandeau', 'filet', select(FILETS));
    field('Hauteur du bandeau', 'hauteur', select(HAUTEURS));
    field('Police de l\'interface', 'police', select(POLICES.map((f) => [f, f])));
    field('Police des titres', 'titres', select(TITRES.map((f) => [f, f])));
    const update = (e, store) => {
      const k = e.target.dataset.k;
      if (!k) return;
      const base = { ...DEFAULTS[familyOf(variant)], ...specOf(variant) };
      const own = { ...(custom[variant] || {}) };
      if (e.target.value === base[k]) delete own[k];
      else own[k] = e.target.value;
      if (Object.keys(cleanCustom(own)).length) custom[variant] = cleanCustom(own);
      else delete custom[variant];
      paint();
      renderChoice();
      if (store) save();
    };
    perso.addEventListener('input', (e) => update(e, false));
    perso.addEventListener('change', (e) => update(e, true));
    perso.querySelector('.md-reset').addEventListener('click', () => {
      delete custom[variant];
      save();
      apply();
    });
  }
  function renderPerso() {
    if (!perso) return;
    const name = (VARIANTS.find(([v]) => v === variant) || VARIANTS[0])[1];
    persoTitle.textContent = `Personnaliser « ${name} »`;
    const famille = familyOf(variant);
    const values = { ...DEFAULTS[famille], ...specOf(variant), ...(custom[variant] || {}) };
    for (const c of perso.querySelectorAll('[data-k]')) {
      const label = c.closest('label');
      label.hidden = HIDDEN[famille].includes(c.dataset.k);
      if (c.dataset.k === 'band') label.firstChild.data = BAND_LABEL[famille];
      if (document.activeElement !== c) c.value = values[c.dataset.k];
    }
    perso.querySelector('.md-reset').disabled = !custom[variant];
  }

  function renderChoice() {
    if (!choice || !panel) return;
    for (const b of grid.querySelectorAll('button[data-variant]')) paintThumb(b.querySelector('.md-prev'), b.dataset.variant);
    renderPerso();
    for (const b of choice.querySelectorAll('button[data-famille]')) b.setAttribute('aria-pressed', String(b.dataset.famille === (on ? familyOf(variant) : 'classique')));
    for (const b of grid.querySelectorAll('button[data-variant]')) {
      const current = on && b.dataset.variant === variant;
      b.hidden = familyOf(b.dataset.variant) !== familyOf(variant);
      b.classList.toggle('on', current);
      b.setAttribute('aria-pressed', String(current));
    }
    panel.hidden = !on;
    if (jeux) {
      jeux.hidden = familyOf(variant) !== 'moderne';
      for (const b of jeux.querySelectorAll('button[data-jeu]')) b.setAttribute('aria-pressed', String(b.dataset.jeu === icones));
    }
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
    b.innerHTML = '<svg class="ef-ic" viewBox="0 0 20 20" aria-hidden="true"></svg><span>Aide au texte</span>';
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
  const iconGroup = dialog && dialog.querySelector('.modal-actions .md-icone');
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

  // (Icône de ce bouton : celle du jeu de la famille.)
  function assistIcon(famille) {
    const svg = document.querySelector('#ef-assist > svg');
    const jeu = window.FTModerneIcones && window.FTModerneIcones.JEUX[jeuOf(famille)];
    if (svg && jeu) svg.innerHTML = jeu.TOOLS.assist;
  }

  apply();
  window.FTModerne = {
    set,
    get: () => on,
    variant: () => variant,
    famille: () => (on ? familyOf(variant) : 'classique'),
    setFamily,
    // Icônes des outils des thèmes modernes : « biseau » ou « moderne » (filaires).
    icones: () => icones,
    setIcones,
    variants: () => VARIANTS.map(([id, name]) => ({ id, name, famille: familyOf(id) })),
    // Réglages personnels de la variation en cours ({} si aucun).
    custom: () => ({ ...(custom[variant] || {}) }),
    firstChoice,
    // Après le démarrage (app.js) : les icônes des outils posés entre-temps.
    refresh() { if (on && window.FTModerneIcones) window.FTModerneIcones.apply(true, jeuOf(familyOf(variant))); }
  };
})();
