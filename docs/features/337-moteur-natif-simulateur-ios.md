# 337 — Moteur natif du simulateur iOS (bêta)

- **Statut** : en cours — spec et ADR-0087 (proposé) à valider avant la preuve
- **Dépend de** : 336 (contrat `SimulatorDriver` et réglage « Moteur du simulateur iOS »), 138
  (registre des processus), 217 (avis de licence), 324 (présence d'Xcode)
- **Agents** : tous (rien de propre à un agent : outils `ios_*` et panneau Simulateur)

## Pourquoi

Le simulateur iOS est piloté par AXe 2.0.4, un processus par geste et `simctl io screenshot` par
capture. L'expérience du 2026-12-07 (`docs/experiences/axe-serve.md`, branche locale
`experiment/axe-serve`) a mesuré, sur un pas d'agent « toucher puis regarder » : Bobine ≈ 760 ms,
l'outil simulateur de Claude Code ≈ 190 ms (doigt posé ≈ 65 ms contre ≈ 285 ms, capture 63 ms
contre 473 ms). Vu de l'extérieur, cet outil est une aide Swift persistante qui lie CoreSimulator,
garde un flux d'écran ouvert et reprend du code d'idb / FBSimulatorControl (MIT). On fait pareil,
avec notre propre aide, en **bêta derrière le réglage** de la fiche 336 ; AXe reste le moteur par
défaut et n'est pas touché.

## Critères d'acceptation

- [ ] **Preuve mesurée** (étape 2) sur le banc de l'expérience (même app de banc, mêmes gestes,
      20 répétitions, médiane et p90, première image changée par `simctl io recordVideo`) :
      toucher ≈ 65 ms et capture ≈ 60 ms visés. Si c'est inatteignable, les chiffres sont donnés et
      l'étape 3 attend la décision.
- [ ] **Aide native** `native/sim-helper/` (Swift Package) construite par `scripts/build-sim-helper`
      sur macOS ; ailleurs ou sans chaîne Swift, rien n'échoue (dit une fois) et le moteur natif est
      « indisponible » avec sa raison.
- [ ] **Moteur** `src/main/simulator/native/` derrière le contrat `SimulatorDriver` (336) : toucher,
      appui long, balayage, glisser, doigt en direct (appui / déplacements / relâchement), touches et
      saisie, boutons matériels, capture, flux d'écran du panneau. Ce que l'aide ne sait pas faire
      (accessibilité, au départ) est dit « non pris en charge » par le moteur, jamais émulé en
      silence ; le contrat de la 336 décide si cette opération passe par AXe.
- [ ] **Protocole versionné** : bonjour avec version de protocole, version de l'aide et de
      CoreSimulator ; versions incompatibles refusées avec la raison ; réponses par identifiant ;
      chaque requête bornée dans le temps ; aucune file qui gèle (nombre de requêtes en vol borné,
      déplacements fondus, images du flux remplacées et non empilées).
- [ ] **Durée de vie** : une aide par simulateur, lancée à la demande, dans son propre groupe et dans
      le registre des processus (fiche 138) ; arrêtée à l'arrêt du simulateur, après 5 min sans
      requête, à la sortie de l'app, et d'elle-même si son entrée standard se ferme ; relancée à la
      requête suivante si elle meurt, au plus 3 fois par minute, puis indisponible avec la raison.
- [ ] **Bac à sable** : l'aide tourne sous `sandbox-exec` sans réseau (profil livré avec l'app) ;
      ce que le profil doit permettre est relevé par la preuve, et dit dans l'ADR.
