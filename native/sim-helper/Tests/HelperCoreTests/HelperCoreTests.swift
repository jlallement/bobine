// Essais de l'aide native sans simulateur (fiche 337) : attente d'image et clavier. Aucune durée
// réelle n'y est mesurée (fiche 326) : l'attente tourne sur une fausse horloge.
import Foundation
import HelperCore
import XCTest

/// Fausse horloge : le temps n'avance que dans `waitForFrame`, jusqu'à la prochaine image prévue
/// (`frameTimes`) ou, sans image, jusqu'à la borne demandée.
final class FakeFrames: FrameClock {
  private(set) var time: TimeInterval = 0
  private var frameTimes: [TimeInterval]
  private(set) var waits: [TimeInterval] = []

  init(frames: [TimeInterval] = []) { frameTimes = frames.sorted() }

  func now() -> TimeInterval { time }

  @discardableResult func waitForFrame(until deadline: TimeInterval) -> Bool {
    waits.append(deadline)
    if let next = frameTimes.first(where: { $0 > time && $0 <= deadline }) {
      time = next
      return true
    }
    time = max(time, deadline)
    return false
  }
}

final class ChangeWaiterTests: XCTestCase {
  /// L'écran change avec une image présentée à 30 ms → la main revient à cet instant, sans attendre
  /// le sondage (1 s) ni la borne (100 ms).
  func testReturnsAsSoonAsTheScreenChanges() {
    let clock = FakeFrames(frames: [0.03])
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 1, frames: clock) {
      clock.time >= 0.03 ? 2 : 1
    }
    XCTAssertTrue(changed)
    XCTAssertEqual(waited, 0.03, accuracy: 1e-9)
    XCTAssertEqual(clock.waits, [0.1])
  }

  /// Une image sans changement ne rend pas la main ; la suivante, qui change l'écran, oui.
  func testFramesWithoutChangeKeepWaiting() {
    let clock = FakeFrames(frames: [0.01, 0.02, 0.05])
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 1, frames: clock) {
      clock.time >= 0.05 ? 2 : 1
    }
    XCTAssertTrue(changed)
    XCTAssertEqual(waited, 0.05, accuracy: 1e-9)
    XCTAssertEqual(clock.waits.count, 3)
  }

  /// Rien ne change → la main revient exactement à la borne (100 ms), après un sondage toutes les
  /// 8 ms, jamais au-delà de la borne.
  func testReturnsAtTheBoundWhenNothingChanges() {
    let clock = FakeFrames()
    let (changed, waited) = waitForChange(from: 7, timeout: 0.1, poll: 0.008, frames: clock) { 7 }
    XCTAssertFalse(changed)
    XCTAssertEqual(waited, 0.1, accuracy: 1e-9)
    XCTAssertEqual(clock.waits.count, 13)
    XCTAssertEqual(clock.waits.last ?? 0, 0.1, accuracy: 1e-9)
    XCTAssertTrue(clock.waits.allSatisfy { $0 <= 0.1 + 1e-9 })
  }

  /// Sans rappel d'images : le sondage voit le changement (à 20 ms) au tour suivant (24 ms).
  func testPollingSeesAChangeWithoutFrameCallbacks() {
    let clock = FakeFrames()
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 0.008, frames: clock) {
      clock.time >= 0.02 ? 2 : 1
    }
    XCTAssertTrue(changed)
    XCTAssertEqual(waited, 0.024, accuracy: 1e-9)
    XCTAssertEqual(clock.waits.count, 3)
  }

  /// Déjà changé au départ : aucune attente.
  func testAlreadyChanged() {
    let clock = FakeFrames()
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, frames: clock) { 2 }
    XCTAssertTrue(changed)
    XCTAssertEqual(waited, 0)
    XCTAssertEqual(clock.waits, [])
  }

  /// Écran illisible avant le geste : pas d'attente.
  func testNoFingerprintNoWait() {
    let clock = FakeFrames()
    let (changed, waited) = waitForChange(from: nil, timeout: 0.1, frames: clock) { 1 }
    XCTAssertFalse(changed)
    XCTAssertEqual(waited, 0)
    XCTAssertEqual(clock.waits, [])
  }

  /// Écran illisible pendant l'attente : compte comme « pas changé », jusqu'à ce qu'il se relise
  /// changé.
  func testUnreadableScreenDuringTheWaitIsNotAChange() {
    let clock = FakeFrames(frames: [0.01, 0.04])
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 1, frames: clock) {
      clock.time >= 0.04 ? 2 : (clock.time >= 0.01 ? nil : 1)
    }
    XCTAssertTrue(changed)
    XCTAssertEqual(waited, 0.04, accuracy: 1e-9)
  }

  /// Écran illisible jusqu'au bout : la borne, sans changement.
  func testUnreadableScreenUntilTheBound() {
    let clock = FakeFrames(frames: [0.01])
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 1, frames: clock) {
      clock.time >= 0.01 ? nil : 1
    }
    XCTAssertFalse(changed)
    XCTAssertEqual(waited, 0.1, accuracy: 1e-9)
  }
}

/// `FrameSignal`, la vraie horloge : on n'y mesure aucune durée, seulement ce que l'attente rend.
final class FrameSignalTests: XCTestCase {
  /// Une image signalée par un autre fil réveille l'attente (vrai). Le fil signale jusqu'à ce que
  /// l'attente ait rendu la main : pas de course avec le début de l'attente.
  func testASignalWakesTheWait() {
    let frames = FrameSignal()
    let done = LockedValue(false)
    let signaller = Thread {
      while !done.get() {
        frames.signal()
        Thread.sleep(forTimeInterval: 0.001)
      }
    }
    signaller.start()
    let woke = frames.waitForFrame(until: frames.now() + 3600)
    done.set(true)
    XCTAssertTrue(woke)
  }

  /// Sans image : faux à la borne ; une borne déjà passée rend faux sans attendre.
  func testNoSignalReturnsFalse() {
    let frames = FrameSignal()
    XCTAssertFalse(frames.waitForFrame(until: frames.now() + 0.01))
    XCTAssertFalse(frames.waitForFrame(until: frames.now() - 1))
  }

  /// Une image signalée avant l'attente ne compte pas : seule une image après l'appel réveille.
  func testAnEarlierSignalDoesNotCount() {
    let frames = FrameSignal()
    frames.signal()
    XCTAssertFalse(frames.waitForFrame(until: frames.now() + 0.01))
  }
}

final class KeyboardTests: XCTestCase {
  func testUSLayout() throws {
    XCTAssertEqual(try USKeyboard.usage(for: "a").usage, 0x04)
    XCTAssertEqual(try USKeyboard.usage(for: "A").shift, true)
    XCTAssertEqual(try USKeyboard.usage(for: "0").usage, 0x27)
    XCTAssertEqual(try USKeyboard.usage(for: "!").usage, 0x1E)
    XCTAssertThrowsError(try USKeyboard.usage(for: "é"))
  }

  func testButtons() throws {
    XCTAssertEqual(try HardwareButtons.usage("home").code, 0x40)
    XCTAssertThrowsError(try HardwareButtons.usage("volume"))
  }
}

final class LockedValue<Value>: @unchecked Sendable {
  private let lock = NSLock()
  private var value: Value
  init(_ value: Value) { self.value = value }
  func get() -> Value { lock.withLock { value } }
  func set(_ new: Value) { lock.withLock { value = new } }
}
