// Enregistrement vidéo de l'écran (fiche 342, ADR-0091) : H.264 dans un MP4 fragmenté, écrit par
// `AVAssetWriter` (encodeur matériel du Mac), une image par image présentée, 30 par seconde au
// plus. Tout passe par une seule file (`queue`) : l'écrivain n'est jamais touché ailleurs.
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
  /// Fin non demandée (limite de durée, encodeur en échec) : le résultat, à dire à Bobine.
  var onEnded: (([String: Any]) -> Void)?

  private final class Session {
    let path: String
    let writer: AVAssetWriter
    let input: AVAssetWriterInput
    let adaptor: AVAssetWriterInputPixelBufferAdaptor
    let width: Int
    let height: Int
    var clock: PresentationClock
    var cadence = FrameCadence()
    var lastBuffer: CVPixelBuffer?
    var frames = 0
    var dropped = 0
    var limit: DispatchSourceTimer?
    /// Sans rappels d'images : sondage à la cadence de l'enregistrement.
    var poll: DispatchSourceTimer?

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
      clock = PresentationClock(start: start)
    }
  }

  init(screen: Screen) {
    self.screen = screen
    screen.onEachFrame { [weak self] in self?.presented() }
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
          description: "The video encoder did not start: \(writer.error?.localizedDescription ?? "unknown error")")
      }
      writer.startSession(atSourceTime: .zero)
      let current = Session(
        path: path, writer: writer, input: input, adaptor: adaptor, width: size.width, height: size.height,
        start: now())
      session = current
      // Première image tout de suite : un écran immobile n'en présente pas d'autre.
      append(current)
      let seconds = RecordingPlan.duration(requested: maxSeconds)
      let limit = DispatchSource.makeTimerSource(queue: queue)
      limit.schedule(deadline: .now() + seconds)
      limit.setEventHandler { [weak self] in
        guard let self, let session = self.session, session === current else { return }
        if let result = self.finish(session, reason: "limit") { self.onEnded?(result) }
      }
      limit.resume()
      current.limit = limit
      if !screen.callbacksActive {
        let poll = DispatchSource.makeTimerSource(queue: queue)
        poll.schedule(deadline: .now(), repeating: 1 / RecordingPlan.maxFPS)
        poll.setEventHandler { [weak self] in self?.presentedOnQueue() }
        poll.resume()
        current.poll = poll
      }
      log("recording \(size.width)×\(size.height) to \(path), at most \(Int(seconds)) s")
      return ["width": size.width, "height": size.height, "maxSeconds": seconds]
    }
  }

  // MARK: - Images

  private func presented() {
    queue.async { [weak self] in self?.presentedOnQueue() }
  }

  private func presentedOnQueue() {
    guard let current = session else { return }
    switch current.cadence.presented(at: now()) {
    case .append:
      append(current)
    case let .schedule(after):
      queue.asyncAfter(deadline: .now() + after) { [weak self] in
        guard let self, self.session === current else { return }
        self.append(current)
      }
    case .alreadyScheduled:
      break
    }
  }

  /// Ajoute l'écran de maintenant (sur la file).
  private func append(_ current: Session) {
    let at = now()
    guard current.input.isReadyForMoreMediaData, let pool = current.adaptor.pixelBufferPool else {
      current.dropped += 1
      current.cadence.skipped()
      return
    }
    var made: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
    guard let buffer = made, (try? screen.copy(into: buffer)) != nil else {
      current.dropped += 1
      current.cadence.skipped()
      return
    }
    write(current, buffer, at: at)
  }

  private func write(_ current: Session, _ buffer: CVPixelBuffer, at: TimeInterval) {
    current.cadence.appended(at: at)
    guard let seconds = current.clock.time(at: at) else { return }
    if current.adaptor.append(buffer, withPresentationTime: CMTime(seconds: seconds, preferredTimescale: 600)) {
      current.frames += 1
      current.lastBuffer = buffer
    } else if current.writer.status == .failed {
      log("video encoder failed: \(current.writer.error?.localizedDescription ?? "?")")
      if var result = finish(current, reason: "error") {
        result["message"] = "The video encoder failed: \(current.writer.error?.localizedDescription ?? "unknown error")"
        onEnded?(result)
      }
    } else {
      current.dropped += 1
    }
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
    queue.sync {
      guard let current = session else { return }
      _ = finish(current, reason: "exit", timeout: timeout)
    }
  }

  var recording: Bool { queue.sync { session != nil } }

  /// Finit `current` (sur la file) : dernière image répétée à l'heure de l'arrêt, puis
  /// `finishWriting`, attendu au plus `timeout` secondes. `nil` si ce n'est plus la session en cours.
  private func finish(_ current: Session, reason: String, timeout: TimeInterval = 5) -> [String: Any]? {
    guard session === current else { return nil }
    session = nil
    current.limit?.cancel()
    current.poll?.cancel()
    let end = now()
    // La durée du fichier est celle de l'enregistrement, même si l'écran n'a plus bougé.
    if current.writer.status == .writing, let last = current.lastBuffer, current.input.isReadyForMoreMediaData,
      let seconds = current.clock.time(at: end)
    {
      if current.adaptor.append(last, withPresentationTime: CMTime(seconds: seconds, preferredTimescale: 600)) {
        current.frames += 1
      }
    }
    var failure = current.writer.error?.localizedDescription
    if current.writer.status == .writing {
      current.input.markAsFinished()
      let done = DispatchSemaphore(value: 0)
      current.writer.finishWriting { done.signal() }
      if done.wait(timeout: .now() + timeout) == .timedOut {
        failure = "the video file was not finished in time"
      } else if current.writer.status != .completed {
        failure = current.writer.error?.localizedDescription ?? "the video file could not be finished"
      }
    }
    let bytes = (try? FileManager.default.attributesOfItem(atPath: current.path)[.size] as? NSNumber)?.intValue ?? 0
    var result: [String: Any] = [
      "path": current.path, "reason": reason, "durationMs": Int(((current.clock.last ?? 0) * 1000).rounded()),
      "frames": current.frames, "dropped": current.dropped, "bytes": bytes,
      "width": current.width, "height": current.height,
    ]
    if let failure { result["failure"] = failure }
    log("recording ended (\(reason)): \(current.frames) frames, \(bytes) bytes\(failure.map { ", \($0)" } ?? "")")
    return result
  }
}
