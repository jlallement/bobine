# 334 — Restes de la 1.4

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
   « Faire relire… » (fiche 330) : un seul calcul. **Écarté après relecture** (journal).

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
- [ ] **4** ~~`reviewTarget` n'a plus de mode `auto`~~ : écarté après relecture (journal).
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
  « `@code-reviewer` relit ce que « Faire relire… » annonce ». Écarté après relecture.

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
  « fiche 334 » (rouge avant).
- 2026-12-07 : **4** écarté après relecture. Un premier essai retirait le mode d'office de
  `reviewTarget` pour que `@code-reviewer` relise la portée de « Faire relire… » ; ses commits
  (et la retouche de quatre suites e2e qui en découlait) sont annulés par `git revert`, sans
  réécrire l'historique. Décision du tech lead après une relecture indépendante : la fiche 330
  disait explicitement « le mode d'office de @code-reviewer est inchangé » ; le changement cassait
  une demande explicite (« @code-reviewer relis la branche X » donnait « Rien à relire », sans
  issue) ; avec une fusion de `git pull` ou sans `user.email`, les commits de la conversation
  étaient écartés en silence et le message « aucun commit » devenait faux ; et aucun ADR ne couvre
  ce changement. Le mode d'office reste celui de la fiche 330.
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

- 2026-12-07 : reprise après relecture indépendante (fiche renumérotée : le 333 est « Socle 1.5 »
  dans `origin/1.5`, branche rebasée dessus). **1**, quatre défauts corrigés, chacun avec un essai
  rouge avant : la coupe ne sépare plus une paire de substitution (emoji : `cutMiddle` recule ou
  avance d'un cran, texte rendu bien formé) et une coupe dans une même ligne ne prétend plus
  « 1 more line » (l'avis ne compte que les fins de ligne retirées) ; le budget est partagé à parts
  égales, les parties les plus courtes d'abord, si bien qu'une petite partie après une longue
  (l'erreur finale d'un outil, `filmstrip/device-tool.ts`) reste entière, et un avis plus long que
  ce qu'il cache laisse le texte tel quel ; une capture n'est plus perdue quand le contenu de la
  carte arrive avant les captures et qu'il y en a plus de 4 (`withToolImages` : la carte marquée
  `echoedImages` rend au contenu l'image que `images` laisse partir ; essai à 6 images dans les
  deux ordres) ; le chemin d'erreur de `tool-server.ts` est borné aussi, et le journal `MCP ←` dit
  la taille d'origine d'un résultat coupé. **2** : l'essai lit maintenant la vraie réponse de
  `tools/list` sur le point d'accès de chaque session (liste remplacée par `AppToolsEndpoint`
  comprise) ; vérifié qu'il attrape une description qui change d'une session à l'autre. Limite
  écrite dans l'essai : un vrai second processus de l'app n'est pas couvert.
