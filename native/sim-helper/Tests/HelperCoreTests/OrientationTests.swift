// Rotation et écrans multiples (fiche 343) : conversion des points, tailles, écran allumé, cibles
// tactiles. Sans simulateur.
import HelperCore
import XCTest

final class OrientationTests: XCTestCase {
  func testUIOrientationValues() {
    XCTAssertEqual(Rotation(uiOrientation: 1), .upright)
    XCTAssertEqual(Rotation(uiOrientation: 3), .clockwise)
    XCTAssertEqual(Rotation(uiOrientation: 2), .upsideDown)
    XCTAssertEqual(Rotation(uiOrientation: 4), .counterClockwise)
    XCTAssertNil(Rotation(uiOrientation: 0))
    XCTAssertNil(Rotation(uiOrientation: 5))
  }

  /// iPhone 17 Pro (402 × 874 points) : paysage = 874 × 402.
  func testInterfaceSize() {
    XCTAssertTrue(Rotation.upright.interfaceSize(panelWidth: 402, panelHeight: 874) == (402, 874))
    XCTAssertTrue(Rotation.clockwise.interfaceSize(panelWidth: 402, panelHeight: 874) == (874, 402))
    XCTAssertTrue(Rotation.upsideDown.interfaceSize(panelWidth: 402, panelHeight: 874) == (402, 874))
    XCTAssertTrue(Rotation.counterClockwise.interfaceSize(panelWidth: 402, panelHeight: 874) == (874, 402))
  }

  /// Tourner l'image de 90° horaire met le coin haut-gauche du panneau en haut à droite de
  /// l'interface : le point (L, 0) de l'interface (bord droit, en haut) vise (0, 0) du panneau.
  /// Les points sont continus : pas de « − 1 » comme pour des indices de pixels.
  func testClockwiseCorners() {
    let r = Rotation.clockwise
    // Interface 874 × 402 ; panneau 402 × 874.
    XCTAssertTrue(r.panelPoint(x: 874, y: 0, interfaceWidth: 874, interfaceHeight: 402) == (0, 0))
    XCTAssertTrue(r.panelPoint(x: 0, y: 0, interfaceWidth: 874, interfaceHeight: 402) == (0, 874))
    XCTAssertTrue(r.panelPoint(x: 0, y: 402, interfaceWidth: 874, interfaceHeight: 402) == (402, 874))
  }

  func testCounterClockwiseCorners() {
    let r = Rotation.counterClockwise
    XCTAssertTrue(r.panelPoint(x: 0, y: 402, interfaceWidth: 874, interfaceHeight: 402) == (0, 0))
    XCTAssertTrue(r.panelPoint(x: 874, y: 402, interfaceWidth: 874, interfaceHeight: 402) == (0, 874))
    XCTAssertTrue(r.panelPoint(x: 0, y: 0, interfaceWidth: 874, interfaceHeight: 402) == (402, 0))
  }

  func testUpsideDownCorners() {
    let r = Rotation.upsideDown
    XCTAssertTrue(r.panelPoint(x: 0, y: 0, interfaceWidth: 402, interfaceHeight: 874) == (402, 874))
    XCTAssertTrue(r.panelPoint(x: 402, y: 874, interfaceWidth: 402, interfaceHeight: 874) == (0, 0))
  }

  /// `interfacePoint` défait `panelPoint`, dans les quatre sens, en tout point.
  func testRoundTrip() {
    let panel = (w: 402.0, h: 874.0)
    for r in Rotation.allCases {
      let ui = r.interfaceSize(panelWidth: panel.w, panelHeight: panel.h)
      for (x, y) in [(0.0, 0.0), (10, 20), (ui.width, ui.height), (ui.width / 3, ui.height - 7)] {
        let p = r.panelPoint(x: x, y: y, interfaceWidth: ui.width, interfaceHeight: ui.height)
        XCTAssertTrue(p.x >= 0 && p.x <= panel.w && p.y >= 0 && p.y <= panel.h, "\(r) \(x),\(y)")
        let back = r.interfacePoint(x: p.x, y: p.y, panelWidth: panel.w, panelHeight: panel.h)
        XCTAssertEqual(back.x, x, accuracy: 1e-9, "\(r)")
        XCTAssertEqual(back.y, y, accuracy: 1e-9, "\(r)")
      }
    }
  }

  /// Normalisé par la taille du panneau, borné à 0…1 (un point hors écran reste au bord).
  func testNormalized() {
    let upright = Rotation.upright.normalizedPanelPoint(x: 201, y: 437, interfaceWidth: 402, interfaceHeight: 874)
    XCTAssertEqual(upright.x, 0.5, accuracy: 1e-9)
    XCTAssertEqual(upright.y, 0.5, accuracy: 1e-9)
    // « Précédent » de Safari en paysage (x = 72 sur 874 de large, au milieu de la hauteur).
    let back = Rotation.clockwise.normalizedPanelPoint(x: 72, y: 201, interfaceWidth: 874, interfaceHeight: 402)
    XCTAssertEqual(back.x, 0.5, accuracy: 1e-9)
    XCTAssertEqual(back.y, (874 - 72) / 874.0, accuracy: 1e-9)
    let out = Rotation.upright.normalizedPanelPoint(x: -5, y: 900, interfaceWidth: 402, interfaceHeight: 874)
    XCTAssertTrue(out == (0, 1))
    XCTAssertTrue(Rotation.upright.normalizedPanelPoint(x: 1, y: 1, interfaceWidth: 0, interfaceHeight: 0) == (0, 0))
  }

