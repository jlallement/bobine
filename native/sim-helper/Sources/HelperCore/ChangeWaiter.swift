// Attente d'un changement d'écran après un geste (fiche 337, condition 1 de l'étape 3) : l'écran
// diffère-t-il de son empreinte d'avant le dernier évènement ? On regarde à chaque image présentée
// par le simulateur (rappel « frame »), et toutes les `poll` secondes sans rappel ; au bout de
// `timeout`, on rend la main quand même (`changed` faux). Code de Bobine.
//
// L'horloge et l'arrivée des images passent par `FrameClock` : l'aide emploie `FrameSignal`
// (horloge monotone, rappels du simulateur) ; les essais, une fausse horloge avancée à la main
// (aucune durée réelle mesurée, fiche 326).
import Foundation

/// Horloge et images présentées, que l'attente surveille.
public protocol FrameClock: AnyObject {
  /// Secondes d'une horloge monotone.
  func now() -> TimeInterval
  /// Attend une image présentée après cet appel, au plus jusqu'à `deadline` (même horloge). Rend
  /// vrai si une image est arrivée.
  @discardableResult func waitForFrame(until deadline: TimeInterval) -> Bool
}

/// Compteur des images présentées par le simulateur, sur l'horloge monotone du système.
public final class FrameSignal: FrameClock, @unchecked Sendable {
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

  public func now() -> TimeInterval { ProcessInfo.processInfo.systemUptime }

  @discardableResult public func waitForFrame(until deadline: TimeInterval) -> Bool {
    condition.lock()
    defer { condition.unlock() }
    let seen = presented
    while presented == seen {
      let remaining = deadline - now()
      if remaining <= 0 || !condition.wait(until: Date(timeIntervalSinceNow: remaining)) { break }
    }
    return presented != seen
  }
}

/// Attend que `fingerprint()` diffère de `before`, au plus `timeout` secondes. Sans empreinte de
/// départ (écran illisible), rend la main tout de suite ; une empreinte illisible en cours d'attente
/// compte comme « pas changé ». Rend si un changement a été vu, et le temps attendu.
public func waitForChange(
  from before: UInt64?, timeout: TimeInterval, poll: TimeInterval = 0.008, frames: FrameClock,
  fingerprint: () -> UInt64?
) -> (changed: Bool, waited: TimeInterval) {
  guard let before else { return (false, 0) }
  let start = frames.now()
  let deadline = start + timeout
  while true {
    if let now = fingerprint(), now != before { return (true, frames.now() - start) }
    let now = frames.now()
    if now >= deadline { return (false, now - start) }
    frames.waitForFrame(until: min(deadline, now + poll))
  }
}

/// Attend que l'écran soit au repos : aucune image présentée pendant `quiet` secondes, au plus
/// `timeout` secondes (fiche 343 : fin de l'animation de rotation d'iOS, ≈ 0,5 s, avant de rendre
/// la main, pour qu'une capture ou une lecture qui suit voie l'écran tourné). Sans rappels
/// d'images, l'écran paraît au repos au bout de `quiet`. Rend si le repos a été atteint, et le
/// temps attendu.
public func waitForQuiet(quiet: TimeInterval, timeout: TimeInterval, frames: FrameClock) -> (
  quiet: Bool, waited: TimeInterval
) {
  let start = frames.now()
  let deadline = start + timeout
  // Échéance du repos, calculée une fois par image (pas de différence de flottants à comparer).
  var quietAt = start + quiet
  while true {
    let now = frames.now()
    if now >= quietAt { return (true, now - start) }
    if now >= deadline { return (false, now - start) }
    if frames.waitForFrame(until: min(deadline, quietAt)) { quietAt = frames.now() + quiet }
  }
}
