// Lecture et écriture des fichiers JSON, exécutées en arrière-plan (voir arriere-plan.js et json-files.js) :
// transformer un long document, avec ses photos, en texte (ou l'inverse) prend un temps sensible.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Fichier tenu un court instant par un autre programme (antivirus, OneDrive, indexation) : sous Windows, le
// lire ou le remplacer échoue alors, et on réessaie pendant 2 s au plus.
const HELD = /^(EPERM|EACCES|EBUSY)$/;

async function readText(file) {
  for (let wait = 20; ; wait *= 2) {
    try {
      return await fs.readFile(file, 'utf8');
    } catch (err) {
      if (!HELD.test(err.code) || wait > 1000) throw err;
      await pause(wait);
    }
  }
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readText(file));
  } catch {
    return fallback;
  }
}

// File d'attente par fichier : deux écritures du même fichier passent l'une après l'autre (sinon elles
// se partagent le même fichier temporaire et peuvent se mélanger).
const queues = new Map();
function inOrder(key, task) {
  const run = (queues.get(key) || Promise.resolve()).then(task, task);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
  return run;
}

async function renameRetry(from, to) {
  for (let wait = 20; ; wait *= 2) {
    try {
      return await fs.rename(from, to);
    } catch (err) {
      if (!HELD.test(err.code) || wait > 1000) throw err;
      await pause(wait);
    }
  }
}

// Écriture atomique : on écrit dans un fichier temporaire puis on le renomme, pour ne jamais laisser un
// fichier à moitié écrit en cas de coupure. Le texte est envoyé jusqu'au disque avant de prendre la place de
// l'ancien : une coupure de courant juste après ne laisse pas un fichier vide. (Le texte est fait à l'appel :
// les données de ce moment-là.)
function writeJson(file, data, space = 2) {
  const text = JSON.stringify(data, null, space);
  return inOrder(path.resolve(file), async () => {
    const tmp = file + '.tmp';
    const handle = await fs.open(tmp, 'w');
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync().catch(() => {}); // (refusé par certains disques réseau)
    } finally {
      await handle.close();
    }
    await renameRetry(tmp, file);
  });
}

function isFrameTextDoc(doc) {
  return !!doc && doc.format === 'frame-text' && !!doc.content && typeof doc.content.html === 'string';
}

// Documents vers lesquels renvoient les liens (( )) d'un texte (pour la mindmap).
function docLinks(html) {
  const ids = new Set();
  for (const m of html.matchAll(/<a\b[^>]*\bclass="[^"]*\bft-doclink\b[^>]*>/g)) {
    const id = /\bdata-doc="([^"]+)"/.exec(m[0]);
    if (id) ids.add(id[1]);
  }
  return [...ids];
}

// Fiche d'un document pour la bibliothèque (null si ce n'est pas un document) : seule la fiche revient,
// pas le texte.
async function docEntry(file) {
  const doc = await readJson(file, null);
  if (!isFrameTextDoc(doc)) return null;
  return { id: doc.id, title: doc.title, modified: doc.modified, links: docLinks(doc.content.html), tags: Array.isArray(doc.tags) ? doc.tags : [] };
}

// ----- Historique des versions -----

function fingerprint(doc) {
  const data = JSON.stringify([doc.title, doc.content && doc.content.html, doc.settings, doc.tags]);
  return crypto.createHash('sha1').update(data).digest('hex');
}

