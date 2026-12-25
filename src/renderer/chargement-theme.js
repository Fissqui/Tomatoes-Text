// Couleurs de la fenêtre de chargement : relevées sur le thème du logiciel à chaque changement (thème,
// variation, réglages personnels, mode jour / nuit) et enregistrées pour le lancement suivant.
(function () {
  const api = window.frameText || {};
  if (!api.splashColors) return;
  const root = document.documentElement;
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });

  // Couleur d'une variable CSS, en #rrggbb ('' si elle n'est pas définie).
  function hex(cs, name) {
    const v = cs.getPropertyValue(name).trim();
    if (!v || !CSS.supports('color', v)) return '';
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 1, 1);
    return '#' + [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('');
  }
  function colors() {
    const cs = getComputedStyle(root);
    const g = (name, other) => hex(cs, name) || other;
    if (root.dataset.moderne) {
      const accent = g('--ef-band-acc', '#c8102e');
      return { fond: g('--ef-band', '#0e0f11'), texte: g('--ef-band-fg', '#ffffff'), accent, logo: g('--ef-logo', '#c8102e'), encre: g('--ef-logo-ink', '#ffffff'), page: g('--ef-page', '#eeeff1'), tomate: false };
    }
    // Thèmes classiques : couleurs du menu de gauche, rouge du logo, logo à la tomate.
    const tomate = g('--brand-tomato', '#c8402c');
    return { fond: g('--sidebar-bg', '#f4f1ea'), texte: g('--text', '#2b2823'), accent: tomate, logo: tomate, encre: '#ffffff', page: g('--bg', '#f4f1ea'), tomate: true };
  }
  let last = '';
  let timer = 0;
  function send() {
    const c = colors();
    const key = JSON.stringify(c);
    if (key === last) return;
    last = key;
    api.splashColors(c).catch(() => { last = ''; });
  }
  function later() {
    clearTimeout(timer);
    timer = setTimeout(send, 600);
  }
  new MutationObserver(later).observe(root, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-moderne', 'data-paper'] });
  later();
})();
