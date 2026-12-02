# 313 — Le fil regroupé pendant un tour (narration courte dans le groupe)

- **Statut** : fait, revue traitée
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
   d'**une seule ligne**, d'**au plus 100 caractères**, faite d'**une seule phrase** (aucune fin
   de phrase au milieu), sans liste, titre, bloc de code, citation, tableau ni question (une
   annonce d'une ligne, « Let me check the test tooling: », entre). Seuil d'abord fixé à 200,
   ramené à 100 par le tech lead sur délégation de l'utilisateur (voir le journal). La phrase n'entre qu'**une fois terminée**, quand un outil la suit ;
   pendant qu'elle s'écrit, elle reste affichée normalement.
2. La **dernière** phrase reste lisible sur la ligne du groupe : « 22 commandes · Je regarde le
   module 22. ».
3. N'entrent **jamais** dans le groupe : la réponse finale du tour, les autorisations, les
   questions, les plans, la phrase qui précède une carte, tout texte plus long. La réponse est le
   dernier texte du tour qu'aucun outil du tour ne suit (les outils de suivi et ceux arrivés après
   la fin du tour ne comptent pas). Un tour qui finit sur des commandes, sans texte final, n'a pas
   de réponse inventée : son groupe reste entier, sa dernière phrase dedans, son bilan après le
   groupe (décision du tech lead, troisième passe).
4. Les échecs restent dits sur la ligne du groupe (« 1 échec »).
5. Une commande passée par une **carte d'autorisation** ferme le groupe et reste visible, avec
   sa réponse (« ✓ Autoriser une fois »).