  /// Réponse `displayinfo` du Duo fermé (relevée le 2026-12-09, champs utiles).
  func testLitDisplay() {
    let closed = DisplayState.parse([
      ["name": "LCD", "uniqueId": "AAA", "active": true, "backlightState": "activeOn", "primary": true],
      ["name": "LCD-1", "uniqueId": "BBB", "active": false, "backlightState": "off"],
      ["name": "sans id", "active": true, "backlightState": "activeOn"],
    ])
    XCTAssertEqual(closed.count, 2)
    XCTAssertEqual(DisplayState.lit(closed)?.name, "LCD")
    XCTAssertEqual(closed.map(\.primary), [true, false])
    // Deux écrans allumés ou aucun : on ne devine pas.
    let both = closed.map { DisplayState(uniqueId: $0.uniqueId, name: $0.name, active: true, lit: true) }
    XCTAssertNil(DisplayState.lit(both))
    XCTAssertNil(DisplayState.lit(closed.map { DisplayState(uniqueId: $0.uniqueId, name: $0.name, active: false, lit: false) }))
    // Actif mais éteint : pas allumé.
    XCTAssertNil(DisplayState.lit([DisplayState(uniqueId: "A", name: "LCD", active: true, lit: false)]))
  }

  /// `connectedServices` du Duo : écrans tactiles 0x101 et 0x103, clavier ignoré.
  func testTouchTargets() {
    let targets = HIDServiceInfo.touchTargets([
      HIDServiceInfo(serviceID: 0x101, usagePage: 13, usage: 4, displayUUID: "AAA"),
      HIDServiceInfo(serviceID: 0x103, usagePage: 13, usage: 4, displayUUID: "BBB"),
      HIDServiceInfo(serviceID: 0x201, usagePage: 1, usage: 6, displayUUID: nil),
      HIDServiceInfo(serviceID: 0x105, usagePage: 13, usage: 4, displayUUID: nil),
    ])
    XCTAssertEqual(targets, ["AAA": 1, "BBB": 3])
    // Extérieur (principal) : cible 0 ; intérieur : sa cible ; inconnu : 0.
    let outer = DisplayState(uniqueId: "AAA", name: "LCD", active: true, lit: true, primary: true)
    let inner = DisplayState(uniqueId: "BBB", name: "LCD-1", active: true, lit: true)
    let other = DisplayState(uniqueId: "CCC", name: "X", active: true, lit: true)
    XCTAssertEqual(HIDServiceInfo.touchTarget(for: outer, in: targets), 0)
    XCTAssertEqual(HIDServiceInfo.touchTarget(for: inner, in: targets), 3)
    XCTAssertEqual(HIDServiceInfo.touchTarget(for: other, in: targets), 0)
  }

  func testPostureAngles() {
    XCTAssertEqual(Posture(rawValue: "closed")?.angle, 0)
    XCTAssertEqual(Posture(rawValue: "half_open")?.angle, 90)
    XCTAssertEqual(Posture(rawValue: "open")?.angle, 180)
    XCTAssertNil(Posture(rawValue: "flat"))
  }
}

/// Repos de l'écran après une rotation (fiche 343), sur la fausse horloge.
final class QuietWaiterTests: XCTestCase {
  /// Animation de 0,5 s (une image toutes les 16 ms) : la main revient 0,2 s après la dernière.
  func testWaitsForTheAnimationToEnd() {
    let frames = FakeFrames(frames: stride(from: 0.016, through: 0.5, by: 0.016).map { $0 })
    let result = waitForQuiet(quiet: 0.2, timeout: 1.5, frames: frames)
    XCTAssertTrue(result.quiet)
    XCTAssertEqual(result.waited, 0.496 + 0.2, accuracy: 1e-6)
  }

  /// Écran sans image : au repos au bout de `quiet`.
  func testNoFrameIsQuiet() {
    let result = waitForQuiet(quiet: 0.2, timeout: 1.5, frames: FakeFrames())
    XCTAssertTrue(result.quiet)
    XCTAssertEqual(result.waited, 0.2, accuracy: 1e-9)
  }

  /// Écran qui bouge sans arrêt (vidéo) : la main revient à la borne, sans repos.
  func testNeverQuietStopsAtTheBound() {
    let frames = FakeFrames(frames: stride(from: 0.016, through: 3, by: 0.016).map { $0 })
    let result = waitForQuiet(quiet: 0.2, timeout: 1.5, frames: frames)
    XCTAssertFalse(result.quiet)
    XCTAssertEqual(result.waited, 1.5, accuracy: 0.02)
  }
}
