# 336 — Simulateur iOS plus rapide

- **Statut** : fait (en relecture)
- **Dépend de** : 008, 009, 044 (simulateur, flux), 138/195 (registre des processus), 324 (démarrage
  depuis le panneau) ; expérience `docs/experiences/axe-serve.md` (branche locale
  `experiment/axe-serve`, non fusionnée) ; la fiche 337 (moteur natif) se branche sur le contrat posé ici.
- **Agents** : les deux (outils de l'app `ios_*` et panneau ; rien de propre à un agent)

## Pourquoi

Piloter le simulateur iOS dans Bobine est lent, pour l'utilisateur comme pour l'agent. L'expérience
du 2026-12-07 l'a mesuré : un `xcrun simctl list` (≈ 80 ms) avant **chaque** geste ; un glisser du
panneau rejoué seulement au relâchement (≈ 1,5 s d'attente après le geste) ; une capture
`simctl io screenshot` à 473 ms, contre 63 ms pour un outil qui garde un flux d'écran ouvert. On reste
en AXe 2.0.4 (MIT ; AXe ≥ 2.1 est GPL, exclu), et l'on prépare un second moteur, natif, en bêta
(fiche 337).

## Critères d'acceptation

- [x] Un contrat `SimulatorDriver` (`src/main/simulator/driver.ts`) couvre tout ce que
      `SimulatorManager` demandait à AXe : vérification, lecture d'écran, toucher, appui long,
      toucher par libellé, balayage, doigt en direct (appui, déplacement, relâchement), saisie
      touche par touche, collage, boutons, flux vidéo, capture facultative, oubli d'un appareil,
      arrêt. AXe est derrière ce contrat ; un faux moteur le teste.
- [x] Un registre de moteurs ; réglage « Moteur du simulateur iOS » (Réglages › Général › Mac) :
      AXe par défaut, « Natif (bêta) » grisé avec sa raison tant qu'il n'est pas disponible. Textes
      fr et en ; aucune spécificité d'agent.
- [x] Plus de `simctl list` avant chaque geste : l'appareil démarré de la conversation est gardé,
      oublié à l'arrêt, au démarrage, au changement d'appareil, à l'échec d'un geste, et relu par
      l'état de l'onglet.
- [x] Doigt en direct dans le panneau (AXe 2.0.4, `--input-mode selected`) : la liste suit la
      souris ; appui long possible ; le `hid-broker` lancé par AXe est dans le registre des
      processus (arrêt par groupe) ; pose du doigt réduite ou expliquée.
- [x] `ios_screenshot` et la mesure de l'écran lisent l'image du flux d'écran déjà ouvert quand il
      est frais (image arrivée après le dernier geste) ; sinon `simctl io screenshot`. Résolution
      dite à l'agent si elle diffère ; gain mesuré.
- [x] Essais : unitaires (faux AXe, faux flux, faux moteur), e2e `simulator` et suites touchées
      (clair et sombre), `pnpm simulator-smoke` réel ; banc avant/après (médiane et p90 : toucher,
      glisser, capture) écrit ici.
- [x] Captures avant/après de la ligne de Réglages, clair et sombre.

## Plan

### Choix de la place du réglage

Réglages › Général › **Mac** : le simulateur iOS n'existe que sur macOS, et ce groupe tient déjà
les réglages propres à la machine (rester éveillé, raccourci global, éditeur, commande `bobine`).
Le moteur vaut pour le panneau **et** pour les outils `ios_*` de l'agent : ce n'est donc ni un
réglage de conversation ni une carte de Serveurs MCP › Bobine (qui ne parle que des outils donnés
aux agents). La ligne n'apparaît que si la plateforme a le simulateur (`platform.simulator`).

### Contrat (incrément 1, commité tôt pour la fiche 337)

- `src/shared/simulator.ts` : `SIMULATOR_DRIVERS = ['axe', 'native']`, `SimulatorDriverId`,
  `SimulatorDriverInfo` (`available`, `reason`), champ `driver` dans `SimulatorState`.
- `src/main/simulator/driver.ts` : `SimulatorDriver`, `DriverCheck`, `UiElement`, `HardwareButton`,
  `VideoSink`/`VideoHandle`/`VideoOptions`, et le contrat écrit (ce qui est attendu de chaque méthode,
  erreurs, fils d'exécution). `src/main/simulator/drivers.ts` : registre (`register`, `list`,
  `resolve` avec repli sur AXe).
- `src/main/simulator/axe-driver.ts` : `AxeDriver` (commandes d'`axe.ts`, flux vidéo BGRA/MJPEG
  sorti de `simulator-manager.ts`).
- `simulator-manager.ts` ne parle plus qu'au contrat ; choix du moteur lu à chaque usage
  (`driverChoice`), changement de moteur = flux et contact arrêtés.
- Faux moteur (`fake-driver.ts`, essais) ; essais du contrat communs (`driver-contract.ts`) que la
  fiche 337 rejouera contre son moteur.
- Préférence `simulatorDriver` (défaut `axe`), canal `simulator:drivers`, ligne de Réglages, i18n.

### Incrément 2 : appareil mémorisé

`SimulatorManager.bootedDevice` garde l'appareil démarré par conversation (sans délai fixe court) ;
oublié par `select`, `forget(udid)` (arrêt et démarrage, `simulator-boot.ts`), par l'état relu
(appareil non démarré ou changé), par l'échec d'un geste (relecture : si l'appareil n'est plus
démarré, le message « démarrer d'abord » remplace l'erreur d'AXe ; jamais de geste rejoué), et
au plus 60 s.

### Incrément 3 : doigt en direct

- `AxeDriver.touchDown/Move/Up` : `axe --output json displays` (écran actif, gardé par appareil),
  puis `touch --down/--up --input-mode selected --screen-id --screen-uuid [--contact-token]`.
  Déplacements fondus (dernier point gardé), contact relevé seul après 10 s sans nouvelles, appui
  raté = déplacements et relâchement ignorés. Repris de `LiveTouch` de l'expérience, réécrit.
- Commandes en mode `selected` lancées dans leur propre groupe et notées au registre
  (`trackChild`) : le `hid-broker` qu'AXe lance y reste (à vérifier sur un vrai AXe ; sinon, noté
  par son pid et son groupe lus par `ps`).
- Canal `simulator:touch` (IPC typé, preload, garde lecture seule) ; `LiveGesture` dans
  `screen-gestures.ts` : doigt posé au-delà de 6 px ou après 0,5 s tenu (appui long) ; clic bref =
  toucher ordinaire. Pose du doigt : pré-lecture de `displays` dès l'appui de la souris, mesurée.

### Incrément 4 : capture depuis le flux

Le flux garde sa dernière image et son heure (`at`). `SimulatorManager.screenshot` : si un flux de
l'appareil tourne et que sa dernière image est arrivée après le dernier geste (horodatage
monotone) et a moins de 1 s, elle est servie ; sinon on attend la prochaine image du flux au plus
300 ms, puis repli sur `simctl io screenshot`. Le flux est à l'échelle `streamGeometry` (BGRA) ou
0,5 (MJPEG) : la taille rendue à l'agent est en points × `scale` comme avant ; si l'image du flux
est plus petite que demandé, le résultat le dit (`source: 'stream'`, taille réelle).

### Fichiers

`src/shared/simulator.ts`, `src/shared/preferences.ts`, `src/shared/ipc.ts`,
`src/preload/api.ts`, `src/main/read-only-guard.ts`, `src/main/device-ipc.ts`,
`src/main/settings*.ts`, `src/main/simulator/{driver,drivers,axe-driver,fake-driver,axe,
simulator-manager,simulator-setup,simulator-boot,simulator-tools}.ts`, `src/main/index.ts`,
`src/renderer/src/screen-gestures.ts`, `SimulatorTab.tsx`, `GeneralSettings.tsx`,
`settings-search.ts`, locales fr/en, e2e `simulator`, `docs/architecture.md`, CHANGELOG.

Aucune nouvelle dépendance.

## Ce qui a été fait

- **Contrat** (`driver.ts`, commit `ef35c556`, sur lequel la fiche 337 se branche) : `SimulatorDriver`
  et ses règles écrites (étapes du doigt dans l'ordre, déplacements fondus, appui raté = suite
  ignorée, `forget` sans rien arrêter, `dispose` qui laisse le moteur réutilisable).
  `drivers.ts` : registre, repli sur AXe, chaque moteur créé une fois. `axe-driver.ts` : AXe
  derrière le contrat, flux BGRA/MJPEG sorti du gestionnaire. `fake-driver.ts` et
  `driver-contract.testing.ts` (`driverContractSuite`) : essais communs que la 337 rejouera contre
  son moteur. `simulatorDrivers()` (`simulator-setup.ts`) accepte des moteurs en plus
  (`extraDrivers`) : c'est là que la 337 inscrit le moteur natif.
- **Réglage** : préférence `simulatorDriver` (défaut `axe`), canaux `simulator:drivers` et
  `simulator:touch`, `SimulatorDriverRow` dans Réglages › Général › Mac (Mac seulement, moteur
  indisponible grisé, sa raison lue avec la phrase de la ligne), recherche des Réglages, fr et en.
  Changer de moteur arrête le flux et ce que l'ancien moteur a lancé.
- **Appareil mémorisé** : `SimulatorManager` garde l'appareil démarré par conversation ; oublié au
  choix d'un autre appareil, à l'arrêt et au démarrage (`Simctl` prévient avant et après), à l'échec
  d'un geste (la liste relue décide du message, aucun geste rejoué), quand l'état relu le dit, et au
  plus 60 s. Une lecture de liste commencée avant un oubli ne remet pas l'appareil en mémoire
  (compteur d'oublis).
- **Doigt en direct** (`axe-live.ts`) : `AxeLiveTouch` (écran actif lu une fois par `axe displays`,
  lu d'avance à l'ouverture de l'onglet ; relevé seul au dernier point après 10 s sans nouvelles) ;
  `HidBrokers` retrouve par `ps` le `hid-broker` qu'AXe détache (son propre groupe, adopté par
  `launchd`), le note au registre des processus (`noteDetached`) et ne l'arrête que **par groupe**,
  après avoir revérifié commande et heure de départ (`orphanGroups`, `terminateGroup`) : à la sortie
  de l'app, au changement de moteur, et au lancement suivant s'il a survécu à un plantage. L'oubli
  d'un appareil le garde (le relancer coûte ≈ 2 s). Côté panneau, `LiveGesture`
  (`screen-gestures.ts`) : le doigt se pose après 6 px de mouvement ou 300 ms tenu (appui long) ; un
  clic bref reste un toucher ordinaire.
- **Capture depuis le flux** (`stream-capture.ts`) : `FrameKeeper` garde la dernière image du flux
  ouvert et son heure (horloge monotone). Une image n'est servie que si elle est arrivée au moins
  60 ms après la fin du dernier geste et a moins de 1 s ; sinon, sur un flux rapide (une image
  toutes les ≤ 100 ms, c'est le cas du BGRA à ≈ 30 images/s même immobile), on attend la suivante
  au plus 300 ms ; sinon `simctl io screenshot`. Le MJPEG de secours (2 à 6 images/s, trous jusqu'à
  0,76 s) retombe donc presque toujours sur `simctl` : jamais d'image périmée. La taille rendue à
  l'agent ne change pas (points × échelle) : une image du flux plus petite que demandé n'est jamais
  agrandie, la capture ordinaire la remplace. `screenshot()` rend sa source (`stream`, `driver`,
  `simctl`), lue par les essais et le banc.

### Pose du doigt : expliquée et réduite

AXe 2.0.4 n'a pas de mode persistant : chaque étape est un processus `axe`, et l'appui crée un
contact HID. Mesuré sur un vrai simulateur : premier appui à froid ≈ 2,4 s (AXe lance alors le
`hid-broker`), puis ≈ 250 ms en ligne de commande, chaque déplacement 30 à 44 ms. Côté Bobine,
l'écran actif est lu d'avance et le broker gardé entre deux appareils oubliés : la pose mesurée
depuis le main tombe à **110 ms** (médiane). Dans le panneau, le doigt n'est posé qu'après 6 px ou
300 ms tenu, pour qu'un clic reste un toucher : c'est ce délai, voulu, qui fait l'appui long. Au-delà,
il faudrait un moteur qui garde la connexion (fiche 337).

### Banc (2026-12-08)

Vrai simulateur dédié (iPhone 17 Pro, iOS 27.2, Réglages ouverts), vrai AXe 2.0.4, chemin réel du
main (`SimulatorManager`), 20 répétitions, médiane / p90 en ms. Avant = `origin/1.5`, même machine.
Redimensionnement de l'image exclu des deux côtés (≈ 5–8 ms).

| Mesure | Avant | Après |
|---|---|---|
| Toucher | 251 / 255 | **123 / 136** |
| Glisser 1 s rejoué (fin après relâchement) | 1291 / 1326 | 1162 / 1172 (même chemin, gardé pour l'agent) |
| Doigt en direct : doigt posé | — | **110 / 119** |
| Doigt en direct : fin après relâchement | — (≈ 1,3 s au relâchement) | **85 / 94** |
| Capture après un toucher | 545 / 552 (simctl × 20) | **77 / 81** (flux × 20) |

## Vérifications (2026-12-08)

- `./scripts/verify` vert (après la relecture aussi).
- E2e `pnpm e2e --changed --base origin/1.5 --themes both` (258 tâches, suite complète : fichiers
  partagés touchés) : 256 vertes, `git` clair et sombre rouges sur un seuil de temps (fiche 327,
  « Tout cocher »), `verify` tournant en même temps ; rejouées seules avec `settings` et `simulator`
  après le dernier commit de code : 6/6 vertes.
- Captures avant (`origin/1.5`) / après de la ligne, clair et sombre : capture e2e
  `336-reglages-mac` (suite `settings`, groupe Mac de Général).
- `pnpm simulator-smoke` réel : **rouge, à l'identique sur `origin/1.5`** — sur un simulateur tout
  juste créé (iOS 27.2), la première lecture d'écran échoue (« Timed out creating the simulator
  remote automation session »), et une fois `simctl launch` de Réglages juste après le démarrage.
  Rien de la fiche n'est en cause (même échec depuis l'arbre d'`origin/1.5`). Les chemins réels
  de la fiche ont été éprouvés à part, sur le simulateur dédié déjà démarré, avec le vrai AXe :
  lecture, toucher, doigt en direct (broker noté au registre puis arrêté par groupe), flux et
  capture — c'est le banc ci-dessus.

## Relecture indépendante (2026-12-08)

Quatre majeurs corrigés, chacun avec un essai écrit d'abord et vu rouge :

1. **Doigt coincé quand un geste de l'agent échoue** : un geste raté n'oublie plus que l'appareil
   mémorisé (`unremember`) ; l'oubli complet (`forget`, démarrage et arrêt) relève d'abord le doigt
   posé au dernier point, puis oublie l'écran. Le contrat le dit et `driverContractSuite` le vérifie
   (à respecter par le moteur natif de la 337).
2. **Ordre appui / déplacement / relâchement** : `SimulatorManager.touch` remet les étapes au moteur
   dans l'ordre d'arrivée, par conversation, même quand l'appareil doit être relu (seule la remise
   est en file : les déplacements n'attendent pas la fin de l'appui).
3. **`hid-broker` relancé par AXe** : cherché par `ps` à chaque appui réussi ; un broker d'un autre
   pid ou d'une autre heure de départ remplace l'ancien au registre (l'ancien en est retiré).
4. **Capture du flux après `ios_launch`, `ios_open_url` ou une installation** : ces actions passent
   par `screenAction`, qui les note comme un geste ; la capture ne sert plus l'image d'avant. (Le
   collage `pbcopy` + ⌘V était déjà un geste.)

Mineurs : démarrage réel (`SimulatorBoot`, panneau et `ios_boot`) qui oublie l'appareil avant et
après `simctl boot` ; minuteur de l'appui long annulé au démontage de l'écran (doigt posé relevé) ;
`ios_screenshot` et `ios_launch` sur un appareil mémorisé mais arrêté ailleurs disent « Call
ios_boot first » ; raison `notMac` retirée (la ligne n'existe que sur Mac) ; disponibilité d'un
moteur gardée 10 s pour les gestes (relue à chaque affichage des Réglages) ; e2e du glisser qui
vérifie l'ordre `down move… up`.

## Écarts au plan

- Les commandes du doigt ne sont pas lancées dans leur propre groupe (`trackChild`) : le
  `hid-broker` se détache de toute façon (pgid = son pid, parent `launchd`) ; il est donc retrouvé
  par `ps` et noté tel quel, comme le plan le prévoyait en repli.
- Appui long à 300 ms tenu (plan : 0,5 s), pour que la pose suive mieux la main.
- Capture : rien à dire à l'agent sur la résolution, puisqu'une image du flux plus petite que
  demandé n'est jamais servie (repli sur la capture ordinaire) ; mesuré, le flux BGRA est à la
  taille demandée et sert toujours.

## Pas fait

- Moteur natif : fiche 337 (la ligne « Natif (bêta) » reste grisée, « pas encore disponible »).
- Le glisser des outils de l'agent (`ios_swipe`) reste rejoué par `axe swipe` : seul le panneau a
  le doigt en direct.
- Capture de l'onglet avec « Lecture de l'écran : AXe » (`accessibilityBy`) : **reportée à la
  fiche 337**, prise avec le moteur natif qui le déclare (décision du tech lead : pas de point
  d'accroche de test pour un faux moteur dans l'app). Couvert ici par des essais unitaires
  (présent, absent).

## Journal

- 2026-12-08 : fiche et plan ; contrat, registre et moteur AXe (`ef35c556`) ; réglage
  (`0823bd18`) ; appareil mémorisé (`f844800a`) ; doigt en direct (`faa2e8b3`) ; capture depuis le
  flux (`7ca97ad9`) ; e2e `simulator` étendue (toucher bref, glisser en direct, appui long) ; banc.
  Index (`0f021c77`). À la demande de la 337 (`9385680b`) : raison `needsXcode27` (« nécessite
  Xcode 27 ») et champ facultatif `accessibilityBy` du contrat, repris dans l'état et montré dans
  l'onglet (« Lecture de l'écran : AXe ») seulement s'il est présent ; texte `notMac` ajouté aux
  textes propres au Mac (`verify` rouge depuis `0823bd18`).
  Relecture indépendante : quatre majeurs et six mineurs corrigés (voir plus haut).
  Après la relecture (`5056ce3e`) : `verify` vert ; e2e `--changed --base origin/1.5 --themes both`
  257/258 (`perf` sombre rouge sur « aucune tâche > 400 ms » sous 5 suites en parallèle), `perf`
  rejouée seule : 2/2 vertes.
