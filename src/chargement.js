// Fenêtre de chargement : petite fenêtre montrée dès le lancement, pendant que la fenêtre principale se
// prépare sans être affichée. Quatre étapes (renderer/chargement.js les dessine le long de la barre) :
// 0 réglages, 1 interface, 2 projets, 3 document. Couleurs : celles du thème du logiciel au dernier
// lancement (page : fond de la fenêtre principale avant son premier dessin), données par l'interface (chargement-theme.js) et gardées dans <données du logiciel>/chargement.json.
const path = require('path');
const fs = require('fs');

const FILE = 'chargement.json';
const WIDTH = 640;
const HEIGHT = 360;
const END = 280; // ms : la barre finit de monter avant que la fenêtre principale prenne la place
const HEX = /^#[0-9a-f]{6}$/i;
const KEYS = ['fond', 'texte', 'accent', 'logo', 'encre', 'page'];
// Thème moderne Standard : premier lancement.
const DEFAULT = { fond: '#0e0f11', texte: '#ffffff', accent: '#c8102e', logo: '#c8102e', encre: '#ffffff', page: '#eeeff1', tomate: false };

function clean(c) {
  if (!c || typeof c !== 'object' || !KEYS.every((k) => HEX.test(c[k]))) return null;
  return { ...Object.fromEntries(KEYS.map((k) => [k, c[k].toLowerCase()])), tomate: !!c.tomate };
}

function readColors(userData) {
  try { return clean(JSON.parse(fs.readFileSync(path.join(userData, FILE), 'utf8'))) || DEFAULT; } catch { return DEFAULT; }
}

function writeColors(userData, colors) {
  const c = clean(colors);
  if (!c) return false;
  try {
    fs.mkdirSync(userData, { recursive: true });
    fs.writeFileSync(path.join(userData, FILE), JSON.stringify(c));
    return true;
  } catch { return false; }
}

// « Camone 2.7.1 » : nom de la version (index.html) et numéro (version.json).
function versionLabel() {
  let version = '';
  let name = '';
  try { version = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).version.replace(/\.0$/, ''); } catch { /* sans numéro */ }
  try { name = /class="brand-codename"[^>]*>\s*([^<]+?)\s*</.exec(fs.readFileSync(path.join(__dirname, 'renderer', 'index.html'), 'utf8'))[1]; } catch { /* sans nom */ }
  return [name, version].filter(Boolean).join(' ');
}

// Montre la fenêtre de chargement. area : zone de travail de l'écran où elle est centrée ; onClosed :
// l'utilisateur l'a fermée avant la fin (Alt+F4).
function open({ BrowserWindow, userData, title, icon, area, onClosed }) {
  const colors = readColors(userData);
  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    ...(area ? { x: Math.round(area.x + (area.width - WIDTH) / 2), y: Math.round(area.y + (area.height - HEIGHT) / 2) } : { center: true }),
    show: false,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title,
    icon,
    backgroundColor: colors.fond,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  let shown = false;
  let loaded = false;
  let current = 0;
  let over = false;
  const alive = () => !win.isDestroyed();
  const run = (code) => { if (loaded && alive()) win.webContents.executeJavaScript(code).catch(() => {}); };
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.once('did-finish-load', () => { loaded = true; run(`FTChargement.etape(${current})`); });
  win.once('ready-to-show', () => { if (!over && alive()) { win.show(); shown = true; } });
  win.on('closed', () => { if (!over) { over = true; onClosed(); } });
  win.loadFile(path.join(__dirname, 'renderer', 'chargement.html'), { query: { couleurs: JSON.stringify(colors), version: versionLabel() } }).catch(() => {});
  return {
    step(n) {
      if (over || !(n > current)) return;
      current = n;
      run(`FTChargement.etape(${Number(n)})`);
    },
    focus() { if (shown && alive()) win.focus(); },
    // Barre menée au bout, puis then() montre la fenêtre principale ; la petite reste devant jusqu'à ce que
    // celle-ci soit dessinée (promesse rendue par then), une demi-seconde au plus.
    finish(then) {
      if (over) { then(); return; }
      over = true;
      run('FTChargement.fin()');
      setTimeout(async () => {
        try {
          if (shown && alive()) win.setAlwaysOnTop(true);
          await Promise.race([then(), new Promise((r) => { setTimeout(r, 500); })]);
        } catch { /* fenêtre principale fermée entre-temps */ } finally { if (alive()) win.destroy(); }
      }, shown ? END : 0);
    }
  };
}

module.exports = { open, readColors, writeColors };
