# 344 — Retrait d'AXe : le moteur natif, seul moteur du simulateur iOS

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 336, 337, 339, 340, 341, 342, 343 ; ADR-0093 (remplace l'ADR-0089 et les parties
  AXe des ADR 0087 et 0090)
- **Agents** : les deux (le simulateur est un outil de l'app, rien de propre à un agent)

## Pourquoi

Depuis la 1.5.0-beta.7, le moteur natif (aide Swift persistante, fiches 337 à 343) fait tout ce que
faisait AXe, plus vite, et des choses qu'AXe ne sait pas faire (vidéo, rotation, iPhone Duo). AXe ne
servait plus que de repli pour les Xcode antérieurs à la 27, au prix d'un binaire tiers livré, d'un
téléchargement en développement, d'un réglage à trois choix et de branches de code « AXe refuse ».
Jérôme a décidé le 2026-12-09, pour la rc.1 de la 1.5, de retirer AXe complètement.

## Critères d'acceptation

- [x] Le moteur natif est le seul moteur. Plus de réglage « Moteur du simulateur iOS », plus de
      canal `simulator:drivers` ni `simulator:driversChanged`.
- [x] Sans Xcode 27, sans aide, ou si l'aide ne démarre pas : un message clair et traduit dans le
      panneau, et un message en anglais pour l'agent, qui disent quoi faire (installer Xcode 27 et
      l'ouvrir une fois, réinstaller Bobine, relancer). Aucun repli silencieux, aucune erreur
      avalée.
- [x] Un `simulatorDriver` déjà enregistré (`auto`, `axe`, `native`, ou une valeur inconnue) est
      ignoré sans plantage, puis effacé de `settings.json` à la prochaine écriture. Testé.
- [x] Lecture, toucher par libellé, clavier, doigt en direct, vidéo, rotation et Duo inchangés. Les
      branches « AXe refuse » et le repli de lecture par AXe (fiche 340) sont supprimés.
- [x] Le binaire d'AXe n'est plus livré ni téléchargé : `scripts/fetch-axe`, l'archive de
      `vendor/archives/`, `extraResources` d'`electron-builder.yml`, `predev`/`prepreview`,
      `pnpm package` ; `pnpm package --dry-run` le montre. Avis de licence régénérés.
- [x] Diagnostic : la ligne « AXe » devient « Moteur du simulateur » (aide présente, Xcode 27).
- [x] Essais : unitaires sans AXe ni faux AXe ; e2e `simulateur` et `simulateur-rotation` sur la
      fausse aide native ; e2e de l'app packagée sans AXe ; `pnpm simulator-smoke` sur le seul
      moteur natif. Captures avant/après relues (Réglages, panneau sans Xcode 27).
- [x] Docs : README, installation, guide (fr, en), `architecture.md`, `acp.md`, `mock-agent.md`,
      `traduction.md`, AGENTS.md ; CHANGELOG fr et en.

## Inventaire (2026-12-09)

Tout ce qui touchait AXe, et ce qu'il devient.

| Domaine | Fichiers | Sort |
|---|---|---|
| Moteur AXe | `main/simulator/axe.ts`, `axe-driver.ts`, `axe-live.ts` (doigt et `hid-broker`), `bgra-frames.ts`, `mjpeg.ts` et leurs essais | supprimés ; `formatScreen` (générique) passe dans `screen-format.ts` |
| Registre et choix | `drivers.ts`, `driver-choice.ts`, `simulator-engines.ts` et leurs essais (`drivers.test.ts`, `simulator-manager.auto.test.ts`) | remplacés par `engine.ts` (un moteur, disponibilité relue) |
| Gestionnaire | `simulator-manager.ts` (repli d'« Automatique », `DriverStartError` rejoué, `driversView`, `driverChanged`, `axeBinary`, `axeInstallHint`) | un seul moteur, erreurs dites telles quelles |
| Moteur natif | `native/native-driver.ts` (`accessibilityFallback`, `readByAxe`, textes « choose AXe »), `native-entry.ts` | repli de lecture retiré ; messages sans AXe |
| Refus | `recording.ts` (`ENGINE_CANNOT_RECORD`), `simulator-orientation.ts` (`needsNative`, `nativeFailed`, `nativeFellBack`) | refus « moteur indisponible » seulement |
| Partagé | `shared/simulator.ts` (`SIMULATOR_DRIVERS`, choix, raisons, vues, champ `axe`, `driver`), `shared/preferences.ts`, `shared/ipc.ts` | champ `engine` ; plus de choix |
| Réglages | `settings.ts`, `settings-store.ts`, `ipc.ts`, `device-ipc.ts` ; `SimulatorDriverRow.tsx`, `GeneralSettings.tsx`, `settings-search.ts` | réglage retiré, valeur enregistrée effacée |
| Panneau | `SimulatorBarStatus.tsx`, `SimulatorTab.tsx`, `SimulatorOrientationControls.tsx` | textes sans AXe |
| Diagnostic | `diagnostics.ts` (AXe et sa quarantaine) | ligne « Moteur du simulateur » |
| App | `index.ts` (`findAxe`, `BOBINE_AXE`), `process-registry.ts` (commentaire `hid-broker`) | retirés |
| i18n | `fr.json`, `en.json` (`simulator.axe*`, `noAxe`, `simulatorDriver.*`, `diagnostics.check.axe*`) | retirés ou réécrits |
| Outils | `scripts/fetch-axe`, `package.json` (`fetch-axe`, `predev`, `prepreview`), `scripts/package`, `package-win.mts`, `build-sim-helper` | retirés ou sans AXe |
| Livraison | `electron-builder.yml`, `build/entitlements.mac.plist`, `vendor/archives/AXe-*`, `.gitignore`, `docker/e2e-linux/entrypoint.sh`, `.github/workflows/release.yml` | retirés |
| Licences | `scripts/third-party/notices.mts`, `render.mts`, `THIRD-PARTY-NOTICES.md` | section AXe/idb retirée (l'aide native garde la sienne) |
| Essais réels | `simulator-smoke.mts` (AXe puis natif), `simulator-describe-smoke.mts`, `simulator-keyboard-smoke.mts` (comparaisons avec AXe) | natif seul |
| e2e | `e2e/lib.mjs` (`BOBINE_AXE`), `suites/simulator.mjs`, `simulator-rotation.mjs` (faux AXe), `packaged.mjs`, `catalog.mjs` | fausse aide native seulement |
| Docs | README, `installation.md`, guide fr/en, `architecture.md`, `acp.md`, `mock-agent.md`, `traduction.md`, `AGENTS.md`, ADR | à jour ; ADR anciens : statut seulement |

Non concernés : Android ; les fiches et recettes passées (historique) ; `vendor/office-skills`
(« axes » de graphiques) ; l'aide Swift (mentions d'AXe dans des commentaires de comparaison,
revues une à une).

## Plan

1. Fiche, ADR-0093, statuts des ADR 0087, 0089, 0090 (« remplacé en partie / par ADR-0093 »).
2. `shared/` : retirer moteurs, choix, raisons et vues ; `SimulatorState.axe` → `engine`, `driver`
   retiré. Préférence `simulatorDriver` retirée ; `settings.ts` efface le champ retiré (essai).
3. `main/simulator/engine.ts` : le moteur natif créé une fois, recréé si son aide ou Xcode change
   pendant que l'app tourne (disponibilité relue au plus toutes les 10 s, comme le registre).
4. `SimulatorManager` : un moteur ; retrait du repli, des vues et événements de moteurs. Les
   essais qui passaient par un faux AXe passent par `FakeDriver`.
5. `NativeDriver` : retrait du repli de lecture ; textes pour l'agent et le panneau qui disent quoi
   faire. Refus d'enregistrement et de rotation réduits au moteur indisponible.
6. Renderer : `SimulatorDriverRow` supprimé ; barre d'état et onglet sans AXe ; i18n.
7. Diagnostic : ligne « Moteur du simulateur ».
8. Outils, livraison, licences, CI, e2e, essais réels, docs.
9. `./scripts/verify`, `pnpm build && pnpm e2e --changed` (clair et sombre, sous verrou), captures
   avant/après relues, `pnpm package --dry-run`, essai réel sur un simulateur déjà démarré.

## Journal

- 2026-12-09 : fiche et inventaire.
- 2026-12-09 : retrait fait (commit `872de24f`). Écarts et choix :
  - **Moteur unique** `engine.ts` (`SimulatorEngine`) : créé au premier usage ; créé indisponible,
    il est recréé dès que sa disponibilité (relue au plus toutes les 10 s) change, l'ancien arrêté ;
    créé disponible, il le reste et ses pannes passent par ses erreurs. Essais dédiés.
  - **Textes** : panneau traduit (`simulator.engineProblem.{missing,needsXcode27,tooOld,unusable}`,
    `simulator.noEngine` en dernier recours), agent en anglais (`problemForAgent`), chacun dit quoi
    faire et ce qui marche encore (captures, lancement, liens, compilations par simctl).
    Accessibilité qui ne démarre pas : refus qui propose `ios_screenshot` et les touchers par x/y,
    avec une ligne au journal (plus de repli de lecture).
  - **Contrat** : `record`, `rotate`, `posture` deviennent obligatoires ; `id`, `VideoOptions`,
    la cause de `VideoSink.end` et `problemText(installHint)` disparaissent. `canRotate` /
    `canRecord` veulent dire « moteur utilisable ». `DriverStartError` reste (refus « l'aide n'a
    pas démarré » du moteur natif).
  - **Réglage retiré** : `settings.ts` tient une liste `RETIRED` (`simulatorDriver`) : la valeur
    n'est ni lue ni gardée dans `extra`, donc effacée à la prochaine écriture (essai sur `auto`,
    `axe`, `native`, inconnue, nombre, `null`).
  - **Diagnostic** : ligne « Moteur du simulateur » (version et chemin, sinon avertissement avec le
    texte du moteur) ; une vérification qui lève devient un avertissement, jamais une exception.
  - **Essais de bout en bout** : `simulateur` passe tout entière sur la fausse aide (fonds unis
    `simulateur-noir.jpg` / `simulateur-clair.jpg` pour les captures du pointeur, fond alterné pour
    la planche contact) ; nouvelles captures `28h-simulateur-sans-xcode-27` et
    `28i-simulateur-moteur-inutilisable` (remplacent `28f`/`28i` des Réglages du moteur) ;
    `simulateur-rotation` : `28r7-rotation-sans-moteur` remplace `28r7-rotation-axe`.
    `BOBINE_CORESIMULATOR_VERSION` (développement seulement, ignorée dans l'app installée comme
    `BOBINE_SIM_HELPER`) montre le panneau d'un Mac sans Xcode 27. `packaged.mjs` vérifie que
    `Contents/Resources/axe` n'existe plus.
  - **Essais réels** : `pnpm simulator-smoke` n'a plus que la passe du moteur, et prend
    `--udid <simulateur déjà démarré>` (rien n'y est créé ni supprimé).
    `simulator-describe-smoke.mts` : lectures natives seules (la parité avec AXe a été établie
    fiche 340). `simulator-keyboard-smoke.mts` : sans AXe ; la bascule à chaud (⌃Espace) n'y est
    plus, faute de touche Contrôle dans le moteur natif.
  - **Retiré aussi** : `ProcessRegistry.note` / `noteDetached` (seul le `hid-broker` d'AXe s'en
    servait) ; la mention « bêta » de l'aide dans les avis de licence.
  - Fichiers d'essai hors AXe touchés (pour la session 345) : `settings.test.ts`, `ipc.test.ts`,
    `device-ipc.test.ts`, `preferences.test.ts`, `package-win.test.ts`, `system-texts.test.ts`,
    `Diagnostics.test.tsx`, `electron-floor.test.ts` (commentaire), `boot-tools.test.ts`.
- 2026-12-09 : relecture indépendante des captures (2 passes) et essais.
  - **Barre en panneau étroit** : la règle de la fiche 337 tenait à `.simulator-engine` ; sans
    elle, le nom tombait à « iP… ». Règle rétablie pour toute barre (≤ 460 px : nom ≥ 96 px, la
    cadence et le niveau de zoom cèdent, « 1:1 » reste) ; en enregistrement (≤ 340 px), la cadence
    cède aussi. Essai e2e : le nom tient en entier.
  - **Diagnostic** : ligne « Moteur du simulateur » vérifiée et capturée (`k0b-…`) ; détail
    raccourci (« indisponible »), le texte du moteur dit le reste.
  - e2e : molette vérifiée par le balayage reçu par l'aide ; capture `28` sans trace de molette.
  - **Essai réel** (`pnpm simulator-smoke --udid`, iPhone 18 Pro déjà démarré, sous verrou) :
    14/15. Échec : **collage ⌘V** sur ce simulateur (clavier français AZERTY) — champ focalisé,
    presse-papiers du simulateur juste (« Zoé ça »), rien collé. Code du collage inchangé ici
    (aide Swift et `NativeDriver.paste`) ; la fiche 339 l'avait vu passer sur des simulateurs
    neufs (clavier US). Préexistant, à suivre à part. Saisie longue par `typeKeys` : texte reçu en
    AZERTY sans Maj (`&é »’…`), attendu pour un clavier français (l'app passe par la table du
    clavier, fiche 338).
  - Suite e2e complète (`--changed` = tout) : échecs hors simulateur sous charge (`perf` dark,
    `degrade-haut`, `demarrer-appareil-onglets`), verts rejoués seuls dans les deux thèmes.
- 2026-12-09 : relecture du tech lead (9b9d6586).
  - **M1, moteur bon sur ce Mac mais pas pour l'appareil** (vérification `--version` réussie, puis
    refus, aide qui ne se lance pas ou tombe sans arrêt) : avant, rien de traduit, touchers actifs,
    et « Flux interrompu : The iOS Simulator engine… » en anglais (le repli sur AXe couvrait ce
    cas). Désormais :
    - le contrat a `problemFor(udid)` : le moteur natif retient le problème du dernier démarrage
      raté (refus `needs-xcode-27` → `needsXcode27`, trois chutes en une minute → nouveau problème
      `stopped`, traduit, le reste → `unusable` avec le détail) ; effacé au démarrage suivant
      réussi ou à l'oubli de l'appareil ;
    - `SimulatorManager.state()` en tient compte : touchers, doigt en direct, ⏺, rotation retirés,
      raison traduite sous la barre ; l'onglet est prévenu dès l'échec (geste, flux ou capture) ;
      la fin du flux porte la raison traduite, et le panneau ne la répète pas ;
    - l'agent garde son texte anglais, qui dit désormais quoi faire dès le premier refus ;
    - « les captures restent possibles » tient : capture par `simctl` tant que le moteur n'a pas
      démarré pour l'appareil (la première capture qui le découvre comprise) ; toute autre erreur
      du moteur est rendue telle quelle. Au passage : la première capture d'une session ne
      sautait plus le moteur (`this.active` encore vide).
    - Essais : moteur natif (refus, aide illisible puis réparée, chutes en boucle, oubli), gérant
      (geste, flux, capture, oubli), onglet (raison une seule fois) ; e2e
      `28i2-simulateur-refus-au-demarrage` (fausse aide `FAUX_SIM_HELPER_FATAL`), aide lancée une
      fois.
  - m1 `.gitignore` garde `vendor/axe/` (ancienne extraction, supprimable) ; m2 le moteur est
    recréé quand la raison d'indisponibilité change (`EngineSource.unavailable()`), essai ; m3
    commentaire de `unknownFields` remis ; m4 « installer Xcode 27 et l'ouvrir une fois » (ADR-0093,
    fiche) ; m5 ADR-0091 et 0092 : « point « AXe refuse » caduc, ADR-0093 » (statut et index) ; m6
    ligne « Moteur du simulateur » du Diagnostic seulement avec Xcode, essais ; m7 commentaires
    ajoutés par la fiche ramenés à 100 colonnes.
