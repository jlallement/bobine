// Gestes par le service tactile `dtuhidd`, un seul doigt. Coordonnées en points de l'appareil,
// normalisées sur l'écran (points × échelle / pixels, comme idb). Toutes les méthodes sont appelées
// sur la file des gestes : l'ordre d'appel est celui d'envoi.
import CSimBridge
import Foundation
import IdbSubset

final class Touch: @unchecked Sendable {
  private let device: BSDevice
  private var connection: DTUHIDConnection?
  private var contactDown = false
  private var contactInterruptions = 0
  private let pixels: CGSize
  private let scale: Double

  /// Pas des balayages : 60 points par seconde, comme l'affichage.
  private let stepInterval = 1.0 / 60.0

  init(device: BSDevice) {
    self.device = device
    pixels = device.screenPixels
    scale = Double(device.screenScale)
  }

  func prepare() throws {
    _ = try ready()
  }

  private func ready() throws -> DTUHIDConnection {
    if let connection, !connection.isInvalidated { return connection }
    connection?.cancel()
    contactDown = false
    let fresh = try DTUHIDConnection.connect(device: device)
    connection = fresh
    return fresh
  }

  private func normalized(_ point: CGPoint) -> DigitizerPoint {
    DigitizerPoint(
      x: min(max(point.x * scale / pixels.width, 0), 1),
      y: min(max(point.y * scale / pixels.height, 0), 1))
  }

  private func send(_ type: DigitizerEventType, _ point: CGPoint) throws {
    let connection = try ready()
    try connection.send(
      messageType: "IndigoDigitizerEvent",
      payload: IndigoDigitizerEvent(pointOne: normalized(point), eventType: type))
  }

  /// Attend que `dtuhidd` ait lu tout ce qui précède (le geste est arrivé dans l'appareil).
  private func settle() throws {
    try ready().barrier(timeout: 3)
  }

  func tap(_ point: CGPoint, hold: Double) throws {
    if contactDown { try up(point) }
    try send(.start, point)
    if hold > 0 { Thread.sleep(forTimeInterval: hold) }
    try send(.end, point)
    try settle()
  }

  func swipe(from: CGPoint, to: CGPoint, duration: Double) throws {
    if contactDown { try up(from) }
    try send(.start, from)
    let steps = max(Int((duration / stepInterval).rounded()), 1)
    let start = Date()
    for step in 1...steps {
      let t = Double(step) / Double(steps)
      let target = start.addingTimeInterval(duration * t)
      let wait = target.timeIntervalSinceNow
      if wait > 0 { Thread.sleep(forTimeInterval: wait) }
      try send(.position, CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t))
    }
    try send(.end, to)
    try settle()
  }

  func down(_ point: CGPoint) throws {
    if contactDown { try send(.end, point) }
    try send(.start, point)
    contactDown = true
    contactInterruptions = connection?.interruptions ?? 0
  }

  func move(_ point: CGPoint) throws {
    guard contactDown else { return }
    guard connection?.interruptions == contactInterruptions else {
      contactDown = false
      return
    }
    try send(.position, point)
  }

  func up(_ point: CGPoint) throws {
    guard contactDown else { return }
    contactDown = false
    try send(.end, point)
  }
}
