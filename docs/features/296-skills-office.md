# 296 — Skills Office : des Word, Excel, PowerPoint et PDF propres dans une Discussion

- **Statut** : spec (2026-11-28) ; maquette à valider par Jérôme ; décisions D1 à D9 à trancher ;
  ADR-0079 proposé ; aucun code
- **Dépend de** : 224 et 230 (espace Discussion, ADR-0048), 217 (avis de licence des composants
  livrés), 017 (menu « / »), 275 (réglages réseau, proxy), 126 (confirmation dans la ligne)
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
  `sorties/`, `rendus/`)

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

Bobine doit donc proposer, en un geste et sans rien promettre de plus que ce qui est relevé :
« installer les outils Office », pour que l'agent d'une Discussion lise et produise des documents
propres.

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

## Ce que voit l'utilisateur (proposition, voir la maquette)

**Réglages › Conversations**, nouvelle partie **« Discussion »** (maquette, planches 1 à 11) :
une carte, une ligne « Outils pour les documents Office », une phrase d'aide, un bouton à droite,
et **une ligne d'état** sous l'aide, au gabarit de la fiche 293 (icône + texte court, actions en
liens séparées par « · », détail en info-bulle).

Pourquoi là : c'est le seul endroit des Réglages qui parle des conversations ; Réglages › Agents
est par agent (ce serait propre à un agent) ; Réglages › Commandes ne liste que les commandes
« / » de l'utilisateur. Une page « Discussion » à part pour une seule ligne serait trop.

| État | Bouton à droite | Ligne d'état | Ce que fait Bobine |
|---|---|---|---|
| **Pas installé** | **Installer** (bouton plein) | ⓘ Word et Excel · ≈ 250 Mo sur ce Mac · téléchargés depuis GitHub et PyPI | Rien de lancé |
| **Installation en cours** | — | ◌ Téléchargement · 38 % · 96 sur 250 Mo · *Annuler* (puis « Vérification… », « Installation… ») | Télécharge, vérifie chaque empreinte, installe ; un seul à la fois |
| **Installé** | — | ✓ Installé · Word, Excel · *Licences* · *Désinstaller* (info-bulle : date et commit des skills, version de Python, emplacement) | Pose les skills dans chaque nouvelle session de Discussion |
| **Installé, LibreOffice absent** | — | 2ᵉ ligne : ⓘ Sans LibreOffice : ni aperçu PDF, ni recalcul des formules · *Pourquoi ?* | Rien ; vérifié au lancement des réglages |
| **Installé, LibreOffice trouvé** | — | 2ᵉ ligne : ✓ LibreOffice trouvé : aperçus et recalcul possibles | Dit à l'agent où il est (D3) |
| **Skill du même nom** | — | 2ᵉ ligne : ⚠ Un skill « xlsx » existe déjà dans `~/.agents/skills` : l'agent pourrait prendre le vôtre | Existence seulement (aucune lecture du contenu) ; règle de priorité : R4 |
| **Outil manquant** (installation abîmée) | — | ⚠ Installation incomplète (Python introuvable) · *Réparer* · *Désinstaller* | Contrôle léger au démarrage d'une session ; « Réparer » = réinstaller |
| **Échec** | **Réessayer** | ✕ Pas de réseau · *Réglages réseau* — autres raisons : « Fichier inattendu (empreinte différente) », « Place insuffisante (250 Mo) », « Le proxy a refusé la connexion », « Installation interrompue » | Rien de gardé : fichiers partiels supprimés |
| **Mise à jour disponible** (après une nouvelle version de Bobine) | **Mettre à jour** | ✓ Installé · Mise à jour (≈ 40 Mo) · *Désinstaller* | Manifeste de l'app plus récent que l'installation ; jamais de mise à jour seule |
| **Désinstaller** (confirmation dans la ligne, fiche 126) | — | Supprimer les outils Office (250 Mo) ? Les discussions et leurs documents restent. **Supprimer** · *Annuler* | Supprime `<données>/outils/office/` ; les skills déjà posés dans les discussions sont retirés à leur prochaine session |
| **Pas sur cette plateforme** (Linux, Windows en préversion) | — | ⓘ Pas encore disponible sur Linux et Windows | Rien |

**Dans une Discussion** (planches 12 à 14) :

- la carte de l'outil dit **quel skill** : « skill · xlsx » (au lieu de « skill »), comme
  « figma · whoami » de la fiche 293 ; Bob, qui titre déjà « Using skill xlsx », ne change pas ;
