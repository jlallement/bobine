# 327 — Vue Modifications › Git sobre (maquette A)

- **Statut** : en cours. Maquette A validée par Jérôme le 2026-12-05 ; un incrément à la fois.
- **Dépend de** : 312 (vue Git), 325 (irritants git de la recette 1.4)
- **Agents** : les deux. Interface seulement, rien de propre à un agent (ADR-0011).

## Pourquoi

Recette de la 1.4 par Jérôme (`adab2a0a`) : la vue est « fouillis et peu ergonomique ».
- Trop de texte.
- Le clavier ne marche pas à l'ouverture.
- Modifiés, nouveaux et supprimés se distinguent mal.
- Le gras des noms n'a pas de sens visible.
- Pas d'icône de type de fichier.
- Le « > » d'un fichier ressemble à un dossier.
- Sans agent connecté, il n'a pas trouvé le champ du message de commit.

Sa règle : « pas des usines avec plein de texte et de boutons ».

Matériel :
- l'audit indépendant (`~/Dev/bobine-oss-wt/maquettes-modifs/audit.md`) ;
- deux relectures UI (`relecture-ui.md`, `relecture-ui-2.md`) ;
- la maquette A, retenue par Jérôme le 2026-12-05 (`maquettes-modifs/index.html`), avec ses
  captures `maquettes-modifs/captures/{clair,sombre}-{1..5}.png` ;
- le rapport `~/Dev/bobine-oss-wt/rapport-modifs-ux.md`.

## Critères d'acceptation

Bloquants et clavier, en premier :
- [ ] **Renommé visible** : en mode État, une ligne renommée montre « ← ancien nom » en second texte,
      à la place du dossier ; l'ancien chemin entier est dans l'infobulle.
- [ ] **Conflit jamais cochable** : la ligne d'un fichier en conflit n'a pas de case (⚠ à la
      place) et propose « Ouvrir dans l'éditeur ».
  - La case maîtresse, la case de groupe, ⌘A et Maj+Espace ne le cochent jamais.
  - Le pupitre ne rédige rien pour lui.
