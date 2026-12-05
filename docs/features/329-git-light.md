# 329 — Git light : Bobine voit, committe et crée le worktree d'une fille ; le reste va à l'agent

- **Statut** : fait, en relecture du tech lead (décision de Jérôme du 2026-12-05 : « fais le
  ménage », sur l'inventaire `inventaire-git.md` hors dépôt). Décision : [ADR-0085](../adr/0085-git-light.md).
- **Dépend de** : 327 (vue Git sobre, fusionnée dans 1.4 d'abord)
- **Agents** : les deux. Ce qui disparaît est générique ; le remplacement passe par l'agent de la
  conversation (ADR-0011).

## Pourquoi

Le git de Bobine est devenu un client git : ≈ 28k lignes de prod et ≈ 35k d'essais dans la 1.4,
contre 17k et 19k dans la 1.3. 105 des 131 commits git de la 1.4 sont des `fix`. Les pertes de la
semaine (« Abandonner », mise de côté, renommage) viennent toutes de gestes que git, un terminal
ou l'agent font mieux. Jérôme veut un git light : défaire le code, pas cacher des boutons.

## Ce qui reste

| Geste | Comment |
|---|---|
| Voir les modifications | inchangé (diffs du fil, panneau Modifications) |
| Committer | vue Git sobre de la 327 (`GitView`, `CommitDock`, « secret ? », refus d'un fichier non fusionné), message rédigé par l'agent ; commit d'un worktree dans sa barre |
| Créer le worktree d'une fille | `worktrees.ts` (`create`, préparation 175/240, `.worktreeinclude`), sans « Committer d'abord » : un dossier non commité donne l'avis actuel (« Partir sans elles », « Juste un avis ») |
| Supprimer une conversation avec son worktree | par les seuls refus de git : `git worktree remove` **sans `--force`**, `git branch -d` (jamais `-D`), sans renommage ni purge, jamais rien au distant ; refusé (changements, commits non fusionnés), le worktree reste et passe dans la liste des worktrees sans conversation. Le compte des pertes (`worktree-loss*`) reste seulement pour le dire dans la boîte de suppression |
| **Demander à l'agent de fusionner** (nouveau) | bouton de la barre du worktree et de la carte de groupe : une consigne envoyée à l'agent de la conversation mère (à la conversation elle-même si elle n'a pas de mère) — « fusionne la branche `bobine/…` dans `<base>`, résous les conflits, dis-moi ce que tu as fait » |
| Ouvrir le terminal, Ouvrir dans l'éditeur | boutons existants (`changes.git.openTerminal`, `workspace:openTerminal`, ouvrir un fichier) |
| Worktrees sans conversation | Réglages › Données : la liste en lecture seule (`git worktree list`), une ligne « Ouvrir le terminal » par worktree ; plus de « Nettoyer », « Reprendre », « Remettre à sa place » |
| Barrière des commandes git | réduite aux formes encore lancées ; `push`, `fetch`, `stash`, `merge`, gh et glab refusés ; essai statique « jamais rien au distant » (`no-remote-delete.test.ts`) gardé |

## Ce qui part (le code, pas seulement les boutons)

Lignes : `wc -l` sur origin/1.4 @ 340fc419 ; le bilan exact est donné à la fin (journal).

**Main (`src/main`)**

| Retiré entier | Réduit (ce qui part) |
|---|---|
| `changes/`: `folder-push.ts`, `push-redirect.ts`, `main-stash.ts`, `stash-rollback.ts`, `merge-guards.ts`, `merge-conclude.ts`, `conflict-sides.ts` (après extraction de `GitIn`/`zList`), `commit-then-merge.ts`, `forge.ts`, `forge-github.ts`, `forge-gitlab.ts`, `forge-resolver.ts`, `forge-budget.ts`, `pr-watch.ts`, `pr-watch-focus.ts`, `pr-heads.ts`, `git-text.ts`, `worktree-aside-ipc.ts`, `worktree-purge.ts`, `worktree-invariants.harness.ts`, `worktree-invariants-push.harness.ts`, `worktree-invariants-paths.ts` | `worktree-cycle.ts` (garde `info` allégé, `commit`, `commitIn`, `inRepoQueue` ; tout le reste part) ; `worktree-ipc.ts` (garde `worktree:info`, `worktree:commit`, `changes:commit`, + `worktree:askMerge`) ; `worktrees.ts` (sans `setAside`, `restoreAside`, `resumePurge`, `leftoverPurges`, `moveAside`, `purge`) ; `folder-push-ipc.ts` (garde `busyIn`, `assertIdle`, déplacés dans `folder-turn.ts`) ; `undo-commit.ts` (garde `headOf`, `madeCommit`) ; `git.ts` (sans `mergeIntoBase`, `commitMergeBaseFirst`, `concludeMerge`) ; `worktree-orphans.ts` (liste seule) ; `branch-checkout.ts` (sans `attached`) ; `origin-status.ts` (sans `originFiles`) ; `git-changed.ts` (canaux retirés) ; `repo-queue.ts` (libellé `push`) |
| `conversations/`: `children-merge.ts`, `children-merge-ipc.ts`, `child-merge-record.ts` | `children.ts` (`recommend`, `commitForChildren`), `children-ipc.ts`, `worktree-holding.ts` (`leaveWorktreeOf`, `canLeaveWorktreeOf`), `launch-folder.ts` (`commit`), `manager.ts` (`leaveWorktree`, `canLeaveWorktree`, imports), `cost-cap.ts` (origine `merge`) |
| | `mcp/children-tools.ts` et `tool-hints.ts` (`recommend_merge`) ; `git/command-guard.ts` (`pushBranch`, `pushCurrentBranch`, `allowedPush`, gel du distant, `GH_FORMS`, `GLAB_FORMS`, `assertForge`, `stashForm` ; sous-commandes `stash`, `merge`, `merge-tree`, `write-tree`, `commit-tree`, `ls-tree`, `update-ref`, `fetch`, `hash-object`, `diff-tree`, `reset`) ; `ipc.ts`, `index.ts`, `read-only-guard.ts` (câblage et canaux) |

**Partagé et preload**

| Retiré entier | Réduit |
|---|---|
| `shared/pr-tracking.ts`, `shared/git-push.ts`, `shared/worktree-orphans-ipc.ts` (remplacé par un canal de lecture) | `shared/worktree-cycle.ts` (garde le commit, `WorktreeStart`, `LossDetail`, la vue allégée ; part : PR, blocages, `MergeOutcome`, `MainDirty`, `Stash*`, `Orphan*` d'action, `ConflictSide`, `PURGE_PREFIX`) ; `shared/children-merge.ts` (seulement le type lu des anciens fils) ; `shared/children.ts`, `agent.ts`, `transcript.ts`, `work-groups.ts`, `export.ts`, `app-tools.ts` (recommandation, fusion des filles) ; `shared/ipc.ts`, `preload/api.ts` |

**Canaux IPC qui partent** : `worktree:undoCommit`, `worktree:merge`, `worktree:mergeContinue`,
`worktree:mergeAbort`, `worktree:pickSide`, `worktree:resolveWithAgent`, `worktree:pullRequest`,
`worktree:cleanup`, `worktree:mainDirty`, `worktree:commitCheckMain`, `worktree:removeOrphan`,
`worktree:aside`, `pr:status`, `pr:refresh`, `pr:options`, `pr:fixChecks`, `pr:mergeNow`,
`changes:undoCommit`, `changes:pushState`, `changes:push`, `changes:publish`,
`children:mergePlan`, `children:merge`, `children:mergeStop`, `conversation:commitForChildren` ;
évènements `pr:changed`, `worktree:forge`, `worktree:orphansChanged`. Nouveau :
`worktree:askMerge`. `worktree:orphans` devient une lecture.

**Renderer**

| Retiré entier | Réduit |
|---|---|
| `panel/PrCard.tsx`, `usePrTrack.ts`, `pr-card.css`, `panel/MergeAbort.tsx`, `panel/WorktreeConflicts.tsx`, `panel/WorktreeCleanupAsk.tsx`, `panel/MainDirtyCard.tsx`, `panel/CommitChooser.tsx`, `commit-chooser.css`, `panel/git/PushRow.tsx`, `panel/git/usePush.ts`, `thread/SubtasksMerge.tsx`, `thread/SubtasksMergeResult.tsx`, `thread/WorkMerge.tsx`, `thread/merge-plan-store.ts`, `thread/WorkGroupFold.tsx`, `work-group-fold.css` | `WorktreeBar.tsx` (garde l'état, les avertissements, le commit ; + « Demander à l'agent de fusionner », « Ouvrir le terminal ») ; `WorktreeActions.tsx`, `worktree-outcome.ts`, `useWorktreeCycle.ts`, `ChangesTab.tsx`, `ChildrenView.tsx`, `SessionTab.tsx` (ligne PR) ; `git/GitView.tsx`, `git/CommitDock.tsx`, `git/last-commit.ts`, `git/useGitMemory.ts` (Pousser, Défaire) ; `thread/Subtasks.tsx`, `WorkGroup.tsx`, `WorkGroupRow.tsx`, `WorkCard.tsx`, `WorkFoot.tsx`, `work-card.ts`, `Transcript.tsx` (fusion, recommandation ; un ancien élément de fusion devient une ligne inerte) ; `LaunchLine.tsx`, `ChildProposals.tsx`, `ChildDialog.tsx`, `Composer.tsx`, `useRoleCompose.tsx` (« Committer d'abord ») ; `settings/OrphanWorktrees.tsx` (liste seule), `DataSettings.tsx`, `settings-search.ts` ; `App.tsx`, `thread-subtasks.ts`, `test-setup.ts` ; CSS `styles.css`, `work-card.css`, `git-view.css`, `confirm-block.css` (règles mortes) |

**Clés i18n (fr et en, puis `pnpm i18n-types`)** : partent `prTrack.*` (≈ 70),
`worktreeCycle.pr.*` (39), `worktreeCycle.mr.*` (7), `worktreeCycle.merge.*` (33),
`worktreeCycle.mainDirty.*` (32, sauf `more` déplacé), `worktreeCycle.cleanup.*` (sauf
`regenerable`), `worktreeCycle.commit.undo*`, `worktreeCycle.state.merg*`, ≈ 20
`worktreeCycle.error.*`, `changes.push.*` (51), `changes.dock.turnPush`, `childrenMerge.*` (117),
`workGroup.merge.*` (52), `workGroup.fold.*`, `workGroup.count.merged_*`, `workGroup.verdict.*`,
`workMerge.*` (21), `children.recommendation.*`, `children.from.merge*`, `appTools.recommend_merge.*`,
`export.childrenMerge_*`, `export.child(Not)Recommended`, `settings.data.orphans.*` (sauf ce que
garde la liste), `settingsSearch.orphans`, `sessionTab.pr*`, `launchLine.commit*`,
`launchLine.menu.commit*`. Reformulées : `tips.review.text`, `worktreeCycle.warn.startDetail`.

**Essais**

- Retirés entiers : `worktree-invariants-{1,2,3,4,contre,paths}.test.ts` ;
  `folder-push{,-ipc,-invariant,-invariant-ipc,-attack,-hostile}.test.ts` ; `forge.test.ts`,
  `worktree-cycle-forge.test.ts`, `fixtures/gh/*`, `fixtures/glab/*` ; `pr-watch.test.ts`,
  `pr-tracking-real.test.ts`, `shared/pr-tracking.test.ts` ; `push-freeze-316`, `push-redirect-316`,
  `git/push-hardening-316`, `git/command-guard-312`, `git/command-guard-v4` ;
  `main-stash-partial-316`, `stash-rollback-316`, `merge-abort-316`, `merge-base-first-316`,
  `main-dirty-untracked-316`, `worktree-ipc-agent`, `worktree-aside-ipc`,
  `worktree-purge-attaque-a-316`, `worktree-purge-316`, `worktree-absent-316`,
  `worktree-attaque-316`, `worktree-perte-316`, `worktree-perte-v3` ; `children-merge{,-agent,-turn}`,
  `children-merge.fixture.ts`, `shared/children-merge.test.ts`, `shared/git-push.test.ts` ;
  renderer `PrCard`, `MergeAbort`, `MainDirtyCard`, `CommitBars`, `CommitChooser`, `SubtasksMerge`,
  `useChildrenMerge`, `WorkReviewMerge`, `merge-plan-store`, `WorktreeBar301`, `WorktreeBar316`,
  `OrphanWorktrees`, `WorkFootPlaced`.
- Réduits : `worktree-cycle{,-301}`, `worktree-ipc`, `worktree-316`, `worktree-revue-b-{316,v3}`,
  `worktrees-queue-316`, `repo-spelling`, `git-changed`, `command-guard{,-v3}`, `git-env-316`,
  `conversations/{worktree-316,worktree-guard,children-uncommitted,family-delete,manager}`,
  `mcp/{children-tools,catalog}`, `agent/app-tools-bridge`, `roundtable/roundtables`,
  `shared/{children,work-groups,app-tools,worktree-cycle,commit-message}`, renderer `GitView`,
  `WorktreeBar`, `WorktreeBarOutcome`, `worktree-outcome`, `WorkGroup`, `ChildrenView`, `SessionTab`,
  `RoleComposerUncommitted`, `ChildProposals`, `ChildDialog`, `Composer`, `details-motion-css`.
  Les cas de compte des pertes qui protègent « supprimer une conversation » passent dans
  `worktrees-remove.test.ts`.
- e2e retirées (avec leur geste) : `pr-ci`, `pr-ci-sans-ci`, `gitlab`, `commit-choisi`,
  `filles-fusion`, `filles-fusion-redemarrage`, `filles-retouches` ; `e2e/fake-gh.mjs`,
  `fake-glab.mjs`, `pr-repo.mjs`, `PR_SOURCES` ; maquettes `screens-commit-choisi`. Réduites :
  `worktree-cycle` (départ, commit, « Demander à l'agent de fusionner »), `git` (sans Publier,
  Défaire, Pousser), `git-irritants`, `commit-redige`, `travaux-groupe`, `filles-tech-lead`,
  `parcours-deleguer`, `parcours-matinee`, `usage-board`. Scénarios de l'agent factice
  `conflits` et `fusion-trois` : retirés ou repris pour « Demander à l'agent de fusionner ».
- CI et scripts : job `invariants` de `e2e.yml`, étape `pnpm invariants` de `release.yml`, script
  `invariants` de `package.json`, la condition « `pnpm invariants` vert » d'`AGENTS.md`.

**Garde-fou** : `src/main/git-light.test.ts`, essai statique qui échoue si un fichier retiré
réapparaît, si une clé i18n d'un groupe retiré revient dans `fr.json`, ou si le code lance
`push`, `fetch`, `stash`, `merge`, `gh` ou `glab`. Le grep qui prouve le retrait est consigné au
journal.

## Fiches et ADR rendus caducs

- ADR remplacés par [ADR-0085](../adr/0085-git-light.md) : 0022 (fusion dans le worktree), 0041
  (forge), 0081 (pousser et publier ; D1 « rien de coché » et D6 restent, repris par 0085).
- ADR précisés par 0085 : 0036 (décision 4, `recommend_merge` et le bouton Fusionner), 0061
  (décisions 4 et 5, fusion dans la carte), 0082 (points 3 et 5, Nettoyer et orphelins), 0083
  (point 4, invariants ; point 5, Bobine ne pousse plus rien), 0084 (gh, glab, `push`, `fetch`,
  ajouts du 2026-12-02), 0037 (`archive` seulement à la suppression d'une conversation), 0056
  (endroits du message), 0072 (mention de `recommend_merge`).
- Fiches remplacées par 329 : 120, 176, 189, 289, 300. En grande partie : 110, 123, 301, 316,
  264, 312 (Pousser, Publier, Défaire). En partie : 160, 161, 166, 175, 228, 244, 246, 258, 263,
  265, 280, 287, 306, 307, 323, 325. Chacune reçoit une ligne « remplacé par la fiche 329 » ;
  l'index `docs/features/README.md` suit.
- Doc : `docs/architecture.md` (lignes cycle du worktree, vue Git, forge, PR, fusion des filles,
  mère tech lead, carte de groupe, rôles des boutons) ; guide `docs/guide/{fr,en}/` (`worktrees.md`,
  `suivi-pr-ci.md` supprimé, `conversations-filles.md`, `reglages.md`, `panneaux.md`, `README.md`,
  `depannage.md`, `faire-relire.md`) ; `README.md`, `README.fr.md`, `docs/README.md`,
  `docs/pilote.md`, `docs/acp.md`, `CONTRIBUTING.md`. `docs/agents.md` : rien.

## Plan (chaque incrément vert seul : `./scripts/verify` une fois, e2e touchées en clair et sombre)

0. **Préparation** : sortir `GitIn`/`zList` de `conflict-sides.ts`, `CycleTarget` de
   `worktree-cycle.ts` (vers `worktrees.ts`), `busyIn`/`assertIdle` de `folder-push-ipc.ts` (vers
   `folder-turn.ts`). Aucun comportement ne change.
1. **Harnais 316** : `worktree-invariants*`, job CI, étape de `release.yml`, script, ligne
   d'`AGENTS.md`.
2. **PR, CI et forge** : `pr-watch*`, `forge*`, `pr-heads`, `forge-budget`, `PrCard`,
   `usePrTrack`, ligne PR de l'onglet Session, `shared/pr-tracking`, canaux `pr:*`, formes gh et
   glab de la barrière, fixtures, e2e `pr-ci*` et `gitlab`, guide `suivi-pr-ci`, clés.
3. **Pousser, Publier, Défaire** : `folder-push*`, `push-redirect`, `shared/git-push`, `PushRow`,
   `usePush`, Défaire (`undo-commit`, `CommitDock`, barre du worktree), canaux, formes `push` et
   `fetch` de la barrière, essais, e2e `git` réduite, clés.
4. **Fusion des filles et recommandation** : `children-merge*`, `child-merge-record`,
   `merge-plan-store`, `SubtasksMerge*`, `WorkMerge`, `WorkGroupFold`, pied de la carte de groupe,
   `recommend_merge` ; anciens éléments du fil en ligne inerte ; « Demander à l'agent de fusionner »
   sur la carte de groupe ; e2e `filles-*` retirées, `travaux-groupe`, `filles-tech-lead`,
   `parcours-deleguer` réduites.
5. **Fusion du worktree, conflits, Abandonner, Mettre de côté, Committer d'abord** : partie fusion
   de `worktree-cycle` et `worktree-ipc`, `merge-guards`, `merge-conclude`, `conflict-sides`,
   `commit-then-merge`, `main-stash`, `stash-rollback`, `MainDirtyCard`, `CommitChooser`,
   `MergeAbort`, `WorktreeConflicts`, `commitForChildren` et la ligne de lancement ; nouveau canal
   `worktree:askMerge` et son bouton ; e2e `commit-choisi` retirée, `worktree-cycle`,
   `git-irritants`, `commit-redige` réduites.
6. **Nettoyer, orphelins, purge, Remettre à sa place** : `worktree:cleanup`,
   `WorktreeCleanupAsk`, `worktree-aside-ipc`, `worktree-purge`, `Worktrees.remove` sans renommage,
   orphelins en lecture seule avec « Ouvrir le terminal » ; plus d'orphelin muet (voir plus bas).
7. **Barrière réduite et garde-fou** : sous-commandes mortes retirées de `command-guard.ts`,
   `git-light.test.ts`, grep consigné.
8. **Doc** : CHANGELOG fr/en, `architecture.md`, guide, README, index des fiches, fiches et ADR
   marqués « remplacé par », bilan en lignes.

**Plus d'orphelin muet.** Restent sans conversation, et donc listés en Réglages › Données (lecture
seule, « Ouvrir le terminal ») : la corbeille vidée ou purgée après 30 jours, une suppression sans
« supprimer le worktree », une suppression refusée par git (changements non vus), un brouillon
touché à la fermeture, un brouillon jeté dont la suppression échoue, un arrêt brutal juste après
la création, un profil réinitialisé ou restauré. La liste se lit à l'ouverture des Réglages et
quand la corbeille change ; rien n'est supprimé sans l'utilisateur.

## CHANGELOG (à reporter dans « Prochaine version » / « Next version »)

FR :

- **Git plus simple** : Bobine montre les modifications, committe, et crée le worktree d'une tâche
  fille. Pour le reste, elle laisse faire l'agent, le terminal ou l'éditeur. Partent : Fusionner
  le worktree et Fusionner les travaux (remplacés par « Demander à l'agent de fusionner »),
  Abandonner la fusion, Garder la version de…, Continuer, Défaire le dernier commit, Pousser,
  Publier la branche, Mettre de côté, Committer d'abord, Ouvrir une PR ou une MR, le suivi des PR
  et de la CI, la recommandation de la mère, Nettoyer un worktree. Les worktrees sans conversation
  restent listés dans Réglages › Données, avec « Ouvrir le terminal ». Bobine ne supprime ni ne
  force jamais rien sur un dépôt distant.

EN :

- **Simpler git**: Bobine shows changes, commits, and creates a child task's worktree. For the
  rest, it leaves it to the agent, the terminal or the editor. Removed: Merge the worktree and
  Merge the works (replaced by “Ask the agent to merge”), Abort merge, Keep the version of…,
  Continue, Undo last commit, Push, Publish branch, Set aside, Commit first, Open a PR or MR, PR
  and CI tracking, the mother's recommendation, Clean a worktree. Worktrees with no conversation
  are still listed in Settings › Data, with “Open terminal”. Bobine never deletes or forces
  anything on a remote.

Les lignes de « Prochaine version » qui annoncent un geste retiré (fusion refusée, « Abandonner »
comme « Réessayer », « même nombre que le refus de fusion ») sont retirées ou réécrites.

## Coordination avec la fiche 327

Fichiers communs : `panel/git/GitView.tsx`, `CommitDock.tsx`, `GitView.test.tsx`, `git-view.css`,
`ChangesTab.tsx`, `thread/Subtasks.tsx`, `styles.css`, les deux `locales/*.json` et
`fr.generated.d.ts` ; e2e `git`, `commit-choisi`, `commit-redige`, `parcours-matinee`,
`worktree-cycle`, `pr-ci*`, `gitlab`, `e2e/pr-repo.mjs`, `catalog.mjs`. Sans recoupement :
`GitRow`, `GitList`, `useSelection`, `MiddleCut`, `ChangesBars`, `CommitForm`, `useCommitMessage`,
`useCommitDraft`, les diffs.

Ordre retenu : la 327 finit et entre dans 1.4 ; la 329 part d'origin/1.4 après cette fusion
(branche `1.4-git-light`), incrément par incrément.

## Journal

### 2026-12-05

- Les quatre choix ci-dessous validés par le tech lead (suppression sans `--force`).
- Inventaire (trois lectures en parallèle : main, renderer et e2e, doc et CI) ; fiche et
  ADR-0085 écrits. Choix pris pour que rien ne reste muet : la suppression d'une conversation avec
  son worktree reste (seul retrait encore fait par Bobine, sans purge) ; les orphelins restent
  listés, en lecture seule ; les anciens éléments de fusion du fil deviennent une ligne inerte ;
  « Committer d'abord » part (le lancement d'une fille n'en a jamais besoin : il exige un commit de
  départ et refuse sinon).
- Branches abandonnées, laissées telles quelles : `1.4-abandon-resolution`, `1.4-graine-25058`.
- Incrément 5 (fusion du worktree, conflits, mise de côté, « Committer d'abord ») ; écarts au plan :
  - plomberie morte retirée avec : `WorkChanges` des cartes de travaux, la place `root` de la
    rédaction du message de commit (`CommitDraftPlace`, qui ne servait qu'à « Committer d'abord »),
    `unpushed` de la vue du cycle, `attached()` de `branch-checkout` (l'avis « branche changée par
    l'agent » de la vue Git reste : `moved`, son essai e2e rétabli à l'incrément 6) ;
  - `isInside` déplacé dans `worktree-orphans.ts` (seul utilisateur restant de `git-text.ts`) ;
  - `WorktreeBar301.test` retiré en entier, essais de « Nettoyer » compris (partent à l'incrément 6) ;
  - scénario factice `conflits` retiré (sa seule branche vivante, le réveil, ne servait à aucune
    suite) ; maquettes `screens-commit-choisi` et `screens-filles-worktree` (fiche 240, qui
    montrait « Committer d'abord ») retirées ;
  - `children.error.uncommitted` ne propose plus « Committer d'abord » : « Partir sans elles », ou
    committer d'abord soi-même ;
  - « Ouvrir le terminal » ajouté à la barre du worktree avec « Demander à l'agent de fusionner ».
- Incrément 6 (« Nettoyer », effacement mis de côté, suppression des orphelins) ; écarts au plan :
  - `Worktrees.remove` : `git worktree remove` sans `--force` puis `git branch -d` ; un worktree
    modifié (même vu et confirmé), verrouillé ou dont un fichier est ouvert (Windows) est refusé par
    git et reste ; une branche non fusionnée pour git reste (son refus est consigné). Un worktree
    déjà désinscrit (seconde suppression) n'est plus redemandé à git (`listed`, chemins résolus :
    `/private/var` contre `/var` sous macOS) ;
  - `shared/worktree-orphans-ipc.ts` gardé, réduit au contrat de lecture : `worktree:orphans` et
    `worktree:openTerminal` (permis en lecture seule) ; le main n'ouvre le terminal que pour un
    orphelin relu à l'instant, dossier présent ; l'évènement `orphansChanged` retiré (la liste se
    relit à l'ouverture et par « Rechercher ») ;
  - `ConfirmBlock` (modèle de confirmation de « Nettoyer », « Abandonner » et des orphelins) retiré,
    sans plus d'utilisateur ; ce qui reste de sa feuille (perte en ambre de la boîte de suppression,
    ligne d'orphelin) devient `worktree-rows.css` ;
  - clés mortes retirées en passant : `changes.git.unfoldToCheck` et `changes.git.rawLabel`
    (orphelines depuis les incréments 2 et 5) ;
  - essais des avertissements de branche (`WorktreeBar316.test`, retiré à l'incrément 2 avec la PR)
    rétablis dans `WorktreeBar.test` ;
  - les dossiers `.bobine-purge-*` laissés sur le disque par les bêtas 1.4 restent, invisibles :
    Bobine ne les montre ni ne les efface plus (à retirer à la main) ;
  - suite à part : clés mortes déjà là avant la fiche (`conversations.notice.historyDamaged`,
    `worktrees.loss{Commits,Dirty,Ignored}`, `worktrees.notice.*`, `worktreeCycle.commit.select`).
- Incrément 6 bis (relecture des captures) : le nom d'un orphelin passe à la ligne au lieu d'être
  coupé à 640 px ; « dossier absent » en gris.
- Incrément 7 (barrière réduite, garde-fou) :
  - `command-guard.ts` : liste blanche réduite à ce que l'app lance encore (`add`, `branch`
    — lecture ou `-d <nom>` seulement —, `cat-file`, `check-ignore`, `commit` sans `--amend`,
    `diff`, `diff-tree`, `ls-files`, `log`, `merge-base`, `rev-list`, `rev-parse`, `show`,
    `show-ref`, `status`, `symbolic-ref` sans `--delete`, `worktree add -b / list / remove` sans
    `--force`, `config` en lecture, `submodule status`) ; retirés : `merge`, `stash` (et ses formes),
    `reset`, `checkout`, `update-ref`, `commit-tree`, `write-tree`, `hash-object`, `ls-tree`,
    `for-each-ref`, `rm`, `remote` ;
  - plomberie morte retirée en passant : l'étiquette `push` de la file du dépôt (`QueueLabel`, clé
    `repoQueue.waitingPush`), les cas `stash` et `remote` du classement lecture/écriture de
    `git-queue.ts` (désormais comptés comme écritures, par prudence) ;
  - `src/main/git-light.test.ts` : modules retirés, groupes de clés retirés (fr et en), et aucun
    tableau de chaînes du code de l'app (main, preload, shared, commentaires exclus) contenant
    `push`, `fetch`, `stash` ou `merge`, ni `gh` / `glab` nommés ; deux exceptions dites (genres
    d'outils ACP : `app-tools-bridge.ts`, `tool-groups.ts`). Preuve : un module `git-push.ts`
    planté (`run('git', [..., 'push'])`, `spawn('glab')`) et une clé `prTrack.title` rendent les
    trois essais rouges ; retirés, verts ;
  - grep consigné (code de l'app, hors essais et commentaires) :
    `grep -rnwE "push|fetch|stash|gh|glab" src/main src/preload` ne laisse que des genres d'outils
    ACP (`'fetch'`) et des textes ; aucune commande.
- Incrément 8 (doc) : CHANGELOG fr/en (« Amélioré » : Git plus simple, suppression par les seuls
  refus de git ; lignes de « Prochaine version » sur la fusion refusée et « Abandonner » retirées
  ou réécrites) ; `architecture.md` (cycle du worktree réécrit, lignes forge et suivi des PR
  retirées, anciennes fusions des filles en une ligne) ; guide fr/en (`suivi-pr-ci.md` retiré,
  `worktrees.md` : « Fusionner, pousser, ouvrir une PR : par l'agent ou le terminal », supprimer
  avec le worktree, orphelins en lecture seule ; « Travaux délégués » ; réglages, panneaux,
  dépannage sans `gh`) ; `README.md`, `README.fr.md`, `docs/README.md`, `CONTRIBUTING.md`,
  `docs/pilote.md` ; marques « remplacé par » sur les ADR 0022, 0041, 0081 (et précisions sur
  0036, 0037, 0056, 0061, 0072, 0082, 0083, 0084) et sur les fiches listées plus haut, index
  compris. En passant : `worktrees.nested` ne conseille plus « nettoyez », mots de recherche des
  orphelins sans « nettoyer ».
- Revue indépendante (À CORRIGER, 0 bloquant, 2 majeurs), corrigée :
  - **M1** : « Demander à l'agent de fusionner » attendait la fin du tour de l'agent (`prompt` se
    résout à la fin du tour). La consigne part désormais sans attendre, comme les filles
    (`children.ts`), et l'IPC rend aussitôt : la barre n'est plus occupée et « Committer » reste
    possible. Une consigne en cours pour un worktree en refuse une seconde (`askMerge.alreadySent`),
    y compris après un changement de conversation (`worktree:info` rend `asked`). Un échec d'envoi
    est dit dans le fil visé (`askMerge.failed`). Essais : `prompt` qui ne se résout jamais.
  - **M2** : la boîte de suppression ne dit plus « perdus » pour ce que git garde. Un worktree
    modifié est gardé (git le refuse) : « gardé : le worktree… », rien d'annoncé comme perdu.
    Les commits de la branche sont gardés par `branch -d` : « gardée : la branche… ». Seuls les
    commits hors de toute branche et les fichiers ignorés restent des pertes. Le refus de git est
    dit par l'app, sans son conseil `--force` (`worktrees.keptModified`, `keptByGit`, `refusalOf`).
    Une branche gardée après la suppression est dite (`conversations.notice.branchKept`). Essais
    unitaires pour chaque cas, plus `worktree-holding.test.ts`. `refusalOf` perdait la raison de
    git quand le conseil était sur la même ligne : corrigé, et essayé.
  - Mineurs : `askMerge.label` nomme l’agent de la conversation d’origine ; `symbolic-ref` n'est permis
    qu'en lecture (`[-q|--quiet] [--short] <ref>`, une seule référence) ; `git-light.test.ts`
    couvre les modules et préfixes manquants, les actions des orphelins, les chaînes entre
    guillemets ou accents graves, ainsi que `e2e/`, `scripts/` et `.github/` (fichiers retirés,
    `fake-gh`, `pr-repo`, job `invariants`). Preuve : un nom retiré planté dans `e2e/suites/` et un
    `["push"]` dans `src/main/` rendent deux essais rouges ; retirés, verts.
  - Restent en suite (mineurs, non bloquants) : `askMergeText` ne donne qu'un dossier pour toutes
    les branches (et nomme seulement la première sans mère) ; la carte de groupe et « Sous-tâches »
    n'empêchent pas la consigne quand une fille a des modifications non commitées.
  - `reduceLegacyMerge` plantait sur un ancien évènement sans `merge` (déjà le cas avant) : jugé
    bloquant par le tech lead (une ancienne conversation pourrait ne plus s'ouvrir). Corrigé : un
    tel évènement est ignoré, des lignes abîmées sont écartées ; `legacy-merge.test.ts` rejoue ces
    évènements (rouge sans la garde, vert avec).
- Bilan (contre `3786c692`, base de la branche) : 393 fichiers, ≈ +3 600 / −44 300 lignes.
- Essais : suite e2e complète sur l'incrément 8, 257/258 vertes ; `tour-de-table-vie` clair rouge
  (contrôle du défilement « ↓ près du bas », sans lien avec git), vert relancé seul (clair et
  sombre, même build).
