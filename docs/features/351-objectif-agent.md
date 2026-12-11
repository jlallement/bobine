# 351 — Objectif de session de l'agent

- **Statut** : fait, à fusionner — maquette v3 validée par Jérôme le 2026-12-10 ; commande de l'agent sans contexte (décision du tech lead, 2026-12-11) ; verify et e2e `--changed --base origin/1.6` verts le 2026-12-11 (clair et sombre)
- **Dépend de** : 275 (lecture de `session_info_update` / `opencode/retry`, même modèle)
- **Agents** : OpenCode (signal `opencode/goal`, à partir de 2.4.6) ; générique côté interface.
  Bob : rien de documenté ni d'observé, l'interface n'affiche rien (ADR-0011, `docs/agents.md`)

## Pourquoi

OpenCode a une commande `/goal <objectif>` : l'agent poursuit un but sur plusieurs tours, jugé
après chaque tour par un relecteur, jusqu'à ce qu'il soit atteint, mis en pause ou effacé. Depuis
2.4.6 (PR anomalyco/opencode#68394), il transmet cet état aux clients ACP. Bobine l'ignore :
l'utilisateur tape `/goal …`, le tour se termine aussitôt, et rien ne dit qu'un objectif court,
ni s'il est atteint. On l'affiche sous le titre de la conversation, et il disparaît une fois
atteint.

## Contrat établi (PR #68394 + traces réelles OpenCode 2.5.1, 2026-12-10)

Traces : `src/main/agent/__traces__/opencode-2.5.1/objectif-*.ndjson` (`HOME`/`XDG_*` jetables,
`opencode/big-pickle` gratuit, quota disponible).

- Porteur : `session/update` → `{ sessionUpdate: "session_info_update", _meta: { "opencode/goal": … } }`,
  seul dans la mise à jour (le titre arrive dans une autre `session_info_update`).
- Valeur : l'état complet (`Goal.State` d'OpenCode), ou **`null`** quand l'objectif est effacé
  (`/goal clear`, ou session supprimée).
  ```
  { id: string, objective: string (≤ 4000 car.), status: "active" | "paused" | "complete",
    reason?: string, rounds: number, maxRounds: number (50), stalls?: number,
    boot: string, updatedAt: number (ms) }
  ```
