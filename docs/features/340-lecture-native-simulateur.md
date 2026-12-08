# 340 — Lecture native de l'écran du simulateur iOS

- **Statut** : en cours
- **Dépend de** : 336, 337, 339 ; ADR-0090 (proposé)
- **Agents** : les deux (le simulateur est un outil de l'app, rien de propre à un agent)

## Pourquoi

Le moteur natif (fiche 337) fait tout lui-même, sauf la lecture de l'écran (`ios_describe`) et le
toucher par libellé, qu'il délègue encore à AXe. Or AXe échoue au premier démarrage d'un
simulateur neuf (« Timed out creating the simulator remote automation session ») et met plusieurs
secondes par lecture. Jérôme a accordé une lecture native le 2026-12-08.

## Critères d'acceptation

- [ ] L'aide native lit l'arbre d'accessibilité de l'application au premier plan, sans AXe ni rien
      d'installé dans le simulateur, et le rend sous la forme `UiElement[]` d'`axe describe-ui`
      (`type`, `role`, `AXLabel`, `AXValue`, `AXUniqueId`, `enabled`, `frame`, `children`).
- [ ] Même contenu qu'AXe 2.0.4 sur le même écran : mêmes éléments, mêmes libellés, mêmes cadres
      (mesuré sur deux écrans, à l'horloge près).
- [ ] `tapLabel` du moteur natif : lecture native puis toucher au centre de l'élément ; libellé
      absent → refus qui le dit, rien n'est touché.
- [ ] Le moteur natif ne dépend plus d'AXe : `accessibilityBy` disparaît (contrat, état de
      l'onglet, pastille « lecture de l'écran : AXe »).
- [ ] Marche dès le premier démarrage d'un simulateur neuf (essai réel) : l'accessibilité de
      l'appareil est mise en route au lancement de l'aide ; pendant sa mise en route (≈ 30 s), une
      lecture est refusée en le disant (« démarre encore, relire »), jamais une attente cachée.
- [ ] Bac à sable `sandbox.sb` gardé ; services Mach élargis seulement si l'essai réel le montre
      nécessaire, avec la raison.
- [ ] Essais : Swift (`swift test`, conversion de l'arbre), TypeScript (moteur, contrat commun
      `driverContractSuite` avec lecture et toucher par libellé), sans délai arbitraire ni relance.
- [ ] Mesure : `describe` natif contre AXe, médiane sur le même écran.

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
  pour AXe. Sur un simulateur neuf, la requête « application au premier plan » rend d'abord vide (entrée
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
