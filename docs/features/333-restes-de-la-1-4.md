# 333 — Restes de la 1.4

- **Statut** : en cours
- **Dépend de** : 029 (serveur MCP de l'app), 047 (images des outils de l'app), 099 et 109
  (outils par famille), 192 (plafonds d'affichage), 223 (rôles), 265, 267 et 330 (portée du Code
  reviewer), 285 (tour de table)
- **Agents** : les deux — rien de propre à un agent (le doublon d'image est vu sur OpenCode 2.3.0,
  le correctif est générique)

## Pourquoi

Quatre restes de la 1.4, sans nouvelle fonction : fiabilité, robustesse, simplicité.

1. Les sorties d'outils ne doivent être ni sans borne, ni gardées ou renvoyées deux fois.
2. La liste des outils de l'app annoncée aux agents doit être identique d'un lancement à l'autre
   et entre deux conversations : sinon le cache de l'agent (préfixe du contexte) est perdu.
3. Les rôles fournis sont définis à un seul endroit.
4. Le mode automatique du Code reviewer (`@code-reviewer`, `start_child`) relit la même portée que
   « Faire relire… » (fiche 330) : un seul calcul.

## Critères d'acceptation

- [ ] **1** Ce qu'un outil de l'app renvoie à l'agent est borné au serveur MCP, quel que soit
  l'outil ; au-delà, le début et la fin sont gardés et le milieu est remplacé par une ligne qui
  dit combien de lignes et de caractères manquent (jamais de perte silencieuse).
- [ ] **1** Une image d'un outil de l'app que l'agent renvoie aussi dans le contenu de sa carte
  (OpenCode 2.3.0, trace `outils-de-l-app.ndjson`) n'est gardée qu'une fois dans le fil.
- [ ] **1** Mesure avant et après (journal).
- [ ] **2** Un essai : les définitions de `tools/list` (noms, ordre, schémas, octets) sont les
  mêmes pour deux lancements (modules recréés) et deux conversations du même dossier.
- [ ] **3** Les rôles fournis viennent d'une seule source ; comportement inchangé (essais).
- [ ] **4** `reviewTarget` n'a plus de mode `auto` : `@code-reviewer`, `start_child`, « Relancer »
  et « Faire relire… » calculent la même portée ; essai qui le montre.
- [ ] Un essai qui échoue avant chaque correctif, agent factice seulement.

## Plan

- **1** `src/main/mcp/tool-server.ts` : `boundedResult` appliqué au résultat de `tools/call`
  (nouveau `src/main/mcp/bounded-result.ts`, avec ses essais) ; `src/shared/transcript.ts` :
  image d'un outil de l'app reçue deux fois (`tool-media` et contenu de la carte) gardée une
  fois ; essai sur le motif de la trace OpenCode 2.3.0.
- **2** `src/main/mcp/tool-list-stability.test.ts` : modules réels de l'app sur des faux inertes
  (comme `catalog.test.ts`), filles avec rôles et agents ; corriger ce qui varie.
- **3** Doublon trouvé : la consigne du rôle « Participant » est écrite trois fois
  (`PARTICIPANT_BRIEF`, `builtin-en.ts`, `builtin-fr.ts`) et son allure deux fois (`LOOKS` de
  `builtin.ts` et `roundtable/participant-role.ts`). Une seule source : `builtin.ts` prend
  `PARTICIPANT_BRIEF`, les fichiers de textes ne gardent que sa description, et
  `participantRole()` fige le rôle fourni tel quel.
- **4** `review-target.ts` : plus de paramètre `auto` (ni branche contre sa base hors worktree, ni
  repli « 5 derniers commits ») ; `children-review.ts` : `target()` sans mode ; essais
  `review-target.test.ts` réécrits sur la portée unique, et un essai `children-review.test.ts`
  « `@code-reviewer` relit ce que « Faire relire… » annonce ».

Pas de nouvelle dépendance. Pas d'interface touchée (le changement de portée se voit dans la
carte du relecteur, pas dans un écran).

## Journal

- 2026-12-07 : fiche créée, plan écrit avant de coder.
