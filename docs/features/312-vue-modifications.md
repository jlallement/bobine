# 312 — Vue Modifications : le pupitre, le message de commit, « Pousser » et « Publier »

- **Statut** : fait, en relecture — en grande partie remplacée par la fiche 329 (git light)
- **Dépend de** : 110, 123, 244, 246, 287, 300
- **Agents** : aucun. Tout passe par git ; seule la vérification du message rédigé par l'agent
  (fiche 246) vaut pour les deux agents (ADR-0011).
- **Décision** : ADR-0081 (pousser et publier depuis Bobine, sobrement).

## Pourquoi

À la recette de la 1.3, un testeur a commité des fichiers qu'il n'avait jamais vus : la vue Git
cochait tout d'office, `.env.local` compris, et un fichier écrit par l'agent pendant la relecture
partait avec le reste. Le message proposé reprenait un titre de conversation en français, coupé.
Une fois le commit fait, il fallait un terminal pour pousser.

La 1.4 refait la vue (V1, « le pupitre ») : rien n'est coché, les fichiers sont rangés par état,
le message est proposé par Bobine d'après les fichiers cochés, et le cas simple de la poussée se
fait d'un clic. Dès que ça se complique, Bobine passe la main à l'éditeur ou au terminal.

Références : maquettes `docs/maquettes/1.4-git/` (`index.html`, `note-fiche.md`), revue UX
(`revue-ux-vue-git-1.4.md`, décisions D1 à D10, S1 à S8), feuille de route 1.4 (P3).

## Critères d'acceptation

### Socle (E1 à E4)

- [x] **E1** : pendant un tour qui écrit dans le dossier, « Committer » et « Pousser » sont grisés,
      avec la raison dessous ; le main refuse aussi (`changes:commit`, `worktree:commit`,
      `changes:push`).
- [x] **E2** : « secret ? » (`looksSecret`) sur la ligne ; coché, un avertissement au-dessus du
      bouton, qui ne bloque pas.
- [x] **E3** : un fichier apparu après l'ouverture n'est jamais coché ; il porte « apparu depuis »
      jusqu'au commit, et l'en-tête le dit une fois.
- [x] **E4** : au-delà de 500 fichiers, « 500 premiers fichiers sur T : committez le reste depuis
      un terminal » ; plus aucun « tout » (case de section, « cocher les N », ⌘A).

### La vue (V1)

- [x] Rien n'est coché à l'ouverture ; sections Modifiés, Nouveaux, Supprimés (une section vide
      n'est pas montrée), sans lettre M/U/D ; une section de plus de 20 lignes est repliée d'office.
- [x] Chevron sur la ligne, et clic sur le nom : le diff se déplie sur place, chemin complet et
      `+a −d` en tête ; pas d'aperçu au survol.
- [x] « cocher les N » et la case de section seulement sur une section dépliée (grisés sinon,
      infobulle « Dépliez pour cocher ») ; ⌘A ne coche que les lignes affichées.
- [x] Dossier gris coupé au milieu d'après la largeur **mesurée** (« packages/…/src/ »), entier au
      survol ; un chemin qui tient s'affiche en entier.
- [x] Barre de taille (5 cases, échelle log) ; `+a −d` au survol de la barre, et sur chaque ligne à
      partir de 440 px de panneau (requête de conteneur).
- [x] Bascule « État | Dossier », non mémorisée : la vue s'ouvre toujours sur « État ». Mode
      Dossier : titres plats (« (racine) » d'abord), mot d'état (« nouveau », « supprimé » barré,
      « renommé »), « dont n nouveaux » dans l'en-tête.
- [x] « Tout cocher » visible dans la ligne d'état (« rien de coché · Tout cocher »), « Tout
      décocher » quand tout ce qui est affiché l'est ; seulement ce qui est affiché (sections
      dépliées, jamais un fichier « apparu depuis »), comme ⌘A ; absent au-delà de 500 fichiers ;
      grisé sans rien à cocher et pendant un tour ; même règle en mode Dossier (décision du
      2026-12-01, revue B).
- [x] Pupitre vide : une seule phrase. Légende du clavier à la première ouverture seulement (croix),
      ensuite dans Réglages › Raccourcis clavier.
- [x] En-tête sur une rangée : vues, branche, icône de l'éditeur (infobulle « Ouvrir dans
      <éditeur> » ; terminal sans éditeur), « Faire relire », « Actualiser ».
- [x] « Committer d'abord » (`CommitChooser`) suit la même règle : rien de coché, rangé par état.

### Le message (P3)

- [x] Réglages › Général › Message de commit : « Conventional Commits » (activé), « Gitmoji »
      (désactivé), aperçu en direct, « Rédigé par l'agent » (activé). Pour toute l'app.
- [x] `proposeCommitMessage(files, style)` : le sujet seul, en anglais, d'après les fichiers cochés
      (`add` / `update` / `remove`, trois noms au plus puis « and N more ») ; type `feat` s'il y a un
      nouveau fichier de code, `docs` ou `test` si tous le sont, `chore` sinon ; portée = dossier
      commun net ; gitmoji après le type.
- [x] La réponse de l'agent remplace le sujet tant que l'utilisateur n'y a pas touché ; remise au
      format (type, gitmoji), jamais rejetée. Le champ reste modifiable pendant la rédaction.
- [x] Pastille du format par l'exemple (`type:`, `✨`, `Aa`) qui mène au réglage.

### « Pousser » et « Publier la branche »

- [x] « Pousser » seulement avec une branche suivie et `ahead > 0`, hors worktree.
- [x] « Publier » seulement sans branche suivie et avec **un seul** distant ; plusieurs distants :
      la commande à copier ; aucun : rien. `refs/remotes/<distant>/<branche>` lu sans `fetch` :
      « Suivre <distant>/<branche> et pousser » si elle existe, sinon « Publier sur <distant> »
      (jamais « Crée ») ; confirmation en place pour `main`, `master`, `develop`.
- [x] `git push --porcelain`, `LANGUAGE=C`, `LC_ALL=C`, `GIT_TERMINAL_PROMPT=0`, 180 s, dans la file
      git du dépôt ; jamais de forçage, `pull`, `fetch`, `--no-verify`.
- [x] Succès en vert, « Défaire » disparaît ; tout refus : une phrase, « Ouvrir dans <éditeur> »
      avant la sortie, `git pull` à copier pour « fetch first », la sortie de git entière
      (`pre`, fondu à droite, `redact`), « Pousser » en contour.
