# 317 — Délais et réponses tardives de l'agent bornés

- **Statut** : fait, en relecture
- **Dépend de** : 015, 028, 142, 157, 209, 303
- **Agents** : les deux — tout est générique : `session/close` et `session/delete` (ACP), raison
  d'arrêt `max_turn_requests` (ACP ; la limite est observée chez Bob, `session.maxTurns`), plafond
  de coût et outil `ask_user` de l'app. Rien d'imposé au profil de Bob.

## Pourquoi

Soupçons restés ouverts après la chasse aux bugs de la 1.3 (fiche 303 ; feuille de route 1.4, F5
à F7) : un agent qui ne répond pas à la fermeture traîne pour toujours ; une réponse tardive à une
question prend la place du message à renvoyer après une limite d'étapes, ou part au-delà du
plafond de coût sans accord ; « Arrêter » suivi d'une panne réseau pourrait retenter quand même.

## Critères d'acceptation

- [x] **F5 — fin de session bornée** : `session/close` (10 s) et `session/delete` (30 s par
  requête, la borne de `session-list.ts`, désormais partagée) échouent passé leur délai ; l'appelant arrête alors le
  processus (conversation archivée ou mise en veille, aparté, essai de l'agent). Prouvé rouge :
  l'appel attendait sans fin, l'agent restait vivant.
- [x] **F6 — réponse tardive après une limite d'étapes** : elle ne part pas dans la session à sa
  limite ; elle attend dans la file, visible ; « Rouvrir la session et continuer » renvoie le
  message refusé, puis la réponse part. Prouvé rouge : la réponse partait, était refusée, et
  « Rouvrir » la renvoyait à la place du message (« Continue » perdu).
- [x] **F7 — réponse tardive au plafond** (décision) : elle ne part pas au-delà du plafond ; elle
  rejoint la file retenue, visible, et part avec elle (« Continuer », plafond relevé ou « Aucun »,
  « Envoyer maintenant ») ; retirée de la file par l'utilisateur, elle ne part pas. Prouvé rouge :
  elle partait aussitôt, au-delà du plafond. Vaut aussi pour un coût relu après le tour (Bob) :
  quand un plafond suit la conversation, la file et les réponses tardives attendent la fin de la
  lecture du coût du tour (au plus 6 s ; elle finit d'elle-même à 5 s).
- [x] **Rien de perdu à « Relancer »** (revue) : les réponses tardives encore dans l'hôte, ou en
  préparation, passent à l'hôte suivant avec la file (avant elle).
- [x] **« Arrêter » puis panne réseau** : non reproduit. Déjà corrigé par la fiche 303 (essai
  `reseau-apres-arret`) ; deux variantes essayées, vertes sans correctif : Stop pendant une
  nouvelle tentative qui échoue en réseau, Stop pendant l'attente puis retour du réseau.
- [x] Testé contre l'agent factice : `--panne bloque-fermeture`, `limite-etapes-question`,
  `question-plafond` (deux questions ; `--sans-cout` ou `--cout-bob --cout-bob-delai`),
  `question-compactee`, `reseau-tentative-puis-arret` (nouveaux).

## Plan

1. Essais rouges d'abord, un par cas, contre l'agent factice réel (un scénario ou une panne par
   cas). Cas non reproduit : essais gardés comme caractérisation, aucun correctif.
2. F5 : `closeSession` et `deleteSession` de l'hôte bornés (`race`, comme `session/load` et les
   réglages), délais dans `TIMEOUTS` (`sessionCloseMs`, `sessionDeleteMs`). Les appelants
   arrêtent déjà le processus après un échec (`releaseAgent`, aparté, essai de l'agent, rédaction).
3. F6 et F7 : `flushLateAnswer` de l'hôte met la réponse tardive dans la file
   (`MessageQueue.adopt`) quand la file attendrait elle-même (dernier tour en
   `max_turn_requests`, retenu par `TurnLimitWatch.reached`, ou `holdQueue`). Hors de ces deux
   cas, rien ne change (elle part dès que l'agent est prêt, même après « Arrêter »).
4. `docs/acp.md` (limite d'étapes, historique de sessions), `docs/mock-agent.md`, CHANGELOG (la
   réponse visible dans la file est une différence pour l'utilisateur).

Fichiers : `agent-host.ts`, `agent-host-options.ts`, `turn-limit.ts`, `message-queue.ts`, agent factice (`agent.mts`,
`scenarios-limites.mts`, `scenarios-pendant-tour.mts`, `scenarios-pannes.mts`), essais
`agent-host-session-end.test.ts`, `agent-host-late-answers.test.ts` (nouveaux),
`agent-host-retry.test.ts`, `cost-cap-late-answer.test.ts` (nouveau). Aucune dépendance. Pas de
fichier de la fiche 314 (`session-controls.ts`, `acp-log.ts`, essai de l'accueil).

## Journal

- **2026-12-01** — Branche `1.4-317` depuis `1.4`.
  - **F5** : panne `bloque-fermeture` de l'agent factice. Rouge : `closeSession()` et
    `deleteSession()` ne rendaient jamais la main ; `releaseAgent` (archivage, mise en veille)
    n'arrêtait jamais le processus (encore vivant 5 s après). Corrigé dans l'hôte, au plus près
    du protocole : tous les appelants en profitent (l'aparté et l'essai de l'agent n'avaient
    aucune borne ; la rédaction du message de commit et la conversation vide gardent la leur,
    plus courte). 10 s pour la fermeture : un agent sain répond aussitôt ; 30 s par requête pour
    la suppression (`session/delete`), la borne de `session-list.ts` (corrigé le 2026-12-02 : ce
    journal disait 20 s, la borne d'ensemble de la suppression d'une conversation).
  - **F6** : scénario `limite-etapes-question` (une question, puis la limite). Rouge : la réponse
    tardive partait dans la session à sa limite, était refusée, et devenait le message de la
    carte : « Rouvrir et continuer » la renvoyait, « Continue » était perdu. Corrigé : après un
    tour en `max_turn_requests`, la réponse rejoint la file (qui attend déjà l'utilisateur dans
    ce cas, fiche 209) ; « Rouvrir » renvoie le message, puis la file part à la fin de ce tour.
  - **F7** (décision du tech lead à confirmer) : la fiche 303 avait laissé partir la réponse
    tardive au plafond (« réponse explicite de l'utilisateur »). Elle partait donc au-delà du
    plafond sans que rien ne le dise, alors que la file, elle, est retenue (fiche 303). Décidé :
    elle est retenue comme la file, et **visible** dans la file (jamais perdue sans le dire :
    l'utilisateur peut l'envoyer tout de suite, la modifier ou la retirer). Essai au niveau du
    gestionnaire avec le vrai gardien du plafond (`question-plafond`, `--sans-cout`) : rouge, puis
    vert ; « Continuer » la fait partir. Après une interruption par le plafond, « Continuer »
    envoie d'abord « Continue là où tu t'es arrêté », puis la file (ordre de la fiche 303,
    inchangé).
  - **« Arrêter » puis panne réseau** : non reproduit, pas de correctif. Scénario
    `reseau-tentative-puis-arret` (panne au premier envoi, puis la tentative répond et échoue en
    réseau à Stop) et retour du réseau après Stop pendant l'attente : verts sur `1.4`.
  - Remarqué à la lecture du code, non essayé ni corrigé (hors périmètre) : une réponse tardive
    encore en attente dans l'hôte pendant un tour (pas dans la file) ne passerait pas à l'hôte
    suivant à « Relancer » (`takeQueued` ne prend que la file) ; celles mises dans la file (F6,
    F7) la suivent.
  - **Essais** : unitaires contre l'agent factice (`agent-host-session-end`, `agent-host-late-answers`,
    `cost-cap-late-answer`, variantes de `agent-host-retry`) ; e2e touchées par `agent-host.ts` =
    suite complète (`pnpm e2e --changed --base 1.4`, 146 tâches) : 139 vertes au premier passage,
    7 rouges sous une charge de machine de 60 à 130 (autres worktrees en parallèle : `perf`,
    `commands`, `user-commands`, `quota`, `composer` ×2, `filles-retouches`, délais DevTools et
    processus lents à sortir), toutes vertes rejouées seules (`--jobs 1`). Rien dans l'interface
    n'a changé de rendu dans ces suites.

### 2026-12-01 — revue indépendante (`revue-315-317.md`, partie B)

F5, F6 et F7 confirmés rouges sur `1.4`, verts sur la branche. Points corrigés, chacun avec un
essai rouge d'abord (sauf mention) :

1. **Réponse tardive perdue à « Relancer »** (prouvé par le relecteur) : `takeQueued` ne rendait
   que la file. Il rend désormais le lot en préparation, puis les réponses tardives pas encore
   parties, puis la file (ordre d'envoi de `settleTurn`). Une réponse tardive en préparation
   passe par le même suivi que le lot de la file (`in-flight.ts`, sorti de l'hôte) : rendue à
   l'hôte suivant, elle ne part plus de l'ancien, sans avis. Essais (`agent-host-late-answers`) :
   réponse reçue pendant un tour (essai du relecteur, `question-bob` lent), réponse en préparation
   (`question-compactee` : la compaction fait attendre le contexte de session).
2. **F7 avec un coût relu après le tour (Bob)** : corrigé à la cause. La file et la réponse
   tardive lisaient le plafond juste après la première lecture du coût, avant l'écriture de Bob.
   Désormais, si un plafond suit la conversation (posé, ni « Aucun » ; `costWatched`, du gardien
   du plafond), elles attendent la fin de la lecture du coût du tour (`SessionCost.defer`), au
   plus `COST_WAIT_MS` (6 s). Sans plafond, ou pour un agent qui donne son coût par ACP, rien ne
   change ; « Envoyer maintenant » n'attend jamais. Prix assumé : avec Bob et un plafond, un
   message en file part jusqu'à quelques secondes après la fin du tour (dès que le coût est lu).
   Essai (`cost-cap-late-answer`, `--cout-bob --cout-bob-delai 600`) : rouge, puis vert.
3. **File pleine** : `adopt` s'arrêtait à 20 messages ; le reste partait ensuite avant la file,
   ou restait coincé. Les réponses rejoignent la file au-delà de la limite (elle borne ce que
   l'utilisateur tape, pas ses réponses), et `restore` ne laisse plus rien en route à
   « Relancer ». Essai : file retenue de 20 messages, réponse en 21ᵉ, tout part dans l'ordre (rouge
   avant).
4. **`turnLimit.reached` après l'arrêt de l'agent** : remis à faux par `stop()`
   (`agentStopped`), sauf pour « Rouvrir » ou « Nouvelle session », où le message refusé doit
   repartir avant la réponse. Pas d'effet visible avant : un arrêt annule aussi les cartes de
   question, aucune réponse tardive ne peut arriver après ; essai unitaire de `TurnLimitWatch`
   seulement (pas de rouge observable par l'hôte).
5. **Délais** : `session/delete` aligné à 30 s par requête (`TIMEOUTS.sessionDeleteMs`, repris par
   `deleteAgentSessions` et `deleteEachSession`) ; les bornes d'ensemble attendues par
   l'utilisateur restent plus courtes (20 s, 3 s). `session/close` à 10 s : la fermeture ne fait
   qu'attendre l'arrêt, et un délai dépassé ne perd rien. Durées réelles de Bob et d'OpenCode à
   relever dans `agents.log` à la prochaine recette.
6. **Essais ajoutés** : durée de `session/delete` bornée ; deux réponses tardives au plafond,
   dans l'ordre ; « Envoyer maintenant » d'une réponse retenue à la limite d'étapes
   (caractérisation : choix de l'utilisateur, elle part, est refusée et devient le message que
   « Rouvrir » renverra).

Fichiers en plus : `in-flight.ts` (nouveau), `session-cost.ts`, `session-list.ts`, `cost-cap.ts`,
`manager.ts` (un crochet `costWatched`, deux lignes).

### 2026-12-01 — seconde revue (`revue-315-317.md`, « Seconde revue »)

Verdict « bon pour la fusion » ; trois régressions faibles corrigées avant, chacune avec un essai
rouge puis vert :

- **R1 — message tapé pendant l'attente du coût** : l'hôte était prêt, le message partait aussitôt,
  devant la file et sans attendre le coût (au-delà du plafond possible). `send()` le met en file
  tant qu'un envoi attend la lecture du coût (`SessionCost.deferring`) ; il part avec elle, ou à la
  fin du tour de la réponse tardive retenue qui la précède. Essai `agent-host-cost-wait` (factice
  « comme Bob », `--cout-bob-delai 2000`, essai du relecteur).
- **R2 — minuteur de `defer` lié à sa lecture** : armé pendant une lecture, il est réarmé pour la
  suivante, et l'abandon de l'attente ne vise que la lecture où il a été armé. Sinon le tour
  suivant (court) retrouvait l'ancien trou de F7. Essai unitaire `session-cost` (minuteurs
  simulés).
- **R3 — `stop()` vide les envois retenus** (`clearDeferred`) : une relance du même hôte ne fait
  plus partir seule une file qui doit attendre l'utilisateur (fiche 043). Essai unitaire
  `session-cost` (pas de rouge observable par l'hôte : la méthode n'existait pas).
- **Mineur** : « Envoyer maintenant » pendant l'attente met la réponse tardive retenue en tête de la
  file (`adopt(…, true)`), avant le message choisi (avant : après). Essai `agent-host-cost-wait`.

Place faite dans `agent-host.ts` (plafond de 1 050 lignes) : `watched` passé une fois à
`SessionCost` au lieu de chaque appel, `compactCommand()` remplacé par `compactCommandOf` sur
place. Aucun changement de comportement.

- **2026-12-02** — Chasse technique de la 1.4 : la fiche se contredisait (30 s dans les critères,
  « 20 s pour la suppression » au journal du 2026-12-01). Le code dit 30 s par requête
  (`TIMEOUTS.sessionDeleteMs`, `agent-host-options.ts`) : le journal est corrigé. Les 20 s qui
  restent sont la borne d'ensemble d'une suppression de conversation
  (`AGENT_DELETE_TIMEOUT_MS`), pas le délai de `session/delete`. Documentation seulement.

- **2026-12-02** — Chasse technique de la 1.4 (majeur), plafond de coût : la consommation qui
  franchit le plafond arrive souvent juste avant la fin du tour (`usage_update` puis `turn-end`,
  agent factice et OpenCode). Le gardien demandait l'interruption trop tard, le tour finissait
  normalement, et la carte disait pourtant « Bobine a interrompu la réponse » ; une tâche
  planifiée était « Arrêtée au plafond ». `CostCapGuard` ne marque `interrupted` que pour un tour
  vraiment arrêté (`stopReason` `cancelled`, erreur, agent arrêté) ; sinon la carte
  `turnGuards.cap.ended`, et « Continuer » relève le plafond sans renvoyer « Continue ». Le
  planificateur ne note « Arrêtée au plafond » que pour une carte `interrupted`. Essais rouges
  puis verts : `cost-cap-turn-end.test.ts` (`streaming-texte`, `fil-long`, plafond de 0,01 $),
  `scheduler.test.ts` (carte avant ou après la fin du tour) ; l'interruption en plein tour
  (`cout-qui-monte`, `cost-cap.test.ts`, e2e `scheduled`) et les réponses tardives au plafond
  (`cost-cap-late-answer.test.ts`) inchangées et vertes. E2e `pendant-tour` : étape « 3 bis »,
  capture `chasse-plafond-depasse-fin-de-tour`.
