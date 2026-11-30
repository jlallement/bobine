# 296 — Skills Office : des Word, Excel, PowerPoint et PDF propres dans une Discussion

- **Statut** : code fait (2026-11-28), lots 0, 1 et 2 ; remis sur la 1.3 (fusion de `origin/1.3`,
  2026-11-29) et défauts de la chasse 1.3 corrigés ; `./scripts/verify` vert ; e2e à jouer
  sur GitHub (`skills-office`, `parcours-reglages`) ; recette réelle à faire ; ADR-0079 accepté
  (2026-11-29) ; R12 levé (schémas XSD livrés, 2026-11-29) ; décisions de Jérôme du 2026-11-28 prises en compte (forme validée,
  « Bobine vérifie, tu installes », skills dans le dossier de chaque discussion, les quatre skills,
  Discussion seule)
- **Dépend de** : 224 et 230 (espace Discussion, ADR-0048), 217 (avis de licence des composants
  livrés), 017 (menu « / »), 293 (commande copiée, ligne d'état), 025 (interrupteur d'une ligne)
- **Agents** : les deux, sans rien de propre à un agent. Les skills sont posés dans un emplacement
  que Bob et OpenCode lisent tous deux d'après `docs/acp.md` (`.agents/skills` du dossier), et les
  outils sont de simples programmes que l'agent lance par ses commandes. **Utile surtout à
  OpenCode** : Bob a déjà son skill intégré `office-insights` (relevé du 2026-11-14) ; ce que Bob
  fait des skills posés par Bobine est à relever (R10), rien n'est supposé.
- **Maquette** : [`docs/maquettes/296-skills-office.html`](../maquettes/296-skills-office.html),
  captures dans `docs/maquettes/296/` (`<planche>-<940|736|640|420>-<clair|sombre>.png`, Chrome
  sans fenêtre à l'échelle 1 ; 940 = fenêtre des Réglages à sa largeur réelle, 736 = la plus
  étroite ; 640 et 420 = colonne du fil)
- **Essai réel qui fonde la fiche** : 2026-11-28, OpenCode 2.3.0, modèle gratuit, profil isolé,
  dossier `~/Dev/bobine-oss-wt/essai-skills-office/` (hors dépôt : `LISEZMOI.md`, `journal/`,
  `sorties/`, `rendus/`). Word et Excel seulement : **PowerPoint et PDF sont à confirmer par
  l'essai** que lance le tech lead à part ; rien n'est promis pour eux d'ici là.

## Pourquoi

Dans une Discussion, on demande à l'agent « fais-moi un tableau Excel de suivi » ou « mets ce
paragraphe du Word en tableau ». Avec OpenCode et un modèle gratuit, l'agent n'a aucun outil
Office sur un Mac ordinaire : il fabrique le fichier à la main, et le résultat est fragile
(relevé : tableau Word invalide, 2ᵉ ligne à 6 cellules dans une grille de 3 colonnes ; Word sans
aucun style de titre). Anthropic publie, sous licence Apache 2.0, des skills `docx`, `xlsx`,
`pptx` et `pdf` qui disent à l'agent comment faire proprement, **à condition** d'avoir leurs
bibliothèques (Python, et Node pour créer un Word ou une présentation). Avec ces bibliothèques,
l'essai a donné un tableau Word valide, une synthèse Word avec de vrais styles, et un classeur
Excel à formules réussi deux fois sur deux.

Bobine pose donc les skills pour l'agent de la Discussion, **vérifie** que leurs outils sont là,
et, s'il en manque, **donne la commande** que l'utilisateur colle dans un terminal. Bobine
n'installe ni ne télécharge aucun programme (décision de Jérôme, 2026-11-28).

## Ce qui est déjà établi (essai réel du 2026-11-28, à ne pas refaire)

1. **Licence** : les quatre dossiers `skills/docx`, `skills/xlsx`, `skills/pptx`, `skills/pdf` du
   dépôt public `github.com/anthropics/skills`, commit
   `e4bb5d960d87126ff3b3a8af1a104b7db67560ba` (2026-11-16), ont chacun un `LICENSE.txt` Apache 2.0.
   Le `THIRD_PARTY_NOTICES.md` à la racine du dépôt couvre d'autres composants (FFmpeg, imageio,
   Pillow, polices) qui ne sont pas dans ces quatre dossiers. Tailles : `docx` 1,2 Mo, `xlsx`
   1,2 Mo, `pptx` 1,3 Mo, `pdf` 88 Ko (l'essentiel : les schémas XSD de `scripts/office/schemas`,
   recopiés dans `docx`, `xlsx` et `pptx`).