- [x] Retard au dernier `fetch` : une phrase de prudence seulement.

### Essais

- [x] Unitaires : classement par état et par dossier, E3, E4, coupe au milieu, message proposé
      (toutes les combinaisons), remise au format de la réponse de l'agent, E1 côté main.
- [x] « Pousser » et « Publier » contre un `origin` nu local : succès, refus `fetch first`, crochet
      `pre-push` qui échoue, deux distants (pas de bouton), référence distante existante.
- [x] e2e `commit-choisi`, `worktree-cycle`, `git` revus (ils supposaient « tout coché ») ; une
      étape dans le parcours concerné.
- [x] Scénarios d'agent factice pour chaque état de la vue.

## Plan

Fichiers neufs (aucune dépendance ajoutée) :

- `src/shared/commit-message.ts` (+ test) : `CommitStyle`, `proposeCommitMessage(files, style)`,
  `conformCommitMessage(message, files, style)` (remise au format de la réponse de l'agent),
  `formatSample(style)`, gitmoji par type.
- `src/shared/git-sections.ts` (+ test) : `sectionsByState`, `sectionsByFolder`, `middleCut`,
  `sizeBar`, `appearedSince` (E3), constantes `FOLD_FROM = 20`, `MAX_FILES = 500`.
- `src/shared/git-push.ts` (+ test) : `PushState` (ce que la vue sait de la branche : suivie,
  avance, retard, distants, référence distante), `PushOutcome`, `pushRefusal(stderr)` (le genre de
  refus d'après la sortie `--porcelain`), branches principales.
- `src/main/changes/folder-push.ts` (+ test sur dépôts jetables et `origin` nu) : `pushState`,
  `push`, `publish` ; `git` avec l'environnement fixé, dans la `RepoQueue` du dépôt.
- `src/renderer/src/components/panel/git/` : `GitView.tsx` (zones 2 et 3), `GitSection.tsx`,
  `GitRow.tsx`, `CommitDock.tsx` (zone 4 : sujet, pastille, « secret ? », Committer), `PushRow.tsx`
  (Pousser, Publier, refus), `useGitSelection.ts` (cases, E3, E4, ⌘A), `git-view.css`.

Fichiers modifiés :

- `src/main/changes/worktree-ipc.ts` : E1 (`assertFolderIdle` pour `changes:commit` et
  `worktree:commit`), canaux `changes:pushState`, `changes:push`.
- `src/main/changes/git.ts` : total réel au-delà de 500 (`total`).
- `src/shared/changes.ts`, `src/shared/ipc.ts`, `src/preload/api.ts`.
- `src/shared/preferences.ts` : `commitConventional` (vrai), `commitGitmoji` (faux).
- `src/shared/commit-draft.ts`, `src/main/conversations/commit-draft.ts` : consigne au format
  choisi, repli = `proposeCommitMessage`.
- `CommitForm.tsx`, `useCommitDraft.ts` : proposition de Bobine tout de suite, réponse de l'agent
  qui la remplace tant que le champ n'est pas touché.
- `ChangesTab.tsx`, `ChangesBars.tsx` (icône de l'éditeur), `FolderCommitBar.tsx` (remplacé par le
  pupitre), `CommitChooser.tsx` (rien de coché, rangé par état).
- `GeneralSettings.tsx`, raccourcis clavier, `fr.json`, `en.json`.
- Agent factice : scénarios `git-etats`, `git-apparu`, `git-500`, `git-tour-long`.
- e2e : `commit-choisi`, `worktree-cycle`, `git` ; captures.

Étapes (un commit chacune, `verify` vert) : 1. message proposé et réglages ; 2. classement et
sélection (shared) ; 3. E1 côté main ; 4. pousser et publier côté main ; 5. la vue ; 6. le
pupitre et la poussée dans la vue ; 7. `CommitChooser` ; 8. scénarios, e2e, captures ; 9. fiche,
ADR, CHANGELOG.

## Journal

- 2026-12-01 : fiche et plan écrits d'après les maquettes validées (`1.4-maquettes-git`).
- 2026-12-01 : fait, en neuf commits sur `1.4-312`.
  - **Message (P3)** : `shared/commit-message.ts` (`proposeCommitMessage`, `conformCommitMessage`,
    `styleInstruction`) ; préférences `commitConventional`, `commitGitmoji` ; Réglages › Général ›
    Message de commit (aperçu en direct) ; `useCommitMessage` partagé par le pupitre, la barre du
    worktree et « Committer d'abord ». Le repli de la fiche 246 (`fallbackCommitMessage`, avec son
    corps listant les fichiers) est remplacé par la proposition de Bobine, sans corps.
  - **Main** : `folder-push.ts` (état de la branche sans réseau, `push`, `publish`),
    `folder-push-ipc.ts` (canaux `changes:pushState`, `changes:push`, `changes:publish`, E1),
    `git.ts` (`total` au-delà de 500). La file git du dépôt (`RepoQueue.inRepo`) sert aux fusions
    et aux poussées. ADR-0081.
  - **Vue** : `components/panel/git/` (`GitView`, `GitList`, `CommitDock`, `PushRow`,
    `MiddleCut`), `git-view.css` ; `shared/git-sections.ts` (rangement, coupe au milieu, barre de
    taille, cases) ; icône de l'éditeur dans l'en-tête (`ChangesBars`), terminal sans éditeur.
    `FolderCommitBar` retiré. « Committer d'abord » : rien de coché, rangé par état, « tout
    cocher » seulement liste dépliée.
  - **Clavier** : ↑ ↓, Espace, → ←, ⌘A (lignes affichées), ⌘↩ ; listés dans Réglages ›
    Raccourcis clavier et la page du guide (générée).
  - **Agent factice** : étape `remove-file`, scénarios `git-etats`, `git-monorepo`, `git-apparu`,
    `git-500`, `git-tour-long` (`docs/mock-agent.md`).
  - **Essais** : unitaires (message, sections, poussée, refus, E1 sur dépôt jetable, `origin` nu
    local : succès, `fetch first`, crochet `pre-push`, deux distants, référence distante, `main`
    confirmé), composants (`GitView.test.tsx`, 24 essais) ; e2e `git` (publier, pousser, refus
    `fetch first` contre un `origin` nu local, E3), `commit-choisi`, `worktree-cycle` revus.

- 2026-12-01 (décision de l'utilisateur) : « Tout cocher » visible dans la ligne d'état
  (`git-check-shown`), essais de composants et captures `312-*-10-tout-cocher`.

- 2026-12-01 (règle absolue de l'utilisateur : ne jamais perdre de code, ne jamais effacer ni
  réécrire sur un distant) : essai d'invariant `folder-push-invariant.test.ts`, contre un `origin`
  nu local. Après chaque opération de la vue (commit, « Défaire », « Pousser », « Publier »,
  réussis ou refusés, dont une branche distante qui a divergé), aucune référence distante n'a
  disparu ni reculé, aucun commit atteignable ne l'est plus (sauf celui que « Défaire » annonce,
  ses modifications gardées), et aucune commande lancée ne force, ne supprime ni ne pousse en `+`
  ou `:`. « Publier » ne lance qu'un `git push --porcelain -u <distant> refs/heads/<branche>`.
  Hors de cette fiche, le nettoyage d'un worktree après une PR fusionnée supprime encore la branche
  distante (`deleteRemoteBranch`, `--force-with-lease`, fiche 176 et revue 0.9.1, D19) : non
  modifié ici. Réglé par la fiche 316 (décision de l'utilisateur, 2026-12-01 : Bobine ne supprime
  plus jamais de branche distante ; essai statique contre tout `push --delete` ou forcé dans `src/`).

- 2026-12-01 : revue B (code et concurrence, `revue-312-B-code.md`), tout corrigé, chaque point
  avec un essai rouge sur l'état d'avant, puis vert :
  1. « Pousser » ne va que là où `git push` irait : distant hors de `git remote` (branche qui suit
     une branche locale), `pushRemote`, `remote.pushDefault`, `remote.<r>.push` ou `@{push}` ≠
     `@{upstream}` : pas de bouton, `git push` à copier ; revérifié dans la file. Essai
     d'invariant : fork, Gerrit, `--track main` (une poussée ne fait jamais avancer une branche
     locale).
  2. Commit et « Défaire » dans la file du dépôt (E1 vérifié là) ; « Défaire » pendant une
     poussée attend sa fin, puis refuse (essai avec un crochet `pre-push` lent). Un seul état
     occupé dans la vue.
  3. Un texte tapé avant le départ différé de la rédaction n'est jamais remplacé.
  4. Gestes groupés sans les fichiers « apparus depuis » ; aucun « tout » au-delà de 500.
  5. Un succès de poussée se remet à zéro quand un commit arrive d'ailleurs.
  6. Commandes à copier citées pour le shell, une par distant (Bobine ne choisit pas).
  7. Déductions du message (`.txt`, `src/doc/`, `test_*.py`, `*Test.java`), gitmoji entier
     (sélecteur de variante), pas de type doublé, une URL n'est pas un type.
  8. « Remis » remis à zéro au tour suivant ; la borne de « Ce tour » envoyée au main, comparée
     et refusée si elle diffère ; clés fixes dans le pupitre ; relectures avec génération et
     moins fréquentes ; E1 avec chemins réels et revérifié dans la file ; refus locaux classés à
     part ; le refus « rien à pousser » est dit.
  9. e2e `git` (« apparu depuis » non pris par « Tout cocher ») et `commit-redige` (libellé du
     pupitre) de nouveau significatives.
  « Committer d'abord » (`commitMain`) reste hors de la file : il précède une fusion qui la prend
  elle-même, une file imbriquée bloquerait.

