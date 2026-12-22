// Texte à côté d'un objet : largeur minimale. Comme dans Word, le texte ne s'écrit pas dans une bande plus
// étroite que 2,54 cm (un mot ou une syllabe par ligne) : l'objet prend alors toute la largeur, et le texte
// passe au-dessus et en dessous. Un objet centré garde du texte sur un seul côté : la bande doit y être plus large.
// Rien n'est écrit dans le document : la marge posée est une marque d'affichage (data-pm-plein, styles.css),
// calculée d'après la largeur affichée. Sert à l'écran (moteur/visibles.js) et aux exports imprimés (pdf.js, livre.js).
(() => {
  const FULL = 'data-pm-plein';
  const OUT = 'data-pm-out';
  const SIDE = '[data-wrap="gauche"], [data-wrap="droite"]';
  const MIN = 96;             // px : 2,54 cm
  const NARROW = 0.4;         // au plus cette part de la largeur (colonne, case de tableau)
  const CENTRED = 0.3;        // objet centré : part de la largeur que doit avoir le texte
  const px = (v) => parseFloat(v) || 0;

  // Marge du côté du texte, sans la marque.
  const margin = (el, cs) => (el.classList.contains('ft-image') || el.matches('#editor > *') ? 1.6 : 1.3) * px(cs.fontSize);

  // Autre objet à côté du texte, accroché tout près, qui tiendrait dans la bande : ils restent côte à côte.
  function paired(el, rest, zoom) {
    const fits = (x) => {
      if (x === el || x.contains(el) || el.contains(x)) return false;
      const w = x.getBoundingClientRect().width / zoom;
      return w > 0 && w <= rest;
    };
    const near = (b) => b && (b.matches(SIDE) ? [b] : [...b.querySelectorAll(SIDE)]).some(fits);
    if (el.parentElement.id !== 'editor' && near(el.parentElement)) return true;
    let top = el;
    while (top.parentElement && top.parentElement.id !== 'editor') top = top.parentElement;
    const next = (b, way) => { do b = b[way]; while (b && b.classList.contains('ft-pg-gap')); return b; };
    return near(next(top, 'previousElementSibling')) || near(next(top, 'nextElementSibling'));
  }

  // Marge à poser (px), ou null.
  function wanted(el) {
    const parent = el.parentElement;
    const cs = getComputedStyle(el);
    if (!parent || cs.float === 'none' || el.hasAttribute('data-deborde') || el.hasAttribute('data-seul')) return null;
    const zoom = el.currentCSSZoom || 1;
    const w = el.getBoundingClientRect().width / zoom;
    if (!w) return null;
    const ps = getComputedStyle(parent);
    const width = parent.clientWidth - px(ps.paddingLeft) - px(ps.paddingRight);
    const gap = px(el.dataset.wrap === 'droite' ? cs.marginRight : cs.marginLeft);
    const rest = width - w - gap;
    const text = rest - margin(el, cs);
    const centred = gap > 8 && Math.abs(gap - rest) < 0.06 * width;
    const min = Math.max(Math.min(MIN, NARROW * width), centred ? CENTRED * width : 0);
    // (Objet de la largeur du texte : sa marge le ferait dépasser, et il passerait sous la ligne où il est accroché.)
    if (rest < -1 || text >= min || paired(el, rest, zoom)) return null;
    return rest - 0.5;
  }

  // Objets de root (ou root lui-même) : renvoie vrai si l'un d'eux change. (Objet affiché en haut de la page
  // suivante, data-pm-out : la marque est celle qu'il aurait avec sa ligne ; sa place en tient compte.)
  function fill(root) {
    let changed = false;
    const list = root.matches(SIDE) ? [root] : root.querySelectorAll(SIDE);
    for (const el of list) {
      if (el.closest('.ft-pg-gap')) continue;
      const out = el.getAttribute(OUT);
      if (out !== null) el.removeAttribute(OUT);
      const m = wanted(el);
      if (out !== null) el.setAttribute(OUT, out);
      const value = m === null ? null : m.toFixed(2) + 'px';
      const was = el.getAttribute(FULL);
      if (value === was || (value && was && Math.abs(px(value) - px(was)) < 0.3)) continue;
      if (value === null) el.removeAttribute(FULL); else el.setAttribute(FULL, value);
      changed = true;
    }
    return changed;
  }

  window.FTCote = { fill, margin };
})();
