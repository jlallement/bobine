// Attente d'un changement d'écran après un geste (fiche 337, condition 1 de l'étape 3) : l'écran
// diffère-t-il de son empreinte d'avant le dernier évènement ? On regarde à chaque image présentée
// par le simulateur (rappel « frame »), et toutes les `poll` secondes sans rappel ; au bout de
// `timeout`, on rend la main quand même (`changed` faux). Code de Bobine.
import Foundation

/// Compteur des images présentées, que l'attente surveille.
public final class FrameSignal: @unchecked Sendable {
  private let condition = NSCondition()
  private var presented: UInt64 = 0

  public init() {}

  /// Une image vient d'être présentée.
  public func signal() {
    condition.lock()
    presented &+= 1
    condition.broadcast()
    condition.unlock()
  }

  /// Attend une image après `seen`, au plus jusqu'à `deadline`.
  func wait(until deadline: Date) {
    condition.lock()
    let seen = presented
    while presented == seen, condition.wait(until: deadline) {}
    condition.unlock()
  }
}

/// Attend que `fingerprint()` diffère de `before`, au plus `timeout` secondes. Sans empreinte de
/// départ (écran illisible), rend la main tout de suite. Rend si un changement a été vu, et le temps
/// attendu.
public func waitForChange(
  from before: UInt64?, timeout: TimeInterval, poll: TimeInterval = 0.008, frames: FrameSignal,
  fingerprint: () -> UInt64?
) -> (changed: Bool, waited: TimeInterval) {
  let start = Date()
  guard let before else { return (false, 0) }
  let deadline = start.addingTimeInterval(timeout)
  while true {
    if let now = fingerprint(), now != before { return (true, -start.timeIntervalSinceNow) }
    if Date() >= deadline { return (false, -start.timeIntervalSinceNow) }
    frames.wait(until: min(deadline, Date().addingTimeInterval(poll)))
  }
}
