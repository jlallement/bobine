# 301 — Fiabilité de git et des travaux en worktree

- **Statut** : fait, en relecture — en grande partie remplacée par la fiche 329 (git light)
- **Dépend de** : 036, 110, 120, 123, 228, 264, 280, 287, 289, 300
- **Agents** : les deux (générique : git en ligne de commande côté main, aucun appel ACP)

## Pourquoi

La chasse aux défauts de la 1.3 (`trouvailles/git-filles.md`, `trouvailles/app-reelle.md`) a
trouvé plusieurs façons de **perdre du travail** autour des worktrees et des travaux délégués :
« Nettoyer » ou une conversation quittée effaçait une branche portant des commits gardés nulle
part ailleurs ; nettoyer un travail emportait le worktree des travaux qu'il avait lui-même lancés
(rangés dans le sien) ; deux fusions simultanées s'écrasaient ; « Réessayer » sur un conflit sans
marqueurs (binaire, modifié/supprimé) tranchait en silence pour la version du travail ; « Mettre de
côté » pouvait appliquer puis supprimer un ancien stash de l'utilisateur. S'y ajoutaient un conflit
sur un fichier accentué impossible à conclure, une base renommée prise pour « fusionnée », et deux
textes trompeurs (« résolu par l'agent », consigne de conflit montrée comme un message de
l'utilisateur, en anglais).

## Critères d'acceptation

- [x] **Garde-fou général** (`Worktrees.assertRemovable`, appelé par `remove`) : aucune
  suppression de branche (`branch -D`) ni de worktree (`worktree remove --force`) si la branche
  porte des commits qu'aucune autre branche, étiquette ou branche distante ne garde, au-delà du
  compte que l'utilisateur a vu et accepté. Vérifié **avant** de toucher à quoi que ce soit.
  - « Nettoyer » (vue Git) : la question dit « N commits … seraient perdus », « Garder » par défaut ;
    le compte part avec la confirmation (`worktree:cleanup`, `{ lost }`) ; un commit de plus depuis :
    refus, rien de touché (ni branche distante, ni archivage).
  - Supprimer une conversation en worktree : le compte annoncé par la boîte (`worktreeLost`) ; au-delà,
    la conversation part à la corbeille, le worktree et la branche restent.
  - Conversation en worktree jamais commencée, quittée ou à la fermeture de l'app : la branche n'est
    plus supprimée si elle porte des commits faits à la main.
  - « Puis nettoyer » d'une fusion enchaînée : un travail dont la branche serait perdue reste tel quel.
  - PR fusionnée par squash ou rebase : sa tête (`mergedHead` du suivi des PR) garde ses commits
    (`kept`) ; seuls les commits faits après la fusion comptent.
- [x] **Worktrees imbriqués** : un worktree qui contient celui d'un travail lancé depuis lui (encore sur
  le disque) n'est jamais supprimé — « Nettoyer », « Puis nettoyer », suppression de la conversation,
  orphelin ; message « Ce worktree contient celui d'un travail lancé depuis ici… ».
- [x] **Noms de fichiers** lus de git en `-z` (conflits, fichiers d'une branche, conclusion de l'agent,
  stash non remis) : `café.txt` se conclut, s'affiche et part tel quel dans la consigne.
