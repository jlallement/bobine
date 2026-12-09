// Essais de la lecture de l'accessibilité (fiche 340) sans simulateur : une fausse source rend les
// réponses du traducteur, une fausse horloge avance d'un pas par requête (aucune durée réelle).
import Foundation
import HelperCore
import XCTest

final class FakeAccessibility: AccessibilitySource {
  var root: String? = "app"
  /// Réponses suivantes de « application au premier plan » (sinon `root`) : la fin de la lecture.
  var laterRoots: [String?] = []
  /// Processus de chaque élément racine (défaut : 100).
  var processes: [String: Int32] = [:]
  var nodes: [String: [Int: Any]] = [:]
  /// Secondes « passées » par requête.
  var step: TimeInterval = 0.01
  private(set) var time: TimeInterval = 0
  private(set) var requests: [String] = []
  private(set) var timeouts: [TimeInterval] = []
  var failOn: String?

  func frontmost(timeout: TimeInterval) throws -> String? {
    timeouts.append(timeout)
    time += step
    frontmostCalls += 1
    if frontmostCalls > 1, !laterRoots.isEmpty { return laterRoots.removeFirst() }
    return root
  }
  private(set) var frontmostCalls = 0

  func attributes(_ attributes: [Int], of element: String, timeout: TimeInterval) throws -> [Int: Any] {
    XCTAssertEqual(attributes, AXAttribute.read)
    requests.append(element)
    timeouts.append(timeout)
    time += step
    if element == failOn { throw NSError(domain: "fake", code: 2) }
    return nodes[element] ?? [:]
  }

  func identity(of element: String) -> String { element }

  func process(of element: String) -> Int32? { processes[element] ?? 100 }
}

private func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double) -> NSValue {
  NSValue(rect: NSRect(x: x, y: y, width: w, height: h))
}

final class AccessibilityTreeTests: XCTestCase {
  func read(_ fake: FakeAccessibility, limits: AccessibilityLimits = AccessibilityLimits()) throws -> [[String: Any]] {
    var tree = AccessibilityTree(source: fake, limits: limits, now: { fake.time })
    return try tree.read()
  }

  /// Un écran : application (cadre de l'écran) → bouton et champ ; forme d'`axe describe-ui`.
  func testReadsTheTreeInTheShapeOfAxe() throws {
    let fake = FakeAccessibility()
    fake.nodes = [
      "app": [21: rect(0, 0, 402, 874), 45: 1, 33: " ", 27: true, 8: ["ok", "field"]],
      "ok": [21: rect(10, 20, 100, 44), 45: 2, 33: "OK", 25: "ok-button", 27: true],
      "field": [21: rect(10, 80, 300, 36), 45: 15, 53: NSAttributedString(string: "texte"), 27: false],
    ]
    let screen = try read(fake)
    XCTAssertEqual(screen.count, 1)
    let app = screen[0]
    XCTAssertEqual(app["type"] as? String, "Application")
    XCTAssertEqual(app["role"] as? String, "AXApplication")
    XCTAssertEqual(app["frame"] as? [String: Double], ["x": 0, "y": 0, "width": 402, "height": 874])
    let children = try XCTUnwrap(app["children"] as? [[String: Any]])
    XCTAssertEqual(children.map { $0["AXLabel"] as? String }, ["OK", nil])
    XCTAssertEqual(children[0]["type"] as? String, "Button")
    XCTAssertEqual(children[0]["AXUniqueId"] as? String, "ok-button")
    XCTAssertEqual(children[0]["frame"] as? [String: Double], ["x": 10, "y": 20, "width": 100, "height": 44])
    XCTAssertEqual(children[1]["type"] as? String, "TextField")
    XCTAssertEqual(children[1]["AXValue"] as? String, "texte")
    XCTAssertEqual(children[1]["enabled"] as? Bool, false)
    XCTAssertTrue(children[1]["AXUniqueId"] is NSNull)
    // Sérialisable tel quel (réponse JSON de l'aide).
    XCTAssertTrue(JSONSerialization.isValidJSONObject(screen))
    XCTAssertEqual(fake.requests, ["app", "ok", "field"])
  }

  func testUnknownRoleAndObjectValuesAreLeftOut() {
    let object = AccessibilityTree<FakeAccessibility>.convert([45: 99, 53: NSObject(), 33: 12])
    XCTAssertTrue(object["type"] is NSNull)
    XCTAssertTrue(object["role"] is NSNull)
    XCTAssertTrue(object["AXValue"] is NSNull)
    XCTAssertEqual(object["AXLabel"] as? String, "12")
    XCTAssertNil(object["frame"])
    XCTAssertNil(object["enabled"])
  }