6. La **recherche dans le fil** (fiche 086) ouvre le groupe quand une phrase qu'il contient
   correspond. Les réflexions d'un groupe, repliées comme celles du fil, ne sont pas cherchées :
   ouvrir le groupe ne les montrerait pas (même limite que hors d'un groupe, fiche 086).
7. Sommaire, « Repartir de ce message », export, repère des travaux, suivi du bas (fiches 124,
   250, 270) : pas de régression.

## Critères d'acceptation

- [x] Règle pure `groupTools` (narration comprise) testée règle par règle, et sur les traces du
      dépôt (Bob 2.0.6, OpenCode 2.0.32, OpenCode 2.3).
- [x] Ligne du groupe : compte, dernière phrase, outil en cours ou état (échecs…).
- [x] Groupe déplié : phrases et réflexions à leur place, entre les commandes.
- [x] Commande autorisée par carte : seule, avec sa réponse ; la phrase qui précède la carte reste
      dehors.
- [x] ⌘F trouve une phrase repliée dans un groupe : le groupe s'ouvre.
- [x] Mesure avant / après (scénarios `fil-a` à `fil-e`, outil de l'analyse) ; captures clair,
      sombre, Aurore ; film du tour.
- [x] Testé contre l'agent factice (scénarios `fil-*`), e2e touchées vertes.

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
- 2026-12-01 — Règle et rendu faits.
  - `narration.ts` : `isShortSentence` (une ligne, ≤ 200 caractères, aucun début de titre, liste,
    citation, tableau, bloc de code, règle, image ou HTML ; aucun `?` — latin, pleine chasse, arabe,
    grec — hors du code en ligne), `isNarration` (toute réflexion non vide), `plainSentence` (la
    phrase sans mise en forme en ligne, pour la ligne du groupe et la recherche).
  - `groupTools(items, standalone, { live })` : un groupe porte `members` (outils et narration
    dans l'ordre). La narration après un outil est tenue (`held`) et n'entre que si un outil
    regroupable la suit ; sinon elle est rendue seule. La réponse de chaque tour (dernier texte
    avant le message suivant de l'utilisateur, `turnReplies`) n'entre jamais ; pour le tour en
    cours (`live`, la réponse s'écrit), sa dernière phrase n'est pas encore sa réponse. `Transcript`
    ajoute à `standalone` les textes qui portent un pied ou une durée (fiche 261).
  - Règle 5 : `groupable` refuse tout outil qui porte `permission` (carte posée : en attente,
    répondue, refusée, annulée). Une autorisation donnée d'office par l'app (fiche 042) ne pose pas
    de carte, son outil se regroupe. **Écart** : la marque « autorisée » est la ligne de réponse
    existante de la carte (« ✓ Autoriser une fois », fiche 214), pas un nouveau texte ; un outil
    refusé par une carte reste seul lui aussi (« ✕ Refuser »), au lieu de compter dans « N refusés »
    d'un groupe (fiche 122) — rien de ce que l'utilisateur a décidé n'est replié.
  - `ToolGroup` : « 22 commandes · Je regarde le module 22. » (sinon, l'outil en cours comme
    avant), état et échecs à droite ; au dépliage, phrases (Markdown) et réflexions (repliées,
    comme dans le fil) à leur place. Recherche (règle 6) : une phrase du groupe qui correspond à
    `FindQueryContext` (insensible à la casse et aux accents, `findMatches`) ouvre le `<details>` ;
    `useThreadFind` observe aussi l'attribut `open` pour recalculer les résultats. Seule la carte
    d'outil qui change refait son rendu (`GroupedTool` mémoïsé) : un groupe narré compte vite 40
    commandes.
  - `pilote etat` : la ligne du groupe (avec sa phrase) était déjà lue ; `--json` compte en plus
    `tools.narrations`.
  - Tests : `narration.test.ts`, `tool-groups-narration.test.ts` (règles 1, 3, 5, réponse du tour,
    pied, sous-agents, 200 suites tirées au hasard sans rien perdre ni déplacer),
    `thread-grouping.trace.test.ts` (34 traces de Bob 2.0.6, OpenCode 2.0.32 et 2.3.0 : rien de
    perdu, aucun groupe sans outil au bord, aucune carte ni réponse dans un groupe ; formes
    relevées, ex. OpenCode 2.0.32 `>TM>{1}[TTMTT]M`, Bob 2.0.6 : la phrase avant la carte reste
    dehors), `Transcript.narration.test.tsx` (règles 1 à 6 au rendu).
  - e2e : suite `fil-regroupe` (fil-b : une ligne pendant et après le tour, 3 messages au lieu de
    41, l'échec dit, 39 phrases au dépliage ; ⌘F « le module 17. » ouvre le groupe ; fil-e : phrase
    d'avant la carte, texte long, question dehors, commande autorisée seule, 4 groupes) ; étape
    « commandes narrées » de `parcours-longue` (scénario `fil-f-court`, sommaire inchangé).
- 2026-12-01 — **Plancher du fil pendant un tour** (écart au plan, `useThreadScroll`). La mesure au
  bas d'un fil déjà long a montré une oscillation : la phrase qui s'écrit est seule (règle 1), puis
  rentre dans le groupe à l'arrivée de sa commande ; le fil perd une ligne, le navigateur borne le
  défilement (−42 px), et la phrase suivante le fait remonter (+43 px), une fois par commande. La
  colonne garde désormais sa plus grande hauteur du tour (`min-height`, par largeur et par
  conversation), libérée à la fin du tour ; la hauteur gardée sous le pointeur ou pendant un appui
  (fiche 250) retombe sur ce plancher, pas à zéro. Limite connue : replier à la main un pli pendant
  un tour laisse un blanc sous la fin du fil jusqu'à la fin du tour. `App` passe `busy`. Tests :
  `useThreadScroll.test.ts` (plancher, fin de tour, autre conversation, autre largeur).
- 2026-12-01 — **Mesures** (pilote isolé, profil temporaire, agent factice, verrou
  `.e2e-lock` ; outil `mesure-tour.mjs` de l'analyse, copie corrigée pour un fil qui a déjà un
  « Bilan »). Fenêtre 1280 × 820, fil visible 768 px. Résultats et films dans
  `~/Dev/bobine-oss-wt/313-revue/` (`mesures/{avant,apres}/<scénario>/`, `captures/`,
  `film-fil-b-avant-gauche-apres-droite.mp4`).

  | Forme (40 commandes, la 23e en échec) | Avant : lignes, sauts | Après : lignes, sauts |
  |---|---|---|
  | A. commandes seules | 3, 0 | 3, 0 |
  | B. phrase + commande | 82, 74 | **4, 0** |
  | C. réflexion + commande | 82, 74 | **3, 0** (l'outil compte encore 40 `details.thought`, repliés dans le groupe) |
  | D. une phrase toutes les 5 commandes | 18, 10 | **4, 0** |
  | B au bas d'un fil déjà long | — | sans plancher : ±42 px par commande ; avec : **aucun défilement pendant les 40 commandes** (7 descentes et 2 montées, toutes à l'envoi et à la fin du tour) |

  « Avant » compte 82 lignes et non 81 (analyse) : chaque texte des scénarios a son `messageId`,
  l'introduction n'est plus collée à la première phrase ; 74 sauts et non 38 pour la même raison
  (phrase et commande arrivent chacune seule). E : « Le module 9 garde un cache périmé : je le
  supprime. » au-dessus de la carte, `rm -rf` seul avec « ✓ Autoriser une fois », texte long et
  question dans le fil, 4 groupes.
- 2026-12-01 — **e2e** (en local, macOS, clair et sombre, sous le verrou) : `fil-regroupe`,
  `long-thread`, `history` (recherche), `autorisation-commande`, `permissions`, `sommaire`,
  `repere`, `degrade-haut`, `parcours-longue`, `fil-outils-mcp`, `debordements` : 22 sur 22 verts
  après deux corrections d'essais. `fil-regroupe` lançait la recherche par le processus principal
  sans `--inspect` ; `repere` se servait de `fil-long` pour avoir un fil haut, or ses 300 outils
  et leurs « Étape N : je continue. » tiennent désormais sur une ligne (le cas même de la fiche) :
  le groupe y est déplié. Captures dans `e2e/captures/fil-regroupe-*` (copiées dans
  `313-revue/captures-e2e/`), regardées. **Pas fait** : les suites sur GitHub (`e2e.yml`,
  macOS + Linux) — rien n'est poussé, au tech lead de les lancer. `styles.css` touché : `--changed`
  demande toutes les suites (249 passes), seule la liste ci-dessus a été jouée.
- 2026-12-01 — **Reste à décider** : le seuil de 200 caractères n'a pas été réglé sur un long tour
  réel de Bob ni d'OpenCode (pas de vrai modèle ici, journaux de l'utilisateur non lus) ; les traces
  du dépôt montrent des phrases de 15 à 106 caractères. L'anglais des phrases des scénarios `fil-*`
  n'est pas dans `langue.mts` : en `--lang en`, l'agent factice les dit en français.
- 2026-12-01 — **Revue indépendante** (`~/Dev/bobine-oss-wt/revue-313.md`), traitée ; chaque point
  avec un essai vu rouge puis vert :
  1. *Fin de tour sur des commandes* : une phrase n'est la réponse du tour que si aucun outil
     regroupable ne la suit (hors outils de suivi : `think`, `switch_mode`, liste de tâches). Un
     tour interrompu ou fini sans texte garde son groupe entier ; son bilan (fiche 261), qui vise
     la dernière phrase, est rendu sous le groupe. Essais : `tool-groups-narration.test.ts`
     (« revue, point 1 », tour interrompu compris), `Transcript.narration.test.tsx` (bilan sous le
     groupe). Les « 2 montées à la fin du tour » de fil-b n'en venaient pas (sa réponse, « Bilan »,
     est longue) : −54 px existe avant la 313 (fin de « Travaille… »), −20 px est le plancher
     lâché en fin de tour.
  2. *Tour de table* : les réponses encadrées (synthèse, décision) vont dans `standalone`
     (`roundtables.framed`). Essai : `RoundtableCard.test.tsx`.
  3. *Annonces* : une phrase qui finit par « : » (ou « ： ») hors code n'est pas de la narration.
  4. *Ligne du groupe* : la phrase reste tant que la commande en cours est celle qu'elle annonce ;
     une commande en cours plus récente prend la ligne (« 4 commandes — rg … »).
  5. *Textes vides* : texte d'espaces, réflexion vide ou caractère invisible (`isBlankText`) ne
     coupent pas le groupe, n'y laissent pas de ligne, et ne sont pas la phrase de la ligne.
  6. *Phrase tronquée* : `title` sur `.tool-group-said`.
  7. *Plancher* : relâché quand le fil rétrécit de plus de 60 px (carte répondue, sortie repliée) ;
     il ne tient que la ligne d'une phrase qui rentre dans un groupe.
  8. *Essais* : `bob-2.0.9` dans `DIRS` (traces), l'essai d'origine « phrase courte en fin de fil »
     rétabli et celui des sous-agents remis tel quel dans `tool-groups.test.ts`, longueur testée
     avant `trim()`, scénarios `fil-*` en anglais (`langue.mts`, essai dans `langue.test.ts` ; la
     phrase de D devient « Je passe aux modules suivants (1–5). »).
  9. *Recherche* : écrit (règle 6) ; les réflexions ne sont pas cherchées, comme hors groupe.

  Restent soumis à l'utilisateur par le tech lead : le seuil de 200 caractères, et les commandes
  autorisées une à une qui restent seules.
- 2026-12-01 — Mesure refaite après la revue (`313-revue/mesures/apres-revue/`, film
  `313-revue/film-fil-b-avant-gauche-apres-revue-droite.mp4`) : B, C, D inchangés (4, 3 et 4
  lignes, 0 saut). B au bas d'un fil long : toujours aucun défilement pendant les 40 commandes ;
  à la fin du tour, −50 px puis +54 px à 10 ms d'écart (plancher lâché, bas rattrapé), puis
  −54 px comme avant la 313 (fin de « Travaille… »). Le rendu du groupe et de son bilan est sorti
  dans `ToolGroupEntry.tsx` (taille de `Transcript`, fiche 089).
- 2026-12-01 — **Seconde revue** (section « Seconde revue » de `revue-313.md`), traitée, essais
  vus rouges puis verts. Commits : fusion de `1.4` (fiches 315, 317 ; conflits du CHANGELOG et de
  l'index, les deux côtés gardés), puis les correctifs.
  - *A, règle « : » retirée* : une annonce d'une ligne suivie d'un outil entre de nouveau (3 des 7
    phrases réelles de Bob 2.0.6 qui précèdent un outil finissent par « : »). Essai inversé.
  - *B, la réponse ne rejoint jamais le groupe* (décision du tech lead). **Écart à la consigne
    littérale** : à la fin d'un tour, `stampReplies` date *tous* les textes du tour, pas seulement
    la réponse ; « texte daté = réponse » ferait sortir toutes les phrases de leur groupe dès la fin
    du tour. Règle retenue : la réponse est le dernier texte daté du tour (sinon, tour fini, son
    dernier texte), même suivi d'outils ; elle garde pied, durée et copie. Un tour mal fini
    (`endedBadly` : Arrêter, erreur, limite d'étapes) n'a pas de réponse et garde son groupe
    entier. Conséquence assumée : un tour fini normalement sur des commandes, sans texte final,
    voit sa dernière phrase sortir du groupe à la fin du tour (point 1 de la première revue
    revu). Le pied sous le groupe (`ToolGroupEntry`) n'a plus d'usage : retiré. Essais :
    `[u,t,t,« C'est fait… » (datée),t,t]` → `U[TT]M[TT]`, outils hors tour, tour interrompu,
    rendu en lecture seule (durée, copie).
  - *C, plancher* : la hauteur du contenu se lit sans ôter le plancher (bas du dernier élément,
    plus ce que la colonne ajoute dessous, relevé quand le plancher n'agit pas) ; `min-height`
    n'est écrit que quand le contenu passe sous le plancher, ou pour le lâcher. Essai : aucune
    écriture pendant 10 changements qui font grandir le fil, au plus une en fin de tour.
  - *D, outils en parallèle* : la phrase reste sur la ligne jusqu'à ce qu'un outil qui la suit
    soit fini et qu'un autre soit arrivé après lui ; ensuite, la commande en cours, sans retour.
    Les états ne font que finir et les outils que s'ajouter : la règle est monotone. Essai.
  - *C, fin de tour* : la première mesure gardait −50 px puis +54 px à la fin du tour (plancher
    lâché au passage `busy → false`). Le plancher n'est plus lâché qu'une fois dépassé par le fil,
    au message suivant (`followSent`), ou à un changement de conversation ou de largeur ; d'ici là,
    au plus une ligne de blanc sous la réponse. Mesure (B au bas d'un fil long, `313-revue/mesures/
    seconde-{avant,apres}/`) : avant, `[… −50, +54, −54]` en fin de tour ; après, `[… +4, −54]`, le
    −54 px existant avant la 313 (fin de « Travaille… »). Aucun défilement pendant les 40
    commandes, avant comme après. Mises en page sur le tour (`Performance.getMetrics`, bruitées
    par les captures de l'outil de mesure) : 4 575 → 4 241. Film :
    `313-revue/film-fil-b-avant-gauche-seconde-revue-droite.mp4`.
  - *fil-e* : une phrase d'une ligne de 151 caractères (« Le module 11 importe `useThread`… »),
    traduite ; essai de longueur dans `langue.test.ts` ; l'e2e `fil-regroupe` la vérifie tronquée à
    760 px, entière en infobulle (capture `fil-regroupe-phrase-tronquee`). Non joué en local : le
    verrou était pris, le tech lead lance les e2e sur GitHub.
- 2026-12-01 — **Revue UI filmée** (« Seconde revue : angle UI » de `revue-313.md`, films dans
  `revue-313-captures/`) : B, C, D réussis à l'écran, aucun défilement. Deux corrections, essais vus
  rouges puis verts :
  - *Plancher* : il ne se lâche **jamais** quand une narration rentre dans un groupe, même de
    deux lignes à l'écran (le film montrait un saut de 110 à 177 px en plein tour, la phrase de
    150 caractères de fil-e rentrant dans le groupe). Il ne se lâche qu'à une carte répondue qui
    rétrécit le fil (autorisation, question : `waitingCards`, passé par `App` au suivi du bas), au
    message suivant, ou à un changement de conversation ou de largeur. Essai : 110 puis 300 px de
    moins sans carte répondue, le fil garde sa hauteur.
  - **Décision : seuil de 100 caractères, une seule phrase** (tech lead, sur délégation de
    l'utilisateur). *Raison* : le film montre qu'un constat de 150 caractères qui rentre dans le
    groupe ne se lit plus nulle part sans déplier (la ligne passe à la phrase suivante) — c'est
    « cacher une information importante ». Une narration est une annonce d'action courte ; au-delà
    de 100 caractères ou d'une phrase, c'est un constat, qui reste dans le fil. Essais : 100 / 101
    caractères, « All 27 tests pass. Now I have a clear picture. » dehors, la phrase de 150
    caractères de fil-e dehors.
  - *Traces réelles rejouées* (textes de l'agent placés entre deux outils, toutes les traces) :
    Bob 2.0.6, 0 dedans et 3 dehors (tous à côté d'une carte d'autorisation, règle 3 ; deux font en
    plus plusieurs phrases) ; OpenCode 2.0.32, 0 dedans et 1 dehors (la phrase de 106 caractères
    en deux phrases, qui entrait avec le seuil de 200) ; OpenCode 2.3, 4 dedans (réflexions) et 0
    dehors. Forme d'OpenCode 2.0.32 : `>TM>{1}[TT]M[TT]M` (au lieu de `[TTMTT]`).
  - *fil-e* : le constat de 150 caractères reste dans le fil et ferme le groupe ; une phrase de 95
    caractères (« Je regarde le module 13, qui réexporte `useThread`… ») entre dans le groupe :
    l'e2e la vérifie tronquée à 760 px, entière en infobulle, et compte 5 groupes.
- 2026-12-02 — **Troisième passe de revue** (section « Troisième passe » de `revue-313.md`, films
  dans `revue-313-v3/`) : seuil et retrait de « : » validés à l'écran ; corrigé, essais vus rouges
  puis verts :
  1. *Suivi du bas perdu après une carte répondue* (bloquant) : lire la hauteur du contenu force
     la mise en page, et un fil qui venait de rétrécir sous un plancher resté bas y était borné
     par le navigateur (−68 px), puis pris pour un geste de l'utilisateur. Le plancher rend
     désormais le bas s'il était suivi, après son relevé : un défilement causé par un changement
     de hauteur n'est jamais un geste. Essai sur un faux fil qui se borne à toute lecture de mise
     en page (reproduit les −68 px).
  2. *Écran vide après avoir déplié puis replié un groupe* (bloquant) : le plancher est plafonné à
     deux lignes de blanc (90 px) sous le contenu, lâché quand l'utilisateur replie un pli
     (`toggle` à la capture), et en fin de tour s'il retient plus d'une ligne. Essais.
  3. *Ligne des appels parallèles* : `lineSentence` calcule d'abord si la phrase est dépassée ;
     dépassée, elle ne revient plus, la ligne nomme la commande en cours ou garde son seul compte.
     Commentaire corrigé. Essai de rendu (deux appels en parallèle).
  4. *Décision : un tour fini sur des commandes n'a pas de réponse inventée.* Pour la distinguer de
     la réponse suivie d'outils arrivés après la fin du tour (seconde revue, B), le fil marque
     `late` une carte d'outil créée quand le tour a déjà ses réponses datées (`lateMark`,
     `turn-stamps.ts`) ; ces outils-là ne font pas perdre à un texte son rôle de réponse. Le bilan
     du tour, porté par la dernière phrase du groupe, s'affiche après le groupe (`ToolGroupEntry`,
     revenu). Essais : réducteur (`transcript-late-tools.test.ts`), règle (B, tour fini sur des
     commandes, tour interrompu), rendu (bilan après le groupe). L'essai B de la seconde revue,
     effacé par erreur dans `78f63586`, est rétabli.
  5. *Scénarios et e2e* : `fil-g-50-melange`, `fil-h-50-fin-sur-commandes`, `fil-i-paralleles`
     (repris du relecteur, traduits, documentés dans `docs/mock-agent.md` avec les autres `fil-*`) ;
     suite e2e `fil-regroupe-50` : bas suivi sur 50 commandes puis après une carte répondue dans le
     même fil, pas de blanc après un repli pendant le tour, groupe de 50 entier avec son bilan
     après lui, aucune phrase qui revient sur la ligne des appels parallèles.
  Vérifié en local sous le verrou : `fil-regroupe` et `fil-regroupe-50`, clair et sombre, verts
  sur la tête ; `fil-regroupe-50` rejouée sur le build de `630460d0` : ses 4 contrôles rouges (bas
  perdu après la carte, 890 px de blanc après repli, groupe de 50 coupé, 7 retours de phrase sur
  la ligne parallèle). Films avant/après, clair et sombre (`313-revue/films-v3/`, G puis E dans le
  même fil avec la carte répondue par `pilote repondre`, H déplié puis replié, I parallèle) :
  avant, 169 px sous le bas après la carte et un groupe de 49 ; après, 0 px et un groupe de 50.
- 2026-12-02 — **Contre-revue** (section « Contre-revue » de `revue-313.md`, films dans
  `revue-313-v4/`) : bloquants de la troisième passe vus corrigés à l'écran (carte répondue à la
  souris et au clavier, repli, recherche, tour fini sur 50 commandes). Corrigé ensuite :
  1. *Règle 2 tenue au repos* : depuis `6dc81aab`, une phrase « dépassée » quittait la ligne pour
     toujours (`fil-i` finissait sur « 16 lectures »). Elle ne cède la ligne que **pendant le
     tour, sur le groupe en cours** (le dernier du fil, `live` passé à `ToolGroup`) ; le tour fini,
     la dernière phrase revient, un seul changement. Essais de rendu : parallèle puis tour fini ;
     groupe plus ancien qui garde sa phrase pendant le tour.
  2. *e2e `fil-regroupe-50`* : la carte est aussi répondue au clavier (⇧⇥ puis Entrée, pointeur
     hors du fil) dans le même fil ; la ligne finale des appels parallèles doit porter sa phrase
     (« 16 lectures · Je lis les deux fichiers du module 8. ») ; les retours de phrase ne sont
     comptés que pendant le tour.
  Après la fusion d'`origin/1.4` (`ed2708e7` : fiche 318, découpe d'`agent-host.ts`), sans
  conflit : `verify` vert ; e2e `fil-regroupe` et `fil-regroupe-50` verts en clair et en sombre,
  sous le verrou le temps des suites. La variante clavier de `fil-regroupe-50` (focus amené par
  ⇧⇥ sur « Autoriser une fois », Entrée avec son caractère) est rouge sur le build de `630460d0`
  (7 relevés loin du bas) et verte sur la tête.
- **Fusion d'`origin/1.4` (`bf01135c` : 319 reprise au lancement, 321, 322, découpe d'`App.tsx`).**
  `useThreadScroll` passe désormais par `useThreadReading` (`useReadingPosition.ts`) : `busy` et
  `cards` (plancher du tour) y sont ajoutés et transmis tels quels à `useThreadScroll`. Le prédicat
  des outils hors groupe de `Transcript` est nommé (`standalone`) pour garder la fonction sous 300
  lignes. `verify` vert (857 fichiers, 9523 essais ; une première passe rouge sur
  `worktrees.test.ts` fix20, verrou de ref git sous charge, hors de la branche, vert seul 3 fois
  sur 3). e2e en clair et sombre, sous le verrou : `fil-regroupe`, `fil-regroupe-50`,
  `reprise-lancement`, `sommaire`, `long-thread`, `fun` verts ; `perf` rouge sur « streaming :
  aucune tâche > 400 ms » (pics 677 et 436 ms, charge ≈ 17), **aussi rouge sur le build de
  `bf01135c` seul** à la même charge (534 et 500 ms) : charge de la machine, pas la 313.
- **Fusion d'`origin/1.4` (`43bdf37f`, fiche 314).** Seul conflit : l'index, la ligne 313 avant la
  314. `transcript.ts` passait à 801 lignes comptées (limite 800, inchangée) : la fermeture du fil
  (`settleTranscript`, `closeUnfinishedTools`, `closeBackground`, `closeWork`) va dans
  `transcript-closing.ts`, `settleTranscript` toujours exporté par `transcript.ts`. `verify` vert
  (859 fichiers, 9573 essais) ; e2e `fil-regroupe`, `fil-regroupe-50`, `sommaire` verts en clair et
  en sombre, sous le verrou le temps des suites.
- 2026-12-02 — **Chasse UX 1.4** (`~/Dev/bobine-oss-wt/chasse-1-4-ux.md`), après la fusion
  d'`origin/1.4` (`f1d51651`, avance rapide). Captures avant (`f1d51651`) / après (`79b3073d`) en
  clair, sombre et Aurore : `313-revue/chasse-ux/`.
  - **F22** : la phrase courte (et la réflexion) qui précède le premier outil d'une série entre
    dans son groupe ; elle ne double plus la ligne du groupe. Restent dehors comme avant : la
    réponse, les questions, les textes longs ou de plusieurs phrases, la phrase avant une carte
    d'autorisation ; sans second outil, pas de groupe et la phrase reste à sa place. Remplace
    l'écart « narration avant le premier outil : dehors ». Essai rouge puis vert
    (`tool-groups-narration.test.ts`) ; formes relevées et e2e mis à jour (`fil-regroupe` : un seul
    message hors du groupe, 41 phrases au dépliage).
  - **F23** : la commande en cours du groupe en cours n'est plus nommée sur sa ligne (« 4 commandes
    — rg … ») : l'indicateur sous le fil (`WorkingIndicator`) la dit déjà. Un groupe plus ancien
    qui a encore une commande en cours la nomme, avec le même séparateur « · » que la phrase.
    Remplace le point 4 de la revue (« une commande en cours plus récente prend la ligne »). Essai
    rouge puis vert (`Transcript.narration.test.tsx`).
  - **F24** : pas dans la 313. Le bandeau « Fichier modifié depuis (ou supprimé) : non touché. »
    est l'erreur d'annulation de la vue Modifications (`changes.revertFailed.conflict`,
    `panel/useChangeActions.ts`, `ChangesTab`, fiche 320) : signalé au tech lead, non touché.
  - **⌘F dans un groupe replié** : `fil-regroupe` cherche aussi la phrase d'ouverture, repliée
    dans le groupe : le groupe s'ouvre, la phrase est surlignée.
  - Vérifié : `verify` vert (872 fichiers, 9822 essais) ; `pnpm build && pnpm e2e --changed --base
    f1d51651` (28 passes : les suites que touchent les fichiers de la chasse ; contre `main`,
    `--changed` demandait toute la suite) sous le verrou : 27 vertes, `parcours-longue` rouge sur
    son compte de phrases (7, désormais 9 avec l'ouverture, F22), corrigé, verte en clair et sombre.
