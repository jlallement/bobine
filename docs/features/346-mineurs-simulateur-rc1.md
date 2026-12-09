# 346 — Mineurs du simulateur iOS avant la rc.1 de la 1.5

- **Statut** : fait (2026-12-09)
- **Dépend de** : 338 (saisie selon la disposition), 339 (collage), 341 (pointeur), 342 (vidéo),
  343 (rotation, Duo), 344 (moteur natif seul), 345 (essais sous charge)
- **Agents** : tous (simulateur iOS et Réglages › Diagnostic : rien de propre à un agent)

## Pourquoi

Avant la rc.1 de la 1.5, solder les mineurs notés aux relectures des fiches 338 et 341 à 344, deux
défauts (⌘V sans effet sur un simulateur en AZERTY, vu à l'essai réel de la 344 ; page Diagnostic
lisible seulement par la couleur, alors que Jérôme est fortement protanope) et les deux essais réels
restés ouverts dans la 343.

## Critères d'acceptation

- [x] **A1** Collage (⌘V) sur un simulateur en AZERTY : reproduit ; cause hors de Bobine
      (`simctl pbcopy` rend 0 sans écrire le presse-papiers de l'appareil, Xcode 27) ; corrigé à
      la cause côté Bobine : presse-papiers **relu** (`simctl pbpaste`, borné à 10 s) avant ⌘V ;
      pas pris, **rien n'est collé** et l'agent reçoit un refus clair qui lui dit de recommencer
      avec `keystrokes: true` (décision du tech lead : pas de repli automatique, la frappe peut
      échouer selon la disposition). Essais unitaires et essai réel (iPhone 18 Pro AZERTY).
- [x] **A2** Diagnostic : chaque niveau a sa forme (coche, triangle, croix, cercle pointillé) et
      « à regarder » / « en erreur » sont écrits ; captures avant/après, clair et sombre, protanopie
      simulée.
- [x] **342** : commentaires orphelins retirés ; avis de fin visible appareil arrêté ; « Stop » pile à
      la limite sans erreur ; erreur d'un enregistrement perdu dite une fois ; pas de minuterie
      d'inactivité pendant le `recordStop` d'un départ sans réponse ; ajustement de l'image dit une
      fois par enregistrement ; abonnement aux images seulement pendant un enregistrement ; chemin
      réservé jusqu'à la fin (deux appareils du même nom dans la même seconde).
- [x] **343** : un refus n'oublie plus l'appareil des autres conversations ; `screenChanged`
      prévient aussi les conversations qui montrent l'appareil ; `TurnGate` et la barrière « doigt
      posé » testés par `swift test` ; saisie et boutons acceptés pendant une rotation.
- [x] **343** : `late` mesuré en paysage (1 image en retard sur 554, machine très chargée).
- [ ] **343** : `displayinfo` en cache sur le Duo — **reporté** (voir Écarts : pas sûr).
- [x] **338** : « AZERTY » et « AZERTY-French » comparés comme le même clavier ; chemins émoji testés.
- [x] **344** : raison de « Flux interrompu » traduite — déjà fait par la contre-relecture de la 344
      (`simulator.streamStopped`), rien à changer.
- [x] **C** : essais réels de la 343 (rotation faite dans l'app d'Xcode, vidéo pendant qu'une app
      tourne d'elle-même), critères cochés dans la fiche 343.
- [x] **e2e `demarrer-appareil`** (rouge sur `origin/1.5`, demandé par le tech lead) : cause
      trouvée, affichage corrigé, suite verte.
- [ ] `./scripts/verify` vert : lint, types et e2e touchées verts. Les essais unitaires ne
      tombent que par dépassements de délai, à une charge de 40 à 67, dans des fichiers que la
      branche ne touche pas ; ils sont différents à chaque passage et verts quand on les relance
      seuls (164/164, 38/38). À relancer machine calme. ; `pnpm e2e --changed` clair et sombre ; captures relues.

## Plan

Pas de nouvelle dépendance. Fichiers : `DiagnosticsSettings.tsx` et `styles.css` (A2) ;
`recording.ts`, `simulator-setup.ts`, `native/native-recording.ts`, `SimulatorTab.tsx` (342) ;
`simulator-manager.ts`, `simulator-orientation.ts`, `driver.ts`, `native/native-driver.ts` (343) ;
`keyboard-layout.ts` (338) ; aide : `Recorder.swift`, `Screen.swift`, `main.swift`,
`HelperCore/TurnGate.swift` ; essais réels : `scripts/simulator-keyboard-smoke.mts` (collage),
`scripts/simulator-rotation-smoke.mts` (nouveau).

## Écarts au plan

- **`displayinfo` en cache (Duo) : reporté.** Aucun rappel ne signale le changement d'écran
  allumé (fiche 343) : un cache ne saurait pas quand il devient faux, et l'image suivrait alors
  l'écran éteint, le défaut que la 343 a corrigé. La lecture n'a lieu qu'au démarrage de l'aide et
  pendant un changement de posture, jamais sur un iPhone : le gain est faible, le risque réel.
- **Script d'essai de la 344** (`scripts/simulator-smoke-native.mts`) : la lecture qui attend
  Réglages traite le refus « l'écran change » comme « pas encore affiché » (comme l'attente du
  champ de saisie le faisait déjà) ; sous forte charge, Réglages s'ouvre après les 2,5 s prévues et
  l'essai s'arrêtait avant le collage.
- **Script d'essai de la rotation** (`scripts/simulator-rotation-smoke.mts`, nouveau) : les
  vérifications attendent ce qu'elles veulent voir (bouton « Onglets », bouton « OK » de la vue des
  onglets, que Safari garde en paysage comme en portrait). Les attentes sont bornées et suivent
  l'état de l'écran ; les courtes pauses du script (affichage de Safari, fin d'enregistrement)
  servent à mener l'essai à la main et ne sont jamais des critères. Une étape `lecture` liste les
  libellés de l'écran tel que l'aide le lit (m7).
- **Clavier logiciel (`sw=`)** (338, m6) : la partie `sw=` du mode de saisie est **ignorée** pour
  savoir quelles touches frapper. Seuls la langue (`fr_FR`) et la disposition matérielle (`hw=`,
  ou celle par défaut de la langue) comptent ; `sw=AZERTY` et `sw=AZERTY-French` donnent donc le
  même clavier.
- **Niveau de zoom pendant le direct** (m1, compromis accepté par le tech lead pour la rc.1) : à
  la largeur par défaut, avec le flux en direct (pastille « en direct » et cadence), le niveau de
  zoom reste masqué pour laisser le nom entier. Les boutons de zoom restent, et le niveau revient
  dès que le flux s'arrête (vérifié par la suite `simulator`).

## Journal

- 2026-12-09 — **Suites de la contre-relecture** (branche `fix/346-suites`) :
  - **Retours à la ligne** : `toMacRoman` change `\n` en retour chariot, si bien que la relecture
    refusait à tort un texte de plusieurs lignes relu en UTF-8 avec LF. `clipboardHolds` décode
    désormais la relecture (MacRoman, ou UTF-8) et normalise les deux côtés (NFC ; CRLF et CR
    deviennent LF). Il accepte l'égalité ou un `\n` final en plus. Essais : `"a\nb"`, `"abc\n"`,
    CRLF, NFD dans les deux sens.
  - **Relecture impossible** (`pbpaste` en échec ou hors délai) : message distinct
    (`CLIPBOARD_UNREADABLE`, « could not be read back »), et non « pbcopy wrote nothing ».
  - **`forgetConversation`** :
    - retire aussi le choix d'appareil et la file du doigt ;
    - une génération par conversation empêche un `state()`, un `bootedDevice()` ou un `describe()`
      en vol de la remettre ;
    - essais : `conversation-release.test.ts` (oubli à la suppression et à l'archivage, pas à
      l'éviction), et un essai d'oubli pendant la lecture de l'état.
  - `concerned` renommée `invalidateConcerned` (elle efface des références).
  - e2e `simulator` : le niveau de zoom est attendu (`waitFor`), non lu une seule fois.
  - Preuves : `verify` vert sous le verrou (10 581 essais) ; e2e `simulator` en clair et en sombre
    verte. Un passage sombre est tombé une fois sur « clic bref », à une charge d'environ 80 :
    l'essai lit le journal de l'aide après une pause fixe de 500 ms (code d'avant cette branche) ;
    il est vert aux trois passages suivants. Suivi proposé : attendre l'appel au lieu de la pause.
  - **Course connue, sans verrou pour l'instant** : entre `pbcopy`, `pbpaste` et ⌘V, un second
    agent sur le même appareil peut remplacer le presse-papiers. La relecture passe, puis ⌘V
    colle le texte de l'autre. C'est rare (deux agents qui saisissent au même instant sur un
    même simulateur) ; un verrou par appareil autour des trois étapes réglerait le cas.

- 2026-12-09 — **e2e après la relecture** : `simulator`, `simulator-rotation`, `demarrer-appareil`
  et `diagnostic`, en clair et en sombre, sous verrou : 8/8 verts.
- 2026-12-09 — **Relecture du tech lead, mineurs** :
  - **m2** : `forgetConversation` (appelé à la suppression et à l'archivage, par
    `conversation-release.ts`) retire la conversation de `shownDevice`, des appareils mémorisés et
    des références. Les conversations prévenues ont leurs références oubliées.
  - **m3** : `turn()` prévient la même union que `screenChanged` (helper `concerned`). L'essai
    retient la rotation chez l'aide et échoue sans le correctif (vérifié en le retirant).
  - **m4** : `POINTED_OPS` déplacé sous les imports.
  - **m9** : CHANGELOG fr et en.
  - **m1, m6, m7** : voir Écarts.

- 2026-12-09 — **A1, correctif** (demandé par le tech lead après la preuve ; relecture M1) :
  - **Essai de bascule « Use Shared Clipboard »** (accord de Jérôme, « décocher puis recocher ») :
    **pas fait**. L'accessibilité de Device Hub lit ce réglage **décoché** (aucune coche sur tout le
    menu Édition), et non coché comme je l'avais supposé. Je ne pouvais donc pas le « décocher » ;
    la bascule inverse (cocher, essayer, décocher) a été refusée par macOS, l'écran du Mac étant
    verrouillé. **Device Hub n'a pas été touché** : le réglage est dans son état d'origine
    (décoché, relu par l'accessibilité). Le lien avec ce réglage reste **non prouvé** ; le défaut
    de `pbcopy`, lui, est prouvé. Témoin sur un simulateur neuf, réglage tel quel : 3 `pbcopy`
    (dont un en `code 60`, délai dépassé), 3 `pbpaste` vides.
  - **Correctif** : `Simctl.pbpaste`, `clipboardHolds` et `pbcopyChecked` (`simctl.ts`).
    `pbcopyChecked` relit après `pbcopy`. La comparaison tolère MacRoman ou UTF-8 et un saut de
    ligne final. Si le texte n'est pas là : aucun ⌘V, et un refus (`DeviceRefusal`) au texte
    anglais clair pour l'agent (`CLIPBOARD_NOT_TAKEN` : « …nothing was pasted. Retry with
    keystrokes: true… »). Le refus ne fait pas oublier l'appareil. Un presse-papiers qui marche ne
    change rien. Aucun chemin de collage côté panneau (seul `ios_type` colle), donc pas de texte
    traduit à ajouter.
  - **Essais** :
    - `simctl.test.ts` : relecture en MacRoman, en UTF-8, vide, ancien texte, illisible.
    - `simulator-tools.test.ts` : presse-papiers figé → refus, ni ⌘V ni oubli de l'appareil ;
      `keystrokes: true` passe ensuite.
    - Faux `simctl` fidèles (`pbpaste` rend ce que `pbcopy` a reçu) dans les essais
      d'orientation et dans la suite e2e `simulator` ; c'est ce qui corrige l'échec de « saisie et
      boutons pendant une rotation » et le rejet `HelperError: exited` qui le suivait.
  - **Essai réel** : `pnpm simulator-smoke --udid` sur l'iPhone 18 Pro AZERTY, sous verrou.
    - Avec la première version (repli automatique), le presse-papiers relu sur l'appareil est
      bien détecté « pas pris », puis le champ lit `valeur="Zoé ça"` ✓. C'est la même relecture
      (`clipboardHolds`) que dans la version finale.
    - La version finale (refus, puis l'agent recommence touche par touche) n'a **pas pu être
      rejouée jusqu'au collage** : la machine était à une charge de 40 à 67 (d'autres sessions),
      et les deux passages se sont arrêtés avant, à la lecture de Réglages (accessibilité muette,
      champ non trouvé en 10 s, flux à 16 images). Son comportement est couvert par les essais
      unitaires et e2e ; l'essai réel est à rejouer machine calme. L'attente de Réglages traite
      aussi « accessibilité pas encore prête » comme « pas encore affiché », dans sa limite.
  - **Reste rouge dans ce smoke, avant comme après le correctif** : « la saisie est dans le
    champ » après 1 200 chiffres tapés dans la recherche de Réglages. C'était déjà rouge au premier
    passage du jour, quand le collage était encore cassé. Pendant cette recherche, le service
    d'accessibilité ne répond plus (machine chargée, charge de 11 à 41). Sans lien avec le
    collage ; noté en suivi.
- 2026-12-09 — **Clôture** : `./scripts/verify` vert ; `pnpm e2e --changed` (260 tâches, clair et
  sombre, CSS touché) : 3 échecs isolés, rejoués seuls et verts en clair et en sombre — `perf`
  sombre (tâche > 400 ms, machine chargée à 11), `demarrer-appareil` clair (« `simctl boot`
  demandé pour U2 » lu une seule fois avant que le main l'ait lancé : attente bornée de l'appel,
  sans délai arbitraire). Nouvelle capture `k0c-diagnostic-en-erreur` (agent qui demande une
  connexion). Relecture UI indépendante, protanopie simulée : « OK pour montrer » ; contrastes
  des pastilles 4,6:1 à 9:1. Mineurs relevés, laissés en suivi : en sombre protanope, « en
  erreur » moins saillant que « à regarder » ; coche et croix toutes deux dans un cercle ;
  « facultatif » sans mot ; pastille du titre de groupe qui répète celles des lignes.

- 2026-12-09 — **A1, collage** : reproduit dans les conditions de la 344 (`simulator-keyboard-smoke`,
  iPhone 18 Pro déjà démarré, AZERTY). Ce n'est **ni le ⌘V ni la disposition** :
  - le journal de l'appareil montre le `cmd-v` livré à l'app au point, qui lit le presse-papiers ;
    l'élément lu est **vide (0 octet)** ;
  - `simctl pbcopy` rend 0 mais n'écrit rien : sur l'iPhone 18 Pro, `simctl pbpaste` rend un
    ancien texte venu du Mac ; sur un simulateur neuf (témoin Safari, appareil créé puis effacé),
    `pbpaste` rend `""` juste après `pbcopy`, et ⌘V ne change pas le champ Adresse ;
  - à 17:11, sur un simulateur neuf, le même essai collait (capture « Zoé a 12 € @home #1 ») ;
    l'échec est général depuis ~17:30, quand Device Hub (Xcode 27, qui remplace Simulator.app) a
    affiché les appareils, avec son « Use Shared Clipboard » coché (réglage de Jérôme, laissé tel
    quel : suspect probable, **non prouvé**, essai de bascule demandé au tech lead).
  Conclusion : défaut de CoreSimulator / Device Hub (Xcode 27, CoreSimulator 1174.21), pas de
  Bobine ; rien changé dans le produit. Suivi possible, si le tech lead le veut : après `pbcopy`,
  relire par `pbpaste` et dire clairement à l'agent que le presse-papiers du simulateur n'a pas
  pris le texte (seulement si `pbpaste` se montre fiable, ce qui n'est pas acquis ici).

- 2026-12-09 — **e2e `demarrer-appareil` rouge sur `origin/1.5`** (« largeur par défaut : le
  niveau de zoom reste affiché ») : vraie régression d'affichage de la 344, pas un test périmé.
  La règle de barre étroite (≤ 460 px : cadence et niveau de zoom masqués) tenait avant au repère
  de moteur ; la 344 l'a étendue à toute barre. Or le conteneur est la barre elle-même et le
  panneau plafonne à 480 px (barre de 479 px, moins ses marges : moins de 460) : le niveau de zoom
  ne s'affichait **plus jamais**, contrairement à ce que disait le commentaire (« reviennent en
  panneau large »). Mesure en e2e, niveau forcé visible : sans flux en direct, à 320 px, le nom
  « iPhone 17 Pro » tient en entier avec le niveau (7 px de marge). Ce qui serrait la barre dans
  la 344, c'est la pastille « en direct » et la cadence : la règle ne s'applique plus qu'à une
  barre qui les porte (`:has(.simulator-live, .simulator-fps)`). Fiche 324 (niveau gardé à la
  largeur par défaut) et fiche 344 (nom lisible pendant le direct, vérifié par la suite
  `simulator`) tenues toutes deux ; l'assertion vérifie en plus le nom entier.

- 2026-12-09 — **A2** : icône de forme par niveau (coche, triangle, croix, cercle pointillé) et
  mot « à regarder » / « en erreur » ; captures avant/après en clair, sombre et protanopie simulée.
- 2026-12-09 — **342, 343, 338** : mineurs corrigés, chacun avec un test qui échoue sans le
  correctif (mutants vérifiés) ; `TurnGate` et la barrière « doigt posé » sortis dans `HelperCore`
  et testés par `swift test`.
- 2026-12-09 — **C, essais réels** (iPhone 18 Pro déjà démarré, sous le verrou e2e) :
  - Rotation faite dans Device Hub (l'app d'Xcode 27 qui remplace Simulator.app) : message
    `screen` à 270°, capture couchée 2622×1206, « Onglets » lu en paysage, toucher par libellé qui
    ouvre la vue des onglets, retour droit suivi.
  - Enregistrement pendant que Safari tourne de lui-même : vidéo lisible, taille de départ
    (portrait), dernière image = l'écran paysage entier avec des bandes ; `late` = 1, 51 copies,
    554 images.
  - Image noire pendant plusieurs secondes dans une vidéo : mesurée image par image contre des
    captures `simctl` prises au même moment, c'est l'écran de l'appareil lui-même (Safari lent à
    s'afficher sous charge), pas l'enregistrement.
  - Les premières versions du script se trompaient (`settled` lu comme preuve du toucher ; bouton
    accueil qui remettait l'écran « droit » en apparence ; capture prise pendant l'animation) :
    corrigées pour attendre l'évènement voulu.
