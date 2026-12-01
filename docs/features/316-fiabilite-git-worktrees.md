# 316 — Fiabilité de git pour les tâches filles et les worktrees

- **Statut** : fait, en relecture
- **Dépend de** : 036, 110, 175, 240, 280, 301
- **Agents** : les deux (générique : git en ligne de commande côté main, aucun appel ACP)

## Pourquoi

La chasse de la 1.3 a laissé des cas de git « plus tard » (fiche 301, éléments 3 et 4 de la
sélection 1.4, F1 à F3 de la feuille de route) : des worktrees rangés dans celui de la mère, que la
1.3 se contente de refuser de supprimer ; des filles et des worktrees dont la branche bouge (départ
d'une HEAD détachée, branche changée ou renommée par l'agent, HEAD détachée dans le worktree) où
Bobine disait « rien à fusionner » ou fusionnait dans `main` ce que l'utilisateur n'avait pas
choisi ; « Repartir » dans une conversation en worktree qui faisait perdre la vue Git aux deux ;
« Défaire » d'un commit déjà poussé ; un worktree lancé d'un sous-dossier pas encore commité où
l'agent travaillait en fait dans le dossier de la mère ; « Nouvelle conversation » depuis une fille
qui s'ouvrait dans le worktree de la fille. Règle de chaque cas : jamais de travail perdu, et ce qui
se passe est dit.

## Politique (décisions de l'utilisateur, 2026-12-01)

- **Jamais de code perdu, jamais rien effacé sur un distant** (ADR-0083). Bobine ne supprime ni ne
  force plus rien sur un dépôt distant : la suppression de branche distante au nettoyage est
  retirée ; un essai statique interdit `push --delete`/`--force`/`--mirror`/`--prune`, les refspecs
  en `:` ou `+`, et `gh pr merge --delete-branch`.
- **Rien n'est perdu sans être annoncé puis confirmé** : commits (tête du worktree comprise),
  modifications non commitées, fichiers ignorés. Tout est **recompté au moment de supprimer** ;
  plus que ce qui a été vu, et c'est refusé et dit (ADR-0082, point 7).
- **Dans le doute, refuser** : un compte illisible est une erreur, jamais « 0 » ; une résolution de
  fusion dont la date est illisible compte comme commencée ; un commit présent sur une branche
  distante connue ne se défait pas.

## Critères d'acceptation

- [x] **F1 — worktrees sous le dépôt principal** (ADR-0082) : une fille de fille est rangée dans
  `<dépôt principal>/.worktrees/`, part de la branche de sa mère et y fusionne. **Garde-fou** : un
  worktree n'est jamais supprimé tant qu'une autre conversation le tient ou part de lui ou de sa
  branche (revue P1) ; worktrees imbriqués d'avant toujours protégés.
- [x] **Un seul compte des pertes** (`worktree-loss.ts`, revue P4, audit n° 2 à 4) : branche créée
  (si elle existe) et tête du worktree, sans `^départ` (un commit de la mère gardé par la seule fille
  compte), sans le suivi distant de la même branche ; modifications ; fichiers ignorés hors copies
  du dossier de départ. Vue Git, boîte de suppression, orphelins et garde-fou disent le même compte.
- [x] **Suppression recomptée** (audit n° 1) : « Nettoyer », supprimer une conversation, orphelins,
  brouillon quitté, fermeture de l'app ; `--force` seulement pour des modifications confirmées ;
  une suppression de conversation dont le worktree a changé le garde, avec un avis dans le fil.
