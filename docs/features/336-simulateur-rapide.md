# 336 — Simulateur iOS plus rapide

- **Statut** : en cours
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

- [ ] Un contrat `SimulatorDriver` (`src/main/simulator/driver.ts`) couvre tout ce que
      `SimulatorManager` demandait à AXe : vérification, lecture d'écran, toucher, appui long,
      toucher par libellé, balayage, doigt en direct (appui, déplacement, relâchement), saisie
      touche par touche, collage, boutons, flux vidéo, capture facultative, oubli d'un appareil,
      arrêt. AXe est derrière ce contrat ; un faux moteur le teste.
- [ ] Un registre de moteurs ; réglage « Moteur du simulateur iOS » (Réglages › Général › Mac) :
      AXe par défaut, « Natif (bêta) » grisé avec sa raison tant qu'il n'est pas disponible. Textes
      fr et en ; aucune spécificité d'agent.
- [ ] Plus de `simctl list` avant chaque geste : l'appareil démarré de la conversation est gardé,
      oublié à l'arrêt, au démarrage, au changement d'appareil, à l'échec d'un geste, et relu par
      l'état de l'onglet.
- [ ] Doigt en direct dans le panneau (AXe 2.0.4, `--input-mode selected`) : la liste suit la
      souris ; appui long possible ; le `hid-broker` lancé par AXe est dans le registre des
      processus (arrêt par groupe) ; pose du doigt réduite ou expliquée.
- [ ] `ios_screenshot` et la mesure de l'écran lisent l'image du flux d'écran déjà ouvert quand il
      est frais (image arrivée après le dernier geste) ; sinon `simctl io screenshot`. Résolution
      dite à l'agent si elle diffère ; gain mesuré.
- [ ] Essais : unitaires (faux AXe, faux flux, faux moteur), e2e `simulator` et suites touchées
      (clair et sombre), `pnpm simulator-smoke` réel ; banc avant/après (médiane et p90 : toucher,
      glisser, capture) écrit ici.
- [ ] Captures avant/après de la ligne de Réglages, clair et sombre.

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

## Journal

- 2026-12-08 : fiche et plan.
