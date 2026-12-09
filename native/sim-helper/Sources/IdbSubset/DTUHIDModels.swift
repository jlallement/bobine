/*
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * Taken from facebook/idb (see IDB_REVISION); modified for Bobine: subset (envelope, digitizer,
 * buttons, keyboard, universal HID keyboard and service list, vendor-defined event), `package`
 * visibility, keyboard product name.
 */

import Foundation

// The `dtuhidd` wire models: `Encodable` payloads serialized by `XPCEncoder` into the XPC dictionaries
// `dtuhidd` decodes.

/// The plain-XPC envelope every `dtuhidd` message shares: a `messageType` discriminator, the
/// `isBarrier` flag, the originating `featureIdentifier` (the looked-up service name), and a typed
/// `payload`.
package struct DTUHIDMessage<Payload: Encodable>: Encodable {
  let messageType: String
  let isBarrier: Bool
  let featureIdentifier: String
  let payload: Payload

  package init(messageType: String, featureIdentifier: String, isBarrier: Bool = false, payload: Payload) {
    self.messageType = messageType
    self.isBarrier = isBarrier
    self.featureIdentifier = featureIdentifier
    self.payload = payload
  }
}

package struct DigitizerPoint: Encodable {
  let x: Double
  let y: Double

  package init(x: Double, y: Double) {
    self.x = x
    self.y = y
  }
}

package enum DigitizerEventType: UInt64, Encodable {
  case start = 0
  case position = 1
  case end = 2
}

/// The `dtuhidd` `IndigoDigitizerEvent` payload: one contact (`pointOne`) for single-finger touch,
/// plus the per-contact `eventType`. Coordinates are normalized to the screen (0…1).
package struct IndigoDigitizerEvent: Encodable {
  let pointOne: DigitizerPoint
  let pointTwo: DigitizerPoint?
  let eventType: DigitizerEventType
  let edge: UInt64
  let target: UInt64

  package init(
    pointOne: DigitizerPoint,
    pointTwo: DigitizerPoint? = nil,
    eventType: DigitizerEventType,
    edge: UInt64 = 0,
    target: UInt64 = 0
  ) {
    self.pointOne = pointOne
    self.pointTwo = pointTwo
    self.eventType = eventType
    self.edge = edge
    self.target = target
  }
}

package enum HIDButtonState: UInt64, Encodable {
  case down = 1
  case up = 2
}

/// The `dtuhidd` `IndigoKeyboardButtonEvent` payload: a USB HID keyboard `usageCode` and its `state`.
package struct IndigoKeyboardButtonEvent: Encodable {
  let usageCode: UInt64
  let state: HIDButtonState

  package init(usageCode: UInt64, state: HIDButtonState) {
    self.usageCode = usageCode
    self.state = state
  }
}

/// The `dtuhidd` `IndigoButtonEvent` payload for a hardware button: the HID `usagePage` /
/// `usageCode` identifying the button and its `state`.
package struct IndigoButtonEvent: Encodable {
  let usagePage: UInt64
  let usageCode: UInt64
  let state: HIDButtonState

  package init(usagePage: UInt64, usageCode: UInt64, state: HIDButtonState) {
    self.usagePage = usagePage
    self.usageCode = usageCode
    self.state = state
  }
}

/**
 The `dtuhidd` `IndigoVendorDefinedEvent` payload, sent to the vendor-defined service: a HID
 `usagePage` / `usage` pair identifying the control and an opaque `data` report the guest's
 virtual-machine provider decodes (the hinge slider and orientation picker controls).
 */
package struct IndigoVendorDefinedEvent: Encodable {
  let usagePage: UInt16
  let usage: UInt16
  let version: UInt32
  let data: Data

  package init(usagePage: UInt16, usage: UInt16, version: UInt32, data: Data) {
    self.usagePage = usagePage
    self.usage = usage
    self.version = version
    self.data = data
  }
}

// MARK: - Universal HID service

/**
 A message to the universal HID service (`com.apple.coredevice.feature.remote.universalhidservice`):
 the `isBarrier` flag and the request. Unlike the feature services it takes no `messageType` or
 `featureIdentifier`, and it drops a peer whose message does not decode.
 */
package struct UniversalHIDMessage: Encodable {
  let isBarrier = false
  let payload: UniversalHIDRequest

  package init(payload: UniversalHIDRequest) {
    self.payload = payload
  }
}

