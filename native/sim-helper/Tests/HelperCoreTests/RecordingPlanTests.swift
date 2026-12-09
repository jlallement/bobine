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
  func testTimelineIsDueOneFramePerThirtieth() {
    var timeline = FrameTimeline(start: 100)
    XCTAssertEqual(timeline.due(at: 100), 1, "première image tout de suite")
    XCTAssertEqual(timeline.appended(), 0)
    XCTAssertEqual(timeline.due(at: 100.02), 0, "rien avant 1/30 s")
    XCTAssertEqual(timeline.due(at: 100.034), 1)
    XCTAssertEqual(timeline.appended(), 1)
    XCTAssertEqual(timeline.due(at: 99), 0, "horloge en arrière : rien")
  }

  func testTimelineCatchesUpWithoutSkippingIndexes() {
    var timeline = FrameTimeline(start: 0)
    _ = timeline.appended()
    // Encodeur en retard d'une demi-seconde : 15 images dues, ajoutées une à une, indices suivis.
    XCTAssertEqual(timeline.due(at: 0.5), 15)
    var indexes: [Int64] = []
    for _ in 0..<15 { indexes.append(timeline.appended()) }
    XCTAssertEqual(indexes, Array(1...15))
    XCTAssertEqual(timeline.due(at: 0.5), 0)
    XCTAssertEqual(timeline.durationMs, 533)
  }
}
