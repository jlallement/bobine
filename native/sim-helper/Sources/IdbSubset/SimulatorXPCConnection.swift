/*
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * Taken from facebook/idb (see IDB_REVISION); modified for Bobine: `connect` only, the service
 * lookup passed in by the caller, errors as a local enum, `package` visibility.
 */

import Darwin
import Foundation
import XPC

package enum SimulatorXPCConnectionError: Error, Equatable {
  /// The private `_4sim` endpoint symbols are not in this process. A property of the toolchain.
  case symbolsUnavailable
  /// The simulator's bootstrap namespace has no such service, or the lookup failed.
  case lookupFailed(service: String, reason: String?)
  /// The endpoint or connection could not be created from the looked-up port.
  case connectionFailed
}

/// Builds the host side of an XPC connection to a service inside a booted simulator.
///
/// The service's Mach port is looked up in the simulator's bootstrap namespace, wrapped in an
/// endpoint by the private `xpc_endpoint_create_mach_port_4sim`, and the connection made from that is
/// marked simulator-to-host with `xpc_connection_enable_sim2host_4sim`, without which the service
/// observes the peer but never a payload. The connection is returned before it is resumed, so the
/// caller installs its own event handler and target queue first.
package enum SimulatorXPCConnection {
  package typealias ServiceLookup = (String) -> (port: mach_port_t, error: String?)

  private typealias EndpointFromPort = @convention(c) (mach_port_t, UInt64, UInt64) -> Unmanaged<AnyObject>?
  private typealias ConnectionFromEndpoint = @convention(c) (xpc_object_t) -> Unmanaged<AnyObject>?
  private typealias EnableSim2Host = @convention(c) (xpc_connection_t) -> Void

  package static func connect(service: String, lookup: ServiceLookup) throws -> xpc_connection_t {
    guard let handle = unsafe dlopen(nil, RTLD_NOW) else { throw SimulatorXPCConnectionError.symbolsUnavailable }
    defer { unsafe dlclose(handle) }
    guard
      let endpointFromPort = unsafe symbol(handle, "xpc_endpoint_create_mach_port_4sim", as: EndpointFromPort.self),
      let connectionFromEndpoint = unsafe symbol(handle, "xpc_connection_create_from_endpoint", as: ConnectionFromEndpoint.self),
      let enableSim2Host = unsafe symbol(handle, "xpc_connection_enable_sim2host_4sim", as: EnableSim2Host.self)
    else { throw SimulatorXPCConnectionError.symbolsUnavailable }
    let looked = lookup(service)
    guard looked.port != MACH_PORT_NULL else {
      throw SimulatorXPCConnectionError.lookupFailed(service: service, reason: looked.error)
    }
    // Both Create functions return +1. The endpoint consumes the lookup's send right.
    guard let endpoint = unsafe endpointFromPort(looked.port, 0, 0)?.takeRetainedValue() as? xpc_object_t,
      let connection = unsafe connectionFromEndpoint(endpoint)?.takeRetainedValue() as? xpc_connection_t
    else { throw SimulatorXPCConnectionError.connectionFailed }
    enableSim2Host(connection)
    return connection
  }

  private static func symbol<T>(_ handle: UnsafeMutableRawPointer, _ name: String, as type: T.Type) -> T? {
    guard let pointer = unsafe dlsym(handle, name) else { return nil }
    return unsafe unsafeBitCast(pointer, to: type)
  }
}
