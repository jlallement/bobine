// Enregistrement vidéo (fiche 342) : taille, débit, bornes de durée, cadence des images et instants
// dans la vidéo, sans encodeur ni simulateur. Aucune durée réelle mesurée (horloge donnée).
import HelperCore
import XCTest

final class RecordingPlanTests: XCTestCase {
  /// H.264 4:2:0 : taille paire ; une colonne de bord au plus est coupée (iPhone 17 Pro : 1206 ×
  /// 2622 reste tel quel ; un écran impair perd une colonne).
  func testVideoSizeIsEven() {
    XCTAssertTrue(RecordingPlan.videoSize(width: 1206, height: 2622)! == (1206, 2622))
    XCTAssertTrue(RecordingPlan.videoSize(width: 1179, height: 2556)! == (1178, 2556))
    XCTAssertTrue(RecordingPlan.videoSize(width: 3, height: 5)! == (2, 4))
    XCTAssertNil(RecordingPlan.videoSize(width: 1, height: 100))
    XCTAssertNil(RecordingPlan.videoSize(width: 0, height: 0))
  }

  /// 0,08 bit par pixel et par image à 30 images/s, entre 1 et 10 Mbit/s.
  func testBitRateIsBounded() {
    XCTAssertEqual(RecordingPlan.bitRate(width: 1178, height: 2556), 7_226_323)
    XCTAssertEqual(RecordingPlan.bitRate(width: 2064, height: 2752), 10_000_000)
    XCTAssertEqual(RecordingPlan.bitRate(width: 100, height: 100), 1_000_000)
  }

  /// Durée demandée ramenée entre 1 s et 5 min ; absente ou illisible : 5 min.
  func testDurationIsBounded() {
    XCTAssertEqual(RecordingPlan.duration(requested: 60), 60)
    XCTAssertEqual(RecordingPlan.duration(requested: 0.2), 1)
    XCTAssertEqual(RecordingPlan.duration(requested: 9999), 300)
    XCTAssertEqual(RecordingPlan.duration(requested: nil), 300)
    XCTAssertEqual(RecordingPlan.duration(requested: .nan), 300)
  }

  /// Images présentées à 60 par seconde : une ajoutée sur deux au plus, et jamais deux prévues.
  func testCadenceKeepsAtMostThirtyPerSecond() {
    var cadence = FrameCadence()
    XCTAssertEqual(cadence.presented(at: 0), .append)
    cadence.appended(at: 0)
    guard case let .schedule(after) = cadence.presented(at: 1.0 / 60) else {
      return XCTFail("une image trop tôt doit être prévue pour la fin de l'intervalle")
    }
    XCTAssertEqual(after, 1.0 / 60, accuracy: 1e-9)
    // Pendant l'attente, les suivantes ne prévoient rien de plus (la prévue prendra la dernière).
    XCTAssertEqual(cadence.presented(at: 1.5 / 60), .alreadyScheduled)
    cadence.appended(at: 1.0 / 30)
    // Une image après plus d'un intervalle part tout de suite.
    XCTAssertEqual(cadence.presented(at: 0.1), .append)
  }

  /// Un ajout prévu raté (encodeur pas prêt) libère la prévision : la suivante se prévoit.
  func testSkippedAppendFreesTheSchedule() {
    var cadence = FrameCadence()
    cadence.appended(at: 0)
    _ = cadence.presented(at: 0.01)
    cadence.skipped()
    XCTAssertNotEqual(cadence.presented(at: 0.02), .alreadyScheduled)
  }

  /// Instants strictement croissants : une image à moins d'une milliseconde de la précédente (ou
  /// avant elle) est écartée, jamais donnée à l'encodeur.
  func testPresentationTimesStrictlyIncrease() {
    var clock = PresentationClock(start: 100)
    XCTAssertEqual(clock.time(at: 100), 0)
    XCTAssertNil(clock.time(at: 100.0005))
    XCTAssertEqual(clock.time(at: 100.5)!, 0.5, accuracy: 1e-9)
    XCTAssertNil(clock.time(at: 100.2))
    XCTAssertEqual(clock.last!, 0.5, accuracy: 1e-9)
    // Avant le départ : ramené à 0, donc écarté s'il y a déjà une image.
    var early = PresentationClock(start: 10)
    XCTAssertEqual(early.time(at: 9), 0)
  }
}
