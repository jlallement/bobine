// Écran affiché d'un appareil à plusieurs écrans (iPhone Duo, fiche 343) : l'aide montre l'écran
// allumé, relu par `displayinfo` au démarrage, à chaque changement de propriétés d'un écran,
// avant une capture ou une lecture, et toutes les 250 ms pendant un changement de posture (aucun
// rappel ne signale à coup sûr le changement d'écran allumé), et vise ses touches sur lui. La posture (charnière) se choisit ; l'écran allumé en découle.
import Foundation
import HelperCore

enum PostureError: Error, CustomStringConvertible {
  case noHinge

  var code: String { "no-hinge" }
  var description: String { "this simulator has a single screen and no hinge" }
}

final class DisplayFollower: @unchecked Sendable {
  private let screen: Screen
  private let control: DeviceControl
  private let touch: Touch
  /// Une relecture à la fois (démarrage, rappels, posture).
  private let followLock = NSLock()
  private let queue = DispatchQueue(label: "bobine.displays", qos: .userInitiated)
  private let pendingLock = NSLock()
  private var pending = false
  private var targets: [String: UInt32]?
  /// Attente bornée du changement d'écran allumé après un mouvement de la charnière : de 2 à
  /// 10 s selon les fois (relevé le 2026-12-09, Xcode 27.2) ; au-delà, la réponse dit que l'écran
  /// n'a pas encore changé.
  static let postureTimeout: TimeInterval = 20
  /// Relecture de `displayinfo` pendant cette attente.
  static let posturePoll: TimeInterval = 0.25

  init(screen: Screen, control: DeviceControl, touch: Touch) {
    self.screen = screen
    self.control = control
    self.touch = touch
  }

  var multiScreen: Bool { screen.screenCount > 1 }

  /// Relit l'écran allumé et l'affiche (touches comprises). Aucun ou plusieurs écrans allumés :
  /// l'écran affiché ne change pas. Rend l'écran allumé lu.
  @discardableResult
  func follow() throws -> DisplayState? {
    guard multiScreen else { return nil }
    return try followLock.withLock {
      let states = try control.displays()
      screen.setPrimary(Set(states.filter(\.primary).map(\.uniqueId)))
      guard let lit = DisplayState.lit(states) else {
        log("displays: no single lit screen (\(states.map { "\($0.name):\($0.active):\($0.lit)" }))")
        return nil
      }
      guard let index = screen.screenIdentities.firstIndex(where: { $0.uniqueId == lit.uniqueId }) else {
        log("displays: lit screen \(lit.name) is not a display port")
        return lit
      }
      if targets == nil, !lit.primary {
        do {
          targets = try control.touchTargets()
        } catch {
          log("displays: touch targets unavailable: \(error)")
        }
      }
      touch.setTarget(UInt64(HIDServiceInfo.touchTarget(for: lit, in: targets ?? [:])))
      screen.select(index: index)
      return lit
    }
  }

  /// Relit l'écran allumé avant une capture ou une lecture (appareil à plusieurs écrans) ; un échec
  /// garde l'écran affiché et se dit une fois au journal par type d'échec (relecture 343, m2).
  func followOrLog(_ context: String) {
    guard multiScreen else { return }
    do { try follow() } catch { logOnce("follow-\(context)-\(type(of: error))", "displays: lit screen not re-read before \(context): \(error)") }
  }

  /// Relecture plus tard, sans empilement (rappels de propriétés en rafale).
  func followSoon() {
    let start = pendingLock.withLock { () -> Bool in
      defer { pending = true }
      return !pending
    }
    guard start else { return }
    queue.async { [weak self] in
      guard let self else { return }
      self.pendingLock.withLock { self.pending = false }
      do { try self.follow() } catch { log("displays: \(error)") }
    }
  }

  /// Met la charnière dans la posture demandée, puis attend que l'écran allumé change, au plus
  /// `postureTimeout`. Fermé allume l'écran principal (extérieur), ouvert l'autre : si c'est déjà
  /// le cas, pas d'attente. Entrouvert : iOS choisit, on attend un changement ou la limite.
  func posture(_ posture: Posture) throws -> [String: Any] {
    guard multiScreen else { throw PostureError.noHinge }
    let before = try follow()
    let beforeIndex = screen.selectedIndex
    try control.setHinge(degrees: posture.angle)
    let expectedPrimary: Bool? = posture == .closed ? true : posture == .open ? false : nil
    var waited = false
    if expectedPrimary == nil || before?.primary != expectedPrimary {
      waited = true
      // Aucun rappel ne signale le changement d'écran allumé (relevé le 2026-12-09) : `displayinfo`
      // est relu toutes les 250 ms (ou plus tôt à un changement de vue), jusqu'à la limite.
      let deadline = ProcessInfo.processInfo.systemUptime + Self.postureTimeout
      var sequence = screen.viewSequence
      while screen.selectedIndex == beforeIndex {
        let now = ProcessInfo.processInfo.systemUptime
        if now >= deadline { break }
        _ = screen.waitForView(after: sequence, until: min(deadline, now + Self.posturePoll))
        sequence = screen.viewSequence
        try follow()
      }
    }
    // Relecture finale : juste même sans changement vu pendant l'attente.
    let after = try follow()
    // Nouvel écran : iOS y installe encore l'interface, et la tourne parfois ≈ 0,9 s plus tard
    // (relevé) ; la main revient après 1,2 s de repos de l'écran (au plus 3 s), pour qu'une capture
    // qui suit soit juste.
    if screen.selectedIndex != beforeIndex { _ = screen.waitForQuiet(quiet: 1.2, timeout: 3) }
    let view = screen.view()
    return [
      "posture": posture.rawValue, "changed": screen.selectedIndex != beforeIndex, "waited": waited,
      "lit": after?.name ?? NSNull(), "screen": view.message,
    ]
  }
}
