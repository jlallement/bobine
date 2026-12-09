// Rotation, écrans et charnière de l'appareil (fiche 343, ADR-0092), par les services que
// CoreSimulator expose (`device.lookup`, comme les touches) :
// - service d'orientation de `dthidd` (requête `rotate` avec réponse) ;
// - action CoreDevice `displayinfo` (quel écran est allumé) ;
// - liste des services HID (cible tactile de chaque écran) ;
// - évènement HID « vendeur » de la charnière (format relevé dans idb, voir IDB_REVISION).
// Les noms de services, enveloppes et formats ont été relevés à l'essai le 2026-12-09.
import CSimBridge
import Foundation
import HelperCore
import IOKit
import IdbSubset
import XPC

enum DeviceControlError: Error, CustomStringConvertible {
  case unavailable(String)
  case badReply(String)

  var description: String {
    switch self {
    case let .unavailable(detail): "the simulator control service is unavailable: \(detail)"
    case let .badReply(detail): "unexpected answer from the simulator: \(detail)"
    }
  }
}

/// Valeur XPC lue en Swift (dictionnaires, tableaux, scalaires) ; le reste devient `nil`.
func xpcValue(_ object: xpc_object_t) -> Any? {
  let type = xpc_get_type(object)
  switch type {
  case XPC_TYPE_DICTIONARY:
    var result: [String: Any] = [:]
    xpc_dictionary_apply(object) { key, value in
      if let converted = xpcValue(value) { result[String(cString: key)] = converted }
      return true
    }
    return result
  case XPC_TYPE_ARRAY:
    var result: [Any] = []
    xpc_array_apply(object) { _, value in
      if let converted = xpcValue(value) { result.append(converted) }
      return true
    }
    return result
  case XPC_TYPE_STRING: return String(cString: xpc_string_get_string_ptr(object)!)
  case XPC_TYPE_BOOL: return xpc_bool_get_value(object)
  case XPC_TYPE_INT64: return xpc_int64_get_value(object)
  case XPC_TYPE_UINT64: return xpc_uint64_get_value(object)
  case XPC_TYPE_DOUBLE: return xpc_double_get_value(object)
  default: return nil
  }
}

/// Requêtes du service d'orientation, encodées comme Swift encode un cas d'énumération :
/// `{"rotate":{"_0":"left"}}`, `{"currentOrientation":{}}`.
private enum OrientationRequest: Encodable {
  case rotate(String)
  case currentOrientation
}

private struct OrientationMessage: Encodable {
  let isBarrier = false
  let payload: OrientationRequest
}

final class DeviceControl: @unchecked Sendable {
  static let orientationService = "com.apple.coredevice.feature.remote.devicecontrol.orientation"
  static let displayInfoService = "com.apple.coredevice.feature.getdisplayinfo"
  static let displayInfoAction = "com.apple.coredevice.action.displayinfo"
  static let universalHIDService = "com.apple.coredevice.feature.remote.universalhidservice"
  static let vendorService = "com.apple.coredevice.feature.remote.hid.vendordefined"
  /// Charnière : page HID 0xFF61, usage 0x5B ; charge = dictionnaire sérialisé par IOKit (idb).
  static let hingeUsagePage: UInt16 = 0xFF61
  static let hingeUsage: UInt16 = 0x5B

  private let device: BSDevice
  private let udid: String
  private let lock = NSLock()
  private var orientation: DTUHIDConnection?
  private var displayInfo: DTUHIDConnection?
  /// Gardée ouverte toute la vie de l'aide : le service qui lit la charnière naît avec la
  /// connexion, et un évènement envoyé avant qu'il soit prêt, ou sur une connexion fermée trop
  /// tôt, est perdu (relevé à l'essai).
  private var vendor: DTUHIDConnection?
  private var version: CoreDeviceVersion?

  init(device: BSDevice, udid: String) {
    self.device = device
    self.udid = udid
  }

  private func connection(_ slot: ReferenceWritableKeyPath<DeviceControl, DTUHIDConnection?>, _ service: String)
    throws -> DTUHIDConnection
  {
    try lock.withLock {
      if let existing = self[keyPath: slot], !existing.isInvalidated { return existing }
      self[keyPath: slot]?.cancel()
      let fresh = try DTUHIDConnection.open(device: device, service: service)
      self[keyPath: slot] = fresh
      return fresh
    }
  }

