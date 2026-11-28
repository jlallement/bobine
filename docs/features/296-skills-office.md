# 296 — Skills Office : des Word, Excel, PowerPoint et PDF propres dans une Discussion

- **Statut** : spec (2026-11-28) ; décisions de Jérôme du 2026-11-28 prises en compte (forme
  validée, « Bobine vérifie, tu installes », skills dans le dossier de chaque discussion, les
  quatre skills, Discussion seule) ; maquette révisée à revoir ; ADR-0079 proposé ; aucun code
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
| **Python absent ou trop ancien** | allumé | ⚠ Python 3.10 ou plus introuvable sur ce Mac · *python.org* · *Vérifier* | Rien : la commande ne servirait à rien sans Python ; le lien ouvre la page de téléchargement de python.org dans le navigateur |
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
| `….noPython` | Python 3.10 ou plus introuvable sur ce Mac | Python 3.10 or newer not found on this Mac |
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

- [ ] Réglages › Conversations › Discussion montre la ligne « Skills Office » dans chacun des états
      du tableau, au gabarit de la maquette validée (clair, sombre, 736 px).
- [ ] Activé : une session de Discussion trouve les quatre skills dans `<dossier>/.agents/skills/`,
      identiques à la copie livrée (un fichier changé est remis) ; désactivé : ils sont retirés à
      la session suivante. Rien n'est posé dans l'espace Code.
- [ ] La commande copiée est l'une des deux constantes de la fiche, octet pour octet (test).
- [ ] Vérification : outils présents, absents, partiels, Python dédié cassé (lien vers un Python
      disparu), délai dépassé → l'état juste ; aucun module importé ; `/usr/bin/python3` jamais
      lancé (test).
- [ ] Outils trouvés : la consigne de la Discussion donne leur chemin absolu et garde « n'installe
      rien » ; `PATH` de l'agent de la Discussion seulement si R5 le permet.
- [ ] Un skill du même nom dans un emplacement global est signalé, jamais lu ni modifié.
- [ ] Le fil montre « skill · xlsx » quand l'agent ouvre un skill (selon R2).
- [ ] Les skills livrés figurent dans `THIRD-PARTY-NOTICES.md` et les licences livrées (fiche
      217) ; `pnpm third-party-notices --check` vert.
- [ ] Testé contre l'agent factice, jamais contre un vrai modèle : faux dossier `office-tools`
      (faux `python` qui répond la sortie attendue, ou rien) ; scénario d'agent factice
      `skills-office` (lit `.agents/skills/xlsx/SKILL.md`, appel « skill » avec le nom dans son
      entrée, écrit un `.xlsx`) : carte « skill · xlsx » puis carte du document.
- [ ] Recette réelle (à la main) : OpenCode 2.3.0, modèle gratuit, commande collée sur un Mac avec
      un Python de python.org, les quatre tâches de l'essai ; PowerPoint et PDF selon l'essai à
      part ; Bob à la recette courte (R10).

## Relevés

**Faits** : voir « Ce qui est déjà établi » (1 à 10).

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
