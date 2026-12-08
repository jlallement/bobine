# 340 — Lecture native de l'écran du simulateur iOS

- **Statut** : fait, à relire
- **Dépend de** : 336, 337, 339 ; ADR-0090 (proposé)
- **Agents** : les deux (le simulateur est un outil de l'app, rien de propre à un agent)

## Pourquoi

Le moteur natif (fiche 337) fait tout lui-même, sauf la lecture de l'écran (`ios_describe`) et le
toucher par libellé, qu'il délègue encore à AXe. Or AXe échoue au premier démarrage d'un
simulateur neuf (« Timed out creating the simulator remote automation session ») et met plusieurs
secondes par lecture. Jérôme a accordé une lecture native le 2026-12-08.

## Critères d'acceptation

- [x] L'aide native lit l'arbre d'accessibilité de l'application au premier plan, sans AXe ni rien
      d'installé dans le simulateur, et le rend sous la forme `UiElement[]` d'`axe describe-ui`
      (`type`, `role`, `AXLabel`, `AXValue`, `AXUniqueId`, `enabled`, `frame`, `children`).
- [~] Même contenu qu'AXe 2.0.4 sur le même écran : mêmes éléments, mêmes libellés, mêmes cadres
      (mesuré sur deux écrans, à l'horloge près). Accueil 15/15, Réglages 14/15 : voir le journal
      (lecture native isolée d'une autre application au premier plan, non expliquée).
- [x] `tapLabel` du moteur natif : lecture native puis toucher au centre de l'unique élément
      visible (centre dans l'écran) au libellé exact ; absent, hors écran ou plusieurs visibles →
      refus qui le dit (faire défiler ; leur nombre et `ios_tap`), rien n'est touché.
- [x] Jamais l'arbre d'un écran qui bouge : racine `AXApplication` couvrant l'écran de `hello`
      (deux orientations), même processus au premier plan à la fin, sinon `screen-changed` ; une
      lecture refusée ne retient aucune taille d'écran.
- [x] Service muet en cours de lecture : erreur, jamais un arbre à moitié rempli ; arbre tronqué
      par les bornes : dit à l'agent.
- [x] « Démarre encore » borné à 120 s, puis `accessibility-unavailable` : repli sur AXe pour
      l'appareil (journal, note à l'agent) tant que l'aide qui l'a dit tourne, ou erreur claire sans
      AXe ; une aide relancée repose la question.
- [x] Lectures en file par appareil, délai compté à l'envoi ; une lecture qui expire ne tue pas
      l'aide et ne compte pas parmi ses chutes.
- [x] Le moteur natif ne dépend plus d'AXe : `accessibilityBy` disparaît (contrat, état de
      l'onglet, pastille « lecture de l'écran : AXe »).
- [x] Marche dès le premier démarrage d'un simulateur neuf (essai réel) : l'accessibilité de
      l'appareil est mise en route au lancement de l'aide ; pendant sa mise en route (≈ 30 s), une
      lecture est refusée en le disant (« démarre encore, relire »), jamais une attente cachée.
- [x] Bac à sable `sandbox.sb` gardé ; services Mach élargis seulement si l'essai réel le montre
      nécessaire, avec la raison.
- [x] Essais : Swift (`swift test`, conversion de l'arbre), TypeScript (moteur, contrat commun
      `driverContractSuite` avec lecture et toucher par libellé), sans délai arbitraire ni relance.
- [x] Mesure : `describe` natif contre AXe, médiane sur le même écran.

## Plan

Technique (ADR-0090) : requêtes du traducteur d'accessibilité d'Apple (`AXPTranslatorRequest`,
cadriciel privé `AccessibilityPlatformTranslation`) envoyées par CoreSimulator
(`-[SimDevice sendAccessibilityRequestAsync:completionQueue:completionHandler:]`) au service
d'accessibilité du simulateur, comme le fait Simulator.app. Une requête « plusieurs attributs » par
élément (cadre, rôle, libellé, valeur, identifiant, activé, enfants), client « XCTest » pour avoir
l'arbre détaillé qu'AXe donnait. Numéros des requêtes, des attributs et des rôles relevés dans idb
(MIT, même révision que la 337) ; code réécrit.

1. `native/sim-helper/Sources/CSimBridge/` : `BSAccessibility` (Objective-C) — charge le cadriciel
   au démarrage de l'aide, envoie une requête avec délai, toute exception en `NSError`.
2. `native/sim-helper/Sources/HelperCore/AccessibilityTree.swift` : parcours borné (profondeur 50,
   3000 éléments, cycles, délai de 5 s par requête et 10 s par lecture) d'une source abstraite, et
   conversion en éléments `axe describe-ui` ; essayé par `swift test` avec une fausse source.
3. `main.swift` : opération `describe` sur une file à part (ne retarde ni gestes ni captures) ;
   protocole 2. Au lancement, l'aide pose une première question au service (mise en route de
   l'accessibilité d'un simulateur neuf) ; `describe` sans application au premier plan → code
   `accessibility-starting`, message pour l'agent.
4. TypeScript : `protocol.ts` (op `describe`, réponse `elements` vérifiée), `native-driver.ts`
   (`describe` natif, `tapLabel` = lecture + toucher au centre, plus d'AXe ni d'`accessibilityBy`),
   `native-entry.ts` et `simulator-setup.ts` (plus d'AXe injecté), `driver.ts`, `shared/simulator.ts`,
   `simulator-manager.ts`, `SimulatorBarStatus.tsx`, i18n (clés `accessibilityBy*` retirées).
5. Essais : fausse aide (`describe`), contrat commun (lecture, toucher par libellé, libellé absent),
   moteur natif, onglet.
6. Essai réel sous verrou (`scripts/simulator-describe-smoke.mts` : parité, médianes, toucher par
   libellé, `--neuf` pour le premier démarrage) : simulateur déjà démarré (le mien) + un neuf.
7. Docs : ADR-0090, `architecture.md`, index, changelogs.

Aucune nouvelle dépendance.

## Journal

- 2026-12-08 : étude. Prototype hors dépôt : la lecture par le traducteur, client « XCTest », rend
  237 éléments identiques à AXe 2.0.4 sur l'écran d'accueil (rôle, identifiant, activé, valeur ;
  31 libellés et cadres, seule l'horloge diffère) et 133 sur Réglages, en ≈ 125 ms contre 4 à 6 s
  pour AXe (machine alors très chargée ; voir les médianes de l'essai réel plus bas). Sur un simulateur neuf, la requête « application au premier plan » rend d'abord vide (entrée
  suivante).
- 2026-12-08 : premier démarrage étudié sur quatre simulateurs neufs (créés puis supprimés). La
  première hypothèse (le traducteur partagé « réveille » l'appareil) était fausse : un essai à
  témoin l'a démentie. Ce qui est vrai : l'accessibilité de l'appareil se met en route à la
  **première requête** et répond ≈ 30 s plus tard (premières requêtes à +0 s : prête à +35 s ;
  appareil laissé 45 s sans requête : prête 31 s après la première). D'où la question posée au
  lancement de l'aide et le refus explicite pendant la mise en route. Le traducteur partagé
  n'est donc pas créé : seules ses classes de requête servent.
- 2026-12-08 : implémentation (Objective-C `CSimAccessibility.m`, Swift `AccessibilityTree.swift`
  et `Accessibility.swift`, TypeScript moteur, contrat, fausse aide, e2e), protocole 2.
- 2026-12-08 : essai réel (`scripts/simulator-describe-smoke.mts --neuf`, sous verrou e2e, Xcode 27,
  iPhone 18 Pro, iOS 27.2, simulateur `bobine-340` déjà démarré + un neuf créé puis supprimé).
  - Médianes sur 15 lectures alternées, même écran : **accueil natif 127 ms** (121–491) contre
    **AXe 484 ms** (479–580), 246 éléments dont 33 nommés ; **Réglages natif 67 ms** (59–87) contre
    **AXe 280 ms** (261–5013), 133 éléments. Soit ≈ 4 fois plus rapide, pas ≈ 30 comme annoncé
    d'après le prototype (mesuré alors sous forte charge) : docs et changelogs corrigés.
  - Parité (rôle, libellé, identifiant, cadre au dixième, horloge exclue) : accueil 15/15,
    Réglages 14/15. L'écart unique : une lecture native a vu une application au premier plan de
    libellé « » (43 éléments, la barre d'état) au lieu de Réglages, et la lecture native suivante
    différait d'elle (« écran changé entre deux lectures natives ») ; AXe, entre les deux, lisait
    Réglages. Cause non trouvée (aucune capture à cet instant). Un premier passage, avant que le
    script ne compare deux lectures natives, avait donné accueil 5/15 et Réglages 14/15, sans
    détail. **Point ouvert** : une lecture peut, rarement, rendre l'arbre d'une autre application
    (ou d'un état transitoire) ; rien d'inventé, mais l'agent relira.
  - Toucher par libellé (« Compte Apple, … », premier bouton de Réglages) : l'écran change, 149 ms.
    Libellé absent : refusé. (Le premier passage avait échoué par la faute du script : il prenait
    le libellé dans la mise en forme pour l'agent, qui abrège les longs libellés ; corrigé.)
  - **Premier démarrage** (simulateur neuf, même modèle et runtime) : `bootstatus` en 66 s ; AXe
    aussitôt : « Timed out creating the simulator remote automation session » ; lecture native :
    « démarre encore » à +10…+40 s, **lue à +46 s** (236 éléments) ; AXe ensuite : lu.
  - Bac à sable inchangé : lecture complète sous `sandbox.sb`. Le journal du bac à sable montre
    huit services refusés (`logd`, `dirhelper`, `coreservicesd`, `diskarbitrationd`,
    `notification_center`, `opendirectoryd.membership`) : exactement les mêmes avec l'aide de la
    1.5 (protocole 1, sans lecture), lancée à témoin sur le même appareil. Rien à ouvrir.
- 2026-12-08 : `./scripts/verify` vert (923 fichiers de tests). `pnpm e2e --changed` (comparé à `main`,
  donc toute la suite, 258 passages) : `simulator` clair et sombre verts ; trois échecs hors sujet
  sous charge (`perf` clair et sombre : tâche > 400 ms en streaming ; `history` sombre : délai),
  verts relancés seuls (`pnpm e2e perf history`).

- 2026-12-08 (après relecture) : essai réel final sous verrou (`simulator-describe-smoke.mts
  --neuf`, iPhone 18 Pro iOS 27.2 ; le simulateur `bobine-340` du premier essai avait été
  supprimé : un nouveau, démarré pendant `verify`, environ 10 min avant, puis supprimé, comme le
  neuf).
  - **Lectures natives seules** (50 à la suite, sans AXe) : Réglages 50/50 acceptées, un seul
    arbre ; accueil 50/50 acceptées, deux arbres qui ne diffèrent que par l'**ordre** d'icônes
    cachées de taille nulle (« Mots de passe » / « Raccourcis », cadre 0×0). Aucun refus.
  - **En alternance avec AXe** (15 tours, deux lectures natives par tour) : Réglages 14/14
    acceptées identiques à AXe, 2 lectures refusées `screen-changed` sur 30 ; accueil 4/15
    identiques, les 11 autres avec exactement les mêmes 236 lignes dans un autre ordre (mêmes
    icônes cachées), et 8 tours où deux lectures natives différaient entre elles de la même façon.
    Les deux seuls refus `screen-changed` de l'essai sont venus pendant l'alternance avec AXe,
    aucun dans les 100 lectures seules : cela va dans le sens de l'hypothèse d'un état laissé par
    `axe describe-ui`, sans la prouver. L'écart d'ordre vient de l'écran d'accueil lui-même (les
    lectures natives se contredisent entre elles), pas de la lecture ; le premier essai, sur un
    appareil démarré depuis des heures, avait donné 15/15.
  - Médianes : accueil natif 529 ms contre AXe 2155 ms (appareil encore chargé après démarrage,
    machine à une charge de 40 à 60), Réglages 80 contre 362 ms ; seules : accueil 227 ms, Réglages
    69 ms.
  - Toucher par libellé (élément unique visible) : l'écran change, 172 ms ; libellé absent : refusé.
  - **Premier démarrage** : AXe aussitôt : « Timed out creating the simulator remote automation
    session » ; lecture native : « démarre encore » de +10 à +46 s, **lue à +51 s** (236 éléments),
    sous la borne de 60 s. L'essai précédent (avant ce correctif) avait vu, à +35 s, une requête
    expirer juste avant que l'accessibilité réponde : rendue alors comme « délai dépassé », sans
    dire de relire. Corrigé : avant la première réponse, un service muet est « démarre encore »
    (`AccessibilityStartup.unanswered`), borné de même. **À surveiller** : mises en route
    mesurées à 35, 46 et 51 s pour une borne alors à 60 s, portée à 120 s par la contre-relecture.
  - Bac à sable : mêmes services refusés qu'avec l'aide de la 1.5 (`logd`, `dirhelper`,
    `coreservicesd`, `diskarbitrationd`, `notification_center`, `opendirectoryd.membership`) ;
    rien d'ajouté. `pnpm e2e simulator filles` verts (relance de `filles` sombre, rouge sous
    charge dans `pnpm e2e --changed --base origin/1.5`, dont les 257 autres passages étaient verts).

## Relecture du 2026-12-08 (verdict « à corriger », décisions de la relecture)

- **M1** — `AccessibilityTree.read` : racine `AXApplication` dont le cadre couvre l'écran de `hello`
  (`ScreenSize.isCovered`, deux orientations, à un point près), puis, en fin de lecture, nouvelle
  question « application au premier plan » et comparaison du processus (`pid`) : écart, plus
  d'application ou processus inconnu → `screen-changed` (« The simulator screen changed while it
  was being read… Call ios_describe again »), sans relance. `SimulatorManager` ne retient la taille
  d'écran que d'une lecture réussie (essai `simulator-manager.booted.test.ts`).
- **M2** — `AccessibilityStartup` (HelperCore) : sans application 60 s (120 s depuis la contre-relecture) après la première question
  → `accessibility-unavailable` ; une fois prête, une lecture sans application est un
  `screen-changed`. Côté TypeScript, `accessibility-unavailable` fait lire l'écran de cet appareil
  par AXe (option `accessibilityFallback`, injectée par `simulator-setup.ts`), jusqu'à l'oubli de
  l'appareil : ligne au journal, note « Read by AXe… » dans la réponse ; sans AXe, erreur claire.
  Le toucher par libellé lit alors par AXe et touche par l'aide, avec les mêmes règles (écart :
  pas `axe tap --label`, pour garder les règles de M4).
- **M3** — `CSimAccessibility.m` : pas de réponse → `BSAccessibilityNoAnswer` ; attributs qui ne
  sont pas un dictionnaire → la même erreur, qui arrête la lecture (code `accessibility-timeout`,
  passager). Seul un dictionnaire vide veut dire « aucune valeur ». Pour « application au premier
  plan », pas de réponse = pas d'application (mise en route), borné par M2.
- **M4** — `screen-reading.ts` (`labelTarget`, `labelRefusal`) : seuls les éléments dont le centre
  est dans le cadre de la racine comptent ; aucun visible → « hors écran, faire défiler
  (ios_swipe) » s'il y en a ailleurs, sinon « aucun élément » ; plusieurs visibles → refus avec
  leur nombre et `ios_tap`. **Écart du moteur AXe** : son toucher par libellé est
  `axe tap --label`, dont les règles (ambiguïté, hors écran) sont celles d'AXe et ne sont pas
  observées ici ; il n'est pas aligné dans ce lot.
- **M5** — `NativeDriver.oneReadAtATime` : `describe` et `tapLabel` d'un appareil l'un après
  l'autre ; `HelperProcess.request(…, { stalls: false })` pour `describe` : un délai dépassé ne
  compte pas pour arrêter l'aide (ni donc pour ses trois chutes par minute). Essais à minuteurs
  simulés : deux lectures concurrentes de 10 s chacune (délai 17 s depuis la contre-relecture) passent ; trois lectures muettes
  laissent l'aide en vie.
- Mineurs : contrat avec capacités déclarées (`it.skipIf`) et cas libellé ambigu, hors écran,
  `accessibility-starting`, `screen-changed` (messages à l'agent) ; assertion e2e morte retirée
  (les vraies restent : `describe` au journal de l'aide, aucun `axe describe-ui`) ; domaine de
  l'erreur vérifié (`BSAccessibilityErrorDomain`) ; arbre tronqué dit à l'agent (élément
  `SCREEN_NOTE`, montré par `formatScreen` comme une note sans référence) ; `isRemoteElement` (66)
  lu, élément distant = `AXGroup` (règle d'idb) ; ADR-0090 et index : « remplace en partie
  l'ADR-0087 (point 2) » ; changelogs ramenés à ce qui est vrai ; aide trop ancienne : « à
  reconstruire » (onglet `simulator.native.tooOld`, agent).

## Contre-relecture du 2026-12-08 (décisions de la relecture)

- **MA1** — Une lecture lente juste après la mise en route passait pour « démarre encore » (et
  finissait en repli définitif sur AXe) : `startup.answered()` n'était appelé qu'après une lecture
  complète. Désormais `AccessibilityTree.foundApplication` est posé dès que la question
  « application au premier plan » rend une racine, et `AccessibilityStartup.failure` en tient
  compte : seule l'absence de racine (ou un service muet avant toute racine) compte comme mise en
  route. Essai Swift : racine rendue puis `tooSlow` → `accessibility-timeout`, même 200 s après.
- **MA2** — Borne portée à **120 s** (mises en route mesurées 35, 46 et 51 s). Le repli sur AXe
  est lié à l'aide qui a dit `accessibility-unavailable` (`Slot.readByAxe` = cette aide) : une aide
  relancée (inactivité, chute) repose la question. Essai : repli, aide arrêtée par inactivité,
  lecture native de nouveau (et l'essai échoue si le repli reste collé à l'appareil).
- **Délais en cascade** — Côté TypeScript, délai de lecture porté à 17 s (10 s de lecture + 5 s de
  la question de mise en route qui peut la précéder sur la file de l'aide + marge), et une lecture
  n'est envoyée qu'après la réponse tardive de la précédente expirée
  (`HelperProcess.lateReplies`, attendue `LATE_REPLY_MS` = 5 s au plus). Essai : une lecture de
  20 s (expirée à 17 s) puis une de 15 s, envoyée à 20 s et lue, alors qu'envoyée à 17 s elle
  expirerait (vérifié en retirant l'attente).
- Commentaires : `fallback()`, file des lectures gardée jusqu'au toucher dans `tapLabel` ; JSDoc
  d'`UiElement` recollé à l'interface.
- **Non vérifié** : le toucher par libellé en repli AXe sur un appareil **en paysage** (cadres
  d'AXe et coordonnées du toucher de l'aide dans la même orientation ?) ; à vérifier par la fiche
  rotation (343).
- Pas de nouvel essai réel (décision de la relecture : prouvé par les essais).

## Écarts au plan

- Le traducteur partagé n'est pas créé (hypothèse démentie, voir l'étude) ; seules ses classes de
  requête servent.
- Premier démarrage : pas une lecture qui réussit d'emblée, mais une mise en route au lancement de
  l'aide et un refus explicite pendant ≈ 30 s (choix : ni attente cachée ni relance).
- Script d'essai réel dédié (`scripts/simulator-describe-smoke.mts`) en plus des essais existants.
- Gain mesuré ≈ 4 fois, non ≈ 30.
