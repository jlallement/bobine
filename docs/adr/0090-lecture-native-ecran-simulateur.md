# ADR-0090 — Lecture native de l'écran du simulateur iOS (accessibilité par le traducteur d'Apple)

- **Statut** : accepté (2026-12-09) ; point 6 (repli de la lecture sur AXe) remplacé par ADR-0093
- **Date** : 2026-12-08
- **Remplace en partie** : ADR-0087 (point 2 : lecture de l'écran et toucher par libellé par AXe)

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
   activé, élément distant, enfants), avec le client « XCTest » : l'application répond avec
   l'arbre détaillé, celui qu'AXe 2.0.4 rendait (même contenu, mesuré). Un élément distant (vue
   web…) est un groupe (`AXGroup`), règle d'AppKit relevée dans idb. Parcours borné (profondeur
   50, 3000 éléments, cycles coupés, 5 s par requête, 10 s par lecture) ; un arbre tronqué par
   ces bornes est dit à l'agent (note dans la réponse). Un service muet (pas de réponse, ou des
   attributs qui ne sont pas un dictionnaire) arrête la lecture : jamais un arbre à moitié
   rempli ; seul un dictionnaire vide veut dire « aucune valeur ».
3. **Même contrat** : `UiElement[]` de la forme d'`axe describe-ui`. `tapLabel` = lecture puis
   toucher au centre de l'**unique** élément au libellé exact, de taille non nulle et dont le
   centre est dans l'écran (cadre de la racine). Aucun : refus (« hors écran, faire défiler » s'il
   y en a hors de l'écran) ; plusieurs visibles : refus avec leur nombre, `ios_tap` proposé. On ne
   devine jamais, rien n'est touché. `accessibilityBy` disparaît (contrat, état, onglet).
   Lectures et touchers par libellé passent un à la fois par appareil (le délai d'une lecture,
   17 s, ne court qu'à son envoi : 10 s de lecture, plus la question de mise en route qui peut la
   précéder sur la file de l'aide, 5 s, plus une marge) ; une lecture n'est envoyée qu'après la
   réponse, même tardive, de la précédente (attendue 5 s au plus) ; une lecture qui expire ne
   compte pas pour tenir l'aide pour bloquée.
4. **Jamais l'arbre d'un écran qui bouge** : la racine doit être une application (`AXApplication`)
   dont le cadre couvre l'écran annoncé par `hello` (dans l'une ou l'autre orientation), et la
   même application (même processus) doit être au premier plan à la fin de la lecture. Sinon :
   refus `screen-changed` (« l'écran a changé pendant la lecture, relis »), sans relance
   automatique. Une lecture refusée ne met à jour aucune taille d'écran retenue.
5. **Premier démarrage** : relevé à l'essai sur des simulateurs neufs, l'accessibilité de
   l'appareil se met en route à la **première requête** et répond ≈ 30 s plus tard, que cette
   requête arrive tout de suite après `bootstatus` ou 45 s après. L'aide pose donc cette première
   question dès son lancement (le panneau la lance quand il montre l'appareil). Une lecture pendant
   la mise en route est **refusée en le disant** (code `accessibility-starting`, « relire dans
   quelques secondes ; captures et touchers par coordonnées marchent ») : ni attente cachée ni
   relance silencieuse. Borné : sans application **120 s** après la première question, l'aide
   répond `accessibility-unavailable` (mises en route mesurées de 35 à 51 s). Seule l'absence
   d'application compte comme mise en route, et un service muet tant qu'il n'en a jamais rendu :
   dès qu'une application est rendue, même par une lecture qui échoue ensuite (trop lente), la
   mise en route est finie et l'erreur reste ce qu'elle est (délai dépassé).
6. **Repli par capacité sur AXe** : à `accessibility-unavailable` (accessibilité jamais
   démarrée, cadriciel absent…), le moteur natif lit l'écran de **cet appareil** par AXe s'il est
   installé (une ligne au journal, une note « lu par AXe » dans la réponse à l'agent), tant que
   l'aide qui l'a dit tourne : une aide relancée (arrêt après inactivité, chute, oubli de
   l'appareil) repose la question et relit nativement si l'accessibilité a fini par démarrer ; le
   toucher par libellé lit alors par AXe et touche par l'aide, mêmes
   règles. Sans AXe : erreur claire (captures et touchers par coordonnées). « Démarre encore » et
   « écran changé » ne basculent jamais sur AXe.
7. **Numéros relevés dans idb** (MIT, révision de `IDB_REVISION`) : types de requête, attributs,
   rôles et le client « XCTest » ; code réécrit, comme pour l'ADR-0087. Protocole de l'aide : 2.
8. **Bac à sable inchangé** : la requête passe par le service CoreSimulator déjà permis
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
- **Relire tout seul un écran qui a changé** : cacherait à l'agent qu'il a bougé, et une lecture
  peut alors durer deux fois plus ; l'agent relit, il sait pourquoi.
- **Attendre la fin de la mise en route dans la lecture** (relire en boucle jusqu'à 30 s) : cacherait
  un état de l'appareil à l'agent ; une erreur claire et la mise en route au lancement de l'aide
  suffisent.

## Conséquences

- Lecture ≈ 4 fois plus rapide qu'AXe (médianes mesurées : 127 contre 484 ms sur l'accueil, 67 contre
  280 ms sur Réglages) ; le moteur natif n'a plus besoin d'AXe, sauf en repli sur un appareil dont
  l'accessibilité ne démarre pas.
- Dépend d'API privées d'Apple de plus (`AccessibilityPlatformTranslation`, numéros des attributs) :
  à revérifier à chaque Xcode (essai `scripts/simulator-describe-smoke.mts`), comme le toucher DTUHID.
- Sur un simulateur neuf, les 30 premières secondes après le lancement de l'aide, `ios_describe`
  répond « démarre encore » : l'agent relit.
- AXe garde sa propre lecture (moteur AXe, repli d'« Automatique ») ; rien n'y change. Son
  toucher par libellé (`axe tap --label`) suit les règles d'AXe, que Bobine ne contrôle pas : un
  libellé ambigu ou hors écran n'y est pas forcément refusé (écart noté dans la fiche 340).
