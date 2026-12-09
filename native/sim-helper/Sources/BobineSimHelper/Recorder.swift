// Enregistrement vidéo de l'écran (fiche 342, ADR-0091) : H.264 dans un MP4 fragmenté, écrit par
// `AVAssetWriter` (encodeur matériel du Mac), à cadence fixe de 30 images/s (`FrameTimeline`) :
// l'écran n'est copié que s'il a changé, sinon l'image précédente est répétée. Tout passe par une
// seule file (`queue`) : l'écrivain n'est jamais touché ailleurs.
import AVFoundation
import CoreVideo
import Foundation
import HelperCore

struct RecordError: Error, CustomStringConvertible {
  let code: String
  let description: String
}

final class Recorder: @unchecked Sendable {
  private let screen: Screen
  private let queue = DispatchQueue(label: "bobine.record", qos: .userInitiated)
  private var session: Session?
  /// Lus hors de la file : un enregistrement tourne (sinon une image présentée ne coûte rien ici),
  /// et l'heure limite de sortie (SIGTERM) que toute attente de fin de fichier respecte.
  private let flags = NSLock()
  private var recordingNow = false
  /// Abonnement aux images présentées, le temps d'un enregistrement seulement (fiche 346).
  private var frameListener: UUID?
  private var exitDeadline: TimeInterval?
  /// Fin non demandée (limite de durée, encodeur en échec) : le résultat, à dire à Bobine.
  var onEnded: (([String: Any]) -> Void)?

  private final class Session {
    let path: String
    let writer: AVAssetWriter
    let input: AVAssetWriterInput
    let adaptor: AVAssetWriterInputPixelBufferAdaptor
    let width: Int
    let height: Int
    var timeline: FrameTimeline
    var lastBuffer: CVPixelBuffer?
    /// L'écran a changé depuis la dernière copie (toujours vrai sans rappels d'images).
    var changed = true
    /// Images copies de l'écran (les autres répètent la précédente).
    var copies = 0
    /// Battements où l'encodeur n'était pas prêt (rattrapés ensuite par des images répétées).
    var late = 0
    var limit: DispatchSourceTimer?
    var tick: DispatchSourceTimer?

    init(
      path: String, writer: AVAssetWriter, input: AVAssetWriterInput,
      adaptor: AVAssetWriterInputPixelBufferAdaptor, width: Int, height: Int, start: TimeInterval
    ) {
      self.path = path
      self.writer = writer
      self.input = input
      self.adaptor = adaptor
      self.width = width
      self.height = height
      timeline = FrameTimeline(start: start)
    }
  }

  init(screen: Screen) {
    self.screen = screen
  }

  private func now() -> TimeInterval { ProcessInfo.processInfo.systemUptime }

  // MARK: - Départ

