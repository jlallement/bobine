/*
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * Taken from facebook/idb (see IDB_REVISION); modified for Bobine: subset (envelope, digitizer,
 * buttons, keyboard), `package` visibility.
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
