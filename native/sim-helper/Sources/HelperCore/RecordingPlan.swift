// Enregistrement vidéo de l'écran (fiche 342, ADR-0091) : la partie sans encodeur ni simulateur,
// essayée par `swift test` — taille de la vidéo, débit, cadence fixe des images et bornes de durée.
// Code de Bobine.
import Foundation

public enum RecordingPlan {
  /// Images par seconde de la vidéo (cadence fixe, voir `FrameTimeline`).
  public static let maxFPS: Double = 30
  /// Bits par pixel et par image, à `maxFPS` (écran d'iPhone qui bouge sans arrêt : ≈ 7 Mbit/s).
  public static let bitsPerPixel: Double = 0.08
  public static let maxBitRate = 10_000_000
  public static let minBitRate = 1_000_000
  /// Durée la plus longue d'un enregistrement (5 min), quelle que soit la demande.
  public static let maxSeconds: Double = 300
  /// Attente au plus de la fin du fichier à l'arrêt (le MP4 est réécrit d'un bloc ; 5 min d'écran :
  /// quelques centaines de Mo). À la sortie (SIGTERM), 2 s au plus : SIGKILL suit de 3 s.
  public static let finishSeconds: Double = 10
  /// Intervalle des fragments du MP4 : un fichier interrompu reste lisible jusqu'au dernier.
  public static let fragmentSeconds: Double = 1

  /// Taille de la vidéo : celle de l'écran, arrondie au pair inférieur (H.264 en 4:2:0) ; `nil`
  /// si l'écran est trop petit pour faire une vidéo.
  public static func videoSize(width: Int, height: Int) -> (width: Int, height: Int)? {
    let w = width - width % 2
    let h = height - height % 2
    guard w >= 2, h >= 2 else { return nil }
    return (w, h)
  }

  /// Débit moyen visé, en bits par seconde, borné.
  public static func bitRate(width: Int, height: Int) -> Int {
    let wanted = Double(width) * Double(height) * maxFPS * bitsPerPixel
    return min(max(Int(wanted.rounded()), minBitRate), maxBitRate)
  }

  /// Durée demandée, ramenée entre 1 s et `maxSeconds` (absente ou illisible : `maxSeconds`).
  public static func duration(requested: Double?) -> Double {
    guard let requested, requested.isFinite else { return maxSeconds }
    return min(max(requested, 1), maxSeconds)
  }
}

/// Cadence fixe de la vidéo : l'image n est à n/30 s, sans trou ni écart. Un MP4 fragmenté
/// n'accepte qu'une durée d'image constante : avec des instants libres (une image par image
/// présentée), l'écrivain échoue au bout de quelques secondes (AVFoundation -11800, cause -16341,
/// mesuré le 2026-12-09 sur Xcode 27.2). Un écran immobile répète donc l'image précédente (sans
/// copie), et un retard se rattrape par des images répétées, jamais par un saut d'index.
public struct FrameTimeline {
  public let fps: Int32
  public let start: TimeInterval
  /// Index de la prochaine image à ajouter.
  public private(set) var next: Int64 = 0

  public init(start: TimeInterval, fps: Int32 = Int32(RecordingPlan.maxFPS)) {
    self.start = start
    self.fps = fps
  }

  /// Nombre d'images dues à `now` : de `next` jusqu'à l'image de cet instant comprise.
  public func due(at now: TimeInterval) -> Int64 {
    let elapsed = max(now - start, 0)
    let current = Int64((elapsed * Double(fps)).rounded(.down))
    return max(current + 1 - next, 0)
  }

  /// Une image vient d'être ajoutée : rend son index.
  public mutating func appended() -> Int64 {
    defer { next += 1 }
    return next
  }

  /// Durée de la vidéo en millisecondes, d'après les images ajoutées.
  public var durationMs: Int { Int(next * 1000 / Int64(fps)) }
}
