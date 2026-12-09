// Gestes, clavier et boutons par le service tactile `dtuhidd`, un seul doigt. Coordonnées en
// points de l'interface, ramenées au panneau non tourné puis normalisées sur l'écran (comme idb ;
// rotation et écran du Duo : fiche 343). Toutes les
// méthodes sont appelées sur la file des gestes : l'ordre d'appel est celui d'envoi.
//
// Fin d'un geste : la barrière XPC dit que `dtuhidd` l'a lu, pas que l'écran a changé. Le geste
// attend donc ensuite que l'écran diffère de ce qu'il était juste avant le dernier évènement, au
// plus `settleTimeout` (rien ne change : la main est rendue quand même).
import CSimBridge
import Foundation
import HelperCore
import IdbSubset
import XPC

struct Settled {
  var changed: Bool
  var waited: TimeInterval
  var result: [String: Any] { ["settled": changed, "settleMs": (waited * 1000).rounded()] }
}

final class Touch: @unchecked Sendable {
  private let device: BSDevice
  private let screen: Screen
  private var connection: DTUHIDConnection?
  private var contactDown = false
  private var contactInterruptions = 0
  private let scale: Double
  /// Cible tactile de l'écran affiché (fiche 343) : 0 sur un appareil à un écran (le défaut du
  /// service), le numéro du service tactile de l'écran sur l'iPhone Duo.
  private let targetLock = NSLock()
  private var target: UInt64 = 0
  var settleTimeout: TimeInterval = 0.1
  /// Durée d'appui d'une touche : en deçà de 20 ms, des touches se perdent (mesuré, fiche 337).
  var keyHold: TimeInterval = Double(ProcessInfo.processInfo.environment["BOBINE_KEY_HOLD_MS"] ?? "20").map { $0 / 1000 } ?? 0

  private let universalHIDService = "com.apple.coredevice.feature.remote.universalhidservice"
  /// Identifiant du clavier matériel, après celui du jeu par défaut de `dtuhidd` (0x200), comme idb.
  private let hardwareKeyboardID: UInt64 = 0x201

  /// Pas des balayages : 60 points par seconde, comme l'affichage.
  private let stepInterval = 1.0 / 60.0

  init(device: BSDevice, screen: Screen) {
    self.device = device
    self.screen = screen
    scale = screen.scale
  }

  /// Écran visé par les touches suivantes (appelé quand l'écran affiché change).
  func setTarget(_ value: UInt64) {
    targetLock.withLock { target = value }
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

  /// Point en points de l'interface (ce que voient Bobine et l'agent) → point normalisé du panneau
  /// non tourné, que lit le numériseur (fiche 343).
  private func normalized(_ point: CGPoint) -> DigitizerPoint {
    let panel = screen.panelGeometry()
    guard scale > 0 else { return DigitizerPoint(x: 0, y: 0) }
    let interface = panel.rotation.interfaceSize(panelWidth: panel.width / scale, panelHeight: panel.height / scale)
    let p = panel.rotation.normalizedPanelPoint(
      x: Double(point.x), y: Double(point.y), interfaceWidth: interface.width, interfaceHeight: interface.height)
    return DigitizerPoint(x: p.x, y: p.y)
  }

  private func send(_ type: DigitizerEventType, _ point: CGPoint) throws {
    try ready().send(
      messageType: "IndigoDigitizerEvent",
      payload: IndigoDigitizerEvent(
        pointOne: normalized(point), eventType: type, target: targetLock.withLock { target }))
  }

  private func key(_ usage: UInt64, _ state: HIDButtonState) throws {
    try ready().send(
      messageType: "IndigoKeyboardButtonEvent", payload: IndigoKeyboardButtonEvent(usageCode: usage, state: state))
  }

  /// `dtuhidd` a lu tout ce qui précède, puis l'écran a changé (ou le délai est passé).
  private func settle(from before: UInt64?) throws -> Settled {
    try ready().barrier(timeout: 3)
    let (changed, waited) = screen.waitForChange(from: before, timeout: settleTimeout)
    return Settled(changed: changed, waited: waited)
  }

  func tap(_ point: CGPoint, hold: Double) throws -> Settled {
    if contactDown { try up(point) }
    var before = screen.fingerprint()
    try send(.start, point)
    if hold > 0 {
      Thread.sleep(forTimeInterval: hold)
      before = screen.fingerprint()
    }
    try send(.end, point)
    return try settle(from: before)
  }

  func swipe(from: CGPoint, to: CGPoint, duration: Double) throws -> Settled {
    if contactDown { try up(from) }
    try send(.start, from)
    let steps = max(Int((duration / stepInterval).rounded()), 1)
    let start = Date()
    for step in 1...steps {
      let t = Double(step) / Double(steps)
      let wait = start.addingTimeInterval(duration * t).timeIntervalSinceNow
      if wait > 0 { Thread.sleep(forTimeInterval: wait) }
      try send(.position, CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t))
    }
    let before = screen.fingerprint()
    try send(.end, to)
    return try settle(from: before)
  }

