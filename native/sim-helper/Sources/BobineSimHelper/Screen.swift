// Écran de l'appareil : surface de l'écran principal tenue à jour par le simulateur (rien n'est
// relu du disque ni relancé par capture), rappels d'images présentées, empreinte pour savoir si
// l'écran a changé après un geste, et flux d'images JPEG pour le panneau.
import CSimBridge
import CoreGraphics
import CoreVideo
import HelperCore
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
  private let lock = NSLock()
  private var surface: IOSurfaceRef?
  /// Images présentées (rappel « frame » du simulateur), que l'attente d'un changement surveille.
  private let frames = FrameSignal()
  private let callbackQueue = DispatchQueue(label: "bobine.screen.callbacks", qos: .userInteractive)
  private var token: UUID?
  /// Appelés à chaque image présentée (flux du panneau, enregistrement), hors du verrou.
  private var frameListeners: [() -> Void] = []
  /// Surface plus grande que la vidéo déjà dite au journal (une fois).
  private var croppedLogged = false

  /// Ajoute un abonné aux images présentées. Appelé à chaque image, sur la file des rappels, hors
  /// du verrou, que l'abonné en ait l'usage ou non : à lui d'écarter vite ce qui ne le concerne pas
  /// (le flux sans spectateur, l'enregistrement à l'arrêt).
  func onEachFrame(_ listener: @escaping () -> Void) {
    lock.withLock { frameListeners.append(listener) }
  }

  init(device: BSDevice) {
    self.device = device
  }

  /// Branche les rappels d'images ; sans eux, la capture marche encore (surface lue à la demande),
  /// mais l'attente d'un changement d'écran se fait par sondage.
  func start() {
    do {
      token = try device.startFrames(
        on: callbackQueue,
        frame: { [weak self] in self?.framePresented() },
        surface: { [weak self] fresh in self?.replace(fresh) })
    } catch {
      log("frame callbacks unavailable: \(error.localizedDescription)")
    }
  }

  func stop() {
    if let token { device.stopFrames(token) }
    token = nil
  }

  var callbacksActive: Bool { token != nil }

  private func framePresented() {
    frames.signal()
    for listener in lock.withLock({ frameListeners }) { listener() }
  }

  /// La surface a été remontée : relue auprès de l'écran à la prochaine lecture (celle que passe
  /// le rappel n'est pas toujours celle que le simulateur continue de peindre).
  private func replace(_ fresh: IOSurfaceRef?) {
    lock.withLock { surface = nil }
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

  /// Empreinte de l'écran : 64 × 64 pixels répartis sur la surface. Quelques microsecondes.
  func fingerprint() -> UInt64? {
    guard let surface = try? currentSurface() else { return nil }
    IOSurfaceLock(surface, .readOnly, nil)
    defer { IOSurfaceUnlock(surface, .readOnly, nil) }
    let width = IOSurfaceGetWidth(surface)
    let height = IOSurfaceGetHeight(surface)
    let bytesPerRow = IOSurfaceGetBytesPerRow(surface)
    guard width > 0, height > 0 else { return nil }
    let base = IOSurfaceGetBaseAddress(surface)
    var hash: UInt64 = 0xcbf2_9ce4_8422_2325
    for row in 0..<64 {
      let y = (height - 1) * row / 63
      let line = base.advanced(by: y * bytesPerRow).assumingMemoryBound(to: UInt32.self)
      for column in 0..<64 {
        hash = (hash ^ UInt64(line[(width - 1) * column / 63])) &* 0x100_0000_01b3
      }
    }
    return hash
  }

  /// Attend que l'écran diffère de `before`, au plus `timeout` secondes (`HelperCore`).
  func waitForChange(from before: UInt64?, timeout: TimeInterval) -> (changed: Bool, waited: TimeInterval) {
    HelperCore.waitForChange(from: before, timeout: timeout, frames: frames) { fingerprint() }
  }

  /// Taille de l'écran en pixels (surface courante) ; `nil` si elle ne se lit pas.
  func pixelSize() -> (width: Int, height: Int)? {
    guard let surface = try? currentSurface() else { return nil }
    let width = IOSurfaceGetWidth(surface)
    let height = IOSurfaceGetHeight(surface)
    return width > 0 && height > 0 ? (width, height) : nil
  }

  /// Copie l'image courante (BGRA) dans `buffer` (BGRA, enregistrement, fiche 342) : la partie
  /// commune aux deux tailles ; le reste du tampon est mis à noir (surface remontée à une autre
  /// taille en cours d'enregistrement).
  func copy(into buffer: CVPixelBuffer) throws {
    let surface = try currentSurface()
    IOSurfaceLock(surface, .readOnly, nil)
    defer { IOSurfaceUnlock(surface, .readOnly, nil) }
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    let width = IOSurfaceGetWidth(surface)
    let height = IOSurfaceGetHeight(surface)
    let source = IOSurfaceGetBaseAddress(surface)
    let sourceRow = IOSurfaceGetBytesPerRow(surface)
    guard width > 0, height > 0, let destination = CVPixelBufferGetBaseAddress(buffer) else {
      lock.withLock { self.surface = nil }
      throw ScreenError.noSurface("empty surface")
    }
    let destinationRow = CVPixelBufferGetBytesPerRow(buffer)
    let destinationWidth = CVPixelBufferGetWidth(buffer)
    let destinationHeight = CVPixelBufferGetHeight(buffer)
    let rows = min(height, destinationHeight)
    let bytes = min(width, destinationWidth) * 4
    // Surface plus grande que la vidéo (écran agrandi en route) : coupée à la taille de la vidéo,
    // dit une fois au journal.
    if width > destinationWidth || height > destinationHeight {
      let first = lock.withLock { () -> Bool in
        defer { croppedLogged = true }
        return !croppedLogged
      }
      if first { log("recording: screen \(width)×\(height) larger than the video \(destinationWidth)×\(destinationHeight), cropped") }
    }
    // Surface plus petite que la vidéo : le reste est noir (jamais une image d'avant).
    if width < destinationWidth || height < destinationHeight {
      memset(destination, 0, destinationRow * destinationHeight)
    }
    for row in 0..<rows {
      memcpy(destination.advanced(by: row * destinationRow), source.advanced(by: row * sourceRow), bytes)
    }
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
      lock.withLock { self.surface = nil }
      throw ScreenError.noSurface("empty surface")
    }
    return image
  }

  /// Image encodée ; `scale` < 1 réduit l'image (flux du panneau).
  func encoded(format: String, quality: Double, scale: Double = 1) throws -> Data {
    var image = try image()
    if scale < 1 {
      let width = max(Int(Double(image.width) * scale), 1)
      let height = max(Int(Double(image.height) * scale), 1)
      guard
        let context = CGContext(
          data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
          space: CGColorSpace(name: CGColorSpace.sRGB)!,
          bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
      else { throw ScreenError.encoding }
      context.interpolationQuality = .medium
      context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
      guard let scaled = context.makeImage() else { throw ScreenError.encoding }
      image = scaled
    }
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

/// Flux d'images pour le panneau : une image par image présentée, au plus `fps` par seconde, et
/// **jamais d'empilement** : pendant qu'une image s'encode ou s'écrit, les suivantes ne font que
/// marquer « à refaire » ; l'image envoyée ensuite est la plus récente.
final class FrameStream: @unchecked Sendable {
  private let screen: Screen
  private let queue = DispatchQueue(label: "bobine.stream", qos: .userInitiated)
  private let lock = NSLock()
  private var stream: (id: Int, fps: Double, scale: Double, quality: Double)?
  private var busy = false
  private var dirty = false
  private var lastSent = Date.distantPast
  private var seq: UInt64 = 0

  init(screen: Screen) {
    self.screen = screen
    screen.onEachFrame { [weak self] in self?.request() }
  }

  func start(id: Int, fps: Double, scale: Double, quality: Double) {
    lock.withLock {
      stream = (id, min(max(fps, 1), 60), min(max(scale, 0.1), 1), min(max(quality, 0.1), 1))
      lastSent = .distantPast
    }
    request()
    // Sans rappels d'images : sondage à la cadence demandée.
    if !screen.callbacksActive { poll(id: id) }
  }

  func stop(id: Int?) {
    lock.withLock {
      if id == nil || stream?.id == id { stream = nil }
    }
  }

  private func poll(id: Int) {
    guard let current = lock.withLock({ stream }), current.id == id else { return }
    request()
    queue.asyncAfter(deadline: .now() + 1 / current.fps) { [weak self] in self?.poll(id: id) }
  }

  private func request() {
    let start: Bool = lock.withLock {
      guard stream != nil else { return false }
      if busy {
        dirty = true
        return false
      }
      busy = true
      return true
    }
    if start { queue.async { [weak self] in self?.send() } }
  }

  private func send() {
    while true {
      guard let current = lock.withLock({ stream }) else {
        lock.withLock { busy = false }
        return
      }
      let wait = lock.withLock { lastSent.addingTimeInterval(1 / current.fps).timeIntervalSinceNow }
      if wait > 0 { Thread.sleep(forTimeInterval: wait) }
      lock.withLock {
        dirty = false
        // Cadence tenue : l'image suivante est due une période après la précédente, pas après
        // la fin de son encodage (sans rattraper un retard de plus d'une période).
        let interval = 1 / current.fps
        lastSent = max(lastSent.addingTimeInterval(interval), Date().addingTimeInterval(-interval))
        seq &+= 1
      }
      if let data = try? screen.encoded(format: "jpeg", quality: current.quality, scale: current.scale) {
        emit(["type": "frame", "stream": current.id, "seq": seq, "jpeg": data.base64EncodedString()])
      }
      let again: Bool = lock.withLock {
        if dirty, stream != nil { return true }
        busy = false
        return false
      }
      if !again { return }
    }
  }
}
