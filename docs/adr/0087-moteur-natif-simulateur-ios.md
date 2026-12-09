# ADR-0087 — Moteur natif du simulateur iOS, en bêta à côté d'AXe

- **Statut** : accepté (2026-12-08) ; parties AXe (moteur par défaut, retour à AXe par le réglage) remplacées par ADR-0093
- **Date** : 2026-12-08

## Contexte

Bobine pilote le simulateur iOS avec AXe 2.0.4 (ADR-0009, ADR-0010) : un processus par geste, et
`xcrun simctl io screenshot` pour chaque capture. Mesuré le 2026-12-07 (fiche 337, rapport
`docs/experiences/axe-serve.md` de la branche locale `experiment/axe-serve`) : premier changement
d'écran ≈ 285 ms après un toucher, capture 473 ms ; l'outil simulateur de Claude Code fait ≈ 65 ms
et 63 ms. Sur un pas d'agent « toucher puis regarder » : ≈ 760 ms contre ≈ 190 ms. La capture fait
l'essentiel de l'écart ; vient ensuite le coût fixe d'un processus AXe par geste (chargement de
CoreSimulator, recherche de l'appareil, connexion HID).

AXe a ajouté un mode persistant (`axe serve`) en 2.1.0, mais AXe est sous **GPL-3.0-only** depuis
2.1.0 ; il ne gagne que ≈ 95 ms sur le toucher et rien sur la capture.

L'ADR-0009 avait écarté un « helper natif Swift maison » (même exposition aux API privées, plusieurs
semaines de travail) en le gardant comme cible « plus tard ». Le propriétaire le veut maintenant, en
bêta.

## Décision

1. **Une aide native persistante** (`bobine-sim-helper`, Swift, `native/sim-helper/`), une par
   simulateur, qui garde la connexion à CoreSimulator, injecte les touchers par **DTUHID** (service
   `dtuhidd` de l'appareil, **Xcode 27 seulement** : pas d'Indigo ; avant Xcode 27 le moteur est
   indisponible, raison « nécessite Xcode 27 ») et lit l'écran dans sa surface tenue à jour, pour
   les captures et le panneau sans relancer de processus. Chaque geste rend la main quand l'écran a
   changé, ou au bout de 100 ms s'il ne change pas.
2. **Bêta derrière le réglage « Moteur du simulateur iOS »** (fiche 336) : **AXe reste le moteur par
   défaut** et n'est pas modifié. Le moteur natif implémente le même contrat `SimulatorDriver` ;
   ce qu'il ne sait pas faire est dit « non pris en charge », pas émulé en silence. La **lecture de
   l'écran** (`describe`) et le **toucher par libellé** restent à AXe (`accessibilityBy`, montré
   dans l'onglet) ; sans AXe, ces deux-là refusent avec la raison.
3. **Code repris d'idb / FBSimulatorControl (Meta, MIT)**, à une révision épinglée
   (`native/sim-helper/IDB_REVISION`), en copiant le sous-ensemble utile avec ses en-têtes de
   licence, avis dans `THIRD-PARTY-NOTICES.md`. Rien d'AXe ≥ 2.1 (GPL), rien de l'aide de Claude
   Code (propriétaire ; observée de l'extérieur seulement, jamais désassemblée).
4. **Protocole** : JSON une ligne par message sur stdin/stdout, versionné (entier), réponses par
   identifiant, chaque requête bornée dans le temps, requêtes en vol bornées, images du flux
   remplacées et non empilées. Détails dans la fiche 337.
5. **Durée de vie** : processus dans son propre groupe, inscrit au registre (fiche 138), arrêté par
   groupe à l'arrêt du simulateur, après inactivité et à la sortie ; se termine si stdin se ferme ;
   relancé à la demande, au plus 3 fois par minute.
6. **Construction** par `scripts/build-sim-helper` (`pnpm dev` / `pnpm preview` sans échec,
   `pnpm package` obligatoire) sous macOS avec Swift ≥ 6.2 (Xcode 26) ; sans chaîne Swift, le
   moteur natif est « programme introuvable », AXe intact. Signée avec l'app (comme AXe), lancée
   sous `sandbox-exec` (`native/sim-helper/sandbox.sb`). **Refusé** : tout réseau IP (sortant,
   entrant, écoute), toute socket Unix sortante (dont `mDNSResponder`), tout service Mach sauf
   `com.apple.CoreSimulator.*` et `com.apple.system.opendirectoryd.libinfo` (chemin du dossier
   personnel, sans lequel CoreSimulator ne trouve pas ses appareils), toute écriture hors de son
   dossier temporaire et de `/dev`. **Reste permis** : la lecture des fichiers (Xcode,
   CoreSimulator), l'exécution, IOKit et IOSurface (image de l'écran), et l'XPC vers l'appareil
   qu'ouvre CoreSimulator (toucher par `dtuhidd`). Liste relevée en retirant les services un à un
   sur un vrai simulateur (revue de la fiche 337) ; chaque opération de l'aide essayée ensuite.

