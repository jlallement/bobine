// Rotation ou posture en cours, et enregistrement qui démarre (fiche 343, relecture M2-M3) :
// vérifiés et posés ensemble sous un seul verrou, à l'arrivée de la requête (dans l'ordre reçu).
// Une rotation ne se met jamais en file derrière une autre : elle est refusée ; un enregistrement
// ne démarre pas pendant qu'elle tourne, ni elle pendant qu'il démarre ou tourne. Dans `HelperCore`
// pour être essayé par `swift test` (fiche 346).
import Foundation

public final class TurnGate: @unchecked Sendable {
  private let lock = NSLock()
  private var turning = false
  private var recordStarting = false
  /// Un enregistrement tourne (lu sous le verrou, avec le reste).
  private let recording: () -> Bool

  public init(recording: @escaping () -> Bool) {
    self.recording = recording
  }

  /// Réserve pour une rotation ou une posture ; rend le code du refus (`turning`, `recording`),
  /// sinon `nil`.
  public func beginTurn() -> String? {
    lock.withLock {
      if turning { return "turning" }
      if recordStarting || recording() { return "recording" }
      turning = true
      return nil
    }
  }

  public func endTurn() { lock.withLock { turning = false } }

  /// Réserve pour démarrer un enregistrement ; `false` pendant une rotation ou une posture.
  public func beginRecord() -> Bool {
    lock.withLock {
      if turning { return false }
      recordStarting = true
      return true
    }
  }

  public func endRecordStart() { lock.withLock { recordStarting = false } }

  public var isTurning: Bool { lock.withLock { turning } }
}

/// Barrière « doigt posé » d'une rotation (fiche 343) : l'état du doigt est lu **sur la file des
/// gestes**, après les gestes déjà en file. Un appui envoyé juste avant la rotation est donc vu,
/// et un relâchement aussi.
public enum ContactBarrier {
  public static func fingerDown(after gestures: DispatchQueue, _ hasContact: () -> Bool) -> Bool {
    gestures.sync(execute: hasContact)
  }
}
