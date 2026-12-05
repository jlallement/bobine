# ADR-0084 — Barrière à l'exécution pour git, gh et glab ; ce que l'ADR-0083 couvre

- **Statut** : accepté (tech lead, 2026-12-01, revue A de la fiche 316) — gh, glab, `push`, `fetch` et ajouts du 2026-12-02 remplacés par ADR-0085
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
   de l'app (`gitCommand`, donc aussi `gh` et `glab`, et la fermeture de l'app) : une **liste
   blanche** (revue A v3). Une commande refusée lève `CommandRefused` **sans rien lancer**.
   - git : options globales connues seulement (`-C`, `--no-optional-locks`, `--literal-pathspecs`,
     `-c` pour `core.quotePath`, `user.name`, `user.email`, `core.fsmonitor=false`,
     `help.autocorrect=0`, et `push.pushOption=` vide) ; sous-commandes que l'app lance ; `push`
     seulement sous trois formes, toutes construites par la barrière : `push -u <distant>
     refs/heads/<branche de Bobine>:refs/heads/<la même>` (« Ouvrir une PR », `pushBranch`), et
     `push --porcelain --no-follow-tags --recurse-submodules=check [-u] -- <distant>
     refs/heads/<b>:refs/heads/<b>` (« Pousser » et « Publier la branche » de la vue Git, fiche
     312, `pushCurrentBranch` : la branche extraite de l'utilisateur, nom vérifié, distant après
     `--`) ; `fetch` d'un commit seulement, `config` en lecture, `submodule status`, `remote` en
     lecture (`get-url [--push] [--] <distant>`) ; jamais un programme
     `git-<commande>` direct. Tout le reste est refusé : alias, `include.*`, `--attr-source`,
     `core.hooksPath`, `rebase --exec`, `submodule foreach`…
   - Le lanceur impose `-c core.fsmonitor=false -c help.autocorrect=0` à chaque git, et retire de
     l'environnement `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_n`, `GIT_CONFIG_VALUE_n`,
     `GIT_CONFIG_PARAMETERS` et `GIT_CONFIG_SYSTEM`. `GIT_CONFIG_GLOBAL` et `GIT_CONFIG_NOSYSTEM`
     restent : ils désignent la configuration de l'utilisateur (ou l'isolent dans les essais), et
     aucun alias ne peut y remplacer une sous-commande permise.
   - gh et glab : les **formes exactes** que l'app lance (options groupées ou inconnues refusées) ;
     `gh api` limité à la lecture (GET) des règles de la branche de base.
   - `BOBINE_GH` et `BOBINE_GLAB` (faux outils des essais) sont sans effet dans l'app installée.
   - **Règle générale (revue A v4)** : toute poussée permise nomme sa refspec explicite `src:dst`,
     sans `+`. Sans refspec, git prend la destination **et** le forçage dans
     `remote.<distant>.push` (réglable par l'agent dans `.git/config`, ou par la configuration
     globale) : une poussée « exacte » pouvait faire reculer le `main` du distant.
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

## Ce que la barrière ne garde pas

- Les **commandes de préparation** d'un worktree (fiche 248, lancées par `sh -c` avec l'accord de
  l'utilisateur) et **tout ce que lance l'agent** (son terminal, ses outils) : la barrière garde les
  commandes de l'app, pas celles de l'agent.
- La configuration du dépôt écrite par l'agent (`.git/config`) : un réglage qui lancerait un
  programme pendant une commande permise (`core.fsmonitor`) est neutralisé par le lanceur ;
  d'autres restent possibles : `diff.external`, filtres, `core.sshCommand`, `credential.helper`,
  une URL `ext::`, des crochets, qui s'exécutent pendant un `push` ou un `fetch` de l'app. C'est un
  droit que l'agent détient déjà (il pourrait lancer ces programmes lui-même) : hors du périmètre
  de la barrière, qui garde ce que **l'app** demande au distant.

## Conséquences

- Toute nouvelle commande git, gh ou glab de l'app doit passer la barrière : une forme nouvelle
  (par exemple « Pousser » et « Publier » de la fiche 312) s'y ajoute explicitement, avec son essai.
- Une commande lancée par l'agent (son propre terminal) n'est pas concernée : la barrière garde
  l'app, pas l'agent ; l'essai d'invariants vérifie ce que Bobine fait ensuite.

### Ajout du 2026-12-02 (revue finale B du 316 intégré)

- **Une seule forme de poussée**, exigée par la barrière pour toute poussée de l'app (« Ouvrir une
  PR », « Pousser », « Publier la branche ») : `-c push.pushOption= push --porcelain
  --no-follow-tags --recurse-submodules=check [-u] -- <distant> refs/heads/<b>:refs/heads/<b>`.
  Les options de poussée du dépôt (sur GitLab : fusion d'office, suppression de la branche source)
  ne partent plus, ni les étiquettes de `push.followTags`. Le distant est un nom (ni chemin, ni
  URL), et le lanceur gardé vérifie juste avant que c'est un distant configuré.
- **`remote.<r>.receivepack` refusé** : une poussée avec ce réglage lancerait un programme écrit
  dans le dépôt. Rare et rarement légitime : « Pousser », « Publier » et « Ouvrir une PR » le
  refusent, nomment la clé et donnent la commande à copier. `pushurl` et `pushInsteadOf` sont
  refusés de même par « Ouvrir une PR » (comme par « Pousser » et « Publier »).
- **Les crochets restent permis** (`core.hooksPath`, `.git/hooks/pre-push`) : husky et les outils
  semblables doivent marcher, et `--no-verify` est exclu par l'ADR-0081. C'est un choix conscient :
  un crochet écrit par l'agent s'exécute pendant une poussée de Bobine, avec les accès de
  l'utilisateur ; la barrière ne le garde pas.

### Ajout du 2026-12-02, après-midi (revue finale B 2 du 316 intégré)

- **Poussée figée** (git 2.46 et plus) : l'adresse écrite dans `remote.<r>.url`, lue juste avant
  dans la file du dépôt, est figée pour la poussée elle-même (`-c remote.<r>.url=` puis
  `=<adresse>`, de même pour `pushurl` : les listes sont remises à zéro), et
  `--receive-pack=git-receive-pack` passe devant tout `remote.<r>.receivepack` (un `-c` ne le
  ferait pas : git garde la première valeur). La barrière exige ce gel exact, sur le distant nommé
  après `--`, ou aucun gel. Une règle `url.<…>.insteadOf` ou `pushInsteadOf` qui réécrirait
  l'adresse est refusée d'avance.
- **Limites** : avant git 2.46 (Debian 12, Ubuntu 24.04, git d'Apple), rien n'est figé — la
  poussée part par le nom, après les mêmes vérifications, et la course entre elles et la poussée
  reste possible pour `url` et `pushurl`. Sur toute version, une règle `insteadOf` écrite
  exactement entre la vérification et la poussée n'est pas rattrapée (elle ne se remet pas à zéro
  en ligne de commande). Les deux supposent un agent qui écrit `.git/config` à cet instant.
- **Environnement** : seules les `GIT_*` d'une liste blanche suivent les commandes de l'app
  (configuration de l'utilisateur, identité, connexion) ; `GIT_DIR`, `GIT_NAMESPACE` et toute
  autre variable qui change le dépôt ou les références sont retirées.
