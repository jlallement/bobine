// Écran de l'appareil : surface de l'écran affiché tenue à jour par le simulateur (rien n'est
// relu du disque ni relancé par capture), rappels d'images présentées, empreinte pour savoir si
// l'écran a changé après un geste, et flux d'images JPEG pour le panneau. Fiche 343 : écran
// choisi parmi ceux de l'appareil (iPhone Duo), orientation de l'interface suivie, images droites.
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

/// Ce que montre l'aide (fiche 343) : l'écran affiché, sa rotation et sa taille vue dans
/// l'interface, en points. Chaque changement est dit à Bobine (message `screen`).
struct ScreenView: Equatable {
  /// Rang de l'écran parmi ceux de l'appareil (0 pour un iPhone).
  var index: Int
  var name: String
  var uniqueId: String
  var rotation: Rotation
  /// Taille en points dans le sens de l'interface (largeur > hauteur en paysage).
  var width: Double
  var height: Double
  /// Appareil à plusieurs écrans : l'écran affiché est-il l'écran principal (l'extérieur du Duo) ?
  /// `nil` pour un appareil à un écran.
  var primary: Bool?

  var message: [String: Any] {
    var message: [String: Any] = [
      "width": width, "height": height, "rotation": rotation.rawValue, "display": name, "displayIndex": index,
    ]
    if let primary { message["primary"] = primary }
    return message
  }
}

final class Screen: @unchecked Sendable {
  private let device: BSDevice
  /// Pixels par point (le même pour tous les écrans d'un appareil).
  let scale: Double
  private let lock = NSLock()
  private var screens: [BSScreen] = []
  private var currentIndex = 0
  private var rotation: Rotation = .upright
  /// Écrans principaux (`displayinfo`), par `uniqueId` ; vide pour un appareil à un écran.
  private var primaryIds: Set<String>?
  private var surface: IOSurfaceRef?
  /// Changements de vue (écran ou rotation), que les attentes bornées surveillent.
  private let viewSignal = NSCondition()
  private var viewSeq: UInt64 = 0
  private var lastView: ScreenView?
  /// Sérialise `refreshRotation` (jamais pris sous `lock`, ni par un abonné).
  private let refreshLock = NSLock()
  /// Images présentées (rappel « frame » du simulateur), que l'attente d'un changement surveille.
  private let frames = FrameSignal()
  private let callbackQueue = DispatchQueue(label: "bobine.screen.callbacks", qos: .userInteractive)
  private var tokens: [(screen: BSScreen, token: UUID)] = []
  /// Appelés à chaque image présentée (flux du panneau, enregistrement), hors du verrou.
  private var frameListeners: [(id: UUID, call: () -> Void)] = []
  /// Appelés à chaque changement de vue, hors du verrou.
  private var viewListeners: [(ScreenView) -> Void] = []
  /// Appelé quand les propriétés d'un écran changent, sur un appareil à plusieurs écrans (l'écran
  /// allumé a peut-être changé : à l'appelant de relire `displayinfo`).
  var onDisplaysMayHaveChanged: (() -> Void)?
  /// Image tournée ou changée de taille déjà dite au journal pour l'enregistrement en cours.
  private var fittedLogged = false

  /// Ajoute un abonné aux images présentées. Appelé à chaque image, sur la file des rappels, hors
  /// du verrou, que l'abonné en ait l'usage ou non : à lui d'écarter vite ce qui ne le concerne pas
  /// (le flux sans spectateur). Rend de quoi le retirer (`removeFrameListener`).
  @discardableResult
  func onEachFrame(_ listener: @escaping () -> Void) -> UUID {
    let id = UUID()
    lock.withLock { frameListeners.append((id, listener)) }
    return id
  }

  /// Retire un abonné aux images (l'enregistrement fini ne tourne plus à chaque image, fiche 346).
  func removeFrameListener(_ id: UUID) {
    lock.withLock { frameListeners.removeAll { $0.id == id } }
  }

  /// Nouvel enregistrement : l'ajustement d'une image tournée ou d'une autre taille sera redit une
  /// fois au journal (une fois par enregistrement, pas une fois pour la vie de l'aide).
  func resetRecordingLog() {
    lock.withLock { fittedLogged = false }
  }

  /// Ajoute un abonné aux changements de vue (écran affiché, rotation de l'interface).
  func onViewChange(_ listener: @escaping (ScreenView) -> Void) {
    lock.withLock { viewListeners.append(listener) }
  }

  init(device: BSDevice) {
    self.device = device
    scale = Double(device.screenScale)
  }