  func down(_ point: CGPoint) throws {
    if contactDown { try send(.end, point) }
    contactDown = false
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

  /// Le doigt posé est oublié sans relâchement (appareil arrêté ou redémarré).
  func forgetContact() {
    contactDown = false
  }

  /// Un doigt est-il posé (toucher du panneau en cours) ? Lu sur la file des gestes.
  var hasContact: Bool { contactDown }

  /// Texte au clavier américain (sans table de disposition).
  func type(_ text: String) throws -> Settled {
    let strokes = try text.map { c -> KeyStroke in
      let (usage, shift) = try USKeyboard.usage(for: c)
      return KeyStroke(usage: UInt8(usage), shift: shift)
    }
    return try type(strokes)
  }

  /// Frappes déjà traduites pour la disposition de l'appareil (fiche 338) : Maj et Option gauches
  /// tenus autour de la touche.
  func type(_ strokes: [KeyStroke]) throws -> Settled {
    var before = screen.fingerprint()
    for (index, stroke) in strokes.enumerated() {
      if index == strokes.count - 1 { before = screen.fingerprint() }
      if stroke.shift { try key(USKeyboard.leftShift, .down) }
      if stroke.option { try key(USKeyboard.leftOption, .down) }
      try key(UInt64(stroke.usage), .down)
      Thread.sleep(forTimeInterval: keyHold)
      try key(UInt64(stroke.usage), .up)
      if stroke.option { try key(USKeyboard.leftOption, .up) }
      if stroke.shift { try key(USKeyboard.leftShift, .up) }
    }
    return try settle(from: before)
  }

  /// ⌘V. Les combinaisons ne passent pas par le clavier logiciel du service tactile : un clavier
  /// matériel est attaché le temps du collage par le service « universal HID » de `dtuhidd` (comme
  /// idb, MIT), puis détaché (la connexion fermée le retire, et le clavier logiciel revient).
  func paste() throws -> Settled {
    let before = screen.fingerprint()
    let keyboard = try DTUHIDConnection.open(device: device, service: universalHIDService)
    defer { keyboard.cancel() }
    let created = try keyboard.request(
      try XPCEncoder().encode(
        UniversalHIDMessage(payload: .createService(.hardwareKeyboard(serviceID: hardwareKeyboardID)))),
      timeout: 4)
    let serviceID = xpc_dictionary_get_uint64(created, "serviceID")
    guard serviceID == hardwareKeyboardID else {
      throw HIDError.unreachable("dtuhidd created keyboard service \(serviceID), not \(hardwareKeyboardID)")
    }
    let command = UInt32(USKeyboard.leftCommand)
    let v = UInt32(USKeyboard.v)
    for keys in [[command], [command, v], [command], []] as [Set<UInt32>] {
      try keyboard.sendRaw(
        try XPCEncoder().encode(
          UniversalHIDMessage(payload: .send(report: UniversalHIDKeyboardReport(keys: keys).data, serviceID: serviceID))))
      Thread.sleep(forTimeInterval: keyHold)
    }
    // Barrière : l'envoi est lu avant de fermer la connexion (qui détache le clavier).
    _ = try? keyboard.request(
      try XPCEncoder().encode(UniversalHIDMessage(payload: .send(report: UniversalHIDKeyboardReport().data, serviceID: serviceID))),
      timeout: 0.5)
    return try settle(from: before)
  }

  func button(_ name: String) throws -> Settled {
    let (page, code) = try HardwareButtons.usage(name)
    let before = screen.fingerprint()
    for press in 0..<(name == "apple-pay" ? 2 : 1) {
      if press > 0 { Thread.sleep(forTimeInterval: 0.15) }
      try ready().send(
        messageType: "IndigoButtonEvent", payload: IndigoButtonEvent(usagePage: page, usageCode: code, state: .down))
      Thread.sleep(forTimeInterval: 0.05)
      try ready().send(
        messageType: "IndigoButtonEvent", payload: IndigoButtonEvent(usagePage: page, usageCode: code, state: .up))
    }
    return try settle(from: before)
  }
}