/// The universal HID service's requests, keyed as Swift encodes an enum case with unlabelled
/// associated values: `{"<case>": {"_0": …, "_1": …}}`.
package enum UniversalHIDRequest: Encodable {
  /// Creates a virtual HID service in the guest. The reply carries its `serviceID`.
  case createService(UniversalHIDServiceDescriptor)
  /// Sends one UniversalHID report to the service with `serviceID`.
  case send(report: Data, serviceID: UInt64)
  /// Lists the guest's HID services (touchscreens with their `displayUUID`, keyboards…).
  case connectedServices

  private enum CodingKeys: String, CodingKey {
    case createService
    case send
    case connectedServices
  }

  private enum ArgumentKeys: String, CodingKey {
    case first = "_0"
    case second = "_1"
  }

  package func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    switch self {
    case let .createService(descriptor):
      var arguments = container.nestedContainer(keyedBy: ArgumentKeys.self, forKey: .createService)
      try arguments.encode(descriptor, forKey: .first)
    case let .send(report, serviceID):
      var arguments = container.nestedContainer(keyedBy: ArgumentKeys.self, forKey: .send)
      try arguments.encode(report, forKey: .first)
      try arguments.encode(serviceID, forKey: .second)
    case .connectedServices:
      _ = container.nestedContainer(keyedBy: ArgumentKeys.self, forKey: .connectedServices)
    }
  }
}

/// A property of a virtual HID service, as `CoreDevice.CodableValue` encodes one: a single key naming
/// its type.
package indirect enum UniversalHIDPropertyValue: Encodable {
  case int(Int64)
  case uint(UInt64)
  case string(String)
  case bool(Bool)
  case array([UniversalHIDPropertyValue])
  case dictionary([String: UniversalHIDPropertyValue])

  private enum CodingKeys: String, CodingKey {
    case int, uint, string, bool, array, dictionary
  }

  package func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    switch self {
    case let .int(value): try container.encode(value, forKey: .int)
    case let .uint(value): try container.encode(value, forKey: .uint)
    case let .string(value): try container.encode(value, forKey: .string)
    case let .bool(value): try container.encode(value, forKey: .bool)
    case let .array(value): try container.encode(value, forKey: .array)
    case let .dictionary(value): try container.encode(value, forKey: .dictionary)
    }
  }
}

/// A virtual HID service to create, as `CoreDevice.HIDServiceDescriptor` encodes one: the service's
/// IOHIDService properties under `_CoreDevice_codablePropertyStorage`.
package struct UniversalHIDServiceDescriptor: Encodable {
  let properties: [String: UniversalHIDPropertyValue]

  private enum CodingKeys: String, CodingKey {
    case properties = "_CoreDevice_codablePropertyStorage"
  }

  /// A keyboard that backboardd attaches as an external hardware keyboard. Unlike the keyboard in
  /// `dtuhidd`'s default service pool, which it creates with its usage pairs cleared so that the
  /// guest treats it as a software keyboard, it declares the Generic Desktop / Keyboard usage.
  package static func hardwareKeyboard(serviceID: UInt64) -> UniversalHIDServiceDescriptor {
    UniversalHIDServiceDescriptor(properties: [
      "_ServiceID": .uint(serviceID),
      "Product": .string("Bobine keyboard"),
      "Transport": .string("CoreDevice"),
      "DeviceTypeHint": .string("Keyboard"),
      "PrimaryUsagePage": .int(1),
      "PrimaryUsage": .int(6),
      "DeviceUsagePairs": .array([.dictionary(["DeviceUsagePage": .int(1), "DeviceUsage": .int(6)])]),
    ])
  }
}

/**
 A UniversalHID keyboard report: report ID `1`, then one bit per pressed USB HID keyboard usage
 (page `0x07`), usage `n` at bit `8 + n`, modifiers (`0xE0`…`0xE7`) included, then a byte of keyboard
 state that is sent clear. 248 bits in all.
 */
package struct UniversalHIDKeyboardReport {
  static let reportID: UInt8 = 1
  static let byteCount = 31
  /// From Keyboard a and A through Keyboard Right GUI; below are error codes, above is the state byte.
  static let usages: ClosedRange<UInt32> = 0x04...0xE7

  private(set) var bytes: [UInt8]

  package init(keys: Set<UInt32> = []) {
    bytes = [UInt8](repeating: 0, count: Self.byteCount)
    bytes[0] = Self.reportID
    for key in keys {
      set(key, pressed: true)
    }
  }

  static func carries(_ usage: UInt32) -> Bool {
    usages.contains(usage)
  }

  /// Marks `usage` pressed or released. A usage the report does not carry is ignored.
  mutating func set(_ usage: UInt32, pressed: Bool) {
    guard Self.carries(usage) else { return }
    let bit = 8 + Int(usage)
    let mask = UInt8(1) << UInt8(bit % 8)
    if pressed {
      bytes[bit / 8] |= mask
    } else {
      bytes[bit / 8] &= ~mask
    }
  }

  package var data: Data {
    Data(bytes)
  }
}