- [ ] **Signature** : l'aide est copiée dans `Contents/Resources/sim-helper/` et signée avec l'app
      (même chemin qu'AXe) ; `pnpm package` échoue si elle manque ; `pnpm e2e:packaged` la trouve.
- [ ] **Licence** : code repris d'idb (MIT, révision épinglée) avec son en-tête d'origine, avis dans
      `THIRD-PARTY-NOTICES.md` (`pnpm third-party-notices`, fiche 217) ; rien d'AXe ≥ 2.1 (GPL),
      rien de l'aide de Claude.
- [ ] **Essais** : unitaires avec une fausse aide (Node, même protocole), sans simulateur ; essai
      réel sur un simulateur dédié, supprimé à la fin ; `./scripts/verify` vert ; Linux et Windows
      compilent et n'essaient jamais de lancer l'aide.
- [ ] Testé contre l'agent factice : scénario existant des outils `ios_*` (suite e2e `simulator`)
      rejoué moteur natif choisi, avec la fausse aide (après le branchement, donc après la 336).

## Plan

### Étapes

1. **Spec et ADR** (ce document, ADR-0087 « proposé ») — à valider.
2. **Preuve** : aide minimale (`hello`, `tap`, `swipe`, doigt en direct, `screenshot` depuis le flux
   d'écran ouvert), sans Bobine : un petit client de banc (hors dépôt) l'appelle ; mesures sur le
   simulateur dédié ; chiffres dans la fiche. Arrêt et compte rendu si l'objectif est hors d'atteinte.
3. **Moteur complet** : reste des opérations, flux du panneau, côté TypeScript
   (`src/main/simulator/native/`) contre une **copie locale** du contrat `SimulatorDriver` transmise
   par la 336, sans toucher `axe.ts`, `simulator-manager.ts`, `device-ipc.ts` ni les Réglages.
   Branchement (choix du moteur, Réglages, e2e moteur natif) **après la fusion de la 336**.
4. **Essais, licence, empaquetage, CI** (voir plus bas).

### Fichiers

| Fichier | Rôle |
|---|---|
| `native/sim-helper/Package.swift` | paquet Swift, exécutable `bobine-sim-helper`, macOS 15+, Swift 6.2 |
| `native/sim-helper/Sources/PrivateHeaders/` | en-têtes privés de CoreSimulator, SimulatorKit, CoreSimDeviceIO repris d'idb (`PrivateHeaders/`, MIT), module C |
| `native/sim-helper/Sources/IdbSubset/` | sous-ensemble repris de `FBSimulatorControl` (HID : DTUHID et Indigo, contact du doigt ; Framebuffer : surface suivie, image) et le strict nécessaire de `FBControlCore`, en-tête MIT de Meta gardé, mention « modifié pour Bobine » |
| `native/sim-helper/Sources/BobineSimHelper/` | notre code (Apache-2.0) : boucle JSON, opérations, flux d'écran, encodage JPEG/PNG |
| `native/sim-helper/Tests/` | essais Swift du protocole (sans simulateur) |
| `native/sim-helper/IDB_REVISION` | révision d'idb reprise (aujourd'hui `5e8e86ba90d5f210fd3834429c823797d3edda07`, 2026-12-07) et liste des fichiers repris |
| `native/sim-helper/sandbox.sb` | profil `sandbox-exec` |
| `scripts/build-sim-helper` | `swift build -c release --arch arm64` → `vendor/sim-helper/` (ignoré par git) ; sans macOS ou sans `swift` ≥ 6.2 : message, sortie 0 ; `--require` (pour `pnpm package`) : échec |
| `package.json` | `prebuild` (ou appel dans `predev`/`prepreview`) → `build-sim-helper` ; `pnpm package` l'appelle avec `--require` |
| `electron-builder.yml` | `extraResources` macOS : `vendor/sim-helper` → `sim-helper` |
| `scripts/package` | `./scripts/build-sim-helper --require` à côté de `fetch-axe` |
| `scripts/third-party/…`, `THIRD-PARTY-NOTICES.md` | avis d'idb (MIT) |
| `src/main/simulator/native/protocol.ts` | types et analyse des messages, version de protocole |
| `src/main/simulator/native/helper-process.ts` | lancement, bonjour, requêtes bornées, relance, registre, arrêt |
| `src/main/simulator/native/helper-path.ts` | chemin de l'aide (dev : `vendor/sim-helper`, app : `Resources/sim-helper`), raison d'indisponibilité |
| `src/main/simulator/native/native-driver.ts` | moteur derrière `SimulatorDriver` |
| `src/main/simulator/native/driver-contract.ts` | copie locale du contrat de la 336 (supprimée au branchement) |
| `src/main/simulator/native/*.test.ts`, `fake-helper.mts` | essais avec la fausse aide |
| `docs/architecture.md`, `docs/adr/0087-…`, `CHANGELOG*.md` | au branchement (le changelog seulement quand le réglage existe) |

Aucune dépendance npm. Dépendance de construction : chaîne Swift ≥ 6.2 (Xcode 26 ou plus, ou les
Command Line Tools du même niveau). Code tiers repris : idb (MIT), non une dépendance SwiftPM (idb
ne publie pas FBSimulatorControl en paquet Swift ; son `Package.swift` ne construit que `idb-repl`).

### Construction de l'aide

- Swift Package autonome dans `native/sim-helper/`, sans dépendance réseau (aucun paquet distant) :
  la construction marche hors ligne.
- `scripts/build-sim-helper` : seulement sous macOS ; vérifie `swift --version` (≥ 6.2) ; construit
  en release pour arm64 (seule architecture publiée sous macOS) ; copie le binaire dans
  `vendor/sim-helper/bobine-sim-helper` avec `sandbox.sb` et un `version.json` (version de l'aide,
  version de protocole, révision d'idb). Incrémental : quelques secondes quand rien n'a changé.
- **Xcode minimal** : pour **construire**, Swift 6.2 (Xcode 26 : le code repris d'idb emploie
  le mot-clé `unsafe` de Swift 6.2). Pour **faire tourner**, l'aide
  charge à l'exécution (`dlopen`) CoreSimulator et SimulatorKit de l'Xcode choisi
  (`xcode-select -p`) : DTUHID dès CoreSimulator 1155.4 (Xcode 27), Indigo avant (Xcode 26 et 16),
  comme idb. Seul Xcode 27 sera essayé ici ; Xcode 26 est « non vérifié » tant qu'aucune machine ne
  l'a.
- **Sans Xcode** (ou sans `swift` à la construction) : l'aide n'est pas construite ou ne démarre
  pas ; le moteur natif est « indisponible » avec la raison (« aide non construite : Swift 6.2 requis »,
  « Xcode absent » — lu par `xcode-presence.ts`, jamais `xcrun` sans Xcode choisi) ; AXe et le
  reste de l'app ne changent pas.

### Protocole avec le main

- **Un processus par simulateur** (UDID passé en argument) : une aide bloquée ou tuée n'emporte
  que son appareil ; l'arrêt du simulateur arrête son aide ; pas de multiplexage à écrire. Démarrage
  mesuré à la preuve (AXe `serve` : ≈ 180 ms une fois).
- **JSON une ligne par message** sur stdin (requêtes) et stdout (réponses, évènements) ; stderr
  pour le journal (`agents.log` au niveau Trace, fiche 080). Pas de socket : rien à nommer, à
  protéger ni à nettoyer, et la fermeture de stdin dit à l'aide que Bobine est partie.
- Premier message, de l'aide : `{"type":"hello","protocol":1,"helper":"0.1.0","idb":"5e8e86ba",
  "coreSimulator":"1155.4","hid":"dtuhid","screen":{"width":1206,"height":2622,"scale":3}}`.
  Bonjour attendu au plus 10 s ; protocole différent → aide arrêtée, moteur indisponible
  (« aide incompatible »).
- Requêtes `{"id":7,"op":"tap","x":…,"y":…}` ; réponses `{"id":7,"ok":true,…}` ou
  `{"id":7,"ok":false,"error":{"code":"…","message":"…"}}`, **dans n'importe quel ordre** (par
  identifiant, pas par position : une réponse perdue ne décale pas les suivantes, à l'inverse
  d'`axe serve`). Codes d'erreur fermés (`unsupported`, `not-booted`, `hid-unavailable`,
  `timeout`, `bad-request`, `internal`).
- **Images** : la capture rend un JPEG (ou PNG sur demande) en base64 dans la réponse, encodé par
  l'aide depuis la dernière surface reçue du flux d'écran ouvert (rien n'est relu du disque). Le flux
  du panneau : évènements `{"type":"frame","seq":…,"jpeg":"…"}` à 30 images/s au plus, **seulement
  la plus récente** en attente d'écriture (une image non partie est remplacée, jamais empilée).
- **Délais bornés** côté main : 5 s par requête, durée du geste + 3 s pour un geste ; au-delà la
  requête échoue (`timeout`). Deux délais dépassés de suite, ou bonjour absent → aide tuée (groupe),
  requêtes en vol en échec, relance à la suivante.
- **Pas de file qui gèle** : 32 requêtes en vol au plus (au-delà : refus immédiat) ; déplacements du
  doigt en direct fondus (seul le dernier point attend) ; écriture sur stdin de l'aide surveillée
  (tube plein → délai, puis aide tuée).
- La version de protocole est un entier ; tout changement incompatible l'augmente, et l'aide
  livrée va toujours avec le main de la même version de l'app (même `.dmg`).

### Durée de vie

- Lancée à la première requête pour un simulateur démarré, `spawn` avec `detached: true` (son propre
  groupe) et `trackChild` (registre `agents.pids`, fiche 138) : un plantage de Bobine laisse une
  entrée que le lancement suivant arrête (même commande, même heure).
- Arrêt par groupe (`terminateGroup` : SIGTERM puis SIGKILL après 3 s) : à l'arrêt du simulateur
  (panneau ou état relu), après 5 min sans requête ni panneau ouvert, à la sortie de l'app
  (`stopTrackedChildren`).
- L'aide se termine d'elle-même quand stdin se ferme (Bobine partie ou tuée sans nettoyage) et
  quand son simulateur s'arrête (notification de CoreSimulator).
- Mort inattendue : requêtes en vol en échec avec la raison (code de sortie, dernière ligne de
  stderr), relance à la requête suivante ; plus de 3 morts en 60 s → indisponible pour ce
  simulateur jusqu'à son redémarrage, raison dite à l'agent et au panneau. **Pas de repli
  silencieux sur AXe** : en bêta, on veut voir les pannes du moteur natif (à confirmer, voir ADR).

### Signature et bac à sable

- Copiée par `extraResources` dans `Contents/Resources/sim-helper/` et signée avec l'app par
  electron-builder (Hardened Runtime, droits de `build/entitlements.mac.plist` hérités, comme AXe).
  Les frameworks d'Xcode chargés à l'exécution sont signés par Apple : pas de droit en plus attendu ;
  à confirmer sur le `.dmg` (`pnpm e2e:packaged`). Pas de notarisation (choix du projet).
- Lancée par `sandbox-exec -f sandbox.sb` : réseau refusé, écriture limitée au dossier temporaire de
  l'aide ; lecture d'Xcode et de `~/Library/Developer/CoreSimulator` ; accès Mach aux services de
  CoreSimulator. Le profil exact sort de la preuve (ce qu'il faut ouvrir pour que DTUHID et
  le flux d'écran marchent), relevé dans l'ADR. `sandbox-exec` est déprécié par Apple mais toujours
  présent ; s'il manque, l'aide est lancée sans bac à sable et le journal le dit.

### CI macOS

- `ci.yml` (`verify-macos`, `macos-26`) : `./scripts/build-sim-helper --require` puis
  `swift test --package-path native/sim-helper` (protocole, sans simulateur). Le runner a Xcode :
  rien à installer.
- `release.yml` (`macos-15`) : `pnpm package` construit l'aide (`--require`) ; Swift 6 présent sur
  l'image ? À vérifier : il faut Xcode 26 (Swift 6.2) sur `macos-15`, sinon passer ce travail sur
  `macos-26`.
- `e2e.yml` macOS : `pnpm build` construit l'aide ; les e2e utilisent la fausse aide (pas de
  simulateur en CI).
- Linux, Windows : `build-sim-helper` sort sans rien faire ; capacité `simulator` absente
  (ADR-0032) : le moteur n'est jamais créé.

### Entretien face à Xcode

- Une version majeure d'Xcode peut casser l'aide (API privées), comme AXe. `pnpm simulator-smoke`
  gagne une passe « moteur natif » ; à rejouer après chaque mise à jour d'Xcode.
- Reprise d'idb : `IDB_REVISION` dit la révision et les fichiers ; mettre à jour = comparer ces
  fichiers à la nouvelle révision d'idb et reporter les différences (idb suit Xcode de près : DTUHID
  y est arrivé pour Xcode 27).

## Journal

- **2026-12-08** — Spec et ADR-0087 (proposé). Relevé : idb (révision `5e8e86ba`, 2026-12-07) est
  désormais en Swift ; sous Xcode 27 (CoreSimulator 1155.4) le simulateur **ignore l'entrée Indigo**
  (touchers peu fiables, touches et boutons perdus) et il faut le transport **DTUHID** (connexion
  XPC au service `dtuhidd` de l'appareil), qu'idb sait faire. idb ne publie pas FBSimulatorControl en
  paquet Swift : reprise d'un sous-ensemble de fichiers, révision épinglée. Rien codé.
- **2026-12-08** — Contrat de la 336 reçu (`ef35c556`, branche locale `feat/336-simulateur-rapide` :
  `driver.ts`, registre `drivers.ts` où s'inscrire en `native` avec `beta: true`, essais communs
  `driverContractSuite()`, modèle `fake-driver.ts`). Il colle au plan : `tap`/`swipe`/doigt en
  direct (`liveTouch: true`), `typeKeys`, `paste` (⌘V), `button`, `video` (JPEG par `sink.frame`),
  `screenshot` facultatif, `forget`, arrêt de tout à la sortie, 30 s au plus par méthode. Écart :
  `describe` et `tapLabel` (accessibilité) sont obligatoires. Choix proposé : le moteur natif les
  **délègue à une instance du moteur AXe** (composition, sans toucher `axe.ts`) tant que l'aide ne
  lit pas l'accessibilité ; c'est dit dans l'onglet (« accessibilité : AXe »). Le moteur passera
  `driverContractSuite()` avec la fausse aide.
- **2026-12-08 — Preuve (étape 2).** Aide minimale `native/sim-helper/` (Swift Package, 362 Ko,
  construite en 4 s) : pont Objective-C vers CoreSimulator chargé à l'exécution (`CSimBridge`,
  notre code), sous-ensemble d'idb (`IdbSubset` : `XPCEncoder`, modèles DTUHID, connexion XPC au
  service de l'appareil ; en-têtes MIT gardés, `IDB_REVISION` épinglé), boucle JSON
  (`hello`, `ping`, `tap`, `swipe`, `touchDown`/`touchMove`/`touchUp`, `screenshot` JPEG ou PNG).
  Toucher par **DTUHID** (`com.apple.coredevice.feature.remote.hid.digitizer`), capture lue dans la
  **surface de l'écran principal** (IOSurface tenue à jour par le simulateur), sans processus par
  geste ni par capture.

  **Banc** : celui de la partie 4 de l'expérience axe-serve (même page Safari qui change de couleur
  à chaque `touchstart`, mêmes gestes, 20 répétitions plus une de chauffe, 3 s entre deux gestes),
  simulateur dédié `bobine-337` (iPhone 17, iOS 27.2, Xcode 27.2, CoreSimulator 1174.21), à chaud.
  Première image changée par `simctl io recordVideo` + `ffmpeg signalstats`, **recalée** sur la
  vidéo 1 de l'expérience par 10 touchers AXe 2.0.4 identiques (médiane ici 139 ms, là-bas 130 :
  −9 ms). Médiane / p90 en ms, n = 20, aucun échec, aucune répétition sans changement à l'écran.

  | Geste | Retour de l'appel (aide) | 1re image changée | Claude Code (c) | AXe 2.0.4 (a) |
  |---|---|---|---|---|
  | Toucher | 1 / 1 | **38 / 52** | 63 / 78 | 286 / 299 |
  | Appui long 1 s | 1006 / 1006 | **52 / 89** | 65 / 78 | 283 / 293 |
  | Balayage 0,2 s | 206 / 206 | **29 / 70** | 71 / 83 | 278 / 289 |
  | Glisser 1 s | 1004 / 1005 | **40 / 113** | 66 / 83 | 283 / 295 |
  | Doigt en direct : appui | 0 / 1 | **36 / 51** | — | — |
  | Doigt en direct : déplacement, relâchement | 0 / 0 | — | — | — |
  | Capture JPEG (qualité 0,8, 1206 × 2622) | **8 / 11** | — | 63 / 65 | 473 / 480 |
  | Capture PNG | 73 / 81 | — | — | — |

  Démarrage de l'aide jusqu'au bonjour : 181 ms (connexion à `dtuhidd` ensuite, en fond ; un essai
  de vie raté une fois sur un simulateur fraîchement démarré, réussi au suivant).

  **Lecture** : l'objectif (≈ 65 ms par geste, ≈ 60 ms par capture) est **atteint et dépassé** :
  le doigt se pose ≈ 40 ms après l'envoi (Claude Code ≈ 65, AXe ≈ 285), la capture coûte 8 ms en
  JPEG. Les p90 plus hauts (89, 113 ms) sur l'appui long et le glisser sont isolés, non creusés.

  **Écart à traiter à l'étape 3** : l'appel rend la main dès que `dtuhidd` a lu le geste (barrière
  XPC), **avant** que l'écran ait changé. Mesuré (page de banc, 8 essais par délai, capture juste
  après le toucher) : toucher visible dans la capture 0/8 à 0 ms, 1/8 à 16 ms, 8/8 dès 33 ms. Le
  contrat de la 336 veut qu'une méthode rende la main quand le geste est fini ; un agent qui touche
  puis regarde verrait sinon l'écran d'avant. Proposition : après le relâchement, attendre l'image
  présentée suivante (rappel `frameCallback` de l'écran), bornée à ≈ 100 ms (rien ne change à
  l'écran : on rend la main quand même). Coût attendu : toucher rendu en ≈ 40–60 ms.

  **Pas fait dans la preuve** : bac à sable (`sandbox-exec` non essayé : l'aide a tourné sans),
  saisie et boutons, flux d'écran continu (rappels d'images branchés dans le pont, non mesurés),
  Indigo (Xcode < 27), signature, côté TypeScript. Le code repris d'idb emploie le mot-clé `unsafe`
  de Swift 6.2 : construire demande Xcode 26 au moins (corrigé ci-dessus, et dans l'ADR).