- [x] **« Nettoyer » pendant un tour** : refusé avant tout changement (la conversation garde son
  worktree et son dossier, la branche distante n'est pas supprimée) ; bouton grisé pendant un tour.
- [x] **Base introuvable** (renommée, supprimée, HEAD détachée sans `main`) : ni « fusionnée » ni
  fusion ; « Branche de base … introuvable » dans l'état, « Fusionner » grisé avec sa raison ; la
  fusion lève un refus dit, sans jamais recréer la base. `count()` ne rend plus 0 sur une erreur.
- [x] **Fusions simultanées** d'un même dépôt : à la suite (file par dossier git commun) ; la base non
  extraite n'avance que par comparer-échanger (`update-ref <base> <nouveau> <ancien>`), et seulement
  si elle est dans la branche ; sinon refus dit (« … a reçu d'autres commits pendant la fusion »).
- [x] **Conflits sans marqueurs** (binaire, modifié d'un côté et supprimé de l'autre) : jamais
  comptés résolus tant que le fichier est absent ou identique à un des côtés ; la vue Git propose
  « Garder celle de la branche » / « Garder celle de main » (`worktree:pickSide`) ; un `git add`/`git rm`
  de l'utilisateur ou de l'agent, ou une autre version écrite, vaut décision. Débloque aussi le
  modifié/supprimé résolu en effaçant le fichier (avant : bloqué pour toujours).
- [x] **« Mettre de côté »** : l'entrée de Bobine est repérée par `refs/stash` relu avant et après le
  `push` ; si git n'a rien mis de côté, aucune entrée n'est appliquée ni supprimée.
- [x] **Textes** : « Conflit … résolu et commité dans la branche » (neutre, vue Git et carte des
  travaux) ; la consigne de conflit de la vue Git porte sa provenance (« Consigne de la fusion lancée
  depuis … ») et, comme celle de la carte, s'affiche repliée sous une ligne traduite.
- [x] Testé : dépôts git jetables (`worktrees-remove.test.ts`, `worktree-cycle-301.test.ts`,
  `children-merge.test.ts`), gestionnaire réel avec l'agent factice (`worktree-guard.test.ts`),
  canaux IPC, composants (`WorktreeBar301.test.tsx`, `DeleteDialog.test.tsx`, `Transcript.test.tsx`).

## Plan

- `worktrees.ts` : `assertRemovable` (commits perdus, worktrees imbriqués), appelé par `remove` ;
  `removeIfUntouchedSync` compte les commits avant `branch -D`.
- `worktree-ipc.ts` : `worktree:cleanup` vérifie tour et garde-fou avant la branche distante et
  l'archivage ; `worktree:pickSide` ; la consigne de conflit avec sa provenance.
- `manager.ts` / `family.ts` : `archiveTargets` vérifie l'archivage avant que `leaveWorktree` change
  le dossier ; `delete` transmet `worktreeLost`.
- `worktree-cycle.ts` : `-z`, base introuvable, file des fusions (`repo-queue.ts`), comparer-échanger ;
  sortis pour rester sous 800 lignes : `main-stash.ts` (mise de côté), `conflict-sides.ts` (noms `-z`,
  conflits sans marqueurs, côté choisi), `worktree-orphans.ts`.
- `merge-conclude.ts` : `-z`, conflits sans marqueurs.
- Renderer : `WorktreeBar` (commits perdus, côté à choisir, base introuvable, « Nettoyer » grisé),
  `DeleteDialog` (`worktreeLost`), `Transcript` (consigne repliée).
- Aucune dépendance nouvelle.

## Journal

- 2026-11-29 : corrections 1 à 9 du lot. Essais rouges sur le code d'origine gardés dans
  `scratchpad/lots-1.3/301/rouge-*.log`.
- Écarts au plan : la cause des worktrees imbriqués (créés dans le worktree de la mère) n'est pas
  changée — la suppression est refusée, ce qui suffit à ne rien perdre ; ranger tous les worktrees
  sous le dépôt principal toucherait la création, la corbeille et les orphelins (plus tard).
- Écartés (hors lot ou « plus tard » de la chasse) : fille partie d'une HEAD détachée fusionnée dans
  `main` (le cas `main` absent est désormais dit), branche changée par l'agent dans son worktree,
  « Repartir » dans une conversation en worktree, sous-modules, diff du message rédigé avec un nom
  « joker ».
- 2026-11-29 (retour de GitHub) : (1) table de noms de l'essai — guillemets et tabulation seulement
  hors Windows, où ils sont interdits ; (2) `worktree-guard.test.ts` — sous Windows, le nettoyage
  attend que l'agent arrêté lâche le dossier (comme `manager.test.ts`) ; (3) e2e `worktree-cycle` —
  la consigne repliée n'est plus une bulle `.msg-user` : l'étape lit `merge-instruction` ;
  (4) régression du garde-fou après une PR fusionnée par squash (e2e `pr-ci`) : ses commits ne sont
  gardés par aucune branche, mais leur contenu est dans la base ; la tête de la PR fusionnée est
  désormais comptée comme gardée (`kept`), dans « Nettoyer » et dans le compte affiché. Reste : la
  boîte de suppression (`worktreeStatus`) annonce encore ces commits comme perdus (comportement de la
  fiche 280, inchangé ; la suppression passe si l'utilisateur coche).

### 2026-11-30 — revue d'intégration (A2)

- **Régression corrigée** : « Nettoyer » après une PR fusionnée dont la tête n'est pas connue ici
  (« Update branch » de GitHub, commit de suggestion, jamais récupérés) : la branche distante était
  supprimée d'abord ; `git push --delete` retirait aussi `origin/<branche>`, seul gardien local des
  commits poussés, et la suppression locale refusait ensuite (« 1 commit serait perdu… Rien n'a
  été supprimé », faux : branche distante partie, conversation sortie du worktree, worktree
  orphelin). Désormais : garde-fou, sortie du worktree, suppression locale (même vue que le
  garde-fou), puis seulement la branche distante. Un refus de la suppression locale laisse la
  branche distante intacte.
- **Cohérence avec `prs.mergedHead`** : le garde-fou compte `origin/<branche>` et la tête de la PR
  si elle est connue ici. La branche distante ne part ensuite que si elle porte exactement cette
  tête (bail `--force-with-lease`, `ls-remote` avant) : ses commits sont ceux de la PR, que la forge
  garde avec elle (`refs/pull/N/head` sur GitHub). Une branche qui a bougé depuis reste (« moved »),
  comme avant. Pas de `fetch` ajouté.
- **À côté** : `remoteOf` lit la configuration dans le dépôt principal (`worktree.root`, même
  configuration) au lieu du dossier du worktree, qui n'existe plus à ce moment.
- **Essais** : `worktree-ipc.test.ts` (ordre garde-fou → sortie → suppression locale → distant ;
  refus local de dernier moment → distant intact) ; `worktree-cleanup-remote.test.ts` (nouveau,
  vrai git, dépôt distant nu) : tête inconnue ici, tête connue, branche déjà supprimée par la
  forge, branche qui a bougé, commit jamais poussé refusé sans rien toucher. Rouges sur le code
  d'origine : 6 (dont 4 par l'ordre). Essais existants inchangés.

