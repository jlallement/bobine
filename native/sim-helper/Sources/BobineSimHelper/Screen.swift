// Capture depuis la surface de l'écran principal, tenue à jour par le simulateur : rien n'est relu
// du disque ni relancé par capture.
import CSimBridge
import CoreGraphics
import Foundation
import ImageIO
import IOSurface
import UniformTypeIdentifiers

enum ScreenError: Error, CustomStringConvertible {
  case noSurface(String)
  case encoding

  var description: String {
    switch self {
    case let .noSurface(detail): "no screen image: \(detail)"
    case .encoding: "the screen image could not be encoded"
    }
  }
}

final class Screen: @unchecked Sendable {
  private let device: BSDevice
  private var surface: IOSurfaceRef?
  private let lock = NSLock()

  init(device: BSDevice) {
    self.device = device
  }

  private func currentSurface() throws -> IOSurfaceRef {
    if let surface = lock.withLock({ surface }) { return surface }
    let fresh: IOSurfaceRef
    do {
      fresh = try device.copyMainSurface()
    } catch {
      throw ScreenError.noSurface(error.localizedDescription)
    }
    lock.withLock { surface = fresh }
    return fresh
  }

  /// La surface a changé (rotation, redémarrage de l'affichage) : relue à la prochaine capture.
  func invalidate() {
    lock.withLock { surface = nil }
  }

  /// Copie l'image courante (BGRA) dans un CGImage.
  func image() throws -> CGImage {
    let surface = try currentSurface()
    IOSurfaceLock(surface, .readOnly, nil)
    defer { IOSurfaceUnlock(surface, .readOnly, nil) }
    let width = IOSurfaceGetWidth(surface)
    let height = IOSurfaceGetHeight(surface)
    let bytesPerRow = IOSurfaceGetBytesPerRow(surface)
    let base = IOSurfaceGetBaseAddress(surface)
    guard width > 0, height > 0,
      let data = CFDataCreate(nil, base.assumingMemoryBound(to: UInt8.self), bytesPerRow * height),
      let provider = CGDataProvider(data: data),
      let image = CGImage(
        width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: bytesPerRow,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGBitmapInfo(
          rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue),
        provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
    else {
      invalidate()
      throw ScreenError.noSurface("empty surface")
    }
    return image
  }

  func encoded(format: String, quality: Double) throws -> Data {
    let image = try image()
    let data = NSMutableData()
    let type = format == "png" ? UTType.png : UTType.jpeg
    guard let destination = CGImageDestinationCreateWithData(data, type.identifier as CFString, 1, nil) else {
      throw ScreenError.encoding
    }
    let options: [CFString: Any] = format == "png" ? [:] : [kCGImageDestinationLossyCompressionQuality: quality]
    CGImageDestinationAddImage(destination, image, options as CFDictionary)
    guard CGImageDestinationFinalize(destination) else { throw ScreenError.encoding }
    return data as Data
  }
}