- [x] **F2 — départ d'une HEAD détachée** : ni fusion ni PR (grisés, raison dite) ; la vue dit quoi
  faire (demander à l'agent de fusionner dans la branche voulue) ; « Nettoyer » possible.
- [x] **F2 — branche changée ou renommée par l'agent** : dite ; « Fusionner » et la carte portent
  sur elle ; **la PR reste à la branche de Bobine** (revue P2 : jamais celle d'un collègue, ni
  suivie, ni fusionnée d'office) ; « Nettoyer » ne supprime que la branche de Bobine, ici.
- [x] **F2 — tête détachée dans le worktree** : fusion et PR refusées ; ses commits comptent ; les
  textes ne donnent aucune consigne de terminal (« demandez à l'agent de revenir sur… »).
- [x] **F3 — « Repartir »** : les deux conversations gardent leur vue Git ; fusion, abandon, choix
  d'un côté, commit et « Défaire » refusés pendant le tour de **toute** conversation du même
  worktree (revue P7) ; « Nettoyer » archive l'une et laisse le worktree à l'autre ; un brouillon
  issu de « Repartir » ne retire jamais le worktree partagé (audit n° 7).
- [x] **« Défaire »** : refusé si le commit est dans la base, la branche suivie **ou** une branche
  distante connue ici (poussé sans `-u`, revue P5).
- [x] **Fusion** : n'écrase jamais un fichier ignoré du dossier principal (audit n° 5) ;
  « Abandonner » une résolution commencée se confirme (audit n° 6 ; vue Git et cartes).
- [x] **Sous-dossier pas encore commité** : refusé, rien de créé. **« Nouvelle conversation »**
  depuis un worktree : dossier principal.
- [x] **Essai d'invariants au hasard** (`worktree-invariants-316.test.ts`, 16 graines × 45 tirages)
  : aucun commit, aucune référence distante, aucun fichier non commité ou ignoré perdu sans annonce.
- [x] Testé : dépôts jetables, configuration git globale vide, distant `--bare` local ; agent
  factice pour le gestionnaire ; composants (`WorktreeBar316`, `MergeAbort`) ; e2e `worktree-cycle`
  (avertissement de branche changée, clair et sombre), `pr-ci` (branche distante gardée).

## Plan (tel que fait)

- `worktree-folders.ts` (nouveau) : `storageRepo` (où il est rangé), `startFolder` (d'où il part,
  où la base avance ; le dépôt principal si ce dossier a disparu), `mainFolder` (dossier principal
  d'une conversation qui en sort). Remplacent `repoOf` et `repoDir` (revue, point 7).
- `worktree-loss.ts` (nouveau) : le seul compte des pertes (`countLost`, `countDirty`,
  `ignoredEntries`, `lostRevisions`, `worktreeHead`), utilisé par `Worktrees.status` /
  `assertRemovable` / `removeIfUntouchedSync`, `WorktreeCycle.info`, `findOrphans` /
  `removeOrphan`. Remplace `headOf` et `headCommit` (revue, point 7).
- `worktrees.ts` : création sous le dépôt principal (`home`), sous-dossier non commité refusé ;
  `held` (worktrees tenus, branché par le gestionnaire, historique et corbeille) et `by` (qui
  supprime) ; garde-fou : tenu par une autre conversation, base d'une autre, commits, modifications,
  fichiers ignorés au-delà de ce qui a été vu ; `--force` seulement pour des modifications vues.
- `worktree-cycle.ts` : départ détaché, branche suivie pour la fusion et la carte
  (`branch-checkout.ts`), PR seulement depuis la branche de Bobine (`attached(…, { own })`) ;
  `deleteRemoteBranch` retirée (ADR-0083) ; `merge-guards.ts` (nouveau) : fichier ignoré du
  dossier principal sur le chemin de la fusion, résolution commencée avant « Abandonner »
  (`ResolutionStarted`) ; `undo-commit.ts` : base, branche suivie et branches distantes.
- `worktree-ipc.ts` : « Nettoyer » sans rien au distant, avec les comptes vus, partagé = la
  conversation sort seule ; tour de toute conversation du même worktree (`ownTurn`) pour fusion,
  reprise, abandon, côté, commit, « Défaire », « Laisser l'agent résoudre » et la vue ;
  `mergeAbort` rend `{ needsConfirm }` ; orphelins : comptes vus, dossiers de départ tenus ; suivi
  de la PR sur la branche de Bobine.
- `manager.ts` : `Worktrees.held` branché ; suppression avec les comptes de la boîte, avis si le
  worktree est gardé ; `worktreeOf` avec `sharedWith` ; `leaveWorktree` permis quand partagé.
  `draft-discard.ts`, `stopAll` : jamais un worktree partagé. `children-merge.ts` : « Puis
  nettoyer » refusé pour un worktree partagé, `by` passé.
- Renderer : `WorktreeWarnings.tsx` (départ détaché, branche changée, tête détachée, partagé),
  `WorktreeCleanupAsk.tsx` (question de « Nettoyer », comptes envoyés), `MergeAbort.tsx`
  (confirmation sur place, vue Git et cartes), `DeleteDialog` (modifications et fichiers ignorés),
  `OrphanWorktrees` (fichiers ignorés) ; `WorktreeCleaned.tsx` retiré (suppression distante).
- ADR-0082 (rangement, garde-fou, compte unique), ADR-0083 (rien sur un distant). i18n fr/en,
  CHANGELOG fr/en, e2e `worktree-cycle` et `pr-ci`. Aucune dépendance nouvelle.

## Journal

- 2026-12-01, premier passage : essais rouges d'abord (`worktree-316.test.ts`, côté git et côté
  conversations), puis F1 à F3. Rouges sur `1.4` : **14 sur 19** côté git (relevé de la revue ; la
  « caractérisation » du worktree ajouté à la main n'en est pas une : le champ `home` n'existait
  pas), 7 sur 7 côté conversations. Sorties : `scratchpad/lots-1.4/316/rouge-git.log`,
  `rouge-conversations.log`.
- 2026-12-01, revue indépendante (`revue-316.md`, à reprendre avant fusion) et audit de la 1.3.0
  publiée (`audit-perte-1-3-0.md`) : chaque point a d'abord son essai rouge **sur la branche**,
  puis la correction (`rouge-revue-*.log`, `rouge-ipc.log`, `rouge-audit.log`, `rouge-rendu.log`,
  `rouge-statique.log`, `rouge-invariants.log`).
  - P1 (commit de la mère perdu sans le dire) : 2 rouges git, 1 rouge conversations ; garde-fou
    « base d'un autre » et compte sans `^départ`.
  - P2 (branche distante d'un collègue) : 2 rouges IPC ; suppression distante retirée (ADR-0083),
    PR sur la branche de Bobine seulement.
  - P4 (compte incohérent après renommage) : 1 rouge ; compte unique.
  - P5 (« Défaire » d'un commit poussé sans `-u`) : 1 rouge.
  - P7 (worktree partagé) : 1 rouge IPC couvrant fusion, reprise, abandon, côté, commit,
    « Défaire », « Laisser l'agent résoudre » et le `turn` de la vue ; 1 rouge pour « Nettoyer »
    partagé.
  - Avertissements (point 6) : 4 rouges composant (plus de « git switch », plus de « supprimez une
    conversation », départ détaché expliqué, comptes envoyés). « PR refusée sur un départ
    détaché » requalifié : forge prête (faux `gh`), et l'essai vérifie qu'aucun `push` ni
    `pr create` ne part.
  - Audit 1.3.0 : 7 rouges sur 9 (A était déjà vert après le premier passage) — B orphelin détaché,
    C suivi distant de la même branche, D modifications apparues après la lecture, E et E bis
    fichiers ignorés, F `--ff-only` sur un fichier ignoré, H « Abandonner » sans confirmation.
  - Essai statique (`no-remote-delete.test.ts`) : 2 rouges (la commande de
    `deleteRemoteBranch`), plus un témoin.
  - **Essai d'invariants** (`worktree-invariants-316.test.ts`, 16 graines × 45 tirages = 720) :
    sur le code d'avant ces corrections, 9 graines sur 16 rouges — P2 (`refs/heads/develop`
    supprimée, 3 fois), P1 (« 1 commit perdu, 0 annoncé » : mère nettoyée puis petite-fille),
    branches `bobine/…` supprimées au distant (désormais interdites, 3 fois), fichier ignoré du
    dossier principal écrasé par une fusion, fichiers non commités et ignorés effacés sans annonce
    (3). Après : 16 sur 16 verts.
- Essais existants adaptés, jamais affaiblis : worktrees imbriqués d'avant créés à la main (garde-fou
  toujours vérifié) ; `force: true` remplacé par le compte des modifications vues ; suppression
  distante : les essais de la fiche 176 (cycle, IPC, `worktree-cleanup-remote.test.ts`) retirés
  avec la fonction, remplacés par « jamais rien au distant » ; e2e `pr-ci` : branche distante
  intacte après « Nettoyer ».
- Écarts et limites :
  - La carte des travaux ne dit pas pourquoi une fille partie d'une HEAD détachée n'est pas
    proposée (état `error`) ; sa vue Git le dit, « Tout fusionner » la refuse avec le message.
  - Des branches `bobine/…` restent sur le distant après une PR fusionnée (ADR-0083) ; la branche
    prise par l'agent reste aussi en local après « Nettoyer ».
  - « Puis nettoyer » refuse un travail aux fichiers ignorés propres (hors copies du dossier de
    départ) : il faut le nettoyer depuis sa vue Git, où ils sont annoncés.
  - Pas de déplacement des worktrees déjà imbriqués. Les sous-modules restent comme avant (P6).
  - La fiche 312 touche aussi `worktree-cycle.ts` et `worktree-ipc.ts` (`worktree:commit` y gagne
    aussi un refus pendant un tour) : conflits attendus à l'assemblage, à résoudre en gardant les
    deux refus.
