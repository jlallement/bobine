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

## Critères d'acceptation

- [x] **F1 — worktrees sous le dépôt principal** : le worktree d'une fille lancée depuis le worktree
  de sa mère est rangé dans `<dépôt principal>/.worktrees/`, jamais dans celui de la mère ; il part
  toujours de la branche et du commit de la mère, et fusionne dans la branche de la mère (extraite
  dans son worktree), comme avant. Nettoyer la mère n'emporte plus le worktree de la fille ; la
  fille se supprime encore si le worktree de la mère a disparu. Les worktrees déjà imbriqués
  (créés avant) restent gérés : suppression toujours refusée tant qu'ils en contiennent un autre.
- [x] **F2 — départ d'une HEAD détachée** : ni « fusionnée », ni fusion dans `main` par défaut ;
  « Fusionner » et « Ouvrir une PR » grisés avec leur raison, refus dit côté main ; les commits
  sont comptés depuis le commit de départ.
- [x] **F2 — branche changée ou renommée par l'agent** : la vue Git montre la branche vraiment
  extraite et le dit (« L'agent a changé de branche… ») ; fusion, PR et état de la carte des
  travaux portent sur elle ; la branche de l'agent reste après « Nettoyer » (Bobine ne supprime
  que la sienne).
- [x] **F2 — HEAD détachée dans le worktree** : fusion et PR refusées et dites ; des commits gardés
  nulle part sur cette tête comptent dans « seraient perdus » (garde-fou de la fiche 301).
- [x] **F3 — « Repartir » dans une conversation en worktree** : l'originale et la branche gardent
  leur vue Git (commit, fusion, PR) ; « Nettoyer » est refusé tant que le worktree est partagé, et
  la vue dit avec quelle conversation ; supprimer l'une garde le worktree à l'autre (inchangé).
- [x] **« Défaire » d'un commit déjà poussé** dans un worktree : refusé (base **et** branche suivie).
- [x] **Sous-dossier pas encore commité** : « Nouveau worktree » et les filles en worktree refusés
  avec un message clair, sans rien créer ; jamais une conversation « en worktree » qui travaille
  dans le dossier de la mère.
