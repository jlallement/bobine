# 110 — Cycle complet des worktrees et sortie git

- **Statut** : fait — en grande partie remplacée par la fiche 329 (git light)
- **Dépend de** : 021 (récapitulatif des modifications), 036 (worktrees), 080 (journal), 097
  (conversations filles) — décision : ADR-0022 (proposé)
- **Agents** : les deux. Tout passe par `git` en ligne de commande dans le main process et par un
  message ordinaire à l'agent ; aucun code propre à un agent (ADR-0011).

## Pourquoi

Une conversation en worktree (fiche 036) ou une fille (fiche 097) travaille sur sa branche, et
l'app en montre le diff. Mais pour que ce travail revienne dans `main`, il faut aujourd'hui ouvrir
un terminal : committer, pousser, fusionner, nettoyer. C'est le point 8 de la feuille de route de
l'audit du 2026-10-21 (section 9) : **le travail de l'agent revient dans `main` sans terminal**.

## Ce que l'app fait déjà (relu le 2026-10-21)

- **Création** (`main/changes/worktrees.ts`, `Worktrees.create`) : « Nouvelle conversation dans un
  worktree » dans le menu du dossier, si le dossier est dans un dépôt git avec au moins un commit.
  `git worktree add -b bobine/<date>-<heure>-<hasard> <dépôt>/.worktrees/<nom> HEAD` ;
  `/.worktrees/` exclu localement ; un sous-dossier garde son chemin relatif. La conversation
  retient `worktree: { root, path, branch, base }` (`base` : le commit de départ, pour compter les
  commits de la branche). Rien n'est dit de ce commit dans le fil, ni des modifications non
  commitées du dossier d'origine, qui ne sont pas dans le worktree.
- **Filles** (`conversations/children.ts`) : « Lancer en parallèle… » et `start_child` créent la
  fille par le même `createInWorktree` ; la mère reçoit un compte rendu (branche, fichiers) et
  `child_status` dit « its branch is not merged ».
- **Diff** (`panel/ChangesTab.tsx`, `main/changes/git.ts`) : onglet « Modifications », vue
  « Conversation » (diffs ACP) et vue « Git » (`git status` / `git diff HEAD` du dossier, diff par
  fichier à la demande, « Ouvrir », « Afficher dans le Finder », remarques sur les lignes). Aucune
  action git : ni commit, ni poussée (la vue « Git » avec commit et PR de la fiche 037 a été
  retirée par la fiche 049).
- **Suppression** (`ConversationMenu.tsx`, `Worktrees.status / remove`) : la confirmation dit les
  modifications non commitées et les commits de la branche ; « Supprimer aussi le worktree et la
  branche » coché seulement s'il n'y a rien à perdre ; un worktree jamais touché disparaît à la
  fermeture de l'app. Un worktree dont la conversation a été supprimée sans cette case reste sur le
  disque, invisible depuis l'app.
- **Branche** : montrée sous la zone de saisie (`ComposerContext`) et dans la liste (icône).

## Critères d'acceptation

- [x] **Départ explicite** : à la création d'un worktree (conversation ou fille), le fil dit de
      quelle branche et de quel commit il part (hash court, date, sujet). Si le dossier d'origine
      a des modifications non commitées, un avis le dit : elles ne sont pas dans le worktree.
      La même information est rappelée en tête de la vue « Git » du worktree.
      Pour une **fille**, c'est dit aussi avant son lancement, avec le choix « Committer
      d'abord » / « Partir quand même » (et l'avis en lecture seule pour un `@rôle`), puis rappelé
      dans la mère : fiche 240, ADR-0055.
- [x] **Commit** depuis la vue « Git » du worktree : les fichiers ont une case (toutes cochées au
      départ) ; « Committer » propose un message dérivé du titre de la conversation et des
      fichiers (Conventional Commits, sans appel à l'agent), modifiable ; seuls les fichiers cochés
      sont commités ; le commit fait est montré, avec « Annuler » (`git reset --soft`) tant que
      rien d'autre n'a été fait.
- [x] **PR** : si `gh` est installé et authentifié (détecté, jamais requis), « Ouvrir une PR »
      pousse la branche sur le dépôt distant, crée la PR (titre et corps proposés, modifiables)
      vers la branche de base, et affiche le lien. Sinon, une phrase dit ce qui manque (`gh`
      absent, non connecté, pas de dépôt distant, rien à pousser).
- [x] **Fusion assistée** : « Fusionner dans <base> » ramène la base dans le worktree puis avance
      la base (fast-forward) ; dit si c'était un fast-forward ou une fusion. Les conflits sont
      listés fichier par fichier, avec « Laisser l'agent résoudre » (message générique à la
      conversation : fichiers en conflit, consigne de retirer les marqueurs sans committer) qui
      retente à la fin de son tour, « Réessayer » et « Abandonner » (`git merge --abort`).
      Refusé clairement s'il reste des modifications non commitées.
