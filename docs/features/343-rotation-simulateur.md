# 343 — Rotation du simulateur iOS et iPhone Duo (moteur natif)

- **Statut** : fait (les 2 critères restés à vérifier en réel l'ont été par la fiche 346, le
  2026-12-09)
- **Dépend de** : 337 (aide native), 339 (moteur natif par défaut), 340 (lecture native de l'écran),
  341 (gestes montrés), 342 (enregistrement)
- **Agents** : les deux. Les boutons sont dans le panneau ; `ios_rotate` et `ios_posture` sont des
  outils de l'app, sans rien de propre à un agent (ADR-0011).
- **ADR** : [ADR-0092](../adr/0092-rotation-ecrans-simulateur.md) (proposé)

## Pourquoi

On ne peut pas tourner le simulateur depuis Bobine. Pour essayer une app en paysage, il faut passer
par Simulator.app, et Bobine affiche alors une image couchée, tandis que les touches tombent à côté.
L'agent ne peut pas non plus tester le paysage.

Le nouvel **iPhone Duo** (Xcode 27, deux écrans et une charnière) est **cassé** aujourd'hui :
l'aide prend le premier écran qu'elle trouve, c'est-à-dire l'écran intérieur, qui reste noir quand
l'appareil est fermé. On ne peut pas non plus l'ouvrir ni le fermer.

Avec le moteur natif, Bobine doit tourner l'appareil, ouvrir et fermer le Duo, et rester juste dans
ces positions : image, touches, lecture de l'écran, toucher par libellé et enregistrement.

## Ce que fait le simulateur (recherche du 2026-12-08 et du 2026-12-09)

Tout a été vérifié sur deux simulateurs créés pour l'occasion (iPhone, Duo ; iOS 27.2). Les notes
détaillées sont dans les notes de session du tech lead (`343-rotation-recherche.md`).

### Rotation

- Il n'y a ni commande `simctl` ni API publique pour tourner l'appareil.
- Le service `com.apple.coredevice.feature.remote.devicecontrol.orientation` de l'appareil, servi
  par `dthidd` dans le simulateur, reçoit la requête
  `{"isBarrier":false,"payload":{"rotate":{"_0":"left"|"right"}}}` et répond en ≈ 8 ms.
  - On le joint par la même connexion DTUHID que les touches.
  - `{"currentOrientation":{}}` rend l'orientation physique et l'état du verrou.

### L'image de l'écran ne tourne pas

- La surface de l'écran reste dans le sens natif du panneau : 1206 × 2622 même en paysage.
- L'orientation de l'**interface** se lit dans les propriétés de l'écran (`uiOrientation`) :
  1 = droit, 3 = tourné de 90° (sens horaire), 4 = 270°, 2 = 180°.
  - Elle change ≈ 70 ms après la rotation.
  - L'app au premier plan peut **refuser** de tourner : c'est le cas de l'écran d'accueil d'un
    iPhone, ou de Photos tête en bas.
  - `SimScreen` prévient de chaque changement de propriétés (`propertiesChangedCallback`), y
    compris quand on tourne depuis Simulator.app.

### Lecture de l'écran

- Les cadres d'accessibilité sont **déjà dans le repère de l'interface tournée**. Par exemple,
  Safari en paysage mesure 874 × 402, et « Précédent » est à x = 72.
- Le contrôle de couverture de la racine (fiche 340) accepte déjà les deux sens.
- `describe` et `tapLabel` restent donc justes. Seules les **touches** doivent être converties du
  repère de l'interface vers celui du panneau, non tourné. On reprend pour cela la formule
  `unrotatedPoint` d'idb.

### iPhone Duo

- L'appareil a deux écrans de classe 0, chacun avec sa surface :
  - `LCD` : extérieur, 466 × 678 points ;
  - `LCD-1` : intérieur, 669 × 951 points, monté à 270°.
- Un seul est allumé à la fois. On ne peut pas le savoir par les propriétés de l'écran
  (`backlight` est figé). On le lit par l'action CoreDevice `displayinfo`
  (service `com.apple.coredevice.feature.getdisplayinfo`), qui donne `active`, `backlightState`
  et `currentOrientation` pour chaque écran.
- **Charnière** : on envoie un évènement HID « vendeur » (page 0xFF61, usage 0x5B) sur le service
  `com.apple.coredevice.feature.remote.hid.vendordefined`. Sa charge est un dictionnaire
  sérialisé par `IOCFSerialize`, `{provider: "com.apple.Virtualization.VirtualMachines", source:
  "hinge-slider-control", type: "range", value: <degrés>}` (format repris d'idb).
  - 0° allume l'écran extérieur, 180° l'écran intérieur.
  - iOS change d'écran en 2 à 3 s.
  - La connexion doit rester ouverte pendant ce temps.
- **Touches** : chaque écran tactile a sa cible (le champ `target` de l'évènement digitizer).
  Elle vaut le numéro de l'écran, à lire dans `connectedServices` (`_ServiceID & 0xFF`, relié à
  l'écran par `displayUUID`).
- On n'a pas de moyen simple de **lire** l'angle de la charnière : c'est un flux CoreDevice
  `streamhingeangle`, que l'on ne fait pas.

### AXe

AXe n'a ni rotation ni posture (aucune commande, version vendue avec Bobine). Avec AXe, on ne sait
pas non plus si ses touches suivent un appareil tourné depuis Simulator.app : la fiche 340 l'a
laissé « non vérifié ».

## Décisions

1. **Rotation par l'aide native** (`rotate {direction}`) : l'aide envoie la requête au service
   d'orientation, puis attend le changement de `uiOrientation` signalé par le rappel des propriétés.
   - L'attente est **bornée à 2,5 s** (relevé : 20 à 70 ms d'ordinaire, une fois plus de 2 s juste
     après le démarrage de l'aide). C'est un évènement attendu avec une limite, pas un délai fixe.
   - Puis l'aide attend le **repos de l'écran** (0,2 s sans image nouvelle, borné à 1,5 s) : iOS
     anime la rotation ≈ 0,5 s, et une capture prise tout de suite montrerait l'image à moitié
     tournée.
   - La réponse donne l'orientation physique et celle de l'interface. Si l'app n'a pas tourné, on
     le dit (« l'appareil est en paysage, l'app au premier plan reste droite »), sans erreur et
     sans nouvelle tentative.
2. **L'aide suit l'orientation de l'interface**, quelle qu'en soit la cause : bouton du panneau,
   outil de l'agent, Simulator.app ou l'app elle-même.
   - À chaque changement, elle envoie un message `screen` : taille en points dans le sens de
     l'interface, rotation 0/90/180/270, identifiant de l'écran.
   - Les images (flux, capture) sont tournées dans le dessin `CGContext` qu'elles subissent déjà.
     Le main et le panneau reçoivent donc toujours une image droite.
   - Les points des touches restent en points **de l'interface**, ceux que l'on voit, côté main et
     côté agent. L'aide les convertit vers le panneau, puis vers la cible de l'écran.
3. **iPhone Duo : l'image suit l'écran allumé.** On ne choisit pas l'écran à la main, car l'autre
   écran est noir.
   - On choisit la **posture**, et l'écran allumé s'en déduit : Fermé (0°), Entrouvert (90°),
     Ouvert (180°).
   - Opération `posture {posture}` : évènement de la charnière suivi d'une **barrière** (requête
     avec réponse sur la même connexion : sans elle, l'évènement reste sans effet), puis attente
     **bornée à 20 s** d'un écran allumé différent. Aucun rappel ne signale ce changement :
     `displayinfo` est relu toutes les 250 ms (relevé : de 2 à 10 s selon les fois). Puis repos
     de l'écran (1,2 s sans image nouvelle, borné à 3 s) : iOS peut tourner l'interface ≈ 0,9 s
     après le changement d'écran. Si l'écran voulu est déjà allumé, rien n'est attendu.
     Entrouvert : iOS choisit l'écran, et la réponse dit lequel.
   - **Cible tactile** (relevé à l'essai) : l'écran principal (extérieur) se touche par la cible
     par défaut 0, sa cible annoncée par `connectedServices` (1) restant sans effet ; l'écran
     intérieur se touche par sa cible annoncée (3), que la cible 0 n'atteint pas.
   - Au démarrage de l'aide, l'écran allumé est lu par `displayinfo`. Sur un appareil à **un seul**
     écran, aucun appel `displayinfo` : rien ne change pour un iPhone.
   - L'angle n'est pas relu. Le panneau montre l'écran allumé (le fait) et la posture choisie dans
     Bobine (l'intention) ; au démarrage, il en déduit la posture : extérieur → Fermé,
     intérieur → Ouvert.
4. **Enregistrement (fiche 342)** :
   - Pendant un enregistrement, rotation et posture sont **refusées** par Bobine, en le disant.
   - Si l'**app** tourne d'elle-même pendant l'enregistrement, la vidéo garde la taille fixée au
     départ : l'image tournée y est ajustée **entière**, avec des bandes noires (rien n'est coupé),
     et une ligne va au journal.
   - Si l'écran allumé du Duo change pendant l'enregistrement (charnière bougée dans
     Simulator.app), même traitement.
5. **AXe refuse** rotation et posture, comme l'enregistrement : boutons grisés avec la raison,
   outils qui proposent le moteur natif. Pas de repli.
   - Pour un appareil déjà tourné, avec AXe : on vérifie lors de l'essai réel si ses touches
     suivent. Le résultat est écrit ici, et si elles ne suivent pas, le panneau le dit.
6. **Outils de l'agent** :
   - `ios_rotate {direction: "left" | "right"}` : rend l'orientation obtenue et dit si l'app a
     suivi.
   - `ios_posture {state: "closed" | "half_open" | "open"}` : rend l'écran allumé et sa taille.
     Sur un appareil sans charnière, il refuse avec une phrase claire.
   - Pas d'angle libre : les trois postures suffisent pour essayer une app. Un angle à la demande
     ajouterait un réglage sans cas d'usage établi.
7. **Bac à sable inchangé, a priori** : les nouveaux services passent par `device.lookup` de
   CoreSimulator, comme les touches. Si l'essai sous `sandbox-exec` prouve le contraire, on
   l'élargit au strict nécessaire, avec une mise à jour de l'ADR.

## Critères d'acceptation

- [x] **Panneau** : deux boutons « Tourner à gauche » et « Tourner à droite » ; l'image, le cadre
      de l'appareil et les touches passent en paysage. Un toucher au centre d'un bouton en
      paysage le touche (essai réel).
- [x] **Agent** : `ios_rotate` tourne l'appareil. `ios_describe` et `ios_tap` par libellé sont
      justes en paysage (essai réel : Safari, « Précédent »).
- [x] Une app qui refuse de tourner est signalée en clair, sans erreur, au panneau et à l'agent.
- [x] Une rotation faite dans Simulator.app est suivie par l'image et les touches (fiche 346,
      essai réel avec Device Hub, l'app d'Xcode 27 qui remplace Simulator.app :
      `node scripts/simulator-rotation-smoke.mts --udid … --etape simulator-app`).
- [x] **iPhone Duo** : l'écran allumé est affiché au démarrage, fermé comme ouvert (le bogue de
      l'écran noir est corrigé). Les postures Fermé, Entrouvert et Ouvert marchent depuis le
      panneau et par `ios_posture`. Les touches visent l'écran allumé (essai réel).
- [x] L'écran allumé et la posture se lisent **en texte et par la forme**, jamais par la couleur
      seule (protanopie).
- [x] **Enregistrement** : rotation et posture refusées pendant un enregistrement. Une rotation
      décidée par l'app donne une vidéo lisible, l'image entière avec des bandes (fiche 346, essai
      réel : Safari qui tourne seul pendant l'enregistrement, `late` = 1 sur 554 images).
- [x] **AXe** : boutons grisés avec la raison, outils qui refusent en proposant le natif. Le
      toucher d'AXe en paysage est vérifié et le résultat écrit ici.
- [x] Aucune régression sur un iPhone droit : ni appel en plus ni conversion (tests unitaires et
      e2e existantes vertes).
- [x] Conversion des points et choix de la rotation couverts par `swift test` : 0/90/180/270,
      bords, deux écrans.
- [x] Testé contre la fausse aide (scénarios : rotation suivie, app qui refuse, Duo fermé puis
      ouvert, refus pendant un enregistrement, AXe) ; e2e en clair et en sombre.
- [x] Textes de l'interface en fr et en en ; CHANGELOG fr et en.

## Plan

### Aide Swift (`native/sim-helper/`), protocole 4

1. `IdbSubset/DTUHIDModels.swift` : ajouter `IndigoVendorDefinedEvent` (repris d'idb 438a8674,
   MIT) ; mettre à jour `IDB_REVISION`.
2. `CSimBridge` :
   - lister les écrans de classe 0 (port, nom, `uniqueId`, taille, orientation native) ;
   - surface d'un écran donné ;
   - brancher le rappel des propriétés (aujourd'hui vide) et lire `uiOrientation`.
3. `HelperCore` (logique pure, testée par `swift test`) :
   - `Orientation` (1/3/2/4 → 0/90/270/180) ;
   - `unrotatedPoint` + normalisation ;
   - taille de l'interface selon la rotation ;
   - choix de l'écran allumé à partir d'un `displayinfo` lu.
4. `Orientation.swift` (nouveau) : requêtes `rotate` et `currentOrientation` au service
   d'orientation, attente bornée de `uiOrientation`.
5. `Displays.swift` (nouveau) : écrans, `displayinfo` (enveloppe CoreDevice), cible tactile tirée
   de `connectedServices`, charnière (évènement vendeur, connexion gardée ouverte), attente bornée
   de l'écran allumé.
6. `Screen.swift` : surface de l'écran courant, image tournée dans le dessin (flux, capture),
   message `screen` à chaque changement.
7. `Touch.swift` : conversion des points et `target`.
8. `Recorder` : toile fixée au départ, image tournée ou changée d'écran ajustée entière.
9. `main.swift` : opérations `rotate` et `posture`, `hello` avec `screen.rotation` et
   `screen.display`, `protocolVersion = 4`.

### Main (`src/main/simulator/`)

1. `native/protocol.ts` : `HELPER_PROTOCOL = 4`, message `screen`, opérations `rotate` et
   `posture`.
2. `native/native-driver.ts` (proche de 800 lignes : la partie écran/orientation part dans
   `native/native-display.ts`) : `rotate()`, `posture()`, suivi du message `screen`.
3. `driver.ts` : capacités facultatives `rotate?` et `posture?` ; `axe-driver.ts` n'en a pas.
4. `simulator-manager.ts` : invalider la taille d'écran en cache à chaque message `screen` ;
   refuser pendant un enregistrement ; publier dans l'état.
5. `src/shared/simulator.ts` : `SimulatorState.orientation` (rotation, l'app a-t-elle suivi),
   `SimulatorState.displays` (écran allumé, posture choisie) si l'appareil a une charnière,
   `canRotate`.
6. `simulator-tools.ts` : `ios_rotate`, `ios_posture`.
7. IPC (preload + gestionnaire) : `simulator.rotate`, `simulator.posture`.
8. `native/fake-helper.testing.ts` : rotation, refus de l'app, Duo à deux écrans.

### Panneau (après validation de la maquette)

- `SimulatorTab.tsx` et un nouveau `SimulatorOrientationControls.tsx` : contrôles validés sur
  maquette ; cadre de l'appareil couché en paysage ; i18n fr/en.

### Essais

- `swift test` ; tests unitaires du main (moteur, gestionnaire, outils) ; e2e de la suite
  simulateur en clair et en sombre, sous le verrou ; captures avant/après relues par un regard
  indépendant ; un essai réel final, sous le verrou, sur iPhone et Duo.

Aucune nouvelle dépendance.

## Journal

- **2026-12-09** (relecture tech lead) : 4 majeurs et des mineurs corrigés.
  - **Sens réel** (M4) : à gauche → `landscapeLeft`, interface à **270°** ; à droite →
    `landscapeRight`, 90°. Les deux fausses aides disaient l'inverse ; alignées, et le bouton
    d'accueil couché passe du bon côté (270° : à droite, le bas de l'appareil y va ; 90° : à
    gauche). Vérifié en réel sur un **iPhone SE (3e génération)**, iOS 27.2, avec Photos, Plans et
    Notes (l'écran d'accueil et Safari du SE restent en portrait).
  - **Une rotation ou une posture à la fois** (M2) : une autre demandée pendant ce temps est
    refusée (« déjà en cours »), jamais mise en file, dans le main et dans l'aide. L'état publie
    `turning` : le panneau grise rotation et posture, même quand c'est l'agent ou une autre
    conversation qui tourne ; la posture visée vient de cet état, plus d'un état local (m9).
    `rotate` et `posture` passent en `stalls: false` : une limite dépassée n'arrête plus l'aide.
  - **Lecture périmée** (M1) : une époque d'écran par appareil, avancée au début et à la fin d'une
    rotation ou d'une posture et à chaque écran changé de lui-même. Une lecture commencée avant et
    finie après ne garde ni références ni taille (« écran changé pendant la lecture, rappelez
    ios_describe ») ; la mesure de l'écran non plus.
  - **Courses** (M3) : pendant une rotation ou une posture, les touchers (`tap`, `swipe`, doigt du
    panneau) et le démarrage d'un enregistrement sont refusés, dans le main et dans l'aide (un seul
    verrou pour « en cours » et « enregistrement qui démarre ») ; une rotation est refusée tant
    qu'un doigt est posé (vérifié en réel : `touching`). L'aide vérifie le doigt sur la file des
    gestes, après les gestes déjà en file.
  - Mineurs : vue de l'écran relue et annoncée sous un seul verrou (m1) ; échecs de relecture des
    écrans et orientation illisible dits une fois au journal (m2) ; écran principal illisible au
    démarrage : « Écran allumé : inconnu », aucune posture cochée (m3) ; refus du main dits dans
    la langue de l'interface (`SIMULATOR_TURN_REFUSED:<raison>`), boutons grisés aussi pendant
    l'enregistrement d'une autre conversation (m5) ; après un repli automatique sur AXe, la raison
    dit que le natif n'a pas démarré (m6) ; commentaire de `testClockwiseCorners` corrigé (m10).
  - `simulator-manager.ts` gardé sous 800 lignes : vue du moteur et registre par défaut sortis dans
    `simulator-engines.ts`, garde et époque dans `SimulatorOrientation`. L'exception de taille de
    `SimulatorTab.tsx` (fonction pas encore découpée, fiche 089) grossit de quelques lignes
    (châssis couché, bouton d'accueil sur le côté) : découpage laissé à une fiche à part.
  - **À noter, non traité** : un `displayinfo` par capture sur un appareil à plusieurs écrans (coût
    à mesurer, m4) ; `screenChanged` ne prévient que les conversations dont l'appareil est
    mémorisé (m7) ; images perdues possibles en enregistrant en paysage, à mesurer (m8). Observé
    en réel : la toute première rotation juste après le démarrage d'un simulateur peut dépasser la
    limite de 3 s du service d'orientation (l'appareil tourne quand même) ; la suivante répond.

- **2026-12-09** (fin) : panneau selon la maquette validée (`SimulatorOrientationControls.tsx` :
  boutons de la pastille, posture en boutons segmentés, ligne « Écran allumé », bandeau
  d'information ; châssis couché ; `simulator:posture` rend l'écran allumé pour dire un échec).
  Écarts à la maquette : au clavier, les flèches déplacent le focus dans le groupe de postures et
  Espace ou Entrée choisit (un changement prend plusieurs secondes, jamais au simple passage) ;
  pendant le changement, une roue remplace l'icône du choix et la ligne dit « Changement
  d'écran… » ; le bandeau est une bande pleine largeur sous la barre, comme les autres du panneau.
  Relecture UI indépendante : flèches de rotation inversées par rapport à leur nom (défaut venu
  de la maquette, corrigé aussi dans la maquette) et anneau de focus atténué sur un bouton grisé
  (l'icône seule s'atténue désormais dans la pastille) corrigés. Le bandeau qui descend un peu le
  téléphone est accepté. Suite e2e `simulator-rotation` (iPhone, Duo, AXe ; clair et sombre),
  images d'essai dessinées pour l'occasion (`simulateur-paysage.jpg`, `simulateur-duo-*.jpg`).
  **Essai réel** sous le verrou, sur deux simulateurs déjà démarrés (iPhone 17 Pro et iPhone Duo,
  iOS 27, Xcode 27.2), par l'aide de la branche :
  - iPhone tourné à gauche (interface 270°, 874 × 402) : `describe` puis toucher par libellé
    « Onglets » de Safari, juste (vue des onglets ouverte, `settled` vrai en 176 ms ensuite) ;
  - **AXe 2.0.4** sur le même iPhone tourné : `axe tap --label Onglets` touche (780, 32), le bon
    point, et l'écran change ; son arbre est dans le repère de l'interface (874 × 402). Les
    touches d'AXe suivent donc un appareil tourné ; rien à dire dans le panneau ;
  - Duo fermé : toucher par libellé « Plus tard » sur l'écran extérieur, juste (`settled` vrai) ;
    Duo ouvert : « Nouvel onglet » sur l'écran intérieur, juste.
  Pas vérifiés à l'essai réel : une rotation faite dans Simulator.app (seulement par la fausse aide
  qui envoie `screen`), et une vidéo enregistrée pendant qu'une app tourne d'elle-même (le dessin
  ajusté avec bandes est couvert par le code, pas par un essai) ; ces deux critères restent ouverts.

- **2026-12-09** : maquette validée par Jérôme (par le tech lead) : **variante A**, boutons
  segmentés Fermé / Entrouvert / Ouvert sous la pastille, avec la ligne « Écran allumé ». Quand
  l'app refuse de tourner, le comportement maquetté est gardé : le téléphone reste debout et un
  bandeau d'information le dit.

- **2026-12-09** (suite) : aide en protocole 4 (rotation, posture, message `screen`) vérifiée en
  direct sur iPhone et Duo, et sous `sandbox-exec` (bac à sable inchangé). Écarts au plan :
  attentes bornées allongées (rotation 2,5 s puis repos de l'écran ; posture 20 s, `displayinfo`
  relu toutes les 250 ms faute de rappel), barrière nécessaire après l'évènement de la charnière,
  cible tactile 0 pour l'écran extérieur. Côté main : `rotate`/`posture` du moteur natif
  (`native-display.ts`), `SimulatorOrientation`, outils `ios_rotate` et `ios_posture`, canaux
  `simulator:rotate` et `simulator:posture`, état `canRotate`/`orientation`/`displays` ; testés
  contre la fausse aide (iPhone et Duo). La phrase « l'appareil est en paysage, l'app reste
  droite » de la maquette devient « l'app au premier plan n'a pas tourné » : l'aide sait si
  l'interface a tourné, pas pourquoi.

- **2026-12-09** : recherche faite sur deux simulateurs créés pour l'occasion. Rotation, lecture
  de l'orientation, écran allumé, charnière et cible tactile vérifiés à la main par une sonde
  hors du dépôt. Le bogue de l'écran noir du Duo a été trouvé. AXe n'a ni rotation ni posture.
  Fiche et ADR-0092 écrits ; la maquette des contrôles est à valider.
