# 323 — Chasse 1.4 : trois défauts liés à OpenCode (F1, F4, F5)

- **Statut** : fait, en relecture
- **Dépend de** : 122, 232, 255, 303 (sous-agents en arrière-plan), 210, 259, 267 (modèle refusé
  au message), 287 (tour en cours dans un dossier)
- **Agents** : OpenCode pour ce qui est lu de lui (`session_move`, « Upstream request failed:
  Model is unavailable. ») ; le garde-fou des relectures, la carte et la puce sont génériques
  (ADR-0011). Rien de supposé de Bob : il n'a ni sous-agent en arrière-plan ni `modelRefusedAtTurn`.

## Pourquoi

Chasse « journées types » de la 1.4 (2026-12-02, `chasse-1-4-dev.md`, vrais modèles gratuits) :

- **F1 (majeur)** : un sous-agent d'OpenCode qui déplace sa session dans un worktree
  (`session_move`) reste « en cours » pour toujours, la conversation « Travaille encore… », et
  Bobine relance deux `opencode acp` toutes les 30 s, sans fin (111 lancements en 18 min) :
  `session/load` avec le dossier de la conversation est refusé `-32602` « does not belong to cwd ».
- **F4 (majeur)** : OpenCode 2.3.0 répond aussi « Upstream request failed: Model is unavailable. »
  pour un modèle retiré ; Bobine montrait l'erreur brute, sans « Choisir un autre modèle ».
- **F5 (mineur)** : carte « quota épuisé » : la question « les relancer ? » deux fois (deux paires
  de boutons), puce de modèle grisée, Modifications › Git « OpenCode écrit encore » alors que rien
  ne tourne.

## Critères d'acceptation

- [x] F1, cause : la session d'un sous-agent déplacé est relue dans le dossier annoncé par le
      déplacement (suivi en arrière-plan et « Voir son travail »).
- [x] F1, garde-fou générique : jamais plus de `FOLLOW_FAILURES` (5) relectures refusées de suite,
      attente croissante (que la parole hors tour ne raccourcit plus), puis carte « en échec »
      avec la raison et « Voir son travail » ; la conversation n'est plus « en cours ».
- [x] F1 : un essai prouve qu'il n'y a jamais plus de N relances (tracker : 120 relances
      provoquées en 20 min → ≤ 5 ; hôte contre l'agent factice : exactement 5).
- [x] F4 : les deux formes reconnues (« Model unavailable: <id> », « Upstream request failed:
      Model is unavailable. »), carte « Choisir un autre modèle », message renvoyé avec l'autre.
- [x] F5 : une seule question « les relancer ? » à la fois ; puce de modèle utilisable sur la
      carte d'un modèle refusé (même question si des outils avaient tourné) ; plus d'« écrit
      encore » quand le tour a fini sur un refus de modèle.
- [x] Testé contre l'agent factice (scénarios `sous-agent-deplace`,
      `sous-agent-deplace-sans-annonce`, `modele-indisponible-amont`, `quota-gratuit`).

## Plan

1. Trace réelle d'abord (règle du projet) : l'extrait de la chasse ne montrait que le refus de
   `session/load`, pas l'annonce du déplacement (profil temporaire effacé). Essai réel isolé
   (ci-dessous) pour relever le contrat, puis scénarios factices fidèles, essais rouges, correctifs.
2. F1 : `opencode-contract.ts` (`movedSessionDirectory`, profil `subagentStream.movedTo`),
   `subagent-tracker.ts` (dossier par session, borne des refus), `host-options.ts`, `manager.ts`
   et `helpers.ts` (`subagentFolder` : dossier existant, absolu, sinon celui de la conversation),
   `shared/subagent.ts` (`cwd`, `followFailed`), `SubagentsCard.tsx` (raison). Agent factice :
   `child-session.cwd`, `session.loadInOwnCwd`, `{cwd}` aussi dans le texte et `rawOutput`.
3. F4 : `MODEL_UNAVAILABLE.unnamed`, `turn-auth.ts`, scénario `modele-indisponible-amont`.
4. F5 : `BlockerPanel.tsx` (une question, au pied), `useRefusedModelPick.ts` + `Composer.tsx` /
   `ComposerBar.tsx` (puce), `folder-turn.ts` (`inTurn` : un message refusé a fini son tour).

Aucune dépendance nouvelle.

## Journal

### 2026-12-02

