// Essais de l'aide native sans simulateur (fiche 337) : attente d'image et clavier.
import Foundation
import HelperCore
import XCTest

final class ChangeWaiterTests: XCTestCase {
  /// Cas 1 : l'écran change (une image présentée 30 ms après) → la main revient dès ce changement.
  func testReturnsAsSoonAsTheScreenChanges() {
    let frames = FrameSignal()
    let screen = LockedValue<UInt64>(1)
    DispatchQueue.global().asyncAfter(deadline: .now() + 0.03) {
      screen.set(2)
      frames.signal()
    }
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 1, frames: frames) { screen.get() }
    XCTAssertTrue(changed)
    XCTAssertGreaterThanOrEqual(waited, 0.025)
    XCTAssertLessThan(waited, 0.09)
  }

  /// Cas 2 : rien ne change → la main revient au bout de l'attente bornée (100 ms), sans erreur.
  func testReturnsAtTheBoundWhenNothingChanges() {
    let frames = FrameSignal()
    let (changed, waited) = waitForChange(from: 7, timeout: 0.1, frames: frames) { 7 }
    XCTAssertFalse(changed)
    XCTAssertGreaterThanOrEqual(waited, 0.1)
    XCTAssertLessThan(waited, 0.2)
  }

  /// Sans rappel d'images : le sondage voit le changement quand même.
  func testPollingSeesAChangeWithoutFrameCallbacks() {
    let frames = FrameSignal()
    let start = Date()
    let (changed, waited) = waitForChange(from: 1, timeout: 0.1, poll: 0.008, frames: frames) {
      Date().timeIntervalSince(start) > 0.02 ? 2 : 1
    }
    XCTAssertTrue(changed)
    XCTAssertLessThan(waited, 0.06)
  }

  /// Écran illisible avant le geste : pas d'attente.
  func testNoFingerprintNoWait() {
    let (changed, waited) = waitForChange(from: nil, timeout: 0.1, frames: FrameSignal()) { 1 }
    XCTAssertFalse(changed)
    XCTAssertEqual(waited, 0)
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