  /// Écrans de l'appareil (au moins un), lus une fois.
  func loadScreens() throws {
    let found = try device.screens()
    lock.withLock {
      screens = found
      currentIndex = 0
    }
    _ = refreshRotation()
  }

  var screenCount: Int { lock.withLock { screens.count } }

  /// Noms et identifiants des écrans, dans l'ordre.
  var screenIdentities: [(name: String, uniqueId: String)] {
    lock.withLock { screens.map { ($0.name, $0.uniqueId) } }
  }

  /// Branche les rappels de chaque écran ; sans eux, la capture marche encore (surface lue à la
  /// demande), l'attente d'un changement d'écran se fait par sondage, et la rotation se relit à
  /// chaque lecture de la vue.
  func start() {
    for (index, candidate) in lock.withLock({ screens }).enumerated() {
      do {
        let token = try candidate.startCallbacks(
          on: callbackQueue,
          frame: { [weak self] in self?.framePresented(index) },
          surface: { [weak self] _ in self?.surfaceReplaced(index) },
          properties: { [weak self] in self?.propertiesChanged(index) })
        lock.withLock { tokens.append((candidate, token)) }
      } catch {
        log("screen \(index) callbacks unavailable: \(error.localizedDescription)")
      }
    }
  }

  func stop() {
    for entry in lock.withLock({ tokens }) { entry.screen.stopCallbacks(entry.token) }
    lock.withLock { tokens = [] }
  }

  var callbacksActive: Bool { lock.withLock { !tokens.isEmpty } }

  private func isCurrent(_ index: Int) -> Bool { lock.withLock { index == currentIndex } }

  private func framePresented(_ index: Int) {
    guard isCurrent(index) else { return }
    frames.signal()
    for listener in lock.withLock({ frameListeners }) { listener.call() }
  }

  /// La surface a été remontée : relue auprès de l'écran à la prochaine lecture (celle que passe
  /// le rappel n'est pas toujours celle que le simulateur continue de peindre).
  private func surfaceReplaced(_ index: Int) {
    guard isCurrent(index) else { return }
    lock.withLock { surface = nil }
    _ = refreshRotation()
  }

  private func propertiesChanged(_ index: Int) {
    if isCurrent(index) { _ = refreshRotation() }
    if screenCount > 1 { onDisplaysMayHaveChanged?() }
  }

  /// Affiche l'écran de rang `index` (iPhone Duo : celui qui est allumé). Sans effet s'il l'est déjà.
  func select(index: Int) {
    let changed: Bool = lock.withLock {
      guard index != currentIndex, screens.indices.contains(index) else { return false }
      currentIndex = index
      surface = nil
      return true
    }
    if changed { _ = refreshRotation(force: true) }
  }

  var selectedIndex: Int { lock.withLock { currentIndex } }

  /// Écrans principaux de l'appareil (lus dans `displayinfo`, appareil à plusieurs écrans).
  func setPrimary(_ ids: Set<String>) {
    let changed = lock.withLock { () -> Bool in
      defer { primaryIds = ids }
      return primaryIds != ids
    }
    if changed { _ = refreshRotation(force: true) }
  }

  /// Relit l'orientation de l'interface de l'écran affiché ; prévient les abonnés si la vue a
  /// changé. Une valeur illisible ou inconnue laisse la rotation telle quelle.
  @discardableResult
  private func refreshRotation(force: Bool = false) -> ScreenView? {
    // Une relecture à la fois, de la lecture à l'annonce : deux appels croisés ne peuvent pas
    // annoncer l'ancienne vue après la nouvelle (relecture 343, m1).
    refreshLock.lock()
    defer { refreshLock.unlock() }
    let current = lock.withLock { screens.indices.contains(currentIndex) ? screens[currentIndex] : nil }
    guard let current else { return nil }
    let value = Int(current.uiOrientation)
    let read = Rotation(uiOrientation: value)
    // Orientation illisible (-1, 0…) : la dernière connue est gardée, et c'est dit une fois.
    if read == nil { logOnce("uiOrientation-\(value)", "screen: unreadable interface orientation \(value), last one kept") }
    lock.withLock { if let read { rotation = read } }
    let view = makeView()
    let notify: Bool = lock.withLock {
      guard force || view != lastView else { return false }
      lastView = view
      return true
    }
    if notify {
      viewSignal.lock()
      viewSeq &+= 1
      viewSignal.broadcast()
      viewSignal.unlock()
      for listener in lock.withLock({ viewListeners }) { listener(view) }
    }
    return view
  }