- [x] **Nettoyage** : après la fusion, « Nettoyer » archive la conversation (qui continue dans le
      dossier principal si on la ressort), supprime le worktree et la branche. Réglages › Agents et
      dossiers liste les worktrees orphelins (dossier `.worktrees/` sans conversation) avec
      « Nettoyer ».
- [x] Toute commande git passe par le main process, est journalisée dans `agents.log` (niveau
      Détaillé, fiche 080) ; rien n'est lancé depuis le renderer.
- [x] Tests unitaires sur des dépôts git jetables : commit (fichiers cochés, message, annulation),
      fusion fast-forward, fusion avec commit sur la base, conflit (abandon, résolution puis
      reprise), PR (`gh` simulé), nettoyage et orphelins.
- [x] Testé contre l'agent factice : scénario `conflits` (résout un conflit dans README.md) ; suite
      e2e `worktree-cycle` (clair, sombre, `--lang en`), captures regardées.

## Plan

### Choix (ADR-0022, proposé)

La fusion se fait **dans le worktree d'abord** : `git merge <base>` dans le worktree, puis la base
est avancée en fast-forward (`git merge --ff-only` dans le dépôt principal si la base y est
extraite, sinon `git branch -f`). Les conflits apparaissent donc dans le dossier où l'agent
travaille, et « Laisser l'agent résoudre » est un simple message. Le dépôt principal n'est jamais
laissé avec des marqueurs de conflit. Alternative écartée : fusionner dans le dépôt principal
(`git merge <branche>` à la racine), qui met les conflits hors de portée de l'agent et salit le
dossier de l'utilisateur.

### Fichiers

- `src/shared/worktree-cycle.ts` (nouveau) : types (`WorktreeCycleView`, `MergeOutcome`,
  `PrOutcome`, `OrphanWorktree`), `proposeCommitMessage(title, files)`, `proposePr(title,
  commits, files)`, `conflictPrompt(base, branch, files)` (anglais, ADR-0014),
  `hasConflictMarkers(text)`. Tests.
- `src/main/changes/worktrees.ts` : `create` relève aussi la branche de départ, la date et le sujet
  du commit, et le nombre de modifications non commitées du dossier d'origine.
- `src/main/changes/worktree-cycle.ts` (nouveau) : `WorktreeCycle` (`Run` injecté) : `info`,
  `commit`, `undoCommit`, `merge`, `mergeContinue`, `mergeAbort`, `pullRequest` (`gh`), `cleanup`
  (suppression), `orphans`, `removeOrphan`. Chaque commande git dans `agents.log`. Tests sur
  dépôts jetables.
- `src/main/changes/worktree-ipc.ts` (nouveau) : canaux `worktree:*` (`ipc.ts` est à son
  plafond), comme `childHandlers`.
- `src/main/conversations/store.ts` : `worktree` gagne `baseBranch`, `baseDate`, `baseSubject`,
  `dirtyAtStart` (facultatifs : les anciens enregistrements restent lus).
- `src/main/conversations/manager.ts` : avis de départ dans le fil à la création ;
  `leaveWorktree(id)` (archive, dossier principal, plus de worktree) pour le nettoyage.
- `src/shared/ipc.ts`, `src/preload/api.ts`, `src/main/index.ts` : canaux, API, branchement.
- `src/renderer/src/components/panel/WorktreeBar.tsx` (nouveau) : départ, commit (message
  proposé), PR, fusion, conflits, nettoyage ; `ChangesTab.tsx` : cases à cocher dans la vue
  « Git » d'un worktree et la barre.
- `src/renderer/src/components/settings/AgentsSettings.tsx` : « Worktrees orphelins ».
- `src/mock-agent/scenarios.mts` : scénario `conflits`.
- `e2e/suites/worktree-cycle.mjs` (nouveau), `e2e/run.mjs`.
- `fr.json` / `en.json`, `docs/mock-agent.md`, `docs/architecture.md`, `CHANGELOG*.md`.

### Hors périmètre

- Rebase, squash, choix du type de fusion : fast-forward si possible, sinon un commit de fusion.
- PR sans `gh` (API GitHub, `glab`) : une phrase dit ce qui manque.
- Fusionner une branche dont la base est extraite dans un autre worktree : refusé avec la raison.

## Journal

