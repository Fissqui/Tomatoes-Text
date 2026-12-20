// Correcteur dans le nouveau moteur (remplace spell.js) : orthographe en rouge, grammaire en bleu, mots
// répétés en vert, synonymes au clic droit. Mêmes règles et mêmes surlignages que les versions 1.x, mais :
// - le texte est lu dans le modèle (un passage par bloc de texte), une seule fois par bloc : un bloc que
//   l'on ne touche pas n'est jamais relu (très long document : seule la partie modifiée est revue) ;
// - les surlignages ne sont posés que sur les blocs affichés, et refaits quand l'affichage défile ;
// - la grammaire n'est demandée que pour les passages affichés ;
// - quand LanguageTool est installé, il relit aussi l'orthographe des passages affichés : son verdict
//   remplace celui de Hunspell, et ses propositions de correction viennent avec la faute (le clic droit
//   n'attend rien). Hunspell reste la première lecture de tout le document, et le seul correcteur sans
//   LanguageTool ;
// - trois dictionnaires de l'utilisateur : noms propres et mots nouveaux (tous les documents),
//   abréviations (documents du projet).
(function () {
  const M = window.FTMoteur;
  const { view } = M;
  const { TextSelection } = PM.state;
  const mount = view.dom;
  const workspace = document.getElementById('workspace');
  const api = window.frameText;
  const FAR = 'data-pm-far';

  const WORD = /[\p{L}\p{M}](?:[\p{L}\p{M}'’·-]*[\p{L}\p{M}])?/gu;
  const ELISIONS = new Set(['l', 'd', 'j', 'm', 'n', 's', 't', 'c', 'qu', 'jusqu', 'lorsqu', 'puisqu', 'quoiqu', 'dell', 'nell', 'all', 'dall', 'sull', 'un', 'quest', 'quell']);
  const NOT_WORDS = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/g;
  const TYPING_PAUSE = 1500;
  const MAX_CACHE = 500;
  const HAN = /\p{Script=Han}/u;
  const MATH_LETTERS = /[\u{1D400}-\u{1D7FF}\u2100-\u214F]/u;
  const APP_WORDS = new Set(['Tomatoes', 'Mindmap', 'mindmap', 'AAT', 'Piennolo', 'Costoluto', 'Brandywine', 'Black', 'Krim', 'Text', 'Romana', 'Marzano', 'Cuore', 'Bue', 'Datterino', 'Green', 'Zebra', 'Pantano', 'Romanesco']);
  const DOUBLE_OK = new Set(['nous', 'vous']);
  const SPACES = /^[\s  ]+$/;
  const CODES = new Set(['fr', 'en', 'de', 'es', 'it', 'pt', 'zh']);
  // Objet dans la ligne (formule, renvoi…) : un caractère qui n'est pas une lettre ; saut de ligne : « \n ».
  const leaf = (n) => (n.type.name === 'hard_break' ? '\n' : '￼');
  // Pas relus : blocs de code, références de la bibliographie (noms propres, titres en toutes langues).
  const unchecked = (n) => !!n.type.spec.code || /(^|\s)ft-bib(\s|$)/.test((n.attrs.a && n.attrs.a.class) || '');

  const known = new Map(); // langue + mot -> bien écrit ? (Hunspell)
  // Orthographe relue par LanguageTool : fautes de chaque passage (langue + texte), avec leurs
  // propositions, et verdict appris pour chaque mot (sert le temps qu'un passage modifié soit relu).
  const ltSpell = new Map(); // langue + passage -> [{ start, end, suggestions }]
  const ltWord = new Map(); // langue + mot -> bien écrit ?
  const ltOff = new Set(); // langues que LanguageTool ne relit pas (pas installé, mandarin…)
  const ltPending = [];
  let ltBusy = false;
  const LT_MAX = 3000;
  const WORDS_MAX = 50000;
  // Dictionnaires de l'utilisateur (apostrophes ramenées à l'apostrophe droite).
  let dict = { noms: new Set(), mots: new Set(), abbr: new Set(), lower: new Set() };
  let dictSign = '';
  let gen = 0; // change quand le dictionnaire personnel est modifié (tout est revérifié)
  const infoOf = new WeakMap(); // bloc de texte -> { text, words }
  const segsOf = new WeakMap(); // bloc de texte -> passages et leur langue [{ start, end, lang }]
  const doneOf = new WeakMap(); // bloc de texte -> vérification faite (gen + langues des passages)
  const grammarCache = new Map();
  const ignored = new Set();
  const pending = [];
  let asking = null; // passage en cours de relecture par le modèle
  // Remarques de grammaire réglées (correction acceptée ou remarque ignorée) : le passage et quelques
  // caractères autour. Le modèle ne peut plus rien signaler à cet endroit, même en relisant la phrase
  // modifiée (sinon il propose parfois une variante de sa correction, et ainsi de suite).
  const quiet = []; // { lang, before, text, after }
  const QUIET_CONTEXT = 10;
  // Dernières remarques reçues pour chaque passage affiché (position du bloc -> [{ lang, part, errors }]) :
  // gardées pendant que le passage modifié est relu, là où le texte n'a pas changé.
  let seen = new Map();
  let spots = [];
  let grammarOn = true;
  let grammarAvailable = true;
  let grammarBusy = false;
  let lastInput = 0;
  let running = false;
  let again = false;
  let started = false;

  let marks = null;

  const principal = () => (window.FTLang ? window.FTLang.principal() : 'fr');
  const langIn = (segs, offset) => (segs.find((s) => offset >= s.start && offset < s.end) || segs[segs.length - 1] || { lang: principal() }).lang;
  // Langues du document qui ont un dictionnaire (le mandarin n'en a pas).
  const spellLangs = () => (window.FTLang ? window.FTLang.list() : [principal()]).filter((c) => c !== 'zh');
  // Faute d'orthographe : mot inconnu dans la langue du passage et, si cette langue a été reconnue (et non
  // choisie à la main pour le paragraphe), dans chacune des autres langues du document. Un mot anglais
  // dans une phrase française (« un workshop ») n'est donc pas souligné quand l'anglais est activé.
  const isWrong = (word, lang, fixed) => !inDict(word) && known.get(lang + '\u0000' + word) === false &&
    (!!fixed || spellLangs().every((c) => c === lang || known.get(c + '\u0000' + word) === false));

  // ----- Dictionnaires de l'utilisateur -----

  const flat = (w) => w.replace(/’/g, '\'');
  // Mot sans son élision (« l’agentivité » → « agentivité ») ni possessif anglais (« Steuart’s » →
  // « Steuart ») : c'est sous cette forme qu'il est rangé dans un dictionnaire.
  function coreOf(word) {
    let w = word;
    const elided = /^([\p{L}]{1,7})['’](?=\p{L})/u.exec(w);
    if (elided && ELISIONS.has(elided[1].toLowerCase())) w = w.slice(elided[0].length);
    if (w.length > 3) w = w.replace(/['’]s$/u, '');
    return w;
  }
  function inDict(word) {
    if (!dict.noms.size && !dict.mots.size && !dict.abbr.size) return false;
    for (const form of new Set([word, coreOf(word)])) {
      const w = flat(form);
      if (dict.noms.has(w) || dict.mots.has(w) || dict.abbr.has(w)) return true;
      // En début de phrase : « Agentivité » pour « agentivité ».
      const low = w.charAt(0).toLocaleLowerCase() + w.slice(1);
      if (low !== w && dict.mots.has(low)) return true;
      // En capitales : « KALECKI » pour « Kalecki ».
      if (w.length > 1 && w === w.toLocaleUpperCase() && dict.lower.has(w.toLocaleLowerCase())) return true;
    }
    return false;
  }
  // Dictionnaires relus (document ouvert, fichier modifié, projet changé) : tout est revérifié s'ils
  // ont changé.
  async function loadDicts() {
    if (!api.spellLists) return;
    let l;
    try { l = await api.spellLists(); } catch { return; }
    if (!l) return;
    const sign = JSON.stringify(l);
    if (sign === dictSign) return;
    dictSign = sign;
    const set = (list) => new Set((list || []).map((w) => flat(String(w))));
    dict = { noms: set(l.noms), mots: set(l.mots), abbr: set(l.abbr), lower: new Set([...(l.noms || []), ...(l.mots || [])].map((w) => flat(String(w)).toLocaleLowerCase())) };
    gen++;
    schedule(0);
  }
  async function addToDict(spot, kind) {
    const word = coreOf(spot.word);
    let saved = word;
    try { saved = (await api.spellAdd(spot.word, kind)) || word; } catch { /* fichier indisponible */ }
    const w = flat(saved);
    dict[kind].add(w);
    if (kind !== 'abbr') dict.lower.add(w.toLocaleLowerCase());
    paint();
  }

  // ----- Orthographe par LanguageTool -----

  const learn = (map, key, v) => {
    map.set(key, v);
    if (map.size > WORDS_MAX) map.delete(map.keys().next().value);
  };
  // Mot inconnu de la langue de son passage, connu d'une autre langue du document (« un workshop ») ?
  // Les langues pas encore interrogées le sont ensuite (le mot n'est pas souligné en attendant).
  const otherAsk = new Map();
  function validElsewhere(word, lang, fixed) {
    if (fixed) return false;
    let unsure = false;
    for (const c of spellLangs()) {
      if (c === lang) continue;
      const v = known.get(c + '\u0000' + word);
      if (v === true) return true;
      if (v === undefined) {
        unsure = true;
        if (!otherAsk.has(c)) otherAsk.set(c, new Set());
        otherAsk.get(c).add(word);
      }
    }
    return unsure;
  }
  async function askOthers() {
    if (!otherAsk.size) return;
    const asked = [...otherAsk].map(([c, set]) => [c, [...set]]);
    otherAsk.clear();
    for (const [c, list] of asked) {
      try {
        const answers = await api.spellCheck(list, c);
        list.forEach((w, i) => known.set(c + '\u0000' + w, answers[i]));
      } catch { list.forEach((w) => known.set(c + '\u0000' + w, false)); }
    }
    paint();
  }

  let ltPaint = 0;
  async function pumpSpell() {
    if (ltBusy) return;
    ltBusy = true;
    try {
      while (ltPending.length) {
        const job = ltPending.shift();
        if (ltSpell.has(job.key) || ltOff.has(job.lang)) continue;
        await askLT(job);
        if (!ltPaint) ltPaint = setTimeout(() => { ltPaint = 0; paint(); }, 120);
      }
    } finally {
      ltBusy = false;
    }
  }
  // Un passage relu par LanguageTool : ses fautes, et le verdict de chacun de ses mots.
  async function askLT(job) {
    let found;
    try { found = await api.spellLT(job.text, job.lang); } catch { found = null; }
    if (!Array.isArray(found)) {
      ltOff.add(job.lang);
      return null;
    }
    ltSpell.set(job.key, found);
    if (ltSpell.size > LT_MAX) ltSpell.delete(ltSpell.keys().next().value);
    for (const w of words(job.text)) {
      const bad = found.some((m) => m.start < w.end && m.end > w.start);
      learn(ltWord, job.lang + '\u0000' + w.word, !bad);
      if (bad) { const c = coreOf(w.word); if (c !== w.word) learn(ltWord, job.lang + '\u0000' + c, false); }
    }
    return found;
  }
  const ltActive = (lang) => !!api.spellLT && lang !== 'zh' && !ltOff.has(lang);
  // Faute d'après LanguageTool pour un mot d'un passage pas encore relu : son verdict déjà appris,
  // sinon celui de Hunspell.
  function wrongWord(word, lang, fixed) {
    if (inDict(word) || APP_WORDS.has(word)) return false;
    const v = ltActive(lang) ? ltWord.get(lang + '\u0000' + word) : undefined;
    if (v === true) return false;
    if (v === false) return !validElsewhere(word, lang, fixed);
    return isWrong(word, lang, fixed);
  }
  const langAttr = (node) => {
    const v = node.attrs && node.attrs.a && node.attrs.a.lang;
    const c = v ? String(v).slice(0, 2).toLowerCase() : '';
    return CODES.has(c) ? c : null;
  };

  function words(text) {
    const masked = text.replace(NOT_WORDS, (m) => ' '.repeat(m.length));
    const list = [];
    for (const m of masked.matchAll(WORD)) {
      const start = m.index;
      const end = start + m[0].length;
      if (m[0].length < 2 || /[\d_]/.test(text[start - 1] || '') || /[\d_]/.test(text[end] || '')) continue;
      // Lettres mathématiques (𝒞, ℍ, 𝔡…) : des symboles, pas des mots.
      if (MATH_LETTERS.test(m[0])) continue;
      list.push({ word: m[0], start, end });
    }
    return list;
  }

  function info(node) {
    let i = infoOf.get(node);
    if (!i) {
      const text = node.textBetween(0, node.content.size, undefined, leaf);
      i = { text, words: words(text) };
      infoOf.set(node, i);
    }
    return i;
  }

  // Blocs de texte d'une partie du document : { node, pos, fixed } (fixed : langue choisie à la main).
  function textblocks(parent, start, fixed, out) {
    parent.forEach((child, offset) => {
      const pos = start + offset;
      if (child.isTextblock) { if (!unchecked(child)) out.push({ node: child, pos, fixed: langAttr(child) || fixed }); }
      else if (!child.isAtom && child.childCount) textblocks(child, pos + 1, langAttr(child) || fixed, out);
    });
    return out;
  }

  // Passage trop court pour la grammaire (il n'est pas relu).
  const tooShort = (lang, part) => (lang === 'zh' ? (part.match(/\p{Script=Han}/gu) || []).length < 6 : part.trim().length < 12 || part.trim().split(/\s+/).length < 3);

  const segsFor = (b) => segsOf.get(b.node) || [{ start: 0, end: info(b.node).text.length, lang: b.fixed || principal() }];

  // ----- Vérification (tout le document, seulement les blocs pas encore vus) -----

  let timer = 0;
  function schedule(delay = 400) {
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  }

  // Vérification en cours : une demande de plus la fait reprendre une fois finie (la promesse rendue
  // est celle de toutes les reprises).
  let current = null;
  function run() {
    if (running) { again = true; return current; }
    running = true;
    current = (async () => {
      do {
        again = false;
        await pass();
      } while (again);
      running = false;
    })();
    return current;
  }

  async function pass() {
    try {
      const doc = view.state.doc;
      const list = textblocks(doc, 0, null, []);
      const L = window.FTLang;
      if (L && L.list().length > 1) {
        const all = await L.segment(list.map((b) => ({ fixed: b.fixed, text: info(b.node).text })));
        list.forEach((b, i) => segsOf.set(b.node, all[i]));
      } else {
        const lang = principal();
        for (const b of list) {
          const s = segsOf.get(b.node);
          const want = b.fixed || lang;
          if (!s || s.length !== 1 || s[0].lang !== want) segsOf.set(b.node, [{ start: 0, end: info(b.node).text.length, lang: want }]);
        }
      }
      const unknown = new Map();
      const free = new Set(); // mots de passages dont la langue a été reconnue (pas choisie à la main)
      const checked = [];
      for (const b of list) {
        const segs = segsOf.get(b.node);
        const stamp = gen + '|' + spellLangs().join(',') + '|' + segs.map((s) => s.lang + s.end).join(',');
        if (doneOf.get(b.node) === stamp) continue;
        checked.push([b.node, stamp]);
        for (const w of info(b.node).words) {
          if (APP_WORDS.has(w.word) || HAN.test(w.word) || inDict(w.word)) continue;
          const lang = langIn(segs, w.start);
          if (!b.fixed) free.add(lang + '\u0000' + w.word);
          if (known.has(lang + '\u0000' + w.word)) continue;
          if (!unknown.has(lang)) unknown.set(lang, new Set());
          unknown.get(lang).add(w.word);
        }
      }
      const g = gen;
      const ask = async (asked) => {
        for (const [lang, set] of asked) {
          const words = [...set];
          const answers = await api.spellCheck(words, lang);
          words.forEach((w, i) => known.set(lang + '\u0000' + w, answers[i]));
        }
      };
      await ask(unknown);
      // Mots inconnus dans la langue de leur passage : cherchés dans les autres langues du document.
      const others = new Map();
      const langsOk = spellLangs();
      for (const key of free) {
        if (known.get(key) !== false) continue;
        const [lang, word] = key.split('\u0000');
        for (const c of langsOk) {
          if (c === lang || known.has(c + '\u0000' + word)) continue;
          if (!others.has(c)) others.set(c, new Set());
          others.get(c).add(word);
        }
      }
      await ask(others);
      if (g === gen) for (const [node, stamp] of checked) doneOf.set(node, stamp);
      paint();
      if (window.FTLang && window.FTLang.refreshStatus) window.FTLang.refreshStatus();
    } catch (err) {
      console.error(err);
      try { paint(); } catch { /* rien à signaler */ }
    }
  }

  // ----- Surlignages (blocs affichés seulement) -----

  function rangeOf(from, to) {
    const a = view.domAtPos(from);
    const b = view.domAtPos(to);
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    return r;
  }

  // Blocs de texte affichés (les blocs loin de l'écran ne le sont pas, dans un très long document) :
  // ceux que donne visibles.js, sinon tous les blocs parcourus un à un.
  const startsOf = new WeakMap(); // document -> position de chaque bloc de premier niveau
  function starts(doc) {
    let a = startsOf.get(doc);
    if (!a) {
      a = new Array(doc.childCount);
      let pos = 0;
      for (let i = 0; i < doc.childCount; i++) { a[i] = pos; pos += doc.child(i).nodeSize; }
      startsOf.set(doc, a);
    }
    return a;
  }
  const take = (node, pos, out) => {
    if (node.isTextblock) { if (!unchecked(node)) out.push({ node, pos, fixed: langAttr(node) }); }
    else if (!node.isAtom && node.childCount) textblocks(node, pos + 1, langAttr(node), out);
  };
  function shownTextblocks() {
    const doc = view.state.doc;
    const list = window.FTVisibles && window.FTVisibles.shownBlocks ? window.FTVisibles.shownBlocks() : null;
    if (list) {
      const at = starts(doc);
      const out = [];
      let ok = true;
      for (const [i, el] of list) {
        const node = i < doc.childCount ? doc.child(i) : null;
        if (!node || !el.pmViewDesc || el.pmViewDesc.node !== node) { ok = false; break; }
        if (!el.hasAttribute(FAR)) take(node, at[i], out);
      }
      if (ok) return out;
    }
    const descs = view.docView.children;
    const out = [];
    let k = -1;
    let pos = 0;
    for (let i = 0; i < doc.childCount; i++) {
      const node = doc.child(i);
      do k++; while (k < descs.length && !descs[k].node);
      const el = descs[k] && descs[k].node === node ? descs[k].dom : view.nodeDOM(pos);
      if (el && el.nodeType === 1 && !el.hasAttribute(FAR)) take(node, pos, out);
      pos += node.nodeSize;
    }
    return out;
  }

  // Surlignages posés : refaits seulement s'ils changent (sinon l'écran n'est pas redessiné).
  let shown = { spell: [], grammar: [], double: [] };
  const same = (a, b) => a.length === b.length && a.every((r, i) => {
    const q = b[i];
    return r.startContainer === q.startContainer && r.startOffset === q.startOffset && r.endContainer === q.endContainer && r.endOffset === q.endOffset;
  });
  function show(next) {
    for (const name of ['spell', 'grammar', 'double']) {
      if (same(next[name], shown[name])) continue;
      marks[name].clear();
      for (const r of next[name]) marks[name].add(r);
    }
    shown = next;
  }

  let paintTimer = 0;
  function paintLater(ms) {
    clearTimeout(paintTimer);
    paintTimer = setTimeout(paint, ms);
  }

  let lastPaint = 0;
  function paint() {
    clearTimeout(paintTimer);
    lastPaint = performance.now();
    if (!marks) return;
    const next = { spell: [], grammar: [], double: [] };
    spots = [];
    if (mount.offsetParent === null) { show(next); return; }
    const nextSeen = new Map();
    const remember = (pos, slot, v) => {
      if (!nextSeen.has(pos)) nextSeen.set(pos, []);
      nextSeen.get(pos)[slot] = v;
    };
    const idle = Date.now() - lastInput >= TYPING_PAUSE;
    let waitForPause = false;
    const texts = new Set();
    const ltTexts = new Set();
    const sel = view.state.selection;
    const head = sel.empty ? sel.head : -1;
    for (const b of shownTextblocks()) {
      const { text, words: list } = info(b.node);
      if (!list.length) continue;
      const base = b.pos + 1;
      const caret = head >= base && head <= base + b.node.content.size ? head - base : -1;
      const segs = segsFor(b);
      const add = (set, start, end, spot) => {
        let range;
        try { range = rangeOf(base + start, base + end); } catch { return null; }
        set.push(range);
        if (spot) spots.push({ ...spot, range });
        return range;
      };
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1];
        const w = list[i];
        const word = w.word.toLocaleLowerCase();
        if (word !== a.word.toLocaleLowerCase() || DOUBLE_OK.has(word) || !SPACES.test(text.slice(a.end, w.start))) continue;
        if (caret === w.end && !idle) { waitForPause = true; continue; }
        const ignoreKey = 'double\u0000' + text + '\u0000' + w.start;
        if (ignored.has(ignoreKey)) continue;
        let extra;
        try { extra = rangeOf(base + a.end, base + w.end); } catch { continue; }
        add(next.double, a.start, w.end, { kind: 'double', extra, word: w.word, ignoreKey });
      }
      // Orthographe : verdict de LanguageTool pour les passages qu'il a relus, sinon celui de Hunspell
      // (et le passage lui est demandé).
      for (const seg of segs) {
        const part = text.slice(seg.start, seg.end);
        const key = seg.lang + '\u0000' + part;
        const lt = ltActive(seg.lang) ? ltSpell.get(key) : null;
        if (!lt && ltActive(seg.lang) && /\p{L}/u.test(part)) {
          ltTexts.add(key);
          if (!ltPending.some((p) => p.key === key)) {
            const job = { key, text: part, lang: seg.lang };
            if (caret >= seg.start && caret <= seg.end) ltPending.unshift(job); else ltPending.push(job);
          }
        }
        const inSeg = (w) => w.start >= seg.start && w.start < seg.end;
        if (lt) {
          for (const m of lt) {
            const start = seg.start + m.start;
            const end = seg.start + m.end;
            const word = text.slice(start, end);
            if (APP_WORDS.has(word) || HAN.test(word) || MATH_LETTERS.test(word) || inDict(word) || validElsewhere(word, seg.lang, b.fixed)) continue;
            if (caret === end && !idle) { waitForPause = true; continue; }
            add(next.spell, start, end, { kind: 'spell', word, lang: seg.lang, fixed: !!b.fixed, suggestions: m.suggestions, part, at: m.start });
          }
          continue;
        }
        for (const w of list) {
          if (!inSeg(w) || !wrongWord(w.word, seg.lang, b.fixed)) continue;
          if (caret === w.end && !idle) { waitForPause = true; continue; }
          add(next.spell, w.start, w.end, { kind: 'spell', word: w.word, lang: seg.lang, fixed: !!b.fixed, part, at: w.start - seg.start });
        }
      }
      if (!grammarOn) continue;
      for (let segIndex = 0; segIndex < segs.length; segIndex++) {
        const seg = segs[segIndex];
        const part = text.slice(seg.start, seg.end);
        if (tooShort(seg.lang, part)) continue;
        const key = seg.lang + '\u0000' + part;
        texts.add(key);
        const found = grammarCache.get(key);
        const slot = segIndex;
        let list = found;
        if (found) {
          remember(b.pos, slot, { lang: seg.lang, part, errors: found });
        } else {
          // Pas encore relu : les remarques de la version précédente du passage restent là où le texte
          // n'a pas changé (elles ne disparaissent pas le temps de la relecture).
          const prev = (seen.get(b.pos) || [])[slot];
          if (prev && prev.lang === seg.lang) {
            list = carry(prev.part, part, prev.errors);
            remember(b.pos, slot, prev);
          }
          if (key === asking || pending.some((p) => p.key === key)) { /* déjà demandé */ }
          else if (grammarAvailable && (caret < 0 || idle)) {
            // Le passage où l'on écrit passe avant les autres.
            const job = { key, text: part, lang: seg.lang };
            if (caret >= 0) pending.unshift(job); else pending.push(job);
          } else if (caret >= 0) {
            waitForPause = true;
          }
        }
        if (list && list.length) {
          const hushed = quietIn(seg.lang, part);
          for (const g of list) {
            if (hushed.some(([s, e]) => g.start < e && g.end > s)) continue;
            add(next.grammar, seg.start + g.start, seg.start + g.end, { kind: 'grammar', ...g, lang: seg.lang });
          }
        }
      }
    }
    show(next);
    seen = nextSeen;
    for (let i = pending.length - 1; i >= 0; i--) if (!texts.has(pending[i].key)) pending.splice(i, 1);
    for (let i = ltPending.length - 1; i >= 0; i--) if (!ltTexts.has(ltPending[i].key)) ltPending.splice(i, 1);
    if (waitForPause) paintLater(Math.max(200, TYPING_PAUSE - (Date.now() - lastInput) + 50));
    pumpSpell();
    askOthers();
    pumpGrammar();
  }

  async function pumpGrammar() {
    // Un passage déjà relu n'est pas redemandé (le modèle donnerait parfois une autre réponse).
    while (pending.length && grammarCache.has(pending[0].key)) pending.shift();
    if (grammarBusy || !grammarOn || !grammarAvailable || !pending.length) return;
    const { key, text, lang } = pending.shift();
    grammarBusy = true;
    asking = key;
    try {
      const answer = await api.grammarCheck(text, lang);
      if (answer && answer.unavailable) {
        grammarAvailable = false;
        pending.length = 0;
      } else if (answer && answer.retry) {
        pending.unshift({ key, text, lang });
      } else {
        grammarCache.set(key, (answer && answer.errors) || []);
        if (grammarCache.size > MAX_CACHE) grammarCache.delete(grammarCache.keys().next().value);
      }
    } catch {
      grammarCache.set(key, []);
    } finally {
      grammarBusy = false;
      asking = null;
    }
    paint();
  }

  // Remarques de l'ancienne version d'un passage gardées dans la nouvelle : seulement celles dont le
  // texte, et les caractères qui l'entourent, n'ont pas changé (début ou fin commune aux deux versions).
  function carry(before, after, errors) {
    if (!errors.length) return errors;
    const n = Math.min(before.length, after.length);
    let p = 0;
    while (p < n && before[p] === after[p]) p++;
    let s = 0;
    while (s < n - p && before[before.length - 1 - s] === after[after.length - 1 - s]) s++;
    const delta = after.length - before.length;
    const out = [];
    for (const g of errors) {
      if (g.end < p) out.push(g);
      else if (g.start > before.length - s) out.push({ ...g, start: g.start + delta, end: g.end + delta });
    }
    return out;
  }

  // Endroits réglés d'un passage : [début, fin] des textes de « quiet » retrouvés avec leur entourage.
  function quietIn(lang, part) {
    const out = [];
    for (const q of quiet) {
      if (q.lang !== lang) continue;
      const whole = q.before + q.text + q.after;
      for (let i = part.indexOf(whole); i >= 0; i = part.indexOf(whole, i + 1)) {
        out.push([i + q.before.length, i + q.before.length + q.text.length]);
      }
    }
    return out;
  }

  function hush(from, to, lang) {
    const doc = view.state.doc;
    if (from < 0 || to > doc.content.size || to <= from) return;
    const $p = doc.resolve(from);
    if (!$p.parent.isTextblock) return;
    const { text } = info($p.parent);
    const s = $p.parentOffset;
    const e = s + (to - from);
    quiet.push({ lang, before: text.slice(Math.max(0, s - QUIET_CONTEXT), s), text: text.slice(s, e), after: text.slice(e, e + QUIET_CONTEXT) });
    if (quiet.length > 300) quiet.shift();
  }

  // ----- Gestes : remplacer un mot, retirer un doublon -----

  // Position dans le modèle d'un passage surligné (il suit le texte modifié depuis).
  function span(range) {
    try {
      return { from: view.posAtDOM(range.startContainer, range.startOffset), to: view.posAtDOM(range.endContainer, range.endOffset) };
    } catch {
      return null;
    }
  }

  function replace(spot, text) {
    const at = span(spot.range);
    if (!at || at.to <= at.from) return null;
    const tr = PM.history.closeHistory(view.state.tr.insertText(text, at.from, at.to));
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at.from + text.length)));
    M.closeHistory();
    view.focus();
    return { from: at.from, to: at.from + text.length };
  }

  function removeDouble(spot) {
    const at = span(spot.extra);
    if (!at || at.to <= at.from) return;
    const tr = PM.history.closeHistory(view.state.tr.delete(at.from, at.to));
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at.from)));
    M.closeHistory();
    view.focus();
  }

  // ----- Corriger partout dans le document -----

  // Remplace plusieurs passages [{ from, to, text }] en une seule modification (une seule annulation).
  // Le curseur reste après le passage cliqué.
  function replaceMany(list, clicked) {
    const sorted = list.slice().sort((a, b) => b.from - a.from);
    let tr = view.state.tr;
    for (const r of sorted) tr = tr.insertText(r.text, r.from, r.to);
    tr = PM.history.closeHistory(tr);
    const own = list.find((r) => r.from === clicked);
    if (own) {
      const end = tr.mapping.map(own.to, -1);
      tr.setSelection(TextSelection.create(tr.doc, Math.min(end, tr.doc.content.size)));
    }
    view.dispatch(tr);
    M.closeHistory();
    view.focus();
    // Positions des passages remplacés, dans le nouveau texte.
    const done = [];
    let shift = 0;
    for (const r of list.slice().sort((a, b) => a.from - b.from)) {
      done.push({ from: r.from + shift, to: r.from + shift + r.text.length });
      shift += r.text.length - (r.to - r.from);
    }
    return done;
  }

  const said = (n) => { if (window.FTApp && window.FTApp.flash) window.FTApp.flash(n > 1 ? n + ' occurrences corrigées' : '1 occurrence corrigée'); };

  // Casse d'une occurrence reportée sur la correction : « Teh » → « The », « TEH » → « THE ».
  function fitCase(occ, model, s) {
    if (occ === model) return s;
    const up = (t) => t.charAt(0).toLocaleUpperCase() + t.slice(1);
    const low = (t) => t.charAt(0).toLocaleLowerCase() + t.slice(1);
    const caps = (t) => t.length > 1 && t === t.toLocaleUpperCase() && t !== t.toLocaleLowerCase();
    if (caps(occ)) return s.toLocaleUpperCase();
    if (occ.charAt(0) !== occ.charAt(0).toLocaleLowerCase()) return up(s);
    if (model.charAt(0) !== model.charAt(0).toLocaleLowerCase()) return low(s);
    return s;
  }

  // Mot mal écrit : ses occurrences fautives dans tout le document (même mot, casse indifférente ;
  // « l’agentivité » compte pour « agentivité »).
  function spellOccurrences(spot) {
    const target = spot.word.toLocaleLowerCase();
    const out = [];
    for (const b of textblocks(view.state.doc, 0, null, [])) {
      const segs = segsFor(b);
      for (const w of info(b.node).words) {
        const lang = langIn(segs, w.start);
        let { word, start } = w;
        if (word.toLocaleLowerCase() !== target) {
          const core = coreOf(word);
          if (core === word || core.toLocaleLowerCase() !== target || !word.endsWith(core) && !word.startsWith(core)) continue;
          start = word.endsWith(core) ? w.end - core.length : w.start;
          word = core;
        }
        if (!wrongWord(word, lang, b.fixed) && !wrongWord(w.word, lang, b.fixed)) continue;
        out.push({ from: b.pos + 1 + start, to: b.pos + 1 + start + word.length, word });
      }
    }
    return out;
  }

  function correctSpellEverywhere(spot, s) {
    const at = span(spot.range);
    const list = spellOccurrences(spot).map((o) => ({ from: o.from, to: o.to, text: fitCase(o.word, spot.word, s) }));
    if (at && !list.some((r) => r.from === at.from)) list.push({ from: at.from, to: at.to, text: s });
    if (!list.length) return;
    replaceMany(list, at ? at.from : -1);
    said(list.length);
  }

  // Remarque de grammaire : passages de même langue qui contiennent le même texte (pas au milieu d'un mot).
  const LETTER = /[\p{L}\p{M}\p{N}]/u;
  function grammarPassages(lang, needle) {
    const out = [];
    for (const b of textblocks(view.state.doc, 0, null, [])) {
      const { text } = info(b.node);
      if (!text.includes(needle)) continue;
      for (const seg of segsFor(b)) {
        if (seg.lang !== lang) continue;
        const part = text.slice(seg.start, seg.end);
        if (tooShort(lang, part)) continue;
        const at = [];
        for (let i = part.indexOf(needle); i >= 0; i = part.indexOf(needle, i + 1)) {
          const edgeA = LETTER.test(needle.charAt(0)) && LETTER.test(part.charAt(i - 1) || '');
          const edgeB = LETTER.test(needle.charAt(needle.length - 1)) && LETTER.test(part.charAt(i + needle.length) || '');
          if (!edgeA && !edgeB) at.push(i);
        }
        if (at.length) out.push({ base: b.pos + 1 + seg.start, part, key: lang + '\u0000' + part, at });
      }
    }
    return out;
  }

  // La même correction n'est faite que là où le correcteur fait la même remarque : chaque passage qui
  // contient le texte est relu (s'il ne l'a pas déjà été), puis seuls les endroits signalés avec cette
  // correction sont remplacés.
  let everywhereBusy = false;
  async function correctGrammarEverywhere(spot, c) {
    if (everywhereBusy) return;
    const needle = spot.range.toString();
    const lang = spot.lang;
    if (!needle) return;
    everywhereBusy = true;
    try {
      const todo = grammarPassages(lang, needle).filter((p) => !grammarCache.has(p.key));
      for (let i = 0; i < todo.length; i++) {
        if (grammarCache.has(todo[i].key)) continue;
        if (todo.length > 3 && window.FTApp && window.FTApp.flash) window.FTApp.flash(`Vérification du document… ${i + 1}/${todo.length}`);
        let answer = null;
        for (let k = 0; k < 3; k++) {
          try { answer = await api.grammarCheck(todo[i].part, lang); } catch { answer = { errors: [] }; }
          if (!(answer && answer.retry)) break;
        }
        if (answer && answer.unavailable) break;
        if (answer && !answer.retry) grammarCache.set(todo[i].key, answer.errors || []);
      }
      // Le texte a pu changer pendant la relecture : les positions sont reprises dans le texte actuel.
      const at = span(spot.range);
      const list = [];
      for (const p of grammarPassages(lang, needle)) {
        const errors = grammarCache.get(p.key);
        if (!errors) continue;
        const hushed = quietIn(lang, p.part);
        for (const g of errors) {
          if (!p.at.includes(g.start) || g.end - g.start !== needle.length) continue;
          if (g.correction !== c && !(g.autres || []).includes(c)) continue;
          if (hushed.some(([s, e]) => g.start < e && g.end > s)) continue;
          list.push({ from: p.base + g.start, to: p.base + g.end, text: c });
        }
      }
      if (at && at.to > at.from && view.state.doc.textBetween(at.from, at.to, '\n', '￼') === needle && !list.some((r) => r.from === at.from)) {
        list.push({ from: at.from, to: at.to, text: c });
      }
      if (!list.length) { if (window.FTApp && window.FTApp.flash) window.FTApp.flash(''); return; }
      const done = replaceMany(list, at ? at.from : -1);
      for (const d of done) if (d.to > d.from) hush(d.from, d.to, lang);
      said(list.length);
    } finally {
      everywhereBusy = false;
      paint();
    }
  }

  // Nombre de fois que le texte d'une remarque de grammaire figure dans le document (passages relus).
  const grammarCount = (spot) => grammarPassages(spot.lang, spot.range.toString()).reduce((n, p) => n + p.at.length, 0);

  // ----- Langue d'un endroit du texte -----

  function langAtPos(pos) {
    const doc = view.state.doc;
    if (pos < 0 || pos > doc.content.size) return null;
    const $p = doc.resolve(pos);
    let fixed = null;
    for (let d = $p.depth; d > 0 && !fixed; d--) fixed = langAttr($p.node(d));
    if (!$p.parent.isTextblock) return fixed || principal();
    const segs = segsOf.get($p.parent);
    if (!segs) return fixed || principal();
    const len = info($p.parent).text.length;
    return langIn(segs, Math.min($p.parentOffset, Math.max(0, len - 1)));
  }

  function langAt(node, offset) {
    if (!node) return null;
    if (!mount.contains(node)) return window.FTLang ? window.FTLang.fixedLang(node) : null;
    try { return langAtPos(view.posAtDOM(node, offset || 0)); } catch { return null; }
  }

  // ----- Synonymes -----

  const zhWords = window.Intl && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

  // Mot sous la souris : { word, range, lang }. « l'homme » donne « homme ».
  function wordAt(x, y) {
    const hit = view.posAtCoords({ left: x, top: y });
    if (!hit) return null;
    const $p = view.state.doc.resolve(hit.pos);
    if (!$p.parent.isTextblock) return null;
    const base = $p.start();
    const { text } = info($p.parent);
    const at = $p.parentOffset;
    const lang = langAtPos(hit.pos) || principal();
    const found = (start, word) => {
      let range;
      try { range = rangeOf(base + start, base + start + word.length); } catch { return null; }
      const inside = [...range.getClientRects()].some((r) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 2 && y <= r.bottom + 2);
      return inside && /\p{L}/u.test(word) ? { word, range, lang, from: base + start } : null;
    };
    for (const m of text.matchAll(WORD)) {
      if (at < m.index || at > m.index + m[0].length) continue;
      let start = m.index;
      let word = m[0];
      if (HAN.test(word) && zhWords) {
        const k = at - m.index;
        for (const seg of zhWords.segment(word)) {
          if (!seg.isWordLike || k < seg.index || k > seg.index + seg.segment.length) continue;
          return found(m.index + seg.index, seg.segment);
        }
        return null;
      }
      const elided = /^([\p{L}]{1,7})['’](?=\p{L})/u.exec(word);
      if (elided && (lang === 'fr' || lang === 'it') && ELISIONS.has(elided[1].toLowerCase())) {
        start += elided[0].length;
        word = word.slice(elided[0].length);
      }
      return found(start, word);
    }
    return null;
  }

  // Texte du bloc avant et après un passage du modèle : le sens d'un mot dépend de sa phrase.
  function contextAt(from, to) {
    const doc = view.state.doc;
    const $a = doc.resolve(from);
    const $b = doc.resolve(to);
    const pa = $a.parent;
    const pb = $b.parent;
    return {
      before: pa.textBetween(0, $a.parentOffset, '\n', ' ').slice(-400),
      after: pb.textBetween($b.parentOffset, pb.content.size, '\n', ' ').slice(0, 400)
    };
  }

  function contextOf(found) {
    const at = span(found.range);
    return at ? contextAt(at.from, at.to) : { before: '', after: '' };
  }

  function synonymItems(found) {
    if (!found) return [];
    return [{
      text: 'Synonymes…',
      submenu: async () => {
        const list = await api.synonyms(found.word, contextOf(found), found.lang || principal());
        return list.map((s) => ({ text: s, action: () => replace(found, s) }));
      }
    }];
  }

  // ----- Clic droit sur un passage souligné -----

  function spotAt(x, y) {
    // (Sous une zone de texte, moteur/zones-texte.js : seules ses fautes, pas celles du texte qu'elle cache.)
    const top = document.elementFromPoint(x, y);
    const box = top && top.closest('.ft-textbox');
    const inside = (s) => (!box || box.contains(s.range.startContainer)) &&
      [...s.range.getClientRects()].some((r) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 2 && y <= r.bottom + 2);
    return spots.find((s) => s.kind === 'double' && inside(s)) || spots.find((s) => s.kind === 'spell' && inside(s)) ||
      spots.find((s) => s.kind === 'grammar' && inside(s)) || null;
  }

  async function spotMenu(spot, x, y) {
    const show = (items) => window.FTSidebar.showMenu(x, y, items);
    if (spot.kind === 'double') {
      show([
        { text: `Supprimer le doublon « ${spot.word} »`, strong: true, action: () => removeDouble(spot) },
        { text: 'Ignorer', action: () => { ignored.add(spot.ignoreKey); paint(); } }
      ]);
      return;
    }
    if (spot.kind === 'grammar') {
      // LanguageTool propose parfois plusieurs corrections (autres), ou aucune (remarque seule).
      const choices = [spot.correction, ...(spot.autres || [])].filter((c) => typeof c === 'string');
      show([
        ...choices.map((c, i) => ({
          text: c ? `Remplacer par « ${c} »` : `Supprimer « ${spot.range.toString()} »`,
          strong: i === 0,
          action: () => {
            const done = replace(spot, c);
            if (done) hush(done.from, done.to, spot.lang);
          }
        })),
        ...(grammarCount(spot) > 1
          ? [{
              text: 'Corriger partout dans le document',
              submenu: () => choices.map((c) => ({
                text: c ? `Remplacer par « ${c} »` : `Supprimer « ${spot.range.toString()} »`,
                action: () => correctGrammarEverywhere(spot, c)
              }))
            }]
          : []),
        ...(spot.explication ? [{ explain: spot.explication }] : []),
        '-',
        {
          text: 'Ignorer cette remarque',
          action: () => {
            const at = span(spot.range);
            if (at) hush(at.from, at.to, spot.lang);
            paint();
          }
        }
      ]);
      return;
    }
    const suggestions = await suggestionsFor(spot);
    const many = suggestions.length ? spellOccurrences(spot).length : 0;
    show([
      ...(suggestions.length
        ? suggestions.map((s) => ({ text: s, strong: true, action: () => replace(spot, s) }))
        : [{ label: 'Aucune proposition' }]),
      ...(suggestions.length && many > 1
        ? [{
            text: `Corriger partout dans le document (${many})`,
            submenu: () => suggestions.map((s) => ({ text: s, action: () => correctSpellEverywhere(spot, s) }))
          }]
        : []),
      '-',
      ...dictItems(spot),
      '-',
      ...synonymItems(spot)
    ]);
  }

  // Ajout à l'un des trois dictionnaires (mot sans son élision ni son possessif).
  function dictItems(spot) {
    const core = coreOf(spot.word);
    const proper = /^\p{Lu}/u.test(core) && core !== core.toLocaleUpperCase();
    const items = [
      { kind: 'noms', text: `Ajouter « ${core} » aux noms propres` },
      { kind: 'mots', text: `Ajouter « ${core} » aux mots nouveaux` },
      { kind: 'abbr', text: `Ajouter « ${core} » aux abréviations du projet` }
    ];
    // Un nom propre vient en premier quand le mot commence par une majuscule.
    if (!proper) items.push(items.shift());
    return [
      ...items.map((i) => ({ text: i.text, action: () => addToDict(spot, i.kind) })),
      {
        text: 'Ouvrir un dictionnaire',
        submenu: () => [
          { text: 'Noms propres', action: () => api.openDictionary('noms') },
          { text: 'Mots nouveaux', action: () => api.openDictionary('mots') },
          { text: 'Abréviations du projet', action: () => api.openDictionary('abbr') }
        ]
      }
    ];
  }

  // Écart entre deux mots (lettres ajoutées, retirées, changées ou inversées), sans tenir compte de la casse.
  function distance(a, b) {
    a = a.toLocaleLowerCase();
    b = b.toLocaleLowerCase();
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  // Propositions de correction : celles de la langue du passage et, si la langue n'a pas été choisie à
  // la main, celles des autres langues du document ; les plus proches du mot tapé viennent en tête.
  async function suggestionsFor(spot) {
    // Faute relevée par LanguageTool : ses propositions sont déjà là.
    if (Array.isArray(spot.suggestions)) return spot.suggestions;
    // Sinon, le passage lui est demandé tout de suite (quelques dizaines de millisecondes).
    if (ltActive(spot.lang) && spot.part) {
      const key = spot.lang + '\u0000' + spot.part;
      const found = ltSpell.get(key) || await askLT({ key, text: spot.part, lang: spot.lang });
      if (found) {
        const end = spot.at + spot.word.length;
        const m = found.find((f) => f.start < end && f.end > spot.at);
        paintLater(0);
        if (m) return m.suggestions;
        return [];
      }
    }
    return hunspellSuggestions(spot);
  }

  async function hunspellSuggestions(spot) {
    const langs = [spot.lang, ...(spot.fixed ? [] : spellLangs().filter((c) => c !== spot.lang))];
    const lists = await Promise.all(langs.map((c) => (async () => api.spellSuggest(spot.word, c))().catch(() => [])));
    if (lists.length === 1) return lists[0] || [];
    const all = [];
    lists.forEach((list, li) => (list || []).forEach((s, rank) => {
      if (!all.some((x) => x.s === s)) all.push({ s, d: distance(spot.word, s), rank, li });
    }));
    all.sort((x, y) => x.d - y.d || x.rank - y.rank || x.li - y.li);
    return all.slice(0, 6).map((x) => x.s);
  }

  // LanguageTool démarré dès l'ouverture, et les règles des langues du document chargées.
  function warm() {
    if (api.spellWarm) api.spellWarm(spellLangs()).catch(() => {});
  }

  function start() {
    if (started || !(window.CSS && CSS.highlights && window.Highlight)) return;
    started = true;
    marks = { spell: new Highlight(), grammar: new Highlight(), double: new Highlight() };
    CSS.highlights.set('ft-spell', marks.spell);
    CSS.highlights.set('ft-grammar', marks.grammar);
    CSS.highlights.set('ft-double', marks.double);

    M.onUpdate((tr) => {
      if (tr.docChanged) {
        if (!tr.getMeta('ftQuiet')) lastInput = Date.now();
        if (seen.size) {
          const moved = new Map();
          for (const [pos, v] of seen) {
            const m = tr.mapping.mapResult(pos, 1);
            if (!m.deleted) moved.set(m.pos, v);
          }
          seen = moved;
        }
        schedule();
      } else if (tr.selectionSet) {
        // Le curseur quitte le mot que l'on tapait : il peut être souligné.
        paintLater(300);
      }
    });
    M.onLoad(() => {
      loadDicts();
      warm();
      ltOff.clear();
      spots = [];
      pending.length = 0;
      seen = new Map();
      quiet.length = 0;
      grammarAvailable = true;
      lastInput = 0;
      show({ spell: [], grammar: [], double: [] });
      schedule(100);
    });
    // Nouveau découpage, blocs affichés après un défilement : surlignages refaits.
    let raf = 0;
    const paintSoon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
    // Pendant un défilement : au plus tous les 120 ms (les soulignements déjà posés suivent le texte d'eux-mêmes ;
    // seuls ceux des blocs qui viennent de s'afficher attendent un peu).
    let scrollTimer = 0;
    const paintOnScroll = () => {
      if (raf || scrollTimer) return;
      const wait = 120 - (performance.now() - lastPaint);
      if (wait <= 0) paintSoon();
      else scrollTimer = setTimeout(() => { scrollTimer = 0; paintSoon(); }, wait);
    };
    workspace.addEventListener('scroll', paintOnScroll, { passive: true });
    if (window.FTVisibles) window.FTVisibles.onLayout(paintSoon);

    // (Avant les autres menus du clic droit.)
    M.addPlugin(new PM.state.Plugin({
      props: {
        handleDOMEvents: {
          contextmenu(v, e) {
            const spot = spotAt(e.clientX, e.clientY);
            if (!spot) return false;
            e.preventDefault();
            spotMenu(spot, e.clientX, e.clientY);
            return true;
          }
        }
      }
    }), true);

    api.onSpellChanged(() => {
      known.clear();
      gen++;
      dictSign = '';
      loadDicts();
      schedule(0);
    });
    if (window.FTLang) window.FTLang.onChange(() => { pending.length = 0; ltPending.length = 0; warm(); schedule(0); });
    loadDicts();
    warm();

    window.FTSpell = {
      langAt,
      langAtPos,
      contextAt,
      reset() {
        spots = [];
        show({ spell: [], grammar: [], double: [] });
        pending.length = 0;
        lastInput = 0;
        schedule(100);
      },
      synonymItems: (x, y) => synonymItems(wordAt(x, y)),
      doubles: () => spots.filter((s) => s.kind === 'double').map((s) => s.range.toString()),
      // Pour les essais : mots soulignés affichés, et vérification immédiate.
      spelled: () => spots.filter((s) => s.kind === 'spell').map((s) => s.range.toString()),
      spellSpots: () => spots.filter((s) => s.kind === 'spell').map((s) => ({ word: s.word, suggestions: s.suggestions || null })),
      suggestionsAt: (i) => suggestionsFor(spots.filter((s) => s.kind === 'spell')[i]),
      dictItems: (i) => dictItems(spots.filter((s) => s.kind === 'spell')[i]).map((x) => x.text),
      addToDict: (i, kind) => addToDict(spots.filter((s) => s.kind === 'spell')[i], kind),
      loadDicts,
      inDict,
      grammar: () => spots.filter((s) => s.kind === 'grammar').map((s) => s.range.toString()),
      now: () => { clearTimeout(timer); return run(); },
      _paint: paint,
      // Autre moteur de grammaire : les remarques déjà reçues sont oubliées et les passages relus.
      resetGrammar() {
        ltOff.clear();
        ltSpell.clear();
        ltWord.clear();
        grammarCache.clear();
        seen = new Map();
        pending.length = 0;
        grammarAvailable = true;
        schedule(0);
      },
      setGrammar(on) {
        grammarOn = on !== false;
        if (grammarOn) grammarAvailable = true; // modèle peut-être installé depuis
        if (!grammarOn) pending.length = 0;
        schedule(0);
      }
    };
  }

  window.FTCorrecteur = { start };
})();
