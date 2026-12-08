# 337 — Moteur natif du simulateur iOS (bêta)

- **Statut** : fait (relecture du tech lead) — moteur branché, choisissable dans les Réglages avec
  Xcode 27 ; ADR-0087 accepté (2026-12-08)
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

- [x] **Preuve mesurée** (étape 2) sur le banc de l'expérience (même app de banc, mêmes gestes,
      20 répétitions, médiane et p90, première image changée par `simctl io recordVideo`) :
      toucher ≈ 65 ms et capture ≈ 60 ms visés. Si c'est inatteignable, les chiffres sont donnés et
      l'étape 3 attend la décision.
- [x] **Aide native** `native/sim-helper/` (Swift Package) construite par `scripts/build-sim-helper`
      sur macOS ; ailleurs ou sans chaîne Swift, rien n'échoue (dit une fois) et le moteur natif est
      « indisponible » avec sa raison.
- [x] **Moteur** `src/main/simulator/native/` derrière le contrat `SimulatorDriver` (336) : toucher,
      appui long, balayage, glisser, doigt en direct (appui / déplacements / relâchement), touches et
      saisie, boutons matériels, capture, flux d'écran du panneau. Ce que l'aide ne sait pas faire
      (accessibilité, au départ) est dit « non pris en charge » par le moteur, jamais émulé en
      silence ; le contrat de la 336 décide si cette opération passe par AXe.
- [x] **Protocole versionné** : bonjour avec version de protocole, version de l'aide et de
      CoreSimulator ; versions incompatibles refusées avec la raison ; réponses par identifiant ;
      chaque requête bornée dans le temps ; aucune file qui gèle (nombre de requêtes en vol borné,
      déplacements fondus, images du flux remplacées et non empilées).
- [x] **Durée de vie** : une aide par simulateur, lancée à la demande, dans son propre groupe et dans
      le registre des processus (fiche 138) ; arrêtée à l'arrêt du simulateur, après 5 min sans
      requête, à la sortie de l'app, et d'elle-même si son entrée standard se ferme ; relancée à la
      requête suivante si elle meurt, au plus 3 fois par minute, puis indisponible avec la raison.
- [x] **Bac à sable** : l'aide tourne sous `sandbox-exec` sans réseau (profil livré avec l'app) ;
      ce que le profil doit permettre est relevé par la preuve, et dit dans l'ADR.
