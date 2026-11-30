# 303 — Fiabilité du cœur des agents (chasse 1.3)

- **Statut** : fait, en relecture
- **Dépend de** : 020, 043, 103, 122, 142, 157, 278
- **Agents** : les deux — tout est générique (hôte d'agent, file d'attente, suivi des sous-agents,
  fil) ; le sous-agent d'arrière-plan ne concerne aujourd'hui qu'OpenCode 2 (profils
  `subagentReplay` + `background`), sans code propre à un agent.

## Pourquoi

La chasse aux bugs de la 1.3 (domaine « cœur » : hôte d'agent, ACP) a prouvé, par des essais
rouges contre l'agent factice, des défauts qui perdent un message, dépensent sans accord, laissent
une carte ou un indicateur « en cours » pour toujours, ou relancent un envoi après « Arrêter ».

## Critères d'acceptation

- [x] **Plafond de coût et file** : un message en file pendant le tour qui franchit le plafond ne
  part pas seul ; il reste visible et part quand le plafond est relevé (« Continuer »), sur
  « Envoyer maintenant », ou avec « Aucun » puis une reprise (`holdQueue`, `queueGate`).
- [x] **Sous-agent d'arrière-plan** : session relue identique, sans travail relayé, pendant
  `FOLLOW_STALL_MS` (15 min ; ×4 si un outil est encore en cours) : fini sans réponse, la carte dit
  « Fini sans rapport lisible » ; l'agent qui sort (plantage) remet le suivi à zéro (`lost`).
- [x] **Rejeu après nouvelles tentatives** : chaque tentative ratée (`attempt-failed`) marque le
  message comme renvoyé (`resent`, comme D10) ; la réconciliation du rejeu absorbe les copies.
- [x] **Cartes d'un hôte remplacé** : fermées dans le fil (« Relancer », dossier ajouté,
  archivage, mise en veille) ; identifiants préfixés par hôte (`h<n>-permission-1`), jamais
  confondus avec ceux du suivant ; rien d'écrit dans une conversation supprimée.
- [x] **« Arrêter » pendant l'arrivée d'une autorisation** : une demande enregistrée après l'arrêt,
  dans le même tour, est refusée d'office (`cancelled`), sans carte ; l'agent n'est plus tué.
- [x] **Préparation refusée** : la file (et une réponse tardive) qui attendait repart ; un lot de la
  file refusé à son tour y est remis une fois, sans boucle.
- [x] **Lot de la file en préparation à « Relancer »** : rendu à l'hôte suivant (`takeQueued`), en
  premier, sans avis d'erreur ni envoi à l'ancien.
- [x] **« Arrêter » puis panne réseau** : pas de nouvelle tentative ; l'échec est dit.
- [x] Testé contre l'agent factice (scénarios `jetons-sans-cout`, `permission`, `question-bob`,
  `reseau-coupe`, `streaming-texte`, `lent`, `erreur`, `sous-agent-hors-tour-explo-2-3`, nouveau
  `reseau-apres-arret`).

## Plan

1. Tests de caractérisation d'abord (verts sur `60d9ca7c`) : file d'attente, arrêt, autorisations,
   plafond, suivi des sous-agents, rejeu, cartes d'un hôte remplacé.
2. Une correction à la fois, chacune avec l'essai rouge du chasseur (adapté à `1.3`) et ses cas
   voisins.
3. Place faite dans `agent-host.ts` et `manager.ts` (plafond de 1 050 lignes) : options sorties dans
   `agent-host-options.ts` et `manager-options.ts`, sans changement de comportement (réexportées).

Fichiers : `agent-host.ts`, `agent-host-options.ts` (nouveau), `message-queue.ts`,
`pending-requests.ts`, `subagent-tracker.ts`, `conversations/cost-cap.ts`, `manager.ts`,
`manager-options.ts` (nouveau), `live-agents.ts`, `host-options.ts`, `shared/transcript.ts`,
`SubagentsCard.tsx`, agent factice (`fail-after-cancel`, `reseau-apres-arret`). Aucune dépendance.

## Journal

