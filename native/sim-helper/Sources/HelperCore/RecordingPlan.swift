// Enregistrement vidéo de l'écran (fiche 342, ADR-0091) : la partie sans encodeur ni simulateur,
// essayée par `swift test` — taille de la vidéo, débit, cadence des images et bornes de durée.
// Code de Bobine.
import Foundation

public enum RecordingPlan {
  /// Images par seconde au plus : une image par image présentée, jamais plus souvent.
  public static let maxFPS: Double = 30
  /// Bits par pixel et par image, à `maxFPS` (écran d'iPhone qui bouge sans arrêt : ≈ 7 Mbit/s).
  public static let bitsPerPixel: Double = 0.08
  public static let maxBitRate = 10_000_000
  public static let minBitRate = 1_000_000
  /// Durée la plus longue d'un enregistrement (5 min), quelle que soit la demande.
  public static let maxSeconds: Double = 300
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

/// Cadence des images : une image présentée est ajoutée tout de suite si la précédente date d'au
/// moins un intervalle ; sinon, une seule image est prévue pour la fin de l'intervalle (elle
/// prendra l'écran de ce moment-là, le plus récent). Jamais d'empilement.
public struct FrameCadence {
  public enum Decision: Equatable {
    /// Ajouter l'image maintenant.
    case append
    /// Prévoir un ajout dans ce nombre de secondes.
    case schedule(after: TimeInterval)
    /// Un ajout est déjà prévu : rien à faire.
    case alreadyScheduled
  }

  public let interval: TimeInterval
  private var lastAppend: TimeInterval?
  private var scheduled = false

  public init(fps: Double = RecordingPlan.maxFPS) {
    interval = 1 / fps
  }

  /// Une image vient d'être présentée à `now` (horloge monotone).
  public mutating func presented(at now: TimeInterval) -> Decision {
    if scheduled { return .alreadyScheduled }
    guard let last = lastAppend, now - last < interval else { return .append }
    scheduled = true
    return .schedule(after: last + interval - now)
  }

  /// Une image a été ajoutée à `now` (tout de suite, ou à l'heure prévue).
  public mutating func appended(at now: TimeInterval) {
    lastAppend = now
    scheduled = false
  }

  /// L'ajout prévu n'a pas eu lieu (encodeur pas prêt…) : on peut en prévoir un autre.
  public mutating func skipped() {
    scheduled = false
  }
}

/// Instant d'une image dans la vidéo : secondes depuis le départ, strictement croissant (une image
/// qui ne l'est pas est écartée : l'encodeur refuserait tout le fichier).
public struct PresentationClock {
  public let start: TimeInterval
  private(set) public var last: TimeInterval?

  public init(start: TimeInterval) { self.start = start }

  /// Secondes depuis le départ pour une image prise à `now`, ou `nil` si elle n'avance pas d'au
  /// moins une milliseconde sur la précédente.
  public mutating func time(at now: TimeInterval) -> TimeInterval? {
    let t = max(now - start, 0)
    if let last, t < last + 0.001 { return nil }
    last = t
    return t
  }
}