- [x] **Signature** : l'aide est copiée dans `Contents/Resources/sim-helper/` et signée avec l'app
      (même chemin qu'AXe) ; `pnpm package` échoue si elle manque ; `pnpm e2e:packaged` la trouve.
- [x] **Licence** : code repris d'idb (MIT, révision épinglée) avec son en-tête d'origine, avis dans
      `THIRD-PARTY-NOTICES.md` (`pnpm third-party-notices`, fiche 217) ; rien d'AXe ≥ 2.1 (GPL),
      rien de l'aide de Claude.
- [x] **Essais** : unitaires avec une fausse aide (Node, même protocole), sans simulateur ; essai
      réel sur un simulateur dédié, supprimé à la fin ; `./scripts/verify` vert ; Linux et Windows
      compilent et n'essaient jamais de lancer l'aide.
- [x] Testé contre l'agent factice : scénario existant des outils `ios_*` (suite e2e `simulator`)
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
| `native/sim-helper/Sources/CSimBridge/` | notre pont Objective-C vers CoreSimulator, chargé à l'exécution (`dlopen`, aucun lien avec un cadriciel privé) : appareil, état, service de l'appareil, surface de l'écran, rappels d'images |
| `native/sim-helper/Sources/IdbSubset/` | repris d'idb (MIT, en-tête de Meta gardé, « modified for Bobine ») : `XPCEncoder`, modèles DTUHID (enveloppe, doigt, boutons, clavier, clavier « universal HID »), connexion XPC au service de l'appareil |
| `native/sim-helper/Sources/HelperCore/` | notre code sans simulateur : attente d'un changement d'écran, clavier américain, boutons |
| `native/sim-helper/Sources/BobineSimHelper/` | notre code : boucle JSON, DTUHID, gestes, saisie, collage, boutons, capture, flux d'écran |
| `native/sim-helper/Tests/HelperCoreTests/` | essais Swift (`swift test`) : attente d'image (les deux cas), clavier |
| `native/sim-helper/IDB_REVISION` | révision d'idb reprise (aujourd'hui `5e8e86ba90d5f210fd3834429c823797d3edda07`, 2026-12-07) et liste des fichiers repris |
| `native/sim-helper/sandbox.sb` | profil `sandbox-exec` |
| `scripts/build-sim-helper` | `swift build -c release` (architecture de la machine) → `vendor/sim-helper/` (binaire, `sandbox.sb`, `LICENSE-idb.txt`), refait seulement si les sources changent (ignoré par git) ; sans macOS ou sans `swift` ≥ 6.2 : message, sortie 0 ; `--require` (pour `pnpm package`) : échec |
| `package.json` | `predev` / `prepreview` → `build-sim-helper` (sans échec) ; `pnpm build-sim-helper` |
| `electron-builder.yml` | `extraResources` macOS : `vendor/sim-helper` → `sim-helper` |
| `scripts/package` | `./scripts/build-sim-helper --require` à côté de `fetch-axe` |
| `scripts/third-party/…`, `THIRD-PARTY-NOTICES.md` | avis d'idb (MIT) |
| `src/main/simulator/native/protocol.ts` | types et analyse des messages, version de protocole |
| `src/main/simulator/native/helper-process.ts` | lancement, bonjour, requêtes bornées, relance, registre, arrêt |
| `src/main/simulator/native/helper-path.ts` | chemin de l'aide (dev : `vendor/sim-helper`, app : `Resources/sim-helper`), raison d'indisponibilité |
| `src/main/simulator/native/native-driver.ts` | moteur derrière `SimulatorDriver` |
| `src/main/simulator/native/*.test.ts`, `fake-helper.testing.ts` | essais avec la fausse aide (processus simulé, même protocole) et un vrai processus node (arrêt du groupe) |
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
- Lancée par `/usr/bin/sandbox-exec -f sandbox.sb -D TMP=<dossier de l'aide>`
  (`native/sim-helper/sandbox.sb`, resserré après la relecture du 2026-12-08) : refusés le
  **réseau IP** (sortant, entrant, écoute), les **sockets Unix distantes** (dont `mDNSResponder`),
  tout **service Mach** sauf ceux de CoreSimulator (`com.apple.CoreSimulator.*`) et
  `opendirectoryd.libinfo`, et l'**écriture** hors du dossier temporaire de l'aide (et `/dev`). La
  liste exacte est dans l'ADR-0087 (point 6). Essayé pour de vrai (journal, étape 3 et 2026-12-08).
  `sandbox-exec` est déprécié par Apple mais toujours présent.

### CI macOS

- Construire l'aide demande **Swift 6.2, donc Xcode 26 ou plus** sur le runner (le code repris
  d'idb emploie le mot-clé `unsafe`) ; la faire **toucher** demande Xcode 27 à l'exécution, ce qui
  n'est jamais le cas en CI (aucun simulateur : la fausse aide sert).
