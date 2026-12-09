/*
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Sous-ensemble repris d'idb (FBSimulatorControl/CoreDevice/CoreDeviceEnvelope.swift, voir
// IDB_REVISION) : version de CoreDevice et requête d'action. Accès `package`, erreur propre à
// Bobine ; la lecture des réponses est faite par l'aide.

import Foundation
import XPC

package struct CoreDeviceVersionError: Error, CustomStringConvertible {
  package let description: String
}

package struct CoreDeviceVersion: Encodable, Equatable, Sendable {
  let string: String
  let components: [UInt64]

  package init(_ string: String) throws {
    let parts = string.split(separator: ".", omittingEmptySubsequences: false)
    let components = parts.compactMap { UInt64($0) }
    guard !components.isEmpty, components.count == parts.count else {
      throw CoreDeviceVersionError(description: "invalid CoreDevice version \(string)")
    }
    self.string = string
    self.components = components
  }

  package static func installed() throws -> CoreDeviceVersion {
    let url = URL(fileURLWithPath: "/Library/Developer/PrivateFrameworks/CoreDevice.framework")
    guard let version = Bundle(url: url)?.object(forInfoDictionaryKey: "CFBundleVersion") as? String else {
      throw CoreDeviceVersionError(description: "CoreDevice version metadata not found")
    }
    return try CoreDeviceVersion(version)
  }

  private enum CodingKeys: String, CodingKey {
    case components
    case originalComponentsCount
    case stringValue
  }

  package func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(components, forKey: .components)
    try container.encode(Int64(components.count), forKey: .originalComponentsCount)
    try container.encode(string, forKey: .stringValue)
  }
}

package struct CoreDeviceEmptyInput: Encodable {
  package init() {}
}

package struct CoreDeviceRequest<Input: Encodable>: Encodable {
  let action: String
  let deviceID: String
  let version: CoreDeviceVersion
  let input: Input
  let invocationIdentifier = UUID().uuidString

  package init(action: String, deviceID: String, version: CoreDeviceVersion, input: Input) {
    self.action = action
    self.deviceID = deviceID
    self.version = version
    self.input = input
  }

  private static var protocolVersion: Int64 { 1 }

  private enum CodingKeys: String, CodingKey {
    case action = "CoreDevice.actionIdentifier"
    case deviceID = "CoreDevice.deviceIdentifier"
    case invocationIdentifier = "CoreDevice.invocationIdentifier"
    case protocolVersion = "CoreDevice.CoreDeviceDDIProtocolVersion"
    case version = "CoreDevice.coreDeviceVersion"
    case input = "CoreDevice.input"
  }

  package func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(action, forKey: .action)
    try container.encode(deviceID, forKey: .deviceID)
    try container.encode(invocationIdentifier, forKey: .invocationIdentifier)
    try container.encode(Self.protocolVersion, forKey: .protocolVersion)
    try container.encode(version, forKey: .version)
    try container.encode(input, forKey: .input)
  }

  package func encoded() throws -> xpc_object_t {
    try XPCEncoder().encode(self)
  }
}
