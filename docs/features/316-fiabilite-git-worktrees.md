# 316 — Fiabilité de git pour les tâches filles et les worktrees

- **Statut** : fait, en relecture (troisième passage) — en grande partie remplacée par la fiche 329 (git light)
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
- **Rien n'est perdu sans être annoncé puis confirmé** : commits (tête du worktree, journal de la
  tête détachée, sous-modules, PR fusionnée), modifications non commitées, éléments ignorés. Tout
  est **remesuré au moment de supprimer** et comparé par **empreinte** à ce qui a été vu : la
  moindre différence, et c'est refusé et dit (ADR-0082, point 7 ; revue B).
- **Barrière à l'exécution** (ADR-0084) : aucune commande git, gh ou glab de l'app ne peut
  supprimer ou forcer sur un distant, même écrite autrement ; le réglage du dépôt « supprimer la
  branche à la fusion » est dit avant une fusion par Bobine.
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
- [x] **Empreinte** (revue B) : la vue, la boîte de suppression et les orphelins rendent l'empreinte
  de ce qu'ils montrent ; la suppression exige la même. Une conversation supprimée attend que son
  agent soit vraiment arrêté ; refus = worktree gardé, conversation dans son worktree (D4).
- [x] **Éléments ignorés** fichier par fichier (D1) : un dossier homonyme du départ compte, sauf
  fichiers identiques (taille puis contenu, en asynchrone, avec cache) ou une courte liste
  régénérable (`node_modules`, `.venv`, `dist`…), nommée dans l'annonce ; git en échec = refus.
- [x] **Fermeture de l'app** : même mesure (`--directory`, tampon borné) ; **orphelins** : dossier
  disparu montré à nouveau, seule la branche de Bobine supprimée (D5), illisible = refusé.
- [x] **Barrière** (ADR-0084, D7) et essai statique renforcé (P4-1) ; **D8** : réglage du dépôt dit.
- [x] **Revue C** (interface) : un seul modèle de confirmation (`ConfirmBlock`), avertissements
  courts (tête ambre, détail gris), textes propres à chaque cas (renommée, tête détachée,
  suppression refusée avec lien vers la corbeille, partagé = « Archiver »), raisons qui nomment.