- `ci.yml` (`verify-macos`, `macos-26`, Xcode 26 par défaut) : `./scripts/build-sim-helper
  --require` puis `swift test --package-path native/sim-helper` (attente d'image, clavier). À
  ajouter au branchement (fichier de la CI touché par la 336 aussi). **Fait au branchement.**
- `release.yml` : `pnpm package` construit l'aide (`--require`). L'image `macos-15` ne propose
  qu'Xcode 16 par défaut (Swift 6.1) : **tranché au branchement, le `.dmg` se construit sur
  `macos-26`** (comme `verify-macos`). L'app et l'aide visent macOS 15 (`minimumSystemVersion`,
  `platforms: [.macOS(.v15)]`, `minos 15.0`) ; **le job `dmg-macos-15`** (relecture du 2026-12-08)
  télécharge le `.dmg` sur `macos-15`, vérifie sa somme, le monte, démarre l'aide livrée sous son
  bac à sable (`--version`) et refait l'essai natif du DMG ; la publication l'attend.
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
- **2026-12-08 — Moteur complet (étape 3).** Feu vert du chef d'équipe avec sept conditions ; ce
  qui a été fait pour chacune :

  1. **Attente de l'image après chaque geste.** L'aide prend l'empreinte de l'écran (64 × 64 pixels
     de la surface, quelques µs) juste avant le dernier évènement du geste, puis, une fois la
     barrière XPC revenue, attend qu'elle change : réveil à chaque image présentée (rappel
     `frameCallback`), sondage toutes les 8 ms sans rappel, **100 ms au plus** (`settleMs` de 0 à
     2000 sur demande) ; rien ne change : la main est rendue quand même (`settled: false`). Vaut
     pour toucher, appui long, balayage, saisie, collage, boutons. Essais : `swift test`
     (`HelperCoreTests` : l'écran change à 30 ms → rendu à ce moment ; rien ne change → rendu à
     100 ms ; sans rappel, le sondage voit le changement ; écran illisible → pas d'attente) et
     fausse aide côté TypeScript (horloges simulées : pas rendu à 14 ms, rendu à 15 ; pas rendu à
     99 ms, rendu à 100). **Réel** : toucher puis capture aussitôt, **20/20** visibles (appel 28 /
     41 ms, dont attente d'image 27 / 40), sous bac à sable. Défaut trouvé en route : la surface
     passée par le rappel « surfaces changées » n'est pas toujours celle que le simulateur peint
     (7/20 visibles) ; elle est relue auprès de l'écran à la place (20/20).
  2. **Xcode < 27.** Pas d'Indigo. Le moteur lit la version de CoreSimulator (`Info.plist`) :
     sous 1155.4, il est **indisponible, raison `needsXcode27`** (« nécessite Xcode 27 »), rien
     n'est lancé, AXe intact. Illisible : l'aide le vérifie au lancement et répond `fatal
     needs-xcode-27`, qui désactive le moteur pour l'appareil. Construire demande Xcode 26 (sans
     lui : `build-sim-helper` le dit, le moteur est « programme introuvable ») ; CI : section CI
     macOS ci-dessus.
  3. **`describe` et `tapLabel` délégués à AXe** (bêta) : `accessibilityBy: 'axe'` sur le moteur,
     montré par l'onglet (champ ajouté au contrat par la 336, `9385680b`). Sans AXe, ces deux-là
     rejettent avec la raison (« … still need AXe, which is not available … »), le reste marche
     (essai).
  4. **Bac à sable** essayé pour de vrai : `curl` refusé (code 7), écriture hors du dossier refusée,
     dedans permise ; l'aide sous `sandbox-exec` touche, saisit, colle, capture et filme normalement
     (mêmes chiffres). Rien de cassé côté DTUHID ou surface.
  5. **p90 hauts de la preuve (89, 113 ms).** Ce sont des à-coups de la machine, pas de l'aide : la
     preuve tournait avec une charge moyenne de 27 à 73 (autres sessions) ; des salves de touchers
     en retard (150 à 558 ms) y ont été vues, toutes les 3 s. Relevé à charge normale (≈ 2) :
     toucher → écran changé, médiane **30 ms, p90 33, max 43, 0/40 au-delà de 100 ms**.
  6. **Flux du panneau** branché sur `video()` : l'aide encode en JPEG l'image présentée la plus
     récente, sans empilement, à la cadence demandée (30 images/s, échelle 0,5, qualité 0,7).
     Mesuré sur une page animée à 60 images/s : **30,2 images/s** (écart médian 33 ms, p90 37,
     29 Ko par image) ; 60,1 images/s à 60 demandées ; 30,2 à l'échelle 1 (85 Ko). AXe : ≈ 19.
     Défaut corrigé en route : la cadence se calait sur la fin de l'encodage (25 images/s).
  7. **`driverContractSuite()` vert** avec la fausse aide (6 essais), plus 27 essais du moteur, de
     l'aide et du protocole : disponibilité, attente d'image, aide muette deux fois de suite →
     groupe arrêté, aide tombée → relancée, 3 fois par minute au plus, puis refus jusqu'au
     redémarrage de l'appareil, sortie pendant une requête → rejet avec la dernière ligne de son
     journal, message illisible, version de protocole inconnue, `hello` absent en 10 s, arrêt après
     5 min sans requête ni flux (pas pendant un flux), `dispose` puis réemploi, flux (images, fin
     dite une fois, arrêt), capture ; et un **vrai processus** qui ignore SIGTERM et lance un
     petit-enfant : tout le groupe part (SIGKILL au groupe après 3 s). `./scripts/verify` : tout
     vert sauf « fiche absente de l'index : 336 » (ligne de la 336, laissée à la 336).

  **Aussi fait** : saisie au clavier américain (appui de 20 ms par touche : en deçà, des touches se
  perdent ; 30/30 caractères), comme AXe 2.0.4 un appareil réglé en AZERTY reçoit les touches d'un
  clavier américain ; **⌘V** par un clavier matériel attaché le temps du collage (service
  « universal HID » de `dtuhidd`, modèles repris d'idb), essayé : le presse-papiers de l'appareil
  est collé ; boutons matériels (accueil, verrouillage, latéral, Siri, Apple Pay = deux appuis
  latéraux) ; capture JPEG 8 / 11 ms. Côté main : une aide par appareil, lancée à la demande dans
  son groupe, notée au registre (fiche 138), `hello` en 10 s, chaque requête bornée (5 s, plus la
  durée du geste), 32 en vol au plus, déplacements du doigt fondus, doigt sans nouvelles 10 s
  relevé ; empaquetage (`extraResources` → `Contents/Resources/sim-helper`, `pnpm package`
  `--require`), avis de licence d'idb dans `THIRD-PARTY-NOTICES.md`.

  **Pas fait** (au branchement, après la fusion de la 336) : inscription au registre des moteurs
  dans `simulator-setup.ts` (chemin de l'aide, version de CoreSimulator, AXe passé pour
  l'accessibilité, dossier temporaire sous les données de l'app), e2e `simulator` moteur natif
  avec la fausse aide, `docs/architecture.md`, CHANGELOG, CI (`swift test`, Xcode 26 pour la
  publication). `pnpm e2e:packaged` non joué ; `pnpm package --dir` joué : l'aide est dans
  `Contents/Resources/sim-helper/` (binaire, `sandbox.sb`, `LICENSE-idb.txt`), signée avec l'app
  (ad hoc, Hardened Runtime ; `codesign --verify --strict` de l'app bon), et touche, capture sous
  bac à sable depuis l'app construite.
- **2026-12-08** — Contrat de la 336 fusionné (`9385680b` : raison `needsXcode27`, champ
  `accessibilityBy`). Le moteur en reprend les types (plus de copie locale) ; `./scripts/verify`
  vert. Reste à faire au branchement : capture claire et sombre de l'onglet avec « Lecture de
  l'écran : AXe », moteur natif choisi (`FakeDriver.accessibilityBy` réglable pour les essais).
- **2026-12-08 (branchement)** — 336 fusionnée dans `1.5` (`949235bd`), fusionnée ici (`6f55fb88`).
  - **Inscription** : `native/native-entry.ts` (`nativeDriverEntry`), appelée par `simulatorDrivers`
    (`simulator-setup.ts`) avec les dossiers de l'aide (`Contents/Resources/sim-helper`, puis
    `vendor/sim-helper`) et son dossier temporaire ; disponible avec une aide construite et
    CoreSimulator ≥ 1155.4, sinon grisé avec `missing` ou `needsXcode27` ; AXe lui est passé pour
    la lecture de l'écran. `BOBINE_SIM_HELPER` impose une aide (essais : fausse aide, sans bac à sable).
  - **Contrat mis à jour** : `forget` relève d'abord le doigt posé (au dernier point), puis arrête
    l'aide (essai dédié) ; `dispose` arrête aussi l'AXe de lecture. Raison `notMac` retirée par la
    1.5 : hors Mac, `missing`.
  - **Construction** : `prebuild` lance `scripts/build-sim-helper` sur macOS (sans échec ; `pnpm
    package` garde `--require`) ; CI : `verify-macos` construit l'aide (`--require`) et joue
    `swift test` ; le `.dmg` de `release.yml` se construit sur `macos-26` (Swift 6.2).
  - **Défauts trouvés par l'essai réel, corrigés** : (1) changer de moteur ne prenait effet qu'au
    geste suivant, le flux de l'onglet restait figé sur l'ancien moteur et « Lecture de l'écran :
    AXe » restait affichée : `SimulatorManager.driverChanged` (appelé par `settings:setPreferences`)
    bascule aussitôt, reprend le flux avec le nouveau moteur et relit l'état ; (2) **code de la
    336** : une commande AXe ponctuelle (`axe tap`, aussi `tap --label`) lance un `hid-broker`
    détaché que seul le doigt en direct notait ; il survivait ≈ 25 s à une bascule ou à la sortie de
    l'app : noté après chaque commande qui touche l'appareil, `stop()` attend une recherche en cours,
    et une commande finie après l'arrêt du moteur arrête son broker (3 essais) ; (3) barre de
    l'appareil : « 18 fps » collé à « Lecture de l'écran : AXe » et à « en direct », nom de
    l'appareil rogné en « i… » en panneau étroit : espacés, et le libellé masqué en panneau étroit.
  - **Preuves** : `./scripts/verify` vert. `swift test` : 6 essais. e2e `pnpm build && pnpm e2e
    --changed --base origin/1.5 --themes both` (sous le verrou) : 257/258, seul `perf light` rouge
    (« aucune tâche > 400 ms » pendant le défilement, charge de la machine ≈ 13), vert rejoué seul
    en clair et en sombre ; `simulator`, `android`, `demarrer-appareil`, `demarrer-appareil-onglets`
    rejoués après les retouches de la barre, clair et sombre : verts. Bloc e2e « moteur natif »
    (fausse aide) : Natif (bêta) choisissable et choisi, aide lancée pour l'appareil et flux par
    elle, AXe ne filme pas, clic bref → `tap`, glisser → `touchDown touchMove… touchUp`, aucun
    geste par AXe (lecture de l'écran seulement), « Lecture de l'écran : AXe » (captures `28f`,
    `28g`, `28h`). `pnpm third-party-notices --check` à jour. `pnpm package --dry-run`, `pnpm
    package` (`.dmg`) et `pnpm e2e:packaged` verts ; l'aide est dans `Contents/Resources/sim-helper/`
    du `.app` et du `.dmg` (binaire, `sandbox.sb`, `LICENSE-idb.txt`), signée ad hoc avec Hardened
    Runtime, `codesign --verify --strict` de l'app bon.
  - **Essai réel dans l'app** (simulateur dédié iPhone 17 Pro, iOS 27.2, vrai `xcrun`, vrai AXe,
    vraie aide, agent factice, script hors dépôt) : outils `ios_*` par le moteur natif (`ios_devices`,
    `ios_type`, `ios_screenshot` 402×874 ; `ios_launch` refuse une app non installée, comme prévu) ;
    panneau : glisser en direct change l'accueil, toucher bref ouvre une app ; bascule natif → AXe :
    l'aide s'arrête, AXe filme, le libellé disparaît ; AXe → natif : une seule aide relancée, aucun
    processus AXe restant ; app fermée : ni aide ni AXe. 12/12.
  - **Pas fait** : essai réel du moteur natif dans l'app **packagée** (l'aide y a été essayée sous
    bac à sable à l'étape 3, pas depuis le `.dmg` de ce jour) ; captures du moteur natif sur un vrai
    simulateur (les captures `28*` sont faites avec la fausse aide).
- **2026-12-08 (relecture du tech lead de `0b50f862`)** — aucun bloquant, deux majeurs ; chaque
  correction commence par un essai rouge.
  - **M1, deux aides pour un appareil** (`eb1d16e2`) : deux appels pendant `await developerDir()`
    lançaient chacun une aide. Lancement partagé (`slot.launching`) ; après l'attente, un appareil
    oublié entre-temps ne lance rien (« forgotten »), et `HelperProcess.launch` refuse après un
    `stop` d'avant le démarrage. Essais : Xcode lent et deux appels simultanés, oubli pendant le
    lancement, arrêt avant démarrage.
  - **M2a, passe « moteur natif » de `pnpm simulator-smoke`** (`86c67417`,
    `scripts/simulator-smoke-native.mts`, `--sans-natif` pour la sauter) : la vraie aide sous
    `sandbox-exec`, sur le simulateur de l'essai. Résultat (machine chargée, 51 à 65) : **12/12** —
    toucher sous bac à sable (1,9 s sous charge), une seule aide, collage « Zoé ça », saisie de
    1 200 caractères en morceaux de 200 (28 s, même aide), capture JPEG, 77 images de flux pendant
    des balayages, doigt en direct, appareil oublié → plus d'aide. La passe AXe du même essai a
    deux rouges **d'AXe, d'avant la 337** : flux MJPEG de secours à 4 i/s et flux BGRA à 0 image,
    sous cette charge ; **rejoué plus tard (charge ≈ 16) : tout vert**, AXe 11/11 (MJPEG 12 i/s, BGRA
    28 i/s) et natif 12/12 (toucher 0,8 s, saisie longue 32 s). Les chiffres tapés sortent en symboles
    (« &é »'(§è!çà ») : clavier US dans un appareil en français, limite connue.
  - **M2b** (`eb1d16e2`) : `helperCommand` (commande de `defaultSpawn`) essayée : `sandbox-exec -f
    <profil> -D TMP=<dossier> <aide> --udid … --developer-dir …` ; sans bac à sable, l'aide seule ;
    titre trompeur de l'essai corrigé (« une aide par appareil, gardée entre les gestes »).
  - **M2c** (`734e7a4d`) : job `dmg-macos-15` de `release.yml` (ci-dessus), commentaire du job
    `dmg` corrigé ; essai qui fige le job (rouge sur l'ancien fichier). Jamais lancé : il ne tourne
    qu'au tag (ou à la main sur GitHub) ; la commande de l'aide (`sandbox-exec … --version`) a été
    jouée en local.
  - **Mineurs** : bac à sable resserré (`86c67417`, ci-dessus ; essai réel : `curl` vers 1.1.1.1
    refusé, `nc -U /var/run/mDNSResponder` refusé, `dns-sd` « Service Not Running », écriture dans
    `$HOME` refusée ; toutes les opérations de l'aide passent, 3 fois) ; longue saisie en morceaux
    bornés de 200 points de code, délai par morceau (essai : 1 200 caractères, paire de
    substitution) ; **doigt immobile relevé à 10 s gardé** (choix assumé : jamais de doigt resté
    posé si la fenêtre se ferme en plein geste ; un appui maintenu plus de 10 s sans bouger se
    relève), écrit au contrat (`driver.ts`) ; un second flux du même appareil termine le premier
    avec sa raison (`sink.end`) ; une commande AXe ponctuelle **en échec** arrête aussi son
    `hid-broker` ; **onglet Simulateur** (`98428ed4`) : avec le moteur natif, la barre disait
    « AXe 0.1.0 » (la version de l'aide) ; elle dit « Natif (bêta) », suivi en panneau large de
    « · lecture de l'écran : AXe » ; infobulle du moteur avec sa version, infobulle des fps
    « Images dessinées par seconde (Natif (bêta) 0.1.0) ». En panneau étroit, la cadence, le niveau
    de zoom et « 1:1 » cèdent la place : nom de l'appareil et « Natif (bêta) » lisibles en entier
    (vérifié par l'e2e). Captures `28g` (étroit) et `28h` (agrandi), clair et sombre, refaites.
  - **Preuves** : `./scripts/verify` vert ; e2e `pnpm build && pnpm e2e --changed --base origin/1.5
    --themes both` sous le verrou : **258/258 verts** ; essai réel dans l'app (bobine-337c, iOS 27.2, vraie
    aide sous le nouveau bac à sable) : 0 échec (outils `ios_*`, glisser en direct, toucher bref,
    bascules natif ↔ AXe, aucune aide ni AXe restant à la fermeture).
- **2026-12-08 (CI macOS de `1.5`, `swift test`)** — `ChangeWaiterTests` mesurait des durées
  réelles avec un seuil (93 ms contre 90 sur un runner chargé). Corrigé à la cause : `waitForChange`
  lit l'horloge et attend les images par `FrameClock` (`FrameSignal` dans l'aide : horloge monotone
  `systemUptime`, rappels du simulateur) ; les essais tournent sur une fausse horloge avancée à la
  main : rendu au premier changement, images sans changement, borne exacte sans dépassement (13
  sondages de 8 ms), sondage sans rappel, déjà changé, écran illisible avant et pendant l'attente ;
  `FrameSignal` essayé sur ce qu'il rend (réveil par un autre fil, borne, image d'avant l'attente),
  sans durée mesurée. `swift test` : 20 fois de suite vert sous charge (≈ 41). Aucun autre essai de la
  337 ne borne une durée réelle.
- **2026-12-08** — ADR-0087 accepté par le propriétaire, après la 1.5.0-beta.2.
