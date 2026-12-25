// Logo du logiciel : un paragraphe de quatre lignes qui forment un disque, la troisième s'arrête avant la fin.
// Un seul dessin pour le bandeau (moderne-icones.js), la fenêtre de chargement (chargement.js), l'icône du
// logiciel et celle des documents (scripts/icone-logiciel.js et scripts/icone-fichier.js).
(function () {
  // ----- Dessin -----
  const r2 = (n) => Math.round(n * 100) / 100;
  // Tracé du disque : centre (x, y), hauteur d'une ligne et blanc entre deux lignes.
  function signe(x, y, ligne, blanc) {
    const R = (4 * ligne + 3 * blanc) / 2;
    const demi = (v) => Math.sqrt(Math.max(0, R * R - v * v));
    const p = (dx, dy) => `${r2(x + dx)} ${r2(y + dy)}`;
    const fin = R * 0.21; // la troisième ligne s'arrête là (droite du centre), en arrondi
    let d = '';
    for (let i = 0; i < 4; i++) {
      const h = -R + i * (ligne + blanc);
      const b = h + ligne;
      const court = i === 2;
      const droite = court
        ? `H${r2(x + fin)}A${r2(ligne / 2)} ${r2(ligne / 2)} 0 0 1 ${p(fin, b)}`
        : `H${r2(x + demi(h))}A${r2(R)} ${r2(R)} 0 0 1 ${p(demi(b), b)}`;
      d += `M${p(-demi(h), h)}${droite}H${r2(x - demi(b))}A${r2(R)} ${r2(R)} 0 0 1 ${p(-demi(h), h)}Z`;
    }
    return d;
  }

  // Carré et signe. c : couleurs (haut, bas, lisere, opacite, clair, vif) ; id : préfixe des dégradés ;
  // ligne, blanc : mesures du signe ; dx : décalage du signe ; s : côté du dessin ; coin : arrondi du carré ;
  // filet : épaisseur du liseré ; doux : adoucissement des angles des lignes.
  function dessin(c, { id = 'ft-logo', s = 512, ligne = 64, blanc = 24, dx = 0, coin = s * 0.227, filet = 6, doux = 7 } = {}) {
    const R = (4 * ligne + 3 * blanc) / 2;
    const m = s / 2 + dx;
    const stop = (v, o) => `<stop${o ? ' offset="1"' : ''} style="stop-color:${v}"/>`;
    return `<defs><linearGradient id="${id}-fond" x1="0" y1="0" x2="0" y2="1">${stop(c.haut)}${stop(c.bas, 1)}</linearGradient>`
      + `<linearGradient id="${id}-signe" gradientUnits="userSpaceOnUse" x1="${r2(m - R * 0.84)}" y1="${r2(m - R)}" x2="${r2(m + R * 0.89)}" y2="${r2(m + R * 1.04)}">${stop(c.clair)}${stop(c.vif, 1)}</linearGradient></defs>`
      + `<rect width="${s}" height="${s}" rx="${r2(coin)}" fill="url(#${id}-fond)"/>`
      + `<path d="${signe(m, m, ligne, blanc)}" fill="url(#${id}-signe)"${doux ? ` stroke="url(#${id}-signe)" stroke-width="${doux}" stroke-linejoin="round"` : ''}/>`
      + (filet ? `<rect x="${filet / 2}" y="${filet / 2}" width="${s - filet}" height="${s - filet}" rx="${r2(coin - filet / 2)}" fill="none" stroke-width="${filet}" style="stroke:${c.lisere};stroke-opacity:${c.opacite}"/>` : '');
  }

  // ----- Couleurs -----
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const B = rgb(b); return hex(rgb(a).map((v, i) => v + (B[i] - v) * t)); };
  const lum = (h) => {
    const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  function hsl(h) {
    const [r, g, b] = rgb(h).map((v) => v / 255);
    const M = Math.max(r, g, b);
    const m = Math.min(r, g, b);
    const d = M - m;
    const l = (M + m) / 2;
    const t = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [t * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
  }
  function deHsl([t, s, l]) {
    const f = (n) => { const k = (n + t / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return hex([f(0), f(8), f(4)]);
  }
  // Couleurs du logo sur un bandeau. logo : couleur de l'accent, ou du texte du bandeau quand les deux se
  // confondent (le carré prend alors cette couleur et le signe celle du bandeau, encre).
  function tons(bandeau, logo, encre) {
    const inverse = lum(logo) > 0.8 || lum(logo) < 0.01;
    const A = inverse ? encre : logo;
    const [haut, bas] = inverse ? [logo, mix(logo, lum(logo) > 0.5 ? '#1c2434' : '#000000', 0.06)]
      : lum(bandeau) > 0.4 ? [mix('#20222a', A, 0.06), mix('#101116', A, 0.04)]
        : [mix(bandeau, '#ffffff', 0.08), mix(bandeau, '#000000', lum(bandeau) < 0.01 ? 0 : 0.3)];
    const nuit = lum(haut) < 0.4;
    const fond = mix(haut, bas, 0.5);
    let [t, s, l] = hsl(A);
    const vif = () => deHsl([t, s, l]);
    for (let i = 0; i < 40 && (contrast(vif(), fond) < 3.6 || contrast(vif(), haut) < 3.1); i++) l = Math.max(0, Math.min(1, l + (nuit ? 0.015 : -0.015)));
    // Haut du dégradé : plus clair, et tiré vers l'orangé pour les rouges.
    const chaud = t >= 320 || t <= 40;
    const clair = deHsl([(t + (chaud ? 24 : 346)) % 360, Math.min(1, s * 1.15), Math.min(0.82, l + 0.18)]);
    return { haut, bas, lisere: nuit ? '#ffffff' : '#000000', opacite: nuit ? 0.12 : 0.1, clair, vif: vif() };
  }

  // Couleurs de l'icône du logiciel.
  const ICONE = { haut: '#20222a', bas: '#101116', lisere: '#ffffff', opacite: 0.12, clair: '#ff7a52', vif: '#e0183f' };

  const FTLogo = { signe, dessin, tons, ICONE };
  if (typeof module !== 'undefined' && module.exports) module.exports = FTLogo;
  else window.FTLogo = FTLogo;
})();