- 2026-10-21 — Fiche créée après relecture de l'existant (036, 097, 021, 049). Plan ci-dessus.
- 2026-10-21 — **Fait**, selon le plan, sur la branche du worktree (pas de fusion dans `main`).
  - **Main** : `changes/worktree-cycle.ts` (`WorktreeCycle`), `changes/worktree-ipc.ts` (canaux
    `worktree:*`, `worktreeCycleDeps` pour `index.ts` à son plafond de lignes), `Worktrees.create`
    relève le départ, `ConversationManager.worktreeOf / worktreePaths / leaveWorktree`, avis de
    départ posés dans le fil à la création (`worktreeStartNotices`, avant le premier message :
    un brouillon les garde en mémoire et les écrit avec le fil au premier message). Pour tenir le
    plafond de `manager.ts` (1050 lignes), `summaryOf` et `motherOf` sont sortis dans
    `conversations/helpers.ts`.
  - **Renderer** : `panel/WorktreeBar.tsx` (barre, formulaires et note en trois composants ;
    « ce qui bloque » calculé par `prBlocker` / `mergeBlocker` de `shared/worktree-cycle.ts`),
    cases à cocher de la vue « Git » de `ChangesTab` (celles décochées sont retenues, un nouveau
    fichier est coché), `useWorktreeCycle`, `settings/OrphanWorktrees.tsx` (Réglages › Agents et
    dossiers, entrée de la recherche des réglages).
  - **Message de commit proposé** : type deviné (`docs` si tous les fichiers sont de la doc,
    `test` si tous des tests, `fix` si le titre parle de correction, sinon `feat`), sujet = titre
    de la conversation en minuscule initiale coupé à 60 caractères, corps = liste des fichiers
    avec leur état. PR : titre de la conversation, corps = commits et fichiers.
  - **Essais** : `shared/worktree-cycle.test.ts` (textes, blocages), `changes/worktree-cycle.test.ts`
    (dépôts jetables : départ, commit des fichiers cochés, annulation, fast-forward, commit de
    fusion, conflit abandonné puis résolu, base non extraite, base dans un autre worktree, dépôt
    principal avec modifications qui chevauchent, PR par `gh` simulé dont PR déjà là et ce qui
    manque, orphelins), `changes/worktree-ipc.test.ts` (arguments, « Laisser l'agent résoudre »
    = consigne puis reprise, nettoyage, dépôts des orphelins), scénario `conflits` de l'agent
    factice (`mock-agent.test.ts`), `children.test.ts` ajusté (l'avis de départ précède la
    consigne de la fille). Suite e2e `worktree-cycle` : clair, sombre et `--lang en` ; captures
    `110-worktree-depart` à `116-worktrees-orphelins` regardées. Suites touchées relancées :
    `changes`, `parallel`, `filles`, `settings`, `auth`, `git`.
  - **Écarts et limites** :
    - « Ouvrir une PR » n'a pas été essayé contre GitHub (pas de PR réelle) : `gh` est simulé
      dans les tests ; la suite e2e vérifie seulement le blocage avec sa raison, qui dépend de la
      machine (`gh` absent, non connecté, ou pas de dépôt distant : le PATH du shell de connexion
      est repris par l'app, fiche 004).
    - Le nettoyage archive la conversation (son agent est arrêté) ; ressortie, elle continue dans
      le dossier principal avec son fil (ADR-0021), sans sa session de worktree.
    - « Annuler » un commit n'est proposé que pour le dernier commit fait depuis la barre, tant
      qu'il n'est pas dans la base ; une PR ou une poussée ne s'annulent pas.
    - Après « Laisser l'agent résoudre », si l'agent a committé lui-même la fusion, l'app
      avance la base sans redemander.
    - ADR-0022 reste **proposé** : le choix « la base entre dans le worktree, puis avance en
      fast-forward » est à valider.
- 2026-10-23 — **Écart (fiche 123)** : « Fusionner » vérifie d'abord le dossier principal (refus
  d'avance avec les fichiers, « Committer d'abord », « Mettre de côté »), les erreurs de git sont
  montrées en entier, et « Committer » / « Défaire » existent aussi hors worktree (même code).
- 2026-10-23 (écart, fiche 126) : « Nettoyer » un worktree orphelin (Réglages) demande
  confirmation dans la ligne, avec ce qui sera perdu ; le titre de conversation repris par le
  message de commit proposé n'est plus coupé au milieu d'un mot.
- 2026-11-07 (0.11, D4, trouvé en recette réelle : le commit a932731 annonçait README.md qu'il ne
  contenait pas) : le message proposé suit les cases cochées tant qu'il n'est pas retouché
  (`CommitForm` reçoit la proposition du moment ; retouché, le texte de l'utilisateur reste) ;
  curseur à la fin ; sujet honnête : le titre de la conversation s'il tient en entier (60
  caractères), sinon un résumé des fichiers cochés (« update app.js », « add 4 files in
  src/panel », `honestSubject` / `filesSubject`). Apparence inchangée. Essais :
  `worktree-cycle.test.ts`, `CommitBars.test.tsx`, e2e `git` (cocher puis décocher pendant que le
  formulaire est ouvert, curseur).

