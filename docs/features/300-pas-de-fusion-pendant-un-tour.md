# 300 — Pas de fusion pendant un tour dans le dossier

- **Statut** : fait, en relecture — remplacée par la fiche 329 (git light)
- **Dépend de** : 110, 120, 123, 264, 287, 289
- **Agents** : les deux (générique : état des conversations côté main, aucun appel ACP)

## Pourquoi

Seul « Committer puis fusionner » vérifiait qu'aucun tour n'écrivait dans le dossier principal du
dépôt (fiche 287). Avec « Mettre de côté », la fusion des filles lançait `git stash -u` pendant
un tour de l'agent de la mère : les fichiers qu'il était en train d'écrire disparaissaient sous ses
pieds (rangés dans le stash), la base avançait dans son dossier, puis la remise échouait si l'agent
avait réécrit un de ces fichiers (entrée laissée dans `git stash`). Même défaut depuis l'onglet
Git d'une fille (« Fusionner », « Reprendre la fusion »).

## Critères d'acceptation

- [x] Fusion des filles (carte « Sous-tâches », carte d'un travail ou d'un groupe), avec ou sans
  « Mettre de côté », avec ou sans « Committer d'abord » : refusée tant qu'un tour (ou un accord
  attendu) écrit dans le dossier principal — la mère, une fille en lecture seule, un participant
  de tour de table sans worktree, une autre conversation du même dossier. Message existant
  `worktreeCycle.error.turnRunning` (« … répond encore : rien n'a été commité ni fusionné… »).
- [x] Onglet Git d'une fille : « Fusionner », « Reprendre la fusion » et « Laisser l'agent
  résoudre » quand il ne reste aucun conflit (la fusion reprendrait) : même refus.
- [x] « Abandonner la fusion » (`git merge --abort`, réécrit le worktree) : refusé pendant un tour
  de la conversation du worktree, comme « Fusionner » (fiche 289).
- [x] Ce qui ne touche pas aux fichiers passe : commit, « Défaire » (`reset --soft`), consigne de
  conflit à l'agent de la fille (dans son worktree), conversations d'un autre dossier ou d'un
  autre worktree.
- [x] Le tour fini, ou un agent qui ne fait que démarrer (redémarrage), le même geste passe (mis de côté, fusionné, remis).
- [x] Testé : vrai dépôt git jetable (`children-merge-turn.test.ts`) et canaux IPC
  (`worktree-ipc.test.ts`), rouges sans le correctif.

## Plan

- `ChildrenMerger.start` : `turnInFolder` lu avant la base, le commit et la mise de côté (le
  contrôle de `commitFirst` y remonte).
- `worktree-ipc.ts` : `assertFolderIdle` avant `merge`, `mergeContinue` et la reprise de
  `resolveWithAgent` ; `assertOwnIdle` avant `mergeAbort`.
- Aucun texte nouveau, aucune dépendance.

## Journal

- 2026-11-29 — Preuve sur le code de `1.3` (`be16570b`), vrai dépôt : mère `busy` dans le dossier
  principal, `niveaux.ts` non suivi ; `start(…, { stash: true })` accepté, `niveaux.ts` absent
  juste après (`stash@{0}: … before merging …`) ; l'agent réécrit le fichier, la chaîne finit
  `failed`, la remise échoue (`could not restore untracked files from stash`), l'entrée reste.
  Correctif ci-dessus ; essais rouges avant, verts après.
- Écart assumé : le refus vaut aussi quand la base n'est pas extraite dans le dossier principal
  (seule une référence avancerait), comme « Committer puis fusionner » (fiche 287) : plus simple,
  cas rare.
- Non couvert : un tour qui **commence** pendant la chaîne (message envoyé à la mère après le
  clic) ; la chaîne garde alors le stash jusqu'à sa fin, comme avant.
- Tâches planifiées, tour de table, PR (`gh pr merge`, distant) : aucune opération git de Bobine
  sur le dossier de travail, rien à changer.
- 2026-11-29 — e2e `filles-fusion` (Mac, clair) rouge sur `cddb4295`, aussi relevé par la chasse :
  après redémarrage, la session de la mère se recharge (`starting`) et « Mettre de côté » était
  refusé (« … répond encore »). `turnInFolder` passait par `inTurn`, qui compte `starting` ; un
  agent qui démarre n'écrit rien (fiche 289, rc.2). Corrigé dans `turnInFolder` (vaut aussi pour
  « Committer puis fusionner », fiche 287). Même lot : une mère elle-même en worktree (fille d'une
  fille) était ignorée (`!c.branch`) alors que ses filles fusionnent dans son worktree ; le filtre
  est maintenant « pas dans un worktree créé dessous » (`<racine>/.worktrees/`, seul endroit où
  Bobine crée et supprime ses worktrees). Essais rouges sans, verts avec (dont celui de la chasse).
