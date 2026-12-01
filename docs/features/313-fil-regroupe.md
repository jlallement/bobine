# 313 — Le fil regroupé pendant un tour (narration courte dans le groupe)

- **Statut** : en cours
- **Dépend de** : 047, 086, 122, 193, 214, 261
- **Agents** : les deux — générique (`agent_message_chunk`, `agent_thought_chunk`, `tool_call`),
  rien de propre à un agent

## Pourquoi

Quand un modèle lance 50 commandes entrecoupées de petites phrases (« Je regarde le module 22. »),
le fil s'allonge d'une ligne par commande et saute toutes les 5 secondes. Cause mesurée
(analyse du 2026-12-01, `~/Dev/bobine-oss-wt/analyse-fil-commandes/analyse.md`) : `groupTools`
(fiche 047) ne regroupe que des outils **consécutifs**, donc chaque phrase ou réflexion coupe le
groupe : 81 lignes et 38 sauts pour 40 commandes. L'utilisateur a choisi la proposition P2, en
demandant qu'elle soit fiable, sans usine à gaz, et qu'elle ne cache jamais une information
importante.

## Règles (décidées par l'utilisateur)

1. Entrent dans le groupe : les réflexions (`agent_thought_chunk`), et une phrase de l'agent
   d'**une seule ligne**, d'au plus 200 caractères, sans liste, titre, bloc de code, citation,
   tableau ni question. La phrase n'entre qu'**une fois terminée**, quand un outil la suit ;
   pendant qu'elle s'écrit, elle reste affichée normalement.
2. La **dernière** phrase reste lisible sur la ligne du groupe : « 22 commandes · Je regarde le
   module 22. ».
3. N'entrent **jamais** dans le groupe : la réponse finale du tour, les autorisations, les
   questions, les plans, la phrase qui précède une carte, tout texte plus long.
4. Les échecs restent dits sur la ligne du groupe (« 1 échec »).
5. Une commande passée par une **carte d'autorisation** ferme le groupe et reste visible, avec
   sa réponse (« ✓ Autoriser une fois »).
6. La **recherche dans le fil** (fiche 086) ouvre le groupe quand une phrase qu'il contient
   correspond.
7. Sommaire, « Repartir de ce message », export, repère des travaux, suivi du bas (fiches 124,
   250, 270) : pas de régression.

## Critères d'acceptation

- [ ] Règle pure `groupTools` (narration comprise) testée règle par règle, et sur les traces du
      dépôt (Bob 2.0.6, OpenCode 2.0.32, OpenCode 2.3).
- [ ] Ligne du groupe : compte, dernière phrase, outil en cours ou état (échecs…).
- [ ] Groupe déplié : phrases et réflexions à leur place, entre les commandes.
- [ ] Commande autorisée par carte : seule, avec sa réponse ; la phrase qui précède la carte reste
      dehors.
- [ ] ⌘F trouve une phrase repliée dans un groupe : le groupe s'ouvre.
- [ ] Mesure avant / après (scénarios `fil-a` à `fil-e`, outil de l'analyse) ; captures clair,
      sombre, Aurore ; film du tour.
- [ ] Testé contre l'agent factice (scénarios `fil-*`), e2e touchées vertes.

## Plan

- `src/shared/narration.ts` (+ test) : `isNarration(item)` — la règle 1 (phrase courte ou
  réflexion), fonction pure.
- `src/shared/tool-groups.ts` (+ test) : `groupTools` garde sa signature ; un groupe porte
  `members` (outils et narrations, dans l'ordre). Une narration n'entre qu'entre deux outils
  regroupables du même groupe (donc jamais en fin de fil, jamais avant une carte ni avant la
  réponse) ; un outil avec `permission` (carte posée, quelle que soit la réponse) est seul.
  `standalone` reçoit en plus les réponses qui portent un pied ou une durée (fiche 261).
- `src/shared/tool-groups.traces.test.ts` : les traces de `src/main/agent/__traces__` rejouées
  en `TranscriptItem` puis regroupées : ce qui entre et ce qui reste dehors.
- `ToolGroup.tsx` : ligne « N commandes · dernière phrase », narrations au dépliage (les
  réflexions repliées comme dans le fil), ouverture par la recherche (`FindQueryContext`),
  mémo qui compare aussi les narrations.
- `Transcript.tsx` : passe les membres ; `styles.css` : lignes de narration.
- `src/mock-agent/scenarios-fil-commandes.mts` : `fil-a` à `fil-e` (repris du prototype de
  l'analyse, relus).
- e2e : `long-thread` (ou suite dédiée) — forme B en une ligne, échec dit, autorisation seule,
  ⌘F qui ouvre le groupe ; suites touchées (fil, repli des outils, recherche, autorisation,
  sommaire, repère).
- Docs : fiche 047 (renvoi), `CHANGELOG.md` / `CHANGELOG.en.md`, index des fiches.
- Aucune dépendance nouvelle.

## Journal

- 2026-12-01 — Fiche créée, plan écrit (branche `1.4-313`, depuis `1.4`).
