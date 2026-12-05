# 327 — Vue Modifications › Git sobre (maquette A)

- **Statut** : à faire. Plan écrit, aucun code avant que Jérôme valide les captures finales de A.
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
- [ ] **Titres de groupe** en casse normale (En conflit, Modifiés, Renommés, Nouveaux, Supprimés),
      avec leur compte. Ils restent collés en haut au défilement, opaques sur toute la largeur, avec
      un filet et une ombre ; aucune ligne coupée ne reste lisible dessous. Rien n'est jamais replié
      d'office : la règle des 20 fichiers (`FOLD_FROM`) disparaît.
- [ ] **Case de groupe** : elle coche tout le groupe, et elle est partielle s'il ne l'est qu'en
      partie, comme la case maîtresse (`aria-checked="mixed"`).
  - Au clavier, Espace sur le titre ; Maj+Espace sur une ligne coche tous les fichiers du même état.
  - Les liens « cocher les N » et « cocher le fichier » disparaissent.
- [ ] **Ligne** : case, puis icône de type (`FileIcon` de l'onglet Fichiers, sans nouvelle
      dépendance), nom, dossier en sourdine (retiré s'il ne tient pas, sans « … » orphelin), puis
      les 5 cases vertes et rouges de la barre de taille.
  - Une seule graisse pour les noms.
  - Pas de chevron : un clic sur la ligne ouvre le diff.
- [ ] **Chiffres** « +6 −6 » à côté des cases quand le panneau fait au moins 400 px ; plus étroit,
      dans l'infobulle de la ligne.
  - Une image (png, jpg, gif, svg, webp…) n'a rien au bout de sa ligne.
  - Un autre fichier binaire affiche « binaire ».
- [ ] **Ligne ouverte** : un fond très léger, continu avec le cadre du diff collé dessous, sans
      aucun décalage. Les cases restent alignées au pixel sur toutes les lignes.
  - « Ouvrir » et « Finder » apparaissent au bout de la ligne au survol ou au focus, au lieu de la
    ligne du chemin sous la ligne ouverte.
- [ ] **En-tête sur une ligne** : case maîtresse avec son libellé « Tout cocher » (le clic coche ou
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
- [ ] **Le champ a toujours l'air d'un champ**, agent connecté ou non et même quand rien n'est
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
- [ ] **L'agent aide sans prendre la place** : l'action libellée « ✦ Rédiger » (« ✦ Rédiger à
      nouveau » après une réponse).
  - Pendant la rédaction, le texte arrive dans le champ, en lecture seule (`aria-busy`), avec
    l'indicateur et « Arrêter » dessous.
  - Sans agent, « ✦ Rédiger » est grisé, la raison en infobulle (« Bob n'est pas connecté »).
  - La ligne « Rédigé par … » et le long avis « Agent factice demande une action… » disparaissent
    du pupitre.
- [ ] **Pas de jeton de format** (« type: ») dans le pupitre : le format se règle dans Réglages ›
      Général (décision de Jérôme, 2026-12-05).
- [ ] `⌘↩` dans « Committer » sans opacité : contraste ≥ 4,5:1 en clair et en sombre (bouton mesuré
      dans la maquette : 4,81 et 6,08).

Le diff :
- [ ] **Suite d'une ligne coupée** : un « ↪ » discret (`--muted`) dans la gouttière, devant chaque
      ligne de suite, en plus du retrait aligné et de la coupure après la ponctuation (décision de
      Jérôme, 2026-12-05). Pas dans le texte copié.

Les couleurs d'ajout et de suppression (variante c, choisie par Jérôme le 2026-12-05) :
- [ ] Ajout et suppression se distinguent pour les trois daltonismes (deutéranopie, protanopie,
      tritanopie), par la couleur et la forme, pas par la seule teinte.
  - **Couleur** : bleu pour l'ajout, orange pour la suppression.
  - **Forme** : case pleine (ajout), case en contour (suppression), petite case grise (reste) ;
    signes + et − dans la gouttière du diff, à la place du filet coloré.
  - **Règle** : une suppression n'est jamais pleine. L'orange plein reste à l'accent de l'app ;
    aucune luminosité ne sépare l'orange de suppression de l'accent ni de l'ambre des
    avertissements.
- [ ] Jetons dédiés pour les 7 palettes. `--ok` et `--err` restent au succès et à l'erreur.
- [ ] Contrastes mesurés sur le fond réel : case ≥ 3:1, chiffre ≥ 4,5:1, en clair et en sombre,
      simulations comprises (planche `maquettes-modifs/couleurs.html`).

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

### Incrément 4 — couleurs d'ajout et de suppression (variante c)

Référence : planche `~/Dev/bobine-oss-wt/maquettes-modifs/couleurs.html` et relecture
`relecture-couleurs.md`.

**Jetons**, dans `src/shared/themes.ts` (champs du type de palette), générés pour les 7 palettes
par `scripts/themes-css.mts` (`themes.generated.css`).

| jeton | rôle | Clair | Sombre |
|---|---|---|---|
| `--add` | case d'ajout pleine, souligné | #0d2b62 | #e2efff |
| `--del` | contour de la case de suppression | #c27b00 | #c0660e |
| `--add-text` | chiffres, signe +, icône d'un nouveau | #0d2b62 | #add2fd |
| `--del-text` | chiffres, signe −, barré, icône d'un supprimé | #9a4a00 | #ffb380 |
| `--diff-new` | fond d'une ligne ajoutée (recalculé) | #d3e2fa | #24426e |
| `--diff-old` | fond d'une ligne retirée (recalculé) | #fcebd2 | #3a2913 |

Valeurs réglées pour la protanopie (Jérôme, forte protanopie, test du 2026-12-05) et relues
(`maquettes-modifs/relecture-protanopie.md`). En protanopie simulée, l'écart ajout/suppression
passe de 2,03 à 3,26 en clair et de 3,38 à 4,26 en sombre. Dans les quatre visions (normale,
protanopie, deutéranopie, tritanopie), les cases restent ≥ 3:1 entre elles et sur le fond, et les
chiffres ≥ 4,5:1.

Les marques dans la ligne (`--diff-mark-new` / `--diff-mark-old`, fiche 312) sont dérivées de
`--add` / `--del`. Pour Noir, Fjord, Fjord nuit, Aurore et Aurore nuit : mêmes teintes, luminosités
recalculées sur le fond de chaque palette (case ≥ 3:1, chiffre ≥ 4,5:1). Le calcul est fait par le
générateur, et un essai l'encadre.

**Lignes de diff coupées** : le « ↪ » de suite est suivi du signe répété en gris (+ ou −) ; sans
lui, seul le fond disait « retiré » sur ces lignes.

**Case partielle** : la case native partielle porte un « − », le signe de la suppression (relecture
protanopie, mineur). À remplacer par un glyphe propre à l'état partiel : un carré plein centré.

**Règle de forme** : une suppression n'est jamais pleine. Case en contour (1,6 px, 1 px sous
2 dppx), signe −, barré de 2 px en `--del-text` ; jamais un aplat `--del` seul.

**Endroits remplacés d'un coup** :

| Endroit | Fichiers | Ce qui change |
|---|---|---|
| Vue Git | `git-view.css`, `panel/git/GitRow.tsx` | barre de taille (`.git-bar i.a` → case pleine `--add`, `i.d` → contour `--del`, vides en petite case grise) ; chiffres `diff-added` / `diff-removed` ; nom barré d'un supprimé (`.git-word.deleted`) ; icône d'un nouveau ou d'un supprimé |
| Vue Conversation | `styles.css`, `panel/ChangesList.tsx` | `.changes-badge.add` / `.del` |
| Diffs en tableau | `styles.css`, `thread/DiffView.tsx`, `thread/CompactLine.tsx` | `tr.diff-add` / `tr.diff-del`, signes + et − dans la gouttière à la place des filets, marques `ins` / `del.diff-changed`, `.diff-badge` |
| Relecture | `panel/ReviewFileDiff.tsx` | même tableau de diff |
| Totaux de lignes | `common/LineTotals.tsx`, `thread/Subtasks.tsx` | chiffres +N −N des tours, de l'en-tête, des sous-tâches |
| Blocs ```diff du fil | `syntax.css` | `.hljs-addition` / `.hljs-deletion` et leurs liserés : signe en tête de ligne, déjà là |

**Essais** :
- un essai de cascade, sur le modèle de `diff-lines-css.test.ts` : aucune règle d'ajout ou de
  suppression (sélecteurs `add`, `del`, `added`, `removed`, `addition`, `deletion`, `git-bar`)
  n'utilise plus `--ok`, `--err`, `--ok-soft` ou `--err-soft` ;
- un essai de `themes.ts` : pour chaque palette, case ≥ 3:1 et chiffre ≥ 4,5:1 sur le fond.

e2e : `diff-lines` et les suites qui vérifient un rendu sombre (catalogue `dark`). Tout fichier de
thème touché fait jouer le sombre partout (ADR-0071). Captures : les 7 palettes, avec les
simulations de la planche pour le clair et le sombre.

### Incrément 5 — clore

- `docs/architecture.md` si la structure des composants bouge (retrait de `KeysOnce`, de
  `SubLine`) ; `CHANGELOG.md` et `CHANGELOG.en.md` ; guide des raccourcis (« Vue Git » : Espace sur
  un titre de groupe, Maj+Espace).
- Captures du build en regard de la maquette A.
- `./scripts/verify` une fois ; puis les e2e nommées ci-dessus sous `avec-verrou-e2e.sh`, et sur
  GitHub (`e2e.yml`, macOS et Linux).

Aucune nouvelle dépendance : `FileIcon` et les icônes lucide (`ListTree`, `Loader2`) sont déjà dans
l'app.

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
