// Verrou des rotations et barrière « doigt posé » (fiche 343, essais ajoutés par la fiche 346).
// Sans simulateur ; ordre prouvé par les files, jamais par une attente.
import Foundation
import HelperCore
import XCTest

/// Valeur partagée entre files, sous verrou.
private final class Shared<T>: @unchecked Sendable {
  private let lock = NSLock()
  private var value: T
  init(_ value: T) { self.value = value }
  func get() -> T { lock.withLock { value } }
  func set(_ new: T) { lock.withLock { value = new } }
  func update(_ change: (inout T) -> Void) { lock.withLock { change(&value) } }
}

final class TurnGateTests: XCTestCase {
  func testSecondTurnRefusedNeverQueued() {
    let gate = TurnGate(recording: { false })
    XCTAssertNil(gate.beginTurn())
    XCTAssertTrue(gate.isTurning)
    XCTAssertEqual(gate.beginTurn(), "turning")
    gate.endTurn()
    XCTAssertFalse(gate.isTurning)
    XCTAssertNil(gate.beginTurn())
  }

  func testTurnRefusedWhileRecordingOrStarting() {
    let recording = Shared(true)
    let gate = TurnGate(recording: { recording.get() })
    XCTAssertEqual(gate.beginTurn(), "recording")
    XCTAssertFalse(gate.isTurning)
    recording.set(false)
    XCTAssertTrue(gate.beginRecord())
    XCTAssertEqual(gate.beginTurn(), "recording", "départ d'enregistrement en cours")
    gate.endRecordStart()
    XCTAssertNil(gate.beginTurn())
  }

  func testRecordRefusedWhileTurning() {
    let gate = TurnGate(recording: { false })
    XCTAssertNil(gate.beginTurn())
    XCTAssertFalse(gate.beginRecord())
    gate.endTurn()
    XCTAssertTrue(gate.beginRecord())
  }

  /// Beaucoup de demandes en même temps : une seule rotation passe, jamais deux.
  func testOnlyOneTurnAmongConcurrentRequests() {
    let gate = TurnGate(recording: { false })
    let count = Shared(0)
    DispatchQueue.concurrentPerform(iterations: 64) { _ in
      if gate.beginTurn() == nil { count.update { $0 += 1 } }
    }
    XCTAssertEqual(count.get(), 1)
  }

  /// Un appui mis en file juste avant la rotation est vu par la barrière ; puis son relâchement.
  func testBarrierSeesGesturesAlreadyQueued() {
    let gestures = DispatchQueue(label: "test.gestures")
    let hold = DispatchSemaphore(value: 0)
    let contact = Shared(false)
    // La file est tenue : l'appui y attend, comme un geste en cours d'envoi.
    gestures.async { hold.wait() }
    gestures.async { contact.set(true) }
    // Lâchée depuis une autre file : la barrière, appelée tout de suite, attend l'appui.
    DispatchQueue.global().async { hold.signal() }
    XCTAssertTrue(ContactBarrier.fingerDown(after: gestures, { contact.get() }))
    gestures.async { contact.set(false) }
    XCTAssertFalse(ContactBarrier.fingerDown(after: gestures, { contact.get() }))
  }
}
