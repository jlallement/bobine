# ADR-0090 — Lecture native de l'écran du simulateur iOS (accessibilité par le traducteur d'Apple)

- **Statut** : proposé
- **Date** : 2026-12-08

## Contexte

Le moteur natif du simulateur (ADR-0087, par défaut avec Xcode 27 depuis l'ADR-0089) délègue la
lecture de l'écran (`ios_describe`) et le toucher par libellé à AXe 2.0.4 (`accessibilityBy`).
AXe lance un processus par lecture (médiane ≈ 0,5 s sur l'écran d'accueil, parfois 5 s) et échoue au premier
démarrage d'un simulateur neuf (« Timed out creating the simulator remote automation session »).
AXe ≥ 2.1 est sous GPL : rien n'en est lu (ADR-0087). Jérôme a accordé une lecture native le
2026-12-08 (fiche 340).

## Décision

1. **L'aide native lit l'accessibilité** comme Simulator.app : requêtes du traducteur
   d'accessibilité d'Apple (`AXPTranslatorRequest`, cadriciel privé
   `AccessibilityPlatformTranslation`, chargé à l'exécution comme CoreSimulator) envoyées par
   `-[SimDevice sendAccessibilityRequestAsync:completionQueue:completionHandler:]` au service
   d'accessibilité que CoreSimulator tient dans l'appareil. Rien n'est installé dans le simulateur.
2. **Une requête « plusieurs attributs » par élément** (cadre, rôle, libellé, valeur, identifiant,
   activé, enfants), avec le client « XCTest » : l'application répond avec l'arbre détaillé, celui
   qu'AXe 2.0.4 rendait (même contenu, mesuré). Parcours borné (profondeur 50, 3000 éléments,
   cycles coupés, 5 s par requête, 10 s par lecture) ; un service muet est une erreur, jamais un
   arbre à moitié rempli.
3. **Même contrat** : `UiElement[]` de la forme d'`axe describe-ui` ; `tapLabel` = lecture puis
   toucher au centre du premier élément au libellé exact et de taille non nulle ; libellé absent →
   refus, rien n'est touché. `accessibilityBy` disparaît (contrat, état, onglet).
4. **Premier démarrage** : relevé à l'essai sur des simulateurs neufs, l'accessibilité de
   l'appareil se met en route à la **première requête** et répond ≈ 30 s plus tard, que cette
   requête arrive tout de suite après `bootstatus` ou 45 s après. L'aide pose donc cette première
   question dès son lancement (le panneau la lance quand il montre l'appareil). Une lecture pendant
   la mise en route est **refusée en le disant** (code `accessibility-starting`, « relire dans
   quelques secondes ; captures et touchers par coordonnées marchent ») : ni attente cachée ni
   relance silencieuse.
5. **Numéros relevés dans idb** (MIT, révision de `IDB_REVISION`) : types de requête, attributs,
   rôles et le client « XCTest » ; code réécrit, comme pour l'ADR-0087. Protocole de l'aide : 2.
6. **Bac à sable inchangé** : la requête passe par le service CoreSimulator déjà permis
   (`com.apple.CoreSimulator.*`) ; aucun service Mach ajouté. Essai réel sous `sandbox.sb` :
   lecture complète ; les refus du journal du bac à sable (`logd`, `dirhelper`, `coreservicesd`…)
   sont exactement ceux de l'aide de la 1.5, sans lecture, et ne gênent rien.

## Alternatives écartées

- **Garder AXe pour la lecture** — lent (un processus par lecture), échoue au premier démarrage, et
  le moteur natif dépend d'un second outil.
- **L'arbre resserré des aides techniques** (client par défaut du traducteur) : 14 éléments sur
  l'accueil contre 237 pour AXe ; l'agent perdrait ce qu'il voyait. Écarté pour la parité.
- **Les objets `AXPMacPlatformElement` du traducteur** (un attribut par requête) : même arbre, mais
  ≈ 10 fois plus de requêtes (1,4 à 1,8 s pour 237 éléments contre ≈ 127 ms).
- **Un lecteur installé dans le simulateur** (comme l'`axbridge` d'idb) : plus détaillé, mais un
  binaire iOS à construire, signer et lancer dans l'appareil ; disproportionné ici.
- **Attendre la fin de la mise en route dans la lecture** (relire en boucle jusqu'à 30 s) : cacherait
  un état de l'appareil à l'agent ; une erreur claire et la mise en route au lancement de l'aide
  suffisent.

## Conséquences

- Lecture ≈ 4 fois plus rapide qu'AXe (médianes mesurées : 127 contre 484 ms sur l'accueil, 67 contre
  280 ms sur Réglages) ; le moteur natif n'a plus besoin d'AXe.
- Dépend d'API privées d'Apple de plus (`AccessibilityPlatformTranslation`, numéros des attributs) :
  à revérifier à chaque Xcode (essai `scripts/simulator-describe-smoke.mts`), comme le toucher DTUHID.
- Sur un simulateur neuf, les 30 premières secondes après le lancement de l'aide, `ios_describe`
  répond « démarre encore » : l'agent relit.
- AXe garde sa propre lecture (moteur AXe, repli d'« Automatique ») ; rien n'y change.