2. **Où les agents les lisent** : OpenCode 2.3.0 dans `$XDG_CONFIG_HOME/opencode/skill(s)`,
   `~/.agents/skills`, `~/.claude/skills`, et dans un dossier `.agents/skills`, `.opencode/skills`… ;
   Bob dans `.bob/skills`, `.agents/skills`, `.claude/skills` (dans `~` et dans le dossier,
   celui-ci seulement s'il est approuvé ; `docs/acp.md`, ligne « Skills »).
3. **Sans les bibliothèques**, les skills n'améliorent que la forme des Word (vrais styles) ; aucun
   script des skills ne tourne (`validate.py` : erreur de syntaxe sous le Python 3.9 de macOS ;
   `defusedxml` absent avec un Python récent). Un classeur de suivi a même été raté sur le fond.
4. **Avec les bibliothèques** (254 Mo dans un dossier isolé : Python 3.15.2 et openpyxl 3.1.5,
   lxml 6.2.0, defusedxml 0.7.1, pypdf 7.2.0, pdfplumber 0.11.11, reportlab 5.1.2, pandas 3.1.1,
   python-pptx 1.0.2, Pillow 13.0.0 et leurs dépendances, 223 Mo ; Node : `docx` 9.16.2,
   `pptxgenjs` 4.0.1, 31 Mo), OpenCode avec un modèle gratuit a produit un tableau Word valide, une
   synthèse Word propre et un classeur Excel à formules, deux fois sur deux.
5. **Sans LibreOffice** : ni rendu PDF ou image, ni recalcul des formules, ni suivi des
   modifications. Les skills le demandent ; l'agent contourne (il a cherché `soffice` dans
   `/Applications`, puis s'en est passé).
6. **Consignes de la Discussion respectées** : « n'installe rien » et « écris seulement dans ce
   dossier ». Les skills disent pourtant « si l'import échoue : `pip install` » ; l'agent ne l'a pas
   fait. Pour ne pas écrire dans le dossier temporaire du système, il a pointé `TMPDIR` vers le
   dossier de la discussion (un sous-dossier `.recalc_tmp` y est resté). Il a **lu** une fois hors
   du profil (`ls /Applications`, recherche d'une bibliothèque dans `~/.npm`).
7. **Affichage avec OpenCode 2.3.0** : les skills n'apparaissent pas dans le menu « / » de Bobine,
   et le fil affiche une carte « skill » sans dire lequel (la base d'OpenCode note `{"id": "xlsx"}`
   pour cet appel ; ce qui passe par ACP est à relever, R2).
8. **Scripts des skills relus** : aucun appel réseau, aucune installation ; quelques écritures dans
   le dossier temporaire (profil LibreOffice, petite bibliothèque compilée avec `gcc` seulement si
   les sockets Unix sont bloquées). `soffice.py` appelle `soffice` par le `PATH`.
9. **Node** : le skill `docx` crée un Word avec la bibliothèque npm `docx` (Node ≥ 16 d'après son
   `package.json`) ; il retouche un Word existant en Python (décompresser, modifier le XML,
   recompresser). `pptx` crée avec `pptxgenjs`, et demande aussi `react-icons`, `react`,
   `react-dom` et `sharp` (module natif) pour les icônes. `xlsx` et `pdf` : Python seul.
10. **Bobine ne peut pas servir de Node** : l'app packagée verrouille `runAsNode: false`
    (`electron-builder.yml`, « fuses ») ; le rouvrir affaiblirait un verrou de sécurité.

## Décisions de Jérôme (2026-11-28)

1. **Forme** : la ligne « Outils pour les documents Office » dans Réglages › Conversations, un
   état à la fois, actions en liens. Validée.
2. **Outils** : « Bobine vérifie, tu installes ». Bobine pose les skills et vérifie les outils ;
   s'il en manque, elle affiche la commande à copier. Bobine ne télécharge aucun programme.
   *Écartée pour l'instant* : l'installation des outils en un clic par Bobine (Python autonome et
   bibliothèques téléchargés et vérifiés par l'app), qui faisait de Bobine la responsable de
   versions tierces.
3. **Emplacement** : dans le dossier de chaque discussion, `.agents/skills/`, recopiés à chaque
   session.
4. **Périmètre** : les quatre skills (Word, Excel, PowerPoint, PDF), dans l'espace Discussion
   seulement ; PowerPoint et PDF à confirmer par l'essai.

## Ce que voit l'utilisateur (voir la maquette)

**Réglages › Conversations**, nouvelle partie **« Discussion »** : une carte, une ligne « Skills
Office », une phrase d'aide, **un interrupteur** à droite, et sous l'aide **une ligne d'état**
au gabarit de la fiche 293 (icône + texte court, actions en liens séparées par « · », détail en
info-bulle). Quand une commande est à copier, elle s'affiche en entier sous la ligne d'état, dans
un bloc de code, pour que l'utilisateur voie ce qu'il colle.

**Le mot du contrôle : un interrupteur « Activer / Désactiver », plus de bouton « Installer ».**
Bobine n'installe plus rien : elle pose des fichiers qu'elle livre déjà et cesse de les poser
quand on l'éteint ; rien n'est perdu, rien à confirmer. C'est exactement ce que fait
l'interrupteur d'un serveur MCP (fiche 025 : `mcp.server.enable` « Activer » / « Turn on »,
`mcp.server.disable` « Désactiver » / « Turn off ») et celui d'un fournisseur (`settings.providers`
« Activer » / « Enable »). « Installer » mentirait (rien n'est installé) ; « Ajouter » ferait
croire à une liste. Libellé de la ligne : « Skills Office » (le glossaire garde « skill » tel quel,
déjà affiché : « Skills » de Mon activité) ; nom accessible de l'interrupteur : « Activer les
skills Office ».

**Pourquoi là** : c'est le seul endroit des Réglages qui parle des conversations ; Réglages ›
Agents est par agent (ce serait propre à un agent) ; Réglages › Commandes ne liste que les
commandes « / » de l'utilisateur.

| État (une ligne) | Interrupteur | Ligne d'état | Ce que fait Bobine |
|---|---|---|---|
| **Désactivé** | éteint | ⓘ Word, Excel, PowerPoint et PDF · posés dans chaque discussion ; leurs outils s'installent à part | Rien |
| **Activé, outils complets** | allumé | ✓ Prêts · Python 3.13 et bibliothèques trouvés · *Licences* · *Vérifier* | Pose les skills à chaque session de Discussion ; donne à l'agent le chemin des outils |
| **Activé, outils manquants** | allumé | ⚠ Outils manquants : openpyxl, pandas, lxml… · *Vérifier* ; dessous, la commande en entier (bloc de code sans ligatures : « >= » reste « >= ») et son bouton **Copier** | Pose quand même les skills (ils améliorent déjà la forme des Word, relevé 3) |
| **Commande copiée** | allumé | ✓ Commande copiée : collez-la dans Terminal, puis *Vérifier* | Presse-papiers ; rien lancé |
| **Python absent ou trop ancien** | allumé | ⚠ Le python3 du Terminal est absent ou plus ancien que 3.10 · *python.org* · *Vérifier* | Rien : la commande ne servirait à rien sans Python ; le lien ouvre la page de téléchargement de python.org dans le navigateur |
| **Facultatif manquant : LibreOffice** (2ᵉ ligne, avec « Prêts ») | allumé | ⓘ Sans LibreOffice : ni aperçu PDF, ni recalcul des formules · *Pourquoi ?* | Rien ; jamais installé ni proposé au téléchargement |
| **Facultatif manquant : Node** (2ᵉ ligne) | allumé | ⓘ Sans Node : Word et PowerPoint neufs faits sans leur bibliothèque · *Pourquoi ?* | Commande sans la partie Node |
| **Skill du même nom** (2ᵉ ligne) | allumé | ⚠ Un skill « xlsx » existe déjà dans `~/.agents/skills` : l'agent pourrait prendre le vôtre | Existence seulement, ni lecture ni modification ; priorité : R4 |
| **Désactivé après usage** | éteint | ⓘ Plus posés dans les discussions · les outils restent dans `~/Library/Application Support/Bobine/office-tools` · *Afficher dans le Finder* | Retire les skills de chaque discussion à sa session suivante ; ne touche jamais aux outils (Bobine ne les a pas installés) |
| **Linux, Windows** (préversion) | absent | ⓘ Pas encore disponible sur Linux et Windows | Rien, tant que R15 n'est pas fait |

Retirés depuis la première version : « téléchargement en cours », « échec du téléchargement »,
« mise à jour des outils », « installation incomplète » (ils ne concernaient que des outils
installés par Bobine ; un outil disparu se voit maintenant comme « outils manquants »). La mise à
jour des **skills** suit les versions de Bobine sans aucun état : la session suivante reçoit la
nouvelle copie.

**Quand Bobine vérifie** : à l'ouverture de la page, sur « Vérifier », et au démarrage de chaque
session de Discussion (pour le chemin donné à l'agent). Jamais en boucle ni en tâche de fond.

**Dans une Discussion** :

- la carte de l'outil dit **quel skill** : « skill · xlsx » (au lieu de « skill »), comme
  « figma · whoami » de la fiche 293 ; Bob, qui titre déjà « Using skill xlsx », ne change pas ;
- les commandes de l'agent et la carte « Documents créés ou modifiés » sont celles d'aujourd'hui
  (fiche 224) ;
- **une seule fois**, quand un `.docx`, `.xlsx`, `.pptx` ou `.pdf` est joint et que les skills
  sont désactivés **ou** leurs outils manquent : une ligne sous la saisie, « Pour des documents
  Office plus propres, activez les skills Office. *Réglages…* · *Plus tard* ». « Réglages… » ouvre
  Réglages › Conversations sur la ligne ; « Plus tard » la fait disparaître pour de bon.

## La commande à copier (macOS)

Une seule ligne, **constante** : elle ne contient aucune valeur venue de l'utilisateur ni de la
machine (pas de nom de dossier, pas de chemin détecté), seulement `$HOME`, développé par le shell
de l'utilisateur. Elle ne peut donc pas être détournée par un nom de dossier (leçon de la fiche
293). Deux variantes, choisies par Bobine : avec la partie Node si `node` et `npm` sont trouvés,
sans sinon.

Avec Node :

```sh
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else "Python 3.10 or newer is required")' && python3 -m venv "$HOME/Library/Application Support/Bobine/office-tools/python" && "$HOME/Library/Application Support/Bobine/office-tools/python/bin/python" -m pip install --only-binary :all: openpyxl pandas lxml defusedxml pypdf pdfplumber reportlab python-pptx pillow && npm install --prefix "$HOME/Library/Application Support/Bobine/office-tools/node" --ignore-scripts --no-audit --no-fund docx pptxgenjs
```

Sans Node : la même, arrêtée avant `&& npm install …`.

**Ce qu'elle installe, et où** :

- un **environnement Python dédié** (`venv`) dans
  `~/Library/Application Support/Bobine/office-tools/python`, créé à partir du `python3` de
  l'utilisateur ; rien dans le Python du système ni dans celui de l'utilisateur ;
- les bibliothèques des quatre skills, depuis PyPI, par le `pip` de cet environnement (donc avec
  le proxy et les certificats que l'utilisateur a déjà réglés pour son terminal) ;
  `--only-binary :all:` : rien n'est compilé, aucun script d'installation de paquet ne s'exécute ;
- avec Node : `docx` et `pptxgenjs` dans `…/office-tools/node/node_modules`, sans scripts
  d'installation (`--ignore-scripts`) ;
- non installés : `markitdown` (exige des paquets lourds, relevé de l'essai), LibreOffice,
  Poppler, Tesseract, `react`, `react-icons`, `sharp` (icônes de `pptx`, module natif).

Le dossier est **fixe**, le même quel que soit le profil de Bobine (`--profil-temporaire`
compris) : c'est ce qui garde la commande constante. « Recommencer à neuf » efface les données de
Bobine, donc ce dossier sur macOS : les outils réapparaissent alors comme manquants (dit dans la
confirmation de la fiche 148, au lot 2).

**Versions : non figées, et pourquoi.** Le Python de chaque machine est différent (3.10 à 3.15) ;
une liste figée ne s'installe pas partout (celle de l'essai vaut pour 3.15 : pandas 3 ne
s'installe pas sur les plus anciens). `pip` choisit donc les dernières versions compatibles avec
ce Python. Risque : une version future casse un skill ; Bobine ne vérifie que leur présence, pas
leur comportement (R6). Figer des bornes basses ou hautes se décidera sur relevé, pas avant.

**Le Python qu'il faut** : `python3` ≥ 3.10 dans le `PATH` du terminal de l'utilisateur. Le
`python3` de macOS (`/usr/bin/python3`, outils en ligne de commande d'Apple) est en 3.9 : trop
ancien (relevé : `validate.py` en erreur de syntaxe). Il faut donc celui de python.org ou de
Homebrew. La commande s'arrête avant d'écrire quoi que ce soit si la version est trop ancienne,
avec « Python 3.10 or newer is required ». Bobine, de son côté, montre « Python 3.10 ou plus
introuvable sur ce Mac » au lieu de la commande quand elle n'en trouve aucun (recherche : R16).

**Risque accepté de cette option** : l'utilisateur non technique de la Discussion doit ouvrir
Terminal, coller une commande, parfois installer Python d'abord. Beaucoup s'arrêteront là ; sans
outils, les skills n'améliorent que la forme des Word (relevé 3). La ligne le dit sans détour, et
l'aide (« Pourquoi ? ») explique en trois phrases ce que fait la commande.

**Linux et Windows** (préversion, à essayer avant de les montrer, R15) — mêmes paquets, dossier
de données de Bobine sur chaque système :

- Linux : `python3 -c '…' && python3 -m venv "$HOME/.config/Bobine/office-tools/python" && "$HOME/.config/Bobine/office-tools/python/bin/python" -m pip install --only-binary :all: … && npm install --prefix "$HOME/.config/Bobine/office-tools/node" --ignore-scripts --no-audit --no-fund docx pptxgenjs`
- Windows (PowerShell) : `py -3 -m venv "$env:APPDATA\Bobine\office-tools\python"; if ($?) { & "$env:APPDATA\Bobine\office-tools\python\Scripts\python.exe" -m pip install --only-binary :all: … }` (la partie Node sur le même modèle).

## Comment Bobine vérifie

Sans rien exécuter du code des bibliothèques :

1. **Python** : le fichier `…/office-tools/python/bin/python` existe ; Bobine le lance **une
   fois** avec `-I` (isolé : ni variables `PYTHON*`, ni dossier courant, ni site de
   l'utilisateur), sans shell, dossier courant temporaire, délai de 10 s, avec un court
   programme qui imprime la version de Python et, pour chaque module (`openpyxl`, `pandas`,
   `lxml`, `defusedxml`, `pypdf`, `pdfplumber`, `reportlab`, `pptx`, `PIL`), si
   `importlib.util.find_spec` le trouve. `find_spec` d'un module de premier niveau le **localise
   sans l'importer** : aucun code des paquets ne tourne. La sortie est lue comme des données
   (JSON borné), jamais exécutée.
2. **Node** : `node` trouvé par le même `PATH` que le lancement de l'agent (`shell-env.ts`) ;
   présence de `…/office-tools/node/node_modules/docx/package.json` et
   `…/pptxgenjs/package.json` (lecture de fichier seulement).
3. **LibreOffice** : `/Applications/LibreOffice.app/Contents/MacOS/soffice` existe, ou `soffice`
   sur le `PATH` (existence seulement, rien lancé).
4. **Python de la machine**, quand l'environnement dédié manque : chercher un `python3` ≥ 3.10
   pour choisir entre « commande » et « Python introuvable ». **Jamais `/usr/bin/python3`** : sur
   un Mac sans les outils en ligne de commande, l'appeler ouvre la fenêtre d'installation d'Apple
   (et il est en 3.9 de toute façon). Candidats et méthode : R16.

## Comment l'agent trouve les outils

- **La consigne de la Discussion** (`DISCUSSION_CONTEXT`, anglais) gagne une phrase, seulement
  quand les outils sont trouvés : « Office tools are provided: run Python as `<chemin absolu>`,
  Node modules are in `<chemin>` (and LibreOffice as `<chemin>`). Use them as they are. » Le
  chemin absolu marche quoi qu'il arrive au `PATH`.
- **Le `PATH` du processus de l'agent de la Discussion** reçoit en tête `…/python/bin` et
  `…/node/node_modules/.bin` (et `NODE_PATH`), **si R5** montre que ce `PATH` atteint ses
  commandes (le `path_helper` de macOS le réordonne dans un shell de connexion ; l'essai a dû
  passer par le `.zprofile` d'un HOME fictif). Un processus d'agent par conversation (architecture)
  : le `PATH` de l'espace Code ne change pas.
- La consigne **« n'installe rien »** reste, mot pour mot. Les skills disent « `pip install` si
  l'import échoue » ; l'agent a suivi la consigne dans l'essai.

## Accessibilité

- Interrupteur : `role="switch"`, `aria-checked`, nom « Activer les skills Office » ; Espace le
  bascule.
- La ligne d'état est une région `aria-live="polite"` : le résultat d'une vérification est annoncé
  une fois (« Outils manquants : openpyxl, pandas… »), pas à chaque ouverture de la page.
- Les actions en liens sont des `<button>` (Tab, Entrée ou Espace), contour au focus ; ordre :
  interrupteur, liens dans l'ordre de lecture, bloc de commande, puis « Copier ».
- Le bloc de commande est un `<pre>` sélectionnable au clavier, nom « Commande à coller dans
  Terminal » ; « Copier » annonce « Commande copiée ».
- L'état ne repose jamais sur la seule couleur : icône et mot (« Prêts », « Outils manquants »).
- Carte « skill · xlsx » : nom accessible « Skill xlsx, terminé ».
- Ligne de la Discussion : `role="note"`, « Plus tard » la ferme ; jamais de focus volé.

## Textes (clés proposées, ADR-0014)

Glossaire (`docs/traduction.md`) : « skill » reste « skill » ; « Activer / Désactiver » = « Turn
on / Turn off », comme les serveurs MCP. La commande et la consigne de l'agent ne se traduisent
pas.

| Clé | Français | English |
|---|---|---|
| `settings.conversation.discussion` | Discussion | Chat |
| `settings.conversation.officeSkills.label` | Skills Office | Office skills |
| `….hint` | Pour que l’agent lise et produise des Word, Excel, PowerPoint et PDF propres : les skills publiés par Anthropic sous licence Apache 2.0. | So the agent reads and writes clean Word, Excel, PowerPoint and PDF files: the skills published by Anthropic under the Apache 2.0 license. |
| `….turnOn` (nom de l'interrupteur) | Activer les skills Office | Turn on Office skills |
| `….off` | Word, Excel, PowerPoint et PDF · posés dans chaque discussion ; leurs outils s’installent à part | Word, Excel, PowerPoint and PDF · added to each chat; their tools are installed separately |
| `….ready` | Prêts · Python {{version}} et bibliothèques trouvés | Ready · Python {{version}} and libraries found |
| `….missing` | Outils manquants : {{names}} | Missing tools: {{names}} |
| `….commandLabel` | Commande à coller dans Terminal | Command to paste in Terminal |
| `….copy` | Copier | Copy |
| `….copied` | Commande copiée : collez-la dans Terminal, puis vérifiez. | Command copied: paste it in Terminal, then check again. |
| `….check` | Vérifier | Check |
| `….noPython` | Le python3 du Terminal est absent ou plus ancien que 3.10 | Terminal’s python3 is missing or older than 3.10 |
| `….pythonOrg` | python.org | python.org |
| `….noLibreOffice` | Sans LibreOffice : ni aperçu PDF, ni recalcul des formules | Without LibreOffice: no PDF preview, no formula recalculation |
| `….noNode` | Sans Node : Word et PowerPoint neufs faits sans leur bibliothèque | Without Node: new Word and PowerPoint files are made without their library |
| `….why` | Pourquoi ? | Why? |
| `….sameName` | Un skill « {{name}} » existe déjà dans {{place}} : l’agent pourrait prendre le vôtre | A “{{name}}” skill already exists in {{place}}: the agent may use yours |
| `….turnedOff` | Plus posés dans les discussions · les outils restent dans {{path}} | No longer added to chats · the tools stay in {{path}} |
| `….reveal` | Afficher dans le Finder | Show in Finder |
| `….licenses` | Licences | Licenses |
| `….unsupported` | Pas encore disponible sur Linux et Windows | Not available on Linux and Windows yet |
| `discussion.officeTip.text` | Pour des documents Office plus propres, activez les skills Office. | For cleaner Office documents, turn on Office skills. |
| `discussion.officeTip.settings` | Réglages… | Settings… |
| `discussion.officeTip.later` | Plus tard | Not now |
| `thread.tool.skill` | skill · {{name}} | skill · {{name}} |

## Sécurité

- **Bobine ne télécharge rien et n'exécute aucun programme d'installation.** Le réseau, le proxy
  et les sources (PyPI, npm) sont ceux du terminal de l'utilisateur, qui lance la commande lui-même
  et voit ce qu'il colle.
- **Skills** : livrés dans l'app (commit `e4bb5d9…`, relus en revue à chaque montée de commit,
  empreintes dans l'app), recopiés dans `<dossier de la discussion>/.agents/skills/` ; un fichier
  changé par l'agent est remis à la session suivante. Ils ne font aucun appel réseau ni aucune
  installation (relevé 8).
- **Commande** : constante, sans valeur de l'utilisateur ; `--only-binary :all:` et
  `--ignore-scripts` : aucun code de paquet n'est exécuté à l'installation ; tout dans un dossier
  dédié, rien dans le Python du système, aucun `sudo`.
- **Vérification** : un seul lancement du Python dédié, isolé (`-I`), sans shell, délai borné,
  sortie lue comme données ; `find_spec` n'importe pas les paquets. `/usr/bin/python3` jamais
  appelé. Node et LibreOffice : existence de fichiers seulement.
- **Ce que l'agent peut lire ou écrire** : lire les outils (il les exécute) et les skills posés ;
  écrire seulement dans le dossier de la discussion (ADR-0048 : accordé d'office si demandé,
  refusé ailleurs). Bobine ne prétend pas borner ce qu'un agent fait sans demander (OpenCode) : il
  pourrait écrire dans `office-tools` ; la consigne le lui interdit. Dit tel quel dans l'aide.
- **Hors ligne** : rien ne change pour Bobine ; la commande échoue dans le terminal de
  l'utilisateur, qui le voit.
- **Jamais** : installer quoi que ce soit, toucher au Python de l'utilisateur, écrire dans
  `~/.agents`, `~/.claude`, `~/.bob` ou `~/.config/opencode`, lire le contenu d'un skill de
  l'utilisateur, supprimer `office-tools`.

## Critères d'acceptation

- [x] Réglages › Conversations › Discussion montre la ligne « Skills Office » dans chacun des états
      du tableau — **preuve** : `OfficeSkillsRow.test.tsx` (13 essais : désactivé, désactivé après
      usage, manquants + commande, copiée, copie refusée, Python introuvable, prêts, prêts sans
      Node ni LibreOffice et « Pourquoi ? », même nom, Linux/Windows, « Vérifier », annonce après
      un geste seulement) ; captures clair et sombre, et 800 px de fenêtre : e2e `skills-office`
      **à jouer sur GitHub** (non regardées par moi). Écarts : voir « Écarts à la maquette ».
- [x] Activé : une session de Discussion trouve les quatre skills dans `<dossier>/.agents/skills/`,
      identiques à la copie livrée (un fichier changé est remis) ; désactivé : ils sont retirés au
      lancement suivant de l'agent. Rien n'est posé dans l'espace Code — **preuve** :
      `place.test.ts` (13), `service.test.ts`, `manager-office-skills.test.ts` (agent factice
      réel : posés avant le lancement, espace Code intact, retrait après « Relancer »,
      interrupteur changé pendant qu'une discussion attend → relancée, son message a les skills).
- [x] La commande copiée est l'une des deux constantes de la fiche, octet pour octet —
      **preuve** : `shared.test.ts` lit le bloc de cette fiche et compare ; `OfficeSkillsRow.test.tsx`
      vérifie le texte copié ; e2e : presse-papiers relu par le main.
- [x] Vérification : outils présents, absents, partiels, Python dédié cassé (lien vers un Python
      disparu), délai dépassé → l'état juste ; aucun module importé ; `/usr/bin/python3` jamais
      lancé — **preuve** : `tools.test.ts` (Python factice : arguments `-I -S -c`, dossier
      courant, environnement réduit sans `PYTHONPATH` ni `HOME`, délai, sortie bornée ;
      candidats sans `/usr/bin/python3`, Python d'Apple écarté) ; « aucun module importé » :
      relevé à la main sur le venv de l'essai (Python 3.15.2, programme de `tools.ts` avec `-I
      -S` : tous trouvés, `sys.modules` sans aucun d'eux), pas d'essai automatique (aucun Python
      fiable en CI).
- [x] Outils trouvés : la consigne de la Discussion donne leur chemin absolu et garde « n'installe
      rien » ; `PATH` de l'agent de la Discussion (R5 : oui) — **preuve** : `service.test.ts`,
      `manager-office-skills.test.ts` (l'agent factice dit « consigne : oui ; PATH : oui »).
- [x] Un skill du même nom dans un emplacement global est signalé, jamais lu ni modifié —
      **preuve** : `tools.test.ts` (dossier illisible quand même signalé), `place.test.ts` (même
      nom dans le dossier de la discussion, fichier illisible : ni lu, ni modifié, ni retiré).
- [x] Le fil montre « skill · xlsx » quand l'agent ouvre un skill (R2) — **preuve** : trace
      réelle `opencode-2.3.0/skills-office-appel-skill.ndjson` rejouée (`opencode-skills.test.ts`),
      `ToolCall.skill.test.tsx`, e2e.
- [x] Les skills livrés figurent dans `THIRD-PARTY-NOTICES.md` — **preuve** : section « Office
      skills », vérifiée par `scripts/third-party-notices.test.ts` ; `pnpm third-party-notices
      --check` (après build) **non lancé par moi** : il tourne au début de `pnpm e2e`.
- [x] Testé contre l'agent factice, jamais contre un vrai modèle (scénario `skills-office`) ; faux
      `office-tools` dans les essais unitaires et l'e2e.
- [ ] Recette réelle (à la main) : OpenCode 2.3.0, modèle gratuit, commande collée sur un Mac avec
      un Python de python.org, les quatre tâches de l'essai ; PowerPoint et PDF selon l'essai à
      part ; Bob à la recette courte (R10).

## Écarts à la maquette

- **Aide de la ligne raccourcie** : la règle des aides de réglage (une phrase de 90 caractères au
  plus, fiche 133, `locales.test.ts`) refuse la phrase de la maquette (132 caractères). Texte :
  « Des documents Office propres : les skills publiés par Anthropic sous licence Apache 2.0. »
  (« Clean Office documents: the skills published by Anthropic under the Apache 2.0 license. ») ;
  Word, Excel, PowerPoint et PDF restent nommés dans la ligne d'état « Désactivé ».
- **« Pourquoi ? »** ouvre trois phrases sous la ligne (`aria-expanded`) ; la maquette ne dit pas
  ce qu'il montre : textes à relire (`whyNode`, `whyLibreOffice`).
- **« Licences »** ouvre le `LICENSE.txt` livré (Apache 2.0, identique pour les quatre skills) avec
  l'app du système ; **« Afficher dans le Finder »** n'apparaît que si le dossier des outils
  existe ; libellé repris de `workspaceMenu.revealFinder`.
- **Clé `toolCall.skill`** au lieu de `thread.tool.skill` (les textes des cartes sont sous
  `toolCall`) ; « skill · » en gris, le nom en clair, comme la maquette.
- **Copie refusée par le système** : un état de plus, « Copie impossible : sélectionnez la commande
  et copiez-la. » (non dessiné).
- **Python introuvable** (revue du testeur) : « Le python3 du Terminal est absent ou plus ancien
  que 3.10 » au lieu de « Python 3.10 ou plus introuvable sur ce Mac », et sous la commande une
  ligne « La commande utilise le python3 que trouve le Terminal. » (non dessinée).
- **Pendant la vérification**, rien n'est affiché sous l'aide (≈ 0,1 s) ; pas d'état « en cours ».
- **Ligatures** : le bloc de commande pose le réglage des ligatures du code (garde-fou de la fiche
  145), puis l'annule par `font-feature-settings` (`'liga' 0, 'calt' 0`) : jamais de ligature,
  même si l'utilisateur les a choisies pour le code. Les chemins en `code` de la ligne d'état
  suivent le réglage.
- **« Une seule fois »** : la ligne sous la saisie paraît au premier document Office joint (et la
  préférence `officeTipSeen` est posée tout de suite) ; elle reste tant que le document est joint,
  puis s'en va pour de bon (envoi, retrait, « Plus tard », « Réglages… »).

## Relevés

**Faits** : voir « Ce qui est déjà établi » (1 à 10).

**Relevés du lot 0** (2026-11-28, OpenCode 2.3.0, `opencode/big-pickle`, profil jetable : `HOME`
et `XDG_*` posés par Node dans l'environnement du seul processus `opencode acp`, dossier de
travail = faux dossier de discussion hors git ; client ACP `sonde-296.mts` dans
`~/Dev/bobine-oss-wt/essai-skills-office/sonde-296/`, sorties dans `sortie/`) :

- **R1** : `available_commands_update` annonce `init`, `review`, `goal`, `compact` seulement ; les
  skills posés ne sont **pas** des commandes « / » (trace `skills-office-commandes.ndjson`).
- **R2** : `tool_call` `{ title: "skill", kind: "other", status: "pending", rawInput: {} }`, puis
  `tool_call_update` `in_progress`, même titre, `rawInput: { "id": "xlsx" }` ; fin `completed`,
  contenu `<skill_content name="xlsx">…`, `rawOutput.metadata: { name, directory:
  "<dossier>/.agents/skills/xlsx", truncated }`. **Aucune demande d'autorisation.** Trace
  `skills-office-appel-skill.ndjson`, rejouée par `opencode-skills.test.ts`.
- **R3** : skills posés dans `.agents/skills` d'un dossier quelconque (pas un dépôt) **avant** le
  lancement : chargés. **R3b** : posés **après** le lancement (session ouverte), avant le premier
  message : **pas chargés** (`failed`, « Unable to load skill xlsx »). Conséquence codée : pose
  avant chaque lancement, et l'interrupteur relance les agents de discussion au repos
  (`office-skills/relaunch.ts`).
- **R4** : un `xlsx` dans `~/.agents/skills` (HOME jetable) et un dans le dossier : celui du
  **dossier** est ouvert (`directory` du résultat), une fois relevé. Bob : non relevé (R10). La
  ligne « même nom » garde « pourrait » (vrai pour Bob tant que R10 n'est pas fait).
- **R5** : un `PATH` posé dans l'environnement du processus d'OpenCode atteint ses commandes, dans
  l'ordre (`command -v python3` → le faux `python3` en tête ; `$SHELL` `/bin/zsh`, pas de
  `path_helper` vu) — HOME jetable sans fichiers du shell : un `~/.zshenv` de l'utilisateur
  pourrait encore réordonner (non relevé). Codé : `PATH` (et `NODE_PATH`) des outils prêts, pour
  l'agent de la Discussion seulement ; le chemin absolu reste dans la consigne.
- **R12** (schémas XSD) — **levé le 2026-11-29** (décision de Jérôme : livrés ; voir le journal).
  Relevé d'origine : aucun en-tête de licence ni de copyright dans les 39 fichiers de
  `scripts/office/schemas` (sauf `mce/mc.xsd`, « modified version » d'un fichier de docx4j, et
  `xml.xsd` du W3C) ; `THIRD_PARTY_NOTICES.md` du dépôt ne les cite pas ; le `LICENSE.txt` de
  chaque skill est l'Apache 2.0 générique. Statut **pas clair** : **non livrés**
  (`XSD_SCHEMAS_SHIPPED = false`, manifeste `excluded`). Coût mesuré : `validate.py` échoue sur
  chaque partie (« [Errno 2] No such file or directory: …/schemas/…xsd », code 1, sur un Word
  valide qui passe avec les schémas) ; la consigne prévient l'agent de ne pas s'y fier.
- **R16** : codé sans rien lancer — candidats `PATH`, `/opt/homebrew/bin`, `/usr/local/bin`,
  `/Library/Frameworks/Python.framework/Versions/*/bin` ; version lue dans le vrai chemin
  (`python3.13`, `Versions/3.12`) ; inconnue (relais `pyenv`) : la commande est montrée (elle
  s'arrête d'elle-même si Python est trop ancien) ; `/usr/bin/python3` et le Python d'Apple
  (`CommandLineTools`, `Xcode`) jamais retenus.
- **R11** : Python dédié dont le lien mène à un Python disparu : pas lancé (le fichier n'existe pas
  pour `existsSync`), état « manquants » (essai). Note : la commande constante ne répare pas un
  venv cassé (`venv` sans `--clear` garde le lien cassé) — à trancher.

**À relever** (aucun n'est supposé) :

- **R1** — Ce qu'OpenCode 2.3.0 annonce dans `available_commands_update` quand des skills sont
  posés (le menu « / » de Bobine n'en montre aucun).
- **R2** — L'appel « skill » d'OpenCode 2.3.0 par ACP : `title`, `kind`, `rawInput` (champ du nom).
- **R3** — Skills posés dans `<données>/discussions/<id>/.agents/skills/` : chargés par OpenCode ;
  par Bob, à quelle condition d'« approbation » du dossier en `bob acp`.
- **R4** — Même nom dans le dossier et dans `~/.agents/skills` (ou `~/.claude/skills`) : lequel
  l'emporte, chez OpenCode et chez Bob.
- **R5** — Un `PATH` posé dans l'environnement du processus de l'agent atteint-il ses commandes
  (shell d'OpenCode, `execute_command` de Bob) malgré `path_helper` ? Sinon : chemin absolu dans
  la consigne seulement.
- **R6** — La commande sur un Mac propre avec Python 3.10, 3.12 et 3.14 de python.org : durée,
  taille, versions choisies par `pip`, roues binaires disponibles pour toutes (`--only-binary`).
- **R7** — La commande derrière un proxy d'entreprise : messages de `pip` et `npm` (à expliquer
  dans l'aide, pas à corriger par Bobine).
- **R8** — PowerPoint et PDF avec leurs outils : l'essai à part du tech lead (qualité, et si
  `pptx` se passe de `react`, `react-icons`, `sharp`).
- **R9** — Créer un Word avec le skill `docx` **sans** Node : qualité comparée à l'essai avec Node.
- **R10** — Bob 2.x avec les skills posés : les prend-il plutôt qu'`office-insights` ?
  Autorisation « Using skill » à chaque fois dans une Discussion ? (Recette courte, en bobcoins.)
- **R11** — Le court programme de vérification (`-I`, `find_spec`) sur un environnement dédié
  dont le Python d'origine a été désinstallé : erreur propre, pas de blocage.
- **R12** — Statut de redistribution des schémas XSD (ISO/IEC 29500, ECMA-376) recopiés dans
  `scripts/office/schemas` des skills, livrés avec l'app.
- **R13** — `soffice.py` avec le LibreOffice de macOS mis à disposition de l'agent : rendu PDF et
  `recalc.py`. LibreOffice n'est pas sur la machine de l'essai.
- **R14** — Fichiers temporaires : un sous-dossier laissé par l'agent (`.recalc_tmp`) apparaît-il
  dans le panneau Documents ?
- **R15** — Linux et Windows : les deux commandes proposées, emplacements des skills ; tant que ce
  n'est pas fait, la ligne dit « Pas encore disponible ».
- **R16** — Trouver un `python3` ≥ 3.10 sans jamais lancer `/usr/bin/python3` : candidats
  (`PATH` du shell de connexion, `/opt/homebrew/bin`, `/usr/local/bin`,
  `/Library/Frameworks/Python.framework/Versions/*/bin`) et lecture de la version sans exécuter
  ce Python si possible.

## Risques

- **L'utilisateur non technique** n'ira souvent pas au bout de la commande (risque accepté par la
  décision 2) ; sans outils, les skills n'améliorent que la forme des Word.
- **Versions non figées** : une version future d'une bibliothèque peut casser un skill ; Bobine
  ne le verrait pas (elle vérifie la présence, pas le comportement).
- **Promesse** : « propres » se limite à ce qui est relevé (tableau Word valide, styles, classeur à
  formules, un seul modèle). PowerPoint et PDF : rien de promis avant l'essai (R8). Sans
  LibreOffice, ni recalcul ni aperçu : dit dans la ligne.
- **Agent qui écrit sans demander** : il peut modifier les skills posés (remis à chaque session)
  et lire hors du dossier (relevé) ; Bobine ne le borne pas, elle le dit.
- **Les skills disent « `pip install` si l'import échoue »** : en conflit avec la consigne, que
  l'agent a respectée ; à surveiller à la recette.
- **Copie par discussion** : ≈ 3,8 Mo par discussion pour les quatre skills, effacés avec elle.
- **« Recommencer à neuf »** efface aussi `office-tools` (macOS) : à dire dans sa confirmation.

## Plan (par lots, après validation de la maquette)

Estimation honnête : **2 à 3 jours de travail d'agent**, plus la recette réelle, en trois lots.

- **Lot 0 — relevés** (sans code d'app) : R1 à R5, R11, R16 ; R6 et R7 en essayant la commande ;
  R8 par l'essai du tech lead ; R10 à la recette Bob. ≈ ½ jour.
- **Lot 1 — main** : skills livrés (`electron-builder.yml`, ressources ; avis de licence de la
  fiche 217), pose et retrait dans `.agents/skills` au démarrage d'une session de Discussion
  (empreintes), vérification des outils (`src/main/office-skills/`), phrase de la consigne,
  `PATH` selon R5, canaux IPC typés ; tests unitaires ; scénario d'agent factice
  `skills-office`. Aucune dépendance npm. ≈ 1 jour.
- **Lot 2 — interface et clôture** : ligne de Réglages › Conversations (interrupteur, états,
  commande, accessibilité, recherche des réglages), ligne « une fois » de la Discussion, carte
  « skill · nom » (adaptateur du profil si R2 l'exige, repère dans `docs/agents.md`), clés fr/en,
  `docs/architecture.md`, `docs/acp.md`, aide, `CHANGELOG.md` et `CHANGELOG.en.md` ; e2e de la
  Discussion. ≈ 1 jour, plus la recette réelle.

## Hors périmètre

- l'espace Code ; d'autres skills que les quatre d'Anthropic ; un catalogue de skills ;
- installer ou télécharger quoi que ce soit (Python, bibliothèques, Node, LibreOffice) ;
- supprimer les outils installés par l'utilisateur ;
- un aperçu des documents produit par Bobine (le panneau Documents existe, fiche 224) ;
- toute notarisation ;
- Linux et Windows tant que R15 n'est pas fait (préversion).

## Journal

- **2026-11-28** — Première version : fiche, maquette, ADR-0079 « outils téléchargés par
  Bobine » (proposé). Aucun code.
- **2026-11-28** — Décisions de Jérôme : « Bobine vérifie, tu installes », dossier de chaque
  discussion, les quatre skills, Discussion seule, forme validée. Fiche, maquette et ADR-0079
  réécrits : interrupteur « Activer » à la place d'« Installer », commande constante à copier,
  vérification sans import ; états de téléchargement, d'échec, de mise à jour et d'installation
  incomplète retirés ; ADR-0079 recentré sur la livraison des skills et leur pose dans les
  discussions. Plan ramené à trois lots.
- **2026-11-28** — Lot 0, relevés sans fenêtre (client ACP `sonde-296.mts`, OpenCode 2.3.0,
  profil jetable, modèle gratuit) : R1, R2, R3, R3b, R4, R5 (voir « Relevés ») ; trois traces
  réelles nettoyées gardées dans `src/main/agent/__traces__/opencode-2.3.0/` et rejouées (la
  quatrième, R5, garde un chemin temporaire coupé en morceaux par le modèle : restée hors du
  dépôt, `sortie/` de la sonde). R12 lu dans les fichiers : statut pas clair, schémas non livrés,
  coût mesuré sur `validate.py`. Bob : rien d'essayé (R10).
- **2026-11-28** — Lot 1, main : skills livrés dans `vendor/office-skills/` (67 fichiers,
  identifiants git égaux à ceux du commit `e4bb5d9`, `vendor/office-skills.json` ; `-text` dans
  `.gitattributes`), ressource `office-skills` de l'app macOS (`electron-builder.yml`), section
  des avis de licence (`render.mts`, `notices.mts`, `THIRD-PARTY-NOTICES.md` régénéré depuis
  l'inventaire versionné) ; `main/office-skills/` (pose, vérification, service, canaux, relance à
  l'interrupteur) ; `beforeLaunch` de l'hôte (`launchInputs`) et phrase de la consigne ;
  préférences `officeSkills` et `officeTipSeen` ; capacité de plateforme `officeSkills` (macOS) ;
  profil : `skillCalls` (OpenCode et agent factice), `globalSkillDirs` (Bob, OpenCode, factice) ;
  canaux en lecture seule sûrs (fiche 196) ; scénario factice `skills-office`. Pour tenir les
  plafonds de lignes (fiche 089), sortis de leur fichier : la lecture du shell (`ShellEnvReader`,
  `shell-env.ts`, depuis `index.ts`), les marques des outils (`shared/tool-marks.ts`, depuis
  `transcript.ts`), l'appel de `ComposerBelow` (objet). Aucune dépendance ajoutée.
- **2026-11-28** — Lot 2, interface : ligne « Skills Office » (`OfficeSkillsRow.tsx`,
  `office-skills.css`), recherche des réglages, ligne « une fois » (`OfficeTip.tsx`, sous la
  saisie), carte « skill · xlsx » (`ToolCall.tsx`) ; clés fr et en ; e2e `skills-office` (neuve)
  et une étape de `parcours-reglages`. Écarts : voir « Écarts à la maquette ».
- **2026-11-28** — Mutations à la main (32, journal `296-code/mutations-journal.txt` du
  scratchpad de la session) : 31 tuées ; survit **M3** (contrôle du vrai chemin de
  `.agents/skills` retiré) : défense en profondeur, inatteignable sans course entre deux `lstat`
  (un lien posé à cet instant). M14 survivait (`node` sans `npm`) : essai ajouté, tuée.
- **Non vérifié** : aucune e2e lancée en local (règle du tech lead) : captures clair, sombre et
  fenêtre étroite à regarder sur GitHub ; `pnpm third-party-notices --check` contre un build ;
  l'app packagée (ressource `office-skills` présente et signée) ; Linux et Windows (préversion :
  « Pas encore disponible ») ; Bob (R10) ; la commande réelle (R6, R7) ; R8, R9, R13, R14, R15.
- **À trancher par Jérôme** : ~~R12~~ (schémas livrés, 2026-11-29) ; ~~ADR-0079~~ (accepté,
  2026-11-29) ; la commande ne répare pas un venv cassé (sans
  `--clear`) ; « Pourquoi ? » (textes) ; relance des agents de discussion au repos quand
  l'interrupteur change (R3b), codée ; **outils installés après coup** : « Vérifier » les montre
  prêts, mais une discussion dont l'agent tourne déjà ne reçoit leur chemin (consigne, `PATH`)
  qu'au prochain lancement de son agent (nouvelle discussion, « Relancer », réveil) — relancer
  aussi sur « Vérifier » quand les outils deviennent prêts ? Non codé.
- **2026-11-28** — Revue adverse du testeur (`40b69e68`), corrigée à la cause ; ses 13 essais
  gardés tels quels (`src/main/office-skills/revue-296.test.ts`, deux `!` remplacés sans rien
  affaiblir) :
  1. **Bloquant, vérification fausse sur Python 3.9 et 3.10** : sans `site`, `sysconfig` rendait
     les dossiers du Python d'origine. `CHECK_PROGRAM` prend maintenant le venv au-dessus de
     `sys.executable`, reconnu à son `pyvenv.cfg`, et ses chemins par
     `get_paths(scheme="posix_prefix", vars={base, platbase})` ; un « python » qui n'est pas un
     venv ne trouve rien. Prouvé sur cette machine avec Python 3.9.6 (outils d'Apple, lancé
     directement par l'essai, jamais `/usr/bin/python3`) et 3.15.2 (Homebrew) : modules trouvés,
     aucun importé, aucun `.pth` exécuté (paquets piégés). **Pas de 3.10 à 3.14 ici** : workflow
     `office-pythons.yml` (à la main, macOS, `setup-python` 3.10 à 3.14, à épingler par SHA).
  2. **Variables d'essai lues dans l'app packagée** : `BOBINE_OFFICE_MACHINE_PYTHON` et
     `BOBINE_OFFICE_LIBREOFFICE` ignorées quand `app.isPackaged`. Et tout chemin écrit dans la
     consigne passe par `agentPath` : absolu, sans caractère de contrôle ni accent grave, sinon
     rien n'est écrit (la phrase des outils disparaît si le chemin de Python est refusé).
  3. **Retrait trop large** : Bobine marque les dossiers qu'elle crée (`.bobine-office-created`
     dans `.agents` et `.agents/skills`) et ne retire que ceux-là, vides ; les dossiers de travail
     repris sont seulement ceux au nom exact de Bobine, et seulement là où elle a posé quelque
     chose. Jamais activés : ni écriture ni suppression.
  4. **Relance pendant qu'un message se prépare** : la relance s'en remet à
     `AgentHost.restartable` (prêt, rien en préparation ; depuis le 2026-11-29, fin de tour finie
     et file vide aussi). Essai : un
     `@terminal` lent garde le message en préparation pendant la bascule ; le message part, la
     relance suit la fin du tour.
  5. **Deux bascules rapides** : la relance rejoint le réglage. Le service retient, par dossier,
     le réglage de chaque lancement (`followsSetting`) ; à chaque changement du réglage et chaque
     fois qu'un agent de discussion redevient prêt, ceux qui ne le suivent pas sont relancés
     (une seule relance à la fois). Plus de dépendance à la seule bascule.
  6. **Délai non tenu** : un minuteur à part tue le Python dédié par `SIGKILL` au délai et rend
     « rien » ; une sortie arrivée après n'est jamais acceptée.
  7. **Textes** : « Pourquoi ? » de LibreOffice ne promet plus que ce qui est vrai (chemin donné
     quand les outils Python sont prêts). Python de la machine : Bobine regarde maintenant le
     `python3` que la commande utilisera, le premier du `PATH` du shell de connexion (jamais
     lancé ; celui d'Apple compte comme trop ancien) ; ligne « Le python3 du Terminal est absent
     ou plus ancien que 3.10 », et sous la commande « La commande utilise le python3 que trouve
     le Terminal. ». Limite : un Python installé pendant que Bobine tourne n'est vu qu'après
     « Relire le PATH » (Réglages › Agents) ou un relancement de Bobine.
  - **M3** : l'essai du testeur le tue (course simulée entre `lstat` et le vrai chemin) ; mon
    rapport disait le contraire. **Course restante** : après ce contrôle, les écritures passent
    par des chemins, pas par des descripteurs. Acceptable : la pose se fait juste avant le
    lancement de l'agent de la discussion, l'ancien processus arrêté ; Bobine elle-même n'écrit
    pas ailleurs en même temps. Restent un aparté de la même discussion lancé pendant que son
    agent travaille, et un agent qui écrit partout sans demander : au pire, des copies des
    fichiers publics des skills arrivent là où mène un lien posé à cet instant, sans rien écraser
    (`COPYFILE_EXCL`, dossier neuf) ; aucune suppression ne suit un lien (`rename` et `rmSync`
    agissent sur le lien lui-même).
  - Le dossier `.agents/skills` créé par Bobine porte un fichier caché de plus : OpenCode ne lit
    que les sous-dossiers à `SKILL.md` (R3 relevé sans ce fichier : à revoir à la recette).
  - Mutations après la revue (journal `296-code/mutations-journal.txt`) : 47, toutes tuées, dont
    les 15 nouvelles (programme sans base imposée, sans `pyvenv.cfg`, minuteur, variables dans
    l'app packagée, chemin piégé, dossiers de l'utilisateur, relance pendant une préparation,
    rattrapage, une relance à la fois, premier `python3` du `PATH`, note de la commande). Trois
    ont d'abord survécu parce qu'une autre défense les couvrait (variables et chemin piégé,
    marque et ménage, `pyvenv.cfg` sans paquets à côté) : chaque défense a maintenant son essai.
- **2026-11-28** — E2e `skills-office` rouge sur le Mac de GitHub (`40b69e68`, seul rouge de la
  passe française) : « délai dépassé » en attendant une autre conversation active. Cause, lue
  dans le code : la discussion en cours est un **brouillon vide** (le `.docx` joint n'a jamais été
  envoyé), et « Nouvelle discussion » rend ce même brouillon (`sameDraft`, fiche 224) ; l'app a
  raison, l'essai attendait un état qui ne vient pas. Corrigé dans l'essai : la même discussion
  est désactivée (attente réelle : `.agents` retiré de son dossier, capture « désactivé après
  usage »), puis réactivée outils prêts (attente : skills reposés, donc agent relancé), puis le
  message part ; consigne et `PATH` vérifiés sur cet agent relancé. Rien d'allongé.
- **2026-11-28** — GitHub sur `57fba1af` : vérification des outils **verte avec Python 3.10 à
  3.14** (workflow `office-pythons.yml`, `setup-python` épinglé `ece7cb0…` v6.3.0) : le bloquant
  de la revue est levé sur toutes les versions visées.
  - CI Windows : l'essai « dossier en lecture seule » supposait que `chmod 0o555` retire
    l'écriture ; pas sous Windows (ni pour root). Les essais de la revue qui supposent cette
    capacité ou la création de liens symboliques posent maintenant une précondition dite
    (`ctx.skip(…, « cas sans objet »)`), vérifiée sur place par une sonde ; sur macOS et Linux,
    ils tournent tels quels.
  - E2e `skills-office`, « la carte dit quel skill » : la carte est rangée dans un groupe d'outils
    replié (« 2 outils », `<details>` fermé) ; l'essai lisait son `innerText`, vide pour un
    contenu replié dans Chromium. La marque était bien posée (`tool-skill` trouvé). L'essai ouvre
    le groupe (clic sur son résumé, comme l'utilisateur) et lit le texte de la carte. Au passage :
    la ligne du groupe et l'indicateur de travail disaient « skill » pendant l'appel ; `toolText`
    dit maintenant « skill · xlsx » comme la carte.
- **2026-11-29** — GitHub sur `87da8c4b` : deux rouges, causes lues dans le code.
  - CI Windows, `service.test.ts` « LibreOffice dans un dossier piégé » : `toolsPaths` construit
    ses chemins par `path.join`, qui rend `\maison\office-tools\python\bin\python` sous Windows ;
    `agentPath` n'accepte que des chemins absolus POSIX et le refuse, d'où une consigne vide.
    Le code n'a pas tort : les skills Office n'existent que sur macOS (`officeSkills: mac`,
    `platform.ts`), `officeContext` n'est jamais appelé ailleurs. Les deux cas qui passent par
    `toolsPaths` sont sautés hors macOS/Linux (`MACOS_FEATURES`, raison en commentaire) ; le
    second (« dossier des outils piégé ») passait sous Windows par hasard (refusé pour ses `\`,
    pas pour son accent grave). Le cas `agentPath` sur des chaînes, valable partout, tourne
    partout. Relu : aucun autre essai de `office-skills/*.test.ts` non marqué ne dépend des
    séparateurs ou des droits Unix.
  - E2e `skills-office` (light), ouverture du groupe : tour fini, la carte du skill est dans le
    groupe replié (skill puis écriture : deux outils), et elle est elle-même un `<details>` fermé
    (`LazyDetails`, le skill rend un contenu) dont le `<summary>` porte `tool-skill`.
    `closest('details:not([open])')` rendait donc la carte, pas le groupe ; son résumé, dans le
    groupe fermé, n'est pas affiché, et l'appui, le relâché et le clic tombaient sur le fil.
    Échec déterministe, pas une carte qui bouge : rien à corriger dans le produit (l'utilisateur
    ouvre le groupe par sa ligne). Vérifié sans fenêtre sur les vrais composants (`ToolGroup` en
    jsdom, essai jetable) : l'ancien sélecteur rend le `details` de la carte, le nouveau le groupe.
    L'essai ouvre maintenant, par un vrai clic sur leur résumé, les `<details>` fermés qui
    contiennent la carte hors de leur résumé (le plus extérieur d'abord), puis attend que la carte
    soit visible (`checkVisibility()`).
  - Non prouvé tant que GitHub n'a pas tourné : la suite `skills-office` verte sur le Mac de
    GitHub (aucun e2e local, méthode « marché »), et `verify (Windows)` vert.
- **2026-11-29** — Revue du testeur : régression de la file d'attente, corrigée à la cause.
  - Défaut, prouvé par son essai rouge : un message mis en file pendant un tour ne partait plus si
    l'interrupteur avait basculé pendant ce tour. Le « prêt » de fin de tour est émis par
    `setStatus('ready')` dans `afterTurn`, **avant** le coût du tour, la réponse tardive et la
    file ; la relance (`relaunch.ts`) réagissait à ce « prêt », `host.idle` était vrai, et
    `restart` passait la file au nouvel hôte, où elle attend l'utilisateur (fiche 043) ; l'ancien
    hôte, arrêté en pleine fin de tour, ne vidait plus rien.
  - Correctif : l'hôte dit `restartable` (au repos, fin de tour finie, file et réponses tardives
    vides) ; `afterTurn` lève un drapeau `settling` du début à la fin, et, quand rien n'est parti,
    redit « prêt » (un instantané de plus) une fois fini. La relance lit `manager.restartable`
    juste avant `restart(id)` (plus de paramètre `onlyIfIdle`), et **avant** de compter une relance
    en cours : sinon le « prêt » redit, synchrone, trouvait une relance refusée encore comptée.
    Sans `finally` : une exception dans la fin de tour laisse le drapeau levé, ce qui bloque
    seulement la relance automatique (rien n'est perdu). Pour tenir sous 1050 lignes
    (`agent-host.ts`, fiche 089), la partie `info` de l'instantané passe dans `agent-info.ts`. Si la file part, la relance
    attend le « prêt » suivant. Rien de renvoyé à la main : la règle de la fiche 043 (« Relancer »
    à la main) est inchangée. Aucun `setImmediate` : l'ordre est tenu par le drapeau.
  - Essais (rouges en remettant l'ancienne garde, verts avec le correctif) : celui du testeur,
    repris dans `manager-office-skills.test.ts` (même aide `launch`, plutôt qu'une copie dans un
    second fichier), complété par la relance qui suit ; bascule au « prêt » même de la fin de tour,
    file vide (pas de relance pendant la fin de tour, relance juste après) ; côté hôte, réponse
    tardive donnée pendant que l'agent travaille : au « prêt » de fin de tour, pas relançable, et
    la réponse part. Côté `relaunch.ts` : pas au repos, rien de compté en cours.
  - Non prouvé : le coût du tour n'est essayé que par la garde (`cost.turnEnded` est dans la fin de
    tour protégée) ; sa relecture asynchrone, qui continue après la fin de tour, peut encore être
    coupée par la relance qui suit (comme par un « Relancer » à la main). Un message laissé en file
    après « Arrêter » (qui ne part pas seul) retient la relance jusqu'à ce qu'il parte ou soit
    retiré (le retrait redit l'état : relance alors). Aucun e2e local.
- **2026-11-29** — Réponses de Jérôme, ce soir :
  - **ADR-0079 accepté** (« Oui, accepté ») : statut passé à « accepté » dans l'ADR et dans
    l'index `docs/adr/README.md`.
  - **Relance des agents de discussion à la bascule de l'interrupteur : gardée** (« Oui,
    relancer ») ; telle que corrigée plus haut (jamais avant la fin de tour ni avec une file à
    envoyer).
  - **R12, schémas XSD : « Creuser la licence d'abord »** ; recherche menée à part. Rien ne change
    d'ici là : schémas non livrés (`XSD_SCHEMAS_SHIPPED = false`).
- **2026-11-29** — **Schémas XSD livrés** (décision de Jérôme : « dans la bêta.2 », selon le
  montage prouvé par le vérificateur ; R12 levé).
  - Dans `scripts/office/schemas/` de `docx`, `pptx` et `xlsx` (46 fichiers chacun) :
    les 26 XSD Transitional d'ECMA-376 5e éd. Partie 4 (déc. 2016) dans `ecma/transitional/` et
    les 4 OPC de la Partie 2 (déc. 2021) dans `ecma/fouth-edition/` (nom imposé par
    `validators/base.py`), **intacts octet pour octet** (CRLF compris), réextraits ici des zip
    officiels (`~/Development/bobine-recette/ecma-376/zip/`, empreintes des archives d'accord avec
    leur relevé au téléchargement) et confrontés un à un à la liste du vérificateur (90 sur 90) ;
    les 7 de `microsoft/` et `ISO-IEC29500-4_2016/xml.xsd` du commit des skills, téléchargés par
    l'API de GitHub et vérifiés par leur identifiant git ; huit points d'entrée écrits pour Bobine
    (`wml`, `pml`, `sml`, `dml-chart`, `dml-main`, `shared-commonSimpleTypes`,
    `shared-documentPropertiesExtended`, `shared-documentPropertiesCustom`) : import de `xml.xsd`
    et `xsd:include` du schéma Ecma de même nom, commentaire en anglais. Écartés : les copies ISO
    du commit et `mce/mc.xsd`. Même arbre que celui du vérificateur, aux commentaires près.
  - Manifestes : `vendor/office-skills.json` (fichiers du commit, dont les schémas Microsoft et
    `xml.xsd` ; `excluded` dit ce qui n'est pas repris) et `vendor/office-schemas.json` (sources
    Ecma, empreintes SHA-256, points d'entrée). Constante `XSD_SCHEMAS_SHIPPED` et avertissement
    de la consigne (« validate.py reports every part as an error ») retirés.
  - Avis (`pnpm build && pnpm third-party-notices`, puis `--check` vert) : section « XSD schemas »
    (Ecma © Ecma International, « distributed unmodified », fichiers et SHA-256 ; Microsoft, avis
    IPR des Open Specifications de [MS-DOCX] ; W3C, licence 2023 et sa courte mention) ; textes
    dans `scripts/third-party/texts/` (Ecma : texte de la Partie 3, page vii, tel qu'extrait du
    PDF ; Microsoft et W3C : pages officielles relevées le 2026-11-29).
  - Essais (`schemas.test.ts`) : empreinte officielle de chaque fichier Ecma, écrite dans l'essai
    en plus du manifeste ; les huit points d'entrée (rien d'autre qu'un import et une inclusion) ;
    chargement par lxml des 13 schémas de `SCHEMA_MAPPINGS`, sans réseau : 12 se chargent,
    `opc-coreProperties` demande Dublin Core en ligne (erreur citant `purl.org/dc/terms`, que le
    validateur ignore, comme chez Anthropic). Rouges vérifiés en retouchant une fin de ligne d'un
    fichier Ecma et un point d'entrée. Le chargement ne tourne qu'avec `BOBINE_XSD_PYTHON` (un
    Python avec lxml) : sauté ailleurs, dit ; joué ici avec le Python 3.15 de l'essai réel.
  - Non prouvé : la validation complète d'un document par `validate.py` avec cet arbre n'est pas
    rejouée ici (le vérificateur l'a faite sur le même arbre : « All validations PASSED ») ; aucun
    e2e local ; recette réelle avec un agent à faire.
- **2026-11-29** — **Remis sur la 1.3** : la branche partait par erreur de la 1.2.0. Fusion (pas
  de rebase, branche publiée) de `origin/1.3` (`60d9ca7c` : 1.3.0-beta.1, Figma 293, navigateur
  responsive 295, 299, 300). Conflits tranchés en gardant les deux côtés : marque du skill
  (`bobine/skill`) **et** marque des outils appelés (`bobine/calledTools`, 293) sur les cartes
  d'outil (`transcript.ts`, `profile-updates.ts` : le skill est marqué avant que la marque des
  outils appelés soit retirée puis posée ; titre de `ToolCall.tsx` : skill, sinon outils appelés,
  sinon `agentToolTitle` de la 1.3) ; les deux adaptateurs d'OpenCode dans les profils, Réglages ›
  Agents et la matrice de `docs/agents.md` ; index des ADR (0077 à 0080) et des fiches ; section
  des skills Office du CHANGELOG sous « Prochaine version » (pas dans 1.3.0-beta.1).
  `AppInfo`, `InstalledFonts` et `UiErrorReport` passent dans `shared/app-info.ts` (réexportés
  par `ipc.ts`, resté sous 800 lignes).
- **2026-11-29** — **Défauts de la chasse 1.3 corrigés** (essai rouge sur le code d'avant, vert
  après ; journaux dans le dossier du lot) :
  - *Régression, relance pendant un travail en arrière-plan* : basculer l'interrupteur relançait
    un agent dont un sous-agent d'OpenCode travaillait encore après le tour (fiche 255), et le
    tuait. `restartable` (`agent-host.ts`) exige maintenant qu'aucun travail ne suive le tour
    (`SubagentTracker.workingAfterTurn`, lu sur `BackgroundWork.active`) ; `relaunch.ts` écoute
    aussi `background-work` retombé (l'agent, resté « prêt », redevient relançable sans nouveau
    « prêt »). Essais : `agent-host-background-restart.test.ts` (séquence réelle OpenCode 2.3.0
    rejouée), `relaunch.test.ts`, et de bout en bout dans le gestionnaire
    (`manager-office-skills.test.ts` : « fond », « fond fini », puis seulement la relance).
    `mcpServers` d'`agent-host.ts` passe dans `appToolsServers` (`mcp/tools.ts`) pour rester sous
    le plafond de lignes.
  - *Perte de données, « Repartir » dans une Discussion* (défaut antérieur, fiches 023/224) :
    « Remettre les fichiers » remettait les documents de la discussion **d'origine** avant de les
    copier. La branche est maintenant ouverte d'abord (dossier et copie des documents), et la
    remise se fait dans sa copie, chemins reportés d'un dossier à l'autre (`openBranch`,
    `changesIn` de `branching.ts`) ; espace Code inchangé (même dossier). Essais :
    `manager-branch-discussion.test.ts` (originale intacte, avec ou sans remise, deux branches,
    conflit, message refusé sans rien créer), table de chemins de `changesIn`.
  - *Remise des fichiers* (`restore-files.ts`) : un tube, un périphérique ou un fichier à liens
    physiques multiples n'est plus lu ni écrit (« hors du dossier : pas touché ») ; un dossier à
    la place du fichier garde son comportement d'avant (essai de caractérisation).
  - *Sauvegarde du profil* (`backup.ts`) : les skills posés par Bobine (marqués), les dossiers de
    travail d'une pose et `.agents` / `.agents/skills` créés par Bobine sans rien d'autre ne sont
    plus copiés (`reposedByBobine` de `place.ts`) ; reposés au lancement. Ce que l'utilisateur
    met là reste sauvegardé (`backup-office-skills.test.ts`).
  - *Réglages* (`OfficeSkillsRow.tsx`) : une vérification plus ancienne qui répond tard est
    ignorée (numéro de demande).
  - *Astuce sous la saisie* : « installez les outils des skills Office » quand ils sont activés et
    que leurs outils manquent (`discussion.officeTip.textTools`), « activez… » sinon.
  - *« Licences »* : ouvre les avis livrés avec l'app (`THIRD-PARTY-NOTICES.md`, dans
    `Resources/licenses` de l'app packagée), qui portent la licence des skills et les mentions
    Ecma, Microsoft et W3C des schémas ; à défaut (absents, aucune app pour les ouvrir), le texte
    Apache 2.0 comme avant. Fichier unique et déjà vérifié par `--check` : pas de second avis à
    tenir à jour.
  - *Recommencer à neuf* : la confirmation dit que les outils installés (`office-tools`) partent
    aussi quand ils sont dans le dossier de données (même dossier, comparé par inode : volume
    insensible à la casse ; ni lien, ni homonyme) — `holdsOfficeTools` de `reset.ts`.
  - Non prouvé : aucun e2e local (méthode « marché ») ; ouverture réelle de
    `THIRD-PARTY-NOTICES.md` par macOS (une app pour le `.md`) non essayée, le repli est testé.

### 2026-11-30 — revue d'intégration (A1)

- **Défaut corrigé** : interrupteur des skills basculé pendant la préparation d'un message qui est
  refusé (fichier absent) : la relance n'avait jamais lieu (`relaunch.ts` attend un « prêt » ou un
  travail d'arrière-plan retombé ; un refus ne changeait pas le statut), et le message suivant
  partait contre le réglage. L'hôte redit désormais « prêt » après un refus quand il est au repos
  et relançable (`agent-host.ts`, comme le « prêt » redit de fin de tour) ; pas pour un lot de la
  file refusé (remis en file, il attend), ni quand une file laissée par un arrêt attend.
- **Essais** : `manager-office-skills.test.ts` (preuve rouge → verte : relance aussitôt, le message
  suivant a les skills ; message refusé sans bascule : aucune relance) ; `agent-host-queue.test.ts`
  (un « prêt » de plus après un refus au repos ; aucun avec une file laissée par un arrêt).

