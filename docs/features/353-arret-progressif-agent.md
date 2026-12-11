# 353 — Arrêt progressif de l'agent

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 138, 195, 208, 317
- **Agents** : tous — rien de propre à un agent : `session/close` (ACP, si l'agent l'annonce),
  fin de l'entrée standard, délai, puis signal au groupe. Bob 2.1.0 en est la raison (il attend son
  hook `SessionEnd` avant de quitter, journal des versions d'IBM), pas une exception.

## Pourquoi

Bob 2.1.0 lance un hook `SessionEnd` à la fin d'une session et « attend qu'il finisse avant de
quitter » (journal des versions 2.1.0). Bobine arrêtait un agent par SIGTERM au groupe dès la
fermeture d'une conversation ou de l'app, sans jamais fermer son entrée standard (`connection.close()`
du SDK ne ferme pas le flux d'écriture) : l'agent n'avait aucune occasion de finir proprement, et
un hook de fin d'équipe (journal, nettoyage) pouvait être coupé.

## Critères d'acceptation

- [x] Ordre de l'arrêt, partout où l'app arrête un agent (`AgentHost.stop`) :
  1. `session/close` si l'agent l'annonce — en quittant l'app ; à la fermeture d'une conversation
     (archive, veille), `releaseAgent` le faisait déjà avant l'arrêt (fiche 317) ;
  2. fin de l'entrée standard ;
  3. un délai borné (`agentExitMs`, 10 s en tout, fermeture comprise) pour que l'agent sorte seul ;
  4. seulement ensuite SIGTERM au groupe, puis SIGKILL 3 s plus tard (inchangé, fiche 195).
- [x] L'app ne reste jamais bloquée : en quittant, `will-quit` attend les arrêts progressifs
  (chacun borné), puis les groupes signalés (1,5 s), puis SIGKILL — au pire ≈ 11,5 s pour un agent
  qui ignore la fin de son entrée et SIGTERM.
- [x] Un agent qui sort de lui-même ne reçoit aucun signal ; ce qui reste de son groupe est arrêté
  comme avant (fenêtre de la fiche 195).
- [x] `stopAndWait` (fiche 316) attend le délai progressif en plus.
- [x] Testé contre l'agent factice : `--lent-a-quitter <ms>` / `MOCK_AGENT_SLOW_EXIT_MS` (sort
  après ce délai une fois son entrée fermée, comme Bob et son hook) et `MOCK_AGENT_EXIT_LOG`
  (`session/close`, fin de l'entrée, SIGTERM et sortie, horodatés) ;
  `agent-host-gentle-stop.test.ts` : agent lent (sort seul, sans signal, délai respecté), trop lent
  (SIGTERM seulement après le délai, app non bloquée), tenace (SIGKILL, attente bornée), arrêt hors
  fermeture de l'app (pas de `session/close`, entrée fermée d'abord). Les quatre échouent sans le
  correctif (SIGTERM d'emblée, entrée jamais fermée).

## Plan

- `process-tree.ts` : `endTreeGently(child, { before, waitMs })` (`before` : fermeture de session),
  suivi des arrêts en cours pour `treesStopping` / `settleStoppedTrees`.
- `agent-host.ts` : `stop()` passe par `endTreeGently` ; en quittant (`forGood`), `session/close`
  d'abord, connexion fermée après ; `agentExitMs` dans `TIMEOUTS` (`agent-host-options.ts`).
- Agent factice : `--lent-a-quitter`, `MOCK_AGENT_EXIT_LOG`.

## Journal

- 2026-12-10 — Constat : `connection.close()` (SDK ACP 2.12) rejette les requêtes en cours et
  coupe la lecture, mais ne ferme pas le flux vers l'agent ; `killTree` envoyait SIGTERM aussitôt.
  À l'arrêt de l'app, aucun `session/close` (seulement à la fermeture d'une conversation).
- 2026-12-10 — Fait (essais ci-dessus). Écart au plan : délai d'abord de 3 s, porté à **10 s**
  après le relevé réel (3 s aurait coupé Bob en pleine fermeture de session).
- 2026-12-10 — Relevé réel sur Bob 2.1.0 (client ACP d'essai, vrai dossier personnel pour la
  connexion, dossier de test jetable ; hook `SessionEnd` de test posé **seulement** dans
  `<dossier de test>/.bob/settings.json`, commande `sleep 1` encadrée de deux horodatages ;
  réglages globaux non touchés ; 0 bobcoin, aucun message au modèle) :

  | Cas | Sans hook | Avec `SessionEnd` (1 s) |
  |---|---|---|
  | sans session, fin de l'entrée | sortie en 17–27 ms | — |
  | `session/new`, puis fin de l'entrée | sortie en 2,9 s | sortie en 4,1–6,3 s |
  | `session/new`, `session/close`, fin de l'entrée | close 1,7–1,9 s, sortie en 12 ms | close 4,1–8,5 s, sortie en 15–35 ms |

  Le hook tourne **≈ 20 ms après `session/new`** (horodatages `debut`/`fin` du hook, une seule
  fois), pas à `session/close` ni à la sortie (lecture probable, non documentée : `session/new` met fin à la session de
  démarrage de Bob). La fermeture et la sortie s'allongent pourtant avec le hook : Bob a donc
  besoin de plusieurs secondes pour finir, ce que l'ancien SIGTERM immédiat coupait. Code de sortie
  0 partout. Le délai de 10 s couvre tous les cas vus ; un hook plus long que cela sera coupé, et
  le journal d'IBM demande justement de le garder court (« keep it fast »).
- 2026-12-11 — **CI Windows rouge après la fusion dans `1.6`** (`verify (Windows)`, 10 essais ;
  macOS et Linux verts). Trois causes, corrigées sur `fix/353-windows` :
  1. **Régression réelle sous Windows** : `stopAll` (fermeture de l'app) arrêtait désormais l'agent
     progressivement, puis effaçait aussitôt, **de façon synchrone**, le worktree d'une
     conversation jamais commencée (fiche 301). Sous Windows, un processus vivant tient son dossier
     courant : l'effacement échouait et le worktree survivait à l'app (`manager.test`,
     `worktree-guard.test`). Correction : `AgentHost.stop({ now: true })`, l'arrêt immédiat
     d'avant la fiche 353 (sans `session/close` ni délai), pour ce seul cas — un agent dont le
     dossier est effacé dans la foulée ; toutes les autres fermetures restent progressives. Écart
     voulu : les hooks `SessionEnd` de Bob ne tournent pas pour une conversation jamais commencée
     dont le worktree part avec l'app (ils tourneraient dans un dossier effacé). Essai : « arrêt
     immédiat (`now`) ».
  2. **Comportement propre à Windows, voulu** : Windows n'a pas de signal qu'un processus puisse
     attraper ; `kill` (SIGTERM) y termine l'agent sur-le-champ. Passé le délai borné, l'agent est
     donc arrêté de force sans rien voir, là où macOS et Linux lui envoient SIGTERM, qu'il peut
     noter. L'essai vérifie la même chose partout (ordre `session/close`, fin de l'entrée, délai
     respecté, sortie forcée), avec le seul « SIGTERM » vu par l'agent sous macOS et Linux
     (`POSIX_PROCESSES`) — rien de sauté.
  3. **Essais qui supposaient un arrêt synchrone** : `vanish` (`manager.test`) et I5
     (`manager-discussion.test`) appelaient `stopAll` puis effaçaient le dossier dans une boucle de
     reprises synchrone ; la fin de l'entrée standard part de la boucle d'évènements, que cette
     boucle bloquait, et l'agent ne sortait jamais (EPERM). Ils attendent maintenant la fin des
     agents comme l'app en quittant (`settleStoppedTrees`, `will-quit`).
  Hors fiche 353, même lot : l'essai des sources de hooks de Bob (fiche 354) attendait
  `~/.bob/settings/settings.json` en dur ; l'app montre les chemins à la façon du système
  (`homeShown` : `~\.bob\settings\settings.json` sous Windows), l'essai passe par `native()` comme
  les autres.