  func testNoForegroundApplicationIsAnError() {
    let fake = FakeAccessibility()
    fake.root = nil
    XCTAssertThrowsError(try read(fake)) { error in
      XCTAssertEqual(error as? AccessibilityReadError, .noApplication)
    }
  }

  /// Un élément qui se contient lui-même (ou un ancêtre) n'est parcouru qu'une fois.
  func testCyclesAreCut() throws {
    let fake = FakeAccessibility()
    fake.nodes = ["app": [45: 1, 8: ["a"]], "a": [45: 5, 8: ["app", "a", "b"]], "b": [45: 14, 8: ["a"]]]
    let screen = try read(fake)
    XCTAssertEqual(fake.requests, ["app", "a", "b"])
    let a = try XCTUnwrap((screen[0]["children"] as? [[String: Any]])?.first)
    XCTAssertEqual((a["children"] as? [[String: Any]])?.count, 1)
  }

  func testDepthAndCountAreBounded() throws {
    let fake = FakeAccessibility()
    var nodes: [String: [Int: Any]] = ["app": [45: 1, 8: ["n0"]]]
    for i in 0..<10 { nodes["n\(i)"] = [45: 5, 8: ["n\(i + 1)"]] }
    fake.nodes = nodes
    var limits = AccessibilityLimits()
    limits.maxDepth = 3
    var tree = AccessibilityTree(source: fake, limits: limits, now: { fake.time })
    _ = try tree.read()
    XCTAssertEqual(fake.requests, ["app", "n0", "n1", "n2"])
    XCTAssertEqual(tree.skipped, 1)

    let wide = FakeAccessibility()
    wide.nodes = ["app": [45: 1, 8: (0..<10).map { "c\($0)" }]]
    limits = AccessibilityLimits()
    limits.maxElements = 4
    var bounded = AccessibilityTree(source: wide, limits: limits, now: { wide.time })
    let screen = try bounded.read()
    XCTAssertEqual((screen[0]["children"] as? [[String: Any]])?.count, 3)
    XCTAssertEqual(bounded.skipped, 7)
  }

  /// Chaque requête attend au plus 5 s, et jamais au-delà de ce qui reste des 10 s de la lecture.
  func testEachRequestWaitsWithinTheReadBound() throws {
    let fake = FakeAccessibility()
    fake.step = 3
    fake.nodes = ["app": [45: 1, 8: ["a", "b", "c", "d"]]]
    XCTAssertThrowsError(try read(fake)) { error in
      XCTAssertEqual(error as? AccessibilityReadError, .tooSlow(seconds: 10))
    }
    // Restent 10 s (racine), puis 7, 4 et 1 s (application, a, b) ; plus rien pour c.
    XCTAssertEqual(fake.timeouts, [5, 5, 4, 1])
    XCTAssertEqual(fake.requests, ["app", "a", "b"])
  }

  /// Lu par idb : un élément distant (vue web…) est un groupe.
  func testRemoteElementIsAGroup() {
    let object = AccessibilityTree<FakeAccessibility>.convert([45: 16, 66: true])
    XCTAssertEqual(object["type"] as? String, "Group")
    XCTAssertEqual(object["role"] as? String, "AXGroup")
    let local = AccessibilityTree<FakeAccessibility>.convert([45: 16, 66: false])
    XCTAssertEqual(local["role"] as? String, "AXWebArea")
  }

  /// Une autre application au premier plan à la fin de la lecture : refusée, rien n'est rendu.
  func testAnotherApplicationAtTheEndIsRefused() {
    let fake = FakeAccessibility()
    fake.nodes = ["app": [45: 1, 21: rect(0, 0, 402, 874), 8: ["a"]], "a": [45: 2]]
    fake.laterRoots = ["springboard"]
    fake.processes = ["springboard": 200]
    XCTAssertThrowsError(try read(fake)) { error in
      XCTAssertEqual(error as? AccessibilityReadError, .screenChanged)
    }
    // Plus d'application à la fin, ou processus inconnu : refusé aussi.
    let gone = FakeAccessibility()
    gone.nodes = ["app": [45: 1]]
    gone.laterRoots = [nil]
    XCTAssertThrowsError(try read(gone)) { XCTAssertEqual($0 as? AccessibilityReadError, .screenChanged) }
    // Même application (autre objet, même processus) : lue.
    let same = FakeAccessibility()
    same.nodes = ["app": [45: 1]]
    same.laterRoots = ["app-again"]
    XCTAssertNoThrow(try read(same))
  }