- [x] **« Nouvelle conversation » depuis une conversation en worktree** (fille, worktree, branche) :
  part du dossier principal du dépôt (même sous-dossier s'il existe), comme après « Nettoyer ».
- [x] Testé : dépôts git jetables, configuration git globale vide (`worktree-316.test.ts` côté
  git et côté conversations, gestionnaire réel avec l'agent factice), composant `WorktreeBar`.

## Plan

- `worktrees.ts` (F1) : `WorktreeInfo.home`, dépôt principal (premier de `git worktree list`, ou
  le dossier lui-même pour un dépôt nu) ; `create` range sous `<home>/.worktrees/` ; `root` garde
  son sens (dossier d'où part le worktree : dépôt principal, ou worktree de la mère) pour la fusion
  et la préparation (fiche 175). Suppression, `removeIfUntouchedSync`, garde-fou : git lancé dans
  `home` (le dossier de la mère peut avoir disparu). `mainFolder(info)` : dossier principal, aussi
  pour un enregistrement imbriqué d'avant. Sous-dossier absent du commit de départ : refus avant
  toute création. HEAD du worktree comptée dans les commits perdus.
- `worktree-orphans.ts` : `home` dans les dépôts parcourus (`worktree-ipc.ts`).
- `worktree-cycle.ts` (F2) : départ détaché (`dirtyAtStart` connu, sans `baseBranch`) → compté
  depuis le commit de départ, fusion et PR refusées ; branche vraiment extraite lue
  (`symbolic-ref`) et suivie pour la vue, l'état de la carte, la fusion et la PR ; HEAD détachée
  dans le worktree → refus ; `undoCommit` vérifie la base et la branche suivie ; dossier de départ
  disparu → git dans `home`. Pas de changement de la file des fusions (fiche 312 la touche).
- `branch-checkout.ts` (nouveau) et `undo-commit.ts` (nouveau) : sortis de `worktree-cycle.ts`,
  déjà à 800 lignes.
- `pr-watch.ts` : la branche suivie est celle vraiment extraite (`targetOf` asynchrone).
- `manager.ts` / `helpers.ts` (F3) : `worktreeOf` rend aussi un worktree partagé, avec
  `sharedWith` ; `leaveWorktree` refuse un worktree partagé, avant tout changement.
- `discussion-space.ts` : « Nouvelle conversation » (`inheritedFolder`) et la conversation qui
  remplace l'active (`nextFolder`) partent du dossier principal (`mainFolder`).
- `shared/worktree-cycle.ts` : `detachedStart`, `moved`, `headDetached`, `sharedWith` dans la vue ;
  `mergeBlocker` et `prBlocker` les disent. `WorktreeBar.tsx` : une ligne d'avertissement,
  « Nettoyer » grisé quand partagé. Pas de nouvel écran (pas de maquette).
- i18n fr/en, CHANGELOG fr/en. ADR-0082 : rangement des worktrees sous le dépôt principal.
- Aucune dépendance nouvelle.

## Journal

- 2026-12-01 : essais rouges écrits d'abord (`src/main/changes/worktree-316.test.ts`,
  `src/main/conversations/worktree-316.test.ts`) : 13 rouges sur 18 côté git, 7 sur 7 côté
  conversations, sur le code de la branche `1.4` (sorties gardées dans
  `scratchpad/lots-1.4/316/rouge-*.log`).
- 2026-12-01 : corrections. F1 dans `worktrees.ts` (`home`, `homeOf`, `assertCommitted`,
  `repoOf`, `mainFolder`) et `worktree-orphans.ts` ; F2 dans `branch-checkout.ts`,
  `worktree-cycle.ts`, `undo-commit.ts`, `pr-watch.ts` (`targetOf` asynchrone),
  `children-merge.ts` (la carte montre la branche vraiment extraite) ; F3 dans `manager.ts`
  (`worktreeOf` avec `sharedWith`, `leaveWorktree` refusé si partagé, `worktreeStatus` nul si
  partagé) et `worktree-ipc.ts` (refus de « Nettoyer » avant tout, branche distante d'une PR
  fusionnée lue sur la branche extraite) ; « Nouvelle conversation » dans `discussion-space.ts`
  (`inheritedFolder`, `nextFolder`) ; renderer : `WorktreeWarnings.tsx` (nouveau), `WorktreeBar`.
- Essais existants adaptés, pas affaiblis : les worktrees imbriqués des essais de la fiche 301 sont
  désormais créés comme avant la fiche 316 (`git worktree add` dans le worktree de la mère),
  puisque `create` n'en fait plus ; le garde-fou y est toujours vérifié. « Puis nettoyer » d'une
  fille qui a ses filles : nettoyée, petite-fille intacte (316), plus le cas d'avant gardé (301).
  Départ détaché dans un dépôt sur `master` : « pas de base » au lieu de « `main` introuvable ».
  Essai de la file des `worktree add` : compte `worktree add` seulement (`worktree list` lit).
- Écarts au plan :
  - La carte des travaux ne dit pas pourquoi une fille partie d'une HEAD détachée (ou à tête
    détachée) n'est pas proposée : elle n'est pas proposée (état `error`, comme un dossier
    illisible), et sa vue Git dit pourquoi ; « Tout fusionner » la refuse avec le message.
  - La branche que l'agent a créée reste après « Nettoyer » (Bobine ne supprime que la sienne) ;
    c'est dit dans la vue Git. Après une PR fusionnée de cette branche, sa branche distante part
    (même bail qu'avant).
  - Deux conversations qui partagent un worktree suivent la même PR chacune (relève doublée) ;
    les corrections et fusions d'office restent un choix par conversation, désactivé par défaut.
  - Pas de déplacement des worktrees déjà imbriqués (ADR-0082) : ils restent protégés.
  - Le rangement sous le dépôt principal ne vaut que pour un départ depuis un worktree de Bobine :
    un worktree ajouté à la main par l'utilisateur hors de `.worktrees/` (son dossier de projet)
    garde les siens chez lui, comme avant (relu à l'autorevue : sinon Bobine écrivait dans un
    dossier que l'utilisateur n'a peut-être jamais ouvert).
  - La fiche 312 (vue Modifications) touche aussi `worktree-cycle.ts` et `worktree-ipc.ts` :
    les changements de la 316 évitent ses morceaux (`serial`/`inRepoQueue`, `worktree:commit`,
    `changes:*`) ; fusion attendue sans conflit de contenu, à vérifier à l'assemblage.
- 2026-12-01 : vérifié. `./scripts/verify` vert (830 fichiers, 8921 essais). Un premier passage,
  sous une charge de 80, avait trois rouges par délai dans des fichiers non touchés (`file-tree`,
  `roundtables-recette`, `log`). Rejoués seuls, ils passent, comme sur `1.4` d'origine.
  E2e touchées vertes (18 suites : `git`, `worktree-setup`, `worktree-cycle`, `filles*`,
  `branch`, `parallel`, `pr-ci*`, `gitlab`, `commit-choisi`, `relecture-commits`,
  `travaux-groupe`, `parcours-deleguer`), sous le verrou partagé. Aucune e2e ne montre encore
  les nouveaux avertissements de la vue Git : ils sont couverts par `WorktreeBar316.test.tsx`.
  Pas de capture avant/après.
