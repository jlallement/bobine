// swift-tools-version:6.0
// Aide native du simulateur iOS de Bobine (fiche 337, ADR-0087).
// Aucune dépendance distante : la construction marche hors ligne.
import PackageDescription

let package = Package(
  name: "BobineSimHelper",
  platforms: [.macOS(.v15)],
  products: [
    .executable(name: "bobine-sim-helper", targets: ["BobineSimHelper"])
  ],
  targets: [
    // Pont Objective-C vers CoreSimulator, chargé à l'exécution (aucune édition de liens avec un
    // cadriciel privé) ; code de Bobine (Apache-2.0).
    .target(name: "CSimBridge"),
    // Code repris d'idb (Meta, MIT), révision dans IDB_REVISION ; en-têtes de licence gardés.
    .target(name: "IdbSubset", exclude: ["LICENSE-idb.txt"]),
    // Logique sans simulateur (attente d'image, clavier), essayée par `swift test`.
    .target(name: "HelperCore"),
    .executableTarget(
      name: "BobineSimHelper",
      dependencies: ["CSimBridge", "IdbSubset", "HelperCore"],
      // Preuve : la concurrence est tenue à la main (files Dispatch) ; mode 5 en attendant.
      swiftSettings: [.swiftLanguageMode(.v5)]
    ),
    .testTarget(name: "HelperCoreTests", dependencies: ["HelperCore"]),
  ]
)