  /// Démarre un enregistrement dans `path` (fichier neuf ; son dossier existe), au plus
  /// `maxSeconds`. Rend la taille de la vidéo.
  func start(path: String, maxSeconds: Double?) throws -> [String: Any] {
    try queue.sync {
      if session != nil { throw RecordError(code: "recording-busy", description: "A recording is already in progress on this simulator") }
      guard let pixels = screen.pixelSize(), let size = RecordingPlan.videoSize(width: pixels.width, height: pixels.height)
      else { throw RecordError(code: "record-unavailable", description: "The simulator screen cannot be read yet") }
      let url = URL(fileURLWithPath: path)
      if FileManager.default.fileExists(atPath: path) {
        throw RecordError(code: "bad-request", description: "The recording file already exists: \(path)")
      }
      let writer: AVAssetWriter
      do {
        writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
      } catch {
        throw RecordError(code: "record-unavailable", description: "The video file cannot be created: \(error.localizedDescription)")
      }
      writer.movieFragmentInterval = CMTime(seconds: RecordingPlan.fragmentSeconds, preferredTimescale: 600)
      let input = AVAssetWriterInput(
        mediaType: .video,
        outputSettings: [
          AVVideoCodecKey: AVVideoCodecType.h264,
          AVVideoWidthKey: size.width,
          AVVideoHeightKey: size.height,
          AVVideoCompressionPropertiesKey: [
            AVVideoAverageBitRateKey: RecordingPlan.bitRate(width: size.width, height: size.height),
            AVVideoExpectedSourceFrameRateKey: Int(RecordingPlan.maxFPS),
            AVVideoMaxKeyFrameIntervalDurationKey: 2,
            AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
          ],
        ])
      input.expectsMediaDataInRealTime = true
      let adaptor = AVAssetWriterInputPixelBufferAdaptor(
        assetWriterInput: input,
        sourcePixelBufferAttributes: [
          kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
          kCVPixelBufferWidthKey as String: size.width,
          kCVPixelBufferHeightKey as String: size.height,
        ])
      guard writer.canAdd(input) else {
        throw RecordError(code: "record-unavailable", description: "The video encoder refused the screen size \(size.width)×\(size.height)")
      }
      writer.add(input)
      guard writer.startWriting() else {
        try? FileManager.default.removeItem(at: url)
        throw RecordError(
          code: "record-unavailable",
          description: "The video encoder did not start: \(Recorder.describe(writer.error))")
      }
      writer.startSession(atSourceTime: .zero)
      let current = Session(
        path: path, writer: writer, input: input, adaptor: adaptor, width: size.width, height: size.height,
        start: now())
      session = current
      flags.withLock { recordingNow = true }
      screen.resetRecordingLog()
      frameListener = screen.onEachFrame { [weak self] in self?.presented() }
      // Première image tout de suite, puis un battement par image : la cadence ne dépend pas de
      // l'écran (un écran immobile n'en présente pas d'autre).
      catchUp(current)
      let tick = DispatchSource.makeTimerSource(queue: queue)
      tick.schedule(deadline: .now() + 1 / RecordingPlan.maxFPS, repeating: 1 / RecordingPlan.maxFPS, leeway: .milliseconds(2))
      let polling = !screen.callbacksActive
      tick.setEventHandler { [weak self] in
        guard let self, self.session === current else { return }
        if polling { current.changed = true }
        self.catchUp(current)
      }
      tick.resume()
      current.tick = tick
      let seconds = RecordingPlan.duration(requested: maxSeconds)
      let limit = DispatchSource.makeTimerSource(queue: queue)
      limit.schedule(deadline: .now() + seconds)
      limit.setEventHandler { [weak self] in
        guard let self, let session = self.session, session === current else { return }
        if let result = self.finish(session, reason: "limit") { self.onEnded?(result) }
      }
      limit.resume()
      current.limit = limit
      log("recording \(size.width)×\(size.height) to \(path), at most \(Int(seconds)) s")
      return ["width": size.width, "height": size.height, "maxSeconds": seconds]
    }
  }

  // MARK: - Images

  private func presented() {
    guard flags.withLock({ recordingNow }) else { return }
    queue.async { [weak self] in self?.session?.changed = true }
  }

  /// Ajoute les images dues (sur la file) : la dernière est l'écran de maintenant s'il a changé ;
  /// les autres (retard à rattraper) répètent l'image précédente.
  private func catchUp(_ current: Session) {
    // Un écrivain en échec se dit « pas prêt » : sans ce test, l'échec ne se verrait qu'à l'arrêt.
    if current.writer.status == .failed { return failed(current) }
    let due = current.timeline.due(at: now())
    guard due > 0 else { return }
    for k in 0..<due {
      guard current.input.isReadyForMoreMediaData else {
        current.late += 1
        return
      }
      let fresh = k == due - 1 && (current.changed || current.lastBuffer == nil)
      guard let buffer = fresh ? (copy(current) ?? current.lastBuffer) : current.lastBuffer else { return }
      let index = current.timeline.next
      if current.adaptor.append(buffer, withPresentationTime: CMTime(value: index, timescale: current.timeline.fps)) {
        _ = current.timeline.appended()
        current.lastBuffer = buffer
      } else {
        if current.writer.status == .failed { failed(current) }
        return
      }
    }
  }

  /// Copie l'écran dans un tampon neuf de l'encodeur ; `nil` si l'écran est illisible.
  private func copy(_ current: Session) -> CVPixelBuffer? {
    guard let pool = current.adaptor.pixelBufferPool else { return nil }
    var made: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
    guard let buffer = made, (try? screen.copy(into: buffer)) != nil else { return nil }
    current.changed = false
    current.copies += 1
    return buffer
  }