- 2026-11-25 (évaluation réelle de la 1.2.0-beta.1, E3, fix17) : le commit de fusion d'une fille
  s'intitulait « Merge branch 'master' into bobine/… » et avait la branche de la fille pour premier
  parent (la base entre dans le worktree, où les conflits se résolvent, puis avance jusqu'à lui) :
  l'historique `--first-parent` de la base passait par la fille. Le commit fait dans le worktree
  est désormais récrit avant que la base n'avance (`mergeIntoBase`, `changes/git.ts`) : même
  arbre, la base en premier parent, « Merge branch '<branche>' into <base> ». Chemin inchangé
  (conflits résolus dans le worktree par la fille, avance rapide de la base). « Relire les
  commits » suit le premier parent : il voit la fusion comme un commit, comme une fusion faite à la
  main ; l'essai `relecture-commits` garde la forme d'avant (historiques existants). Le commit récrit
  ne repasse pas par les crochets git de commit (`commit-tree`) ; la signature suit
  `commit.gpgSign`. Essais : `worktree-cycle.test.ts` (titre et parents, sans conflit et après
  conflit résolu ; rouges avant).
  - Repli (relecture) : la récriture ne fait jamais échouer la fusion. Le commit récrit est relu
    avant toute écriture (`rev-parse <commit>^{tree} ^1 ^2` : même arbre que le commit d'origine,
    la base puis la branche pour parents) ; la seule écriture est `update-ref HEAD <récrit>
    <origine>`, conditionnée à l'ancien commit. À la moindre erreur (récriture refusée, signature
    impossible, dépôt inattendu, arbre différent), le commit de fusion d'origine est gardé tel quel
    (ancien titre, même arbre) et la base avance jusqu'à lui comme avant ; un WARN le dit au journal.
    Essais : récriture forcée en échec (`commit-tree` refusé : fusion faite, ancien titre, base au
    bout de la branche, rien en cours ; rouge sans le repli) ; `commit.gpgSign=true` avec un
    programme de signature en échec : git refuse déjà le commit de fusion lui-même, avant toute
    récriture — refus net, ni la base ni la branche n'avancent (comportement d'avant, gardé).
- 2026-11-25 (E3, suite) : « Nettoyer » sur une fille ouverte ouvrait une conversation vide (agent
  arrêté) à sa place (0.9.1, D21). Désormais, quand la conversation active qui part (archivée,
  nettoyée, supprimée) est une fille, sa mère est montrée si elle est là, ni brouillon ni archivée
  (`shownMother`, `helpers.ts`) ; sinon, comme avant, une nouvelle conversation dans le dépôt
  principal. Essai `manager.test.ts` (rouge avant).
- 2026-11-25 (recette, N1) : « Nettoyer » d'une fille avec une modification non commitée (un test de
  17 lignes, absent de la branche de travail) posait la même question qu'un worktree propre, et le
  clic l'aurait supprimé (`worktrees.remove(..., { force: true })`). Désormais la question dit le
  nombre de fichiers non commités qui seraient perdus, et « Garder » devient le bouton principal, qui
  prend le focus (même si le compte arrive après l'ouverture). Commits non fusionnés : « Nettoyer »
  n'est proposé qu'une fois la branche fusionnée (en local ou par une PR), cas sans objet. Rien à
  perdre : question inchangée. Essais `WorktreeBar.test.tsx` (rouge avant), e2e `worktree-cycle`
  (capture `115b-worktree-nettoyer-non-commite`, rouge avant).
- 2026-11-26 (fix20, CI Linux du commit candidat de la 1.2.0-beta.2) : `fatal: a branch named
  'bobine/…' already exists` à la création d'un worktree. Le nom est la minute puis deux octets tirés
  au hasard : deux worktrees du même dépôt dans la même minute (« Tout lancer » de cinq tâches
  filles, ou l'essai `family-delete`) pouvaient tirer le même nom (1 sur 65 536 par paire), et
  `Worktrees.create` échouait. Désormais (`addFresh`) : branche ou dossier déjà là, un autre tirage,
  cinq au plus ; perdu entre la vérification et `git worktree add` (créations simultanées), de même.
  Format des noms inchangé. Essais `worktrees.test.ts` : tirage forcé en collision, deux créations
  simultanées au même premier tirage, collisions à chaque tirage (refus clair).
