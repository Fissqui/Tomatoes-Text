# Historique des versions

Chaque version majeure porte le nom d'une variété de tomate ; ses versions correctives (2.4.1, 2.4.2…) gardent ce
nom. Le détail de chaque version publiée figure sur la
[page des versions](https://github.com/Fissqui/Tomatoes-Text/releases).

## 2.7 « Camone » — décembre 2026

- Deux nouveaux types de thèmes du logiciel, au choix dans Thème du logiciel, chacun avec son jeu d'icônes :
  - thèmes doux (Ciel, Sauge, Pêche, Lilas, Rose, Brume) : fond teinté, panneaux blancs arrondis, icônes au
    trait relevées de la couleur du thème ;
  - thèmes compacts (Sapin, Encre, Prune, Tomate, Acier, Craie) : colonne de couleur, barres d'outils plus
    basses, icônes pleines colorées par famille d'outils.
- Chaque variation existe en modes jour, crépuscule et nuit ; ses couleurs et ses polices se personnalisent.
- Thèmes modernes : nouvelle série d'icônes « Biseau » (contours à un angle coupé, barres taillées en oblique,
  touche pleine de la couleur du thème) ; les icônes précédentes, « Filaire », restent au choix dans Thème du
  logiciel > Icônes des outils.
- Fenêtre de chargement au lancement, aux couleurs du thème du logiciel : étapes en cours et avancement. La fenêtre
  principale s'affiche une fois prête.
- Nouveau logo : un paragraphe dont les lignes forment un disque, aux couleurs du thème dans le bandeau et la
  fenêtre de chargement. Nouvelles icônes du logiciel et des documents .tmtx, dessinées pour chaque taille.

## 2.6 « Pachino » — décembre 2026

- Outil Graphiques, à côté de l'outil Schéma : courbes, aires, colonnes, barres, graphique combiné, histogramme,
  secteurs, anneau et nuage de points, dessinés à partir de données saisies, collées (tableur, Word, page web)
  ou importées (CSV).
- Données du document : avec le curseur dans un tableau, ou des cases ou des lignes sélectionnées, l'outil
  s'ouvre sur ces données ; clic droit sur un tableau > « Graphique du tableau… ».
- Type conseillé selon les données (dates, parts d'un total, grandeurs d'ordres différents) et seconde échelle
  proposée quand deux séries n'ont pas le même ordre de grandeur.
- Réglages : titre, sous-titre, source, neuf styles et neuf palettes, police et tailles, fonds, cadre ; par
  série, couleur, tracé (courbe, colonnes, aire, points), épaisseur, tirets, marques, lissage, étiquettes de
  valeurs, courbe de tendance, échelle de gauche ou de droite ; par axe, titre, bornes, pas, unité, décimales,
  échelle logarithmique, quadrillage, ligne de repère ; légende placée sur l'un des quatre côtés ou dans le
  tracé. Un clic sur une partie de l'aperçu ouvre son réglage.
- Le graphique est un objet du document comme une image : déplacement, taille, habillage, légende numérotée,
  exports PDF, Word et EPUB. Double-clic pour le modifier ; ses données restent dans le document.
- Les scripts peuvent poser un graphique à partir de données : `FTGraphiques.insert`, décrit en tête de
  `src/renderer/graphiques.js`.
- Fenêtre sans barre de titre : le haut de l'interface sert à déplacer la fenêtre (double-clic pour
  l'agrandir) et porte les boutons réduire, agrandir et fermer, aux couleurs du thème.
- Bouton « Menu » en tête des onglets (ou touche Alt) : Fichier, Édition, Affichage et Aide réunis dans un seul
  panneau, avec leurs raccourcis.
- Thème moderne Standard (bandeau noir) par défaut ; une installation qui avait réglé un thème classique le
  garde.
- Nouvelle icône du logiciel pour la fenêtre, le fichier .exe et les raccourcis (Bureau, menu Démarrer, barre
  des tâches) ; l'icône classique (la tomate) reste au choix dans Thème du logiciel > Icône du logiciel.
- Nouvelle icône des documents .tmtx dans l'Explorateur, accordée à l'icône du logiciel.
- Thèmes modernes : huit variations de plus (Ardoise, Pétrole, Forêt, Bordeaux, Aubergine, Graphite, Sable,
  Papier) et réglages propres à chaque variation : couleur du bandeau et de l'accent, fond, filet sous le
  bandeau, hauteur du bandeau, polices de l'interface et des titres.