- 2026-12-09 : contre-relecture du tech lead (492872ee).
  - **Geste du panneau refusé** : l'erreur d'un toucher, d'un doigt en direct, d'un balayage,
    d'un bouton, d'une rotation ou d'une posture du panneau passait telle quelle (texte anglais pour
    l'agent dans l'alerte rouge). `SimulatorManager.forPanel` (IPC du panneau seulement) change un
    `DriverStartError` en raison traduite (`problemText(problemFor)`, sinon `simulator.noEngine`) et
    fait relire l'état ; l'onglet n'affiche pas l'alerte quand la même raison est déjà sous la barre.
    Les autres erreurs passent telles quelles ; l'agent garde son texte. Essais : main (appui du
    doigt sur une aide tombée en boucle, toucher, agent, autre erreur) et onglet (alerte traduite,
    puis une seule fois).
  - **Flux tombé** : la fin du flux dite à l'onglet est traduite (« le moteur du simulateur s'est
    arrêté ; le journal dit pourquoi ») ; la raison anglaise du moteur va au journal. e2e
    `28i3-simulateur-aide-tombee` : l'aide tuée en plein flux, la relance refusée (fausse aide,
    `FAUX_SIM_HELPER_FATAL_FILE`) ; l'onglet relance le flux aussitôt, c'est donc lui qui découvre
    le refus : raison traduite une fois, ni texte anglais ni alerte.
  - ADR-0093, point 3 : « installé et ouvert une fois ».
  - Relecture UI (4e passe) : le texte « moteur inutilisable » dit « ne fonctionne pas » (il couvre
    aussi un refus, pas seulement un silence) et finit, comme les autres, par « Les captures restent
    possibles ».