- **2026-11-29** — Lot « cœur » de la chasse 1.3, branche `1.3-303-coeur-agents` depuis `1.3`
  (`60d9ca7c`). Les trouvailles et essais du chasseur venaient de la branche des skills Office :
  repris sur `1.3` sans rien qui la concerne.
  - Plafond : la garde du gestionnaire (`queueGate`) est posée par `CostCapGuard`, et l'hôte la lit
    avant d'envoyer la file à la fin du tour (`holdQueue`) ; « Envoyer maintenant » passe outre
    (choix explicite) ; « Continuer » sans message retenu relance la file (`resumeQueue`). Le coût
    relu plus tard (Bob, relectures différées de la fiche 235) n'est pas attendu : seule la
    relecture immédiate de fin de tour compte.
  - Sous-agent : borne par absence de changement (signature de la session relue, travail relayé),
    pas par durée totale : un sous-agent qui avance n'est jamais coupé (essai de 40 min). La carte
    déduit « sans rapport » de `background` + `endedAt` sans `answer` (aucun champ ajouté).
  - Réponse tardive à `ask_user` pendant un tour refusé par le plafond : non retenue (réponse
    explicite de l'utilisateur à l'agent) ; hors du lot.
  - Écarté : délai de `session/close` (soupçon sans scénario factice, plus long à prouver que le
    temps du lot) ; réponse tardive qui remplace le message à renvoyer après une limite d'étapes
    (rare, soupçon).
  - Pas d'e2e local (méthode « marché ») : suites à lancer sur GitHub (voir le rapport du lot).

### 2026-11-30 — revue d'intégration (A3)

- **Régression corrigée** : après « Arrêter » ou un tour en échec, la file attend l'utilisateur
  (fiches 020, 043) ; mais un message refusé à sa préparation (pièce jointe absente) la faisait
  partir (`agent-host.ts`, `flushWaiting` sur tout refus). Désormais seule une file née pendant
  cette préparation repart (cas visé par 303) ; une file déjà là avant attend, avec ce qui s'y est
  ajouté pendant la préparation (dans l'ordre). La réponse tardive part comme avant.
- **Essais** (`agent-host-queue.test.ts`, agent factice réel) : arrêt et échec, puis refus (deux
  fois de suite) → rien ne part ; file laissée + message écrit pendant la préparation refusée →
  tout attend dans l'ordre ; « Envoyer maintenant » ensuite → la file part ; caractérisation d'un
  message accepté après l'arrêt. Rouges sur le code d'origine : 4. Inchangés et verts : l'essai de
  303 « message mis en file pendant la préparation d'un message refusé : il part ».

### 2026-11-30 — revue d'intégration (A4, A5)

- **A4 corrigé** : « Continuer » sur un message retenu par la carte du plafond l'envoyait avant la
  file retenue, plus ancienne, qui restait en attente (`cost-cap.ts`, `answer`). La file repart
  d'abord (`resumeQueue`) ; le message retenu la suit (il trouve l'hôte occupé et se met en file
  derrière). Si ce tour franchit à son tour le plafond relevé, le message attend dans la file,
  visible, et une nouvelle carte le dit.
- **A5 corrigé** : changer le plafond de la conversation (« Aucun », plafond relevé, plus aucun
  posé) ne faisait pas repartir la file retenue (aucun chemin de l'interface n'appelait
  `resumeQueue`). `setCap` la relance si le plafond n'est plus atteint ; toujours atteint
  (plafond trop bas, « réglages ») : elle reste retenue. Le message retenu par une carte attend
  toujours sa réponse.
- **Essais** : `cost-cap-queue.test.ts` (nouveau, agent factice réel) : ordre à « Continuer »
  (rouge sur l'origine), « Arrêter » sur le message retenu, caractérisation sans file ;
  « Aucun », `null`, plafond relevé (rouges), plafond changé mais atteint, « Aucun » sans file et
  deux fois, conversation inconnue. Titre d'un essai existant de `cost-cap.test.ts` corrigé (« la
  file repart seulement à la demande » ne tient plus) ; son corps est inchangé et vert.
- **Remarqué, non corrigé** : « Continuer » relève le plafond d'un pas à partir de celui de la
  carte, même si l'utilisateur a posé entre-temps un plafond plus haut (il est alors abaissé).

### 2026-11-30 — revue d'intégration (soupçon `afterTurn`)

- **Prouvé puis corrigé** : une exception pendant la fin de tour (un abonné qui lève au « prêt »)
  laissait `settling` levé pour la vie de l'hôte : plus jamais relançable (relance des skills
  Office, fiche 296). `afterTurn` remet `settling` à faux dans un `finally` ; le corps est sorti
  tel quel dans `settleTurn` (même ordre des évènements) ; le « prêt » redit ne part qu'après une
  fin de tour sans exception, comme avant.
- **Essai** (`agent-host-queue.test.ts`) : abonné qui lève une fois au « prêt » de fin de tour →
  l'hôte est relançable, le tour suivant se passe normalement. Rouge sur le code d'origine.