function countWords(html) {
  const text = String(html || '')
    .replace(/<\/(p|li|h[1-6]|td|th|div|blockquote)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .trim();
  return text ? text.split(/\s+/).length : 0;
}

// Ce que l'historique doit savoir d'un document enregistré (sans renvoyer son texte).
async function versionInfo(file) {
  const doc = await readJson(file, null);
  if (!doc || !doc.content) return null;
  return { id: doc.id, title: doc.title, hash: fingerprint(doc), words: countWords(doc.content.html) };
}

// Fiche d'une copie faite à la main (le document vient de la fenêtre).
function versionOf(doc) {
  return { title: doc.title, hash: fingerprint(doc), words: countWords(doc.content && doc.content.html) };
}

// ----- Images d'un document -----
// Images reçues avec un enregistrement (app.js packDoc) : gardées pour les enregistrements suivants, dont
// le texte ne porte que leurs références.
const savedImages = new Map(); // ftimg-<session>-<n> -> data:…
// Mémoire bornée : les plus anciennes images sont oubliées au-delà de 400 millions de caractères (un
// enregistrement qui en a besoin reçoit FT_IMAGES et la fenêtre les renvoie).
const SAVED_MAX = 400e6;
let savedSize = 0;
function keepImage(id, data) {
  const old = savedImages.get(id);
  if (old !== undefined) { savedSize -= old.length; savedImages.delete(id); }
  savedImages.set(id, data);
  savedSize += data.length;
  for (const [k, v] of savedImages) {
    if (savedSize <= SAVED_MAX || k === id) break;
    savedImages.delete(k);
    savedSize -= v.length;
  }
}

// (Image en binaire : data:…;base64, refait ; sinon les données telles quelles.)
function image(id, head, data) {
  if (!/^ftimg-[a-z0-9]+-\d+$/.test(String(id))) return;
  if (!data) { keepImage(id, String(head)); return; }
  const bytes = ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : Buffer.from(new Uint8Array(data));
  keepImage(id, head + bytes.toString('base64'));
}

// Ouverture d'un document, images à part (comme les parties d'un fichier Word ou LibreOffice) : le texte
// envoyé à la fenêtre ne porte que leurs références (ftimg-w<session>-<n>), et chaque image arrive à part,
// en binaire (affichée sans être décodée par la fenêtre) avec ses données (texte enregistré, exports).
// Gardées ici, elles ne sont pas renvoyées au premier enregistrement. Le fichier ne change pas de format.
const openSession = 'w' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
let openCount = 0;
const openIds = new Map(); // data:… -> référence (une image déjà ouverte garde la sienne)
async function readDocParts(file) {
  const doc = await readJson(file, null);
  if (!isFrameTextDoc(doc)) return { doc };
  const images = [];
  const seen = new Set();
  doc.content.html = doc.content.html.replace(/(<img\b[^>]*?\ssrc=")(data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{1024,})"/gi, (all, before, data) => {
    let id = openIds.get(data);
    if (!id || savedImages.get(id) !== data) {
      id = `ftimg-${openSession}-${++openCount}`;
      openIds.set(data, id);
      keepImage(id, data);
    }
    if (!seen.has(id)) {
      seen.add(id);
      images.push({ id, data, bytes: Buffer.from(data.slice(data.indexOf(',') + 1), 'base64') });
    }
    return before + id + '"';
  });
  // (Références des images oubliées.)
  for (const [data, id] of openIds) if (!savedImages.has(id)) openIds.delete(data);
  return { doc, images };
}

function unpackImages(doc) {
  const sent = doc.images;
  const session = doc.imageSession;
  delete doc.images;
  delete doc.imageSession;
  if (sent && typeof sent === 'object') for (const [id, data] of Object.entries(sent)) keepImage(id, String(data));
  const html = doc.content && doc.content.html;
  if (typeof html !== 'string' || !html.includes('ftimg-')) return;
  const own = session && /^ftimg-[a-z0-9]+$/.test(session) ? session + '-' : null;
  let missing = false;
  // Références de la fenêtre (session de l'enregistrement) et des ouvertures (ftimg-w…).
  doc.content.html = html.replace(/ftimg-[a-z0-9]+-\d+/g, (id) => {
    const data = savedImages.get(id);
    if (data) return data;
    if ((own && id.startsWith(own)) || /^ftimg-w[a-z0-9]{8}-\d+$/.test(id)) missing = true;
    return id;
  });
  if (missing) throw new Error('FT_IMAGES');
}

// Images remises dans le texte (erreur FT_IMAGES s'il en manque), puis document écrit.
function writeDoc(file, doc) {
  unpackImages(doc);
  return writeJson(file, doc);
}

module.exports = { readJson, writeJson, docEntry, docLinks, isFrameTextDoc, versionInfo, versionOf, fingerprint, countWords, image, unpackImages, writeDoc, readDocParts };