- 2026-12-01 : revue A (perte et distant, `revue-312-A-perte.md`). Essai d'invariant par l'IPC
  (`folder-push-invariant-ipc.test.ts`) : deux conversations, garde E1 exercée, relevé du dossier
  de travail et de l'index avant et après ; rouge avant correction (A1, A2, F1 par lien sur les
  sources d'avant la revue B ; D1, D2, D3 ×2, D4, F1 casse, `pre-commit` sur la tête d'avant la
  revue A), vert après.
  - A1, A2 : pas de « Pousser » vers une branche suivie d'un autre nom ni vers une branche locale :
    la commande à copier.
  - « Défaire » (`undo-commit.ts`) : écriture atomique `update-ref HEAD <parent> <hash>` (un commit
    de l'agent arrivé entre-temps n'est jamais défait à sa place, D3), E1 sur les deux canaux,
    refus d'un commit publié sur n'importe quelle branche distante (D4), d'un commit de fusion
    (D1), et une phrase claire pour le premier commit (D2).
  - E1 : chemins réels des deux côtés, casse ignorée sous macOS (F1).
  - « Ce tour » : borne affichée comparée par le main (revue B, 9), et refus pendant un tour (R2).
    La borne est l'index du début du tour, qui change dès qu'un message part, comme l'identité du
    message demandée.
  - Un crochet `pre-commit` qui ajoute un fichier non coché : le commit le rend (`extra`), le
    pupitre le dit à côté de « Défaire ».
  - « Remis » propre au tour : déjà fait par la revue B (8).

- 2026-12-01 : revue C (interface, `revue-312-C-ui.md`, sans pilote) :
  - le pupitre n'a qu'une action principale : avec des fichiers cochés, le message et
    « Committer » ; « Pousser » ou « Publier » quand rien n'est coché ; hauteur bornée (45 % de la
    fenêtre, défilement) ;
  - le message de l'agent : le sujet seul (D5), son corps gardé à part (`reply`) pour le journal ;
  - liste accessible : le clavier est sur la case, au nom complet (fichier, état, taille,
    repères, diff déplié ou replié), une case à la fois dans l'ordre de tabulation, → et ←
    annoncés (`aria-live`) ;
  - anneau de focus dans le champ du message ;
  - plus de surcouche au survol : « Ouvrir » et « Finder » en tête du diff déplié ;
  - légende du clavier sans « ⌘↩ » (il est sur le bouton) ;
  - mode Dossier : le compte collé au titre ; icône ↗ dans la carte de refus ; roues arrêtées par
    « Réduire les animations » ; « Publier » reste à droite (110 px) ; branche masquée sous 6ch ;
    fondu de la sortie de git seulement s'il y a du défilement.

