// Dessin de la fenêtre de chargement : la barre oblique du logo monte dans sa rainure, les étapes se cochent
// quand elle les dépasse. Tous les tons sont calculés à partir de cinq couleurs du thème (fond, texte,
// accent, logo, encre du logo). Le processus principal (src/chargement.js) appelle etape(n) et fin().
(function () {
  const W = 640;
  const H = 360;
  const X0 = 244;     // bas de la barre
  const LARGEUR = 48;
  const ARETE = 17;   // arête du biseau
  const ETAPES = [['Réglages', 52], ['Interface', 132], ['Projets', 212], ['Document', 292]];
  const PASSE = 6;    // la barre dépasse une étape de 6 px : étape cochée

  const query = new URLSearchParams(location.search);
  let c = { fond: '#0e0f11', texte: '#ffffff', accent: '#c8102e', logo: '#c8102e', encre: '#ffffff' };
  try { c = { ...c, ...JSON.parse(query.get('couleurs')) }; } catch { /* couleurs du thème Standard */ }

  // ----- Couleurs -----
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const B = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const lum = (h) => {
    const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const F = c.fond;
  const T = c.texte;
  const A = contrast(c.accent, F) >= 1.7 ? c.accent : T;
  const blanc = (t) => mix(F, '#ffffff', t);
  const noir = (t) => mix(F, '#000000', t);
  const encre = (t) => mix(F, '#1c2434', t);
  const clair = lum(F) > 0.4;
  const sombre = lum(F) < 0.035;
  // Fond (gauche, droite), rainure, filets, ombre : fond clair, très sombre, ou couleur franche.
  const ton = clair
    ? { f1: blanc(0.5), f2: encre(0.025), d1: encre(0.035), d2: encre(0.065), g0: encre(0.15), g1: encre(0.125), g2: encre(0.1), bg: encre(0.2), bd: blanc(0.9), ombre: 0.13, trame: '#30343c' }
    : sombre
      ? { f1: blanc(0.03), f2: noir(0.03), d1: blanc(0.055), d2: blanc(0.033), g0: noir(0.32), g1: noir(0.2), g2: noir(0.06), bg: blanc(0.08), bd: blanc(0.1), ombre: 0.28, trame: '#ffffff' }
      : { f1: blanc(0.03), f2: noir(0.04), d1: noir(0.05), d2: noir(0.13), g0: noir(0.27), g1: noir(0.23), g2: noir(0.19), bg: blanc(0.1), bd: blanc(0.12), ombre: 0.2, trame: '#ffffff' };
  const pale = lum(A) > 0.8;
  const acc = pale
    ? { a0: A, a1: A, a2: mix(A, F, 0.06), a3: mix(A, F, 0.12) }
    : { a0: mix(A, '#ffffff', 0.16), a1: mix(A, '#ffffff', 0.06), a2: mix(A, '#000000', 0.04), a3: mix(A, '#000000', 0.1) };
  const coche = contrast('#ffffff', acc.a2) >= 2.6 ? '#ffffff' : contrast(F, acc.a2) >= 3 ? F : '#111214';
  // Texte secondaire : aussi discret que le permet un contraste de 4,2.
  let part = clair ? 0.68 : 0.62;
  while (part < 1 && contrast(mix(F, T, part), F) < 4.2) part += 0.04;
  const attenue = mix(F, T, Math.min(1, part));
  const fait = mix(F, T, Math.max(0.86, Math.min(1, part + 0.08)));
  const trait = mix(F, T, clair ? 0.3 : 0.25);

  // ----- Géométrie : d = écart au bord gauche de la barre, h = hauteur depuis le bas -----
  const pt = (h, d) => `${(X0 + d + h * 2 / 3).toFixed(2)},${H - h}`;
  const poly = (...points) => points.map(([h, d]) => pt(h, d)).join(' ');
  const L = LARGEUR;
  const cran = (x, y) => `M${x + 5} ${y - 8}h16l-10.6 16h-16z`;
  const LOGO = 'M68 96h224v56H68zM152 152h56v126l-56 84zM377.33 72h64L196 440h-64z';
  const grad = (id, a, b, dir) => `<linearGradient id="${id}" ${dir || 'x1="0" y1="0" x2="0" y2="1"'}><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const texte = (s) => String(s || '').replace(/[&<>]/g, '');
  const logo = c.tomate
    ? '<image href="../assets/icon.png" x="-6" y="-8" width="68" height="68"/>'
    : `<rect y="3" width="54" height="54" rx="9" fill="#000" opacity="${ton.ombre}" filter="url(#flou2)"/>
      <rect width="54" height="54" rx="8.5" fill="${c.logo}"/>
      <rect x=".5" y=".5" width="53" height="53" rx="8" fill="none" stroke="#fff" stroke-opacity=".12"/>
      <path transform="scale(${54 / 512})" fill="${c.encre}" d="${LOGO}"/>`;
  // La barre est dessinée la pointe à la hauteur 0 et glisse le long de sa pente ; son bas reste hors de la fenêtre.
  const bas = -H - 40;
  const box = document.getElementById('chargement');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
    ${grad('gauche', ton.f1, ton.f2, 'x1="0" y1="0" x2=".45" y2="1"')}${grad('droite', ton.d1, ton.d2, 'x1="1" y1="0" x2=".3" y2="1"')}
    ${grad('case', acc.a1, acc.a2)}${grad('vide', ton.g0, ton.g1)}
    <linearGradient id="rainure" gradientUnits="userSpaceOnUse" x1="${X0}" y1="${H}" x2="${X0 + L * 0.69}" y2="${H + L * 0.46}"><stop stop-color="${ton.g0}"/><stop offset=".45" stop-color="${ton.g1}"/><stop offset="1" stop-color="${ton.g2}"/></linearGradient>
    <linearGradient id="reflet" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <pattern id="trame" width="12" height="18" patternUnits="userSpaceOnUse"><path d="M-3 22.5L15 -4.5M-15 22.5L3 -4.5M9 22.5L27 -4.5" stroke="${ton.trame}" stroke-opacity=".025" fill="none"/></pattern>
    <linearGradient id="fondu"><stop offset=".35" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
    <mask id="masque"><rect width="${W}" height="${H}" fill="url(#fondu)"/></mask>
    <clipPath id="cote"><polygon points="${pt(0, L)} ${pt(H, L)} ${W},0 ${W},${H}"/></clipPath>
    <clipPath id="corps"><polygon points="${poly([bas, 0], [0, 0], [0, L], [bas, L])}"/></clipPath>
    <filter id="flou" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="flou2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter></defs>
    <rect width="${W}" height="${H}" fill="url(#gauche)"/>
    <g clip-path="url(#cote)"><rect width="${W}" height="${H}" fill="url(#droite)"/><rect width="${W}" height="${H}" fill="url(#trame)" mask="url(#masque)"/>
      <polygon points="${poly([-20, L - 10], [H + 20, L - 10], [H + 20, L + 4], [-20, L + 4])}" fill="#000" opacity="${ton.ombre * 0.55}" filter="url(#flou)"/></g>
    <polygon points="${poly([-4, 0], [H + 4, 0], [H + 4, L], [-4, L])}" fill="url(#rainure)"/>
    <path d="M${pt(-4, -0.5)}L${pt(H + 4, -0.5)}" stroke="${ton.bg}"/><path d="M${pt(-4, L + 0.5)}L${pt(H + 4, L + 0.5)}" stroke="${ton.bd}"/>
    <g id="barre">
      <polygon points="${poly([bas, 10], [-6, 10], [-6, L + 7], [bas, L + 7])}" fill="#000" opacity="${ton.ombre}" filter="url(#flou)"/>
      <polygon points="${poly([bas, 0], [0, 0], [-5, ARETE], [bas, ARETE])}" fill="${mix(acc.a0, acc.a1, 0.5)}"/>
      <polygon points="${poly([bas, ARETE], [-5, ARETE], [0, L], [bas, L])}" fill="${mix(acc.a2, acc.a3, 0.4)}"/>
      <polygon points="${poly([0, 0], [0, L], [-5, ARETE])}" fill="${acc.a0}"/>
      <g clip-path="url(#corps)"><polygon id="lueur" points="${poly([-70, 0], [0, 0], [0, L], [-70, L])}" fill="url(#reflet)"/></g>
      <path d="M${pt(bas, ARETE)}L${pt(-5, ARETE)}" stroke="#fff" stroke-opacity=".18" fill="none"/>
      <path d="M${pt(bas, 0.5)}L${pt(0, 0.5)}L${pt(0, L - 0.5)}" stroke="#fff" stroke-opacity=".22" fill="none"/>
    </g>
    ${ETAPES.map(([nom, h]) => {
      const x = X0 + L + h * 2 / 3 + 20;
      const y = H - h;
      return `<g class="ligne"><path class="attache" d="M${x - 19} ${y}h12" stroke-width="1.5"/><path class="cran" d="${cran(x, y)}" stroke-linejoin="round"/>
        <path class="coche" d="M${x + 3.4} ${y + 0.4}l3 3 6-6.6" fill="none" stroke="${coche}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <text class="etape" x="${x + 31}" y="${y + 4.8}">${nom}</text></g>`;
    }).join('')}
    <g transform="translate(36 36)">${logo}</g>
    <text x="35" y="140" class="nom" fill="${T}">Tomatoes Text</text><text x="37" y="164" class="sous" fill="${attenue}">Rédaction de notes et de textes</text>
    <text x="35" y="301" class="pct" fill="${T}"></text><text x="37" y="325" class="version" fill="${attenue}">${texte(query.get('version'))}</text></svg>`;

  // ----- Avancée -----
  const barre = document.getElementById('barre');
  const lueur = document.getElementById('lueur');
  const pct = box.querySelector('.pct');
  const lignes = [...box.querySelectorAll('.ligne')];
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Part de la barre à laquelle l'étape i est cochée.
  const seuil = (i) => (ETAPES[i][1] + PASSE) / H * 100;
  let etape = 0;
  let debut = performance.now(); // de l'étape en cours
  let fini = false;
  let p = 0;
  let faites = -1;
  let affiche = -1;

  function dessine(t) {
    const h = p / 100 * H;
    barre.setAttribute('transform', `translate(${(h * 2 / 3).toFixed(2)} ${(-h).toFixed(2)})`);
    if (calme) lueur.setAttribute('visibility', 'hidden');
    else { const g = ((t % 1600) / 1600) * 620 - 120 - h; lueur.setAttribute('transform', `translate(${(g * 2 / 3).toFixed(2)} ${(-g).toFixed(2)})`); }
    const n = Math.round(p);
    if (n !== affiche) { affiche = n; pct.textContent = n + ' %'; box.setAttribute('aria-valuenow', n); }
    const k = ETAPES.filter((_, i) => p >= seuil(i)).length;
    if (k === faites) return;
    faites = k;
    lignes.forEach((g, i) => {
      const ok = i < k;
      const cours = i === k;
      const [attache, cranEl, cocheEl, nom] = g.children;
      attache.setAttribute('stroke', ok ? acc.a1 : trait);
      cranEl.setAttribute('fill', ok ? 'url(#case)' : 'url(#vide)');
      cranEl.setAttribute('stroke', ok ? acc.a0 : cours ? acc.a1 : trait);
      cocheEl.setAttribute('visibility', ok ? 'visible' : 'hidden');
      nom.setAttribute('fill', cours ? T : ok ? fait : attenue);
      nom.classList.toggle('cours', cours);
    });
  }

  // Une étape commencée : la barre rejoint la fin de la précédente, puis avance de plus en plus lentement sans
  // atteindre le seuil de la sienne. Une étape n'est donc cochée qu'une fois terminée.
  function but(t) {
    if (fini) return 100;
    const de = etape ? seuil(etape - 1) + 1 : 0;
    const a = seuil(etape) - 2;
    return de + (a - de) * (1 - Math.exp(-(t - debut) / 900));
  }
  let avant = performance.now();
  function image(t) {
    const dt = Math.min(100, Math.max(0, t - avant));
    avant = t;
    p += (but(t) - p) * (1 - Math.exp(-dt / (fini ? 45 : 90)));
    if (fini && p > 99.4) p = 100;
    dessine(t);
    requestAnimationFrame(image);
  }
  dessine(avant);
  requestAnimationFrame(image);

  window.FTChargement = {
    etape(n) {
      const i = Math.max(0, Math.min(ETAPES.length - 1, Number(n) || 0));
      if (fini || i <= etape) return;
      etape = i;
      debut = performance.now();
    },
    fin() { fini = true; },
    etat: () => ({ p, etape, faites, fini })
  };
})();
