// Figures de géométrie des schémas (diagram.js) : triangle construit à partir de ses côtés et de ses
// angles, cercle (centre, rayon, mesures) et cercle trigonométrique. Chaque figure est une forme du
// schéma (n.shape 'geo-triangle', 'geo-cercle', 'geo-trigo') dessinée à l'échelle dans sa boîte : ses
// réglages sont des propriétés de la forme, ses textes restent droits quand la figure tourne.
// Le panneau de réglages est construit ici avec les outils de diagram.js (panel(ns, ui)).
(function () {
  const RAD = Math.PI / 180;
  const KEYS = ['A', 'B', 'C'];
  const isGeo = (n) => !!n && /^geo-/.test(n.shape);

  // ----- Nombres -----

  // 3.5 → « 3,5 » ; décimales inutiles retirées ; vrai signe moins.
  function num(v, dec = 2) {
    const d = Math.max(0, Math.min(4, Math.round(Number(dec) || 0)));
    let s = (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (/^-0$/.test(s)) s = '0';
    return s.replace('-', '−').replace('.', ',');
  }
  const exact = (v, dec) => Math.abs(Math.round(v * 10 ** dec) / 10 ** dec - v) < 1e-9;
  const decOf = (n) => (n.dec == null || n.dec === '' ? 2 : Math.max(0, Math.min(4, Math.round(Number(n.dec)))));
  const unitOf = (n) => String(n.unit == null ? 'cm' : n.unit).trim();
  const withUnit = (s, u, sq) => (u ? `${s} ${u}${sq ? '²' : ''}` : s);
  // Multiple de π (en degrés, multiple de 15°) : « π/6 », « 5π/4 », « −π/2 ».
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  function piText(deg) {
    let p = Math.round(deg / 15);
    let q = 12;
    if (!p) return '0';
    const g = gcd(Math.abs(p), q);
    p /= g; q /= g;
    const a = Math.abs(p);
    return (p < 0 ? '−' : '') + (a === 1 ? '' : a) + 'π' + (q === 1 ? '' : '/' + q);
  }
  const isPiMultiple = (deg) => Math.abs(deg / 15 - Math.round(deg / 15)) < 1e-9;
  // Valeurs exactes de cos, sin, tan aux angles remarquables (multiples de 30° ou de 45°).
  function exactTrig(fn, deg) {
    const a = ((Math.round(deg) % 360) + 360) % 360;
    if (Math.abs(deg - Math.round(deg)) > 1e-9 || (a % 30 && a % 45)) return null;
    const c = { 0: '1', 30: '√3/2', 45: '√2/2', 60: '1/2', 90: '0', 120: '−1/2', 135: '−√2/2', 150: '−√3/2', 180: '−1', 210: '−√3/2', 225: '−√2/2', 240: '−1/2', 270: '0', 300: '1/2', 315: '√2/2', 330: '√3/2' };
    const s = { 0: '0', 30: '1/2', 45: '√2/2', 60: '√3/2', 90: '1', 120: '√3/2', 135: '√2/2', 150: '1/2', 180: '0', 210: '−1/2', 225: '−√2/2', 240: '−√3/2', 270: '−1', 300: '−√3/2', 315: '−√2/2', 330: '−1/2' };
    const t = { 0: '0', 30: '√3/3', 45: '1', 60: '√3', 120: '−√3', 135: '−1', 150: '−√3/3', 180: '0', 210: '√3/3', 225: '1', 240: '√3', 300: '−√3', 315: '−1', 330: '−√3/3' };
    return ({ cos: c, sin: s, tan: t }[fn] || {})[a] ?? null;
  }

  // ----- Dessin : traits et textes, avec la boîte qui contient tout -----

  const ctx = document.createElement('canvas').getContext('2d');
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const P = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];

  function painter(n, bg) {
    const out = [];
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    const fs = Number(n.fontSize) || 14;
    const font = n.font || 'Segoe UI';
    const ink = n.textColor || '#262626';
    const sw = Number(n.strokeWidth) || 1.5;
    const dash = (k = 1) => `${(4 * k).toFixed(1)},${(3 * k).toFixed(1)}`;
    const api = {
      fs, sw, ink, out,
      raw(s) { out.push(s); },
      path(d, o = {}, pts = []) {
        out.push(`<path d="${d}" fill="${o.fill || 'none'}"${o.fillOpacity != null ? ` fill-opacity="${o.fillOpacity}"` : ''} stroke="${o.stroke || 'none'}" stroke-width="${(o.width ?? sw).toFixed(2)}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`);
        pts.forEach((p) => grow(p[0], p[1]));
      },
      line(p, q, color, width, dashed) {
        api.path(`M${P(p)}L${P(q)}`, { stroke: color, width: width ?? sw, dash: dashed ? dash(Math.max(0.8, (width ?? sw) * 0.8)) : '' }, [p, q]);
      },
      dot(p, r, color) { out.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" stroke="none"/>`); grow(p[0] - r, p[1] - r); grow(p[0] + r, p[1] + r); },
      // Texte centré verticalement sur p ; o : anchor, size, color, rot (degrés), halo, italic.
      text(p, str, o = {}) {
        if (str == null || str === '') return;
        const size = o.size || fs;
        const anchor = o.anchor || 'middle';
        ctx.font = `${o.italic ? 'italic ' : ''}${size}px "${font}", sans-serif`;
        const w = ctx.measureText(String(str)).width;
        const halo = o.halo ? ` paint-order="stroke" stroke="${bg}" stroke-width="${(size * 0.25).toFixed(1)}" stroke-linejoin="round"` : ' stroke="none"';
        const rot = o.rot ? ` transform="rotate(${o.rot.toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)})"` : '';
        out.push(`<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" font-family="${esc(font)}, Segoe UI, Arial, sans-serif" font-size="${size}" fill="${o.color || ink}"${o.italic ? ' font-style="italic"' : ''}${halo}${rot}>${esc(str)}</text>`);
        const left = anchor === 'start' ? 0 : anchor === 'end' ? -w : -w / 2;
        const corners = [[left, -size * 0.6], [left + w, -size * 0.6], [left + w, size * 0.6], [left, size * 0.6]];
        const a = (o.rot || 0) * RAD;
        for (const [dx, dy] of corners) grow(p[0] + dx * Math.cos(a) - dy * Math.sin(a), p[1] + dx * Math.sin(a) + dy * Math.cos(a));
      },
      // Texte posé à côté de p dans la direction dir (vecteur de l'écran) : il ne recouvre pas p.
      textBeside(p, dir, str, o = {}) {
        const size = o.size || fs;
        const u = unit(dir);
        const gap = o.gap ?? size * 0.45 + 3;
        const q = [p[0] + u[0] * gap, p[1] + u[1] * gap + u[1] * size * 0.25];
        const anchor = u[0] > 0.3 ? 'start' : u[0] < -0.3 ? 'end' : 'middle';
        api.text(q, str, { ...o, anchor });
      },
      dash,
      grow,
      box: () => (x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
    };
    return api;
  }

  // Cadre : la figure (coordonnées mathématiques, y vers le haut) mise à l'échelle et centrée dans la
  // boîte de la forme.
  function frame(n, m) {
    const ew = m.x1 - m.x0 || 1;
    const eh = m.y1 - m.y0 || 1;
    const s = Math.min(n.w / ew, n.h / eh);
    const ox = n.x + (n.w - s * ew) / 2;
    const oy = n.y + (n.h - s * eh) / 2;
    return { s, ew, eh, map: (p) => [ox + s * (p[0] - m.x0), oy + s * (m.y1 - p[1])] };
  }

  // ----- Triangle -----

  // Constructions : nom, réglages [clé, nom (sommets du triangle), défaut, type].
  const BUILDS = [
    ['cotes', 'Trois côtés'],
    ['cac', 'Deux côtés et l’angle compris'],
    ['aca', 'Un côté et deux angles'],
    ['rect', 'Rectangle : deux côtés'],
    ['rect-hyp', 'Rectangle : hypoténuse, angle'],
    ['isocele', 'Isocèle'],
    ['equi', 'Équilatéral']
  ];
  const BUILD_PARAMS = {
    cotes: [['ab', (v) => `Côté ${v.A}${v.B}`, 6, 'len'], ['bc', (v) => `Côté ${v.B}${v.C}`, 5, 'len'], ['ca', (v) => `Côté ${v.C}${v.A}`, 4, 'len']],
    cac: [['ab', (v) => `Côté ${v.A}${v.B}`, 6, 'len'], ['ca', (v) => `Côté ${v.A}${v.C}`, 4, 'len'], ['angA', (v) => `Angle en ${v.A} (°)`, 55, 'ang']],
    aca: [['ab', (v) => `Côté ${v.A}${v.B}`, 6, 'len'], ['angA', (v) => `Angle en ${v.A} (°)`, 50, 'ang'], ['angB', (v) => `Angle en ${v.B} (°)`, 60, 'ang']],
    rect: [['ab', (v) => `Côté ${v.A}${v.B}`, 4, 'len'], ['bc', (v) => `Côté ${v.B}${v.C}`, 3, 'len']],
    'rect-hyp': [['ca', (v) => `Hypoténuse ${v.A}${v.C}`, 5, 'len'], ['angA', (v) => `Angle en ${v.A} (°)`, 35, 'ang']],
    isocele: [['ca', (v) => `Côtés ${v.C}${v.A} = ${v.C}${v.B}`, 5, 'len'], ['angC', (v) => `Angle en ${v.C} (°)`, 40, 'ang']],
    equi: [['ab', () => 'Côté', 5, 'len']]
  };
  const SIDE_NAMES = [['', 'Aucun'], ['c', 'c₁, c₂, c₃'], ['abc', 'a, b, c'], ['seg', 'AB, BC, CA'], ['hao', 'Hypoténuse, adjacent, opposé']];
  const ANGLE_MODES = [['', 'Aucun'], ['arc', 'Arcs seuls'], ['val', 'Valeurs'], ['nom', 'Noms (α, β, γ)'], ['nomval', 'Noms et valeurs'], ['ref', 'θ seul (angle de référence)']];
  const GREEK = { A: 'α', B: 'β', C: 'γ' };
  const names = (n) => ({ A: n.nA || 'A', B: n.nB || 'B', C: n.nC || 'C' });
  const value = (n, key, def) => { const v = Number(n[key]); return Number.isFinite(v) && v > 0 ? v : def; };
  const defOf = (n, key) => { const p = (BUILD_PARAMS[n.build] || BUILD_PARAMS.cotes).find((x) => x[0] === key); return p ? p[2] : 1; };

  // Sommets du triangle (A à l'origine, [AB] à l'horizontale, C au-dessus), longueurs, angles, angle droit.
  function solve(n) {
    const v = (k) => value(n, k, defOf(n, k));
    let B;
    let C;
    switch (n.build) {
      case 'cac': {
        const c = v('ab'); const b = v('ca'); const a = v('angA');
        if (a >= 180) return { error: 'L’angle doit être inférieur à 180°.' };
        B = [c, 0]; C = [b * Math.cos(a * RAD), b * Math.sin(a * RAD)];
        break;
      }
      case 'aca': {
        const c = v('ab'); const a = v('angA'); const b = v('angB');
        if (a + b >= 180) return { error: 'La somme des deux angles doit être inférieure à 180°.' };
        const ac = c * Math.sin(b * RAD) / Math.sin((a + b) * RAD);
        B = [c, 0]; C = [ac * Math.cos(a * RAD), ac * Math.sin(a * RAD)];
        break;
      }
      case 'rect': { const c = v('ab'); B = [c, 0]; C = [c, v('bc')]; break; }
      case 'rect-hyp': {
        const h = v('ca'); const a = v('angA');
        if (a >= 90) return { error: 'L’angle doit être inférieur à 90°.' };
        B = [h * Math.cos(a * RAD), 0]; C = [h * Math.cos(a * RAD), h * Math.sin(a * RAD)];
        break;
      }
      case 'isocele': {
        const l = v('ca'); const g = v('angC');
        if (g >= 180) return { error: 'L’angle doit être inférieur à 180°.' };
        const c = 2 * l * Math.sin(g * RAD / 2);
        B = [c, 0]; C = [c / 2, l * Math.cos(g * RAD / 2)];
        break;
      }
      case 'equi': { const c = v('ab'); B = [c, 0]; C = [c / 2, c * Math.sqrt(3) / 2]; break; }
      default: {
        const c = v('ab'); const a = v('bc'); const b = v('ca');
        if (a >= b + c || b >= a + c || c >= a + b) return { error: 'Ces longueurs ne forment pas un triangle : chaque côté doit être plus court que la somme des deux autres.' };
        const x = (b * b + c * c - a * a) / (2 * c);
        B = [c, 0]; C = [x, Math.sqrt(Math.max(0, b * b - x * x))];
      }
    }
    const pts = { A: [0, 0], B, C };
    const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const len = { a: d(B, C), b: d(C, pts.A), c: d(pts.A, B) };
    const at = (k, i, j) => {
      const u = sub(pts[i], pts[k]); const w = sub(pts[j], pts[k]);
      return Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w))))) / RAD;
    };
    const ang = { A: at('A', 'B', 'C'), B: at('B', 'C', 'A'), C: at('C', 'A', 'B') };
    const right = KEYS.find((k) => Math.abs(ang[k] - 90) < 1e-6) || null;
    return { pts, len, ang, right };
  }
  const sideLen = (T, i, j) => T.len[{ AB: 'c', BA: 'c', BC: 'a', CB: 'a', CA: 'b', AC: 'b' }[i + j]];

  // Triangle rectangle : angle de référence (θ) et rôle de chaque côté.
  function roles(n, T) {
    if (!T.right) return null;
    const others = KEYS.filter((k) => k !== T.right);
    const ref = others.includes(n.ref) ? n.ref : others[0];
    const third = others.find((k) => k !== ref);
    return { ref, map: { [[ref, third].sort().join('')]: 'hypoténuse', [[ref, T.right].sort().join('')]: 'adjacent', [[T.right, third].sort().join('')]: 'opposé' } };
  }

  // Sommets retournés et tournés, pied de la hauteur ; étendue de la figure.
  function triModel(n) {
    let T = solve(n);
    if (T.error) T = solve({ build: 'equi', ab: 5 });
    const rot = (Number(n.rot) || 0) * RAD;
    const tf = (p) => { const x = n.flip ? -p[0] : p[0]; return [x * Math.cos(rot) - p[1] * Math.sin(rot), x * Math.sin(rot) + p[1] * Math.cos(rot)]; };
    const V = { A: tf(T.pts.A), B: tf(T.pts.B), C: tf(T.pts.C) };
    let foot = null;
    if (n.height) {
      const h = KEYS.includes(n.hFrom) ? n.hFrom : 'C';
      const [s1, s2] = KEYS.filter((k) => k !== h);
      const d = sub(V[s2], V[s1]);
      const t = ((V[h][0] - V[s1][0]) * d[0] + (V[h][1] - V[s1][1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]);
      foot = { from: h, s1, s2, t, p: add(V[s1], d, t) };
    }
    const all = [V.A, V.B, V.C, ...(foot ? [foot.p] : [])];
    return { T, V, foot, x0: Math.min(...all.map((p) => p[0])), x1: Math.max(...all.map((p) => p[0])), y0: Math.min(...all.map((p) => p[1])), y1: Math.max(...all.map((p) => p[1])), unit: Math.max(T.len.a, T.len.b, T.len.c) };
  }

  function drawTriangle(n, bg) {
    const m = triModel(n);
    const f = frame(n, m);
    const g = painter(n, bg);
    const { T } = m;
    const S = { A: f.map(m.V.A), B: f.map(m.V.B), C: f.map(m.V.C) };
    const G = [(S.A[0] + S.B[0] + S.C[0]) / 3, (S.A[1] + S.B[1] + S.C[1]) / 3];
    const stroke = n.stroke || '#262626';
    const dec = decOf(n);
    const u = unitOf(n);
    const nm = names(n);
    const sw = g.sw;
    g.path(`M${P(S.A)}L${P(S.B)}L${P(S.C)}Z`, { fill: n.fill && n.fill !== 'none' ? n.fill : 'none', stroke, width: sw }, [S.A, S.B, S.C]);
    // Hauteur : pointillés, angle droit au pied, côté prolongé si le pied tombe en dehors.
    if (m.foot) {
      const F = f.map(m.foot.p);
      const V = S[m.foot.from];
      const s1 = S[m.foot.s1];
      const s2 = S[m.foot.s2];
      if (m.foot.t < 0) g.line(s1, F, stroke, sw * 0.7, true);
      if (m.foot.t > 1) g.line(s2, F, stroke, sw * 0.7, true);
      g.line(V, F, stroke, sw, true);
      const up = unit(sub(V, F));
      const along = unit(sub(m.foot.t < 0.5 ? s2 : s1, F));
      const k = Math.min(9, Math.hypot(...sub(V, F)) * 0.25);
      if (k > 2) g.path(`M${P(add(F, along, k))}L${P(add(add(F, along, k), up, k))}L${P(add(F, up, k))}`, { stroke, width: sw * 0.8 });
      const hLen = Math.hypot(...sub(m.foot.p, m.V[m.foot.from])) * (T.len.c / Math.hypot(...sub(m.V.B, m.V.A)));
      const ht = { h: 'h', len: withUnit(num(hLen, dec), u), hlen: `h = ${withUnit(num(hLen, dec), u)}` }[n.hText ?? 'h'];
      if (ht) {
        const mid = [(V[0] + F[0]) / 2, (V[1] + F[1]) / 2];
        // (Du côté le plus dégagé : à l'opposé du centre de gravité, ou à droite si la hauteur y passe.)
        let side = [-up[1], up[0]];
        const toG = sub(G, mid);
        if (side[0] * toG[0] + side[1] * toG[1] > 0 && Math.hypot(...toG) > 4) side = [-side[0], -side[1]];
        // (Comme les côtés : le long de la hauteur, ou à l'horizontale.)
        if (n.sideText === 'h' || ht === 'h') g.textBeside(mid, side, ht, { halo: true, size: g.fs * 0.92 });
        else {
          let a = Math.atan2(up[1], up[0]) / RAD;
          if (a >= 90) a -= 180;
          if (a < -90) a += 180;
          g.text(add(mid, side, g.fs * 0.65 + 2), ht, { halo: true, size: g.fs * 0.92, rot: a });
        }
      }
    }
    // Côtés égaux codés par de petits traits.
    const SIDES = [['A', 'B'], ['B', 'C'], ['C', 'A']];
    if (n.codes) {
      const ls = SIDES.map(([i, j]) => sideLen(T, i, j));
      const eq = (x, y) => Math.abs(x - y) < 1e-6 * Math.max(x, y);
      SIDES.forEach(([i, j], idx) => {
        const same = ls.filter((x) => eq(x, ls[idx])).length;
        if (same < 2) return;
        const mid = [(S[i][0] + S[j][0]) / 2, (S[i][1] + S[j][1]) / 2];
        const d = unit(sub(S[j], S[i]));
        const nv = [-d[1], d[0]];
        g.line(add(mid, nv, -5), add(mid, nv, 5), stroke, sw);
      });
    }
    // Angles : arcs (carré pour l'angle droit), valeurs ou noms.
    const R = roles(n, T);
    const mode = n.angles ?? '';
    // (θ seul : l'angle de référence du triangle rectangle, sinon l'angle en A.)
    const refKey = R ? R.ref : 'A';
    for (const k of KEYS) {
      const [i, j] = KEYS.filter((x) => x !== k);
      const e1 = unit(sub(S[i], S[k]));
      const e2 = unit(sub(S[j], S[k]));
      const near = Math.min(Math.hypot(...sub(S[i], S[k])), Math.hypot(...sub(S[j], S[k])));
      const r = Math.max(10, Math.min(g.fs * 1.9, near * 0.3));
      const deg = T.ang[k];
      const isRight = T.right === k;
      if (isRight && n.rightMark !== false) {
        const q = Math.min(r * 0.62, near * 0.22);
        g.path(`M${P(add(S[k], e1, q))}L${P(add(add(S[k], e1, q), e2, q))}L${P(add(S[k], e2, q))}`, { stroke, width: sw * 0.8 });
      } else if (mode && (mode !== 'ref' || k === refKey)) {
        const cross = e1[0] * e2[1] - e1[1] * e2[0];
        g.path(`M${P(add(S[k], e1, r))}A${r.toFixed(1)},${r.toFixed(1)} 0 0 ${cross > 0 ? 1 : 0} ${P(add(S[k], e2, r))}`, { stroke, width: sw * 0.8 });
      }
      if (!mode || mode === 'arc' || isRight || (mode === 'ref' && k !== refKey)) continue;
      const name = (R && R.ref === k) || mode === 'ref' ? 'θ' : GREEK[k];
      const val = num(deg, dec) + '°';
      const label = mode === 'val' ? val : mode === 'nom' || mode === 'ref' ? name : `${name} = ${val}`;
      const bis = unit(add(e1, e2));
      const dist = r + g.fs * (deg < 40 ? 1.15 : 0.7) + (mode === 'nomval' ? g.fs * 0.6 : 0);
      g.text(add(S[k], bis, dist), label, { halo: true, size: g.fs * 0.92 });
    }
    // Côtés : noms (c₁…, a…, AB…, hypoténuse…) et longueurs.
    const sn = n.sideNames || '';
    const SUB = { A: '₁', B: '₂', C: '₃' };
    for (const [i, j] of SIDES) {
      let name = '';
      if (sn === 'c') name = 'c' + SUB[i];
      if (sn === 'abc') name = { AB: 'c', BC: 'a', CA: 'b' }[i + j];
      if (sn === 'seg') name = nm[i] + nm[j];
      if (sn === 'hao' && R) name = R.map[[i, j].sort().join('')];
      const len = n.lengths ? withUnit(num(sideLen(T, i, j), dec), u) : '';
      const label = name && len ? `${name} = ${len}` : name || len;
      if (!label) continue;
      const mid = [(S[i][0] + S[j][0]) / 2, (S[i][1] + S[j][1]) / 2];
      const d = sub(S[j], S[i]);
      let nv = unit([-d[1], d[0]]);
      if (nv[0] * (mid[0] - G[0]) + nv[1] * (mid[1] - G[1]) < 0) nv = [-nv[0], -nv[1]];
      if (n.sideText === 'h') g.textBeside(mid, nv, label, { gap: g.fs * 0.35 + sw + 3 });
      else {
        let a = Math.atan2(d[1], d[0]) / RAD;
        if (a >= 90) a -= 180;
        if (a < -90) a += 180;
        g.text(add(mid, nv, g.fs * 0.72 + sw + 2), label, { rot: a });
      }
    }
    // Sommets : leur nom, à l'écart du centre du triangle.
    if (n.vertices !== false) for (const k of KEYS) g.text(add(S[k], unit(sub(S[k], G)), g.fs * 0.8 + 3), nm[k]);
    // Périmètre et aire, sous le triangle.
    const lines = [];
    const per = T.len.a + T.len.b + T.len.c;
    const area = Math.abs((T.pts.B[0] - T.pts.A[0]) * (T.pts.C[1] - T.pts.A[1]) - (T.pts.C[0] - T.pts.A[0]) * (T.pts.B[1] - T.pts.A[1])) / 2;
    if (n.mPer) lines.push(`Périmètre ${exact(per, dec) ? '=' : '≈'} ${withUnit(num(per, dec), u)}`);
    if (n.mAire) lines.push(`Aire ${exact(area, dec) ? '=' : '≈'} ${withUnit(num(area, dec), u, true)}`);
    const b = g.box();
    lines.forEach((t, i) => g.text([n.x + n.w / 2, b.y + b.h + g.fs * (0.9 + 1.35 * i)], t));
    return g;
  }

  // ----- Cercle -----

  function drawCircle(n, bg) {
    const f = frame(n, { x0: -1, x1: 1, y0: -1, y1: 1 });
    const g = painter(n, bg);
    const O = f.map([0, 0]);
    const R = f.s;
    const stroke = n.stroke || '#262626';
    const dec = decOf(n);
    const u = unitOf(n);
    const r = value(n, 'r', 3);
    const at = (deg, k = 1) => [O[0] + R * k * Math.cos(deg * RAD), O[1] - R * k * Math.sin(deg * RAD)];
    const sw = g.sw;
    // Secteur : rempli, sous le cercle, avec son angle.
    const secA = Math.max(1, Math.min(359, Number(n.secAngle) || 60));
    const secS = Number(n.secStart) || 0;
    if (n.sector) {
      const p1 = at(secS);
      const p2 = at(secS + secA);
      g.path(`M${P(O)}L${P(p1)}A${R.toFixed(1)},${R.toFixed(1)} 0 ${secA > 180 ? 1 : 0} 0 ${P(p2)}Z`, { fill: n.secColor || '#f5c28b', fillOpacity: 0.45, stroke, width: sw * 0.8 });
      const ra = Math.min(R * 0.28, 26);
      g.path(`M${P(at(secS, ra / R))}A${ra.toFixed(1)},${ra.toFixed(1)} 0 ${secA > 180 ? 1 : 0} 0 ${P(at(secS + secA, ra / R))}`, { stroke, width: sw * 0.8 });
      g.text(at(secS + secA / 2, (ra + g.fs * 1.1) / R), num(secA, dec) + '°', { size: g.fs * 0.9, halo: true });
    }
    g.path(`M${P([O[0] - R, O[1]])}A${R.toFixed(1)},${R.toFixed(1)} 0 1 0 ${P([O[0] + R, O[1]])}A${R.toFixed(1)},${R.toFixed(1)} 0 1 0 ${P([O[0] - R, O[1]])}Z`,
      { fill: n.fill && n.fill !== 'none' ? n.fill : 'none', stroke, width: sw }, [[O[0] - R, O[1] - R], [O[0] + R, O[1] + R]]);
    const rTxt = withUnit(num(r, dec), u);
    const dTxt = withUnit(num(2 * r, dec), u);
    if (n.diam) {
      g.line([O[0] - R, O[1]], [O[0] + R, O[1]], stroke, sw);
      g.text([O[0] - R / 2, O[1] + g.fs * 0.85], `d = ${dTxt}`, { halo: true });
    }
    if (n.radius !== false) {
      const ra = Number(n.rAngle ?? 40);
      const E = at(ra);
      g.line(O, E, stroke, sw);
      const mid = [(O[0] + E[0]) / 2, (O[1] + E[1]) / 2];
      const dir = unit(sub(E, O));
      g.textBeside(mid, [dir[1], -dir[0]], `r = ${rTxt}`, { halo: true });
    }
    if (n.center !== false) {
      g.dot(O, Math.max(2, sw * 1.4), stroke);
      const name = n.cName ?? 'O';
      const label = n.coords ? `${name} (${num(Number(n.cx0) || 0, dec)} ; ${num(Number(n.cy0) || 0, dec)})` : name;
      g.text([O[0] - 4, O[1] - g.fs * 0.8], label, { anchor: 'end', halo: true });
    }
    // Mesures : formules et valeurs.
    const fx = n.formulas !== false;
    const pi = (k) => (Math.abs(k - 1) < 1e-12 ? 'π' : num(k, dec) + 'π');
    const lines = [];
    if (n.mDiam) lines.push(fx ? `Diamètre = 2r = ${dTxt}` : `Diamètre = ${dTxt}`);
    if (n.mPer) lines.push(`Périmètre ${fx ? `= 2πr = ${pi(2 * r)} ` : ''}≈ ${withUnit(num(2 * Math.PI * r, dec), u)}`);
    if (n.mCirc) lines.push(`Circonférence ${fx ? `= 2πr = ${pi(2 * r)} ` : ''}≈ ${withUnit(num(2 * Math.PI * r, dec), u)}`);
    if (n.mAire) lines.push(`Aire ${fx ? `= πr² = ${pi(r * r)} ` : ''}≈ ${withUnit(num(Math.PI * r * r, dec), u, true)}`);
    if (n.sector && n.mArc) lines.push(`Longueur de l’arc ${fx ? `= 2πr × ${num(secA, dec)}/360 ` : ''}≈ ${withUnit(num(2 * Math.PI * r * secA / 360, dec), u)}`);
    if (n.sector && n.mSect) lines.push(`Aire du secteur ${fx ? `= πr² × ${num(secA, dec)}/360 ` : ''}≈ ${withUnit(num(Math.PI * r * r * secA / 360, dec), u, true)}`);
    const lh = g.fs * 1.4;
    if (n.mPlace === 'dessous') lines.forEach((t, i) => g.text([O[0], O[1] + R + g.fs * 1.2 + i * lh], t));
    else lines.forEach((t, i) => g.text([O[0] + R + g.fs, O[1] - ((lines.length - 1) * lh) / 2 + i * lh], t, { anchor: 'start' }));
    return g;
  }

  // ----- Cercle trigonométrique -----

  const SETS = [['', 'Aucun'], ['axes', '0, π/2, π, 3π/2'], ['pi6', 'Multiples de π/6'], ['pi4', 'Multiples de π/4'], ['tous', 'Multiples de π/6 et de π/4']];
  const VARS = [['vPiMoins', 'π − ', (t) => 180 - t], ['vPiPlus', 'π + ', (t) => 180 + t], ['vMoins', '−', (t) => -t], ['vDemiMoins', 'π/2 − ', (t) => 90 - t], ['vDemiPlus', 'π/2 + ', (t) => 90 + t]];
  const angleSet = (key) => {
    const out = new Set();
    if (key === 'axes') [0, 90, 180, 270].forEach((a) => out.add(a));
    if (key === 'pi6' || key === 'tous') for (let a = 0; a < 360; a += 30) out.add(a);
    if (key === 'pi4' || key === 'tous') for (let a = 0; a < 360; a += 45) out.add(a);
    return [...out].sort((a, b) => a - b);
  };
  const thetaOf = (n) => { const t = Number(n.theta); return Number.isFinite(t) ? Math.max(-720, Math.min(720, t)) : 40; };
  const trigoExtent = (n) => {
    const t = thetaOf(n) * RAD;
    const tan = Math.abs(Math.cos(t)) > 1e-9 ? Math.abs(Math.tan(t)) : 0;
    return { x0: -1.32, x1: 1.32, y0: 0, y1: 0, e: 1.32, ey: n.tan ? Math.max(1.32, Math.min(2.6, tan + 0.22)) : 1.32 };
  };
  function trigoModel(n) { const e = trigoExtent(n); return { x0: -e.e, x1: e.e, y0: -e.ey, y1: e.ey, unit: 1, ey: e.ey }; }

  function drawTrigo(n, bg) {
    const m = trigoModel(n);
    const f = frame(n, m);
    const g = painter(n, bg);
    const map = f.map;
    const O = map([0, 0]);
    const R = f.s;
    const sw = g.sw;
    const fs = g.fs;
    const ink = n.stroke || '#262626';
    const cCos = n.cCos || '#2e86c1';
    const cSin = n.cSin || '#e74c3c';
    const cTan = n.cTan || '#27ae60';
    const cVar = n.cVar || '#8e44ad';
    const faint = '#9a9a9a';
    const dec = decOf(n);
    const th = thetaOf(n);
    const t = th * RAD;
    const tn = n.tName || 'θ';
    const c = Math.cos(t);
    const s = Math.sin(t);
    const pt = (deg, k = 1) => map([k * Math.cos(deg * RAD), k * Math.sin(deg * RAD)]);
    const M = map([c, s]);
    const H = map([c, 0]);
    const K = map([0, s]);
    const set = angleSet(n.set ?? 'pi6');
    const sumAxis = (v) => (Math.abs(v) < 1e-9 ? 0 : v);
    // Rayons des valeurs remarquables et projections sur les axes.
    if (n.rays) for (const a of set) g.line(O, pt(a), faint, sw * 0.5, true);
    if (n.axisVals) {
      for (const a of set) {
        const q = pt(a);
        const cx = sumAxis(Math.cos(a * RAD));
        const sy = sumAxis(Math.sin(a * RAD));
        if (cx && sy) { g.line(q, map([cx, 0]), faint, sw * 0.45, true); g.line(q, map([0, sy]), faint, sw * 0.45, true); }
      }
    }
    // Droites y = x et y = −x.
    const ext = Math.min(m.x1, m.y1) * 0.97;
    if (n.yx) { g.line(map([-ext, -ext]), map([ext, ext]), faint, sw * 0.8, true); g.text(add(map([ext, ext]), [4, 0]), 'y = x', { anchor: 'start', size: fs * 0.85, color: '#6f6f6f', halo: true }); }
    if (n.ymx) { g.line(map([-ext, ext]), map([ext, -ext]), faint, sw * 0.8, true); g.text(add(map([-ext, ext]), [-4, 0]), 'y = −x', { anchor: 'end', size: fs * 0.85, color: '#6f6f6f', halo: true }); }
    // Triangle rectangle OHM (rempli).
    if (n.tri) g.path(`M${P(O)}L${P(H)}L${P(M)}Z`, { fill: n.fill && n.fill !== 'none' ? n.fill : '#d6eaf8', fillOpacity: 0.55, stroke: 'none' });
    // Axes, flèches, droite des tangentes.
    const xa = [map([m.x0, 0]), map([m.x1, 0])];
    const ya = [map([0, m.y0]), map([0, m.y1])];
    g.line(xa[0], xa[1], ink, sw * 0.8);
    g.line(ya[0], ya[1], ink, sw * 0.8);
    if (n.arrows !== false) {
      const a = Math.max(6, sw * 4);
      g.path(`M${P([xa[1][0] - a, xa[1][1] - a * 0.55])}L${P(xa[1])}L${P([xa[1][0] - a, xa[1][1] + a * 0.55])}`, { stroke: ink, width: sw * 0.8 });
      g.path(`M${P([ya[1][0] - a * 0.55, ya[1][1] + a])}L${P(ya[1])}L${P([ya[1][0] + a * 0.55, ya[1][1] + a])}`, { stroke: ink, width: sw * 0.8 });
    }
    const hasTan = n.tan && Math.abs(c) > 1e-9;
    if (n.tan) g.line(map([1, m.y0]), map([1, m.y1]), faint, sw * 0.7);
    // Cercle.
    g.path(`M${P([O[0] - R, O[1]])}A${R.toFixed(1)},${R.toFixed(1)} 0 1 0 ${P([O[0] + R, O[1]])}A${R.toFixed(1)},${R.toFixed(1)} 0 1 0 ${P([O[0] - R, O[1]])}Z`, { stroke: ink, width: sw });
    // Projections de M sur les axes.
    if (n.proj !== false) { g.line(M, H, faint, sw * 0.7, true); g.line(M, K, faint, sw * 0.7, true); }
    // Tangente : de I(1 ; 0) à T(1 ; tan θ), et la droite (OM) prolongée jusqu'à T.
    let T = null;
    if (hasTan) {
      const tv = Math.tan(t);
      const lim = m.ey - 0.06;
      const ty = Math.max(-lim, Math.min(lim, tv));
      T = map([1, ty]);
      const end = Math.abs(tv) > lim ? map([ty / tv, ty]) : T;
      g.line(M, end, faint, sw * 0.8, true);
      g.line(map([1, 0]), T, cTan, sw * 2);
    }
    if (n.cos !== false) g.line(O, H, cCos, sw * 2);
    if (n.sin !== false) { g.line(O, K, cSin, sw * 2); if (n.tri) g.line(H, M, cSin, sw * 1.4); }
    if (n.tri) {
      // Angle droit en H.
      const k = Math.min(R * 0.07, Math.abs(H[0] - O[0]) * 0.4, Math.abs(H[1] - M[1]) * 0.4);
      if (k > 2) {
        const tx = Math.sign(O[0] - H[0]);
        const ty = Math.sign(M[1] - H[1]);
        g.path(`M${P([H[0] + tx * k, H[1]])}L${P([H[0] + tx * k, H[1] + ty * k])}L${P([H[0], H[1] + ty * k])}`, { stroke: ink, width: sw * 0.7 });
      }
    }
    // Rayon [OM].
    g.line(O, M, ink, sw * 1.2);
    // Variations : π − θ, π + θ, −θ, π/2 − θ, π/2 + θ.
    const marks = [];
    for (const [key, pre, fn] of VARS) {
      if (!n[key]) continue;
      const a = fn(th);
      const q = pt(a);
      g.line(O, q, cVar, sw * 0.9);
      if (n.sym !== false && key !== 'vDemiPlus') g.line(M, q, cVar, sw * 0.7, true);
      marks.push([q, a, pre + (pre === '−' && tn.length > 1 ? `(${tn})` : tn)]);
    }
    // Angle θ : arc depuis l'axe des abscisses.
    const ra = R * 0.24;
    if (Math.abs(th) > 0.5) {
      const turns = Math.abs(th) >= 360;
      const p1 = pt(0, ra / R);
      const p2 = pt(th, ra / R);
      const large = (Math.abs(th) % 360) > 180 ? 1 : 0;
      const sweep = th > 0 ? 0 : 1;
      const d = turns ? `M${P(p1)}A${ra.toFixed(1)},${ra.toFixed(1)} 0 1 ${sweep} ${P(pt(th > 0 ? 180 : -180, ra / R))}A${ra.toFixed(1)},${ra.toFixed(1)} 0 1 ${sweep} ${P(p1)}` : `M${P(p1)}A${ra.toFixed(1)},${ra.toFixed(1)} 0 ${large} ${sweep} ${P(p2)}`;
      g.path(d, { stroke: ink, width: sw * 0.8 });
      // (Petite flèche au bout de l'arc, dans le sens de θ.)
      const tip = p2;
      const dir = th > 0 ? [-Math.sin(t), -Math.cos(t)] : [Math.sin(t), Math.cos(t)];
      const a = Math.max(4, sw * 2.6);
      const back = add(tip, dir, -a);
      const nv = [-dir[1], dir[0]];
      g.path(`M${P(add(back, nv, a * 0.5))}L${P(tip)}L${P(add(back, nv, -a * 0.5))}`, { stroke: ink, width: sw * 0.8 });
      const tTxt = n.tText === 'deg' ? `${tn} = ${num(th, dec)}°`
        : n.tText === 'rad' ? (isPiMultiple(th) ? `${tn} = ${piText(th)}` : `${tn} ≈ ${num(t, dec)} rad`) : tn;
      g.textBeside(pt(th / 2, ra / R), [Math.cos(t / 2), -Math.sin(t / 2)], tTxt, { gap: fs * 0.35 + 2, halo: true });
    }
    // Points : valeurs remarquables, variations, M.
    const dotR = Math.max(2, sw * 1.3);
    for (const a of set) g.dot(pt(a), dotR * 0.85, ink);
    for (const [q] of marks) g.dot(q, dotR, cVar);
    g.dot(M, dotR * 1.15, ink);
    // Textes des valeurs remarquables, à l'extérieur du cercle (sur les axes : de biais, hors de l'axe).
    const write = n.write || 'rad';
    const range = n.range === 'pi' ? 'pi' : '2pi';
    const label = (deg) => {
      const r = piText(deg);
      const dg = num(deg, 0) + '°';
      return write === 'deg' ? dg : write === 'both' ? `${r} (${dg})` : r;
    };
    const gapOut = fs * 0.5 + 6;
    for (const a of set) {
      const v = range === 'pi' && a > 180 ? a - 360 : a;
      const q = pt(a);
      if (a % 90 === 0) {
        const tilt = { 0: 40, 90: 40, 180: 140, 270: -40 }[a];
        g.textBeside(q, [Math.cos(tilt * RAD), -Math.sin(tilt * RAD)], label(v), { gap: gapOut });
        // (0 et 2π, π et −π : le second texte sous l'axe.)
        if (a === 0 && range === '2pi') g.textBeside(q, [Math.cos(-40 * RAD), Math.sin(40 * RAD)], label(360), { gap: gapOut });
        if (a === 180 && range === 'pi') g.textBeside(q, [Math.cos(220 * RAD), -Math.sin(220 * RAD)], label(-180), { gap: gapOut });
      } else g.textBeside(q, [Math.cos(a * RAD), -Math.sin(a * RAD)], label(v), { gap: gapOut });
    }
    // (Point confondu avec une valeur remarquable : son texte à l'intérieur du cercle.)
    const onSet = (a) => set.some((x) => Math.abs(((a - x) % 360 + 540) % 360 - 180) < 6);
    const side = (a) => (onSet(a) ? -1 : 1);
    for (const [q, a, txt] of marks) g.textBeside(q, [side(a) * Math.cos(a * RAD), -side(a) * Math.sin(a * RAD)], txt, { gap: gapOut, color: cVar, halo: true });
    g.textBeside(M, [side(th) * Math.cos(t), -side(th) * Math.sin(t)], n.pName ?? 'M', { gap: gapOut * 0.7, halo: true });
    // Valeurs sur les axes : ½, √2/2, √3/2 (au-dessus ou en dessous, en alternance).
    if (n.axisVals) {
      const vals = new Map();
      for (const a of set) {
        const cx = sumAxis(Math.cos(a * RAD));
        if (Math.abs(cx) > 1e-9 && Math.abs(Math.abs(cx) - 1) > 1e-9) vals.set(Math.round(cx * 1e6), exactTrig('cos', a));
      }
      const small = fs * 0.78;
      for (const [k, txt] of vals) {
        const v = k / 1e6;
        const alt = Math.abs(Math.abs(v) - Math.SQRT1_2) < 1e-4;
        g.line(map([v, 0]), add(map([v, 0]), [0, alt ? -4 : 4]), ink, sw * 0.7);
        g.text(add(map([v, 0]), [0, alt ? -small * 0.95 : small * 0.95]), txt, { size: small, halo: true });
        g.line(map([0, v]), add(map([0, v]), [alt ? 4 : -4, 0]), ink, sw * 0.7);
        g.text(add(map([0, v]), [alt ? 6 : -6, 0]), txt, { size: small, anchor: alt ? 'start' : 'end', halo: true });
      }
    }
    // Repère : O, graduations 1 et −1, noms des axes.
    g.text([O[0] - 5, O[1] + fs * 0.75], 'O', { anchor: 'end', halo: true });
    if (n.ticks !== false) {
      const tk = 4;
      for (const v of [1, -1]) {
        g.line(add(map([v, 0]), [0, -tk]), add(map([v, 0]), [0, tk]), ink, sw * 0.8);
        g.line(add(map([0, v]), [-tk, 0]), add(map([0, v]), [tk, 0]), ink, sw * 0.8);
      }
      // (Valeurs sur les axes : 1 et −1 passent à l'intérieur du cercle, de l'autre côté de l'axe.)
      const iv = n.axisVals ? -1 : 1;
      g.text(add(map([1, 0]), [-4, iv * fs * 0.75]), '1', { anchor: 'end', halo: true, size: fs * 0.9 });
      g.text(add(map([-1, 0]), [4, iv * fs * 0.75]), '−1', { anchor: 'start', halo: true, size: fs * 0.9 });
      g.text(add(map([0, 1]), [iv * -6, fs * 0.55]), '1', { anchor: iv > 0 ? 'end' : 'start', halo: true, size: fs * 0.9 });
      g.text(add(map([0, -1]), [iv * -6, -fs * 0.55]), '−1', { anchor: iv > 0 ? 'end' : 'start', halo: true, size: fs * 0.9 });
    }
    const axn = { xy: ['x', 'y'], cs: ['cos', 'sin'] }[n.axisNames];
    if (axn) {
      g.text(add(xa[1], [0, fs * 0.9]), axn[0], { anchor: 'end', italic: axn[0] === 'x' });
      g.text(add(ya[1], [8, fs * 0.2]), axn[1], { anchor: 'start', italic: axn[1] === 'y' });
    }
    // cos θ, sin θ, tan θ : texte (et valeur) le long de chaque segment.
    const val = (fn, v) => {
      if (!n.vals) return `${fn} ${tn}`;
      const e = exactTrig(fn, th);
      return e ? `${fn} ${tn} = ${e}` : `${fn} ${tn} ${exact(v, dec) ? '=' : '≈'} ${num(v, dec)}`;
    };
    // (Valeurs sur les axes : cos θ et sin θ un peu plus loin de l'axe.)
    const far = n.axisVals ? fs * 2.1 : 0;
    if (n.cos !== false && Math.abs(c) > 0.02) g.text([(O[0] + H[0]) / 2, O[1] + (s >= 0 ? 1 : -1) * (fs * 0.85 + far)], val('cos', c), { color: cCos, halo: true });
    if (n.sin !== false && Math.abs(s) > 0.02) g.text([O[0] + (c >= 0 ? -1 : 1) * (6 + far * 1.4), (O[1] + K[1]) / 2], val('sin', s), { color: cSin, anchor: c >= 0 ? 'end' : 'start', halo: true });
    if (hasTan && T) g.text([T[0] + 7, (map([1, 0])[1] + T[1]) / 2], val('tan', Math.tan(t)), { color: cTan, anchor: 'start', halo: true });
    return g;
  }

  // ----- Formes, palette, valeurs par défaut -----

  const LOOK = { stroke: '#262626', strokeWidth: 1.5, fill: 'none', textColor: '#262626', fontSize: 14, unit: 'cm', dec: 2 };
  const BASE = {
    'geo-triangle': { w: 240, h: 160, build: 'cotes', ab: 6, bc: 5, ca: 4, vertices: true, lengths: true, angles: 'val', sideNames: '', rightMark: true, codes: true, hFrom: 'C', hText: 'h' },
    'geo-cercle': { w: 180, h: 180, r: 3, center: true, cName: 'O', radius: true, rAngle: 40, mPer: true, mAire: true, formulas: true, mPlace: 'droite', secAngle: 60, secStart: -105, secColor: '#f5c28b' },
    'geo-trigo': { w: 360, h: 360, fontSize: 13, theta: 40, tName: 'θ', pName: 'M', tri: true, cos: true, sin: true, tan: false, proj: true, set: 'pi6', write: 'rad', range: '2pi', ticks: true, arrows: true, sym: true, fill: '#d6eaf8', cCos: '#2e86c1', cSin: '#e74c3c', cTan: '#27ae60', cVar: '#8e44ad' }
  };
  // Boutons de la palette : identifiant, nom, forme, réglages, dessin de l'icône (40 × 34).
  const PALETTE = [
    ['geo-triangle', 'Triangle', 'geo-triangle', {}, '<path d="M6,28H34L23,7Z"/>'],
    ['geo-triangle-rect', 'Triangle rectangle', 'geo-triangle', { build: 'rect', ab: 4, bc: 3, sideNames: 'hao', angles: 'ref', lengths: true, w: 220, h: 165 },
      '<path d="M6,28H33V8Z"/><path d="M29,28V24H33" stroke-width="1"/>'],
    ['geo-triangle-iso', 'Triangle isocèle', 'geo-triangle', { build: 'isocele', ca: 5, angC: 40, height: true, hFrom: 'C', angles: 'arc' },
      '<path d="M10,28H30L20,5Z"/><path d="M20,5V28" stroke-dasharray="2,2" stroke-width="1"/>'],
    ['geo-triangle-equi', 'Triangle équilatéral', 'geo-triangle', { build: 'equi', ab: 5 }, '<path d="M7,29H33L20,6.5Z"/>'],
    ['geo-cercle', 'Cercle : centre, rayon, périmètre, aire', 'geo-cercle', {},
      '<circle cx="20" cy="17" r="12"/><path d="M20,17L29,9"/><circle cx="20" cy="17" r="1.4" fill="currentColor"/>'],
    ['geo-trigo', 'Cercle trigonométrique', 'geo-trigo', {},
      '<path d="M3,17H37M20,2V32" stroke-width="1"/><circle cx="20" cy="17" r="11"/><path d="M20,17L28.4,9.9"/><path d="M28.4,9.9V17" stroke-dasharray="2,1.5" stroke-width="1"/>']
  ];
  const isPreset = (id) => PALETTE.some((p) => p[0] === id);
  // Nouvelle figure : réglages de sa sorte, apparence de la dernière figure, réglages du bouton.
  function create(id, look) {
    const p = PALETTE.find((x) => x[0] === id) || PALETTE[0];
    const n = { shape: p[2], ...LOOK, ...BASE[p[2]], ...(look || {}), ...p[3], opacity: 1 };
    if (p[2] === 'geo-trigo' && !(look && look.fontSize)) n.fontSize = 13;
    n.x = 0; n.y = 0;
    refit(n);
    return n;
  }

  // ----- Échelle de la figure -----

  function model(n) {
    if (n.shape === 'geo-triangle') return triModel(n);
    if (n.shape === 'geo-trigo') return trigoModel(n);
    return { x0: -1, x1: 1, y0: -1, y1: 1, unit: 1 };
  }
  // Longueur, à l'écran, de l'unité de la figure (plus grand côté du triangle, rayon du cercle).
  function unitPx(n) { const m = model(n); return frame(n, m).s * m.unit; }
  // Boîte ajustée à la figure, centre gardé ; px : garder cette longueur à l'écran pour l'unité.
  function refit(n, px) {
    const m = model(n);
    const f = frame(n, m);
    const s = px ? px / m.unit : f.s;
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    n.w = Math.max(20, Math.round(s * f.ew));
    n.h = Math.max(20, Math.round(s * f.eh));
    n.x = Math.round(cx - n.w / 2);
    n.y = Math.round(cy - n.h / 2);
  }
  // Réglages impossibles (triangle) : le message, sinon ''.
  const check = (n) => (n.shape === 'geo-triangle' ? solve(n).error || '' : '');

  function render(n, bg) {
    const g = n.shape === 'geo-triangle' ? drawTriangle(n, bg) : n.shape === 'geo-trigo' ? drawTrigo(n, bg) : drawCircle(n, bg);
    return { svg: g.out.join(''), box: g.box() };
  }

  // ----- Panneau de réglages -----

  // ui : outils de diagram.js (section, field, select, number, text, toggles, colors, color, help, set,
  // setMany, position, fonts, error).
  function panel(ns, ui) {
    const n = ns[0];
    const tg = (label, title, key, def = false) => [label, title, n[key] ?? def, () => ui.set(key)(!(n[key] ?? def))];
    const many = ns.length > 1;
    if (n.shape === 'geo-triangle') {
      const T = solve(n);
      const nm = names(n);
      ui.section(many ? `${ns.length} triangles` : 'Triangle');
      if (ui.error) ui.help(ui.error, 'dg-error');
      ui.field('Construction', ui.select(BUILDS, n.build || 'cotes', (v) => ui.setMany(convert(n, v))), true);
      for (const [key, label, def, kind] of BUILD_PARAMS[n.build] || BUILD_PARAMS.cotes) {
        ui.field(label(nm), kind === 'ang' ? ui.number(value(n, key, def), 0.1, 179.9, 1, ui.set(key)) : ui.number(value(n, key, def), 0.01, 100000, 0.5, ui.set(key)));
      }
      ui.field('Unité', ui.text(n.unit ?? 'cm', 'cm', ui.set('unit')));
      ui.field('Décimales', ui.number(decOf(n), 0, 4, 1, ui.set('dec')));
      if (!T.error && !many) {
        const dec = decOf(n);
        const per = T.len.a + T.len.b + T.len.c;
        const area = T.len.c * T.pts.C[1] / 2;
        const e = { A: esc(nm.A), B: esc(nm.B), C: esc(nm.C) };
        ui.help(`${e.A}${e.B} = ${num(T.len.c, dec)} · ${e.B}${e.C} = ${num(T.len.a, dec)} · ${e.C}${e.A} = ${num(T.len.b, dec)}<br>`
          + `Angles : ${e.A} ${num(T.ang.A, dec)}° · ${e.B} ${num(T.ang.B, dec)}° · ${e.C} ${num(T.ang.C, dec)}°<br>`
          + `Périmètre ${num(per, dec)} · Aire ${num(area, dec)}${T.right ? `<br>Rectangle en ${e[T.right]}` : ''}`);
      }
      ui.section('Affichage');
      ui.toggles([tg('Sommets', 'Noms des sommets', 'vertices', true), tg('Longueurs', 'Longueur de chaque côté', 'lengths'), tg('Hauteur', 'Hauteur en pointillés, angle droit au pied', 'height')]);
      if (n.vertices !== false) ui.names([['nA', nm.A], ['nB', nm.B], ['nC', nm.C]]);
      const sideOpts = SIDE_NAMES.filter(([k]) => k !== 'hao' || T.right || n.sideNames === 'hao');
      ui.field('Noms des côtés', ui.select(sideOpts, n.sideNames || '', ui.set('sideNames')), true);
      if (n.sideNames === 'hao' && !T.right) ui.help('Ce triangle n’a pas d’angle droit.', 'dg-error');
      if (n.sideNames === 'hao' && T.right) {
        const others = KEYS.filter((k) => k !== T.right);
        ui.field('Angle de référence (θ)', ui.select(others.map((k) => [k, nm[k]]), roles(n, T).ref, ui.set('ref')));
      }
      ui.field('Texte des côtés', ui.select([['', 'Le long du côté'], ['h', 'Horizontal']], n.sideText || '', ui.set('sideText')));
      ui.field('Angles', ui.select(ANGLE_MODES, n.angles ?? '', ui.set('angles')), true);
      ui.toggles([tg('Angle droit', 'Petit carré sur l’angle droit', 'rightMark', true), tg('Côtés égaux', 'Petits traits sur les côtés de même longueur', 'codes')]);
      if (n.height) {
        ui.field('Hauteur issue de', ui.select(KEYS.map((k) => [k, nm[k]]), KEYS.includes(n.hFrom) ? n.hFrom : 'C', ui.set('hFrom')));
        ui.field('Texte de la hauteur', ui.select([['', 'Aucun'], ['h', 'h'], ['len', 'Longueur'], ['hlen', 'h = longueur']], n.hText ?? 'h', ui.set('hText')));
      }
      ui.toggles([tg('Périmètre', 'Périmètre sous le triangle', 'mPer'), tg('Aire', 'Aire sous le triangle', 'mAire')]);
      ui.section('Orientation');
      ui.field('Rotation (°)', ui.number(Number(n.rot) || 0, -180, 180, 5, ui.set('rot')));
      ui.toggles([tg('Retourner', 'Figure retournée horizontalement', 'flip')]);
      look(n, ui, true);
    } else if (n.shape === 'geo-cercle') {
      ui.section(many ? `${ns.length} cercles` : 'Cercle');
      ui.field('Rayon', ui.number(value(n, 'r', 3), 0.01, 100000, 0.5, ui.set('r')));
      ui.field('Unité', ui.text(n.unit ?? 'cm', 'cm', ui.set('unit')));
      ui.field('Décimales', ui.number(decOf(n), 0, 4, 1, ui.set('dec')));
      ui.section('Centre');
      ui.toggles([tg('Point', 'Point et nom du centre', 'center', true), tg('Coordonnées', 'Coordonnées du centre après son nom', 'coords')]);
      ui.field('Nom du centre', ui.text(n.cName ?? 'O', 'O', ui.set('cName')));
      if (n.coords) ui.pair('x', ui.number(Number(n.cx0) || 0, -100000, 100000, 1, ui.set('cx0')), 'y', ui.number(Number(n.cy0) || 0, -100000, 100000, 1, ui.set('cy0')));
      ui.section('Tracés');
      ui.toggles([tg('Rayon', 'Rayon tracé, avec sa longueur', 'radius', true), tg('Diamètre', 'Diamètre tracé, avec sa longueur', 'diam'), tg('Secteur', 'Secteur angulaire rempli', 'sector')]);
      if (n.radius !== false) ui.field('Angle du rayon (°)', ui.number(Number(n.rAngle ?? 40), -180, 180, 5, ui.set('rAngle')));
      if (n.sector) {
        ui.field('Angle du secteur (°)', ui.number(Number(n.secAngle) || 60, 1, 359, 1, ui.set('secAngle')));
        ui.field('Début du secteur (°)', ui.number(Number(n.secStart) || 0, -180, 180, 5, ui.set('secStart')));
        ui.field('Couleur du secteur', ui.color(n.secColor || '#f5c28b', ui.set('secColor')));
      }
      ui.section('Mesures');
      ui.toggles([tg('Diamètre', 'Diamètre = 2r', 'mDiam'), tg('Périmètre', 'Périmètre = 2πr', 'mPer'), tg('Circonférence', 'Circonférence = 2πr', 'mCirc'), tg('Aire', 'Aire = πr²', 'mAire')]);
      if (n.sector) ui.toggles([tg('Longueur de l’arc', 'Longueur de l’arc du secteur', 'mArc'), tg('Aire du secteur', 'Aire du secteur', 'mSect')]);
      ui.toggles([tg('Formules', 'Formule avant la valeur', 'formulas', true)]);
      ui.field('Place des mesures', ui.select([['droite', 'À droite'], ['dessous', 'En dessous']], n.mPlace || 'droite', ui.set('mPlace')));
      look(n, ui, true);
    } else {
      const tn = n.tName || 'θ';
      ui.section(many ? `${ns.length} cercles trigonométriques` : 'Cercle trigonométrique');
      ui.field(`Angle ${tn} (°)`, ui.number(thetaOf(n), -720, 720, 1, ui.set('theta')));
      ui.field('Nom de l’angle', ui.text(n.tName ?? 'θ', 'θ', ui.set('tName')));
      ui.field('Nom du point', ui.text(n.pName ?? 'M', 'M', ui.set('pName')));
      ui.field('Texte de l’angle', ui.select([['', tn], ['deg', `${tn} en degrés`], ['rad', `${tn} en radians`]], n.tText || '', ui.set('tText')));
      ui.field('Décimales', ui.number(decOf(n), 0, 4, 1, ui.set('dec')));
      ui.section('Tracés');
      ui.toggles([tg('Cosinus', `Segment cos ${tn} sur l’axe des abscisses`, 'cos', true), tg('Sinus', `Segment sin ${tn} sur l’axe des ordonnées`, 'sin', true), tg('Tangente', `Segment tan ${tn} sur la tangente au cercle en (1 ; 0)`, 'tan')]);
      ui.toggles([tg('Triangle rectangle', 'Triangle formé par O, M et son projeté sur l’axe des abscisses', 'tri'), tg('Projections', 'Pointillés de M vers les axes', 'proj', true), tg('Valeurs', `Valeurs de cos ${tn}, sin ${tn} et tan ${tn}`, 'vals')]);
      ui.section('Valeurs remarquables');
      ui.field('Points', ui.select(SETS, n.set ?? 'pi6', ui.set('set')), true);
      ui.field('Écriture', ui.select([['rad', 'Radians'], ['deg', 'Degrés'], ['both', 'Radians et degrés']], n.write || 'rad', ui.set('write')));
      ui.field('Mesures', ui.select([['2pi', 'De 0 à 2π'], ['pi', 'De −π à π']], n.range === 'pi' ? 'pi' : '2pi', ui.set('range')));
      ui.toggles([tg('Rayons', 'Rayons vers les points remarquables', 'rays'), tg('Valeurs sur les axes', '½, √2/2, √3/2 sur les axes, avec les projections', 'axisVals')]);
      ui.section('Droites');
      ui.toggles([tg('y = x', 'Première bissectrice', 'yx'), tg('y = −x', 'Seconde bissectrice', 'ymx')]);
      ui.section('Variations');
      ui.toggles(VARS.map(([key, pre]) => [pre + tn, `Point associé à ${pre}${tn}`, !!n[key], () => ui.set(key)(!n[key])]));
      ui.toggles([tg('Symétries', 'Pointillés entre M et chaque point associé', 'sym', true)]);
      ui.section('Repère');
      ui.toggles([tg('Graduations', '1 et −1 sur les axes', 'ticks', true), tg('Flèches', 'Flèche au bout de chaque axe', 'arrows', true)]);
      ui.field('Noms des axes', ui.select([['', 'Aucun'], ['xy', 'x et y'], ['cs', 'cos et sin']], n.axisNames || '', ui.set('axisNames')));
      ui.section('Couleurs');
      ui.field('Cercle et axes', ui.color(n.stroke || '#262626', ui.set('stroke')));
      ui.field('Cosinus', ui.color(n.cCos || '#2e86c1', ui.set('cCos')));
      ui.field('Sinus', ui.color(n.cSin || '#e74c3c', ui.set('cSin')));
      ui.field('Tangente', ui.color(n.cTan || '#27ae60', ui.set('cTan')));
      ui.field('Variations', ui.color(n.cVar || '#8e44ad', ui.set('cVar')));
      ui.field('Triangle', ui.color(n.fill && n.fill !== 'none' ? n.fill : '#d6eaf8', ui.set('fill')));
      ui.field('Texte', ui.color(n.textColor || '#262626', ui.set('textColor')));
      look(n, ui, false);
    }
    if (!many) ui.position();
  }
  // Apparence commune : couleurs (triangle, cercle), épaisseur, texte.
  function look(n, ui, colorsToo) {
    if (colorsToo) {
      ui.section('Trait');
      ui.colors(n.stroke || '#262626', ui.set('stroke'), false);
      ui.section('Remplissage');
      ui.colors(n.fill, ui.set('fill'), true);
    }
    ui.section('Apparence');
    ui.field('Épaisseur', ui.number(Number(n.strokeWidth) || 1.5, 0.5, 8, 0.5, ui.set('strokeWidth')));
    ui.field('Police', ui.select(ui.fonts.map((x) => [x, x]), n.font || 'Segoe UI', ui.set('font')));
    ui.field('Taille du texte', ui.number(Number(n.fontSize) || 14, 6, 48, 1, ui.set('fontSize')));
    if (colorsToo) {
      ui.section('Couleur du texte');
      ui.colors(n.textColor || '#262626', ui.set('textColor'), false);
    }
  }
  // Autre construction : réglages tirés du triangle actuel (le même triangle quand c'est possible).
  function convert(n, build) {
    const T = solve(n);
    const r2 = (v) => Math.round(v * 100) / 100;
    const out = { build };
    if (T.error) return out;
    const { a, b, c } = T.len;
    const A = T.ang.A;
    if (build === 'cotes') Object.assign(out, { ab: r2(c), bc: r2(a), ca: r2(b) });
    if (build === 'cac') Object.assign(out, { ab: r2(c), ca: r2(b), angA: r2(A) });
    if (build === 'aca') Object.assign(out, { ab: r2(c), angA: r2(A), angB: r2(T.ang.B) });
    if (build === 'rect') Object.assign(out, { ab: r2(c), bc: r2(a) });
    if (build === 'rect-hyp') Object.assign(out, { ca: r2(b), angA: r2(Math.min(A, 89)) });
    if (build === 'isocele') Object.assign(out, { ca: r2(b), angC: r2(T.ang.C) });
    if (build === 'equi') Object.assign(out, { ab: r2(c) });
    return out;
  }

  window.FTDiagramGeo = { isGeo, PALETTE, isPreset, create, render, refit, unitPx, check, panel, LOOK_KEYS: Object.keys(LOOK).concat(['font']) };
})();