- **Essai réel isolé** (un seul `opencode acp` à la fois, arrêté par son PID ; `HOME` et `XDG_*`
  jetables, rien de l'utilisateur lu ; OpenCode 2.3.0). MiMo-V2.6-Flash : quota gratuit épuisé
  (`-32603` « Free usage limit reached… », `data.errorName: provider.free-limit`) ; Flint 40B : le
  parcours complet. Relevé : `session_move` passe par `execute`, l'appel relayé finit avec
  `rawOutput.metadata.toolCalls[{ tool: "opencode.session_move", status: "completed", input:
  { directory } }]` ; `session/list` liste la session du sous-agent au nouveau dossier ;
  `session/load` avec le dossier du parent → `-32602` « does not belong to cwd » (`data:
  { sessionId, cwd }`), avec le nouveau dossier → rejeu complet. Tidepool Alpha Free : `-32603`
  « Internal error: Upstream request failed: Model is unavailable. » (`data: { service: "session",
  errorName: "provider.invalid-request" }`) — le code, absent de l'extrait de la chasse, est donc
  relevé, pas supposé. Écrit dans `docs/acp.md` (section OpenCode).
- **Rouges avant correctif** : tracker 360 relectures en 20 min pour 120 relances provoquées
  (borne attendue : 5) ; hôte contre l'agent factice : carte jamais finie (délai dépassé) dans les
  deux scénarios ; F4 : carte absente, l'hôte en « error » ; F5 : deux questions dans la carte,
  puce désactivée, `inTurn` vrai pour un refus de modèle. Tous verts après.
- **Écart** : un refus de relecture n'attend plus 15 min (borne de la fiche 303) mais 5
  tentatives : l'essai « relecture toujours en échec » de la fiche 303 dit maintenant « en échec »
  au lieu de « fini sans rapport ». Une relecture réussie remet le compte à zéro (essai).
- **Écart** : la question « les relancer ? » d'un autre modèle est passée de la ligne du bouton au
  pied de la carte, à la place de « Réessayer » tant qu'elle est ouverte (une seule paire de
  boutons, un seul bouton principal) ; testids `model-confirm`, `model-cancel`, `model-rerun`
  gardés.
- **Écart** : `inTurn` (fiche 287) ne compte plus une conversation dont le message a été refusé
  (quota, modèle indisponible) : la fusion, « Pousser » et « Committer puis fusionner » ne
  l'attendent plus non plus. Une demande d'accord pendant un tour compte toujours.
- **Captures avant/après**, clair et sombre (suite e2e `chasse-opencode`, rejouée aussi sur la base
  204e8958 avec les mêmes scénarios factices) : `~/Dev/bobine-oss-wt/chasse-1-4-dev-captures/
  323-avant-apres/`. Avant : carte « 1 en cours » et « Travaille encore… » au bout de 40 s et de
  90 s ; carte du quota avec deux questions et la puce grisée. Après : « 1 fini » avec la réponse
  et le bilan du tour, « Prêt » ; « 1 en échec » avec « Suivi impossible… » et « Voir son
  travail » ; une seule question au pied de la carte, puce utilisable.
- Relu sur les captures : le bilan du tour dit « < 1 s » alors que le sous-agent a travaillé
  13 s (comportement de la fiche 255, inchangé ici) ; Session › En cours dit « Finis : 1 » pour un
  suivi en échec. À trancher hors de cette fiche.
- Non fait (alors) : la puce de modèle de l'onglet Session ; fait dans la suite ci-dessous. Un essai réel de bout en bout dans Bobine (pilote) n'a pas été fait : le contrat
  a été relevé hors de l'app, puis rejoué par l'agent factice.
- **Vérifications** : `./scripts/verify` vert (877 fichiers, 9 964 essais). `pnpm build && pnpm e2e
  --changed` (toute la suite, clair et sombre, 266 tâches, fichiers partagés touchés) : 248 vertes,
  18 rouges dans 7 suites — `perf` (« streaming : aucune tâche > 400 ms », machine chargée),
  `relecture-commits`, `pr-ci`, `pr-ci-sans-ci`, `gitlab`, `filles-fusion`, `filles-retouches`.
  Les mêmes 7 suites, rejouées sur la base 204e8958 (même build, mêmes scénarios factices), échouent
  aux mêmes contrôles : rien n'est dû à cette fiche. Seul écart : `filles-retouches` en sombre a
  échoué ici un pas plus tôt (délai « 3 travaux ont répondu », charge de 36 à 50) ; non rejoué.
  La nouvelle suite `chasse-opencode` est verte en clair et en sombre.

### 2026-12-02 (suite, demandée après la relecture)

- **Puce de modèle de l'onglet Session** : utilisable sur la carte d'un modèle refusé, comme celle
  de la saisie. Le modèle en attente de « Relancer » est partagé par conversation
  (`useRefusedModelPick`, magasin externe) : la puce de la saisie, celle de l'onglet et la carte
  posent la même et unique question, au pied de la carte. La puce du mode reste grisée.
