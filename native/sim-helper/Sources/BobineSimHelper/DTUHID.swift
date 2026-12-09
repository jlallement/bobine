// Connexion au service tactile `dtuhidd` d'un simulateur (Xcode 27, CoreSimulator ≥ 1155.4).
// Le nom du service, l'enveloppe des messages, la barrière de vie et la normalisation des
// coordonnées viennent d'idb (Meta, MIT, voir IDB_REVISION) ; la connexion est réécrite pour un
// processus qui la garde ouverte toute sa vie.
import CSimBridge
import Foundation
import IdbSubset
import XPC

enum HIDError: Error, CustomStringConvertible {
  case unreachable(String)
  case timedOut
  case invalidated

  var description: String {
    switch self {
    case let .unreachable(detail): "the simulator touch service is unreachable: \(detail)"
    case .timedOut: "the simulator touch service did not answer in time"
    case .invalidated: "the connection to the simulator touch service was lost"
    }
  }
}

final class DTUHIDConnection: @unchecked Sendable {
  static let digitizerService = "com.apple.coredevice.feature.remote.hid.digitizer"

  private let connection: xpc_connection_t
  private let serviceName: String
  private let queue = DispatchQueue(label: "bobine.dtuhid", qos: .userInteractive)
  private let lock = NSLock()
  private var invalidated = false
  private(set) var interruptions = 0

  private init(connection: xpc_connection_t, serviceName: String) {
    self.connection = connection
    self.serviceName = serviceName
    xpc_connection_set_target_queue(connection, queue)
    xpc_connection_set_event_handler(connection) { [weak self] event in
      guard let self else { return }
      if event === XPC_ERROR_CONNECTION_INTERRUPTED {
        self.lock.withLock { self.interruptions += 1 }
      } else if xpc_get_type(event) == XPC_TYPE_ERROR {
        self.lock.withLock { self.invalidated = true }
      }
    }
    xpc_connection_resume(connection)
  }

  /// Se connecte et vérifie qu'un `dtuhidd` répond (il est lancé à la demande, et peut avoir été
  /// relancé avec retard par launchd pendant un démarrage lent) : 5 essais de 4 s au plus.
  static func connect(device: BSDevice, service: String = digitizerService) throws -> DTUHIDConnection {
    var lastError: Error = HIDError.timedOut
    for attempt in 1...5 {
      let raw: xpc_connection_t
      do {
        raw = try SimulatorXPCConnection.connect(service: service) { name in
          var error: NSError?
          let port = device.lookupService(name, error: &error)
          return (port, error?.localizedDescription)
        }
      } catch {
        throw HIDError.unreachable("\(error)")
      }
      let candidate = DTUHIDConnection(connection: raw, serviceName: service)
      do {
        try candidate.barrier(timeout: 4)
        return candidate
      } catch {
        candidate.cancel()
        lastError = error
        log("dtuhidd liveness attempt \(attempt) failed: \(error)")
        if attempt < 5 { Thread.sleep(forTimeInterval: 1) }
      }
    }
    throw lastError
  }

  /// Connexion à un service sans essai de vie (le service « universal HID » rejette tout message
  /// qu'il ne sait pas lire : sa première requête sert d'essai).
  static func open(device: BSDevice, service: String) throws -> DTUHIDConnection {
    do {
      let raw = try SimulatorXPCConnection.connect(service: service) { name in
        var error: NSError?
        let port = device.lookupService(name, error: &error)
        return (port, error?.localizedDescription)
      }
      return DTUHIDConnection(connection: raw, serviceName: service)
    } catch {
      throw HIDError.unreachable("\(error)")
    }
  }

  /// Envoi d'un message déjà encodé, sans réponse.
  func sendRaw(_ message: xpc_object_t) throws {
    guard !isInvalidated else { throw HIDError.invalidated }
    xpc_connection_send_message(connection, message)
  }

  /// Requête avec réponse, bornée.
  func request(_ message: xpc_object_t, timeout: TimeInterval) throws -> xpc_object_t {
    guard !isInvalidated else { throw HIDError.invalidated }
    let done = DispatchSemaphore(value: 0)
    let reply = LockedBox<xpc_object_t?>(nil)
    xpc_connection_send_message_with_reply(connection, message, queue) { object in
      reply.value = object
      done.signal()
    }
    guard done.wait(timeout: .now() + timeout) == .success, let object = reply.value else { throw HIDError.timedOut }
    if xpc_get_type(object) == XPC_TYPE_ERROR {
      let detail = xpc_dictionary_get_string(object, XPC_ERROR_KEY_DESCRIPTION).map { String(cString: $0) }
      throw HIDError.unreachable(detail ?? "XPC error")
    }
    return object
  }

  func cancel() {
    lock.withLock { invalidated = true }
    xpc_connection_cancel(connection)
  }

  var isInvalidated: Bool { lock.withLock { invalidated } }

  private func encode(messageType: String, payload: some Encodable, isBarrier: Bool = false) throws -> xpc_object_t {
    try XPCEncoder().encode(
      DTUHIDMessage(messageType: messageType, featureIdentifier: serviceName, isBarrier: isBarrier, payload: payload))
  }

  /// Envoi sans réponse, dans l'ordre d'appel.
  func send(messageType: String, payload: some Encodable) throws {
    guard !isInvalidated else { throw HIDError.invalidated }
    xpc_connection_send_message(connection, try encode(messageType: messageType, payload: payload))
  }

  /// Barrière : une touche « usage 0 » (aucun effet dans l'appareil) avec réponse attendue. Quand
  /// elle revient, tout ce qui a été envoyé avant a été lu par `dtuhidd`.
  func barrier(timeout: TimeInterval) throws {
    guard !isInvalidated else { throw HIDError.invalidated }
    let message = try encode(
      messageType: "IndigoKeyboardButtonEvent", payload: IndigoKeyboardButtonEvent(usageCode: 0, state: .up),
      isBarrier: true)
    let done = DispatchSemaphore(value: 0)
    let failure = LockedBox<String?>(nil)
    xpc_connection_send_message_with_reply(connection, message, queue) { reply in
      if xpc_get_type(reply) == XPC_TYPE_ERROR {
        let detail = xpc_dictionary_get_string(reply, XPC_ERROR_KEY_DESCRIPTION).map { String(cString: $0) }
        failure.value = detail ?? "XPC error"
      }
      done.signal()
    }
    guard done.wait(timeout: .now() + timeout) == .success else { throw HIDError.timedOut }
    if let detail = failure.value { throw HIDError.unreachable(detail) }
  }
}

final class LockedBox<Value>: @unchecked Sendable {
  private let lock = NSLock()
  private var stored: Value
  init(_ value: Value) { stored = value }
  var value: Value {
    get { lock.withLock { stored } }
    set { lock.withLock { stored = newValue } }
  }
  /// Modifie la valeur sous le verrou (lire puis écrire sans course).
  func update(_ change: (inout Value) -> Void) { lock.withLock { change(&stored) } }
}
