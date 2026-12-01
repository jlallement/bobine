# ADR-0084 — Barrière à l'exécution pour git, gh et glab ; ce que l'ADR-0083 couvre

- **Statut** : accepté (tech lead, 2026-12-01, revue A de la fiche 316)
- **Date** : 2026-12-01
- **Complète** : [ADR-0083](0083-jamais-rien-supprime-sur-un-distant.md), sans le modifier
- **Fiche** : [316](../features/316-fiabilite-git-worktrees.md)

## Contexte

L'ADR-0083 interdit à Bobine de supprimer ou de réécrire quoi que ce soit sur un distant. Il
s'appuie sur un essai **statique** du code. La revue A de la fiche 316 (D7) a montré qu'un essai
statique ne voit pas tout : option courte groupée (`-uf`), abréviation (`--del`), alias passé par
`-c alias.p=push --force`, `send-pack`, liste d'arguments bâtie en morceaux, `gh api -X DELETE`,
`gh pr merge -d`, `glab mr create --remove-source-branch`.

Elle a aussi montré (D8) que la phrase « Bobine ne supprime jamais de branche distante » ne vaut que
pour les commandes que Bobine lance : un dépôt GitHub réglé sur « Automatically delete head
branches » supprime la branche de la PR quand Bobine la fusionne (« Fusionner maintenant », fusion
d'office). Après une fusion par *squash*, les commits d'origine ne restent alors que dans la PR et
dans la branche locale.

## Décision

1. **Barrière à l'exécution** (`src/main/git/command-guard.ts`) devant le lanceur de commandes git
   de l'app (`gitCommand`) et devant chaque appel de `gh` et `glab` : une commande refusée lève
   `CommandRefused` **sans rien lancer**.
   - git : `push` seulement sous la forme exacte `push -u <distant> <branche de Bobine>`
     (`bobine/…`, `bob/…`), construite par `pushBranch` ; jamais `send-pack`, `http-push`,
     `receive-pack`, ni `-c alias.*` / `--config-env` ; jamais `remote remove|prune|set-url`.
   - gh et glab : une liste blanche de sous-commandes ; `gh api` en lecture seule (GET, sans
     `-f`/`-F`/`--input`) ; `pr merge` sans `-d`, `--delete-branch`, `--admin` ni `--auto` ;
     `glab` sans `--remove-source-branch`.
   - Un essai (`command-guard.test.ts`) rejoue chaque contournement trouvé ; l'essai statique de
     l'ADR-0083 reste, renforcé : seule la barrière construit un `push`.
2. **Réglage du dépôt dit avant de fusionner** : Bobine lit `deleteBranchOnMerge` (`gh repo view`,
   lecture seule) avec les méthodes de fusion, et la carte de la PR dit, avant une fusion lancée
   par Bobine, que GitHub supprimera la branche. Bobine ne change pas ce réglage.
3. **Ce qui n'est plus que dans la PR est compté comme perdu** : au nettoyage, un commit gardé
   seulement par la tête de la PR (lue en lecture seule, `git fetch <distant> <sha>`) est annoncé
   (« seulement dans la PR fusionnée ») avant toute suppression de la branche locale.
4. La portée de l'ADR-0083 est donc : **aucune commande lancée par Bobine** ne supprime ni ne
   réécrit sur un distant. Ce que le serveur fait de lui-même selon ses réglages est dit avant.

## Alternatives écartées

- **Essai statique seul** — contournable (revue A, D7) ; il reste comme second filet.
- **Fusionner avec `--delete-branch=false`** — `gh` ne garantit pas de passer outre le réglage du
  dépôt ; et ce serait une option de plus à surveiller. Dire le réglage est plus honnête.
- **Désactiver le réglage du dépôt** — modifierait la configuration d'un dépôt partagé.

## Conséquences

- Toute nouvelle commande git, gh ou glab de l'app doit passer la barrière : une forme nouvelle
  (par exemple « Pousser » et « Publier » de la fiche 312) s'y ajoute explicitement, avec son essai.
- Une commande lancée par l'agent (son propre terminal) n'est pas concernée : la barrière garde
  l'app, pas l'agent ; l'essai d'invariants vérifie ce que Bobine fait ensuite.
