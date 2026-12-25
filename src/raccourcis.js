// Icône du logiciel (Thème du logiciel > Icône du logiciel) : « moderne » (par défaut) ou « classique »
// (la tomate). Elle sert à la fenêtre et, sous Windows, aux raccourcis qui lancent le logiciel : Bureau,
// menu Démarrer, barre des tâches. Le choix est enregistré dans <données du logiciel>/icone.json.
const path = require('path');
const fs = require('fs');

const CHOICES = ['moderne', 'classique'];
const FILE = 'icone.json';

function readChoice(userData) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(userData, FILE), 'utf8')).icone;
    if (CHOICES.includes(v)) return v;
  } catch { /* pas encore choisi */ }
  return 'moderne';
}

function writeChoice(userData, choice) {
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(path.join(userData, FILE), JSON.stringify({ icone: choice }));
}

// Fichiers de l'icône : .png pour la fenêtre, .ico pour les raccourcis.
function iconFiles(assets, choice) {
  const base = choice === 'classique' ? 'icon' : 'icon-paragraphe';
  return { png: path.join(assets, base + '.png'), ico: path.join(assets, base + '.ico') };
}

// Dossiers où Windows range les raccourcis de l'utilisateur.
function shortcutDirs(getPath) {
  const roaming = getPath('appData');
  return [
    getPath('desktop'),
    path.join(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch'),
    path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'),
    path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'StartMenu')
  ];
}

const same = (a, b) => path.resolve(String(a || '')).toLowerCase() === path.resolve(String(b || '')).toLowerCase();

// Raccourcis (.lnk) qui lancent exe : leur icône devient ico. Rend le nombre de raccourcis changés.
// shell = module shell d'Electron (readShortcutLink / writeShortcutLink, Windows seulement).
function syncShortcuts({ dirs, exe, ico, shell }) {
  let changed = 0;
  for (const dir of dirs) {
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => /\.lnk$/i.test(n)); } catch { continue; }
    for (const name of names) {
      const file = path.join(dir, name);
      let link;
      try { link = shell.readShortcutLink(file); } catch { continue; }
      if (!link || !same(link.target, exe)) continue;
      if (link.icon && same(link.icon, ico) && !link.iconIndex) continue;
      try {
        if (shell.writeShortcutLink(file, 'update', { target: link.target, icon: ico, iconIndex: 0 })) changed++;
      } catch { /* raccourci en lecture seule */ }
    }
  }
  return changed;
}

module.exports = { CHOICES, readChoice, writeChoice, iconFiles, shortcutDirs, syncShortcuts };