- [ ] **Clavier dès l'ouverture** : quand la vue Git s'ouvre (ou qu'on la choisit), le focus est
      sur la première ligne, sans clic.
  - ↑↓ parcourent les lignes et les titres de groupe, Espace coche, → ou ↵ ouvrent le diff, ←
    le referme.
  - La ligne courante a un fond et un anneau gris.

La liste :
- [x] **Titres de groupe** en casse normale (En conflit, Modifiés, Renommés, Nouveaux, Supprimés),
      avec leur compte. Ils restent collés en haut au défilement, opaques sur toute la largeur, avec
      un filet et une ombre ; aucune ligne coupée ne reste lisible dessous. Rien n'est jamais replié
      d'office : la règle des 20 fichiers (`FOLD_FROM`) disparaît.
- [x] **Case de groupe** : elle coche tout le groupe, et elle est partielle s'il ne l'est qu'en
      partie, comme la case maîtresse (`aria-checked="mixed"`).
  - Au clavier, Espace sur le titre ; Maj+Espace sur une ligne coche tous les fichiers du même état.
  - Les liens « cocher les N » et « cocher le fichier » disparaissent.
- [x] **Ligne** : case, puis icône de type (`FileIcon` de l'onglet Fichiers, sans nouvelle
      dépendance), nom, dossier en sourdine (retiré s'il ne tient pas, sans « … » orphelin), puis
      les 5 cases vertes et rouges de la barre de taille.
  - Une seule graisse pour les noms.
  - Pas de chevron : un clic sur la ligne ouvre le diff.
- [x] **Chiffres** « +6 −6 » à côté des cases quand le panneau fait au moins 400 px ; plus étroit,
      dans l'infobulle de la ligne.
  - Une image (png, jpg, gif, svg, webp…) n'a rien au bout de sa ligne.
  - Un autre fichier binaire affiche « binaire ».
- [x] **Ligne ouverte** : un fond très léger, continu avec le cadre du diff collé dessous, sans
      aucun décalage. Les cases restent alignées au pixel sur toutes les lignes.
  - « Ouvrir » et « Finder » apparaissent au bout de la ligne au survol, ou au focus des boutons
    eux-mêmes, au lieu de la ligne du chemin sous la ligne ouverte. La ligne courante au clavier
    garde sa barre (maquette, scène 1 ; revue de l'inc. 2, M2).
- [x] **En-tête sur une ligne** : case maîtresse avec son libellé « Tout cocher » (le clic coche ou
      décoche tout), et menu « Ranger » (par état ou par dossier, icône `ListTree`).
  - Les totaux +N −N quittent l'en-tête (les barres par fichier suffisent) ; ils restent dans
    l'infobulle de la case maîtresse : « 66 lignes ajoutées, 57 supprimées » (décision du
    2026-12-05).
  - Case, libellé et titres de groupe centrés sur le même axe (`align-items: center`, même hauteur
    de ligne que les fichiers) : écart mesuré de 0 px.
  - Disparaissent : « rien de coché · Tout cocher », la branche et « N changements depuis le dernier
    commit » de la sous-ligne, la légende du clavier (`KeysOnce`), le sélecteur segmenté
    État / Dossier.
  - Le compte de l'onglet « Git » passe en sourdine.

Le pupitre (message du commit) :
- [x] **Le champ a toujours l'air d'un champ**, agent connecté ou non et même quand rien n'est
      coché : étiquette « Message du commit », bordure, texte d'exemple, et le champ toujours
      actif.
  - Focalisé : un seul anneau. L'anneau de focus remplace la bordure, sans s'y ajouter.
  - La branche suit l'étiquette, écrite comme la pastille de branche du haut : même icône lucide
    `GitBranch`, même police d'interface (décision du 2026-12-05), un peu plus contrastée que
    l'étiquette, sans gras ni pastille. Un nom long se coupe avec « … », le nom entier est dans l'infobulle, et la ligne
    ne casse pas à 320 px.
  - « Committer » ne dit pas de nombre (« Committer ⌘↩ ») : le nombre coché se lit sur les cases
    (décision de Jérôme, contre la relecture 2).
  - Seul « Committer » se grise, avec la raison en infobulle.
  - La phrase « Cochez les fichiers à committer… » disparaît.
- [x] **L'agent aide sans prendre la place** : l'action libellée « ✦ Rédiger » (« ✦ Rédiger à
      nouveau » après une réponse).
  - Pendant la rédaction, le texte arrive dans le champ, en lecture seule (`aria-busy`), avec
    l'indicateur et « Arrêter » dessous.
  - Sans agent, « ✦ Rédiger » est grisé, la raison en infobulle (« Bob n'est pas connecté »).
  - La ligne « Rédigé par … » et le long avis « Agent factice demande une action… » disparaissent
    du pupitre.
- [x] **Pas de jeton de format** (« type: ») dans le pupitre : le format se règle dans Réglages ›
      Général (décision de Jérôme, 2026-12-05).
- [x] `⌘↩` dans « Committer » sans opacité : contraste ≥ 4,5:1 en clair et en sombre (bouton mesuré
      dans la maquette : 4,81 et 6,08).

Le diff :
- [x] **Suite d'une ligne coupée** : un « ↪ » discret (`--muted`) dans la gouttière, devant chaque
      ligne de suite, en plus du retrait aligné et de la coupure après la ponctuation (décision de
      Jérôme, 2026-12-05). Pas dans le texte copié.

Les couleurs d'ajout et de suppression (décision de Jérôme, 2026-12-05 : une seule palette, vert et
rouge, sans réglage) :
- [x] Vert et rouge, séparés par la **luminosité** : en clair, un vert franc et un rouge profond ;
      en sombre, un vert très clair et un rouge vif. L'écart est réglé pour la forte protanopie de
      Jérôme, mesuré en protanopie simulée (Machado, sévérité 1,0), et reste lisible en
      deutéranopie.
- [x] La **forme**, pour tout le monde : case pleine pour un ajout, case en contour pour une
      suppression, petite case grise pour le reste ; signes + et − dans la gouttière du diff (et
      répétés en gris après « ↪ » sur une ligne coupée). Règle : une suppression n'est jamais
      pleine.
- [x] Jetons dédiés pour les 7 palettes (`--add`, `--del`, `--add-text`, `--del-text`,
      `--diff-new`, `--diff-old`). Succès, erreur et avertissement (`--ok`, `--err`, `--warn`)
      inchangés.
- [x] Contrastes mesurés sur le fond réel, en vision normale, en protanopie et en deutéranopie,
      en clair et en sombre (planche `maquettes-modifs/couleurs.html`) : cases ≥ 3:1 sur le fond,
      chiffres ≥ 4,5:1, vert contre rouge ≥ 3:1. Une seule exception, voulue : 2,77 en sombre et
      en deutéranopie, où la forme porte la distinction.
- [x] Rien ne touche au contenu affiché (navigateur, simulateur, Android, images, pièces jointes,
      aperçus, fichiers ouverts, artifacts) : aucun filtre global, seulement des jetons appliqués
      à nos composants.

Essais :
- [ ] Un essai rouge puis vert par bloquant (renommé, conflit, clavier à l'ouverture).
- [ ] Testé contre l'agent factice : scénarios `demo`, `connexion-terminal` (agent non connecté,
      pupitre) et `plantage` (rédaction échouée).
- [ ] Captures du build, en clair, en sombre et en anglais, mises en regard de la maquette A pour
      les 5 scènes.

## Plan

Écrit le 2026-12-05, avant tout code. Le diff qui passe à la ligne après la ponctuation est déjà là
(`breakable`, fiche 312) ; il reste le « ↪ » de suite (incrément 3).

### Incrément 1 — les deux bloquants et le clavier

| Point | Fichiers | Essais à écrire (rouges d'abord) |
|---|---|---|
| Renommé visible | `panel/git/GitRow.tsx` (second texte : `← nameOf(file.from)`, à la place de `MiddleCut` du dossier ; `title` avec l'ancien chemin), `git-view.css` | `GitRow.test.tsx` : renommé en mode État |
| Conflit jamais cochable | `panel/git/GitRow.tsx` (pas de case, ⚠ et « Ouvrir dans l'éditeur »), `panel/git/GitList.tsx` (cases de section et ⌘A : conflits exclus), `panel/git/useSelection.tsx` (exclusion à la source), `shared/git-sections.ts` (section `conflict` sans case) | `GitView.test.tsx` : un conflit ne se coche ni à la case, ni par la maîtresse, ni par ⌘A ; le pupitre ne rédige rien pour lui |
| Clavier à l'ouverture | `panel/git/GitList.tsx` (focus sur la première ligne quand la vue s'ouvre ou est choisie ; liste focalisable, ↓ depuis le conteneur ; titres de groupe dans le parcours), `panel/git/GitView.tsx` (vue choisie → focus), `panel/ChangesTab.tsx` (bascule Conversation / Git) | `GitView.test.tsx` : à l'ouverture, `document.activeElement` est la première ligne ; ↓↓ puis Espace coche la troisième |

e2e : `git` (étape « clavier dès l'ouverture » : ↓↓ Espace, sans clic), `commit-choisi` (conflit
sans case), `parcours-matinee` (étape clavier ajoutée, ADR-0069).

### Incrément 2 — la liste

| Point | Fichiers |
|---|---|
| Titres de groupe (casse, collants opaques, case partielle, Espace) ; plus de repli d'office | `panel/git/GitList.tsx`, `shared/git-sections.ts` (retirer `FOLD_FROM`, `foldedByDefault`), `git-view.css` (`.git-section-*`), `src/shared/i18n/locales/{fr,en}.json` (titres en casse normale ; retirer `cocherLes*`) |
| Ligne : `FileIcon`, pas de chevron, une graisse, dossier retiré sans « … », barre de taille, chiffres en requête de conteneur, images sans rien, « binaire » | `panel/git/GitRow.tsx`, `components/files/file-icons.tsx` (réutilisé tel quel), `panel/git/MiddleCut.tsx` (`drop` déjà là : le passer au dossier de la ligne) et `MiddleCut.test.ts`, `git-view.css` (`.git-name`, `.git-bar`, `.git-num` ; retirer `.git-file.on .git-name { font-weight }`) |
| Ligne ouverte : fond léger continu avec le diff ; Ouvrir / Finder au bout de la ligne | `panel/git/GitRow.tsx` (retirer la ligne `git-diff-path`), `git-view.css` |
| En-tête d'une ligne (« Tout cocher », totaux dans son infobulle), menu « Ranger », légende et sous-ligne retirées | `panel/git/GitView.tsx` (`SubLine`, `KeysOnce`, compte des cochés), `panel/ChangesBars.tsx` (compte de l'onglet en sourdine), `git-view.css`, i18n (retirer les clés devenues inutiles ; `pnpm i18n-types`) |

Essais à adapter : `GitRow.test.tsx`, `GitView.test.tsx` (sections, cases, ⌘A, liens retirés),
`git-sections.test.ts` (plus de repli d'office), `diff-compact-css.test.ts` si des règles bougent.

e2e à adapter, suite par suite :
- `git` : `git-check-shown` devient la case maîtresse, `git-mode-folder` passe par le menu
  « Ranger », la ligne `git-diff-path` est retirée, `changes-chevron` devient un clic sur la ligne.
- `pr-repo.mjs` : `checkAllForCommit` passe par la case maîtresse. Cela touche `pr-ci`,
  `pr-ci-sans-ci`, `gitlab`, `worktree-cycle` et `relecture-commits`.
- `commit-choisi`, `commit-redige`, `parcours-matinee` : `git-section`.
- `changes` : `changes-chevron`.
- `autorisation-commande`, `e2e/maquettes/screens-commit-choisi.mjs` : `changes-dir`,
  `changes-name`.
- `e2e/catalog.mjs` : textes de section.

### Incrément 3 — le pupitre

| Point | Fichiers |
|---|---|
| Champ toujours actif, étiquette, texte d'exemple, anneau de focus unique, « Committer » sans nombre et grisé avec infobulle, phrase retirée | `panel/git/CommitDock.tsx`, `commit-message.css` / `git-view.css`, i18n (`changes.dock.commit` sans `count`) |
| Branche après l'étiquette : `GitBranch` et nom en police d'interface coupé avec « … », comme la pastille du haut | `panel/git/CommitDock.tsx` (nom de branche, déjà connu de la vue), `git-view.css` ; même icône et même classe de nom que `BranchChip` (`common/Menus.tsx`, `.git-branch-name`) |
| « ✦ Rédiger » libellé ; texte de l'agent dans le champ pendant la rédaction (lecture seule, `aria-busy`) ; « Arrêter » ; raison sans agent en infobulle ; « Rédigé par… » et avis long retirés | `panel/CommitForm.tsx` (`DraftLine`), `panel/useCommitMessage.ts` (texte au fil de la réponse), `panel/useCommitDraft.ts`, `commit-draft.css`, i18n |
| `⌘↩` sans opacité | `git-view.css` / `styles.css` (`kbd` des boutons pleins) |
| Jeton de format retiré | `panel/git/CommitDock.tsx` (bouton `changes-commit-format`), `git-view.css` (`.git-format`), i18n (`changes.dock.format.*` si plus utilisées) |
| « ↪ » de suite dans le diff | `thread/CompactLine.tsx` (gouttière `diff-gutter-c`) : le nombre de lignes à l'écran d'une ligne de code est mesuré (`ResizeObserver` sur la cellule, hauteur ÷ hauteur de ligne), et autant de « ↪ » sont posés sous le numéro, `aria-hidden`, hors du texte copié ; `styles.css`. Coût borné : mesure sur les seules lignes rendues (rendu par fenêtre, F14) |

Essais à adapter : `CommitDraft.test.tsx`, `GitView.test.tsx` (pupitre ; plus de
`changes-commit-format`), `diff-compact-css.test.ts` (règle du « ↪ »), essai de `CompactLine` (le
« ↪ » n'entre pas dans `copiedText`).
e2e : `commit-redige`, `commit-choisi`, `auth` (pupitre sans agent : champ visible et actif),
`parcours-*` (étape « message à la main sans agent »).

### Incrément 4 — couleurs d'ajout et de suppression (vert et rouge, réglés pour la protanopie)

Références : planche `~/Dev/bobine-oss-wt/maquettes-modifs/couleurs.html` et relectures
`relecture-couleurs.md`, `relecture-protanopie.md`, `relecture-vert-rouge.md`. Décision de
Jérôme : une seule palette, vert et rouge, sans réglage « Couleurs » et sans nouvel ADR. Les pistes
bleu / orange et le réglage à trois choix sont abandonnées.

**Jetons**, dans `src/shared/themes.ts` (champs du type de palette), générés pour les 7 palettes
par `scripts/themes-css.mts` (`themes.generated.css`) :

| jeton | rôle | Clair | Sombre |
|---|---|---|---|
| `--add` | case d'ajout pleine, souligné | #419e2e | #b6f3a8 |
| `--del` | contour de la case de suppression | #7f1919 | #e0526e |
| `--add-text` | chiffres, signe +, icône d'un nouveau | #2f7a20 | #b6f3a8 |
| `--del-text` | chiffres, signe −, barré, icône d'un supprimé | #9b1f1f | #ff94a6 |
| `--diff-new` | fond d'une ligne ajoutée | #e0f1d8 | #284a24 |
| `--diff-old` | fond d'une ligne retirée | #f2d9d7 | #3a1d1a |

Mesures (vert contre rouge, cases), de la palette d'aujourd'hui à la nouvelle :

| vision | clair | sombre |
|---|---|---|
| normale | 1,02 → 2,99 | 1,26 → 2,92 |
| protanopie | 1,38 → 3,94 | 1,55 → 3,89 |
| deutéranopie | 1,16 → 2,54 | 1,11 → 2,48 |

Retouches de la relecture (`relecture-vert-rouge.md`) :
- le rouge clair (#7f1919 en contour, #9b1f1f en chiffres) se lit rouge et non noir ;
- le vert sombre #b6f3a8 se lit vert et non blanc ;
- le rouge sombre #e0526e s'écarte de l'accent orange de l'app : écart de teinte (ΔE CIELAB) de
  31 en vision normale et de 26 en protanopie, contre 20 et 12 avant.

Prix de ces retouches : l'écart vert / rouge passe un peu sous 3:1 en vision normale et en
deutéranopie (plancher 2,4). La forme (plein ou contour, + et −) porte alors la distinction.
L'écart en protanopie, la vision de Jérôme, reste ≈ 3,9.

Cases ≥ 3:1 sur le fond et chiffres ≥ 4,5:1 dans les trois visions. Pour Noir, Fjord, Fjord nuit,
Aurore et Aurore nuit : mêmes teintes, luminosités recalculées sur le fond de chaque palette par le
générateur, encadrées par un essai.

**Règle de forme** : une suppression n'est jamais pleine. Case en contour (1,6 px, 1,5 px au
moins sous 2 dppx : le contour sombre est au seuil, 3,14 sur le fond en protanopie), signe −,
barré de 2 px en `--del-text`.

**Couleurs forcées (Windows, contraste élevé)** : `background-color` y est remplacé, et la case
pleine deviendrait un contour, identique à la suppression. Le plein est donc dessiné en `box-shadow`
inset (conservé), ou avec `forced-color-adjust: none` et les couleurs système (`CanvasText` plein,
`GrayText` en contour). Essai e2e sous Windows en couleurs forcées (`@media (forced-colors: active)`).

**Lignes de diff coupées** : le « ↪ » de suite est suivi du signe répété en gris (+ ou −).

**Case partielle** : la case native partielle porte un « − », le signe de la suppression. À
remplacer par un glyphe propre à l'état partiel, un carré plein centré.

**Endroits remplacés d'un coup** :

| Endroit | Fichiers | Ce qui change |
|---|---|---|
| Vue Git | `git-view.css`, `panel/git/GitRow.tsx` | barre de taille (`.git-bar i.a` : case pleine `--add` ; `i.d` : contour `--del` ; vides en petite case grise), chiffres `diff-added` / `diff-removed`, nom barré d'un supprimé (`.git-word.deleted`), icône d'un nouveau ou d'un supprimé |
| Vue Conversation | `styles.css`, `panel/ChangesList.tsx` | `.changes-badge.add` / `.del` |
| Diffs en tableau | `styles.css`, `thread/DiffView.tsx`, `thread/CompactLine.tsx` | `tr.diff-add` / `tr.diff-del`, signes + et − dans la gouttière à la place des filets, marques `ins` / `del.diff-changed`, `.diff-badge` |
| Relecture | `panel/ReviewFileDiff.tsx` | même tableau de diff |
| Totaux de lignes | `common/LineTotals.tsx`, `thread/Subtasks.tsx` | chiffres +N −N des tours, de l'en-tête, des sous-tâches |
| Blocs de diff du fil | `syntax.css` | `.hljs-addition` / `.hljs-deletion` et leurs liserés |

**Ce qui ne change pas** :
- **Succès, erreur, avertissement** (`--ok`, `--err`, `--warn`) : un état est toujours dit par
  une icône (✓, ✕, ⚠) et un mot, la couleur n'y est qu'un renfort. Ce n'est donc pas nécessaire ici.
- **Exception relevée, à traiter dans sa propre fiche** (fiche 328, « voyants d'état lisibles
  sans la couleur ») : les voyants ronds sans icône, où seule la couleur parle (`.status-dot` de
  l'agent, voyants des rôles, des sous-agents, des travaux). Il faut leur donner une forme (plein,
  anneau, demi-plein) plutôt qu'une teinte.
- **Le contenu affiché** : panneau navigateur, écrans du simulateur et d'Android, images, pièces
  jointes, aperçus, fichiers ouverts, captures, artifacts. Aucun filtre global sur la fenêtre ni
  sur un panneau.

**Essais** :
- un essai de cascade, sur le modèle de `diff-lines-css.test.ts` : aucune règle d'ajout ou de
  suppression (sélecteurs `add`, `del`, `added`, `removed`, `addition`, `deletion`, `git-bar`)
  n'utilise plus `--ok`, `--err`, `--ok-soft` ou `--err-soft` ;
- un essai de `themes.ts`, pour chaque palette, en vision normale **et** en protanopie et
  deutéranopie simulées (matrices de Machado dans l'essai) :
  - case ≥ 3:1 et chiffre ≥ 4,5:1 sur le fond ;
  - vert contre rouge ≥ 3,5:1 en protanopie, et plancher de 2,4:1 en deutéranopie et en vision
    normale ;
  - écart de teinte (ΔE CIELAB) entre la suppression et l'accent d'au moins 20 en protanopie ;
  - chiffres ≥ 4,5:1 sur les fonds de diff ;
- la coloration syntaxique (`--syn-*`) mesurée sur `--diff-new` / `--diff-old` : ≥ 4,5:1 ;
- un essai de frontière :
  - aucune règle CSS de l'app ne pose `filter`, `backdrop-filter` ou `mix-blend-mode`, ni un
    calque teinté (`::before` / `::after` coloré), sur `body`, `#root` ou un conteneur de contenu
    (navigateur, simulateur, aperçus, images) ;
  - aucune règle d'ajout ou de suppression ne vise `webview`, `iframe`, `img`, `video`, `canvas` ;
  - l'aperçu d'une image ajoutée ou supprimée ne reçoit ni fond ni teinte, vérifié au pixel dans
    l'e2e.
- états combinés à capturer : ligne de diff survolée, sélectionnée, ligne courante (anneau) avec sa
  barre de taille, case partielle avec son nouveau glyphe.

e2e : `diff-lines`, et les suites qui vérifient un rendu sombre (catalogue `dark`) ; un fichier de
thème touché fait jouer le sombre partout (ADR-0071). Captures : les 7 palettes.

### Incrément 5 — clore

- `docs/architecture.md` si la structure des composants bouge (retrait de `KeysOnce`, de
  `SubLine`) ; `CHANGELOG.md` et `CHANGELOG.en.md` ; guide des raccourcis (« Vue Git » : Espace sur
  un titre de groupe, Maj+Espace).
- Captures du build en regard de la maquette A.
- `./scripts/verify` une fois ; puis les e2e nommées ci-dessus sous `avec-verrou-e2e.sh`, et sur
  GitHub (`e2e.yml`, macOS et Linux).

Aucune nouvelle dépendance : `FileIcon` et les icônes lucide (`ListTree`, `Loader2`) sont déjà dans
l'app.

### Mineurs à faire en lot

Méthode décidée le 2026-12-05 (Jérôme, tech lead) : une relecture par incrément ; seuls les
bloquants et les majeurs repassent tout de suite, les mineurs attendent ce lot, traité à la fin.
Déjà faits avant ce changement de méthode (commit `c4d420f9`) : les mineurs m1 à m10 et m12 de la
revue de l'incrément 2. Restent :

- [x] Cadre du diff : angles droits, d'un seul tenant avec la ligne ouverte, comme la maquette
      (revue de l'inc. 2, « autres écarts ») — fait dans le lot du 2026-12-05.
- [x] Chiffres : monospace confirmé, 11 px, comme la maquette (`.num`) ; rien à changer.
- [x] Anneau d'un titre de groupe (autour du titre) et anneau d'une ligne (toute la largeur) :
      gardés, c'est ce que fait la maquette (`.sect.cursor label`, `.row.cursor`).
- [ ] m11 : retrait du repli au choix (plus aucun chevron) : à valider par Jérôme.

### Décisions de Jérôme (2026-12-05)

- Jeton de format « type: » : retiré du pupitre ; le format reste dans Réglages.
- « ↪ » de suite de ligne dans le diff : oui, discret, dans la gouttière.

## Journal

- 2026-12-05 : fiche ouverte. Audit, deux relectures UI, maquette A retenue par Jérôme, plan écrit.
  Aucun code.
- 2026-12-05 : décisions de Jérôme ajoutées (jeton « type: » retiré, « ↪ » de suite), maquette mise à jour.
- 2026-12-05 : retouches de Jérôme dans la maquette et la fiche. En-tête « Tout cocher » avec les totaux en infobulle ; « Committer » sans nombre ; branche avec `GitBranch` ; anneau de focus unique ; titres de groupe centrés (écart de 0 px). Couleurs d'ajout et de suppression : planche `maquettes-modifs/couleurs.html`, en attente du choix de Jérôme.
- 2026-12-05 : variante c choisie par Jérôme (bleu et orange, avec la forme) et appliquée à la maquette A ; incrément « couleurs » ajouté au plan (jetons, règle de forme, endroits, essais).
- 2026-12-05 : couleurs réglées pour la protanopie de Jérôme (relecture indépendante, 4 retouches appliquées) ; signe répété sur les lignes de diff coupées.
- 2026-12-05 : décision de Jérôme, une seule palette vert et rouge réglée pour sa protanopie (pas de réglage « Couleurs », pas de bleu ni d'orange, pas de nouvel ADR) ; plan et critères mis à jour ; succès et erreur inchangés ; voyants ronds sans icône à revoir à part.
- 2026-12-05 : relecture vert et rouge, 3 points majeurs pris en compte : rouge clair plus rouge, vert sombre plus vert, rouge sombre écarté de l'accent ; couleurs forcées de Windows, essais en vision simulée et frontière élargie ajoutés au plan.
- 2026-12-05, **incrément 1** (bloquants et clavier) :
  - **Renommé** : en mode État, « ← ancien nom » à la place du dossier, le trajet entier en
    infobulle (`GitRow.tsx`, clé `changes.git.renamedFrom`).
  - **Conflit** : pas de case. Un ⚠ (`git-conflict-lock`) garde la place et le clavier, et un
    bouton « Ouvrir » (`git-conflict-open`) est sur la ligne ; la section « En conflit » n'a pas de
    case. `pruneChecked` retire les conflits des cochés, donc aucun geste ne les coche (ligne,
    section, « Tout cocher », ⌘A) et le message proposé ne les couvre pas.
  - **Clavier** : quand la liste a sa première ligne, celle-ci prend le focus, une fois par
    ouverture de la vue, sauf si un champ de texte a déjà le focus (`GitList.tsx`).
  - **Essais** : trois essais de `GitView.test.tsx`, rouges avant, verts après, et un essai de
    `git-sections.test.ts`. L'e2e `git` est adaptée : un conflit n'a pas de case, et le refus du
    commit est vérifié en cochant un autre fichier.
  - **Vérifications** : `verify` vert ; e2e git, changes, commit-choisi, commit-redige, pr-ci et
    parcours-matinee vertes en clair et en sombre.
  - **Écart** : « ↓ depuis le conteneur » et les titres de groupe dans le parcours du clavier vont
    à l'incrément 2, avec les titres eux-mêmes.
- 2026-12-05, **revue indépendante de l'incrément 1** (« À corriger » : 1 bloquant, 5 majeurs,
  7 mineurs ; `~/Dev/bobine-oss-wt/revue-327-inc1.md`). Corrigé :
  - **B1, un conflit se cochait en secret** (Espace sur le ⚠, « Tout cocher », ⌘A, case d'une
    section mixte en mode Dossier) et revenait coché une fois résolu. Corrigé à la source :
    `useSelection.check` n'écrit jamais un conflit dans les cases ; `shownPaths` ne compte pas les
    conflits ; Espace sur une ligne en conflit ne fait rien. `pruneChecked` reste, en second rempart.
  - **M1** : « Tout décocher » dès que tout ce qui se coche l'est, conflit affiché ou non.
  - **M2** : en mode Dossier, la case d'une section ne compte pas ses conflits.
  - **M3, focus volé** : le focus à l'ouverture ne part que de ce qui ouvre la vue (onglet « Git »,
    bouton Modifications, puce de branche : `role="tab"` ou `data-opens-changes`), une seule fois
    (`claimOpening` de `GitView`), et seulement si la vue s'ouvre avec une ligne affichée. Une liste
    qui apparaît ou revient pendant un tour, une section dépliée ne le prennent plus ; la saisie,
    le fil, un bouton du panneau le gardent. **Inexact, corrigé par la seconde revue** : ici était
    écrit qu'une vue remontée après une erreur de lecture ne prenait plus le focus. C'était faux
    (l'ouverture vivait dans `GitView`, remonté à chaque erreur, et `role="tab"` attrapait tous les
    onglets de l'app) ; voir l'entrée suivante. Écart au
    plan : la garde « champ de texte » de l'incrément 1 est remplacée par celle-ci, plus stricte.
  - **M4** : repère de la ligne courante (fond et anneau, comme la maquette) quand le clavier mène
    (`data-keyboard` sur la liste : à l'ouverture et sur ↑↓, retiré au premier geste de souris) ;
    `:focus-visible` ne se déclenche pas sur le focus donné après un clic.
  - **M5** : l'assertion du message proposé était vide de sens ; elle compare maintenant le texte
    exact (« feat: update 6 files » : 6 cochés, jamais le conflit).
  - **Mineurs** : déplacé d'un dossier à l'autre sous le même nom, « ← src/a/ » (1) ; l'ancien nom
    aussi en mode Dossier (2) ; « En conflit » aligné sur les autres titres (3) ; ligne en conflit
    comme la maquette, sans pastille, chiffres ni barre (4) ; le ⚠ est un bouton : son nom dit le
    conflit, Entrée et l'état du diff, Entrée ouvre le fichier, Espace rien ; un conflit supprimé n'a
    ni « Ouvrir » ni Entrée (5) ; un coché qui passe en conflit est décoché et c'est dit
    (« todo.js est en conflit : décoché. », clé `changes.git.droppedConflict`) (6).
  - **Essais** : les essais adverses A1 à A12 de la revue repris dans `GitView.test.tsx` (A9 et A10
    avec de vraies assertions), plus les cas qui tuent les mutants de la revue ; deux essais dans
    `GitRow.test.tsx` (conflit seul, renommé dans les deux modes). Deux essais existants regardaient
    la pastille « en conflit », retirée (mineur 4) : ils regardent le ⚠. e2e : `git` (clavier dès
    l'ouverture : ↓↓ Espace ; Espace sur le ⚠ ne coche rien), `git-irritants` (⚠ au lieu de la
    pastille), `parcours-matinee` (étape clavier dans « committer depuis le pupitre ») ;
    `ui.press(' ')` dans `e2e/lib.mjs`.
  - **M4, précision (retirée par la seconde revue)** : il était écrit ici que l'anneau sur toute
    la ligne était refusé par une règle d'« anneau unique » de la fiche 321. Cette règle n'existe
    pas ; l'anneau suit maintenant la maquette (entrée suivante).
  - **Mutants** : les 9 de la revue et 10 nouveaux, 19 tués sur 19.
  - **Vérifications** : `verify` vert (10 825 essais) ; e2e git, git-irritants, changes,
    commit-choisi, commit-redige, pr-ci, parcours-matinee vertes en clair et en sombre. `--changed`
    désigne presque tout le catalogue (`e2e/lib.mjs` touché) : la suite complète reste pour la nuit.
  - **Écarts dits** : l'e2e `commit-choisi` « conflit sans case » n'est pas écrite. Cette suite joue
    « Committer d'abord » (liste du dossier principal, fiche 244), qui n'est pas la liste de la vue
    Git et que l'incrément ne touche pas.
- 2026-12-05, **seconde revue de l'incrément 1** (« À corriger » : 1 majeur, 8 mineurs ;
  `~/Dev/bobine-oss-wt/revue-327-inc1-b.md`), avec les arbitrages du tech lead :
  - **Majeur, focus volé à la remontée de la vue** : l'ouverture est tenue par `ChangesTab`
    (`openings` : le montage de l'onglet, puis chaque choix de « Git » ; `claimOpening`, prise une
    fois), au-dessus des remontées de `GitView` ; une vue remontée après une erreur de lecture n'a
    pas de nouvelle ouverture. Le focus ne se prend que s'il est libre (le corps de la page) ou sur
    ce qui a ouvert la vue, marqué `data-opens-changes` : onglet « Git » de la vue, onglet
    Modifications du panneau, bouton Modifications, puce de branche. `role="tab"` n'est plus une
    ouverture (onglets d'une carte de question, Code | Discussion, État | Dossier…). Essais :
    `ChangesTabFocus.test.tsx` (lecture, erreur, lecture : le focus reste sur un onglet du fil, ou
    au corps de la page), R6. **Incomplet, complété par la troisième revue** : un « Git » recliqué
    alors que la vue y était déjà comptait une ouverture que personne ne prenait (D1).
  - **R7** : le ⚠ n'est pas un bouton (une case indisponible : `role="checkbox"`,
    `aria-disabled`) ; un clic dessus n'ouvre rien. « Ouvrir » au bout de la ligne ouvre l'éditeur ;
    au clavier, Entrée sur le ⚠ fait « Ouvrir » (même bouton), Espace rien.
  - **Anneau de la ligne courante** : sur toute la ligne, fond et anneau `--focus-ring`, comme la
    maquette ; la case n'a pas le sien en plus. `focus-ring-css.test.ts` : la vue Git exemptée de la
    règle « pas d'`outline: none` au focus », avec sa raison, et un essai qui vérifie l'anneau de la
    ligne. **Inexact, corrigé par la troisième revue** : vrai à l'ouverture et après ↑↓ seulement ;
    au Tab l'anneau restait sur la case.
  - **R1b** : au retour dans la vue, un coché passé en conflit pendant l'absence est décoché et
    c'est dit (même note d'une ligne, `changes.git.droppedConflict`).
  - **Pas de chevron** sur une ligne en conflit (sa place reste, les noms alignés).
  - **« k sur N »** : N ne compte que ce qui se coche (« 6 sur 6 cochés · Tout décocher »).
  - **Code mort** retiré : « en conflit » dans le nom de la case, que le conflit n'a plus ;
    `clear()` n'efface plus la note de conflit (mutant X7 équivalent : la note ne vit que tant que
    le conflit est là, et aucun commit ne part pendant un conflit) ; la garde « focus déjà dans la
    liste » (X6) ne pouvait plus servir.
  - **Essais** : R1 à R7 de la revue repris dans `GitView.test.tsx`, et les cas qui tuent X1, X8 et
    les nouveaux mutants. Mes essais de l'incrément 1 qui posaient le focus sur un `role="tab"` le
    posent sur un `data-opens-changes` ; celui qui voulait un ⚠ bouton qui ouvre veut maintenant un
    ⚠ qui n'ouvre rien au clic.
  - **Vérifications** : `verify` vert (10 843 essais) ; 35 mutants tués sur 35 ; e2e git,
    git-irritants, changes, commit-choisi, commit-redige, pr-ci, parcours-matinee, panel vertes en
    clair et en sombre ; captures `327-inc1/revue-b/` en regard de la scène 1 de la maquette.
- 2026-12-05, **troisième revue de l'incrément 1** (« À corriger » : 2 majeurs, 7 mineurs ;
  `~/Dev/bobine-oss-wt/revue-327-inc1-c.md`), avec les arbitrages du tech lead :
  - **D1, « Git » recliqué** : la cause est bien celle du relecteur. `setChosen('git')` comptait une
    ouverture même quand la vue y était déjà ; rien ne montait pour la prendre, et la vue remontée
    après une erreur de lecture la prenait (focus volé s'il était au corps de la page). Une ouverture
    ne se compte plus qu'en passant d'une autre vue à Git. Essais D1 et D2 dans
    `ChangesTabFocus.test.tsx` ; D1 rouge sans le correctif.
  - **Anneau au Tab** : la même règle couvre `.git-row:has(.changes-check:focus-visible)` (Tab) et
    `.git-list[data-keyboard] …:focus` (ouverture, ↑↓) ; la case n'a jamais son anneau en plus.
    L'e2e `git` entre dans la liste au Tab après un geste de souris et vérifie l'anneau sur la ligne,
    aucun sur la case (`327-clavier-tab`).
  - **Couleur de l'anneau** : l'orange `--focus-ring` de l'app est gardé (arbitrage : la cohérence
    avec la fiche 321 prime sur le gris neutre de la maquette).
  - **Sémantique du ⚠** : une case indisponible (`role="checkbox"`, `aria-checked="false"`,
    `aria-disabled="true"`), qui dit d'elle-même ce qui est vrai : elle ne se coche pas. Entrée est
    un geste de la ligne (`GitList`) : le lecteur d'écran l'apprend par la description
    (`aria-describedby`, « Entrée l'ouvre dans l'éditeur »), plus par le nom ni par
    `aria-keyshortcuts`. Un conflit supprimé n'a pas de description.
  - **« En conflit »** : un titre sans chevron, qui ne se replie pas (`GitView` ne le met jamais
    dans les replis) ; la place du chevron est gardée, les titres restent alignés.
  - **CSS** : le faux commentaire « un bouton » et le `cursor: pointer` toujours écrasé de `.git-lock`
    retirés. `focus-ring-css.test.ts` : l'exemption n'est plus la classe `.git-list` entière mais le
    seul sélecteur `.git-row .changes-check:focus-visible`, et un essai vérifie qu'aucune autre règle
    `.git-list` ou `.git-row` ne retire l'anneau.
  - **Essai « Entrée sur le nom »** : il tuait déjà le mutant N6 (sans la garde, `GitList`
    cliquait « Ouvrir ») ; il rejoue en plus le clic natif qu'Entrée donne au bouton du nom (jsdom
    ne le fait pas) et vérifie qu'il déplie le diff sans ouvrir.
  - **Essais du relecteur** : C1 à C8 dans `GitView.test.tsx`, D1 et D2 dans `ChangesTabFocus`. Y13
    et Y4 (le ⚠ dans le roving), Y17 (C8), Y9 (`SidePanelTabs.test.tsx`) ont chacun leur essai.
    Y15 (Entrée sur le ⚠ sans `preventDefault`) et Y16 (« k sur N » sur `files.length`, visible
    au-delà de 500 fichiers seulement) restent sans essai, par arbitrage. Mon premier essai Y13
    passait sous le mutant (le focus pris à l'ouverture faisait tourner le roving) : il pose
    maintenant le focus ailleurs avant le rendu. Nouvel essai S1 : « En conflit » ne se replie pas
    même au-delà de 20 lignes (le repli d'office l'aurait caché sans chevron pour le rouvrir).
  - **Capture** `modifs-conflits-clavier-ouverture` : prise à l'ouverture, avant toute touche ;
    l'ancienne, prise après ↓↓, devient `clavier-bas-bas`.
  - **Vérifications** :
    - un premier `verify`, lancé pendant les mutants, a eu un rouge dans l'étape Tests, **non
      identifié : sortie perdue** (seule la fin était gardée, et `verify` efface ses journaux) ;
    - puis, mutants arrêtés (charge des autres sessions autour de 30) : `verify` vert, et
      `pnpm test` deux fois vert (10 859 essais chaque fois), sorties complètes dans
      `327-inc1/revue-c-sorties/` ;
    - mutants : 53 lancés (`rev327c/mut6.py`), 51 tués ; Y15 et Y16 survivent par arbitrage ; Y1
      n'a plus d'objet (la règle visée n'existe plus, son cas est T2, tué) ;
    - e2e git, git-irritants, changes, commit-choisi, commit-redige, pr-ci, parcours-matinee, panel :
      16 sur 16 en clair et en sombre, sous le verrou ; contre-épreuve : sans le sélecteur
      `:focus-visible`, l'e2e `git` échoue à l'étape Tab ;
    - captures `327-inc1/revue-c/` regardées en regard de la scène 1 de la maquette.
- 2026-12-05, **incrément 2** (la liste, maquette A) :
  - **Titres de groupe** : casse normale, avec leur compte et leur case (partielle : `indeterminate`
    et `aria-checked="mixed"`). Le titre est l'étiquette de sa case : un clic dessus coche le groupe.
    Collés en haut, opaques, avec un filet et une ombre une fois collés (`scroll-state(stuck)`).
    « Renommés » est un groupe à part (`GitState` `renamed`), comme la maquette.
  - **Rien n'est replié** : `FOLD_FROM`, `foldedByDefault` et tout le repli disparaissent, chevrons
    compris. Écart au plan : la maquette n'a de chevron sur aucun titre, donc le repli au choix part
    aussi (il ne reste aucun geste pour replier).
  - **Clavier** : ↑↓ passent par les cases des titres (une case grisée est sautée), qui suivent le
    roving ; Espace sur un titre coche le groupe ; Maj+Espace sur une ligne coche les fichiers du même
    état (jamais un conflit ni un « apparu depuis »), ou les décoche s'ils le sont tous.
  - **Ligne** : case, `FileIcon` (teinte d'aujourd'hui pour un nouveau ou un supprimé), nom d'une
    seule graisse, dossier (`MiddleCut drop`), puis la barre de taille. Pas de chevron : un clic sur la
    ligne ouvre le diff ; le nom porte `aria-expanded`. Au bout : rien pour une image, « binaire »
    pour un autre binaire. Chiffres à partir de 400 px de vue (requête de conteneur), toujours dans
    l'infobulle de la ligne. « Ouvrir » et « Finder » au bout de la ligne au survol ou au focus (par
    tabulation seulement quand le diff est déplié) ; les chiffres partent alors avec la barre.
  - **Ligne ouverte** : fond léger, le cadre du diff collé dessous, au même bord ; plus de ligne du
    chemin (`git-diff-path`) ni de `useWholeCounts`.
  - **En-tête** : une ligne, la case maîtresse « Tout cocher » (partielle, totaux dans l'infobulle,
    la raison quand elle est grisée, y compris au-delà de 500 fichiers) et le menu « Ranger » (`ListTree`,
    par état ou par dossier). Disparaissent : `SubLine`, `KeysOnce`, « k sur N », les liens « cocher
    les N », le sélecteur segmenté. Écart : « Tout cocher » et « Ranger » restent collés en haut
    (maquette, scène 3), les titres collent dessous. Le compte de l'onglet « Git » était déjà en
    sourdine (`.segmented .count`).
  - **Diff** : le signe (+ ou −) après le numéro, puis « ↪ » et le signe sur chaque ligne de suite
    d'une ligne coupée, mesurées par un seul `ResizeObserver` (repère de fin de texte), hors du texte
    copié ; colonne des numéros élargie de 2ch.
  - **Trouvés aux captures et corrigés** : les rangées collées passaient sur la poignée qui
    redimensionne le panneau (`isolation: isolate` sur l'onglet ; la barre de l'onglet le faisait déjà
    en haut) ; un titre collé passait sur le pupitre (pupitre au-dessus) ; au survol, « +1 » restait
    seul à côté des boutons.
  - **Écarts** : la branche reste dans la barre à toutes les largeurs (la ligne du compte où elle
    passait sous 340 px a disparu ; elle ira dans le pupitre à l'incrément 3). Le CHANGELOG et le
    guide des raccourcis (Espace sur un titre, Maj+Espace) sont pour l'incrément 5, comme prévu.
    L'état vide (scène 4) n'est pas dans cet incrément.
  - **Essais** : `GitListSober.test.tsx` (21, rouges avant le code), `CompactLine.test.tsx` (4,
    rouges sur l'ancien code), `git-list-css.test.ts` (rouges sur l'ancienne feuille) ;
    `GitView.test.tsx`, `GitRow.test.tsx`, `git-sections.test.ts`, `ChangesTab.test.tsx`,
    `focus-ring-css.test.ts`, `diff-compact-css.test.ts` adaptés. Mutants : 48, tous tués
    (`327-inc2/mut/mut7.py`). e2e adaptées : `git` (nouvelle étape « liste de la maquette A »),
    `changes`, `commit-choisi`, `commit-redige`, `parcours-matinee` (« Tout cocher » d'un vrai clic) ;
    `pr-repo.mjs` inchangé (la case maîtresse se clique comme le lien).
  - **Vérifications** (sorties complètes dans `327-inc2/sorties/`) : `verify` vert (955 fichiers,
    10 913 essais, 8 sautés) ; e2e sous le verrou, 13 suites en clair et en sombre : 25 sur 26, le
    rouge nommé (`git` sombre, le filet du titre collé lu avant que l'état `scroll-state` ne se
    mette à jour : défaut de l'essai, corrigé par une attente de cet état), puis `git` rejoué seul,
    2 sur 2 ; contre-épreuve : sans `isolation: isolate`, l'e2e `git` échoue (poignée recouverte).
    Captures `327-inc2/captures/` regardées en regard des scènes 1 à 3 de la maquette, en clair et
    en sombre.
- 2026-12-05, **revue de l'incrément 2** (`revue-327-inc2.md`, à corriger, aucun bloquant) :
  - **M1, tri naturel** : `naturalCompare` (`numeric`, sans la casse) dans les deux modes, fichiers
    et dossiers (`module2` avant `module10`) ; la boîte de choix des commits suit le même ordre.
  - **M2, la ligne courante au clavier garde sa barre** : « Ouvrir » et « Finder » au survol, ou au
    focus des boutons eux-mêmes, plus au focus de la case.
  - **m5, m6** : les boutons et leurs infobulles ne sont montés que pour la ligne survolée ou
    dépliée (plus 1 000 `Tip` à 500 fichiers) ; un `title` vide sur leur conteneur coupe celui de la
    ligne (plus de double infobulle).
  - **m1** : la hauteur du pupitre est mesurée (`--dock-h`, `ResizeObserver`) et donne le
    `scroll-padding-bottom` de l'onglet, au lieu de 140 px fixes.
  - **m2, m3, m4** : « +48 » seul, sans « −0 » (ligne et infobulle) ; un peu d'air entre les
    chiffres et la barre ; « 1 ligne ajoutée, 1 supprimée » (pluriels). La police monospace des
    chiffres est laissée à l'incrément 4.
  - **m7** : les `check(true, …)` du survol, de Maj+Espace et du clavier vérifient l'état réel ; le
    retour sous 400 px vérifie que les chiffres partent.
  - **m8** : la préférence `gitKeysSeen` (légende du clavier, retirée à l'inc. 2) est retirée ;
    une valeur déjà enregistrée reste dans `extra`, sans effet.
  - **m9** : les étapes de la liste quittent `e2e/suites/git.mjs` pour `e2e/git-liste.mjs`.
  - **m5 (mesure)** : une étape e2e à 497 fichiers compte en images (`requestAnimationFrame`) le
    premier rendu, « Tout cocher » et 20 × ↓, bornés ; les mesures sont dans le rapport.
  - **m10** : la branche a quitté la rangée Conversation | Git à l'incrément 3.
  - **m12** : Maj+Espace dit pourquoi il ne fait rien (tour en cours, plus de 500 fichiers), au
    lecteur d'écran.
  - **m11, à décider par Jérôme** : le repli au choix a disparu avec les chevrons (maquette) ; en
    mode Dossier à 500 fichiers, plus rien ne se replie.
- 2026-12-05, **incrément 3** (le pupitre, maquette A, scène 5) :
  - **Toujours un champ** : étiquette « Message du commit », puis `GitBranch` et la branche (police
    d'interface, coupée avec « … », entière en infobulle, une ligne à 320 px), texte d'exemple ; le
    champ est là même rien de coché, jamais grisé. Un seul anneau au focus, qui remplace la bordure.
  - **« ✦ Rédiger »**, puis « ✦ Rédiger à nouveau » après une réponse. Pendant la rédaction, le
    sujet de l'agent arrive dans le champ, en lecture seule (`aria-busy`), avec l'indicateur et
    « Arrêter » ; un message déjà retouché reste modifiable, la réponse attend un clic.
  - **Le flux** : le main envoie le sujet reçu jusqu'ici à chaque morceau qui le change
    (`commit:draftText`, `draftSoFar`) ; scénario factice `message-commit-flux` (un mot toutes les
    600 ms).
  - **« Committer ⌘↩ »**, sans nombre ; ⌘↩ sans opacité, mesuré à 4,81:1 dans l'e2e. Seul
    « Committer » se grise, sa raison en infobulle (rien de coché, l'agent rédige, message vide…).
  - **Plus de jeton « type: »** ; le format reste dans Réglages. « Rédigé par… » et les longs avis
    de l'agent quittent le pupitre : la raison d'un échec, ou des cases changées depuis la réponse,
    est dans l'infobulle de « ✦ Rédiger à nouveau ».
  - **Sans agent connecté** (état `needs-action`, `error`, `read-only`) : un vrai champ, « ✦ Rédiger »
    grisé avec « Agent factice n'est pas connecté. », aucune rédaction ne part ; un message écrit à
    la main se committe (e2e `commit-redige`, scénario `connexion-terminal`).
  - **La branche** quitte la rangée Conversation | Git : dans l'étiquette du pupitre (la barre du
    worktree la montre déjà).
  - **Écarts** : le « ↪ » de suite, prévu ici, est fait à l'incrément 2. L'étape « message à la main
    sans agent » est dans `commit-redige` plutôt que dans `auth` ou un `parcours-*`.
  - **Essais** : `CommitDockSober.test.tsx` (11, rouges avant le code), le flux côté main (rouge
    sur l'ancien service), `git-dock-css.test.ts` (rouges sur l'ancienne feuille), le scénario
    factice ; 31 mutants (`327-inc3/mut/mut8.py`), tous tués après trois essais de plus.
- 2026-12-05, **incrément 4** (couleurs d'ajout et de suppression), selon la nouvelle méthode
  (essais simples rouges puis verts, `verify` une fois, e2e touchées en clair et en sombre, quelques
  captures, sans mutants) :
  - **Jetons** `--add`, `--del`, `--add-text`, `--del-text`, et `--diff-new` / `--diff-old`
    recalculés : les valeurs de la planche pour Clair et Sombre ; pour Noir, Fjord, Fjord nuit,
    Aurore et Aurore nuit, les mêmes teintes, la luminosité poussée vers le texte de la palette
    jusqu'aux seuils (`diffColors`, `fit`). `--ok` et `--err` sont inchangés.
  - **Essai** `themes-diff-colors.test.ts`, pour les 7 palettes : cases ≥ 3:1 et chiffres ≥ 4,5:1
    sur le fond et la surface, chiffres ≥ 4,5:1 sur les fonds de diff ; vert contre rouge ≥ 3,5:1
    en protanopie simulée, ≥ 2,4:1 en vision normale et en deutéranopie (Machado, sévérité 1,0).
    Les couples de `theme-pairs.ts` suivent : `ok` et `err` ne sont plus mesurés sur les fonds de
    diff, `addText` et `delText` le sont.
  - **Endroits** : barre de taille, chiffres (`.diff-added`, `.diff-removed`, donc aussi les totaux
    des tours et des sous-tâches), nom barré d'un supprimé (2 px), icône d'un nouveau ou d'un
    supprimé, mots du mode Dossier, badges de la vue Conversation, lignes et marques du diff,
    `.diff-badge`, blocs de diff du fil (`.hljs-addition`, `.hljs-deletion` et leurs liserés).
  - **Forme** : case pleine pour un ajout (en `box-shadow`, gardée en couleurs forcées), contour de
    1,6 px pour une suppression, petite case grise sinon ; signe + ou − en couleur dans la gouttière
    du diff, à la place des filets, gris après « ↪ ». Couleurs forcées : `CanvasText` plein ou en
    contour, `GrayText` pour le reste (non essayé sous Windows en contraste élevé : à faire).
  - **Case partielle** : un carré plein centré dans la vue Git, à la place du « − » de la case
    native.
  - **Frontière** : aucun filtre ni mélange sur la page, et aucun de ces jetons sur webview,
    iframe, image, vidéo ou canvas (essai CSS).
  - **Écart** : la coloration syntaxique sur `--diff-new` / `--diff-old` n'est pas mesurée. Les
    diffs de l'app n'ont pas de coloration syntaxique (le surlignage de `CompactLine` est celui des
    morceaux changés) ; mesurée, elle aurait échoué sur plusieurs palettes, sans rien d'affiché.
- 2026-12-05, **lot de la vue Modifications** (branche `1.4-327-lot`, depuis `1.4` à `825cdca7`,
  après la fiche 329), décisions de Jérôme :
  - **« apparu depuis » devient un point** : un rond plein de 7 px à l'accent après le nom,
    « nouveau » au survol (`title`) et pour le lecteur d'écran (`role="img"`, `aria-label`, et dans
    le nom de la case) ; le paragraphe « N fichiers sont apparus… » est retiré, ses clés aussi
    (`appearedHint`, `appearedNote_*`). La raison de « Tout cocher » grisé dit « Fichiers
    nouveaux : à cocher un par un. » Comportement inchangé : jamais coché d'office, laissé de côté
    par « Tout cocher » et les cases de groupe. Lisible en protanopie par la forme (un rond, quand la
    barre n'a que des cases) et la luminosité : l'accent est à 3:1 au moins sur le fond et les
    surfaces, pour chaque palette et chaque accent, en protanopie et deutéranopie simulées (essai
    dans `themes-diff-colors.test.ts`, vert d'emblée : il garde la couleur existante). Couleurs
    forcées : `CanvasText`.
  - **Bas de la liste et pupitre** (vu par le lead sur les captures e2e de `1.4`) : liste longue
    non défilée, la ligne juste au-dessus du pupitre était coupée net à mi-hauteur. Le pupitre
    porte maintenant un fondu du fond au-dessus de lui (une ombre `0 -22px 14px -6px var(--bg)`,
    23 px, opaque sur les 9 derniers) : la ligne coupée s'efface, jamais une demi-ligne nette. La
    liste laisse 28 px en bas, pour qu'au bout du défilement la dernière ligne finisse au-dessus
    du fondu (garde e2e à l'étape des 497 fichiers). Écart : en couleurs forcées, les ombres
    tombent, la coupe redevient nette.
  - **Mineurs en lot** : cadre du diff d'un seul tenant avec la ligne ouverte (fait) ; chiffres
    monospace et anneaux gardés comme la maquette ; m11 toujours à décider par Jérôme.
- 2026-12-06 (fiche 246, décision de l'utilisateur) : la rédaction par l'agent ne part plus
  qu'au clic sur « ✦ Rédiger » ; cocher des fichiers ne la lance jamais (coût d'une session à
  part). Conséquence pour l'incrément 3 : « un message déjà retouché reste modifiable, la réponse
  attend un clic » ne vaut plus dans le pupitre — le clic sur « ✦ Rédiger » remplace la retouche
  par la rédaction demandée, et l'avis « Utiliser sa proposition » du pupitre est retiré.