  /// La racine doit être une application qui couvre l'écran annoncé, dans l'une ou l'autre
  /// orientation ; sinon l'écran est en train de changer.
  func testRootMustBeAnApplicationCoveringTheScreen() throws {
    var limits = AccessibilityLimits()
    limits.screen = ScreenSize(width: 402, height: 874)
    for (values, ok) in [
      ([45: 1, 21: rect(0, 0, 402, 874)], true),
      ([45: 1, 21: rect(0, 0, 874, 402)], true),
      ([45: 1, 21: rect(0, 0, 402.4, 873.6)], true),
      ([45: 1, 21: rect(0, 0, 200, 874)], false),
      ([45: 1], false),
      ([45: 5, 21: rect(0, 0, 402, 874)], false),
    ] as [([Int: Any], Bool)] {
      let fake = FakeAccessibility()
      fake.nodes = ["app": values]
      if ok {
        XCTAssertNoThrow(try read(fake, limits: limits), "\(values)")
      } else {
        XCTAssertThrowsError(try read(fake, limits: limits), "\(values)") {
          XCTAssertEqual($0 as? AccessibilityReadError, .screenChanged)
        }
        XCTAssertEqual(fake.requests, ["app"], "rien n'est lu au-delà de la racine")
      }
    }
  }

  /// Mise en route : « démarre encore » jusqu'à 60 s après la première question, puis « pas
  /// disponible » ; une fois prête, une lecture sans application est un écran qui change.
  func testStartupIsBounded() {
    XCTAssertEqual(AccessibilityStartup().limit, 120)
    var startup = AccessibilityStartup(limit: 60)
    startup.asked(at: 100)
    startup.asked(at: 150)  // seule la première question compte
    XCTAssertEqual(startup.noApplication(at: 130), .noApplication)
    XCTAssertEqual(startup.noApplication(at: 160), .noApplication)
    XCTAssertEqual(startup.noApplication(at: 161), .notStarted(seconds: 61))
    XCTAssertEqual(AccessibilityReadError.notStarted(seconds: 61).code, "accessibility-unavailable")
    // Service muet pendant la mise en route : « démarre encore », borné de même.
    XCTAssertEqual(startup.unanswered(at: 130), .noApplication)
    XCTAssertEqual(startup.unanswered(at: 161), .notStarted(seconds: 61))
    startup.answered()
    XCTAssertNil(startup.unanswered(at: 1000))
    XCTAssertEqual(startup.noApplication(at: 1000), .screenChanged)
    XCTAssertEqual(AccessibilityReadError.screenChanged.code, "screen-changed")
    XCTAssertEqual(AccessibilityReadError.noApplication.code, "accessibility-starting")
    XCTAssertEqual(AccessibilityReadError.tooSlow(seconds: 10).code, "accessibility-timeout")
  }

  /// Revue MA1 : une application rendue puis une lecture trop lente, c'est un délai dépassé — pas
  /// une mise en route (qui finirait en lecture indisponible).
  func testAnApplicationFoundThenTooSlowIsATimeoutNotAStartup() throws {
    let fake = FakeAccessibility()
    fake.step = 4
    fake.nodes = ["app": [45: 1, 8: ["a", "b", "c"]]]
    var tree = AccessibilityTree(source: fake, now: { fake.time })
    var startup = AccessibilityStartup(limit: 60)
    startup.asked(at: 0)
    var thrown: Error?
    XCTAssertThrowsError(try tree.read()) { thrown = $0 }
    XCTAssertTrue(tree.foundApplication)
    // Même à 200 s de la première question : la mise en route est finie, l'erreur reste un délai.
    let error = startup.failure(try XCTUnwrap(thrown), foundApplication: tree.foundApplication, silent: false, at: 200)
    XCTAssertEqual(error as? AccessibilityReadError, .tooSlow(seconds: 10))
    XCTAssertEqual((error as? AccessibilityReadError)?.code, "accessibility-timeout")
    XCTAssertTrue(startup.ready)

    // Sans application rendue : délai pendant la mise en route → « démarre encore », puis borné.
    var fresh = AccessibilityStartup(limit: 60)
    fresh.asked(at: 0)
    let silent = NSError(domain: "fake", code: 2)
    XCTAssertEqual(fresh.failure(silent, foundApplication: false, silent: true, at: 30) as? AccessibilityReadError, .noApplication)
    XCTAssertEqual(
      fresh.failure(AccessibilityReadError.tooSlow(seconds: 10), foundApplication: false, silent: false, at: 61)
        as? AccessibilityReadError, .notStarted(seconds: 61))
    // Autre erreur (cadriciel, requête refusée) : telle quelle.
    XCTAssertEqual((fresh.failure(silent, foundApplication: false, silent: false, at: 30) as NSError).code, 2)
    XCTAssertFalse(fresh.ready)
  }

  func testASourceErrorStopsTheRead() {
    let fake = FakeAccessibility()
    fake.nodes = ["app": [45: 1, 8: ["a"]]]
    fake.failOn = "a"
    XCTAssertThrowsError(try read(fake)) { error in
      XCTAssertEqual((error as NSError).code, 2)
    }
  }
}