- Thèmes modernes : le haut du volet de navigation fait partie du bandeau.
- Schémas, figures de géométrie : triangle construit par trois côtés, deux côtés et un angle, un côté et deux
  angles, rectangle, isocèle ou équilatéral, avec noms des sommets, longueurs, angles, hauteur en pointillés,
  noms des côtés (c₁, c₂, c₃ ; a, b, c ; hypoténuse, adjacent, opposé), périmètre et aire ; cercle avec centre,
  rayon, diamètre, secteur, périmètre, circonférence et aire (formules et valeurs) ; cercle trigonométrique
  avec angle θ, triangle rectangle, segments cosinus, sinus et tangente, valeurs remarquables en radians ou
  en degrés, droites y = x et y = −x, angles associés (π − θ, π + θ, −θ, π/2 − θ, π/2 + θ).
- Schémas : « Insérer le schéma » placé avant « Annuler ».
- Image, schéma ou graphique à côté du texte : sélectionnable sur toute sa surface quand une liste passe à côté
  (seul un coin répondait au clic).
- Zones de texte libres, tracées et déplacées n'importe où sur la page.
- Placement des objets refait (images, tableaux, encadrés, citations, blocs de code, schémas, zones de texte) :
  un objet qui ne tient plus au bas d'une page passe à la suivante et le texte remplit la place laissée ; un
  objet déposé reste à l'endroit montré pendant le geste ; plus de texte serré dans une bande étroite à côté
  d'un objet large ; plusieurs objets côte à côte gardent leur place à la réouverture. La touche Échap annule un
  déplacement ou un redimensionnement en cours.
- Export PDF : mêmes pages et mêmes lignes qu'à l'écran, équations comprises ; pages en paysage reprises. Export
  Word : images ancrées à leur ligne. Export EPUB : couleurs du document, quel que soit le mode d'affichage.
- Fluidité : attente réduite à l'ouverture des très longs documents.
- Enregistrement : nouvel essai automatique après un échec, document et liste des documents protégés en cas de
  fichier illisible.
- Mode lune : titres en couleur lisibles sur la page sombre.

## 2.5 « Canestrino » — novembre 2026

- Images entièrement refaites. Chaque image a cinq réglages, dans sa barre et son menu du clic droit :
  - déplacement par ligne (entre deux paragraphes ou deux lignes) ou libre (le texte passe à côté) ;
  - ancrage mouvant ou fixe (l'image reste à sa place sur la page) ;
  - centrage ;
  - superposition (devant, derrière ou au niveau du texte) ;
  - encadrage (légende placée dessus, dessous ou sur un côté, numérotation « Figure 1 », « Fig. 1 », « 1. »
    ou par chapitre, police et couleur ; cadre, épaisseur, couleur, légende comprise ou non).
- Déplacement à la souris d'une page à l'autre, le texte immobile pendant le geste et un trait à la place
  visée ; une image glissée en bas d'une page où elle ne tient pas remonte et reste sur cette page ; lignes
  créées sous le texte jusqu'à l'endroit visé (aussi par ligne), retirées si l'image remonte.
- Images gardées dans les textes collés depuis Word ou une page web ; fichier déposé à l'endroit visé.
- Anciens documents ouverts sans changement visible ; exports Word, PDF et EPUB fidèles aux nouveaux réglages.
- Mode maths (interrupteur à côté du mode raccourcis ; l'un ou l'autre) : barre d'équation au clic dans
  le texte, volet des derniers morceaux d'équations réutilisables et liste des équations du document.
  Barre en groupes nommés (Nouvelle, Structures, Opérateurs, Tableaux, Symboles, Fenêtre) ; symboles
  rangés en trois menus (lettres grecques, relations et flèches, ensembles et logique).
- Notes de bas de page gardées au collage : un texte copié depuis Word, LibreOffice, une page web (Wikipédia,
  blogs) ou un PDF garde ses notes, qui deviennent des notes du document ; une note absente du passage copié
  sur une page web est relue sur la page. Un passage copié dans le logiciel garde aussi le texte de ses notes.
- Équations gardées au collage depuis les sites qui utilisent MathJax 2 et depuis Wikipédia copié dans Chrome.
- Aide au texte en deux onglets : Rédaction (reformulation, synonymes, résumé, cohérence, faux texte) et
  Lisibilité (statistiques de lisibilité, auparavant dans une fenêtre à part).
- Menus Édition et Affichage allégés : « Rechercher et remplacer… » en une seule entrée ; modes jour /
  crépuscule / lune, Mindmap, Carte du temps, modèle de mise en page, lisibilité et cohérence retirés des
  menus, toujours accessibles par leurs boutons et leurs raccourcis.
- Documents en plusieurs langues : un mot juste dans l'une des langues du document n'est plus signalé, même
  au milieu d'une phrase dans une autre langue ; propositions de correction tirées de toutes ces langues.
  Un paragraphe dont la langue est choisie à la main reste vérifié dans cette seule langue.
- Image libre lâchée là où il n'y a pas de texte (bas laissé blanc d'une page, après un tableau, grand espace
  entre deux paragraphes) : elle reste à cet endroit, dans une ligne vide créée pour elle, retirée si l'image
  repart.
