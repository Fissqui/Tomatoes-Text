// Orthographe : Hunspell (WebAssembly), avec le dictionnaire de chaque langue du document (chargé au
// premier usage), complété par les dictionnaires de l'utilisateur (noms propres, mots nouveaux,
// abréviations du projet). Quand LanguageTool est installé, il relit aussi l'orthographe des passages
// affichés et donne les propositions de correction (spell:lt) : plus juste, et bien plus rapide.
// Les dictionnaires et les vérifications sont en arrière-plan (langue-calcul.js) : charger un
// dictionnaire figeait la fenêtre au lancement, ou en écrivant dans une autre langue.
const { ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const { serialize } = require('./json-files');
const { tache } = require('./arriere-plan');
const languagetool = require('./languagetool');

const langue = tache(path.join(__dirname, 'langue-calcul.js'));

// Trois dictionnaires de l'utilisateur, de simples fichiers texte (un mot par ligne) qu'il peut modifier
// lui-même :
// - noms propres et mots nouveaux : dans le dossier de stockage, valables pour tous les documents ;
// - abréviations : dans le dossier du projet, valables pour les documents de ce projet seulement.
// L'ancien « Dictionnaire personnel.txt » devient le dictionnaire des mots nouveaux.
const OLD_FILE = 'Dictionnaire personnel.txt';
const KINDS = {
  noms: { file: 'Dictionnaire - noms propres.txt', title: 'Noms propres', scope: 'tous les documents' },
  mots: { file: 'Dictionnaire - mots nouveaux.txt', title: 'Mots nouveaux', scope: 'tous les documents' },
  abbr: { file: 'Dictionnaire - abréviations.txt', title: 'Abréviations', scope: 'les documents de ce projet seulement' }
};
const header = (kind) => [
  `# Dictionnaire de Tomatoes Text : ${KINDS[kind].title.toLowerCase()} (${KINDS[kind].scope}).`,
  '# Un mot par ligne : les mots écrits ici ne sont plus signalés comme des fautes d\'orthographe.',
  '# Les lignes qui commencent par # sont ignorées.',
  ''
].join('\r\n');

let getDir = () => null; // dossier de stockage (fourni par main.js)
let getProjectDir = () => null; // dossier du projet ouvert
let watchedFiles = new Set();
let onChange = () => {};
let words = new Set(); // mots des dictionnaires généraux déjà donnés aux correcteurs
let personalSent = null; // mots des dictionnaires généraux donnés à l'arrière-plan
let migrated = null;

function fileOf(kind) {
  const dir = kind === 'abbr' ? getProjectDir() : getDir();
  return dir ? path.join(dir, KINDS[kind].file) : null;
}

// Élision (l’, d’, qu’…) et possessif anglais (’s) retirés : « L’agentivité » → « agentivité »,
// « Steuart’s » → « Steuart ». Le mot est vérifié sous cette forme.
const ELIDED = /^(?:l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu|quoiqu|dell|nell|all|dall|sull|un|quest|quell)['’](?=\p{L})/iu;
function cleanWord(word) {
  let w = String(word || '').trim();
  w = w.replace(ELIDED, '');
  if (w.length > 3) w = w.replace(/['’]s$/u, '');
  return w;
}

async function readList(file) {
  if (!file) return [];
  try {
    const text = await fs.readFile(file, 'utf8');
    return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  } catch {
    return [];
  }
}

// Ancien dictionnaire personnel : renommé en « mots nouveaux », les mots ajoutés avec leur élision
// (« L’agentivité ») remis sous leur forme vérifiée, et les mots en double retirés.
async function migrate() {
  const dir = getDir();
  if (!dir) return;
  const old = path.join(dir, OLD_FILE);
  const target = path.join(dir, KINDS.mots.file);
  if (!fsSync.existsSync(old) || fsSync.existsSync(target)) return;
  const list = [];
  for (const w of (await readList(old)).map(cleanWord)) if (w && !list.includes(w)) list.push(w);
  await fs.writeFile(target, header('mots') + list.join('\r\n') + (list.length ? '\r\n' : ''), 'utf8');
  await fs.rename(old, path.join(dir, OLD_FILE.replace('.txt', ' (ancien).txt'))).catch(() => {});
}

async function lists() {
  if (!migrated) migrated = migrate().catch(() => {});
  await migrated;
  const [noms, mots, abbr] = await Promise.all(['noms', 'mots', 'abbr'].map((k) => readList(fileOf(k))));
  watchFiles();
  return { noms, mots, abbr };
}

// Donne les mots des dictionnaires généraux à l'arrière-plan (reset : les correcteurs sont refaits).
function sendPersonal(reset) {
  personalSent = lists().then(({ noms, mots }) => {
    const list = [...noms, ...mots];
    words = new Set(list);
    return langue.call('setPersonal', [list, reset]);
  });
  return personalSent;
}

// Calcul de langue, une fois les dictionnaires connus.
async function call(name, ...args) {
  if (!personalSent) sendPersonal(false);
  await personalSent.catch(() => {});
  return langue.call(name, args);
}

// Les fichiers peuvent être modifiés dans un autre logiciel : on les relit dès qu'ils changent.
function watchFiles() {
  const now = new Set(['noms', 'mots', 'abbr'].map(fileOf).filter(Boolean));
  for (const f of watchedFiles) if (!now.has(f)) fsSync.unwatchFile(f);
  for (const f of now) if (!watchedFiles.has(f)) fsSync.watchFile(f, { interval: 1000 }, () => refresh().catch(() => {}));
  watchedFiles = now;
}

// Fichier changé : si des mots ont seulement été ajoutés, ils sont donnés à Hunspell sans tout
// recharger ; si des mots ont été retirés, le dictionnaire est rechargé en entier.
async function refresh() {
  if (personalSent) await personalSent.catch(() => {});
  const { noms, mots } = await lists();
  const now = [...noms, ...mots];
  const set = new Set(now);
  if ([...words].some((w) => !set.has(w))) return reload();
  const added = now.filter((w) => !words.has(w));
  for (const w of added) words.add(w);
  if (added.length) await call('addWords', added);
  onChange();
}

// Rechargement complet (dictionnaire modifié à la main, ou dossier de stockage changé).
async function reload() {
  migrated = null;
  await sendPersonal(true);
  onChange();
}

async function addWord(word, kind = 'mots') {
  if (!KINDS[kind]) kind = 'mots';
  word = cleanWord(word);
  if (!word || /[\r\n]/.test(word)) return null;
  const file = fileOf(kind);
  if (!file) return null;
  if (kind !== 'abbr') {
    words.add(word);
    await call('addWords', [word]);
  }
  // Deux ajouts rapprochés passent l'un après l'autre, pour qu'aucun mot ne soit perdu.
  await serialize(file, async () => {
    let text = '';
    try {
      text = await fs.readFile(file, 'utf8');
    } catch {
      text = header(kind);
    }
    if (text.split(/\r?\n/).some((l) => l.trim() === word)) return;
    if (text && !/\n$/.test(text)) text += '\r\n';
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text + word + '\r\n', 'utf8');
  });
  return word;
}

async function openPersonal(kind = 'mots') {
  if (!KINDS[kind]) kind = 'mots';
  if (!migrated) migrated = migrate().catch(() => {});
  await migrated;
  const file = fileOf(kind);
  if (!file) return '';
  if (!fsSync.existsSync(file)) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, header(kind), 'utf8');
  }
  return shell.openPath(file);
}

// Charge à l'avance le dictionnaire d'une langue (en arrière-plan).
const ready = (lang = 'fr') => call('preload', lang);

function registerSpell(options) {
  getDir = options.storageDir;
  if (options.projectDir) getProjectDir = options.projectDir;
  onChange = options.onChange || onChange;
  ipcMain.handle('spell:check', (_e, list, lang) => call('check', list, lang || 'fr'));
  ipcMain.handle('spell:suggest', (_e, word, lang) => call('suggest', word, lang || 'fr'));
  ipcMain.handle('lang:detect', (_e, texts, langs) => call('detectAll', (texts || []).map(String), Array.isArray(langs) ? langs : ['fr']));
  ipcMain.handle('spell:add', (_e, word, kind) => addWord(word, kind));
  ipcMain.handle('spell:lists', () => lists());
  ipcMain.handle('spell:openDictionary', (_e, kind) => openPersonal(kind));
  // Orthographe par LanguageTool (s'il est installé) : null si cette langue ne peut pas être relue ainsi.
  ipcMain.handle('spell:lt', async (_e, text, lang) => {
    if (!languagetool.supports(lang) || !languagetool.installed()) return null;
    try { return await languagetool.spelling(String(text || ''), lang); } catch (err) { console.error(err); return null; }
  });
  ipcMain.handle('spell:ltWarm', (_e, langs) => languagetool.warm(Array.isArray(langs) ? langs : ['fr']).catch(() => false));
  ready('fr').catch(() => {});
}

module.exports = { registerSpell, reloadSpell: reload, openPersonalDictionary: openPersonal, spellReady: ready, langueCall: call, cleanWord, DICTIONARIES: KINDS };