- **Bilan du tour** : un sous-agent en arrière-plan fini après la réponse prolonge le tour jusqu'à
  sa fin vue par le suivi (`turn-duration.ts`) ; « < 1 s » devenait « 13 s » sur le parcours de la
  capture. Un suivi en échec ou perdu ne prolonge rien (son heure n'est pas celle de sa fin).
- **Session › En cours** : un suivi en échec est rangé « En échec : N » (« Finis : N » pour les
  autres), sa ligne dit « en échec » au lieu d'une durée.
- Rouges avant, verts après : `SessionTab.test.tsx` (puce grisée ; question partagée),
  `turn-duration.test.ts` (500 ms au lieu de 13 s ; tour suivant), `session-running.test.ts` et
  `SessionTab.test.tsx` (« Finis : 2 »). Suite e2e `chasse-opencode` étendue (bilan, « En échec »,
  puce de l'onglet), captures avant/après dans `chasse-1-4-dev-captures/323-avant-apres/suite-*`.

### 2026-12-02 (revue UI de 722f9178, `revue-323-ui.md`)

1. **Suivi perdu, statut neutre** : plus « en échec » ni croix rouge. Carte « 1 suivi perdu »,
   icône point d'interrogation en gris (`data-status="lost"`, outil `cancelled` dessous) ;
   Session › En cours « Suivi perdu : N », ligne « suivi perdu ».
2. **Bilan du tour** : un suivi perdu compte le temps connu jusqu'à la perte (son `endedAt`).
3. **Carte du quota** : un seul bouton plein, « Choisir un autre modèle » ; « Réessayer » en
   contour quand un autre modèle est proposé.
4. **Texte de la carte** : pour un modèle refusé, « Après avoir changé de modèle ou de connexion,
   « Réessayer » renvoie votre dernier message, une seule fois. » (« Une fois connecté » reste pour
   la connexion expirée). Question ouverte : plus de phrase sur « Réessayer » ni de redite des
   outils.
5. **Liste ouverte depuis la carte** : le modèle refusé y est marqué « quota épuisé » ou
   « indisponible », grisé et plus coché ; elle s'ouvre vers le bas (et y reste, défilante), sans couvrir le
   titre de sa carte.
6. **Icône** : l'icône du modèle pour « quota épuisé » et « modèle indisponible » ; la clé reste à
   la connexion.
7. **Puce de l'onglet Session pendant la question** : déjà active depuis 722f9178 (la capture
   relevée datait d'avant) ; essai ajouté, vert d'emblée, pas de rouge à montrer.
8. **« Réponse ⌄ » sans réponse** : « Détails ».

Rouges avant, verts après (sauf 7) : `subagent-background.test.ts`, `turn-duration.test.ts`,
`session-running.test.ts`, `SessionTab.test.tsx`, `SubagentsCard.test.tsx`,
`BlockerPanel.test.tsx` (3, 4, 5, 6). Captures refaites (`323-apres-v2/`) : clair, sombre, Aurore,
Aurore nuit, anglais, panneau à 340 px (72 captures, relues). e2e via `avec-verrou-e2e.sh` :
`chasse-opencode` et les suites touchées (29 suites, clair et sombre), `chasse-opencode` en
anglais : tout vert.

### 2026-12-02 (deuxième revue UI, 9d65b44e)

1. **Placement de la liste ouverte depuis la carte** : vers le bas si elle y tient, sinon vers le
   haut (`avoidCollisions`, `collisionPadding` 12 px), hauteur bornée à la place restante,
   défilante. Prouvé en e2e avec 8 modèles (`MOCK_MODELS`), carte tout en bas de la fenêtre :
   liste entière, à 12 px au moins des deux bords.
2. **Focus** : à l'ouverture, sur le premier modèle disponible ; le modèle refusé est
   `aria-disabled`, jamais surligné (pointeur ni flèches), et ne se choisit pas ; Entrée choisit le
   modèle surligné.
3. **Durée** : la ligne du sous-agent prend le formateur du pied du tour (`turnDuration`, traduit,
   arrondi) : « 32s » en anglais. Les deux valeurs ne mesurent pas tout à fait la même chose (le
   pied compte depuis l'envoi, la ligne depuis le lancement du sous-agent) : elles peuvent différer
   d'une seconde ; le format, lui, est le même.

Rouges avant, verts après : `BlockerPanel.test.tsx` (focus et Entrée), `SubagentsCard.test.tsx`
(« 31 s » au lieu de « 32 s », format anglais). Le placement n'a pas de rendu dans jsdom : il est
prouvé par `chasse-opencode` (mesures dans la fenêtre réelle). Captures `323-apres-v3/`.
- Auto-relecture (`outils-tl/liste-avant-relecture.md`) : le modèle refusé dit pourquoi il est
  grisé (`aria-description` et infobulle) ; `chasse-opencode` affirme désormais les largeurs 640,
  760 et 820 px, les contrastes des textes nouveaux dans les quatre thèmes, l'alignement carte /
  saisie et le focus (liste, « Relancer »). Relevé, non tranché : après un choix depuis la carte,
  la saisie reprend le focus (`useFocusWhenFree`, fiche 321).