## Alternatives écartées

- **Rester sur AXe seul** (et prendre les gains de notre côté : appareil gardé en cache, doigt en
  direct avec AXe 2.0.4, fiche 336) — gardé comme moteur par défaut, mais ne touche pas à la capture
  (473 ms, l'essentiel de l'écart) ni au coût fixe d'un processus par geste.
- **AXe ≥ 2.1 `serve`** — GPL-3.0-only : livrer le binaire impose de distribuer son code source
  correspondant et de revoir ADR-0009/0010 et les avis ; obligation héritée par les dépôts dérivés.
  Pour ≈ 95 ms de gagnés sur le toucher et rien sur la capture.
- **Lier les frameworks FBSimulatorControl livrés avec AXe 2.0.4 (MIT)** — pas d'en-têtes publiés
  ni d'API stable (fork d'AXe, figé en 2.0.4, qui ne suivra plus Xcode sous MIT) ; notre aide serait
  liée à la disposition interne d'un binaire tiers.
- **idb comme dépendance SwiftPM** — idb ne publie pas FBSimulatorControl en paquet Swift (son
  `Package.swift` ne construit que `idb-repl`), et une dépendance distante casserait la construction
  hors ligne.
- **`idb_companion` livré tel quel** — serveur gRPC complet, bien plus gros que le besoin, un autre
  protocole à tenir.
- **Une seule aide pour tous les simulateurs** — multiplexage à écrire, et une aide bloquée
  emporterait tous les appareils ; à revoir seulement si le démarrage par simulateur coûte cher.
- **Repli automatique sur AXe en cas de panne de l'aide** — cacherait les pannes du moteur en bêta.
  À reconsidérer pour une sortie de bêta.

## Conséquences

- **Entretien face à Xcode** : l'aide dépend d'API privées (CoreSimulator, SimulatorKit, DTUHID).
  Une version majeure d'Xcode peut la casser (Xcode 27 a coupé l'entrée Indigo). Chaque mise à jour
  d'Xcode : `pnpm simulator-smoke` passe « moteur natif » ; en cas de casse, reporter les
  changements d'idb depuis `IDB_REVISION`. Le coût est de notre côté (pas d'AXe pour l'absorber) ;
  en contrepartie le réglage permet de revenir à AXe sans nouvelle version.
- **Construction** : Swift 6.2 (Xcode 26) requis sur la machine de publication et en CI macOS ; un binaire de
  plus à signer dans le `.dmg` (taille attendue : quelques Mo).
- **Licence** : Bobine (Apache-2.0) inclut du code MIT d'idb, compatible ; l'avis MIT de Meta est
  livré (fiche 217). Aucun code GPL.
- **Sécurité** : un processus persistant de plus, sans réseau ni services Mach autres que ceux
  de CoreSimulator (bac à sable), qui ne parle qu'à Bobine par ses tubes et à CoreSimulator.
- **Interdits** : pas de code de l'aide de Claude Code, pas de désassemblage ; pas de code ni de
  binaire d'AXe ≥ 2.1.
- **À surveiller** : la sortie de bêta (moteur par défaut ?) se décidera par un nouvel ADR, sur les
  chiffres et la fiabilité observée.