- [x] **Essai d'invariants au hasard** (`worktree-invariants.harness.ts`, 4 fichiers en parallèle,
  16 graines × 45 tirages) : identité des commits (pas leur nombre), branches locales, contenus de
  fichiers, aucune référence distante qui disparaît ou recule (push et PR fusionnée par faux `gh`),
  avec orphelins, corbeille, suppression réelle, brouillons, fermeture, « Tout nettoyer »,
  conflits, « Mettre de côté », dossiers ignorés et sous-modules. `verify` : graine 3 et une graine
  tournante par fichier (écrite au journal) ; `pnpm invariants` : les 16, la nuit et avant un tag.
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
- Troisième passage (revues A, B, C) : `measureLoss` et l'empreinte dans `worktree-loss.ts` ;
  `git/command-guard.ts` (barrière, ADR-0084) branchée sur `gitCommand` ;
  `conversations/worktree-holding.ts` (worktrees tenus, suppression d'une conversation, cible du
  cycle, sortie du worktree : `manager.ts` repasse à 1 003 lignes comptées, sous les 1 008 de
  `1.4`) ; `AgentHost.stopAndWait` ; `pr-watch.ts` lit `deleteBranchOnMerge` ; renderer
  `ConfirmBlock.tsx`, `confirm-block.css` ; `package.json` : `pnpm invariants` ; `e2e.yml` (job de
  nuit) et `release.yml` (avant un tag) le lancent.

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
- 2026-12-01/02, troisième passage (revues A, B et C de la v2, `revue-316-v2-*.md`). Rouges
  relevés en rejouant les nouveaux essais sur `0725c9e3` (fin du deuxième passage) :
  `scratchpad/lots-1.4/316/rouge-revue-b.log`, `rouge-revue-a-main.log`, `rouge-revue-c.log`.
  - Revue B : 10 essais sur 11 rouges (`worktree-revue-b-316.test.ts`) — empreinte au lieu des
    comptes, agent vraiment arrêté, `ignoredInTheWay` en échec, dossier ignoré homonyme, `sameInStart`
    sur un gros fichier, fermeture de l'app, orphelin au dossier disparu, `held` absent, tête de la PR
    fusionnée. P4-1 : « seule la barrière construit un push » rouge sur `0725c9e3`. P4-2 :
    `manager.ts` 1 003 lignes comptées (limite 1 050). P5 (graines) : `seedsFor`, `pnpm invariants`.
  - Revue A : 8 rouges sur 10 (`worktree-attaque-316.test.ts`, A1 à A10 repris avec les attentes de la
    correction) — A1/D1, A2/D3, A2b/D4, A3/D5, A4/D9, A8/D2, D10, et A7 (rouge sur `0725c9e3` par le
    câblage de `held` de l'essai ; le défaut n'était pas là) ; A5 et A10 verts avant comme après.
    D6 : 1 rouge (`DeleteDialog.test.tsx`). D7 : `command-guard.test.ts` (4 essais ; le module
    n'existait pas). D8 : 2 rouges (`pr-watch.test.ts`, `PrCard.test.tsx`).
  - Revue C : 20 rouges composant (`WorktreeBar316`, `MergeAbort`, `OrphanWorktrees`,
    `WorktreeStart`, `Transcript`, `DeleteDialog`) — B1, M1 à M7, H2 à H4, F1 à F4.
  - Rattrapés par les essais existants pendant ce passage : la suppression d'un orphelin avait
    perdu sa vérification « un worktree encore là est rangé dedans » (`worktree-cycle-301`,
    rétablie avant la mesure) ; une fusion que « Tout fusionner » refait (base en premier parent)
    laissait au journal un commit au contenu identique, annoncé à tort comme abandonné
    (`children-merge`, 4 essais : un commit abandonné dont les parents sont gardés et l'arbre est
    celui d'une tête de branche n'emporte rien).
  - Essais d'avant adaptés à D8 et D10, jamais affaiblis : une branche de suivi seule ne garde plus
    rien (`worktrees.test.ts`, `worktrees-remove.test.ts` : refusé, annoncé) ; les commits gardés
    par la seule tête d'une PR fusionnée sont annoncés puis supprimés sur confirmation.
  - Après : tous verts ; invariants 16 sur 16 (720 tirages).
- Écarts du troisième passage :
  - Les courses de suppression (`cleanup`, `remove`, suppression de conversation,
    `ChildrenMerger`, `mergeAbort`, `pickSide`) passeront par `inRepoQueue` **après la fusion de la
    fiche 312**, avec une relecture de `busyIn` et `held` juste avant chaque commande destructive ;
    `undo-commit.ts` prendra la version de la 312.
  - La 312 (« Pousser », « Publier ») devra passer par la barrière : `pushBranch` n'accepte que
    `push -u <distant> <branche de Bobine>` ; ses formes s'y ajouteront explicitement, avec un essai.
  - Sombre : le rouge de `.btn.danger` reste proche de l'accent terracotta ; dans le modèle unique,
    le refus est en texte seul, si bien qu'un seul bouton plein se voit (M3).
  - L'avis d'une suppression refusée ne détaille pas ce qui a changé (« il a changé depuis votre
    choix, ou il sert encore ») ; le lien ouvre Réglages › Données (H4).
- 2026-12-02, quatrième passage (revues A, B et C v3 de `8e1c1e78`). Les nouveaux essais rejoués sur
  une copie de `8e1c1e78` (installée à part, sans lien vers ce worktree) : **30 rouges**
  (`scratchpad/lots-1.4/316/rouge-v3.log`), tous verts après.
  - Revue A v3 : P1, P1 inverse, P1b, P2, P3, P4, P5 (`worktree-perte-v3.test.ts`, 6 rouges, le
    cas inverse était déjà refusé) ; barrière B1, B2, B3 (`command-guard-v3.test.ts`, 6 rouges ;
    « `remote.origin.mirror` réglé par l'agent » vert avant comme après : git refuse). Le harnais
    d'invariants ne permet plus `sub/` d'office, compte journaux, `refs/stash`, têtes des
    orphelins et sous-modules, joue P1, P1b, P2, P3, P5 et l'agent qui réécrit un fichier montré,
    et exige des suppressions réussies dans chaque part.
  - Revue B v3 : D1 (taille et date de chaque fichier dans l'empreinte), D2 (question figée,
    redemandée si l'empreinte change), D4 (journal en lots, 150 commits abandonnés sous 30
    commandes et une seconde, sous-module au nom avec espace, mesure une fois de moins), D5
    (`canLeaveWorktree` avant toute suppression), D6 (essais du gestionnaire sur
    `manager.heldWorktrees()`), D7 (délai dépassé = rien de supprimé), D9 (job de nuit lançable à
    la main, `pnpm invariants` dans la procédure de publication), D10 (message « sans vous avoir été
    montré », `log -g` illisible = refus, `detachedCount` illisible = rien de montré, orphelin
    verrouillé = échec dit). `worktree-revue-b-v3.test.ts` : 7 rouges sur 9.
  - D3 (tailles) : `agent-host.ts` 999 lignes comptées (plafond 1 050), `worktree-cycle.ts` 749
    (plafond 800), par des sorties propres (`answerPermission`, `childUpdateEvent`,
    `validControl`, `authBlocker`, `bridgeOptions`, `respondAndRemember`, `ForgeBudget`, `PrHeads`,
    `forgeErrorText`, `commitDateIn`).
  - Revue C v3 : D1 à D9 (`ConfirmBlock.test.tsx`, `WorktreeBar316`, `DeleteDialog`,
    `AppAlertsBar`, `worktree-ipc`), 11 rouges composant. PR fusionnée avec commits seulement dans
    la PR (`askRemote`, `lossPrOnly`) : essai composant.
  - CI Windows : les noms des éléments ignorés étaient écrits avec `\` (`path.join`) ; ils le sont
    avec `/`, comme git.
  - Captures après correction, par une instance du pilote (profil temporaire, agent factice, bac
    jetable de `recette-git-1.4`), arrêtée ensuite : `scratchpad/cap316/captures/` — question de
    « Nettoyer » à la place des boutons, tête détachée (en-tête, raison dite une fois), boîte de
    suppression (branche renommée, commits hors de toute branche, régénérables), avis en haut de la
    fenêtre après une suppression refusée, orphelin et sa question ; sombre, clair, Aurore ; 1 280 et
    760 ; une en anglais. Vu en capturant et corrigé : Échap dans la question d'un orphelin fermait
    aussi les Réglages (`SettingsDialog`, essai) ; « Fusionné dans main » taisait les commits hors de
    toute branche ; les régénérables avaient une majuscule au milieu de la phrase de la boîte.
  - Invariants : `pnpm invariants` 16 sur 16 verts. Une graine (8) a d'abord été rouge par le
    harnais lui-même : la fusion par squash de la « forge » se faisait dans le dossier de
    l'utilisateur ; elle se fait maintenant dans un clone à part.
  - e2e de `8e1c1e78` rouges sur GitHub (`worktree-cycle` et `pr-ci`, « Nettoyer » sans effet) : la
    question confirmait l'empreinte d'une vue qui datait (fichier effacé juste avant, PR fusionnée
    depuis la dernière lecture), et le main refusait, sans rien dire de plus qu'à l'ouverture.
    Corrigé : la vue est relue quand la PR passe à « fusionnée » ; la question relit la mesure à
    son ouverture ; une confirmation avant cette relecture l'attend et la confirme si elle ne fait
    que retirer des parties montrées (`lossParts`), sinon redemande. Essais composant ; en local,
    sous le verrou : `worktree-cycle` et `pr-ci` (clair et sombre) et les six suites `filles*`
    vertes. CI Windows : noms des éléments ignorés avec `/` (`path.join` y mettait `\`).
- Écarts du quatrième passage :
  - `GIT_CONFIG_GLOBAL` et `GIT_CONFIG_NOSYSTEM` restent dans l'environnement de git (configuration
    de l'utilisateur, isolement des essais) ; la liste blanche rend leurs alias sans effet.
  - Le refus de `worktrees.notCommitted` reste couvert côté main (`conversations/worktree-316`),
    sans essai d'écran ni capture. À 760 px, le panneau se ferme : la question de « Nettoyer » n'a
    été capturée qu'à 1 280 (l'orphelin, la boîte et l'avis aux deux largeurs).
  - Les courses (`inRepoQueue`) restent à la fusion de la 312, comme prévu.
- 2026-12-02, cinquième passage (revues A, B et C v4 de `a0584e22`).
  - **V4-1 (bloquant)** : `push -u origin bobine/x` sans refspec prenait destination et `+` dans
    `remote.origin.push` (dépôt ou configuration globale) : le `main` du distant reculait, code 0.
    La poussée de l'app est maintenant `refs/heads/<b>:refs/heads/<b>`, seule forme permise ; règle
    générale et limites (crochets, `sshCommand`, `credential.helper`, `ext::` écrits par l'agent)
    dans ADR-0084. `command-guard-v4.test.ts` : 3 rouges sur `a0584e22`, verts. Le harnais joue une
    `remote.origin.push` hostile avant « Ouvrir une PR » : avec l'ancienne poussée, la graine 2 est
    rouge (« `refs/heads/main` reculée »), verte avec la nouvelle.
  - Revue C v4 : V1 (« Relire » et « Nettoyer » deux blocs distincts, rien qui efface dans l'état
    « a changé », focus au refus à chaque nouveau bloc), V2 (anciennes pertes retirées, avis dans
    le ton du texte), V3 (focus au refus même sans perte), V4 (un seul rouge danger en sombre, sur
    `.btn.danger` de toute l'app), V5 (« Fusionné dans main. » une fois, pause entre les pertes pour
    le lecteur d'écran, `notCommitted` en avertissement).
  - Revue B v4 : N1 (relecture qui ne fait pas que retirer = « a changé »), N3 (un seul nettoyage à
    la fois : bouton occupé pendant la relecture, et refus côté main par worktree), N4 (après une
    suppression réussie, quitter le worktree ne peut plus échouer : l'archivage seul est reporté,
    et dit), N5 (un fichier qu'un programme écrit encore est nommé dans le refus ; la suppression
    reste refusée tant qu'il bouge — le plus sûr ; aucune exception pour les journaux).
- Écarts du cinquième passage :
  - N6 : l'essai d'invariants reste séquentiel ; les courses (nettoyage et fusion en même temps,
    double nettoyage, tour lancé pendant `remove`) viennent avec l'intégration de la 312
    (`inRepoQueue`).
  - Le refus `notCommitted` porte un préfixe technique (`BOBINE_REFUSAL`) que l'interface retire ;
    lancé par l'outil des filles, l'agent le voit dans le texte de l'erreur.
- 2026-12-02, intégration de la 312 (et de la 313) dans `1.4-316`.
  - **N7** : « Pousser » et « Publier la branche » passent par la barrière. Leurs arguments sont
    construits par elle (`pushCurrentBranch`) : refspec `refs/heads/<b>:refs/heads/<b>` sans `+`,
    distant après `--`, `-c push.pushOption=` (vidé, jamais rempli), `--no-follow-tags
    --recurse-submodules=check` ; `pushurl`/`pushInsteadOf` restent refusés par la 312 (poussée
    redirigée). `remote get-url [--push] [--] <distant>` permis. Les essais de la 312
    (`folder-push*`, `repo-spelling`, `commit-draft`) passent par le lanceur gardé ; formes et
    contournements dans `command-guard-312.test.ts`. L'essai statique ne compte plus le renderer
    (aucun processus ; `CommitDock.tsx` nomme `'push'` sans être une commande).
  - **File du dépôt** : une seule pour l'app (`repoQueue`), partagée par `WorktreeCycle` et
    `Worktrees`. Suppression d'un worktree (« Nettoyer », suppression d'une conversation, « Puis
    nettoyer » des filles), « Abandonner la fusion », côté choisi d'un conflit et orphelins y
    passent, après la fusion, le commit ou la poussée en cours ; juste avant la commande, les tours
    (`idle` : la conversation, qui partage le worktree, qui travaille dedans — `busyIn`) et les
    worktrees tenus (`held`) sont relus. La commande `archive` du projet reste hors de la file.
    Essais : `worktrees-queue-316.test.ts` (un tour ou une tenue arrivés pendant l'attente
    refusent ; rien n'est relu avant que la file se libère).
  - **« Défaire »** (`undo-commit.ts`) : la version de la 312 (commit de fusion et premier commit
    refusés, `update-ref` qui compare et échange), avec la règle de la 316 : la base du worktree
    **et** la branche suivie, jamais l'une à la place de l'autre, plus toute branche distante
    connue.
  - Essai d'invariants : « Pousser » et « Publier » joués au hasard (dossier principal ou worktree,
    parfois après une `remote.origin.push` forcée, `push.default = matching`, un miroir, une
    branche suivie déplacée sur `main` ou une branche reculée) ; l'invariant 2 (aucune référence
    distante ne recule ni ne disparaît) les couvre, et les 16 graines exigent au moins une poussée
    réussie (`worktree-invariants-push.harness.ts`).
  - `WorktreeBar.tsx` relu à la main après la fusion : « Défaire » masqué quand un autre commit est
    venu derrière (312), « Fusionné dans main. » une fois (316) ; rien d'autre ne se recouvre.
- 2026-12-02, revues finales A, B, C du 316 intégré, chasse 1.4 dev et recette réelle.
  - **Revue B** : une seule forme de poussée, exigée par la barrière (`-c push.pushOption=`,
    `--no-follow-tags --recurse-submodules=check`, distant après `--`, refspec explicite) pour
    « Ouvrir une PR », « Pousser », « Publier » (R1, R2) ; « Ouvrir une PR » refuse `pushurl`,
    `pushInsteadOf` (R3) ; nom complet de la branche (`symbolic-ref` sans `--short`, R4) ; distant
    ni chemin ni URL, et configuré, vérifié par le lanceur gardé (R5) ; `remote.<r>.receivepack`
    refusé (ADR-0084, ajout daté). Essais : `push-hardening-316`, `push-redirect-316`.
  - **Chasse 1.4 dev (bloquant)** : remise d'une mise de côté en conflit défaite exactement
    (`stash-rollback.ts`) ; carte de groupe et carte d'une fille seule disent le stash gardé avec
    `git stash apply <hash>`. Chemins qui mettent de côté puis remettent : `WorktreeCycle.stashed`
    (fusion depuis la vue Git, « Réessayer », « Committer puis fusionner », fusion d'une fille par
    son onglet Git) et `ChildrenMerger` (« Tout fusionner », « Fusionner dans … » d'une fille seule,
    dans la file du dépôt) ; tous par `stashRestore`. Essais : `stash-rollback-316`, `WorkGroup`,
    invariant (conflit à la remise, fichier à côté, aucun marqueur ni non fusionné laissé).
  - **Revue A** : `keepOutsideMerge` avant `merge --abort` (fichier indexé hors de la fusion gardé,
    sans regarder les dates, F1, F2) ; `pickSide` refuse un fichier refait depuis l'affichage (F3) ;
    délai des essais d'invariant porté à 600 s (H-final). Essai : `merge-abort-316`.
  - **Revue C** : worktree mis de côté puis effacé en arrière-plan (`moveAside`), délai de
    `worktree remove` de repli à 10 min, message traduit (F1, `worktrees-gros-316`) ; « Défaire »
    comparé à la tête relue (F2) ; refus « dossier principal » effacé par « Actualiser » (F3) ;
    « Fusionner » et « PR » grisés pendant une fusion arrêtée, vrai nom de branche dans la saisie
    (F5) ; mise de côté de « Tout fusionner » dans la file ; une action qui attend la file plus de
    3 s le dit (avis en haut de la fenêtre) ; essai e2e `changes` attend la ligne complète.
  - **Recette** : fusion commitée base d'abord, sans commit jetable (`commitMergeBaseFirst`,
    signé si `commit.gpgSign`, repli sur `git commit`) ; « Repartir » décoché si partagé ou changé
    depuis ; aucune commande à copier qui suivrait `pushurl` ; des fichiers non suivis hors du
    chemin de la fusion ne la refusent plus (refusée pour autre chose, elle les liste tous, pour
    « Committer d'abord ») ; conversation bloquée (`needs-action`, après le tour) hors des tours.
    Essais e2e : `worktree-cycle`, `filles-retouches`, `commit-choisi` gardent un fichier suivi
    modifié dans le dossier principal, pour jouer le refus.
- Écarts (après la bêta, recette) : case worktree de la boîte de suppression cochée et grisée sans
  raison quand il est partagé ; refus de « Nettoyer » en trois paragraphes ; « apparu depuis »
  manquant pour un fichier écrit pendant la relecture ; carte PR « Ouverte » sans « Actualiser » ;
  « Ouvrir une PR » grisé sans raison ; HEAD détachée dite « depuis bobine/… ». Les crochets
  (`core.hooksPath`) restent permis pendant une poussée (ADR-0084).
- 2026-12-02, incréments après les revues finales 2.
  - **Incrément 1 (G1 de A, G4 de C)** : plus jamais `git worktree prune` (il oubliait tout autre
    worktree absent, avec son index et sa tête détachée) ; seul l'enregistrement du worktree visé
    part (`worktree remove --force <chemin>`), aussi pour un dossier déjà parti et un orphelin ; la
    barrière refuse `prune`. Essai `worktree-absent-316`, monde des invariants avec un worktree
    absent enregistré.
  - **Incrément 2 (F1 à F3 de B)** : poussée figée sur l'adresse vérifiée (git 2.46 et plus :
    `remote.<r>.url` et `pushurl` remis à zéro puis posés ; `--receive-pack=git-receive-pack`
    toujours, car un `-c receivepack` ne passe pas devant celui du dépôt) ; une règle `insteadOf`
    refusée d'avance ; avant 2.46, rien de figé (limite écrite dans l'ADR-0084). Jeton d'adresse
    masqué au journal et à l'écran. `GIT_*` en liste blanche (`GIT_DIR`, `GIT_NAMESPACE`… retirées ;
    `core.longpaths` de Windows ajouté après le filtre). Un seul `toolName` pour la barrière, le
    lanceur durci et la file (`git.cmd`, `GIT.EXE`). Essais `push-freeze-316`, `git-env-316`.
  - **Incrément 3 (G1 de C, avec la revue A du plan ; P4 de B)** : `worktree-purge.ts` revérifie
    avant chaque effacement d'un `.bobine-purge-*` (nom, vrai dossier et pas un lien, parent réel
    `realpath(dépôt)/.worktrees`, ni enregistré par git ni parent d'un worktree enregistré) ; repris
    au démarrage (dépôts connus de Bobine seulement) et au nettoyage d'un orphelin ; ce qui reste se
    voit dans Réglages › Données (« Effacement interrompu », « Reprendre »). `remote.<r>.vcs` refuse
    la poussée. Essais `worktree-purge-316`, `OrphanWorktrees`, `worktree-ipc`, e2e `worktree-cycle`.
  - **Incrément 3 bis (revues A et C de l'incrément 3 : I1, H1, H2)** : la purge refuse un dossier
    dont le `.git` pointe vers un enregistrement git encore là (worktree verrouillé resté de côté),
    ou qui est un dépôt ; toute purge passe par la file du dépôt (jamais pendant la fenêtre de
    `moveAside`) ; un renommage retour raté est journalisé et dit (« resté mis de côté »), jamais
    avalé ; « Reprendre » ne vise qu'un dépôt connu de Bobine (même liste qu'au démarrage). Un
    effacement refusé reste visible avec sa raison, « Reprendre » grisé (`aria-description`).
    Après « Reprendre », le focus va au bouton « Rechercher ». Essais `worktree-purge-316` (I1, H1,
    renommage retour), `worktree-purge-attaque-a-316` (reproduction de A), `worktree-ipc` (H2),
    `OrphanWorktrees` ; captures e2e `316-effacement-*` en clair, sombre, Aurore, 640 px et anglais.
  - **Incrément 3 ter (revue C de 3 bis : J1 à J3 ; revue A de 3 bis : I6)** : seules la
    vérification et la réservation d'un effacement passent par la file du dépôt ; l'effacement
    lui-même se fait hors de la file (un `node_modules` ne retient plus fusions ni poussées), et
    deux reprises du même dossier n'effacent qu'une fois (J1). Un worktree verrouillé resté mis de
    côté se remet à la place où git l'attend (« Remettre à sa place », dans la file, revérifié :
    `<gitdir>/gitdir`, vrai `.worktrees`, nommé par `worktree list`) ; place prise, la ligne la
    nomme et propose « Ouvrir le dossier », sans rien effacer ; le texte « Déverrouillez-le, puis
    Rechercher » (faux : seul `prune` débloquait) est retiré (J2). Sans `.git`, le nom d'origine
    (`.bobine-purge-<nom>-<tirage>`) est relu : refusé si git enregistre encore `.worktrees/<nom>`,
    et illisible (« Ouvrir le dossier ») si le nom ne se relie à rien (I6). Module
    `worktree-aside-ipc.ts` (sorti de `worktree-ipc.ts`), canaux `worktree:restoreAside` et
    `worktree:revealAside`. Essais `worktree-purge-316` (J1, J2 en vrai git, I6), `worktree-aside-ipc`,
    `OrphanWorktrees` ; capture e2e `316-effacement-bloque` (4 thèmes, 640 px, anglais).
  - **Incrément 4 (G2 de A ; K1 à K3, G3 et G5 de C)** : « Mettre de côté » ne prend plus que ce
    qui refuse la fusion : `git stash push -u -- ':(top)' ':(exclude,top,literal)<fichier>'…`
    laisse en place les non suivis que la fusion n'écrit pas (`MainDirty.untouched`) ; un renommage
    indexé part entier avec son index (un `stash push -- <chemins>` le coupait en deux, essayé en
    vrai git) ; après la mise de côté, ce qui est encore sur le chemin de la fusion est relu (dépôt
    imbriqué, que `stash` ignore) : remise, puis refus nommé ; une modification que `stash` ne
    prend pas et que la fusion n'écrit pas (sous-module, fiche 301) ne la retient pas. Un non suivi qui ne diffère que par la casse d'un fichier
    de la fusion la refuse ; un dépôt imbriqué (`vendor/`) est comparé sans son « / » final.
    « Committer d'abord » ne demande plus de cocher un non suivi hors du chemin. K2 : une seule
    ligne par worktree mis de côté (l'enregistrement de git n'offre plus « Nettoyer », refusé aussi
    côté main) ; K1 : raison en une ligne, la place en infobulle ; K3 : capture de la place prise.
    G3 : « Annuler » après « Committer d'abord » relit le refus (`worktree:mainDirty`), dans la
    barre comme dans les cartes. G5 : « Ouvrir une PR » grisé dit sa raison (infobulle et
    `aria-description`) ; les branches des filles sont relues au retour sur la fenêtre ;
    « Nettoyer » un gros orphelin le met de côté dans la file et l'efface après (« Effacement en
    cours », liste relue jusqu'à la fin) ; « Laissé décoché, rien n'est touché » en ambre. Canaux
    `worktree:restoreAside` et `worktree:revealAside` réunis en `worktree:aside` (plafond de
    `ipc.ts`). Essais `main-stash-partial-316`, `worktree-purge-316` (K2, G5), `CommitBars` (G3),
    `WorktreeBarOutcome`, `useChildrenMerge`, `BranchDialog`, `OrphanWorktrees`.
    La règle de la 312 attendait la fusion de la 312 dans 1.4 : faite à l'incrément 5.
  - **Barrière de `stash` (P4 de B)** : seules les formes de l'app passent (`push` avec ses
    options et des chemins après `--`, `apply [--index] <hash>`, `drop [-q] stash@{N}`, `list`,
    `show`) ; `clear`, `pop`, `save`, `branch`, `store`, `stash` nu sont refusés. « Ouvrir le
    dossier » mis de côté reste permis en lecture seule (seul « Remettre à sa place » est refusé).
    La ligne d'un worktree mis de côté montre son nom d'origine, le nom interne en infobulle.
    Essais `command-guard` (formes permises et refusées), `read-only-guard`, `OrphanWorktrees`.
  - **M1 (revue A de l'incrément 4)** : « Autre agent » sur une conversation commencée en worktree
    ne reste plus dans ce worktree (la nouvelle ne le tiendrait pas, « Nettoyer » effacerait son
    travail) : seul un brouillon y reste ; sinon le dépôt principal, même sous-dossier. Le défaut
    était aussi dans 1.4 seule. Essai `discussion-space` (M1).
  - **Incrément 5 (règle de la 312)** : 1.4 fusionnée (312 comprise). « Committer » de la barre
    du worktree et « Committer d'abord » suivent la règle de la vue Git, avec ses fonctions et ses
    textes (`commit-check.ts`, `ConflictStop`, `MarkersConfirm`) : un fichier non fusionné du
    dépôt refuse le commit ; des marqueurs dans les cochés demandent « Committer quand même »
    (une ligne, deux boutons de même hauteur, focus sur « Committer quand même ») ; une
    vérification illisible ne laisse rien partir. « Committer d'abord » lit le dossier principal
    (`worktree:commitCheckMain`, dépôt connu de Bobine seulement). Le hook commun
    `useCommitStop` sert aux deux chemins ; les canaux des orphelins et mis de côté passent dans
    `worktree-orphans-ipc.ts` (plafond de `ipc.ts`). Essais `CommitRule312` (un par chemin,
    marqueurs et non fusionné), `worktree-aside-ipc` (dépôt inconnu refusé).
  - **Revues finales A et C** : le retrait de l'entrée remise relit sa place (`rev-parse
    stash@{N}`) juste avant le `drop`, et ne supprime que ce hash (une mise de côté faite entre-temps
    n'est jamais supprimée ; introuvable : rien de supprimé, noté au journal). « Committer d'abord »
    avant un lancement en worktree (`LaunchLine`, « Lancer en parallèle… », propositions, rôles)
    suit aussi la règle de la 312, dans le dossier de la mère (`changes:commitCheck`). Essais
    `stash-rollback-316` (mise de côté concurrente), `ChildDialog` (marqueurs, non fusionné).
  - **Recette finale, correctifs de la beta.1** : une mise de côté qui ne revient pas nomme le
    fichier en cause (non suivi de l'entrée qu'un fichier écrit par la fusion bloque) et donne
    `git stash apply <hash>`, en une ligne (f1) ; « Nettoyer » un worktree verrouillé est refusé
    d'avance en une ligne traduite, rien ne bouge, et la question se ferme (w1) ; plus de « . »
    caché qui se voyait seul sous une perte (pause du lecteur d'écran par une liste) ;
    « Committer » grisé de la barre dit pourquoi ; une conversation bloquée (`needs-action` :
    connexion à faire, quota) n'est plus « en train d'écrire » (ni côté main, ni dans la vue Git).
    Essais `stash-rollback-316` (f1), `worktree-purge-316` (w1), `WorktreeBar316`, `folder-turn`,
    `SidePanelBlocked` ; captures e2e `316-mise-de-cote-pas-revenue`, `316-nettoyer-verrouille`.
  - **CI Windows de la 1.4** : chemins rendus par git (`C:/…`) comparés en texte brut à des chemins
    de l'app (`C:\…`). Côté produit, l'effacement d'un dossier mis de côté comparait ainsi les
    worktrees enregistrés : sous Windows, un enregistrement écrit autrement (casse, séparateurs)
    pouvait ne pas bloquer l'effacement (I6) ; « Remettre à sa place » ne retrouvait pas la place.
    Comparaisons par `samePath` / `insidePath` (sans casse ni séparateur sous Windows), place en
    chemin du système (`nativeGitPath`). Côté essais, l'invariant « worktree absent gardé » et un
    essai lisaient `worktree list` en texte brut : comparés entrée par entrée, sans rien relâcher.
    Essais `worktree-purge-316` (enregistrement écrit à la Windows), `git-platform` (`insidePath`).
  - **CI Windows (fin)** : la détection du verrou (w1) compare déjà par `samePath` (vu en CI : le
    refus est bien dit) ; seuls des essais lisaient `worktree list` en texte brut, dont deux
    `not.toContain` qui passaient toujours sous Windows : comparés par `samePath`. N4 : le dossier
    principal est un chemin du système (`\\repo` sous Windows), l'essai le joint par `node:path`.
    D4 : temps processeur du fil au lieu de l'horloge, le compte de commandes git (≤ 30) gardé.
    `children-merge` « conflit sur la deuxième » : lenteur de git sous Windows (voisines 9 à 9,5
    fois plus lentes qu'un Mac), délai porté à 90 s, mesure à l'appui.
  - **Reste à faire (beta.2)** : le message rédigé par l'agent qui arrive pendant la frappe se colle
    au texte tapé, sans séparateur ; le compteur du bandeau (« 2 modifications non commitées ») pas
    relu après le refus ; l'ancien nom d'un renommage indexé absent du formulaire « Committer
    d'abord » ; « apparu depuis » manquant pour un fichier écrit pendant la relecture ; une mise de
    côté qui bute sur un fichier garde tout (le renommage qui ne bloquait pas reste avec lui).

- 2026-12-04, **harnais des invariants sous Windows** (« fichier disparu sans annonce », graines
  16986 part 3 et 5609 part 4, CI Windows seulement) : défaut de l'essai, pas une perte produit
  (le dépôt imbriqué était annoncé et confirmé). Le harnais collait `/` après des `join` qui rendent
  des `\` sous Windows : annonce des dépôts imbriqués et des entrées `?? dossier/` jamais reconnue,
  marqueurs de conflit jamais cherchés, réécriture après l'affichage (revue B v3 D1, D2) jamais
  jouée, `git show HASH:chemin` en `\`. Corrigé par `worktree-invariants-paths.ts` (`within`,
  `inWorktrees`, `gitPath`, sur `samePath` / `insidePath` de `git-platform.ts`). Deuxième défaut,
  sur tout système : `copiesOf` prenait un fichier d'un dépôt imbriqué pour « suivi et inchangé »
  (`status --porcelain -- fichier` y est vide) ; il faut maintenant `ls-files --error-unmatch`.
  Essais : `worktree-invariants-paths.test.ts` (clés `path.win32` et posix, et l'ancien défaut) ;
  `worktree-invariants-contre.test.ts` (graine 16986, 8 tirages : verte avec l'annonce, rouge sans
  elle, aux clés du système et à celles de Windows ; rouge aussi grâce au nouveau `copiesOf`,
  vérifié par mutation). Sous Windows, la graine 5609 jouera désormais la réécriture après
  l'affichage, comme sur Mac, où le worktree est alors gardé (empreinte changée).
- 2026-12-04, **délais de la part 3 sous Windows** (graines 31530 et 33540, 600 s) : lenteur, pas
  blocage (sur Mac, 45 tirages finis en 100 s, au plus 7 s par tirage, environ 3 700 processus git
  dont 80 % lancés par le harnais ; Windows est environ 5 fois plus lent). Le harnais lance 40 % de
  processus git en moins, sans vérification retirée : marqueurs de conflit lus dans le seul dossier
  principal, `copiesOf` dans le seul worktree visé (`related`), têtes des worktrees lues dans
  `worktree list --porcelain`. Mêmes appels du produit, même partie : 100 s → 64 s sur Mac.
  Aucun délai relevé ; à confirmer sur la CI Windows.
- 2026-12-05, **revue indépendante du harnais** (`revue-harnais-win.md` : approuvé, sans bloquant).
  - **Ce que `ls-files --error-unmatch` a vraiment corrigé (M2)** : bien plus que les dépôts
    imbriqués. Avant, sur tous les systèmes, `copiesOf` prenait pour « suivi et inchangé » tout
    fichier dont `status --porcelain -- fichier` est vide. Dès que la perte était confirmée (60 %
    des cas), le harnais ne voyait donc aucune perte :
    - de fichier ignoré (`secretN.local`, `data/baseN.sqlite`) ;
    - de `node_modules/…` ;
    - de fichier ignoré d'un sous-module ;
    - de fichier d'un dépôt imbriqué.
  - Mesuré par la revue sur des mutants du produit : la base laissait passer les mutants « dépôts
    imbriqués », « fichiers ignorés » et « sous-modules » ; le harnais corrigé les attrape. Les clés
    `regenerable` sont équivalentes avant et après, pas plus strictes.
  - **Contre-essais à graine fixe (M3)**, dans `worktree-invariants-contre.test.ts`, avec
    `PlayOptions.forget` :
    - graine 16986 : `repos` et `ignored` ;
    - graine 30 : `submodules` ; c'est l'une des deux graines sur seize où le mutant se voit, la
      graine tournante l'attraperait rarement.
  - Chacun est rouge sous son mutant, vert avec l'annonce, aux clés du système et à celles de
    Windows. Avec l'ancien `copiesOf`, les six restent verts.
  - **Reste à faire (M4)** :
    - les fichiers d'un worktree orphelin ne sont pas dans le relevé « avant » : `files()` ne
      parcourt que le dossier principal, sans `.worktrees`, et les worktrees tenus. Une perte
      pendant « orphelins » n'est vérifiée que pour les commits et les branches ;
    - la remise de la mise de côté après une fusion (retour en arrière après un `stash apply` en
      échec, entrée gardée après un échec) n'est jamais tirée par le jeu au hasard. Elle ne repose
      que sur les essais dédiés à F2.