  private func makeView() -> ScreenView {
    let (index, current, rotation) = lock.withLock {
      (currentIndex, screens.indices.contains(currentIndex) ? screens[currentIndex] : nil, self.rotation)
    }
    let panel = panelPixelSize()
    let points = (
      width: scale > 0 ? Double(panel.width) / scale : 0, height: scale > 0 ? Double(panel.height) / scale : 0
    )
    let size = rotation.interfaceSize(panelWidth: points.width, panelHeight: points.height)
    let primaryIds = lock.withLock { self.primaryIds }
    let uniqueId = current?.uniqueId ?? ""
    return ScreenView(
      index: index, name: current?.name ?? "", uniqueId: uniqueId, rotation: rotation,
      width: size.width, height: size.height, primary: primaryIds.map { $0.contains(uniqueId) })
  }

  /// Vue courante (relue si les rappels manquent).
  func view() -> ScreenView {
    if !callbacksActive, let fresh = refreshRotation() { return fresh }
    return lock.withLock { lastView } ?? makeView()
  }

  /// Numéro du dernier changement de vue, pour `waitForView`.
  var viewSequence: UInt64 {
    viewSignal.lock()
    defer { viewSignal.unlock() }
    return viewSeq
  }

  /// Attend un changement de vue après `sequence`, au plus jusqu'à `deadline` (horloge monotone).
  /// Rend vrai s'il y en a eu un.
  func waitForView(after sequence: UInt64, until deadline: TimeInterval) -> Bool {
    viewSignal.lock()
    defer { viewSignal.unlock() }
    while viewSeq == sequence {
      let left = deadline - ProcessInfo.processInfo.systemUptime
      if left <= 0 { return false }
      _ = viewSignal.wait(until: Date(timeIntervalSinceNow: left))
    }
    return true
  }

  private func currentSurface() throws -> IOSurfaceRef {
    if let surface = lock.withLock({ surface }) { return surface }
    let current = lock.withLock { screens.indices.contains(currentIndex) ? screens[currentIndex] : nil }
    guard let current else { throw ScreenError.noSurface("no display") }
    let fresh: IOSurfaceRef
    do {
      fresh = try current.copySurface()
    } catch {
      throw ScreenError.noSurface(error.localizedDescription)
    }
    lock.withLock { surface = fresh }
    return fresh
  }

  /// Taille de la surface (sens du panneau) en pixels ; à défaut, celle du type d'appareil.
  private func panelPixelSize() -> (width: Int, height: Int) {
    if let surface = try? currentSurface() {
      let width = IOSurfaceGetWidth(surface)
      let height = IOSurfaceGetHeight(surface)
      if width > 0, height > 0 { return (width, height) }
    }
    let pixels = device.screenPixels
    return (Int(pixels.width), Int(pixels.height))
  }