- Image glissée sous une autre image dans un bas de page vide : elle y va, à sa taille (sa ligne passe sous
  l'image d'avant au lieu de se rétrécir à côté d'elle). Poignées de taille à leur place à tout zoom.
- Texte à côté d'une image écarté d'elle (1,6 em), aussi après « Gauche » ou « Droite » ; de même en PDF, Word
  et EPUB.
- Mode avancé, Retour arrière au début d'un texte resté en haut de sa page après un blanc (texte d'avant
  raccourci, lignes vides, image) : le texte remonte dès le premier appui, puis chaque appui efface une ligne
  vide d'au-dessus et le fait remonter d'autant (auparavant, rien ne bougeait avant un saut d'un coup).
- Texte copié dans Word : ses images sont collées en pleine qualité (Word n'y joint souvent qu'une copie
  réduite), y compris celles qu'il ne décrit qu'en dessin vectoriel (VML) sans image de secours.
- Texte copié dans Word : images gardées aussi quand elles sont dans une zone de texte (qui ne devient plus un
  tableau) et quand le document est réglé pour « utiliser VML pour afficher les graphismes » (Word n'y joint
  alors aucune image ordinaire) ; image marquée EMF qui est en fait un PNG ou un JPEG gardée.
- Texte copié dans Word : une image descendue sous le début de son paragraphe est collée après lui, dans l'ordre
  de Word ; centrée si elle l'est, à côté du texte si elle est habillée sur un côté et en laisse la place.
  Photos visibles dans l'onglet « Original » de la fenêtre de collage.
- Tableaux qui débordent sur les marges, comme dans Word : un tableau copié dans Word qui avance dans les marges
  y avance aussi, et ses colonnes gardent leur largeur. Bouton « Déborder sur les marges » dans la barre du
  tableau et dans son menu du clic droit ; le bord d'un tableau se tire aussi dans la marge, jusqu'à 0,5 cm du
  bord de la feuille. Débord gardé dans les exports PDF et Word.
- Tableau collé depuis Word ou une page web : ses colonnes se calculent sur la largeur réelle du texte (le
  texte du tableau était souvent réduit à 5 pt).
- Taille des équations : la taille choisie dans la barre d'outils s'applique aux équations du passage choisi,
  d'une colonne ou d'un groupe de cases, de tout le document (Ctrl+A), à l'équation en cours de modification,
  ou à une équation choisie par le clic droit (« Sélectionner l'équation »). Taille gardée dans l'export Word.
- Sélection à la souris : les équations traversées sont colorées comme le texte choisi, et une sélection lâchée
  sur une équation dans la ligne la prend en entier.
- Équations : gras, italique, souligné, barré, couleur et surlignage de la barre d'outils s'appliquent aux
  équations choisies (avec du texte, dans des cases ou seules) et à l'équation en cours de modification
  (Ctrl+G, Ctrl+I, Ctrl+U compris) ; gardés dans l'export Word. Un glissé commencé sur une équation choisit
  le texte ou les cases parcourues (une colonne de tableau, par exemple) ; un simple clic l'ouvre toujours.
- Notes de bas de page sur les équations : une note ajoutée à une équation choisie ou en cours de modification
  se place juste après elle ; une équation sur sa propre ligne porte son appel de note après la formule
  (numéro de l'équation gardé au bord), au pied de sa page et dans l'export Word. Une équation copiée avec sa
  note la garde au collage, y compris une équation sur sa ligne collée depuis Word.
- Tableaux, encadrés et blocs de code déplacés comme les images : le texte reste immobile pendant le geste
  (double qui suit la souris, trait à la place visée) ; par ligne, place possible entre deux lignes d'un
  paragraphe ; glissés en bas d'une page où ils ne tiennent pas, ils remontent au lieu d'être coupés ou
  reportés (un tableau plus long qu'une page se coupe toujours) ; lâchés dans le bas blanc d'une page, ils y
  restent ; sous la fin du texte, lignes créées jusqu'à l'endroit visé. Un déplacement s'annule en une fois.
- Tableau à côté du texte : il peut déborder sur la marge de son côté (bouton « Déborder sur les marges » ou
  poignée tirée dans la marge).
- Pages en paysage : les tableaux en prennent toute la largeur (largeur choisie et débord sur les marges
  compris), aussi un long tableau qui continue sur d'autres pages en paysage.
- Page en paysage : un tableau à peine plus haut que la page en garde la largeur et avance un peu sur la marge
  du bas, au lieu de reprendre la largeur d'une page en portrait.
- Pages qui restent en place : quand le texte d'au-dessus grandit et déborde sur la page d'un bloc gardé en
  haut de page, ce bloc reste à sa suite s'il y tient, au lieu de passer seul à la page suivante.
- Équations : plus larges que leur place (case de tableau, ligne de texte), elles passent à la ligne après un
  signe de relation ou d'opération (=, +, −, ×, ≤…), comme dans Word et LaTeX.
- Thème du document changé : les pages sont refaites avec la police, la taille et l'interligne du nouveau thème
  (le texte du bas d'une page ne passe plus sur les notes, la marge du bas ou le pied de page).
- Image seule sur sa ligne : Entrée à côté d'elle mène à une ligne en dessous ; une ligne vide est créée sous
  une image insérée quand rien ne la suit, et retirée avec l'image si rien n'y est écrit.
- Mode avancé, tout suit le texte : les pages ne gardent plus leur début d'elles-mêmes après une modification
  (texte, images, tableaux et encadrés remontent quand le texte d'avant raccourcit, sans laisser de blanc).
  Seuls les débuts de page voulus restent (« Nouvelle page avant » les chapitres, sommaire sur sa page).
- Image à côté du texte qui ne tient plus en bas de sa page : elle passe seule en haut de la suivante et le
  texte remplit la page, au lieu d'emporter sa ligne et de laisser un blanc.
- Mode avancé : un paragraphe placé après des images à côté du texte n'est plus coupé trop tôt, avec un grand
  blanc impossible à effacer en bas de page. Les blocs voisins d'une image sont mesurés à leur place sur la page.
- Tableau à côté du texte (déplacement libre) : sa poignée l'élargit jusque dans l'autre marge ; lâché dans la
  marge, il y reste là où il est visé ; un tableau plus haut qu'une page se déplace sans être remonté. Un tableau
  passé par une page en paysage n'est plus décalé sur les pages en portrait.
- Clic droit sur une faute d'orthographe ou de grammaire : « Corriger partout dans le document » fait la
  correction choisie à chaque occurrence, en une seule fois (Ctrl+Z la défait). Orthographe : même mot, casse
  conservée ; grammaire : seulement là où le correcteur fait la même remarque.
- Collage depuis Word : les paragraphes du style « Citation » (ou « Citation intense ») deviennent des citations,
  y compris une citation placée dans une zone de texte sous le titre d'un chapitre, qui reste sous ce titre. Les
  titres d'un style personnalisé restent des titres. Une citation copiée d'une page web devient aussi une citation.
- Équations : réglages par défaut (disposition, alignement, numéro, numéro de chapitre, encadrement), définis
  dans la fenêtre d'équation (« Définir par défaut ») ou au clic droit (« Réglages par défaut »). Les nouvelles
  équations sur leur propre ligne les prennent ; une équation écrite dans une ligne de texte reste dans le texte.
  « Appliquer à toutes les équations sur leur ligne » les applique au document en une fois.
- Commentaires à gauche et à droite d'une équation sur sa propre ligne (clic droit > « Commentaires », ou
  fenêtre d'équation), sur la ligne de l'équation, le numéro restant au bord droit. Gardés au copier-coller et
  dans les exports PDF, Word et EPUB.
- Orthographe relue par LanguageTool quand il est installé : fautes mieux repérées, propositions de correction
  plus justes, affichées sans attente au clic droit. LanguageTool garde ses règles chargées d'une demande à
  l'autre (une vérification prend quelques centièmes de seconde au lieu d'environ une seconde), ce qui accélère
  aussi la grammaire. Sans LanguageTool, l'orthographe reste vérifiée par les dictionnaires intégrés.
- Trois dictionnaires au clic droit sur un mot souligné : noms propres et mots nouveaux (tous les documents),
  abréviations (documents du projet seulement). Un mot est rangé sans son élision ni son possessif
  (« L’agentivité » → « agentivité », « Steuart’s » → « Steuart ») : il n'est plus signalé ensuite, quelle que
  soit l'apostrophe. L'ancien dictionnaire personnel devient le dictionnaire des mots nouveaux (doublons retirés).
  Les trois fichiers s'ouvrent depuis Édition > Dictionnaires.
- Caractères spéciaux : toutes les lettres mathématiques (calligraphiques, double barre, gothiques, grasses,
  italiques, sans empattement, chasse fixe, grec gras et italique, ℓ, ℘, ℏ, ∂…), en sections repliables.
  Elles sont dessinées par une même police (STIX Two Math) quelle que soit la police du texte, à l'écran et dans
  le PDF, et gardées à l'import, au collage et à l'export Word.
- Thème Carmin : texte en 12 pt pour les nouveaux documents (les documents existants gardent leur taille).
- Équations dans les notes de bas de page : dessin réparé (barres et primes ne passent plus en travers du texte,
  fractions empilées lisibles) et taille du texte, au lieu de la petite taille de la note.
- Ouverture des longs documents et passage d'un document à l'autre plus rapides, comme dans Word et
  LibreOffice : en mode avancé, les pages à l'écran sont mises en page tout de suite et les autres pendant les
  temps morts (le nombre de pages se complète en une ou deux secondes, l'écran ne bouge pas) ; les équations
  ne sont dessinées que lorsque leur page approche. Un chapitre de 77 pages et 380 équations s'ouvre en
  0,35 s environ au lieu de 0,95 s. Défilement plus régulier (soulignements du correcteur refaits au plus
  tous les 120 ms pendant le défilement).
- Trois derniers documents quittés gardés ouverts : y revenir ne relit pas le fichier, tant qu'il n'a pas
  changé sur le disque entre-temps. Retour à un chapitre de 13 Mo d'images en 0,1 s environ.
- Images à part à l'ouverture, comme les parties d'un fichier Word ou LibreOffice : le texte arrive sans
  les données des images, qui arrivent à part, prêtes à afficher, et ne sont plus renvoyées au premier
  enregistrement. Le format des fichiers ne change pas. Un chapitre de 13 Mo d'images s'ouvre en 0,16 s
  environ au lieu de 0,27 s.
- Fenêtre d'équation refaite : symboles rangés en onglets au-dessus de l'équation, chacun visible en entier
  sans défilement ; onglet « Lettres » avec les 19 styles de lettres mathématiques (calligraphiques, double
  barre, gothiques, grasses, grecques…) et « Appliquer un style » ; recherche (Ctrl+F) qui trouve aussi ces
  lettres (« R double barre ») ; réglages sur une ligne ; onglet et style retrouvés à la réouverture. Lettres
  mathématiques des équations dessinées comme dans le texte.
- Équations : la touche « = » d'un clavier AZERTY belge écrit « = » (elle créait une fraction) et la touche
  « < » d'un clavier AZERTY français écrit « < » (elle passait en code LaTeX). « / », « \ » et « ² » donnent
  une fraction, le code LaTeX et un carré sur tous les claviers.
- Thèmes modernes de l'interface (Affichage > Thème du logiciel… > Thèmes modernes) : bandeau en haut, angles
  droits, blocs bordés d'un filet, jeu d'icônes au trait, police Inter ; quatre variations (Standard, Clair,
  Rouge, Marine). Les thèmes existants deviennent les « thèmes classiques ». Avec un thème moderne, le bouton
  Aide au texte est à côté de « Interface note / Interface avancée ».
- Styles « Presse » pour les documents : quatre thèmes prêts (Presse Article, Note, Rouge, Trait), styles de
  tableaux, d'encadrés, de citations, de titres, de tirets, de plans, de schémas, de blocs de code et de lignes
  de séparation, quatre pages de titre (Une, Dossier, Rouge, Trait). Polices Inter Tight et Newsreader ajoutées.
- Pages de titre : une famille de modèles propre à un organisme est retirée ; un document qui en utilisait
  un prend le modèle Classique.

## 2.4 « Corbarino » — novembre 2026

- Thèmes du logiciel approfondis : seize thèmes et vingt-huit réglages d'aspect (icônes, boutons, fenêtres,
  barres d'outils, densité).
- Mini-barre de mise en forme sur la sélection.
- Équations refaites : écrites et modifiées directement dans le texte, numérotées, reconnues au collage
  (Word, pages web, code LaTeX) et exportées en équations Word natives.
- Bibliographie composée de paragraphes modifiables, paginés comme le reste du document.
- Grammaire vérifiée localement par LanguageTool.
- Programme d'installation Windows, association des fichiers `.tmtx` et commande « Nouveau > Document
  Tomatoes Text » dans l'Explorateur.
- Traitements lourds déplacés hors de la fenêtre principale : plus de blocage au lancement ni à la saisie.
- Revue complète : corrections en mode lecture, double page et pages tournées, journal des erreurs,
  sauvegarde des réglages, reprise après un arrêt inattendu de l'affichage.

## 2.3 « Principe Borghese » — octobre 2026

- Repères biographiques : encarts consacrés aux auteurs cités (portrait, dates, apports), à partir d'une
  base de 86 économistes.
- Sources en ligne : référence bibliographique complète à partir d'un DOI, d'un ISBN, d'une adresse web ou
  d'une recherche libre (Crossref, BnF, Open Library, HAL, arXiv…).
- Volet des sources à côté du document.

## 2.2 « Ciliegino » — octobre 2026

- Notes de bas de page placées au pied de chaque page en mode avancé, y compris dans les exports PDF et livre.
- Palette de commandes (Ctrl+K).
- Nouvelles icônes et barres d'outils réorganisées.
- Pages de garde et couvertures, graphiques.

## 2.1 « Pantano Romanesco » — octobre 2026

- Export livre et PDF de qualité imprimeur : césure selon les règles de chaque langue, justification
  équilibrée, marges de reliure.
- Export EPUB.
- Blocs de code avec coloration syntaxique ; listes revues.

## 2.0 « Green Zebra » — octobre 2026

- Nouveau moteur d'édition fondé sur ProseMirror : saisie fluide et ouverture rapide sur des documents de
  plusieurs centaines de pages.
- Modèles de mise en page.

## 1.7 « Black Krim »

- Zoom de la page et double page, ordinaux en exposant, mots répétés signalés, colonnes sur un passage,
  schémas enrichis, bordures et cases fusionnées dans les tableaux.

## 1.6 « Brandywine »

- Changement de casse, tri des listes et des lignes, collage avec aperçu (web, PDF, Word), tableaux ajustés à
  la page avec ligne d'en-tête répétée, sources PDF affichées côte à côte.

## 1.5 « Costoluto »

- Plusieurs langues par document, reconnues automatiquement par paragraphe ; orthographe et synonymes dans
  chaque langue.

## 1.4 « Piennolo »

- Mise à jour intégrée, mode lecture, statistiques de lisibilité, page de titre, légendes numérotées et table
  des illustrations, renvois, index, commentaires en marge.

## 1.3 « Datterino »

- Revue complète du code : dix défauts corrigés et logiciel plus rapide.

## 1.2 « Cuore di Bue »

- Liens entre documents revus, tags.

## 1.1 « San Marzano »

- Historique des versions, mode concentration, objectifs et statistiques, raccourcis personnalisables, import
  Word, suivi des modifications, notes de fin, citations et bibliographie, carte du temps, résumé et
  vérification de la cohérence par l'aide au texte.

## 1.0 « Romana »

- Première version complète.
