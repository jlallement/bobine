# 333 — Restes de la 1.4

- **Statut** : fait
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

- [x] **1** Ce qu'un outil de l'app renvoie à l'agent est borné au serveur MCP, quel que soit
  l'outil ; au-delà, le début et la fin sont gardés et le milieu est remplacé par une ligne qui
  dit combien de lignes et de caractères manquent (jamais de perte silencieuse).
- [x] **1** Une image d'un outil de l'app que l'agent renvoie aussi dans le contenu de sa carte
  (OpenCode 2.3.0, trace `outils-de-l-app.ndjson`) n'est gardée qu'une fois dans le fil.
- [x] **1** Mesure avant et après (journal).
- [x] **2** Un essai : les définitions de `tools/list` (noms, ordre, schémas, octets) sont les
  mêmes pour deux lancements (modules recréés) et deux conversations du même dossier.
- [x] **3** Les rôles fournis viennent d'une seule source ; comportement inchangé (essais).
- [x] **4** `reviewTarget` n'a plus de mode `auto` : `@code-reviewer`, `start_child`, « Relancer »
  et « Faire relire… » calculent la même portée ; essai qui le montre.
- [x] Un essai qui échoue avant chaque correctif, agent factice seulement.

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
- 2026-12-07 : **3** fait. Doublon trouvé : la consigne de « Participant » en trois exemplaires
  (`PARTICIPANT_BRIEF`, `builtin-en.ts`, `builtin-fr.ts`, tenus d'accord par un essai) et son
  allure en deux (`LOOKS` et `participant-role.ts`). `builtin.ts` prend `PARTICIPANT_BRIEF` ; les
  fichiers de textes ne gardent que sa description (type `BuiltinTexts`) ; `participantRole()`
  fige le rôle fourni sans rien redéfinir. Le reste de la liste (`BUILTIN_NAMES`, clés des textes,
  `LOOKS`, `LABELS`) n'est pas un doublon : un seul nom, les autres tables sont typées par lui
  (`Record<BuiltinName, …>`) et le compilateur refuse un oubli. Essai `builtin.test.ts`
  « fiche 333 » (rouge avant).
- 2026-12-07 : **4** fait. `reviewTarget(run, source)` n'a plus de mode : `start`, `scope`
  (dialogue) et `relaunch` font le même calcul. Disparus avec l'ancien mode d'office : la branche
  courante contre sa base hors worktree (`currentBranch`, `MAIN_BRANCHES`) et le repli « 5 derniers
  commits » (`RANGE_FALLBACK_COMMITS` ; l'origine `fallback` reste dans le type pour les cartes
  enregistrées). **Écart au plan** : l'élargissement d'une fusion seule au point commun de ses
  parents (`mergeBase`, fiche 267) est retiré aussi. Avec la règle de la fiche 330 (tous les
  commits de la plage d'après le début), il ne pouvait qu'ajouter des commits d'avant la
  conversation et faire refuser toute la plage (« rien de commité à relire ») ; sans lui, une
  fusion seule est relue contre son premier parent, c'est-à-dire ce qu'elle apporte. Essais :
  `children-review.test.ts` « fiche 333 : `@code-reviewer` relit la portée que « Faire relire… »
  annonce » (rouge avant : `branch`, 3 fichiers dont un commit d'avant la conversation) ;
  `review-target.test.ts` réécrit sur la portée unique (fusion seule : rouge avant, `mixed`) ;
  trois essais existants mis à la nouvelle règle (branche `tri` : commits depuis la dernière
  relecture ; « Relancer » : le commit défait, portée `uncommitted` ; tour de rôles de la fiche
  263 : un fichier modifié pour que le Code reviewer ait de quoi relire).
- 2026-12-07 : **2** fait, rien à corriger. `tool-list-stability.test.ts` : vrai gestionnaire,
  vraies filles (rôles fournis), agent factice, modules de l'app sur des faux ; il compare les
  octets que `tools/list` enverra (définitions avec leurs indices) pour une conversation, la même
  après « Relancer » (le contrôle du modèle est alors connu), une autre du même dossier, et la
  première rouverte après un second lancement (tout recréé). Identiques. L'essai ne pouvait pas
  être rouge avant : rien ne variait. Il attrape bien un écart (mutation à la main : l'identifiant
  de la conversation glissé dans une description, essai rouge, retirée). Ce qui fait légitimement
  changer la liste : le dossier (familles iOS, Android, filles), les familles coupées, les agents
  disponibles, les rôles actifs et la langue de l'interface (descriptions des rôles dans
  `start_child`) — tous des choix de l'utilisateur, pas du hasard. Remarque pour plus tard (hors
  de ce lot, pas de changement) : l'argument `model` de `start_child` dépend des réglages de la
  session (`choices().model`), inconnus quand la liste est faite (`AppToolsEndpoint.open`, à
  `initialize`) ; il n'est donc jamais proposé, même à un profil qui le permet (fiche 160). Stable,
  mais sans doute pas voulu.
- 2026-12-07 : **1** fait. Relevé avant : chaque outil plafonne déjà ce qu'il lit (navigateur
  20 000 à 30 000 caractères, `max_chars` jusqu'à 100 000 ; description du simulateur et d'Android
  20 000 ; `logcat` 1 000 lignes), mais `terminal_read` seulement en lignes (2 000 lignes d'une
  sortie sans fin de ligne, ou de lignes géantes, passaient entières) et rien ne bornait le
  résultat d'un appel. `boundedResult` (`src/main/mcp/bounded-result.ts`) est appliqué par le
  serveur MCP à tout `tools/call` : au-delà de 128 Kio de texte par appel, le début et la fin sont
  gardés (coupés à une fin de ligne proche, sinon au caractère) et le milieu est remplacé par une
  ligne, pour l'agent et en anglais, qui dit combien de lignes et de caractères manquent et
  comment en demander moins. Les images ne sont pas touchées. Doublon : sur OpenCode 2.3.0
  (trace `opencode-2.3.0/outils-de-l-app.ndjson`), la fin de la carte reprend le résultat MCP,
  image comprise, alors que l'app l'a déjà posée sous la carte (`tool-media`, fiche 047) : le fil
  la gardait, l'affichait (détails et dessous de la carte) et l'écrivait deux fois. Le réducteur
  du fil retire du contenu de la carte les images identiques à celles posées par l'app
  (`withoutEchoedImages`, `tool-call-kept.ts`), dans les deux ordres d'arrivée ; une autre image
  de l'agent reste. **Mesure**, essais rouges avant : un outil qui rend 20 000 lignes de 80
  caractères envoyait 1 620 073 octets à l'agent, il en envoie moins de 130 Kio, la coupe dite ;
  une capture de 200 Kio était gardée deux fois dans le fil (≈ 400 Kio sur le disque par
  capture), une fois maintenant. Essais : `bounded-result.test.ts` (rien de perdu en silence : ce
  qui reste plus ce qui est dit manquer redonne exactement la longueur et le nombre de lignes),
  `transcript-echoed-images.test.ts`. Laissé tel quel : le texte des cartes dans le fil, gardé
  entier à dessein (fiche 192 : l'affichage est plafonné, « Ouvrir dans l'éditeur » montre tout).

- 2026-12-07 : e2e (`pnpm e2e --changed`, presque toute la suite puisque `transcript.ts` est
  partagé) : 250 vertes, 8 rouges (`repere`, `roles-travail`, `roles-export`, `parcours-matinee`,
  clair et sombre), toutes pour la même raison, attendue du point **4** : `@code-reviewer` cité
  dans un dépôt sans rien de nouveau depuis le début de la conversation dit maintenant « Rien à
  relire » au lieu de relire la branche. Les quatre suites laissent une modification non commitée
  à relire avant de le citer (le correctif n'est pas contourné : c'est le comportement voulu) ;
  relancées, vertes en clair et en sombre, captures regardées (seul écart : « 1 fichier non
  commité » dans l'onglet Session).