- **Secondes revues A, B et C** (2026-12-01, tête `b83b0e0d`) :
  - A, 3a : « Ce tour » désigné par son **rang** (nombre de messages envoyés avant lui) et
    l'heure de son message, plus par l'index : les avis `local` du renderer décalaient l'index et
    faisaient refuser l'annulation (R7, R8 repris dans `branching.test.ts`) ;
  - A, 3c : `extra` ne résout que le dossier d'un fichier coché, jamais le fichier : un lien
    symbolique coché n'est plus annoncé « committé en plus » (G1) ;
  - A, invariant : `folder-push-invariant-ipc.test.ts` relève avant et après **chaque** opération
    toutes les références du dossier et du distant (branches, suivis, étiquettes, `HEAD`),
    l'ensemble des commits atteignables des deux côtés (par hash), le contenu de chaque fichier
    (ignorés compris) et l'index ; seul ce qui est annoncé bouge, seul le commit défait cesse
    d'être atteignable ; la fiche 320 y est ; une perte simulée y est bien attrapée ;
  - A, mineurs : chemins en minuscules seulement sur un volume qui ignore la casse (même fichier
    dans l'autre casse) ; refus propre au cas `redirected` (« ne se pousse pas d'ici ») ;
  - B, R1 : sans branche suivie, avec `remote.<r>.push` (Gerrit), la commande à copier est
    `git push` seul (un refspec en ligne de commande ignorerait la configuration), avec sa phrase ;
    essai qui la joue contre un `origin` nu : elle arrive sur `refs/for/main` ;
  - B, R2 : `pushDefault` ou `pushRemote` égal au distant suivi ne redirige plus ;
  - B, R3 : E1 ne résout que les conversations au travail ;
  - B, 3 : « Committer d'abord » (`commitMain`, fusion d'une fille et fusions en série) passe par
    la file du dépôt, seul, et y revérifie E1 en chemins réels ; essais de course rouges sans la
    file (une fusion qui a mis de côté, un tour parti pendant l'attente) ;
  - B, 7 : seuls les types connus sont des types (« Note: tweak » n'en est pas un) ;
  - C : focus sur « Défaire » après le commit, sur « Annuler » dans la confirmation de `main` puis
    de retour sur le bouton ; message non retouché remis au format quand le format change, plus de
    ligne de l'agent si la rédaction est coupée ; dernier commit et « Défaire » gardés quand la
    vue se démonte ; gestes de section grisés pendant un tour, pas de « cocher les 0 », phrase E3
    complétée ; confirmation de `main` déjà publiée au verbe du bouton (« Pousser main ») ; total
    réel sur l'onglet Git ; coupe au milieu avec 2 px de marge et repli « … » ; diff en retrait
    sous le nom, tête centrée ; « apparu depuis » à 5,1:1 au moins (calculé, trois thèmes, toutes
    les couleurs d'accent) ; fondu en bas du pupitre qui défile ; sortie de git défilable au
    clavier ; phrase « Commit défait » entière ; « dont n nouveaux » d'un tenant ; `code` à la
    taille de sa phrase ; un seul anneau de focus ; « Copier » souligné sous le texte ; liste
    bornée à 760 px dans un panneau agrandi.
  - C, A en direct (pilote, captures « après » des points A, B, E, F, G, H, J dans les trois
    thèmes) : la vraie cause du dossier rogné était la mesure, pas la marge. Le raccourci `font`
    calculé vaut `""` quand `font-variant-ligatures` est posée : le canevas mesurait en police par
    défaut. La police est recomposée (`fontOf`, essai), et un titre du mode Dossier, à sa taille,
    mesure aussi la place libre de sa rangée (sinon il tombait à « … ») ; fondu du pupitre porté
    à 32 px pour être vu.
- 2026-12-02, troisième revue (en direct, tête `1b9d08b6`) : A à Q validés ; restaient R1 à R6.
  - R2 : un tour de ce dossier (E1) rend « vu » ce qui est listé pendant le tour, à sa fin, et dans
    la première liste relue après la fin (ses dernières écritures) ; « apparu depuis » ne marque
    plus que ce qui arrive pendant la relecture, tour fini. « Tout décocher » dès que tout ce qui
    se coche d'un geste l'est, même à la main ; une case ou « Tout cocher » grisés disent pourquoi
    (« à cocher un par un », « dépliez pour cocher », le tour).
  - R1 : `GitChanges` porte `head` ; le dernier commit (et « Commit défait ») est rattaché à la
    branche et à `HEAD` (`settleLastCommit`, pur) : la liste d'avant le geste est attendue, le
    dépôt laissé par le geste est daté, tout autre état l'efface, aussi au retour sur la vue. L'issue
    d'une poussée (refus, erreur, succès) part quand la branche ou `HEAD` change.
  - R3 : « Défaire » rend « vus » les fichiers du commit défait (cochés et ajoutés par un crochet).
  - R4 : « Committer d'abord » coupe le dossier au milieu (`MiddleCut`, comme la vue).
  - R5 : en-tête, sections, lignes et pupitre bornés au même bord droit (mesuré à 980 px :
    « Tout cocher » et « cocher les N » au même pixel, pupitre et têtes de section aussi).
  - R6 : cadre du diff au bord des barres (marge droite 8 px, mesurée au pixel) ; dans le pupitre, la
    sortie de git ne défile plus qu'en largeur (un seul défilement, vu avec 44 lignes) ; ligne de
    l'agent en `text-wrap: pretty` (« 1 file » ensemble en anglais à 340 px).
  - Vu en direct en plus : le fondu du pupitre (G) faisait lui-même déborder le pupitre de 10 px,
    si bien qu'il restait sur « Committer » une fois le pupitre redevenu court (après un refus
    long, par exemple). Il ne prend plus de place (marges égales à sa hauteur).
- 2026-12-02, contre-revue code v3 (perte, concurrence) : A et B validés ; quatre points.
  - 1 : la file du dépôt a pour clé le chemin réel (natif) du dossier git commun : une conversation
    ouverte par un lien ou dans une autre casse, une mère ouverte par un lien et ses filles, ont la
    même file ; « Défaire » ne défait plus un commit qu'une autre conversation pousse.
  - 2 : `realpathSync.native` dans `realFile` et `realDir` : plus de fichier coché annoncé
    « committé en plus » dans un dossier ouvert dans une autre casse.
  - 3 : « Pousser » et « Publier » passent `--no-follow-tags --recurse-submodules=check` : la
    branche, et rien d'autre, quelle que soit la configuration (`push.followTags`,
    `push.recurseSubmodules`).
  - 4 : le hash annoncé est celui du commit fait (sur la lignée de `HEAD`, celui dont le premier
    parent est la tête d'avant) ; si un autre est venu derrière (crochet post-commit, agent),
    `undoable: false` et « Défaire » n'est pas proposé (pupitre et barre du worktree).
  - Essais : `repo-spelling.test.ts` (lien, casse, mère par un lien contre fille, `extra`,
    étiquettes, crochet post-commit), rouges avant les correctifs ; vue : note sans « Défaire ».
- 2026-12-02, contre-revue code v4 : fusionnable ; une retouche. Si la tête d'avant le commit
  n'est pas retrouvée sur la lignée de `HEAD`, le commit est annoncé sans « Défaire »
  (`undoable: false`) au lieu de prendre `HEAD` pour lui. Essai rouge sans la retouche.
- 2026-12-02, quatrième revue (en direct, `d6d22ba4`) : R1 à R6 validés ; deux points.
  - R7 : après la fin du tour, seule la liste lue *pour* la fin du tour devient « vue ».
    `ChangesTab` repère la fin (statut « au travail » → prêt) et marque d'un jeton la lecture
    qu'elle déclenche (`turnEndRead`) ; `useSeen` n'absorbe que la liste qui apporte un jeton
    nouveau, plus « la première liste relue après la fin ». Ce délai venait d'un état E1 du dépôt
    relu après la fin du tour : la liste de fin arrivait « pendant le tour » et la lecture
    suivante, même minutes plus tard, était absorbée. Vu en direct : fichier écrit 3 s après le
    tour, « Actualiser » : « apparu depuis ». Essais : vue (rouge avec l'ancien `useSeen`) et
    onglet (rouge sans le jeton).
  - R8 : en-tête de « Committer d'abord » sur une ligne à 340 px : compte et « Tout afficher » en
    `nowrap`, sans l'espaceur (son écart renvoyait le lien à la ligne) ; à 280 px, « Tout
    afficher » passe entier à la ligne suivante.
- 2026-12-02, bloquant de la revue adversariale de la 316, reporté ici : une poussée sans `:` (ou
  `git push` nu) prend sa destination **et son `+`** dans `remote.<r>.push`, qu'un agent peut
  écrire ; `+refs/heads/bobine/x:refs/heads/main` faisait reculer `main` du distant, code 0.
  - « Pousser » et « Publier » écrivent toujours `refs/heads/<b>:refs/heads/<b>` sans `+` (la
    destination vérifiée, plus relue de la configuration après la vérification).
  - Commandes à copier : jamais `git push` nu. Le main écrit la commande d'une poussée que la
    configuration règle (`configPush`) : le distant désigné (`pushRemote`, `pushDefault`, sinon
    celui de la branche), ses `remote.<r>.push` repris seulement si chacun est sans `+` ni motif,
    de `HEAD` ou de la branche vers `refs/for/…` ou la branche du même nom (Gerrit,
    `safePushRefspecs`), sinon la branche sous son nom. Configuration douteuse (un `+`, une autre
    branche, un distant inconnu) : `configUnsafe`, une phrase, et la branche seule à copier.
    Plusieurs distants : `git push -u <r> <b>:<b>`.
  - Essais : `folder-push-hostile.test.ts` (configuration posée au dernier moment ou déjà là :
    `remote.<r>.push` avec `+`, `push.default=matching`, `remote.<r>.mirror`, `pushDefault`,
    `pushRemote` ; les commandes proposées jouées contre le distant ; invariant : aucune référence
    distante ne recule ni ne disparaît), `safePushRefspecs` ; rouge avant le correctif.
- 2026-12-02, cinquième revue (en direct, `f6c49d11`) : R7, R8 validés ; R9. Un fichier déjà
  « apparu » quand un tour commence le reste, pendant le tour et à sa fin (`useSeen`, `held`),
  hors des gestes groupés ; il ne perd son repère qu'au commit, ou coché à la main (relu). Essai
  rouge avec l'ancien `useSeen`.
- 2026-12-02, sixième revue (en direct, `4463c6d6`) : R9, R2, R7 validés ; refus de configuration
  hostile juste. Deux finitions.
  - H1 : toute commande à copier (plusieurs distants, configuration, `git pull` d'un refus) se lit
    en entier : sous la phrase, alignée à gauche, « Copier » sur la même ligne, coupure permise
    après `/` et `:` (`<wbr>`), jamais tronquée. Vu à 339 et 459 px, en français et en anglais.
  - H2 : la phrase nomme la clé en cause, en code (`remote.origin.push`, `remote.pushDefault`,
    `branch.<b>.pushRemote`, transmise par le main), et raccourcit.
  - Vu en passant : « Actualiser » ne relisait pas l'état de poussée quand la liste des fichiers ne
    change pas (corrigé à la septième revue, C5).
- 2026-12-02, attaque adversariale des poussées (revue v5, `4463c6d6`) : aucune perte ni action
  distante destructrice (43 cas hostiles, trois situations, invariant sur deux distants). Trois
  retouches faibles :
  - R1 : `--` avant le distant, dans les poussées de Bobine et dans toutes les commandes à copier
    (un distant nommé `--force` reste un nom) ;
  - R2 : une adresse de poussée autre que celle du distant (`remote.<r>.pushurl`,
    `url.<x>.pushInsteadOf`) rend la poussée redirigée : pas de bouton, refus si demandé ;
  - R3 : `git -c push.pushOption= push …` : les options de poussée de la configuration (fusion ou
    suppression automatiques côté serveur) ne partent pas.
  - Essais : R1 à R3 dans `folder-push-hostile.test.ts` (rouges avant) ; l'essai de l'attaque
    repris tel quel (`folder-push-attack.test.ts`, 43 cas).
- 2026-12-02, septième revue (en direct, `3a89d9a0`) : H1, H2 et la poussée redirigée validés.
  C5 : « Actualiser » (compteur passé à la vue) et le retour sur la fenêtre relisent aussi l'état
  de poussée ; une configuration corrigée au terminal est vue sans geste. Essai rouge avant.

- 2026-12-02, chasse UX 1.4, **F21 (bloquant)** : la vue Git est démontée par « Conversation »,
  l'onglet Session ou le panneau masqué, et perdait cases, message retouché et marques « apparu
  depuis ». Désormais gardés par conversation au niveau du module (`git/view-memory.ts`, comme le
  dernier commit ; perdus au rechargement) : `useSelection` (cases, marques reprises par `useSeen`,
  même pendant un tour), `useCommitMessage(…, remember)` (retouche, et réponse de l'agent pour ne
  pas relancer une rédaction qui coûte). Ce qui est arrivé pendant l'absence est « vu », comme à
  une première ouverture (un tour ne marque pas ses propres fichiers). Un coché parti sort des
  cases et c'est dit (« app.js n'a plus de modification : décoché. »), la vue ouverte ou au
  retour ; un geste efface la phrase. En passant : après un commit, la retouche est laissée (le
  message suivant reprenait l'ancien texte). Essais : 4 dans `GitView.test.tsx` (rouges avant),
  étape « Ce tour → panneau masqué → Git → committer » dans l'e2e `git`.
- 2026-12-02, chasse UX 1.4, **F14 (performance)** : lignes mémoïsées (`GitRow.tsx`, gestes
  stables qui lisent les dernières props, liste identique après « Actualiser » sans re-rendu) ;
  au-delà de 1 000 rangées affichées, un diff est rendu par fenêtre (`DiffWindow.tsx`, blocs de
  200 près de l'écran, vides de leur hauteur mesurée ailleurs ; tout rendu pendant une recherche
  dans le fil, la ligne demandée et la remarque en cours toujours rendues ; colonnes de numéros à
  largeur fixe). Vaut aussi pour les diffs du fil. Aucune dépendance ajoutée. Essais :
  `GitRow.test.tsx`, `DiffWindow.test.tsx` (rouges avant).
  Mesures (même dépôt que la chasse : `rewrite.csv` 10 000 lignes de diff, 200 petits fichiers ;
  app buildée, agent factice, deux passages alternés avant/après, machine chargée) :

  | | avant | après |
  |---|---|---|
  | Nœuds après « Afficher tout » | 61 145 | 10 617 |
  | Plus longue tâche pendant « Afficher tout » | 170–208 ms | 0–55 ms |
  | Déplier / replier un petit fichier ensuite | 114–162 ms (tâches de 65–111 ms) | 11–20 ms (aucune tâche longue) |
  | Défilement, par saut de 1 000 px (médiane / pire) | 36–39 / 47–50 ms | 10 / 24–30 ms |
  | Mémoire (Mo, toute l'app) après dépliages / après repli | 998–1 033 / 919–1 028 | 753–765 / 593–757 |

  Les durées absolues diffèrent de celles de la chasse (1,1 à 1,3 s par dépliage, autre façon de
  mesurer) ; l'écart, lui, est d'un ordre de grandeur.

- 2026-12-02, chasse dev 1.4, **F2 (bloquant)** : un fichier non fusionné (`UU`, `AA`, `DU`…)
  est rangé à part, section « En conflit » en tête, pastille rouge « en conflit » ; tant qu'il en
  reste un, le pupitre refuse de committer, le dit, et propose « Ouvrir dans » l'éditeur. Au clic,
  le main revérifie (`changes:commitCheck`, `commit-check.ts`) : les non fusionnés de tout le
  dépôt, et les marqueurs (`<<<<<<< `, `=======`, `>>>>>>> `, le triplet seulement : un titre
  Markdown souligné n'en est pas un) dans les fichiers cochés seuls, jamais un lien, 2 Mo au plus
  chacun ; trouvés, le pupitre les nomme avec leurs lignes et attend « Committer quand même ».
  Écart : `commit --only` refuse un commit partiel pendant une fusion ; l'e2e confirme donc les
  marqueurs sur une note hors fusion. Fichiers git du 316 non touchés. Essais :
  `commit-check.test.ts` (dépôt en conflit réel), 3 dans `GitView.test.tsx` (rouges avant), étape
  `git` de l'e2e.
- 2026-12-02, régressions de `origin/1.4` : `pr-ci`, `pr-ci-sans-ci` et `gitlab` cliquaient
  « Committer » du worktree sans rien cocher ; depuis D1 (rien de coché à l'ouverture) le bouton
  est grisé : parcours mis à jour (`checkAllForCommit` de `e2e/pr-repo.mjs` vérifie d'abord que
  rien n'est coché et que le bouton est grisé, puis « Tout cocher »), rien d'affaibli.
  `relecture-commits` : vrai défaut de l'app, la règle « une seule rangée » de la vue Git
  (`flex-wrap: nowrap`) faisait sortir « Actualiser » du panneau dès l'onglet « Travaux » ; la
  barre passe de nouveau à la ligne. `perf` : n'attend plus 20 000 lignes dans le DOM (rendu par
  fenêtre) mais la dernière, rendue une fois atteinte.
- 2026-12-02, chasse UX 1.4, **F8** : « Annuler » inscrit sur son avis le fichier entier avant et
  après la remise (`restored`) ; `conversationChanges` et `fileChangesSince` le comptent comme une
  modification. « Toute la conversation » part ainsi du disque après l'annulation d'un tour, et son
  « Annuler » remet l'état d'avant la conversation ; la remise ne se défait que si le fichier est
  exactement celui laissé par Bobine (`whole`), jamais par-dessus une retouche de l'utilisateur.
  **F9** : tout remis, une phrase au lieu de « 0 fichier +0 −0 », et « Ce tour » vide le dit.
  Essais : `branching.test.ts` (la garde de la fiche 320 gardée), `TurnScope.test.tsx`.
- 2026-12-02, **F11** : au-delà de 512 Ko, un fichier est montré d'office si son diff fait au plus
  5 000 lignes (`git diff --numstat`) ; sinon la vue dit sa taille, les lignes du diff et la limite,
  et « Afficher quand même » le redemande en entier, jusqu'à 16 Mo. Essais : `git-large.test.ts`
  (rouge avant), `GitDiffLarge.test.tsx`.
- 2026-12-02, **F12** : cause dans l'algorithme de diff, pas dans le comptage : au-delà de la borne
  de Myers (1 000 modifications), tout le milieu passait en « retiré puis ajouté ». Diff ancré sur
  les lignes uniques des deux côtés (plus longue sous-suite croissante), Myers borné entre deux
  ancres, le bloc seulement faute d'ancre. Le lockfile de la chasse compte juste dans le fil, la
  pastille et Conversation, et se lit ligne à ligne. Essais : `diff.test.ts` (rouges avant).

- 2026-12-02, chasse UX 1.4, **F13** : une ligne de plus de 1 000 caractères (code minifié) est
  montrée par un extrait : 60 caractères de part et d'autre du passage qui diffère de la ligne
  d'en face (début et fin communs), le passage surligné (200 caractères au plus), puis « Afficher
  la ligne entière » ; l'extrait passe à la ligne. `shared/long-line.ts`, `LongLine.tsx`. Essais :
  `long-line.test.ts`, `LongLine.test.tsx`. Pas de surlignage mot à mot ailleurs (F16, après la
  bêta).
- 2026-12-02, mineurs de la chasse : **F1** légende du clavier par blocs insécables ; **F2**
  « cocher le fichier » pour une section d'un fichier ; **F3** la branche n'est plus masquée à la
  largeur d'ouverture, mais la barre garde une rangée (affichée sur deux, l'en-tête collé recouvrait
  ce qu'on y amenait, vu par `commit-choisi`) : sous 340 px, la branche passe en tête de la ligne du
  compte de la vue Git (« feat · 2 changements… ») ; **F4** « and N more » seulement
  pour des fichiers du même état, sinon le sujet compté (« update 6 files ») — l'essai qui figeait
  l'ancien sujet est remplacé ; **F5** cases changées après la rédaction : « le message est celui
  de Bobine pour cette sélection » quand le champ suit, l'ancienne phrase seulement s'il est
  retouché ; **F6** case de section indéterminée tant qu'un « apparu » y reste décoché ; **F7**
  commande de publication entière (coupée après `/` et `:`), la phrase « Défaire » seulement
  quand le bouton est montré, pas de note vide ; **F10** refus d'annulation qui nomme le fichier
  et dit que Bobine ne l'a pas remis ; **F20** le coût d'une rédaction à côté des tours (message
  de commit, aparté) est gardé à part (`usage.aside`) et dit dans le détail, l'infobulle de la
  puce l'explique quand aucun message n'est encore parti ; sortie de git d'un refus de poussée
  repliée sous « Sortie de git (N lignes) ».
- 2026-12-02, revue du 316 : à 760 px de fenêtre, « Tout cocher » sortait du panneau de 11 px :
  la rangée « État | Dossier » passe à la ligne, le compte puis « Tout cocher » chacun d'un bloc.
  Vérifié par l'e2e `git` à 760 et 820 px et au panneau minimal (280 px), clair et sombre.

- 2026-12-02, chasse dev 1.4 (vrais modèles) : **F3** la rédaction de l'agent ne repartait qu'au
  premier commit d'une conversation (la réponse gardée devenait « périmée » à chaque nouvelle
  sélection) : elle est oubliée après un commit ou un « Défaire », la sélection suivante a la sienne
  sans clic. **F6** HEAD détachée : le pupitre dit « HEAD détachée : ce commit ne sera sur aucune
  branche » (avec `git switch -c <nom>`), « Committer » grisé, « Committer quand même » explicite ;
  la puce de branche montre « HEAD détachée » (`GitStatus.detached`). Écart : pas de bouton
  « Créer une branche ». Essais : `GitView.test.tsx` (rouges avant), `repo.test.ts`.
- 2026-12-02, **F24** : le refus d'une annulation tient à son choix (« Toute la conversation » /
  « Ce tour ») et à son tour, jamais dans la vue Git, et se ferme d'un clic. Essai :
  `ChangesTab.test.tsx`.
- 2026-12-02, après les e2e : un fichier entièrement remis reste listé « remis » (compté à zéro)
  dans le panneau, sous les deux choix ; ailleurs (pastille, pied du tour) il ne compte plus.
  `perf` (streaming d'un bloc de code > 400 ms) échoue aussi sur `f1d51651` sous la charge du
  moment : préexistant, non lié. E2e des suites touchées (sous le verrou, clair et sombre) : `git`,
  `changes`, `relecture-commits`, `pr-ci`, `pr-ci-sans-ci`, `gitlab`, `commit-choisi`,
  `commit-redige`, `worktree-cycle`, `replay-changes` verts.

- 2026-12-02, auto-relecture (liste avant relecture) du premier incrément, F21 et refus des
  conflits : focus après un « Committer » refusé (marqueurs : « Committer quand même » ; conflit
  trouvé au clic : sa raison), un seul anneau (le champ du message n'a plus l'anneau du pupitre
  entier), un message retouché pour d'autres cochés le dit avec « Reprendre la proposition »,
  « Committer » grisé porte sa raison (infobulle, `aria-description`), pastille « en conflit » à
  4,76:1 en sombre (3,96 avant). Contrastes mesurés dans les quatre thèmes : tous ≥ 4,5:1.

- 2026-12-02, auto-relecture de l'incrément 2 (F8, F11 à F14) : focus gardé sur la ligne du
  fichier après « Remettre » et « Garder » (il partait dans la saisie), sur la case après
  « Afficher quand même », sur la ligne entière après « Afficher la ligne entière », et sur la
  ligne focalisée quand le rendu par fenêtre la défile hors de vue ; une ligne entièrement remise
  dit « remis » sans « +0 −0 » ; lien « Afficher la ligne entière » à 5,69:1 (4,05 avant) ; unités
  de taille identiques dans la phrase et la taille (« ko », « kB »).

- 2026-12-02, revue de l'incrément 1 (`revue-312-inc1-ui.md`), incrément 1b : les cochés sont
  relus pour leurs marqueurs dès qu'ils sont cochés (lecture seule, 250 ms après la dernière
  case), et la ligne porte « marqueurs ? » comme « secret ? » ; l'avertissement des marqueurs
  passe à l'ambre (icône `--warn`, texte `--text-2`), a « Annuler », Échap le ferme (hors
  composition IME), et le focus revient à « Committer » dès qu'il se dégrise ; ses liens ont
  l'anneau commun arrondi. G4 (barre du worktree, « Committer d'abord ») : repris par la fiche 316.

- 2026-12-02, incrément 2b (revue UX de la maquette, `revue-312-2b-maquette.md`, changements 1 à 9) :
  un gros diff se lit à la largeur d'ouverture du panneau (≈ 270 px). La ligne du fichier déplié
  colle sous la barre de l'onglet le temps de son diff, et la suivante la pousse. Le nom y est coupé
  au milieu, sa fin et son extension gardées ; le dossier cède le premier. Les compteurs restent
  entiers (un compteur qui ne tient pas est caché, jamais coupé au milieu). « Agrandir » est une
  icône avec infobulle (« Agrandir le panneau (⇧⌘J) ») au-delà de 200 lignes ou d'une ligne de plus
  de 160 caractères, sous 400 px ; après, le focus revient au chevron. Le diff compact a un seul
  défilement (celui du panneau), les lignes repliées avec un retrait suspendu, une colonne de
  numéros (aucun sur une ligne retirée, l'ancien en infobulle ; 11 px, `--text-2` sur les lignes
  colorées), un filet de couleur. Retirée et ajoutée de même rang alternent par paires dans un bloc
  de même taille ; les jetons qui diffèrent sont en `<del>` barré et `<ins>` souligné, sur des
  jetons `--diff-mark-old/new` dérivés à 25 % (un seul style avec F13). Le surligné est borné
  (2 000 caractères par paire, 5 000 paires par fichier, 400 jetons par côté, 60 % de ligne changée,
  coupé avant la sous-suite commune quand les deux lignes n'ont rien en commun) ; une empreinte
  changée ne surligne que ses caractères. Seules les fins de ligne ou des blancs changés : une
  phrase et « Afficher le détail ». La copie rend l'ordre de git avec les signes ; le lecteur
  d'écran entend « Retirée, ligne 141 : ». Essai de coût en opérations (10 000 lignes) et essai de
  cascade (`diff-compact-css.test.ts`).

- 2026-12-02, revue de l'utilisateur sur l'avertissement des marqueurs (« des écrans simples, pas
  des usines ») : une phrase sur une ligne (« NOTES.md (ligne 3) : marqueurs de conflit. »),
  « Annuler » et « Committer quand même » en vrais boutons `btn small` de même hauteur, à droite,
  aucun plein (contour ambré pour l'action risquée) ; HEAD détachée de même. Un seul avis à la fois
  au-dessus de « Committer » : conflit, marqueurs, HEAD détachée, blocage, secret, message retouché,
  ligne de l'agent. Sous la ligne collée d'un fichier déplié, le chemin tient sur une ligne, coupé
  au milieu.

- 2026-12-02, revue du build v3 du 2b : la colonne des numéros prenait la moitié de la table quand
  le diff commençait par une ligne repliée « ⋯ » (mise en page fixe réglée par la première
  rangée) ; largeurs fixées par un `<colgroup>`, mesurées par l'e2e `git`. Les lignes peuvent passer
  à la ligne après `. , ; ( [ {` et `/` (`<wbr>`), plus au milieu de `account.id`.

### Écarts au plan et aux maquettes

- **Gestes groupés** (revue B, 4) : « Tout cocher », ⌘A, la case de section et « cocher les N »
  ne cochent que les lignes affichées, jamais un fichier « apparu depuis » (à cocher un par un) ;
  au-delà de 500 fichiers, aucun d'eux (ADR-0081 § 1, E4).
- **E1 dans un worktree** : `worktree:commit` refuse pendant le tour de la conversation du
  worktree ou d'une conversation dont le dossier est dans le worktree, pas pendant un tour du
  dossier principal (ce que ferait `assertFolderIdle`, qui regarde la racine du dépôt) : un commit
  dans le worktree ne touche pas le dossier principal. Hors worktree, la racine du dépôt compte.
- **Worktree** : la liste (zones 2 et 3) est la nouvelle ; le commit reste dans la barre du cycle
  (fiche 110), sans pupitre ni « Pousser » (Q8).
- **Rédaction par l'agent** : elle part quand les cases n'ont pas bougé depuis 1,2 s (on coche un
  fichier après l'autre), une seule fois ; ensuite « Rédiger à nouveau » (chaque rédaction coûte).
  *Remplacé le 2026-12-06 (fiche 246) : elle ne part plus qu'au clic sur « ✦ Rédiger ».*
  Le champ reste modifiable pendant la rédaction ; une réponse arrivée après une retouche attend
  (« Utiliser sa proposition »).
- **« Tout est commité »** : la vue garde la phrase de la 1.3 (« Aucune modification depuis le
  dernier commit. »), sans « Dernier commit 3f2a91c, il y a 2 min » : Bobine ne lit pas encore le
  dernier commit. Le pupitre y montre « Pousser » s'il y a des commits en avance.
- **Totaux de l'en-tête au-delà de 500** : `+a −d` additionne les 500 fichiers listés, pas le
  total réel.
- **Dernier commit gardé** (seconde revue C, D ; troisième revue, R1) : en mémoire par
  conversation, perdu au rechargement de la fenêtre ; oublié dès que la branche ou `HEAD` n'est
  plus celle qu'il a laissée.
- **Ligne de l'agent quand les cases changent** (seconde revue C, B) : elle reste (« Les fichiers
  cochés ont changé depuis la rédaction » et « Rédiger à nouveau ») : c'est le seul moyen de
  relancer une rédaction ; elle disparaît quand la rédaction est coupée ou le format changé.
- **Cas Gerrit** (seconde revue B, R1 ; revue de la 316) : la commande proposée n'est plus
  `git push` seul mais la configuration réécrite en entier (`git push origin HEAD:refs/for/main`) ;
  Bobine ne la lance pas, comme avant.
- **Corps du message** (seconde revue B, R4) : seul le sujet de la réponse de l'agent entre dans
  le commit (D5, revue C) ; la fiche 246 gardait le corps.
- **Raccourcis** : la légende ajoute ⌘↩ ; dans le guide, ils tombent dans le tableau des
  raccourcis de l'interface (« Vue Git : … »).
- **Feuille de route** : elle disait « gitmoji toujours proposé » ; la décision D4 (gitmoji
  désactivé par défaut) l'emporte.
- **2b, la vue Git seulement** : la mise en page compacte (paires alternées, une colonne de
  numéros, lignes repliées) est celle de la vue Git ; les diffs du fil et de « Conversation »
  gardent leur tableau. Le surligné dans la ligne et ses jetons sont communs.
- **2b, seconde ligne du fichier** : sous la ligne collée reste une ligne avec le chemin entier et
  « Ouvrir » / « Finder » (ses compteurs sont partis sur la ligne collée) ; pas de second chevron.
- **2b, retrait suspendu** plafonné à 40 caractères d'indentation (la revue disait la moitié de la
  largeur ; le CSS prend le plus petit des deux).
- **2b, « Agrandir »** : « une ligne repliée sur plus de deux lignes à l'écran » est approché par
  « une ligne de plus de 160 caractères » (calculé sans mise en page).
