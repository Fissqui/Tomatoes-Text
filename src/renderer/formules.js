// Équations : dessin (MathLive), élément du document, et fenêtre d'écriture.
// Une équation est un petit bloc fermé du texte :
//   span.ft-math[data-latex]                      dans la ligne
//   div.ft-math[data-display="block"][data-latex] sur sa propre ligne, avec en plus :
//     data-numero   équation numérotée (son numéro, data-eq « (3) », est tenu à jour par moteur/formules.js)
//     data-align    « gauche » (sinon centrée)
//     data-box      encadrement « cadre » ou « colore », data-color sa couleur
//     data-com-g, data-com-d  commentaires à gauche et à droite de l'équation (texte), dessinés dans
//                   span.ft-eq-com.ft-eq-com-g / -d avant et après la formule
// Réglages par défaut (disposition, alignement, numérotation, encadrement) : pris par les nouvelles équations
// sur leur propre ligne (ft-formules-defaut) ; une équation écrite dans une ligne de texte reste dans le texte.
// Le code LaTeX est la référence ; le dessin est refait depuis lui à l'ouverture.
// Modification dans le texte même : moteur/formules.js. Équations collées : formules-collage.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const ML = window.MathLive;
  if (ML && ML.MathfieldElement) {
    ML.MathfieldElement.fontsDirectory = new URL('vendor/mathlive/fonts/', location.href).href;
    ML.MathfieldElement.soundsDirectory = null;
    // Virgule décimale française : 3,14 s'écrit 3{,}14 (sans espace après la virgule).
    try { ML.MathfieldElement.decimalSeparator = ','; } catch { /* réglage absent */ }
  }

  // ----- Élément du document -----

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // lines : équation du document, qui passe à la ligne quand elle est plus large que sa place (case de
  // tableau, ligne de texte), après un signe de relation (=, <, ≤…) ou d'opération (+, −, ×…), comme
  // dans Word et LaTeX. Chaque morceau est dessiné à part ; un retour à la ligne possible entre deux.
  function render(latex, block, lines) {
    if (!ML) return esc(latex);
    const one = (x) => ML.convertLatexToMarkup(x, { defaultMode: block ? 'math' : 'inline-math' });
    try {
      const parts = lines ? split(latex) : [latex];
      if (parts.length < 2) return one(latex);
      return '<span class="ML__latex ft-math-lignes">' + parts.map(one).join('<wbr>') + '</span>';
    } catch { return esc(latex); }
  }

  // Morceaux d'une équation, coupée après les signes de relation et d'opération du premier niveau (hors
  // accolades, parenthèses, crochets, \left…\right et environnements). Pas de coupure après un signe en
  // tête, après un signe qui suit un autre signe (−, + d'un nombre), ni pour un exposant ou un indice
  // (x^-1). Un morceau qui finit par un signe reçoit « {} » et l'espace d'après le signe (\; après une
  // relation, \: après une opération) : l'équation garde ses espaces, comme d'un seul morceau.
  const REL = new Set(['=', '<', '>', '+', '-', '\\le', '\\leq', '\\ge', '\\geq', '\\neq', '\\ne', '\\approx', '\\equiv', '\\sim', '\\simeq',
    '\\cong', '\\propto', '\\to', '\\rightarrow', '\\leftarrow', '\\Rightarrow', '\\Leftarrow', '\\Leftrightarrow', '\\iff', '\\implies',
    '\\mapsto', '\\ll', '\\gg', '\\lt', '\\gt', '\\leqslant', '\\geqslant', '\\cdot', '\\times', '\\pm', '\\mp', '\\div', '\\ast', '\\cup', '\\cap']);
  const BIN = new Set(['+', '-', '\\cdot', '\\times', '\\pm', '\\mp', '\\div', '\\ast', '\\cup', '\\cap']);
  function split(latex) {
    const s = String(latex || '');
    const parts = [];
    let depth = 0;
    let from = 0;
    let prevOp = true;   // rien encore, ou un signe juste avant
    let script = false;  // le jeton suivant est un exposant ou un indice
    for (let i = 0; i < s.length;) {
      const c = s[i];
      let tok = c;
      if (c === '\\') {
        const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
        tok = m ? m[0] : c;
      }
      const at = i;
      i += tok.length;
      if (/^\s$/.test(tok)) continue;
      if (tok === '{' || tok === '(' || tok === '[' || tok === '\\left' || tok === '\\begin') {
        depth++;
        // (Délimiteur de \left : il ouvre avec lui.)
        if (tok === '\\left' && i < s.length) i += s[i] === '\\' ? (/^\\([A-Za-z]+|.)/.exec(s.slice(i)) || [' '])[0].length : 1;
        script = false;
        prevOp = false;
        continue;
      }
      if (tok === '}' || tok === ')' || tok === ']' || tok === '\\right' || tok === '\\end') {
        depth = Math.max(0, depth - 1);
        // (\right) et \end{…} : leur délimiteur ou leur nom suit.
        if (tok === '\\right' && i < s.length) i += s[i] === '\\' ? (/^\\([A-Za-z]+|.)/.exec(s.slice(i)) || [' '])[0].length : 1;
        if (tok === '\\end' && s[i] === '{') { const e = s.indexOf('}', i); if (e > 0) i = e + 1; }
        script = false;
        prevOp = false;
        continue;
      }
      if (tok === '^' || tok === '_') { script = true; continue; }
      if (script) { script = false; prevOp = false; continue; }
      const op = REL.has(tok);
      if (op && depth === 0 && !prevOp) {
        const rest = s.slice(i).trim();
        if (rest && !/^[\^_]/.test(rest)) {
          parts.push(s.slice(from, i).trim() + (BIN.has(tok) ? '{}\\:' : '{}\\;'));
          from = i;
          prevOp = true;
          continue;
        }
      }
      prevOp = op;
    }
    const last = s.slice(from).trim();
    if (last) parts.push(last);
    return parts.length ? parts : [s];
  }

  // Cases vides laissées par la palette, espaces en trop.
  function clean(latex) {
    return String(latex || '')
      .replace(/\\placeholder(\[[^\]]*\])?\{\}/g, '')
      .replace(/\\left\.\\right\./g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Réglages d'une équation affichée ou de son HTML.
  const REF = ':scope > sup.ft-fn-ref, :scope > sup.ft-en-ref';
  const refIn = (el) => { const r = el.tagName === 'DIV' && el.querySelector(REF); return r ? r.outerHTML : ''; };
  function infoOf(el) {
    if (typeof el === 'string') {
      const t = document.createElement('template');
      t.innerHTML = el;
      el = t.content.firstElementChild;
    }
    if (!el) return null;
    return {
      latex: el.dataset.latex || '',
      block: el.tagName === 'DIV',
      numbered: el.hasAttribute('data-numero'),
      chap: el.hasAttribute('data-chap'),
      eq: el.dataset.eq || '',
      align: el.dataset.align || '',
      box: el.dataset.box || '',
      color: el.dataset.color || '',
      xid: el.dataset.xid || '',
      // Taille choisie (points) ; 0 : celle du texte autour.
      size: Number(el.dataset.size) || 0,
      // Mise en forme posée par la barre d'outils : gras, italique, souligné, barré, couleur, surlignage.
      b: el.hasAttribute('data-gras'),
      i: el.hasAttribute('data-italique'),
      u: el.hasAttribute('data-souligne'),
      s: el.hasAttribute('data-barre'),
      tc: el.dataset.couleur || '',
      hl: el.dataset.surligne || '',
      // Commentaires à gauche et à droite d'une équation sur sa propre ligne.
      comG: el.tagName === 'DIV' ? el.dataset.comG || '' : '',
      comD: el.tagName === 'DIV' ? el.dataset.comD || '' : '',
      // Appel de note posé sur une équation sur sa propre ligne (après la formule).
      ref: refIn(el)
    };
  }

  function element(o) {
    const el = document.createElement(o.block ? 'div' : 'span');
    el.className = 'ft-math';
    el.setAttribute('contenteditable', 'false');
    if (o.block) el.dataset.display = 'block';
    el.dataset.latex = o.latex;
    if (o.block && o.numbered) {
      el.setAttribute('data-numero', '');
      if (o.chap) el.setAttribute('data-chap', '');
      if (o.eq) el.dataset.eq = o.eq;
    }
    if (o.block && o.align === 'gauche') el.dataset.align = 'gauche';
    if (o.box) el.dataset.box = o.box;
    if (o.box === 'colore' && o.color) el.dataset.color = o.color;
    if (o.xid) el.dataset.xid = o.xid;
    if (o.size > 0) {
      el.dataset.size = String(o.size);
      el.style.fontSize = o.size + 'pt';
    }
    for (const [k, name] of [['b', 'gras'], ['i', 'italique'], ['u', 'souligne'], ['s', 'barre']]) if (o[k]) el.setAttribute('data-' + name, '');
    if (o.tc) {
      el.dataset.couleur = o.tc;
      el.style.color = o.tc;
    }
    if (o.hl) {
      el.dataset.surligne = o.hl;
      el.style.setProperty('--hl', o.hl);
    }
    el.innerHTML = render(o.latex, o.block, true);
    if (o.block) {
      const com = (side, text) => {
        const c = document.createElement('span');
        c.className = 'ft-eq-com ft-eq-com-' + side;
        c.textContent = text;
        return c;
      };
      const g = String(o.comG || '').trim();
      const d = String(o.comD || '').trim();
      if (g) { el.dataset.comG = g; el.prepend(com('g', g)); }
      if (d) { el.dataset.comD = d; el.append(com('d', d)); }
    }
    if (o.block && o.ref) el.insertAdjacentHTML('beforeend', o.ref);
    return el;
  }
  // Dessin refait d'après le code et les réglages (équation affichée sans dessin : ancien document, import) ;
  // commentaires et appel de note à leur place.
  function drawInto(el) {
    el.replaceChildren(...element(infoOf(el)).childNodes);
  }
  const html = (o) => element(o).outerHTML;

  // ----- Zone d'écriture (fenêtre et texte) -----

  // Raccourcis de frappe gardés : symboles tapés (>=, +-, ->…) et noms de fonctions (sin, log…). Ceux qui
  // changent des lettres tapées (CC → ℂ, AA → ∀, alpha → α…) sont retirés : ces caractères sont dans la palette.
  const FUNCTION = /^\\(operatorname|sin|cos|tan|cot|sec|csc|arc|sinh|cosh|tanh|coth|log|ln|lg|exp|lim|liminf|limsup|det|max|min|sup|inf|gcd|deg|dim|ker|hom|arg|Pr|bmod|pmod)\b/;
  let shortcuts = null;
  // Raccourcis de MathLive posés sur une touche d'un caractère (« / » fraction, « \ » code LaTeX, touche « < »
  // de l'AZERTY prise pour « \ »…) : MathLive les retrouve d'après la disposition du clavier, qu'il devine, et
  // se trompe (AZERTY belge : « = » donnait une fraction ; AZERTY français : « < » passait en code LaTeX).
  // Retirés : le caractère tapé est écrit tel quel, et « / », « \ », « ² » sont traités ici d'après lui.
  const CHAR_KEY = /^\[(Key[A-Z]|Digit\d|Numpad(\d|Divide|Multiply|Add|Subtract)|Slash|Backslash|IntlBackslash|IntlRo|IntlYen|Quote|Backquote|Equal|Minus|BracketLeft|BracketRight|Semicolon|Comma|Period)\]$/;
  const charKey = (key) => {
    const k = String(key || '').replace(/^shift\+/, '');
    return !/(ctrl|alt|meta|cmd|win)\+/.test(k) && (k.length === 1 || CHAR_KEY.test(k));
  };
  let keybindings = null;
  function setupField(field, opts = {}) {
    field.mathVirtualKeyboardPolicy = 'manual';
    field.smartFence = true;
    field.smartSuperscript = true;
    field.letterShapeStyle = 'tex';
    field.popoverPolicy = 'off';
    try { field.menuItems = []; } catch { /* menu absent de cette version */ }
    if (!shortcuts) {
      shortcuts = {};
      for (const [key, v] of Object.entries(field.inlineShortcuts || {})) {
        const value = typeof v === 'string' ? v : v && v.value;
        if (!/^[A-Za-z]+$/.test(key) || FUNCTION.test(String(value || ''))) shortcuts[key] = v;
      }
    }
    field.inlineShortcuts = shortcuts;
    if (!keybindings) keybindings = (field.keybindings || []).filter((k) => !charKey(k.key));
    field.keybindings = keybindings;
    field.addEventListener('keydown', (e) => {
      if (field.mode === 'latex') return;
      // « \ » : code LaTeX (AltGr+8 sur un AZERTY).
      if (e.key === '\\' && !e.metaKey && field.mode === 'math') {
        e.preventDefault();
        e.stopPropagation();
        field.executeCommand(['switchMode', 'latex', '', '\\']);
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      // Tab : case suivante ; sans case à remplir, sortie de la structure (fraction, racine…) où est le curseur.
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        field.executeCommand(/\\placeholder/.test(field.value) ? 'moveToNextPlaceholder' : 'moveAfterParent');
        return;
      }
      // « / » crée une fraction quel que soit le clavier ; ce qui précède devient le numérateur.
      if (e.key === '/') {
        e.preventDefault();
        e.stopPropagation();
        field.insert('\\frac{#@}{#?}', { insertionMode: 'replaceSelection', selectionMode: 'placeholder', format: 'latex' });
        return;
      }
      // Touche « ² » de l'AZERTY : carré.
      if (e.key === '²' && field.mode === 'math') {
        e.preventDefault();
        e.stopPropagation();
        field.insert('^2', { insertionMode: 'replaceSelection', selectionMode: 'after', format: 'latex' });
        return;
      }
      // Clavier français : « ^ » est une touche morte (elle attend la lettre suivante) ; ici, exposant direct.
      if (e.key === 'Dead' && (e.code === 'BracketLeft' || e.code === 'Digit6' || e.code === 'Digit9')) {
        e.preventDefault();
        e.stopPropagation();
        field.executeCommand('moveToSuperscript');
        deadUntil = Date.now() + 600;
      }
    }, true);
    // (Caractère produit malgré tout par la touche morte : retiré.)
    let deadUntil = 0;
    field.addEventListener('beforeinput', (e) => {
      if (Date.now() < deadUntil && /^[\^ˆ]$/.test(e.data || '')) { e.preventDefault(); deadUntil = 0; }
    }, true);
    if (opts.inline) field.classList.add('ft-mf-inline');
    return field;
  }

  // Équation collée dans la zone d'écriture : MathML ou HTML d'une page (Word, Wikipédia…) repris en LaTeX.
  function pasteInto(field, e) {
    const cd = e.clipboardData;
    if (!cd || !window.FTFormulesCollage) return;
    const latex = window.FTFormulesCollage.latexFromClipboard(cd);
    if (!latex) return;
    e.preventDefault();
    e.stopPropagation();
    field.insert(latex, { insertionMode: 'replaceSelection', selectionMode: 'after', format: 'latex' });
  }

  // ----- Palette -----

  // [affiché, inséré, titre] ; #? : case à remplir, #0 / #@ : sélection (ou ce qui précède).
  const P = (d, i, title) => [d, i === undefined ? d : i, title];
  function matrix(env, r, c, title) {
    const body = (cell) => Array.from({ length: r }, () => Array(c).fill(cell).join('&')).join('\\\\');
    return [`\\begin{${env}}${body('\\square')}\\end{${env}}`, `\\begin{${env}}${body('#?')}\\end{${env}}`, title];
  }
  const size = { r: 2, c: 2 };
  const greek = (names) => names.map((n) => P('\\' + n, '\\' + n, n.replace(/^var/, '') + (n.startsWith('var') ? ' (variante)' : '')));

  const CATS = [
    { id: 'recents', name: 'Récents', tab: '★ Récents', sections: [] },
    {
      id: 'structures', name: 'Structures', sections: [
        ['Fractions', [
          P('\\frac{a}{b}', '\\frac{#@}{#?}', 'Fraction (/)'),
          P('\\tfrac{a}{b}', '\\tfrac{#@}{#?}', 'Petite fraction'),
          P('a/b', '#@/#?', 'Fraction en ligne'),
          P('\\frac{\\mathrm{d}y}{\\mathrm{d}x}', '\\frac{\\mathrm{d}#?}{\\mathrm{d}#?}', 'Dérivée'),
          P('\\frac{\\partial f}{\\partial x}', '\\frac{\\partial #?}{\\partial #?}', 'Dérivée partielle'),
          P('\\binom{n}{k}', '\\binom{#?}{#?}', 'Coefficient binomial')
        ]],
        ['Exposants et indices', [
          P('x^{n}', '#@^{#?}', 'Exposant (^)'),
          P('x_{i}', '#@_{#?}', 'Indice (_)'),
          P('x_{i}^{n}', '#@_{#?}^{#?}', 'Indice et exposant'),
          P('e^{x}', 'e^{#?}', 'Exponentielle'),
          P("f'", "#@'", 'Prime'),
          P("f''", "#@''", 'Seconde'),
          P('{}_{k}^{n}X', '{}_{#?}^{#?}#?', 'Indice et exposant à gauche')
        ]],
        ['Racines', [
          P('\\sqrt{x}', '\\sqrt{#0}', 'Racine carrée'),
          P('\\sqrt[3]{x}', '\\sqrt[3]{#0}', 'Racine cubique'),
          P('\\sqrt[n]{x}', '\\sqrt[#?]{#0}', 'Racine n-ième')
        ]],
        ['Parenthèses et délimiteurs', [
          P('\\left(x\\right)', '\\left(#0\\right)', 'Parenthèses'),
          P('\\left[x\\right]', '\\left[#0\\right]', 'Crochets'),
          P('\\left\\lbrace x\\right\\rbrace', '\\left\\lbrace #0\\right\\rbrace', 'Accolades'),
          P('\\left|x\\right|', '\\left|#0\\right|', 'Valeur absolue'),
          P('\\left\\lVert x\\right\\rVert', '\\left\\lVert #0\\right\\rVert', 'Norme'),
          P('\\left\\langle x\\right\\rangle', '\\left\\langle #0\\right\\rangle', 'Chevrons'),
          P('\\left\\lfloor x\\right\\rfloor', '\\left\\lfloor #0\\right\\rfloor', 'Partie entière'),
          P('\\left\\lceil x\\right\\rceil', '\\left\\lceil #0\\right\\rceil', 'Partie entière supérieure'),
          P('\\left[a;b\\right]', '\\left[#?;#?\\right]', 'Intervalle fermé'),
          P('\\left]a;b\\right[', '\\left]#?;#?\\right[', 'Intervalle ouvert'),
          P('\\left\\lbrace x\\mid P\\right\\rbrace', '\\left\\lbrace #?\\mid #?\\right\\rbrace', 'Ensemble défini par une propriété')
        ]],
        ['Accents', [
          P('\\vec{u}', '\\vec{#0}', 'Vecteur'),
          P('\\overrightarrow{AB}', '\\overrightarrow{#0}', 'Vecteur entre deux points'),
          P('\\hat{x}', '\\hat{#0}', 'Chapeau'),
          P('\\widehat{ABC}', '\\widehat{#0}', 'Angle'),
          P('\\overline{z}', '\\overline{#0}', 'Barre (conjugué, moyenne)'),
          P('\\underline{x}', '\\underline{#0}', 'Soulignement'),
          P('\\tilde{x}', '\\tilde{#0}', 'Tilde'),
          P('\\dot{x}', '\\dot{#0}', 'Point (dérivée par rapport au temps)'),
          P('\\ddot{x}', '\\ddot{#0}', 'Deux points (dérivée seconde)'),
          P('\\underbrace{a+b}_{n}', '\\underbrace{#0}_{#?}', 'Accolade dessous'),
          P('\\overbrace{a+b}^{n}', '\\overbrace{#0}^{#?}', 'Accolade dessus'),
          P('\\boxed{x}', '\\boxed{#0}', 'Encadré')
        ]],
        ['Texte', [
          P('\\text{abc}', '\\text{#?}', 'Texte dans l’équation'),
          P('\\mathrm{d}x', '\\mathrm{d}#?', 'd droit (différentielle)'),
          P('\\overset{!}{=}', '\\overset{#?}{#0}', 'Au-dessus'),
          P('\\underset{x}{\\to}', '\\underset{#?}{#0}', 'Au-dessous')
        ]]
      ]
    },
    {
      id: 'operateurs', name: 'Grands opérateurs', tab: 'Opérateurs', sections: [
        ['Sommes et produits', [
          P('\\sum_{i=1}^{n}', '\\sum_{#?}^{#?}', 'Somme'),
          P('\\sum_{i}', '\\sum_{#?}', 'Somme (indice seul)'),
          P('\\prod_{i=1}^{n}', '\\prod_{#?}^{#?}', 'Produit'),
          P('\\coprod_{i=1}^{n}', '\\coprod_{#?}^{#?}', 'Coproduit'),
          P('\\bigcup_{i=1}^{n}', '\\bigcup_{#?}^{#?}', 'Réunion'),
          P('\\bigcap_{i=1}^{n}', '\\bigcap_{#?}^{#?}', 'Intersection'),
          P('\\bigoplus_{i}', '\\bigoplus_{#?}', 'Somme directe')
        ]],
        ['Intégrales', [
          P('\\int f\\,\\mathrm{d}x', '\\int #0\\,\\mathrm{d}#?', 'Intégrale'),
          P('\\int_{a}^{b}f\\,\\mathrm{d}x', '\\int_{#?}^{#?}#0\\,\\mathrm{d}#?', 'Intégrale avec bornes'),
          P('\\iint', '\\iint_{#?}#0\\,\\mathrm{d}#?\\,\\mathrm{d}#?', 'Intégrale double'),
          P('\\iiint', '\\iiint_{#?}#0', 'Intégrale triple'),
          P('\\oint', '\\oint_{#?}#0', 'Intégrale sur un contour'),
          P('\\left[F\\right]_{a}^{b}', '\\left[#0\\right]_{#?}^{#?}', 'Crochet d’intégration')
        ]],
        ['Limites', [
          P('\\lim_{x\\to a}', '\\lim_{#?\\to #?}', 'Limite'),
          P('\\lim_{n\\to+\\infty}', '\\lim_{#?\\to+\\infty}', 'Limite en +∞'),
          P('\\limsup', '\\limsup_{#?}', 'Limite supérieure'),
          P('\\liminf', '\\liminf_{#?}', 'Limite inférieure'),
          P('\\max_{x}', '\\max_{#?}', 'Maximum'),
          P('\\min_{x}', '\\min_{#?}', 'Minimum'),
          P('\\sup_{x}', '\\sup_{#?}', 'Borne supérieure'),
          P('\\inf_{x}', '\\inf_{#?}', 'Borne inférieure')
        ]]
      ]
    },
    {
      id: 'fonctions', name: 'Fonctions', sections: [
        ['Fonctions', [
          P('f\\left(x\\right)', '#?\\left(#?\\right)', 'Fonction'),
          P('f\\colon E\\to F', '#?\\colon #?\\to #?', 'Fonction de E dans F'),
          P('x\\mapsto f(x)', '#?\\mapsto #?', 'Associe à'),
          P('f\\circ g', '#?\\circ #?', 'Composée'),
          P('f^{-1}', '#@^{-1}', 'Réciproque'),
          P('n!', '#@!', 'Factorielle'),
          P('\\left|x\\right|', '\\left|#0\\right|', 'Valeur absolue')
        ]],
        ['Fonctions usuelles', [
          P('\\sin', '\\sin\\left(#0\\right)', 'Sinus'), P('\\cos', '\\cos\\left(#0\\right)', 'Cosinus'), P('\\tan', '\\tan\\left(#0\\right)', 'Tangente'),
          P('\\arcsin', '\\arcsin\\left(#0\\right)', 'Arc sinus'), P('\\arccos', '\\arccos\\left(#0\\right)', 'Arc cosinus'), P('\\arctan', '\\arctan\\left(#0\\right)', 'Arc tangente'),
          P('\\sinh', '\\sinh\\left(#0\\right)', 'Sinus hyperbolique'), P('\\cosh', '\\cosh\\left(#0\\right)', 'Cosinus hyperbolique'), P('\\tanh', '\\tanh\\left(#0\\right)', 'Tangente hyperbolique'),
          P('\\ln', '\\ln\\left(#0\\right)', 'Logarithme népérien'), P('\\log', '\\log\\left(#0\\right)', 'Logarithme décimal'), P('\\log_{b}', '\\log_{#?}\\left(#0\\right)', 'Logarithme en base b'),
          P('\\exp', '\\exp\\left(#0\\right)', 'Fonction exponentielle'), P('\\det', '\\det\\left(#0\\right)', 'Déterminant'),
          P('\\gcd', '\\gcd\\left(#?,#?\\right)', 'PGCD'), P('\\operatorname{ppcm}', '\\operatorname{ppcm}\\left(#?,#?\\right)', 'PPCM'),
          P('\\operatorname{f}', '\\operatorname{#?}', 'Nom de fonction (droit)')
        ]]
      ]
    },
    {
      id: 'matrices', name: 'Matrices et systèmes', tab: 'Matrices', sized: true, sections: [
        ['Matrices', [
          { size: (r, c) => matrix('pmatrix', r, c, `Matrice ${r} × ${c}`) },
          { size: (r, c) => matrix('bmatrix', r, c, `Matrice ${r} × ${c} entre crochets`) },
          { size: (r, c) => matrix('vmatrix', r, c, `Déterminant ${r} × ${c}`) },
          { size: (r, c) => matrix('matrix', r, c, `Tableau ${r} × ${c} sans délimiteurs`) },
          { size: (r) => matrix('pmatrix', r, 1, `Vecteur colonne à ${r} composantes`) },
          { size: (r, c) => matrix('pmatrix', 1, c, `Vecteur ligne à ${c} composantes`) }
        ]],
        ['Systèmes et alignements', [
          { size: (r) => matrix('cases', r, 1, `Système de ${r} équations`) },
          { size: (r) => [`\\begin{cases}\\square & \\text{si } \\square\\\\\\square & \\text{sinon}\\end{cases}`, `\\begin{cases}#? & \\text{si } #?\\\\#? & \\text{sinon}\\end{cases}`, 'Fonction définie par morceaux'] },
          { size: (r) => [`\\begin{aligned}a&=b\\\\&=c\\end{aligned}`, `\\begin{aligned}${Array.from({ length: r }, (_, k) => (k ? '&=#?' : '#?&=#?')).join('\\\\')}\\end{aligned}`, `Calcul aligné sur « = » (${r} lignes)`] }
        ]],
        ['Points', [P('\\cdots', '\\cdots', 'Points médians'), P('\\vdots', '\\vdots', 'Points verticaux'), P('\\ddots', '\\ddots', 'Points diagonaux'), P('\\ldots', '\\ldots', 'Points de suspension')]]
      ]
    },
    {
      id: 'relations', name: 'Opérations et relations', tab: 'Relations', sections: [
        ['Opérations', [
          P('+'), P('-', '-', 'Moins'), P('\\times', '\\times', 'Multiplication'), P('\\cdot', '\\cdot', 'Point de multiplication'), P('\\div', '\\div', 'Division'),
          P('\\pm', '\\pm', 'Plus ou moins'), P('\\mp', '\\mp', 'Moins ou plus'), P('\\circ', '\\circ', 'Rond (composée)'), P('\\ast', '\\ast', 'Étoile'),
          P('\\oplus', '\\oplus', 'Plus cerclé'), P('\\otimes', '\\otimes', 'Produit tensoriel'), P('\\wedge', '\\wedge', 'Produit vectoriel'),
          P('\\%', '\\%', 'Pourcentage'), P('\\degree', '\\degree', 'Degré'), P('\\infty', '\\infty', 'Infini'), P('\\partial', '\\partial', 'Dérivée partielle (symbole)'), P('\\nabla', '\\nabla', 'Nabla')
        ]],
        ['Relations', [
          P('='), P('\\neq', '\\neq', 'Différent'), P('<', '<', 'Inférieur'), P('>', '>', 'Supérieur'), P('\\leq', '\\leq', 'Inférieur ou égal'), P('\\geq', '\\geq', 'Supérieur ou égal'),
          P('\\leqslant', '\\leqslant', 'Inférieur ou égal (français)'), P('\\geqslant', '\\geqslant', 'Supérieur ou égal (français)'),
          P('\\approx', '\\approx', 'Environ égal'), P('\\simeq', '\\simeq', 'Asymptotiquement égal'), P('\\sim', '\\sim', 'Équivalent à'), P('\\equiv', '\\equiv', 'Identique, congru'),
          P('\\cong', '\\cong', 'Isomorphe'), P('\\propto', '\\propto', 'Proportionnel'), P('\\ll', '\\ll', 'Très inférieur'), P('\\gg', '\\gg', 'Très supérieur'),
          P('\\perp', '\\perp', 'Perpendiculaire'), P('\\parallel', '\\parallel', 'Parallèle'), P('\\mid', '\\mid', 'Divise'), P('\\coloneqq', '\\coloneqq', 'Défini par')
        ]],
        ['Symboles', [
          P('\\Re', '\\Re', 'Partie réelle'), P('\\Im', '\\Im', 'Partie imaginaire'), P('\\angle', '\\angle', 'Angle'), P('\\triangle', '\\triangle', 'Triangle'),
          P('\\square', '\\square', 'Carré'), P('\\dagger', '\\dagger', 'Croix'), P('\\star', '\\star', 'Étoile'), P('\\checkmark', '\\checkmark', 'Coche')
        ]]
      ]
    },
    {
      id: 'fleches', name: 'Flèches', sections: [
        ['Flèches', [
          P('\\to', '\\to', 'Tend vers'), P('\\leftarrow', '\\leftarrow', 'Flèche à gauche'), P('\\leftrightarrow', '\\leftrightarrow', 'Flèche double'),
          P('\\mapsto', '\\mapsto', 'Associe à'), P('\\longrightarrow', '\\longrightarrow', 'Longue flèche'), P('\\uparrow', '\\uparrow', 'Croît'), P('\\downarrow', '\\downarrow', 'Décroît'),
          P('\\nearrow', '\\nearrow', 'Flèche montante'), P('\\searrow', '\\searrow', 'Flèche descendante'), P('\\hookrightarrow', '\\hookrightarrow', 'Injection'),
          P('\\rightleftharpoons', '\\rightleftharpoons', 'Équilibre'), P('\\xrightarrow{f}', '\\xrightarrow{#?}', 'Flèche avec texte')
        ]],
        ['Implications', [
          P('\\Rightarrow', '\\Rightarrow', 'Implique'), P('\\Leftarrow', '\\Leftarrow', 'Est impliqué par'), P('\\Leftrightarrow', '\\Leftrightarrow', 'Équivaut à'),
          P('\\Longrightarrow', '\\Longrightarrow', 'Implique (longue)'), P('\\Longleftrightarrow', '\\Longleftrightarrow', 'Équivaut à (longue)')
        ]]
      ]
    },
    {
      id: 'ensembles', name: 'Ensembles et logique', tab: 'Ensembles', sections: [
        ['Ensembles', [
          P('\\in', '\\in', 'Appartient à'), P('\\notin', '\\notin', "N'appartient pas à"), P('\\ni', '\\ni', 'Contient'),
          P('\\subset', '\\subset', 'Inclus dans'), P('\\subseteq', '\\subseteq', 'Inclus ou égal'), P('\\not\\subset', '\\not\\subset', 'Non inclus'), P('\\supset', '\\supset', 'Contient (ensemble)'),
          P('\\cup', '\\cup', 'Union'), P('\\cap', '\\cap', 'Intersection'), P('\\setminus', '\\setminus', 'Privé de'), P('\\emptyset', '\\emptyset', 'Ensemble vide'),
          P('\\mathbb{N}', '\\mathbb{N}', 'Entiers naturels'), P('\\mathbb{Z}', '\\mathbb{Z}', 'Entiers relatifs'), P('\\mathbb{Q}', '\\mathbb{Q}', 'Rationnels'),
          P('\\mathbb{R}', '\\mathbb{R}', 'Réels'), P('\\mathbb{C}', '\\mathbb{C}', 'Complexes'), P('\\mathbb{R}^{*}', '\\mathbb{R}^{*}', 'Réels non nuls'),
          P('\\mathbb{R}_{+}', '\\mathbb{R}_{+}', 'Réels positifs'), P('\\overline{A}', '\\overline{#0}', 'Complémentaire'), P('\\mathcal{P}(E)', '\\mathcal{P}\\left(#?\\right)', 'Ensemble des parties')
        ]],
        ['Logique', [
          P('\\forall', '\\forall', 'Pour tout'), P('\\exists', '\\exists', 'Il existe'), P('\\exists!', '\\exists!', 'Il existe un unique'), P('\\nexists', '\\nexists', "Il n'existe pas"),
          P('\\neg', '\\neg', 'Non'), P('\\land', '\\land', 'Et'), P('\\lor', '\\lor', 'Ou'), P('\\Rightarrow', '\\Rightarrow', 'Implique'), P('\\Leftrightarrow', '\\Leftrightarrow', 'Équivaut à'),
          P('\\vdash', '\\vdash', 'Déduit'), P('\\models', '\\models', 'Modèle de'), P('\\top', '\\top', 'Vrai'), P('\\bot', '\\bot', 'Faux')
        ]]
      ]
    },
    {
      id: 'grec', name: 'Lettres grecques', tab: 'Grec', sections: [
        ['Minuscules', greek(['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega'])],
        ['Majuscules', greek(['Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega'])]
      ]
    },
    // Lettres mathématiques (Unicode, comme dans la liste des caractères spéciaux) : un style, puis ses lettres
    // (groupes ajoutés par letterGroups()) ; les majuscules tapées restent des lettres normales.
    // « Appliquer un style » : sélection, ou lettres tapées ensuite, dans ce style (un second clic l'arrête).
    {
      id: 'lettres', name: 'Lettres mathématiques', tab: 'Lettres', letters: true, sections: [
        ['Appliquer un style', [
          P('\\mathbb{A}', 'style:double-struck', 'Style double barre'), P('\\mathcal{A}', 'style:calligraphic', 'Style calligraphique'),
          P('\\mathscr{A}', 'style:script', 'Style ronde'), P('\\mathfrak{A}', 'style:fraktur', 'Style gothique'),
          P('\\mathbf{A}', 'style:bold', 'Style gras'), P('\\mathrm{A}', 'style:up', 'Style droit'), P('\\mathsf{A}', 'style:sans-serif', 'Style sans empattement')
        ]]
      ]
    }
  ];

  // ----- Fenêtre -----

  const dialog = $('math-dialog');
  const field = $('math-input');
  const codeBox = $('math-code');
  const errorsBox = $('math-errors');
  const catsBox = $('math-cats');
  const palette = $('math-palette');
  const search = $('math-search');
  const okBtn = $('math-ok');
  const deleteBtn = $('math-delete');
  const titleEl = $('math-title');
  let editing = null; // équation du texte en cours de modification
  let savedRange = null; // endroit du texte où insérer
  let built = false;
  let current = 'structures';
  let letterStyle = 0; // style choisi dans l'onglet « Lettres »
  let alignTouched = false;
  let EM = null; // pont du moteur : insert / replace / remove (moteur/ecriture.js)

  const RECENTS = 'ft-formules-recents';
  const OPTIONS = 'ft-formules-options';
  const DEFAULTS = 'ft-formules-defaut';
  const store = {
    get(key, def) { try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? def : v; } catch { return def; } },
    set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* stockage indisponible */ } }
  };
  // Réglages par défaut des nouvelles équations (null : aucun, chaque équation part des derniers choisis).
  const DEFAULT_KEYS = ['block', 'align', 'numbered', 'chap', 'box', 'color'];
  function defaults() {
    const d = store.get(DEFAULTS, null);
    if (!d || typeof d !== 'object') return null;
    return {
      block: d.block !== false,
      align: d.align === 'gauche' ? 'gauche' : '',
      numbered: !!d.numbered,
      chap: !!(d.numbered && d.chap),
      box: d.box === 'cadre' || d.box === 'colore' ? d.box : '',
      color: d.box === 'colore' ? String(d.color || '') : ''
    };
  }
  function setDefaults(o) {
    if (!o) { try { localStorage.removeItem(DEFAULTS); } catch { /* stockage indisponible */ } return; }
    const d = {};
    for (const k of DEFAULT_KEYS) d[k] = o[k];
    d.block = o.block !== false;
    if (!d.numbered) d.chap = false;
    store.set(DEFAULTS, d);
  }
  // Réglages d'une nouvelle équation sur sa propre ligne : ceux par défaut (sans la disposition).
  function blockDefaults() {
    const d = defaults();
    if (!d) return {};
    const { block, ...rest } = d;
    return rest;
  }
  const sameAsDefaults = (o) => { const d = defaults(); return !!d && DEFAULT_KEYS.every((k) => (d[k] || '') === (o[k] || '')); };

  function remember(item) {
    const list = store.get(RECENTS, []).filter((r) => Array.isArray(r) && r[1] !== item[1]);
    list.unshift(item);
    store.set(RECENTS, list.slice(0, 24));
  }

  // Styles de « Appliquer un style » (MathLive : \\mathbb, \\mathcal, \\mathscr, \\mathfrak, \\mathbf, \\mathrm, \\mathsf).
  const STYLES = {
    'double-struck': { variant: 'double-struck' }, calligraphic: { variant: 'calligraphic' }, script: { variant: 'script' },
    fraktur: { variant: 'fraktur' }, bold: { variant: 'normal', variantStyle: 'bold' }, up: { variant: 'normal', variantStyle: 'up' },
    'sans-serif': { variant: 'sans-serif' }
  };
  // (#0 : sélection ; sans sélection, case à remplir.)
  const insertCode = (ins) => {
    field.focus();
    if (ins.startsWith('style:')) {
      if (STYLES[ins.slice(6)]) field.applyStyle(STYLES[ins.slice(6)], { operation: 'toggle' });
      syncCode();
      return;
    }
    if (field.selectionIsCollapsed !== false) ins = ins.replace(/#0/g, '#?');
    field.insert(ins, { insertionMode: 'replaceSelection', selectionMode: 'placeholder', format: 'latex' });
    field.focus();
    syncCode();
  };

  // ----- Lettres mathématiques (liste des caractères spéciaux, insert.js) -----

  // Caractères dessinés par la police « Tomatoes Maths » (fonts/maths.css), et non par le dessin des équations.
  const MATH_CHAR = /^(?:[\u{1D400}-\u{1D7FF}]|[ℂℇℊ-ℓℕℙ-ℝℤℨℬℭℯ-ℱℳℴⅅ-ⅉ])$/u;
  const GREEK_NAMES = ['Alpha', 'Bêta', 'Gamma', 'Delta', 'Epsilon', 'Zêta', 'Êta', 'Thêta', 'Thêta (variante)', 'Iota', 'Kappa',
    'Lambda', 'Mu', 'Nu', 'Xi', 'Omicron', 'Pi', 'Rhô', 'Sigma', 'Tau', 'Upsilon', 'Phi', 'Chi', 'Psi', 'Oméga', 'Nabla',
    'alpha', 'bêta', 'gamma', 'delta', 'epsilon', 'zêta', 'êta', 'thêta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'omicron',
    'pi', 'rhô', 'sigma final', 'sigma', 'tau', 'upsilon', 'phi', 'chi', 'psi', 'oméga',
    'd rond', 'epsilon (variante)', 'thêta (variante)', 'kappa (variante)', 'phi (variante)', 'rhô (variante)', 'pi (variante)'];
  const GREEK = 'ΑΒΓΔΕΖΗΘϴΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ∇αβγδεζηθικλμνξοπρςστυφχψω∂ϵϑϰϕϱϖ';
  const OTHER_NAMES = {
    'ℓ': 'l cursif', '℘': 'P de Weierstrass', 'ℏ': 'h barré', 'ℎ': 'h (constante de Planck)', 'ℵ': 'Aleph', 'ℶ': 'Beth', 'ℷ': 'Gimel',
    'ℸ': 'Daleth', '∂': 'd rond', '∇': 'Nabla', 'ϵ': 'epsilon (variante)', 'ϑ': 'thêta (variante)', 'ϰ': 'kappa (variante)',
    'ϕ': 'phi (variante)', 'ϱ': 'rhô (variante)', 'ϖ': 'pi (variante)', '𝚤': 'i sans point', '𝚥': 'j sans point',
    'ⅅ': 'D droit double barre', 'ⅆ': 'd droit double barre (différentielle)', 'ⅇ': 'e droit double barre', 'ⅈ': 'i droit double barre',
    'ⅉ': 'j droit double barre', '℧': 'Mho', '𝟊': 'Digamma', '𝟋': 'digamma'
  };
  let letterStyles = null;
  // Styles de lettres : [{ name, sample, items: [[caractère, caractère, titre]] }].
  function letterGroups() {
    if (letterStyles) return letterStyles;
    const groups = (window.FTInsert && window.FTInsert.mathGroups && window.FTInsert.mathGroups()) || [];
    letterStyles = groups.map(([name, label, list]) => {
      const greek = list.length && GREEK.includes(list[0][1]) && /^Grec/.test(name);
      const items = list.map(([ch, base]) => {
        let title;
        if (!label) title = OTHER_NAMES[ch] || ch;
        else if (greek) title = `${GREEK_NAMES[GREEK.indexOf(base)] || base} ${label.toLowerCase()}`;
        else title = `${base} ${label.toLowerCase()}`;
        return [ch, ch, title];
      });
      const sample = greek ? (list[GREEK.indexOf('α')] || list[0])[0] : (list[0] || [''])[0];
      return { name: label || 'Autres lettres', sample, items };
    });
    return letterStyles;
  }

  function paletteButton(item) {
    const [d, ins, title] = item;
    const b = document.createElement('button');
    b.type = 'button';
    b.title = title || d;
    if (MATH_CHAR.test(d)) {
      b.className = 'math-char';
      b.textContent = d;
    } else b.innerHTML = render(d, false);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => { insertCode(ins); remember(item); });
    return b;
  }

  // ----- Ruban : groupes de boutons sur trois rangées, lus de gauche à droite ; nom du groupe dessous -----

  function group(caption, children, cls) {
    const g = document.createElement('div');
    g.className = 'math-grp';
    const grid = document.createElement('div');
    grid.className = 'math-grid' + (cls ? ' ' + cls : '');
    // (Structures de taille choisie : une colonne chacune, sur toute la hauteur.)
    const tall = children.filter((c) => c.classList && c.classList.contains('sized')).length;
    grid.style.setProperty('--cols', String(tall ? children.length : Math.max(1, Math.ceil(children.length / 3))));
    grid.append(...children);
    const cap = document.createElement('div');
    cap.className = 'math-grp-cap';
    cap.textContent = caption;
    g.append(grid, cap);
    return g;
  }
  const itemOf = (it) => (it.size ? it.size(size.r, size.c) : it);
  function section(name, items) {
    return group(name, items.map((it) => {
      const b = paletteButton(itemOf(it));
      if (it.size) b.classList.add('sized');
      return b;
    }));
  }

  // Taille des matrices ; lignes et colonnes à ajouter ou retirer dans la matrice où est le curseur.
  function sizeGroups() {
    const box = document.createElement('div');
    box.className = 'math-size';
    const input = (key, label) => {
      const l = document.createElement('label');
      const i = document.createElement('input');
      i.type = 'number';
      i.dataset.int = '';
      i.min = 1;
      i.max = 10;
      i.value = size[key];
      i.dataset.key = key;
      i.addEventListener('change', () => {
        size[key] = Math.max(1, Math.min(10, parseInt(i.value, 10) || 1));
        show(current);
        palette.querySelector(`.math-size input[data-key="${key}"]`).focus();
      });
      l.append(label, i);
      return l;
    };
    box.append(input('r', 'Lignes'), input('c', 'Colonnes'));
    const sizeGrp = group('Taille', []);
    sizeGrp.querySelector('.math-grid').replaceWith(box);
    const command = (text, cmd, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'math-cmd';
      b.textContent = text;
      b.title = title;
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => { field.focus(); field.executeCommand(cmd); syncCode(); });
      return b;
    };
    const cmds = document.createElement('div');
    cmds.className = 'math-cmds';
    cmds.append(
      command('+ ligne', 'addRowAfter', 'Ajouter une ligne sous le curseur'),
      command('+ colonne', 'addColumnAfter', 'Ajouter une colonne après le curseur'),
      command('− ligne', 'removeRow', 'Retirer la ligne du curseur'),
      command('− colonne', 'removeColumn', 'Retirer la colonne du curseur')
    );
    const cmdGrp = group('Lignes et colonnes', []);
    cmdGrp.querySelector('.math-grid').replaceWith(cmds);
    return [sizeGrp, cmdGrp];
  }

  // Onglet « Lettres » : boutons des styles (une lettre dans chaque style), lettres du style choisi.
  function letterRibbon() {
    const styles = letterGroups();
    if (!styles.length) return [];
    letterStyle = Math.max(0, Math.min(styles.length - 1, letterStyle));
    const buttons = styles.map((st, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = st.sample;
      b.title = st.name;
      b.classList.toggle('on', i === letterStyle);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        letterStyle = i;
        store.set(OPTIONS, { ...store.get(OPTIONS, {}), style: i });
        show('lettres');
      });
      return b;
    });
    const st = styles[letterStyle];
    return [group('Style : ' + st.name, buttons, 'math-styles'), group('Lettres', st.items.map(paletteButton), 'math-letters')];
  }

  function show(id) {
    current = id;
    for (const b of catsBox.querySelectorAll('button')) b.classList.toggle('on', b.dataset.cat === id);
    const cat = CATS.find((c) => c.id === id) || CATS[1];
    const out = [];
    if (cat.id === 'recents') {
      const list = store.get(RECENTS, []).filter((r) => Array.isArray(r) && r.length === 3);
      if (list.length) out.push(section('Récemment insérés', list));
      else {
        const p = document.createElement('p');
        p.className = 'math-empty';
        p.textContent = 'Aucun élément inséré récemment.';
        out.push(p);
      }
    }
    if (cat.letters) out.push(...letterRibbon());
    const groups = cat.sections.map(([name, items]) => section(name, items));
    if (cat.sized) {
      const [sizeGrp, cmdGrp] = sizeGroups();
      out.push(sizeGrp, ...groups, cmdGrp);
    } else out.push(...groups);
    palette.replaceChildren(...out);
    palette.scrollLeft = 0;
    store.set(OPTIONS, { ...store.get(OPTIONS, {}), tab: id });
  }

  // Recherche dans tous les onglets, lettres mathématiques comprises. Un mot d'une lettre (« R double barre »)
  // doit être un mot entier.
  const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let index = null;
  function searchIndex() {
    if (index) return index;
    index = [];
    const add = (item, where) => {
      const hay = fold(`${item[2]} ${item[0]} ${where}`);
      index.push({ item, hay, words: new Set(hay.split(/[\s(),.'’]+/)) });
    };
    for (const cat of CATS) for (const [name, items] of cat.sections) for (const it of items) if (!it.size) add(it, `${name} ${cat.name}`);
    for (const st of letterGroups()) for (const it of st.items) add(it, 'lettre mathématique');
    return index;
  }
  function find(q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) return show(current);
    const seen = new Set();
    const hits = [];
    const dynamic = CATS.flatMap((c) => c.sections.flatMap(([name, items]) => items.filter((it) => it.size).map((it) => ({ it, where: `${name} ${c.name}` }))));
    const entries = searchIndex().concat(dynamic.map(({ it, where }) => {
      const item = itemOf(it);
      const hay = fold(`${item[2]} ${item[0]} ${where}`);
      return { item, hay, words: new Set(hay.split(/[\s(),.'’]+/)) };
    }));
    for (const e of entries) {
      if (words.every((w) => (w.length === 1 ? e.words.has(w) : e.hay.includes(w))) && !seen.has(e.item[1])) { seen.add(e.item[1]); hits.push(e.item); }
    }
    for (const b of catsBox.querySelectorAll('button')) b.classList.remove('on');
    if (!hits.length) {
      const p = document.createElement('p');
      p.className = 'math-empty';
      p.textContent = 'Aucun symbole trouvé.';
      palette.replaceChildren(p);
      return;
    }
    palette.replaceChildren(section(`Résultats (${hits.length})`, hits.slice(0, 120)));
    palette.scrollLeft = 0;
  }

  function build() {
    if (built) return;
    built = true;
    catsBox.append(...CATS.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.cat = c.id;
      b.setAttribute('role', 'tab');
      b.textContent = c.tab || c.name;
      if (c.tab && c.id !== 'recents') b.title = c.name;
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => { search.value = ''; show(c.id); });
      return b;
    }));
    setupField(field);
    field.addEventListener('input', syncCode);
    field.addEventListener('paste', (e) => pasteInto(field, e), true);
    search.addEventListener('input', () => find(search.value));
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const b = palette.querySelector('.math-grid button'); if (b) b.click(); }
      if (e.key === 'Escape' && search.value) { e.preventDefault(); e.stopPropagation(); search.value = ''; show(current); }
    });
    // Ctrl+F : recherche.
    dialog.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopPropagation();
        search.focus();
        search.select();
      }
    }, true);
    codeBox.addEventListener('input', () => {
      field.setValue(codeBox.value, { silenceNotifications: true });
      showErrors(codeBox.value);
    });
    codeBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); validate(); }
    });
    $('math-default').addEventListener('click', () => { setDefaults(options()); syncOptions(); });
    for (const c of [$('math-com-g'), $('math-com-d')]) {
      c.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); validate(); } });
    }
    for (const r of dialog.querySelectorAll('input[name="math-mode"], input[name="math-align"], #math-box, #math-numero, #math-chap')) {
      r.addEventListener('change', () => {
        if (r.name === 'math-align') alignTouched = true;
        // Équation numérotée : à gauche, numéro à droite (sauf alignement choisi).
        if (r.id === 'math-numero' && r.checked && !alignTouched) setRadio('math-align', 'gauche');
        syncOptions();
      });
    }
    $('math-code-toggle').addEventListener('click', () => {
      const open = !$('math-code-row').classList.contains('open');
      $('math-code-row').classList.toggle('open', open);
      $('math-code-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
      store.set(OPTIONS, { ...store.get(OPTIONS, {}), code: open });
      if (open) syncCode();
    });
  }

  function syncCode() {
    if (document.activeElement !== codeBox) codeBox.value = field.value;
    showErrors(field.value);
  }
  function showErrors(latex) {
    const errs = window.FTLatex ? window.FTLatex.check(clean(latex)) : [];
    errorsBox.textContent = errs.length ? 'Code LaTeX : ' + errs.join(' ; ') + '.' : '';
    errorsBox.hidden = !errs.length;
  }

  const radio = (name) => (dialog.querySelector(`input[name="${name}"]:checked`) || {}).value || '';
  const setRadio = (name, value) => { const r = dialog.querySelector(`input[name="${name}"][value="${value}"]`); if (r) r.checked = true; };
  // Encadrement : une liste (aucun, cadre, encadré coloré de la couleur principale ou d'une autre couleur).
  const boxOf = () => { const [box, color = ''] = $('math-box').value.split(':'); return { box, color: box === 'colore' ? color : '' }; };
  const setBox = (box, color) => {
    const sel = $('math-box');
    sel.value = box === 'colore' ? (color ? 'colore:' + color : 'colore') : box === 'cadre' ? 'cadre' : '';
    if (sel.selectedIndex < 0) sel.value = box === 'colore' ? 'colore' : '';
  };
  function syncOptions() {
    const block = radio('math-mode') === 'block';
    dialog.classList.toggle('math-inline-mode', !block);
    $('math-chap').disabled = !block || !$('math-numero').checked;
    // Équation sur sa ligne et centrée : écrite au milieu de la zone.
    field.classList.toggle('math-field-block', block && radio('math-align') !== 'gauche');
    const def = $('math-default');
    if (def) {
      const same = sameAsDefaults(options());
      def.disabled = same;
      def.textContent = same ? 'Réglages par défaut' : 'Définir par défaut';
    }
  }
  function options() {
    const block = radio('math-mode') === 'block';
    const { box, color } = boxOf();
    return {
      block,
      numbered: block && $('math-numero').checked,
      chap: block && $('math-numero').checked && $('math-chap').checked,
      align: block ? radio('math-align') : '',
      box,
      color,
      comG: block ? $('math-com-g').value.trim() : '',
      comD: block ? $('math-com-d').value.trim() : ''
    };
  }

  // Ouvre la fenêtre : équation du texte à modifier, ou nouvelle (o : réglages de départ).
  function open(target, o = {}) {
    if (!ML) return;
    build();
    editing = target && target.isConnected ? target : null;
    savedRange = editing ? null : (EM ? EM.mark() : null);
    // Nouvelle équation : réglages par défaut s'il y en a (sur sa propre ligne seulement quand la ligne du
    // curseur est vide), sinon les derniers choisis.
    const d = editing ? null : defaults();
    const V = window.FTFormuleVue;
    const start = d ? { ...d, block: d.block && (!V || !V.lineEmpty || V.lineEmpty()) } : store.get(OPTIONS, {});
    const info = editing ? infoOf(editing) : { ...start, latex: o.latex || '', ...o };
    field.value = info.latex || '';
    setRadio('math-mode', info.block ? 'block' : 'inline');
    setRadio('math-align', info.align === 'gauche' ? 'gauche' : '');
    $('math-numero').checked = !!(info.block && info.numbered);
    $('math-eq-num').textContent = editing && info.numbered && info.eq ? info.eq : '';
    // Numéros par chapitre : réglage du document (toutes ses équations numérotées).
    $('math-chap').checked = !!(window.FTFormuleVue && window.FTFormuleVue.chapters()) || !!(d && d.numbered && d.chap);
    setBox(info.box || '', info.color || '');
    $('math-com-g').value = info.comG || '';
    $('math-com-d').value = info.comD || '';
    alignTouched = !!editing;
    syncOptions();
    const opts = store.get(OPTIONS, {});
    const codeOpen = !!opts.code;
    $('math-code-row').classList.toggle('open', codeOpen);
    $('math-code-toggle').setAttribute('aria-expanded', codeOpen ? 'true' : 'false');
    syncCode();
    titleEl.textContent = editing ? 'Modifier l’équation' : 'Nouvelle équation';
    okBtn.textContent = editing ? 'Valider' : 'Insérer';
    deleteBtn.hidden = !editing;
    search.value = '';
    if (Number.isInteger(opts.style)) letterStyle = opts.style;
    show(CATS.some((c) => c.id === opts.tab) ? opts.tab : current);
    dialog.showModal();
    setTimeout(() => field.focus(), 0);
  }

  function validate() {
    const latex = clean(field.value);
    const o = options();
    dialog.close();
    // Réglages gardés pour la prochaine équation.
    store.set(OPTIONS, { ...store.get(OPTIONS, {}), block: o.block, align: o.align, numbered: o.numbered, box: o.box, color: o.color });
    if (!EM) return;
    if (!latex) {
      if (editing && editing.isConnected) EM.remove(editing);
      return;
    }
    const info = editing ? infoOf(editing) : {};
    const el = element({ ...info, ...o, latex, eq: o.numbered ? info.eq : '', xid: info.xid });
    if (editing && editing.isConnected) EM.replace(editing, el);
    else EM.insert(el, savedRange);
    if (o.numbered && window.FTFormuleVue && window.FTFormuleVue.chapters() !== o.chap) window.FTFormuleVue.setChapters(o.chap);
  }

  if (dialog) {
    okBtn.addEventListener('click', validate);
    $('math-cancel').addEventListener('click', () => dialog.close());
    deleteBtn.addEventListener('click', () => {
      dialog.close();
      if (editing && editing.isConnected && EM) EM.remove(editing);
    });
    // Entrée valide (Maj+Entrée : nouvelle ligne dans un tableau ou un système) ; Échap ferme.
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); validate(); }
      if (e.key === 'Escape' && field.mode !== 'latex') { e.preventDefault(); e.stopPropagation(); dialog.close(); }
    }, true);
    const btn = $('math-btn');
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => open(null));
  }

  window.FTFormules = {
    render,
    split,
    clean,
    infoOf,
    element,
    html,
    setupField,
    pasteInto,
    open,
    // Éléments de la palette (barre d'outils de l'équation modifiée dans le texte).
    quick: () => [
      ['\\frac{a}{b}', '\\frac{#@}{#?}', 'Fraction'],
      ['x^{n}', '#@^{#?}', 'Exposant'],
      ['x_{i}', '#@_{#?}', 'Indice'],
      ['\\sqrt{x}', '\\sqrt{#0}', 'Racine carrée'],
      ['\\left(x\\right)', '\\left(#0\\right)', 'Parenthèses'],
      ['\\sum_{i=1}^{n}', '\\sum_{#?}^{#?}', 'Somme'],
      ['\\int_{a}^{b}', '\\int_{#?}^{#?}#0\\,\\mathrm{d}#?', 'Intégrale'],
      ['\\lim_{x\\to a}', '\\lim_{#?\\to #?}', 'Limite'],
      ['\\vec{u}', '\\vec{#0}', 'Vecteur'],
      ['\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', '\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}', 'Matrice 2 × 2'],
      ['\\alpha', '\\alpha', 'Alpha'],
      ['\\leq', '\\leq', 'Inférieur ou égal'],
      ['\\infty', '\\infty', 'Infini']
    ],
    remember,
    drawInto,
    defaults,
    setDefaults,
    blockDefaults,
    // Réglages changés (clic droit) : l'équation est refaite avec eux.
    apply(target, changes) {
      if (!EM || !target || !target.isConnected) return;
      const info = infoOf(target);
      // Équation passée sur sa propre ligne : réglages par défaut (sauf ceux choisis ici).
      const o = { ...info, ...(changes.block && !info.block ? blockDefaults() : {}), ...changes };
      // Équation numérotée : à gauche, numéro à droite (usage des ouvrages de mathématiques).
      if (changes.numbered && !info.numbered && !('align' in changes)) o.align = 'gauche';
      if (changes.numbered && window.FTFormuleVue) o.chap = window.FTFormuleVue.chapters();
      if (!o.block) { o.numbered = false; o.align = ''; o.comG = ''; o.comD = ''; }
      if (o.box !== 'colore') o.color = '';
      EM.replace(target, element({ ...o, eq: o.numbered ? info.eq : '' }));
    },
    remove(target) { if (EM && target && target.isConnected) EM.remove(target); },
    // Copie d'une équation (mêmes réglages, sans son numéro) au curseur.
    insertCopy(info) { if (EM) EM.insert(element({ ...info, eq: '', xid: '', ref: '' }), EM.mark()); },
    useEngine(bridge) { EM = bridge; },
    isOpen: () => !!(dialog && dialog.open)
  };
})();