  /// Tourne l'appareil d'un quart (`left` ou `right`) ; rend sa nouvelle orientation physique
  /// (`portrait`, `landscapeLeft`…).
  func rotate(_ direction: String) throws -> String {
    try orientationRequest(.rotate(direction))
  }

  /// Orientation physique de l'appareil.
  func currentOrientation() throws -> String {
    try orientationRequest(.currentOrientation)
  }

  private func orientationRequest(_ request: OrientationRequest) throws -> String {
    let connection = try connection(\.orientation, Self.orientationService)
    let reply = try connection.request(XPCEncoder().encode(OrientationMessage(payload: request)), timeout: 3)
    guard let text = xpc_dictionary_get_string(reply, "currentDeviceOrientation") else {
      throw DeviceControlError.badReply("no currentDeviceOrientation")
    }
    return String(cString: text)
  }

  /// État de chaque écran (allumé ou non), par l'action CoreDevice `displayinfo`.
  func displays() throws -> [DisplayState] {
    let version = try lock.withLock { () throws -> CoreDeviceVersion in
      if let cached = self.version { return cached }
      let installed = try CoreDeviceVersion.installed()
      self.version = installed
      return installed
    }
    let connection = try connection(\.displayInfo, Self.displayInfoService)
    let message = try CoreDeviceRequest(
      action: Self.displayInfoAction, deviceID: udid, version: version, input: CoreDeviceEmptyInput()
    ).encoded()
    let reply = xpcValue(try connection.request(message, timeout: 3)) as? [String: Any]
    if let error = reply?["CoreDevice.error"] { throw DeviceControlError.badReply("displayinfo: \(error)") }
    guard let output = reply?["CoreDevice.output"] as? [String: Any],
      let list = output["displays"] as? [[String: Any]]
    else { throw DeviceControlError.badReply("displayinfo without displays") }
    return DisplayState.parse(list)
  }

  /// Cible tactile de chaque écran (`uniqueId` → `target`), par la liste des services HID.
  func touchTargets() throws -> [String: UInt32] {
    // Connexion d'un coup : le service rejette ce qu'il ne sait pas lire, elle ne sert qu'à ça.
    let connection = try DTUHIDConnection.open(device: device, service: Self.universalHIDService)
    defer { connection.cancel() }
    let reply = xpcValue(
      try connection.request(XPCEncoder().encode(UniversalHIDMessage(payload: .connectedServices)), timeout: 3))
    guard let services = (reply as? [String: Any])?["connectedServices"] as? [[String: Any]] else {
      throw DeviceControlError.badReply("no connectedServices")
    }
    return HIDServiceInfo.touchTargets(
      services.compactMap { service in
        guard let id = service["_ServiceID"] as? UInt64 else { return nil }
        return HIDServiceInfo(
          serviceID: id,
          usagePage: Int(service["PrimaryUsagePage"] as? UInt64 ?? 0),
          usage: Int(service["PrimaryUsage"] as? UInt64 ?? 0),
          displayUUID: service["displayUUID"] as? String)
      })
  }

  /// Envoie l'angle de la charnière (degrés : 0 fermé, 180 à plat). L'effet se voit à l'écran
  /// allumé, que l'appelant attend.
  func setHinge(degrees: Double) throws {
    let payload: [String: Any] = [
      "provider": "com.apple.Virtualization.VirtualMachines", "source": "hinge-slider-control",
      "type": "range", "value": degrees,
    ]
    // Format binaire d'IOKit (option 1), comme le lit le simulateur.
    guard let data = IOCFSerialize(payload as CFDictionary, 1) as Data? else {
      throw DeviceControlError.unavailable("the hinge event could not be encoded")
    }
    let connection = try connection(\.vendor, Self.vendorService)
    try connection.send(
      messageType: "IndigoVendorDefinedEvent",
      payload: IndigoVendorDefinedEvent(usagePage: Self.hingeUsagePage, usage: Self.hingeUsage, version: 0, data: data))
    // Barrière (requête avec réponse) : sans elle, l'évènement reste sans effet (relevé à l'essai
    // le 2026-12-09) ; avec, il est lu avant qu'on attende l'écran allumé.
    try connection.barrier(timeout: 3)
  }

  /// Ouvre la connexion de la charnière d'avance (le premier changement de posture ne la paie pas,
  /// et son service a le temps de naître).
  func prepareHinge() throws {
    _ = try connection(\.vendor, Self.vendorService)
  }
}