  /// Attend `done` au plus `timeout` secondes, et jamais au-delà de l'heure limite de sortie.
  private func wait(_ done: DispatchSemaphore, timeout: TimeInterval) -> Bool {
    let end = now() + timeout
    while true {
      if done.wait(timeout: .now() + 0.05) == .success { return true }
      let limit = min(end, flags.withLock { exitDeadline } ?? end)
      if now() >= limit { return false }
    }
  }

  /// L'encodeur a échoué en route : le fichier est fini (ce qui est écrit reste lisible) et dit.
  private func failed(_ current: Session) {
    let cause = Recorder.describe(current.writer.error)
    log("video encoder failed: \(cause)")
    if var result = finish(current, reason: "error") {
      result["message"] = "The video encoder failed: \(cause)"
      onEnded?(result)
    }
  }

  /// Une erreur d'AVFoundation avec son domaine, son code et sa cause : le texte seul (« The
  /// operation could not be completed ») ne dit rien.
  static func describe(_ error: Error?) -> String {
    guard let error = error as NSError? else { return "unknown error" }
    var text = "\(error.localizedDescription) (\(error.domain) \(error.code))"
    if let under = error.userInfo[NSUnderlyingErrorKey] as? NSError {
      text += ", cause: \(under.domain) \(under.code)"
    }
    return text
  }

  // MARK: - Fin

  /// Arrête l'enregistrement en cours et finit le fichier ; rend son résultat.
  func stop() throws -> [String: Any] {
    try queue.sync {
      guard let current = session else {
        throw RecordError(code: "not-recording", description: "No recording in progress on this simulator")
      }
      guard let result = finish(current, reason: "stopped") else {
        throw RecordError(code: "not-recording", description: "No recording in progress on this simulator")
      }
      return result
    }
  }

  /// Avant de sortir (stdin fermé, SIGTERM, simulateur arrêté) : le fichier est fini, au plus
  /// `timeout` secondes. Sans effet sans enregistrement.
  func finishBeforeExit(timeout: TimeInterval = 2) {
    // Un arrêt déjà en cours sur la file (`recordStop`) abrège aussi son attente : SIGKILL suit
    // SIGTERM de 3 s, la sortie doit venir avant.
    flags.withLock { exitDeadline = now() + timeout }
    queue.sync {
      guard let current = session else { return }
      _ = finish(current, reason: "exit", timeout: timeout)
    }
  }

  var recording: Bool { queue.sync { session != nil } }

  /// Finit `current` (sur la file) : dernière image répétée à l'heure de l'arrêt, puis
  /// `finishWriting`, attendu au plus `timeout` secondes. `nil` si ce n'est plus la session en cours.
  private func finish(
    _ current: Session, reason: String, timeout: TimeInterval = RecordingPlan.finishSeconds
  ) -> [String: Any]? {
    guard session === current else { return nil }
    session = nil
    flags.withLock { recordingNow = false }
    if let frameListener { screen.removeFrameListener(frameListener) }
    frameListener = nil
    current.limit?.cancel()
    current.tick?.cancel()
    // La durée du fichier est celle de l'enregistrement : les images dues jusqu'à l'arrêt.
    if current.writer.status == .writing { catchUp(current) }
    var failure = current.writer.error.map { Recorder.describe($0) }
    if current.writer.status == .writing {
      current.input.markAsFinished()
      let done = DispatchSemaphore(value: 0)
      current.writer.finishWriting { done.signal() }
      if !wait(done, timeout: timeout) {
        failure = "the video file was not finished in time"
      } else if current.writer.status != .completed {
        failure = current.writer.error.map { Recorder.describe($0) } ?? "the video file could not be finished"
      }
    }
    let bytes = (try? FileManager.default.attributesOfItem(atPath: current.path)[.size] as? NSNumber)?.intValue ?? 0
    var result: [String: Any] = [
      "path": current.path, "reason": reason, "durationMs": current.timeline.durationMs,
      "frames": Int(current.timeline.next), "copies": current.copies, "late": current.late, "bytes": bytes,
      "width": current.width, "height": current.height,
    ]
    if let failure { result["failure"] = failure }
    log("recording ended (\(reason)): \(current.timeline.next) frames (\(current.copies) copies, \(current.late) late), \(bytes) bytes\(failure.map { ", \($0)" } ?? "")")
    return result
  }
}