- les commandes de l'agent restent des cartes ordinaires ;
- le document produit arrive dans la carte « Documents créés ou modifiés » qui existe déjà (fiche
  224) : rien de nouveau ;
- **une seule fois**, quand un document Office est joint et que les outils ne sont pas installés :
  une ligne sous la saisie, « Pour des Word et Excel plus propres, installez les outils Office.
  *Installer…* · *Plus tard* » (D8). « Installer… » ouvre Réglages › Conversations sur la ligne.

Clavier et lecteur d'écran : voir « Accessibilité ».

## Décisions à faire trancher par Jérôme

Chaque option : impact, risque, gain. La recommandation est la première.

### D1 — Où vivent les skills

- **A. Dans le dossier de chaque discussion, `.agents/skills/` (recommandé).** Bobine y recopie,
  au démarrage de chaque session de Discussion, les skills de sa copie de référence, et remet un
  fichier changé (empreintes). *Impact* : seul l'agent lancé par Bobine dans une Discussion les
  voit ; rien dans le dossier personnel ; emplacement documenté pour les deux agents (`docs/acp.md`).
  *Risque* : Bob ne lit le dossier que s'il est approuvé (R3) ; l'agent peut modifier ces fichiers
  (écritures accordées dans le dossier), d'où la remise à chaque session ; ≈ 2,4 Mo par discussion
  pour `docx` + `xlsx` (≈ 3,8 Mo pour les quatre), effacés avec la discussion ; un dossier caché
  (`.agents`) n'est pas un document (fiche 230 : premier niveau, fichiers ordinaires) mais à
  vérifier dans le panneau Documents. *Gain* : générique, isolé, réversible, sans conflit avec les
  autres outils de l'utilisateur.
- **B. Dans le dossier personnel partagé, `~/.agents/skills`.** *Impact* : un seul exemplaire, vu
  par OpenCode, Bob, et d'autres applications de l'utilisateur. *Risque* : Bobine écrit dans le
  dossier personnel de l'utilisateur et change le comportement d'autres outils, hors de Bobine,
  y compris dans l'espace Code ; écrase ou masque un skill du même nom ; la désinstallation doit
  savoir ce qui est à elle. *Gain* : le plus simple à faire, et vaut aussi dans Code.
- **C. Un dossier propre à Bobine passé par l'environnement de l'agent.** OpenCode : seule
  variable relevée, `XDG_CONFIG_HOME`, qui déplacerait **toute** sa configuration (comptes,
  serveurs MCP) ; une autre variable reste à trouver dans sa documentation publique (R3) ; Bob :
  rien de documenté. *Risque* : propre à un agent (ADR-0011), et rien pour Bob. *Gain* : un seul
  exemplaire, invisible ailleurs.