- `reason` (anglais, texte libre d'OpenCode) : pourquoi l'état a changé. Relevés :
  « Paused by the user », « Stopped by the user », « The session failed: … »,
  « Reached the limit of 50 rounds », « Not making progress: … », « The server restarted while
  the goal was active », et à `complete` la justification du relecteur.
- **Atteint n'efface pas** : `complete` reste l'état de la session jusqu'à `/goal clear` ou un
  nouvel objectif (nouvel `id`).
- `/goal …` rend `end_turn` en moins d'une seconde ; l'objectif est posé **après** la réponse
  (`active`, `rounds: 0`), et OpenCode renomme la session d'après l'objectif si elle n'avait pas
  de titre. Reprise : `active`, `rounds: 1`, `reason` retiré.
- **Le travail mené pour l'objectif n'est pas relayé par ACP** (2.5.1) : aucun message ni outil
  entre la pose et `complete` (11 s plus tard, fichier bien écrit). Seul ce signal dit qu'il se
  passe quelque chose.
- Seuls les **changements** sont envoyés : une session rechargée (`session/load`) avec un objectif
  ne le transmet qu'au changement suivant (limite assumée par la PR).
- Erreurs : `/goal pause` sans objectif actif → `-32603` « Internal error: No active goal to
  pause. » (idem `resume`) ; affichées comme toute erreur de commande.

## Conception

- **Main** : `opencode-goal.ts` lit `_meta["opencode/goal"]` (seul endroit, ADR-0011) et le traduit
  en état neutre `SessionGoal = { objective, status, reason?, rounds?, maxRounds? }` (lu :
  `active`, `paused`, `achieved`), ou `null` (effacé). Forme inattendue → `undefined` (rien ne change,
  comme `opencode/retry`). Déclaré dans le profil d'OpenCode : `goalStatus` (comme `retryStatus`),
  repère `session-goal` dans `specificItems` (Réglages › Agents) et la matrice de `docs/agents.md`.
- **État** : tenu par conversation dans le main, poussé au renderer par l'IPC typé ; pas gardé sur
  disque (au rechargement, OpenCode ne le redonne pas, et un serveur relancé met en pause les
  objectifs actifs : un état gardé serait faux).
- **Interface** (générique, ne voit que `SessionGoal`) — maquette v2
  `docs/maquettes/351-objectif-agent.html`, captures `docs/maquettes/351/` :
  - bandeau d'une ligne sous la barre de titre, au-dessus du fil, **hors de la zone qui défile**
    (dans `App.tsx`, pas dans le composant Transcript), famille des bandeaux existants
    (`--surface-2`, `--radius-md`) avec un filet de couleur en simple redondance ;
  - état = icône de forme distincte + mot : Lucide `Goal` « Objectif en cours », `CirclePause`
    « Objectif en pause » ; région nommée « Objectif » ;
  - en cours : l'objectif élidé (bulle et clic sur le texte = « Détails ») et « tour n/max » dès le
    1ᵉʳ tour (seul signe de vie, le travail n'étant pas relayé) ; en pause : la **raison** de l'agent
    à la place de l'objectif (`lang="en"`) ; « Détails » (`aria-expanded`, `aria-controls`) déplie
    l'objectif complet (défilant au-delà de 6 lignes), la raison et « Tours (limite) : n sur max » (le détail reste dans le DOM, `hidden`, cible de
    `aria-controls` ; « tour n/max » masqué une fois déplié ; bulle du texte tronquée à 300 car.) ;
  - **atteint : le bandeau disparaît** (demande de Jérôme) ; une ligne d'évènement reste dans le fil
    à sa place (coche + « Objectif atteint », l'objectif, « Avis du relecteur : … »), gardée avec la
    conversation (elle survit au rechargement, contrairement au bandeau) ;
  - effacé, aucun objectif, agent sans objectif, après redémarrage : rien ;
  - une seule zone `role="status"` hors du bandeau annonce les changements (« Objectif en cours »,
    « Objectif en pause : <raison> », « Objectif atteint », « Objectif effacé »), jamais le texte
    entier de l'objectif ; ni le passage d'un tour au suivant ; seulement pour la conversation
    affichée ; raison balisée `lang="en"` ;
  - sous 600 px, « Détails » ne garde que son chevron.
  - vocabulaire : « tour (d'objectif) / turn » au glossaire de `docs/traduction.md` (« relance » et
    « follow-up » sont déjà pris).
- **Décisions de la validation (2026-12-10)** : pas de repère dans la barre latérale ; la ligne
  « atteint » passe par le mécanisme des avis du fil, sans toucher Transcript (fiche 349).
- **Réalisé (phase 2)** :
  - `SessionGoalWatch` (`src/main/agent/session-goal.ts`), tenu par `AgentHost` : lit chaque mise à
    jour de la session ouverte hors rejeu, **même hors tour** (le travail de l'objectif suit
    `end_turn`) ; l'état part dans l'instantané (`AgentSnapshot.goal`, IPC `status` déjà typé),
    oublié à l'arrêt de l'agent. `status` y vaut aussi `achieved` ou `cleared` (avec l'objectif) :
    le bandeau ne montre que `active` et `paused`, les deux autres servent à l'annonce.
  - Atteint : un avis du main (`notice`, niveau `success`, message `sessionGoal.achieved` ou
    `…WithReason`, objectif coupé à 300 caractères sur une ligne), enregistré avec la conversation
    comme les autres avis, une fois par objectif (l'agent qui le redit n'en ajoute pas).
    `NoticeEntry` et Transcript inchangés : coche de `success`, retour à la ligne de `pre-line`.
  - `SessionGoalBanner.tsx` + `session-goal.css`, monté dans `App.tsx` sous `main-header` (une
    ligne, `key` = conversation : changer de conversation n'annonce rien), dans la colonne du fil.
    Chevron seul quand l'emplacement fait moins de 560 px (mesuré, `ResizeObserver`), au lieu des
    600 px de fenêtre de la maquette : le panneau ouvert rétrécit aussi la colonne.
  - Agent factice : `objectif-2-5` et `objectif-atteint-2-5` (`scenarios-opencode-2-5.mts`),
    rejouant les traces : commandes `/goal`, erreurs `-32603`, mises à jour hors tour, titre ;
    comme OpenCode, tous les blocs de texte du message forment l'objectif.
  - Le bandeau est posé au-dessus du fondu de la barre de titre (qui le voilait dès que le fil
    défile) et porte ce fondu sous lui. Étroit : « tour n/max » cède la place à l'objectif.
  - Écart à la maquette : la ligne « atteint » a l'aspect d'un avis `success` du fil (encadré
    vert pâle, coche), pas la ligne nue dessinée ; c'est le prix de « sans toucher Transcript ».
- **Hors champ** : boutons Pause / Reprendre / Effacer (ce seraient des commandes propres à
  OpenCode) ; afficher le travail non relayé (à voir avec OpenCode).

## Critères d'acceptation

- [x] Contrat de `opencode/goal` établi sur traces réelles (2.5.1)
- [x] `docs/acp.md` : contrat OpenCode et « Compatibilité Bob » à jour
- [x] Maquette validée par Jérôme (v3, 2026-12-10)
- [x] Adaptateur testé en rejouant les traces réelles (`session-goal.test.ts`)
- [ ] Bandeau : en cours (tour), en pause (raison), atteint → disparu + ligne dans le fil, effacé → disparu ; texte long élidé
      et complet accessible ; lisible sans la couleur ; clair, sombre, anglais
- [x] Testé contre l'agent factice (`agent-host-goal.test.ts` : pose, pause, reprise, efface ; atteint ; sans `goalStatus`)
- [x] e2e `objectif-agent` avec captures `351-*` (clair et sombre, relues) ; CHANGELOG fr/en

## Plan

Phase 1 (faite) : contrat, conception, maquette `docs/maquettes/351-objectif-agent.html`.

Phase 2 (après « maquette validée ») :
1. `src/shared/agent.ts` : type `SessionGoal` ; évènement IPC typé (preload).
2. `src/main/agent/opencode-goal.ts` (+ tests sur les traces) ; `adapters.ts` : `GoalStatusSource` ;
   `profiles.ts` : `goalStatus` sur OpenCode ; `capabilities.ts` : repère `session-goal`.
3. Main : état par conversation, émis au renderer ; effacé à la fermeture de session.
4. Renderer : `SessionGoalBanner.tsx` + CSS, inséré dans `App.tsx` sous `main-header` ;
   clés i18n fr/en.
5. Agent factice : scénario `objectif` (`docs/mock-agent.md`).
6. e2e (captures) ; `docs/agents.md`, CHANGELOG fr/en ; index des fiches.

## Journal

- 2026-12-10 — Contrat relevé (PR #68394, schéma `packages/schema/src/goal.ts`, plugin
  `packages/core/src/plugin/goal.ts`) puis deux traces réelles 2.5.1 : posé → atteint → effacé ;
  posé → pause → reprise → effacé. Écart à la demande : un 4ᵉ état, « en pause », existe et
  porte une raison ; il est dans la maquette. Maquette v1 relue par un expert UI
  indépendant : « pas prête » (17 défauts : fil inventé, « atteint » gardé contre la demande, raison
  de pause cachée, `aria-live` absent, « Relances » en conflit de vocabulaire…). Tous corrigés en v2 ; contre-relecture :
  « prête à montrer », 11 mineurs (dont « round » → « turn » comme ailleurs dans l'app, survol
  peu visible, tours affichés deux fois), corrigés en v3.
- 2026-12-10 — Phase 2 (maquette validée : pas de repère dans la barre latérale, ligne « atteint »
  par les avis du fil). Adaptateur, `SessionGoalWatch`, bandeau, agent factice, tests unitaires,
  hôte et e2e. **Constat sur le vrai OpenCode 2.5.1** (client de relevé, deux blocs de texte) :
  OpenCode joint tous les blocs du message à l'objectif et au titre de session. Bobine joignant
  son contexte de session (mémoire, outils) au premier message d'une session, un `/goal …` envoyé
  en premier message emporte ce contexte dans l'objectif. Correctif générique essayé (commande
  annoncée par l'agent → rien de joint, contexte reporté au message suivant) puis retiré : il
  change un comportement de toute l'app (`/scenario` des essais, mémoire, filles ; 6 tests du main
  cassés) et dépasse la fiche. Suite à donner (décision du tech lead) ; l'e2e envoie un message
  ordinaire avant `/goal`.
- 2026-12-11 — **Décision du tech lead** sur le constat de la veille : le correctif générique est
  repris. Une commande annoncée par l'agent (`available_commands`, `/goal …`) part seule, sans
  rien de ce que l'app joint ; le contexte de session reste dû et part, avec ce qui était propre à
  la commande (branche, origine, demande de `/split`), au premier message ordinaire suivant. La
  compaction n'est pas concernée (le rappel la suit, fiche 182). Code : `message-contexts.ts`
  (`MessageContexts`, sorti d'`agent-host.ts`, aussi pour le renvoi d'un message refusé faute de
  connexion), `isAgentCommand` (`prompt-content.ts`) ; le contexte de session n'est même pas
  calculé pour une commande (sinon l'évènement `memory-context` partait deux fois). Tests : deux
  nouveaux dans `session-context.test.ts` (contexte au message suivant ; conversation faite que de
  commandes, rien de perdu, contextes dans l'ordre, un seul contexte complet). Tests adaptés à cause
  connue : `memory-flow.test.ts` et deux de `children.test.ts` envoyaient `/scenario …` en tête et
  vérifiaient ce que portait le contexte ; ils envoient un message ordinaire avec `/scenario` en
  deuxième ligne (déjà lu par l'agent factice), assertions inchangées. L'e2e `objectif-agent` repasse
  à `/goal` en premier message et vérifie que l'objectif affiché est exactement celui tapé.
  Branche rebasée sur `origin/1.6` (348, 349-350, 352-354).
- 2026-12-11 (suite) — Les scénarios `objectif-*-2-5` annoncent `/goal` comme OpenCode (champ
  `commands` d'un scénario de l'agent factice) : sans cela, l'e2e envoyait `/goal` comme un
  message ordinaire, contexte compris. Quatre suites e2e adaptées à cause connue, comme les tests
  du main (`memoire`, `parcours-reglages`, `custom-agent`, `browser-annotate` : premier message
  `/scenario …` dont le contexte était vérifié, ou contexte de session qui partait avec le message
  suivant). Premier e2e complet faussé par la machine saturée (moyenne de charge 30, 190 échecs,
  329 min) ; deuxième, `--jobs 3` : 256/264 verts, les 8 échecs étaient ces quatre suites, vertes
  ensuite aux deux thèmes. Captures `351-*` relues : objectif et titre tels que tapés.
- 2026-12-11 (fusion dans 1.6 rouge, run 48791523435) — Cinq tests du main recevaient « Aucun
  contexte reçu » : ils sondaient par `/scenario contexte-recu`, une commande annoncée par l'agent
  factice dans un `setTimeout 0` après l'ouverture de session. Sur la branche seule, l'annonce
  arrivait après l'envoi ; sur 1.6 (352-354), avant : le message partait seul. Ils ne passaient que
  par la course. **Méthode** : un drapeau de reproduction temporaire (jamais commité) retenait
  « prêt » jusqu'à l'annonce des commandes, l'ordre de la CI : 8 tests du main ne passaient que par
  course (les 5 de la CI, « panne de l'agent puis relance » et deux de branche dans
  `manager.test.ts`). Ils sondent maintenant par un message ordinaire (`/scenario` en deuxième
  ligne) et passent dans les deux ordres. Même méthode pour les e2e (journal ci-dessous).
  **Défaut produit trouvé** : après une reprise (ADR-0030) ou une bascule d'agent, si le premier
  message était une commande de l'agent, l'échange d'avant était **perdu** — `handoverContext` le
  croyait emporté par tout message de l'utilisateur ; de même les nouvelles des filles et les
  issues de la mémoire. Correctif : le message d'une commande de l'agent est marqué dans le fil
  (`agentCommand`, comme `compaction`, fiche 272), et `carriedAppContext`
  (`shared/user-message.ts`) dit quels messages emportent ce contexte. L'échange d'avant part donc
  au premier message ordinaire qui suit la commande, une seule fois, y compris après un
  redémarrage de l'app (le marqueur est enregistré avec le fil). Tests : `manager.test.ts`
  (reprise, annonce attendue avant l'envoi, commande seule puis échange au message suivant, une
  fois), `handover.test.ts`, `children.test.ts`, `memory-tools.test.ts`.