  /// Taille de la surface (sens du panneau) en pixels et rotation, lues ensemble (toucher).
  func panelGeometry() -> (width: Double, height: Double, rotation: Rotation) {
    let panel = panelPixelSize()
    return (Double(panel.width), Double(panel.height), lock.withLock { rotation })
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

  /// Attend le repos de l'écran (aucune image pendant `quiet`), au plus `timeout` (`HelperCore`).
  func waitForQuiet(quiet: TimeInterval, timeout: TimeInterval) -> (quiet: Bool, waited: TimeInterval) {
    HelperCore.waitForQuiet(quiet: quiet, timeout: timeout, frames: frames)
  }

  /// Taille de l'image vue (sens de l'interface) en pixels ; `nil` si elle ne se lit pas.
  func pixelSize() -> (width: Int, height: Int)? {
    guard let surface = try? currentSurface() else { return nil }
    let width = IOSurfaceGetWidth(surface)
    let height = IOSurfaceGetHeight(surface)
    guard width > 0, height > 0 else { return nil }
    return lock.withLock { rotation }.swapsAxes ? (height, width) : (width, height)
  }

  /// Copie l'image courante, droite, dans `buffer` (BGRA, enregistrement, fiche 342). Même taille
  /// et interface droite : copie directe, ligne à ligne. Sinon (interface tournée, autre écran,
  /// surface remontée à une autre taille) : l'image droite est ajustée **entière** dans le tampon,
  /// avec des bandes noires, et c'est dit une fois au journal (fiche 343).
  func copy(into buffer: CVPixelBuffer) throws {
    let surface = try currentSurface()
    let rotation = lock.withLock { self.rotation }
    let width = IOSurfaceGetWidth(surface)
    let height = IOSurfaceGetHeight(surface)
    let destinationWidth = CVPixelBufferGetWidth(buffer)
    let destinationHeight = CVPixelBufferGetHeight(buffer)
    guard width > 0, height > 0 else {
      lock.withLock { self.surface = nil }
      throw ScreenError.noSurface("empty surface")
    }
    // Taille paire de la vidéo : une colonne ou une ligne de bord de moins (fiche 342), copie
    // directe quand même.
    let sameSize = width - destinationWidth <= 1 && height - destinationHeight <= 1 && width >= destinationWidth
      && height >= destinationHeight
    if rotation == .upright && sameSize {
      try copyDirect(surface, width: width, height: height, into: buffer)
      return
    }
    let first = lock.withLock { () -> Bool in
      defer { fittedLogged = true }
      return !fittedLogged
    }
    if first {
      log("recording: screen \(width)×\(height) turned \(rotation.rawValue)° fitted into the video \(destinationWidth)×\(destinationHeight)")
    }
    let image = try image(of: surface)
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    guard let base = CVPixelBufferGetBaseAddress(buffer),
      let context = CGContext(
        data: base, width: destinationWidth, height: destinationHeight, bitsPerComponent: 8,
        bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    else { throw ScreenError.encoding }
    context.setFillColor(CGColor(gray: 0, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: destinationWidth, height: destinationHeight))
    Self.draw(image, rotation: rotation, into: context, width: destinationWidth, height: destinationHeight, fit: true)
  }

  private func copyDirect(_ surface: IOSurfaceRef, width: Int, height: Int, into buffer: CVPixelBuffer) throws {
    IOSurfaceLock(surface, .readOnly, nil)
    defer { IOSurfaceUnlock(surface, .readOnly, nil) }
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    let source = IOSurfaceGetBaseAddress(surface)
    let sourceRow = IOSurfaceGetBytesPerRow(surface)
    guard let destination = CVPixelBufferGetBaseAddress(buffer) else { throw ScreenError.noSurface("no buffer") }
    let destinationRow = CVPixelBufferGetBytesPerRow(buffer)
    let rows = min(height, CVPixelBufferGetHeight(buffer))
    let bytes = min(width, CVPixelBufferGetWidth(buffer)) * 4
    for row in 0..<rows {
      memcpy(destination.advanced(by: row * destinationRow), source.advanced(by: row * sourceRow), bytes)
    }
  }

  /// Dessine `image` (sens du panneau) tournée de `rotation` dans `context` de `width` × `height`
  /// pixels : à pleine taille, ou ajustée entière et centrée (`fit`).
  private static func draw(
    _ image: CGImage, rotation: Rotation, into context: CGContext, width: Int, height: Int, fit: Bool
  ) {
    let turned = rotation.interfaceSize(panelWidth: Double(image.width), panelHeight: Double(image.height))
    let factor = fit ? min(Double(width) / turned.width, Double(height) / turned.height) : Double(width) / turned.width
    let drawn = (width: Double(image.width) * factor, height: Double(image.height) * factor)
    context.interpolationQuality = .medium
    context.translateBy(x: CGFloat(width) / 2, y: CGFloat(height) / 2)
    // CoreGraphics compte les angles dans le sens inverse des aiguilles d'une montre (y vers le
    // haut) : un quart horaire à l'écran est un angle négatif.
    context.rotate(by: -CGFloat(rotation.rawValue) * .pi / 180)
    context.draw(image, in: CGRect(x: -drawn.width / 2, y: -drawn.height / 2, width: drawn.width, height: drawn.height))
  }

  private func image(of surface: IOSurfaceRef) throws -> CGImage {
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

  /// Image droite (sens de l'interface) encodée ; `scale` < 1 réduit l'image (flux du panneau).
  func encoded(format: String, quality: Double, scale: Double = 1) throws -> Data {
    let rotation = lock.withLock { self.rotation }
    var image = try image(of: try currentSurface())
    if scale < 1 || rotation != .upright {
      let turned = rotation.interfaceSize(panelWidth: Double(image.width), panelHeight: Double(image.height))
      let factor = min(scale, 1)
      let width = max(Int(turned.width * factor), 1)
      let height = max(Int(turned.height * factor), 1)
      guard
        let context = CGContext(
          data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
          space: CGColorSpace(name: CGColorSpace.sRGB)!,
          bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
      else { throw ScreenError.encoding }
      Self.draw(image, rotation: rotation, into: context, width: width, height: height, fit: false)
      guard let drawn = context.makeImage() else { throw ScreenError.encoding }
      image = drawn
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
