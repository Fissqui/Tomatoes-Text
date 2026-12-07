// Fenêtre sans barre de titre ni barre de menus de Windows. Le haut de l'interface en tient lieu : on
// déplace la fenêtre en le tirant (régions « app-region » de styles.css), les boutons réduire / agrandir /
// fermer du système sont posés dans l'angle, aux couleurs de ce qui s'y trouve (thème, volet de droite,
// accueil, mode lecture, boîte ouverte), et les menus Fichier, Édition, Affichage et Aide s'ouvrent par le
// bouton « Menu » (ou la touche Alt). Les entrées viennent du menu du logiciel (main.js) : mêmes libellés,
// mêmes raccourcis, mêmes cases cochées.
(function () {
  const api = window.frameText || {};
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  if (!api.frameless) return;
  root.classList.add('sans-cadre');

  // ---------- Place et couleurs des boutons de fenêtre ----------
  const wco = navigator.windowControlsOverlay || null;
  let seen = false; // les boutons ont été vus au moins une fois (ensuite, absents = plein écran)
  function geometry() {
    let width = 138;
    if (wco && wco.visible) {
      seen = true;
      const area = wco.getTitlebarAreaRect();
      width = Math.max(0, Math.round(window.innerWidth - area.x - area.width));
    } else if (seen) width = 0;
    root.style.setProperty('--win-ctl-w', width + 'px');
  }
  if (wco) wco.addEventListener('geometrychange', geometry);
  window.addEventListener('resize', geometry);
  geometry();

  // Couleur CSS calculée → [r, v, b, a].
  function rgba(text) {
    const s = String(text || '').trim();
    let m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = /^color\(srgb\s+([^)]+)\)$/.exec(s);
    if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(parseFloat); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    return [0, 0, 0, 0];
  }
  // a posé sur b.
  function over(a, b) {
    const alpha = a[3] + b[3] * (1 - a[3]);
    if (alpha <= 0) return [0, 0, 0, 0];
    const mix = (i) => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / alpha;
    return [mix(0), mix(1), mix(2), alpha];
  }
  const hex = (c) => '#' + [0, 1, 2].map((i) => Math.max(0, Math.min(255, Math.round(c[i]))).toString(16).padStart(2, '0')).join('');
  function luminance(c) {
    const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // Ce qui occupe l'angle supérieur droit de la fenêtre.
  function corner() {
    const welcome = $('welcome');
    if (welcome && !welcome.hidden) return welcome;
    const app = $('app');
    if (app && app.classList.contains('reading-mode')) return $('workspace') || app;
    for (const id of ['assist', 'pdfpane', 'srcpane']) { const pane = $(id); if (pane && pane.classList.contains('open')) return pane; }
    return $('view-tabs') || document.body;
  }
  let last = '';
  function colors() {
    const el = corner();
    let bg = [0, 0, 0, 0];
    let fg = null;
    for (let node = el; node && node.nodeType === 1 && bg[3] < 0.999; node = node.parentElement) {
      const cs = getComputedStyle(node);
      // (--win-bg : fond annoncé par une règle, là où il est peint par un dégradé.)
      const own = rgba(cs.getPropertyValue('--win-bg'));
      bg = over(bg, own[3] > 0 ? own : rgba(cs.backgroundColor));
      if (!fg) { const told = rgba(cs.getPropertyValue('--win-fg')); fg = told[3] > 0 ? told : (node === el ? rgba(cs.color) : null); }
    }
    bg = over(bg, [255, 255, 255, 1]);
    // Boîte ouverte : le voile assombrit aussi l'angle.
    for (const dialog of document.querySelectorAll('dialog[open]')) {
      if (dialog.matches(':modal')) bg = over(rgba(getComputedStyle(dialog, '::backdrop').backgroundColor), bg);
    }
    if (!fg || contrast(fg, bg) < 4) fg = luminance(bg) > 0.4 ? [32, 30, 28, 1] : [240, 240, 240, 1];
    const height = Math.round(parseFloat(getComputedStyle(root).getPropertyValue('--win-ctl-h'))) || 32;
    return { color: hex(bg), symbolColor: hex(fg), height };
  }
  function sync() {
    let next;
    try { next = colors(); } catch { return; }
    const key = next.color + next.symbolColor + next.height;
    if (key === last) return;
    last = key;
    if (api.windowOverlay) api.windowOverlay(next).catch(() => {});
  }
  let frame = 0;
  let timer = 0;
  // (Deuxième passage : les couleurs du thème changent en fondu.)
  function later() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; sync(); });
    clearTimeout(timer);
    timer = setTimeout(sync, 450);
  }
  const watch = new MutationObserver(later);
  watch.observe(root, { attributes: true });
  watch.observe(document.body, { attributes: true });
  for (const id of ['app', 'main', 'welcome', 'assist', 'pdfpane', 'srcpane']) {
    const el = $(id);
    if (el) watch.observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  // (Boîtes : ouverture et fermeture, sans écouter chacune d'elles.)
  document.addEventListener('toggle', later, true);
  document.addEventListener('close', later, true);
  window.addEventListener('focus', later);
  later();

  // ---------- Menu ----------
  const button = $('menu-btn');
  const panel = $('app-menu');
  if (!button || !panel || !api.appMenu) return;
  button.hidden = false;
  const SHOWN = { Shift: 'Maj', Plus: '+', Delete: 'Suppr', Enter: 'Entrée', Space: 'Espace', Up: '↑', Down: '↓', Left: '←', Right: '→' };
  const shown = (key) => String(key || '').split('+').map((part) => SHOWN[part] || part).join('+');
  let open = false;
  let active = null;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function entry(item, box) {
    if (item.type === 'separator') { box.appendChild(el('hr')); return; }
    if (item.type === 'submenu') {
      const group = el('div', 'am-sub');
      group.appendChild(el('div', 'am-sub-title', item.label));
      for (const child of item.items || []) entry(child, group);
      box.appendChild(group);
      return;
    }
    // (Entrée inactive sans effet possible : simple mention.)
    if (!item.enabled) { box.appendChild(el('div', 'am-note', item.label)); return; }
    const b = el('button', 'am-item');
    b.type = 'button';
    b.dataset.id = String(item.id);
    const checkable = item.type === 'checkbox' || item.type === 'radio';
    b.setAttribute('role', checkable ? 'menuitemcheckbox' : 'menuitem');
    if (checkable) b.setAttribute('aria-checked', item.checked ? 'true' : 'false');
    b.tabIndex = -1;
    b.appendChild(el('span', 'am-check', checkable && item.checked ? '✓' : ''));
    b.appendChild(el('span', 'am-label', item.label));
    if (item.key) b.appendChild(el('kbd', 'am-key', shown(item.key)));
    box.appendChild(b);
  }
  function build(menus) {
    panel.textContent = '';
    for (const menu of menus) {
      if (menu.type !== 'submenu') continue;
      const column = el('section', 'am-col');
      column.appendChild(el('h3', '', menu.label));
      for (const item of menu.items || []) entry(item, column);
      // (Pas de trait en début, en fin ni en double.)
      for (const hr of column.querySelectorAll('hr')) {
        const prev = hr.previousElementSibling;
        if (!prev || prev.tagName === 'H3' || prev.tagName === 'HR' || !hr.nextElementSibling) hr.remove();
      }
      panel.appendChild(column);
    }
  }
  function place() {
    const r = button.getBoundingClientRect();
    panel.style.top = Math.round(r.bottom + 4) + 'px';
    panel.style.maxHeight = Math.max(160, Math.round(window.innerHeight - r.bottom - 14)) + 'px';
    panel.style.left = '8px';
    const width = panel.offsetWidth;
    panel.style.left = Math.max(8, Math.min(Math.round(r.left), window.innerWidth - width - 8)) + 'px';
  }
  function setActive(node) {
    if (active) active.classList.remove('active');
    active = node || null;
    if (active) { active.classList.add('active'); active.scrollIntoView({ block: 'nearest' }); }
  }
  async function show(withKeys) {
    if (open) return;
    let menus = [];
    try { menus = await api.appMenu(); } catch { return; }
    if (!menus || !menus.length) return;
    build(menus);
    open = true;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    button.classList.add('on');
    place();
    setActive(withKeys ? panel.querySelector('.am-item') : null);
  }
  function hide() {
    if (!open) return;
    open = false;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    button.classList.remove('on');
    active = null;
  }
  function run(node) {
    const id = Number(node && node.dataset.id);
    hide();
    if (id && api.appMenuRun) api.appMenuRun(id).catch(() => {});
  }
  // (Le texte garde le curseur et la sélection : Couper, Copier et Coller s'y appliquent.)
  for (const node of [button, panel]) node.addEventListener('mousedown', (e) => e.preventDefault());
  button.addEventListener('click', () => (open ? hide() : show(false)));
  panel.addEventListener('click', (e) => { const node = e.target.closest('.am-item'); if (node) run(node); });
  panel.addEventListener('mousemove', (e) => { const node = e.target.closest('.am-item'); if (node && node !== active) setActive(node); });
  document.addEventListener('mousedown', (e) => { if (open && !panel.contains(e.target) && !button.contains(e.target)) hide(); }, true);
  window.addEventListener('blur', hide);
  window.addEventListener('resize', hide);

  function move(dx, dy) {
    const columns = Array.from(panel.querySelectorAll('.am-col')).map((c) => Array.from(c.querySelectorAll('.am-item'))).filter((c) => c.length);
    if (!columns.length) return;
    let x = columns.findIndex((c) => c.includes(active));
    let y = x < 0 ? -1 : columns[x].indexOf(active);
    if (x < 0) { setActive(columns[0][0]); return; }
    if (dx) { x = (x + dx + columns.length) % columns.length; y = Math.min(y, columns[x].length - 1); }
    if (dy) y = (y + dy + columns[x].length) % columns[x].length;
    setActive(columns[x][y]);
  }
  // Alt seule (gauche) ouvre et ferme le menu, comme la barre de menus de Windows. AltGr, Alt+touche,
  // Alt+chiffres et Alt+clic n'y touchent pas.
  let altAlone = false;
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'AltLeft') altAlone = false;
    else if (!e.repeat) altAlone = !e.ctrlKey && !e.shiftKey && !e.metaKey;
    if (!open) return;
    if (e.key === 'Alt' || e.key === 'Control' || e.key === 'Shift' || e.key === 'Meta' || e.key === 'AltGraph') return;
    // (Un raccourci clavier ferme le menu et s'applique.)
    if (e.ctrlKey || e.altKey || e.metaKey || /^F\d+$/.test(e.key)) { hide(); return; }
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') hide();
    else if (e.key === 'ArrowDown') move(0, 1);
    else if (e.key === 'ArrowUp') move(0, -1);
    else if (e.key === 'ArrowRight') move(1, 0);
    else if (e.key === 'ArrowLeft') move(-1, 0);
    else if (e.key === 'Home' || e.key === 'End') {
      const column = active && active.closest('.am-col');
      const items = column ? column.querySelectorAll('.am-item') : panel.querySelectorAll('.am-item');
      setActive(items[e.key === 'Home' ? 0 : items.length - 1]);
    } else if (e.key === 'Enter' || e.key === ' ') { if (active) run(active); }
    else if (e.key.length === 1) {
      // Première lettre : entrée suivante qui commence ainsi.
      const items = Array.from(panel.querySelectorAll('.am-item'));
      const from = items.indexOf(active);
      const letter = e.key.toLocaleLowerCase('fr');
      for (let i = 1; i <= items.length; i++) {
        const node = items[(from + i + items.length) % items.length];
        if (node.querySelector('.am-label').textContent.trim().toLocaleLowerCase('fr').startsWith(letter)) { setActive(node); break; }
      }
    }
  }, true);
  document.addEventListener('keyup', (e) => {
    if (e.code !== 'AltLeft' || !altAlone) return;
    altAlone = false;
    // (Pas sous une boîte ouverte, ni à l'accueil, ni en mode lecture : le bouton n'y est pas.)
    if (!open && (document.querySelector('dialog[open]') || !button.offsetParent)) return;
    e.preventDefault();
    if (open) hide(); else show(true);
  }, true);
  document.addEventListener('mousedown', () => { altAlone = false; }, true);
  window.addEventListener('blur', () => { altAlone = false; });

  window.FTFenetre = { menu: { show, hide, isOpen: () => open }, sync };
})();
