# ADR-0092 — Rotation, écrans et charnière du simulateur par l'aide native

- **Statut** : accepté (2026-12-09) — point « AXe refuse » caduc, ADR-0093
- **Date** : 2026-12-09

## Contexte

La fiche 343 doit permettre de tourner le simulateur iOS et d'utiliser l'iPhone Duo (deux écrans
et une charnière, Xcode 27), depuis le panneau et par l'agent. `simctl` ne sait faire ni l'un ni
l'autre, et il n'existe pas d'API publique.

La recherche du 2026-12-09 a montré trois choses :

- l'image de l'écran ne tourne pas : seule l'orientation de l'interface change, et l'app peut
  refuser de tourner ;
- les cadres d'accessibilité sont déjà dans le repère tourné ;
- le Duo a deux surfaces, dont une seule allumée. L'aide prend aujourd'hui la première, qui est
  noire quand le Duo est fermé.

## Décision

1. **L'aide native fait tout**, par les services de l'appareil que CoreSimulator expose déjà
   (`device.lookup`), sans élargir le bac à sable (confirmé sous `sandbox-exec` le 2026-12-09) :
   - la rotation, par le service d'orientation de `dthidd` ;
   - l'écran allumé, par l'action CoreDevice `displayinfo` ;
   - la charnière, par un évènement HID « vendeur » dont le format est repris d'idb (MIT, révision
     épinglée).
2. **Un seul repère dehors : celui de l'interface.**
   - L'aide suit `uiOrientation` (rappel des propriétés de l'écran), quelle que soit la cause du
     changement.
   - Elle envoie des images droites.
   - Elle reçoit des points dans le repère de l'interface, qu'elle convertit vers le panneau non
     tourné puis vers la cible tactile de l'écran allumé.
   - Message `screen` à chaque changement ; protocole 4.
3. **Duo : l'image suit l'écran allumé** ; l'utilisateur et l'agent choisissent une posture
   (fermé, entrouvert, ouvert), pas un écran. L'angle n'est pas relu.
4. **Attentes bornées sur un évènement**, jamais un délai fixe : 2,5 s pour l'interface (rappel
   des propriétés), puis le repos de l'écran (fin de l'animation) ; 20 s pour l'écran allumé,
   relu par `displayinfo` toutes les 250 ms faute de rappel (relevé de 2 à 10 s). Une app qui
   refuse de tourner n'est pas une erreur : on le dit. Bornes relevées à l'essai le 2026-12-09
   (fiche 343, journal).
5. **Rotation et posture refusées pendant un enregistrement.** Un changement imposé par l'app est
   ajusté entier dans la vidéo, avec des bandes.
6. **AXe refuse** (il n'a ni rotation ni posture), sans repli.

## Alternatives écartées

- **Piloter Simulator.app** (menus, AppleScript) : demande l'accès à l'accessibilité du Mac, est
  fragile, et dépend d'une fenêtre que Bobine n'affiche pas.
- **Tourner l'image dans le main ou dans le panneau** : chaque consommateur (flux, capture,
  enregistrement, lecture, touches) devrait connaître la rotation. L'aide est le seul endroit qui
  voit la surface et l'orientation au même moment.
- **Laisser choisir l'écran du Duo** : l'écran éteint est noir et ne reçoit rien d'utile. La
  posture est le vrai geste.
- **Lire l'angle de la charnière** (flux CoreDevice `streamhingeangle`) : une session CoreDevice
  en flux de plus, pour afficher un nombre que l'écran allumé résume déjà.
- **Angle libre pour l'agent** : pas de cas d'usage établi ; trois postures suffisent.

## Conséquences

- Le protocole passe à 4. Une aide plus ancienne est refusée par la vérification de version
  existante.
- On reprend un peu plus de code d'idb : l'évènement vendeur et le format de la charnière.
  Révision notée dans `IDB_REVISION`.
- On dépend de services privés d'Apple (orientation, `displayinfo`, charnière), comme déjà pour
  les touches et la lecture. À vérifier à chaque nouvel Xcode, par l'essai réel du simulateur.
- La posture affichée est l'intention de Bobine, pas une mesure. Une charnière bougée dans
  Simulator.app se voit seulement par l'écran allumé.