**Un skill du même nom existe déjà** (`~/.agents/skills/xlsx`, `~/.claude/skills/xlsx`,
`~/.bob/skills/xlsx`…) : Bobine ne le touche jamais. Elle regarde seulement s'il existe (pas de
lecture du contenu) et le dit dans la ligne d'état. Qui l'emporte, dossier ou global, et pour quel
agent : R4 ; la phrase affichée sera ajustée au relevé (« pourrait » tant qu'il n'est pas fait).
Renommer les skills de Bobine (`bobine-xlsx`) est écarté : il faudrait modifier les fichiers
(Apache 2.0 l'autorise avec mention), et la consigne du skill se réfère à son nom.

### D2 — Les outils (≈ 250 Mo)

- **A. Bobine télécharge un Python autonome figé et les bibliothèques figées, à la demande
  (recommandé).** Python : archive « install_only » du projet public
  `astral-sh/python-build-standalone` (versions publiées sur GitHub, empreintes SHA-256 publiées) ;
  bibliothèques : roues binaires de PyPI (`files.pythonhosted.org`). Toutes les adresses et
  empreintes sont **écrites dans Bobine** (manifeste versionné, relu en revue). Tout est téléchargé
  par le main avec `net.fetch` (proxy et certificats du système, comme l'avis de nouvelle version),
  vérifié, puis installé **hors ligne** (`pip install --no-index --require-hashes --only-binary
  :all:` depuis les roues déjà vérifiées) dans `<données>/outils/office/`. *Impact* : rien
  n'est exigé sur la machine, rien n'est écrit ailleurs, aucun droit d'administrateur.
  *Risque* : Bobine devient responsable de versions tierces (mises à jour de sécurité de Python et
  des bibliothèques à suivre à chaque version de Bobine) ; dépendance à GitHub et PyPI au moment de
  l'installation ; exécution d'un Python non notarisé par Apple sur un Mac (R11) ; tailles à
  relever (R6). *Gain* : une installation qui marche chez tout le monde, vérifiable octet par
  octet, désinstallable d'un geste.
- **B. Même chose par `uv`** (outil d'Astral, licences MIT/Apache) : Bobine télécharge le binaire
  `uv` (GitHub, empreinte figée), qui télécharge à son tour Python et les roues. *Risque* : un
  programme de plus, qui fait son propre réseau (proxy et certificats à régler à part :
  `UV_NATIVE_TLS`, variables de proxy) ; deux chemins réseau au lieu d'un. *Gain* : résolution et
  installation rapides, vérification des empreintes intégrée.
- **C. Exiger un Python ≥ 3.10 sur la machine** (celui de macOS est 3.9, trop ancien : relevé),
  puis environnement isolé et roues de PyPI. *Risque* : la plupart des utilisateurs visés n'en ont
  pas ; versions de Python différentes chez chacun, roues à choisir à chaque fois. *Gain* : rien de
  Python à télécharger.
- **D. Seulement vérifier et signaler** ce qui manque, avec une commande à copier. *Risque* : le
  public de la Discussion (fiche 224, moins technique) n'ira pas au bout. *Gain* : aucun code de
  téléchargement ; rien dont Bobine soit responsable.

Dans tous les cas : **versions figées et empreintes** dans le manifeste de l'app ; **mise à jour**
seulement avec une nouvelle version de Bobine (pas de serveur à interroger) ; **désinstallation**
= suppression du dossier, rien d'autre sur la machine ; `pip` retiré de l'installation une fois
finie et dossier mis en lecture seule (l'agent ne peut pas y ajouter de paquet).

**Node** (créer un Word, `pptx`) : au lot 1, **celui de la machine s'il est là** (détecté comme
LibreOffice, version ≥ 16 ; bibliothèques npm `docx` téléchargées et vérifiées comme les roues,
installées sans scripts) ; sans Node, l'agent retouche les Word en Python et crée les nouveaux à
sa façon (qualité à relever, R9). Télécharger un Node figé (nodejs.org, empreintes publiées, ≈ 50 Mo
compressé) n'est proposé que si R9 le justifie.

### D3 — LibreOffice

- **A. Détecté s'il est là, jamais installé (recommandé).** Bobine cherche
  `/Applications/LibreOffice.app/Contents/MacOS/soffice` (et `soffice` sur le `PATH`), le dit
  dans la ligne d'état, et le met à disposition de l'agent de la Discussion (`PATH`, et chemin
  dans la consigne). *Risque* : comportement de `soffice.py` avec le LibreOffice de macOS non
  relevé (R13). *Gain* : aperçus et recalcul quand c'est possible, sans rien installer.
- **B. Ignoré.** *Risque* : l'agent le cherche quand même (relevé : `ls /Applications`).
  *Gain* : rien à faire.
- **C. Proposé** : la ligne « Sans LibreOffice » ajoute un lien vers libreoffice.org. *Risque* :
  ≈ 300 Mo d'une application à part, à la charge de l'utilisateur ; pas d'usine à gaz.
  *Gain* : aperçus PDF et formules recalculées pour qui le veut.

Installer LibreOffice en silence est exclu.

### D4 — Livrer les skills avec l'app ou les télécharger

- **A. Livrés avec l'app, au commit figé (recommandé).** ≈ 2,4 Mo (`docx` + `xlsx`) ou 3,8 Mo
  (les quatre) dans `Contents/Resources/skills/office/`, avec leurs `LICENSE.txt` ; ajoutés au
  générateur de la fiche 217 (comme AXe et la police : nom, version = commit, licence Apache 2.0,
  texte, provenance), et listés dans l'info-bulle « Licences » de la ligne. *Impact* : les skills
  changent avec les versions de Bobine (relus à chaque montée de commit). *Risque* : Bobine
  redistribue ces fichiers : Apache 2.0 le permet avec le texte de la licence ; statut des schémas
  XSD (ISO/ECMA) à relire (R12). *Gain* : une source réseau de moins (GitHub reste pour Python),
  rien à vérifier en ligne, contenu relu en revue.
- **B. Téléchargés au premier usage** (archive du commit figé, empreinte figée). *Impact* : Bobine
  ne redistribue rien des skills ; l'avis de licence s'affiche quand même. *Risque* : archive de
  tout le dépôt (taille à relever) ou des centaines de fichiers à vérifier un par un ; une source
  de plus qui peut changer ou tomber. *Gain* : application plus légère de quelques Mo.

### D5 — Périmètre

- **A. `docx` et `xlsx` d'abord, espace Discussion seul (recommandé).** Ce sont les deux skills
  essayés en réel ; Python seul pour tout sauf la création d'un Word (Node, D2). *Gain* : le plus
  petit lot qui tienne ce qui a été relevé.
- **B. Les quatre** : `pdf` (Python seul, pas encore essayé) et `pptx` (Node, `react`, `sharp`
  natif : plus lourd et pas essayé). *Risque* : promettre ce qui n'est pas relevé.
- **C. Aussi l'espace Code.** *Risque* : il faudrait écrire dans le dossier du projet de
  l'utilisateur (ou dans son dossier personnel, D1-B) ; l'utilisateur de Code sait déjà poser un
  skill lui-même. *Gain* : un seul geste pour tous.

`pdf` peut suivre dans un lot à part dès qu'un essai réel l'a relevé.

### D6 — La consigne « n'installe rien » des Discussions

- **A. Elle reste (recommandé)**, complétée d'une phrase : les outils Office sont fournis par
  Bobine (chemin du Python, de LibreOffice s'il est là), à utiliser tels quels. *Gain* : la règle
  relevée comme respectée ne change pas ; l'agent sait où sont les outils.
- **B. Elle est levée pour les bibliothèques Office.** *Risque* : l'agent installerait dans le
  Python de l'utilisateur ou dans son dossier personnel. Écarté.

« Pas même un fichier temporaire » : garder la phrase (recommandé) et accepter qu'un sous-dossier
temporaire de l'agent apparaisse dans le dossier de la discussion (relevé : `.recalc_tmp`), ou
donner à l'agent un `TMPDIR` dans les données de Bobine, hors du dossier (R14 : effet réel).

### D7 — Affichage dans le fil et menu « / »

- **A. « skill · xlsx » sur la carte (recommandé)**, le nom lu dans l'entrée de l'appel. Lire un
  champ de l'entrée d'un outil est propre à l'agent : déclaré dans son profil (adaptateur, comme
  `diffSource`), repère dans `docs/agents.md`. Bob titre déjà « Using skill xlsx » : rien à faire.
- **B. Ne rien changer** (« skill » seul) : l'utilisateur ne sait pas ce que l'agent a ouvert.

Menu « / » : rien tant que R1 n'a pas dit ce qu'OpenCode 2.3.0 annonce réellement. Si OpenCode
n'annonce pas ses skills par ACP, Bobine ne les inventera pas (ce serait propre à un agent sans
contrat).

### D8 — Faire connaître la fonction dans la Discussion

- **A. Une ligne, une fois (recommandé)**, sous la saisie, quand un `.docx`, `.xlsx`, `.pptx` ou
  `.pdf` est joint et que les outils ne sont pas installés ; « Plus tard » la fait disparaître
  pour de bon. *Gain* : le public de la Discussion découvre la fonction au bon moment.
- **B. Rien hors des Réglages.** *Risque* : personne ne la trouve.
- **C. Une ligne à chaque document Office.** *Risque* : insistant.

### D9 — Pour quels agents

- **A. Tous, sans distinction (recommandé)** : les skills sont posés pour l'agent de la Discussion
  quel qu'il soit. Bob a `office-insights` ; ce qu'il fait des skills posés (s'il les prend, et
  s'il demande une autorisation « Using skill » à chaque fois) se relève à la recette (R10). Si
  c'est gênant, D9-B.
- **B. Seulement pour les agents dont le profil le déclare** (repère `office-skills`, listé dans
  Réglages › Agents, ADR-0011). *Risque* : propre à un agent sans relevé qui le justifie.

## Sécurité

**D'où vient chaque octet** (D2-A, D4-A) :

| Quoi | Source | Vérification |
|---|---|---|
| Skills `docx`, `xlsx` | livrés dans l'app (commit `e4bb5d9…` du dépôt `anthropics/skills`) | relus en revue à chaque montée de commit ; empreintes dans le manifeste, revérifiées à chaque pose |
| Python autonome | `github.com/astral-sh/python-build-standalone/releases/download/<version>/…` | SHA-256 écrite dans Bobine, comparée **avant** toute extraction |
| Roues Python | `files.pythonhosted.org` (adresses exactes) | SHA-256 dans Bobine ; `pip --require-hashes --no-index` les revérifie |
| Bibliothèques npm (si Node présent) | `registry.npmjs.org` (archives exactes) | `integrity` SHA-512 dans Bobine ; extraites sans scripts d'installation |

Aucune adresse ne vient d'un fichier téléchargé, d'une réponse de serveur ou de l'agent. Une
redirection n'est suivie que vers un hôte de la liste (GitHub sert ses fichiers depuis
`objects.githubusercontent.com` : liste exacte à relever, R6). Une empreinte différente : fichier
supprimé, installation arrêtée, raison dite (« Fichier inattendu »).

**Extraction** : refus de tout chemin absolu, de `..`, et de tout lien qui sort du dossier
d'installation ; pas d'exécution pendant l'extraction ; écriture dans un dossier temporaire de
`<données>/outils/`, renommé seulement quand tout est vérifié (pas d'installation à moitié faite).

**Ce qui s'exécute, avec quels droits** : pendant l'installation, `python -m pip` hors ligne, lancé
par le main, avec les droits de l'utilisateur, sans `sudo`, sans réseau (`--no-index`) ; ensuite
rien, sauf ce que l'agent lance lui-même dans une Discussion (ses commandes, déjà soumises aux
règles de la fiche 224). Rien n'est ajouté au `PATH` de l'utilisateur ni à ses fichiers de shell :
seul l'agent d'une Discussion reçoit le chemin.

**Ce que l'agent peut lire ou écrire** : lire les outils (il les exécute) et les skills posés
dans le dossier de la discussion ; écrire seulement dans ce dossier (ADR-0048 : accordé d'office
si demandé, refusé ailleurs). Le dossier des outils est en lecture seule et sans `pip` : un agent
qui écrit sans demander (OpenCode) ne peut pas y installer de paquet sans d'abord changer les
droits, ce que la consigne lui interdit. Bobine ne prétend pas borner ce qu'un agent fait sans
demander (ADR-0048) : dit tel quel dans l'aide. Les skills posés sont remis à chaque session
(empreintes) : une modification par l'agent ne survit pas.

**Hors ligne** : l'installation échoue proprement (« Pas de réseau »), rien de gardé ; une fois
installés, les outils marchent sans réseau (rien ne se télécharge à l'usage).

**Proxy d'entreprise** : `net.fetch` suit le proxy et les certificats du système (Chromium), comme
l'avis de nouvelle version ; `pip` ne fait aucun réseau. Proxy avec authentification ou certificat
d'inspection TLS : comportement à relever (R8) ; un refus est dit (« Le proxy a refusé la
connexion · Réglages réseau »).

**Ce qui n'est jamais fait** : installer LibreOffice ou Node, toucher au Python de l'utilisateur,
écrire dans `~/.agents`, `~/.claude`, `~/.bob` ou `~/.config/opencode`, lire le contenu d'un skill
de l'utilisateur, télécharger quoi que ce soit sans le geste « Installer » ou « Mettre à jour ».

## Accessibilité

- La ligne d'état est une région `aria-live="polite"` : « Téléchargement, 38 % » est annoncé par
  paliers de 10 %, pas à chaque octet ; la fin (« Installé », « Échec : pas de réseau ») est
  annoncée une fois.
- Les actions en liens sont des `<button>` (Tab, Entrée ou Espace), contour au focus ; ordre de
  tabulation : bouton plein, puis liens de la ligne dans l'ordre de lecture.
- L'état ne repose jamais sur la seule couleur : icône et mot (« Installé », « Échec »).
- Barre de progression : `role="progressbar"` avec `aria-valuenow`, libellé « Téléchargement des
  outils Office ».
- Confirmation de désinstallation : le focus va sur « Annuler » ; Échap annule (fiche 126).
- Carte « skill · xlsx » : nom accessible « Skill xlsx, terminé ».
- Ligne de la Discussion : `role="note"`, Échap ou « Plus tard » la ferme ; jamais de focus volé.

## Textes (clés proposées, ADR-0014)

Glossaire (`docs/traduction.md`) : « skill » reste « skill » en français comme en anglais (déjà
employé : `usage….skill` « Skills ») ; ligne à ajouter au glossaire avec la fiche.

| Clé | Français | English |
|---|---|---|
| `settings.conversation.discussion` | Discussion | Chat |
| `settings.conversation.officeTools.label` | Outils pour les documents Office | Tools for Office documents |
| `settings.conversation.officeTools.hint` | Pour que l’agent lise et produise des Word et Excel propres : les skills publiés par Anthropic sous licence Apache 2.0, et les bibliothèques Python qu’ils utilisent. | So the agent reads and writes clean Word and Excel files: the skills published by Anthropic under the Apache 2.0 license, and the Python libraries they use. |
| `….install` | Installer | Install |
| `….notInstalled` | Word et Excel · ≈ {{size}} sur ce Mac · téléchargés depuis GitHub et PyPI | Word and Excel · about {{size}} on this Mac · downloaded from GitHub and PyPI |
| `….downloading` | Téléchargement · {{percent}} % · {{done}} sur {{total}} | Downloading · {{percent}}% · {{done}} of {{total}} |
| `….verifying` | Vérification… | Verifying… |
| `….installing` | Installation… | Installing… |
| `….cancel` | Annuler | Cancel |
| `….installed` | Installé · {{skills}} | Installed · {{skills}} |
| `….uninstall` | Désinstaller | Uninstall |
| `….uninstallConfirm` | Supprimer les outils Office ({{size}}) ? Les discussions et leurs documents restent. | Remove the Office tools ({{size}})? Chats and their documents stay. |
| `….remove` | Supprimer | Remove |
| `….libreOfficeMissing` | Sans LibreOffice : ni aperçu PDF, ni recalcul des formules | Without LibreOffice: no PDF preview, no formula recalculation |
| `….libreOfficeFound` | LibreOffice trouvé : aperçus et recalcul possibles | LibreOffice found: previews and recalculation available |
| `….why` | Pourquoi ? | Why? |
| `….sameName` | Un skill « {{name}} » existe déjà dans {{place}} : l’agent pourrait prendre le vôtre | A “{{name}}” skill already exists in {{place}}: the agent may use yours |
| `….broken` | Installation incomplète ({{reason}}) | Incomplete installation ({{reason}}) |
| `….repair` | Réparer | Repair |
| `….retry` | Réessayer | Retry |
| `….error.offline` | Pas de réseau | No network |
| `….error.checksum` | Fichier inattendu (empreinte différente) | Unexpected file (checksum mismatch) |
| `….error.space` | Place insuffisante ({{size}}) | Not enough space ({{size}}) |
| `….error.proxy` | Le proxy a refusé la connexion | The proxy refused the connection |
| `….error.interrupted` | Installation interrompue | Installation interrupted |
| `….networkSettings` | Réglages réseau | Network settings |
| `….update` | Mettre à jour | Update |
| `….updateAvailable` | Mise à jour (≈ {{size}}) | Update (about {{size}}) |
| `….unsupported` | Pas encore disponible sur Linux et Windows | Not available on Linux and Windows yet |
| `….licenses` | Licences | Licenses |
| `discussion.officeTip.text` | Pour des Word et Excel plus propres, installez les outils Office. | For cleaner Word and Excel files, install the Office tools. |
| `discussion.officeTip.install` | Installer… | Install… |
| `discussion.officeTip.later` | Plus tard | Not now |
| `thread.tool.skill` | skill · {{name}} | skill · {{name}} |

La consigne jointe à l'agent (anglais, non traduite) est écrite au lot 2.

## Critères d'acceptation

- [ ] Réglages › Conversations › Discussion montre la ligne « Outils pour les documents Office »
      dans chacun des états du tableau, au gabarit de la maquette validée (clair, sombre, 736 px).
- [ ] « Installer » télécharge par `net.fetch` les seuls fichiers du manifeste, refuse toute
      empreinte différente (rien de gardé, raison dite) et toute redirection hors liste ; installe
      hors ligne dans `<données>/outils/office/` ; « Annuler » ne laisse aucun fichier partiel.
- [ ] Hors ligne : échec « Pas de réseau », « Réessayer » repart de zéro ; aucun téléchargement
      hors du geste de l'utilisateur.
- [ ] Une session de Discussion démarrée avec les outils installés trouve `docx` et `xlsx` dans
      `<dossier>/.agents/skills/`, identiques au manifeste (un fichier changé est remis) ; la
      consigne de la discussion nomme le Python fourni (et LibreOffice s'il est trouvé) et garde
      « n'installe rien ».
- [ ] Désinstaller supprime le dossier des outils et rien d'autre ; les skills posés disparaissent
      à la session suivante de chaque discussion.
- [ ] Un skill du même nom dans un emplacement global est signalé, jamais modifié ni lu.
- [ ] Le fil montre « skill · xlsx » quand l'agent ouvre un skill (si R2 le permet).
- [ ] Les skills livrés figurent dans `THIRD-PARTY-NOTICES.md` (fiche 217) et dans les licences
      livrées ; `pnpm third-party-notices --check` vert.
- [ ] Testé contre l'agent factice, jamais contre un vrai modèle ni le vrai réseau : manifeste
      d'essai servi par un serveur local (`127.0.0.1`) avec de petites archives fabriquées
      (installation réussie, empreinte fausse, coupure au milieu, annulation, redirection hors
      liste, archive avec `..` ou lien sortant) ; scénario d'agent factice `skills-office` (lit
      `.agents/skills/xlsx/SKILL.md`, appel « skill » avec le nom dans son entrée, écrit un
      `.xlsx`) : carte « skill · xlsx » puis carte du document.
- [ ] Recette réelle (à la main, hors essais automatiques) : OpenCode 2.3.0, modèle gratuit, les
      quatre tâches de l'essai du 2026-11-28 ; Bob à la recette courte (R10).

## Relevés

**Faits** : voir « Ce qui est déjà établi » (1 à 10).

**À relever** (aucun n'est supposé ; chacun avant le lot qu'il conditionne) :

- **R1** — Ce qu'OpenCode 2.3.0 annonce dans `available_commands_update` quand des skills sont
  posés (le menu « / » de Bobine n'en montre aucun). Trace ACP brute.
- **R2** — L'appel « skill » d'OpenCode 2.3.0 par ACP : `title`, `kind`, `rawInput` (le nom du
  skill y est-il, sous quel champ ?).
- **R3** — Skills posés dans `<données>/discussions/<id>/.agents/skills/` : chargés par OpenCode
  (documenté pour un dossier) ; par Bob, à quelle condition d'« approbation » du dossier en
  `bob acp`. Autre variable d'environnement d'OpenCode pour un dossier de skills (documentation
  publique seulement), pour l'option D1-C.
- **R4** — Même nom dans le dossier et dans `~/.agents/skills` (ou `~/.claude/skills`) : lequel
  l'emporte, chez OpenCode et chez Bob.
- **R5** — Un `PATH` posé dans l'environnement du processus de l'agent atteint-il ses commandes
  (shell d'OpenCode, `execute_command` de Bob), alors que `/etc/zprofile` (`path_helper`) remet les
  chemins du système en tête dans un shell de connexion ? L'essai a dû passer par le `.zprofile`
  d'un HOME fictif. Sinon : chemin absolu dans la consigne seulement.
- **R6** — Liste exacte des roues pour la version de Python retenue (3.13 ou 3.14 : la liste
  relevée vaut pour 3.15), pour `docx` + `xlsx` seuls et pour les quatre ; tailles téléchargées et
  sur le disque ; architectures publiées par Bobine ; hôtes de redirection de GitHub.
- **R7** — `pip install --no-index --require-hashes` avec le Python autonome, réseau coupé :
  aucun accès réseau tenté.
- **R8** — Téléchargement derrière un proxy d'entreprise (authentification, inspection TLS) avec
  `net.fetch` ; lien avec les réglages réseau de la fiche 275.
- **R9** — Créer un Word avec le skill `docx` **sans** Node : qualité (styles, listes, tableaux),
  comparée à l'essai avec Node.
- **R10** — Bob 2.x avec les skills posés : les prend-il plutôt qu'`office-insights` ? Autorisation
  « Using skill » à chaque fois dans une Discussion ? (Recette courte, en bobcoins.)
- **R11** — Le Python autonome téléchargé par Bobine (non notarisée) s'exécute-t-il sans
  avertissement de Gatekeeper (attribut de quarantaine, signature ad hoc) sur un Mac neuf ?
- **R12** — Statut de redistribution des schémas XSD (ISO/IEC 29500, ECMA-376) recopiés dans
  `scripts/office/schemas` des skills (sous le `LICENSE.txt` Apache 2.0 du dossier ?).
- **R13** — `soffice.py` avec le LibreOffice de macOS (`soffice` dans `LibreOffice.app`) mis sur
  le `PATH` de l'agent : rendu PDF et recalcul `recalc.py`. LibreOffice n'est pas sur la machine
  de l'essai.
- **R14** — Avec un `TMPDIR` donné par Bobine hors du dossier de la discussion : l'agent
  l'utilise-t-il, et que reste-t-il dans le dossier ? Un sous-dossier caché resté dans le dossier
  (`.recalc_tmp`) apparaît-il dans le panneau Documents ?
- **R15** — Linux et Windows (préversion) : Python autonome et roues disponibles, emplacements des
  skills ; tant que ce n'est pas relevé, la ligne dit « Pas encore disponible ».

## Risques

- **Responsabilité de versions tierces** : Python et ses bibliothèques reçoivent des correctifs de
  sécurité ; Bobine doit monter son manifeste (et le dire dans les nouveautés). Parade : manifeste
  relu à chaque version mineure, comme le plancher d'Electron (ADR-0074).
- **Sources externes** : GitHub ou PyPI indisponibles, adresse retirée → l'installation échoue
  proprement ; rien ne casse dans l'app.
- **Taille** : ≈ 250 Mo (relevé pour les quatre, Python 3.15) ; à afficher avant l'installation.
- **Promesse** : « propres » se limite à ce qui est relevé (tableau Word valide, styles, classeur
  à formules). Sans LibreOffice, pas de recalcul ni d'aperçu : dit dans la ligne. Un classeur de
  suivi a été raté sur le fond sans outils ; avec, réussi deux fois sur deux, sur un seul modèle.
- **Agent qui écrit sans demander** : il peut modifier les skills posés (remis à chaque session)
  et lire hors du dossier (relevé) ; Bobine ne le borne pas, elle le dit.
- **Les skills disent « `pip install` si l'import échoue »** : en conflit avec la consigne de la
  Discussion, que l'agent a respectée dans l'essai ; à surveiller à la recette.
- **Copie par discussion** (D1-A) : quelques Mo par discussion ; à revoir si l'usage le montre.
- **Gatekeeper** : un Python non notarisé pourrait être bloqué (R11) ; aucune notarisation ne
  sera proposée pour y parer.

## Plan (par lots, après validation de la maquette et des décisions)

- **Lot 0 — relevés** (sans code d'app, scripts d'essai hors dépôt) : R1 à R5, R7, R9, R11, R12,
  R14 ; R6 en figeant le manifeste ; R8, R13 si une machine s'y prête ; R10 à la recette Bob.
- **Lot 1 — moteur (main)** : `src/main/office-tools/` : manifeste versionné (adresses, tailles,
  SHA-256 ; skills livrés avec leurs empreintes), téléchargement par `net.fetch` (liste d'hôtes,
  annulation, place disque), extraction sûre, installation hors ligne, lecture seule, état
  (`absent | installing | installed | broken | failed | update`), désinstallation ; canaux IPC
  typés dans `src/shared/` ; tests unitaires contre un serveur local et des archives fabriquées.
  **Pas de nouvelle dépendance npm** : extraction `tar` à trancher au lot 1 (outil `tar` du système
  ou petit lecteur maison borné) — si une dépendance s'impose, elle est dite ici et dans l'ADR.
- **Lot 2 — Discussion** : pose des skills dans `.agents/skills/` au démarrage d'une session de
  Discussion (empreintes, remise), phrase ajoutée à `DISCUSSION_CONTEXT` (chemins), `PATH` du
  processus de l'agent de la Discussion si R5 le permet, LibreOffice détecté ; scénario d'agent
  factice `skills-office` ; e2e de la Discussion.
- **Lot 3 — interface** : ligne de Réglages › Conversations (états, confirmation, accessibilité),
  ligne une fois dans la Discussion (D8), carte « skill · nom » (D7, adaptateur du profil, repère
  dans `docs/agents.md` si propre à un agent), clés fr/en, recherche des réglages.
- **Lot 4 — clôture** : avis de licence (fiche 217), `docs/architecture.md`, `docs/acp.md`,
  `docs/agents.md`, aide, `CHANGELOG.md` et `CHANGELOG.en.md`, recette réelle OpenCode.

Fichiers touchés prévus (lots 1 à 3) : `src/main/office-tools/*` (nouveau),
`src/main/conversations/discussion-space.ts`, le lancement de l'agent de la Discussion, `src/shared/`
(types, IPC), `src/preload/`, `src/renderer/src/components/settings/ConversationSettings.tsx`,
`settings-search.ts`, le fil (carte d'outil), `discussion/`, `locales/fr.json` et `en.json`,
`scripts/third-party/*`, `electron-builder.yml` (ressources des skills), `mock-agent`.

## Hors périmètre

- l'espace Code (D5-C) ; d'autres skills que les quatre d'Anthropic ; un catalogue ou une
  galerie de skills ;
- installer LibreOffice, Node, Poppler, Tesseract, pandoc ou markitdown ;
- un aperçu des documents produit par Bobine (le panneau Documents existe, fiche 224) ;
- des coûts ou des temps d'installation affichés ailleurs que dans la ligne ;
- toute notarisation ;
- Linux et Windows tant que R15 n'est pas fait (préversion).

## Journal

- **2026-11-28** — Fiche et maquette rédigées (aucun code), d'après l'essai réel du jour. Décisions
  D1 à D9 et ADR-0079 (proposé) en attente de Jérôme. Relevés R1 à R15 à faire.
