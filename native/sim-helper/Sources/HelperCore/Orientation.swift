// Rotation de l'écran et écrans multiples (fiche 343, ADR-0092), sans simulateur : rotation lue
// dans les propriétés de l'écran, taille de l'interface, conversion d'un point de l'interface vers
// le panneau non tourné, écran allumé et cible tactile d'un appareil à plusieurs écrans. Code de
// Bobine ; la conversion suit la formule `unrotatedPoint` d'idb (MIT), réécrite.
import Foundation

/// De combien l'interface est tournée par rapport au panneau de l'écran, dans le sens horaire :
/// l'image droite s'obtient en tournant la surface de cet angle.
public enum Rotation: Int, Equatable, Sendable, CaseIterable {
  case upright = 0
  case clockwise = 90
  case upsideDown = 180
  case counterClockwise = 270

  /// Depuis `uiOrientation` des propriétés de l'écran (relevé le 2026-12-09) : 1 droit,
  /// 3 tourné de 90°, 4 de 270°, 2 tête en bas. Autre valeur : inconnue.
  public init?(uiOrientation: Int) {
    switch uiOrientation {
    case 1: self = .upright
    case 3: self = .clockwise
    case 2: self = .upsideDown
    case 4: self = .counterClockwise
    default: return nil
    }
  }

  /// La largeur et la hauteur s'échangent-elles ?
  public var swapsAxes: Bool { self == .clockwise || self == .counterClockwise }

  /// Taille vue dans l'interface, depuis celle du panneau (pixels ou points).
  public func interfaceSize(panelWidth: Double, panelHeight: Double) -> (width: Double, height: Double) {
    swapsAxes ? (panelHeight, panelWidth) : (panelWidth, panelHeight)
  }

  /// Point de l'interface (repère de l'image droite, taille `width` × `height`) vers le point
  /// correspondant du panneau non tourné, dans les mêmes unités.
  public func panelPoint(x: Double, y: Double, interfaceWidth w: Double, interfaceHeight h: Double)
    -> (x: Double, y: Double)
  {
    switch self {
    case .upright: return (x, y)
    // Image = surface tournée de 90° horaire : x = H_panneau − y_s, y = x_s.
    case .clockwise: return (y, w - x)
    case .upsideDown: return (w - x, h - y)
    // Image = surface tournée de 90° antihoraire : x = y_s, y = L_panneau − x_s.
    case .counterClockwise: return (h - y, x)
    }
  }

  /// Inverse de `panelPoint` : point du panneau vers l'interface.
  public func interfacePoint(x: Double, y: Double, panelWidth pw: Double, panelHeight ph: Double)
    -> (x: Double, y: Double)
  {
    switch self {
    case .upright: return (x, y)
    case .clockwise: return (ph - y, x)
    case .upsideDown: return (pw - x, ph - y)
    case .counterClockwise: return (y, pw - x)
    }
  }

  /// Point de l'interface, en points, normalisé dans le panneau (0…1, borné) pour le toucher.
  public func normalizedPanelPoint(x: Double, y: Double, interfaceWidth w: Double, interfaceHeight h: Double)
    -> (x: Double, y: Double)
  {
    let p = panelPoint(x: x, y: y, interfaceWidth: w, interfaceHeight: h)
    let panel = swapsAxes ? (w: h, h: w) : (w: w, h: h)
    let clamp = { (v: Double) in min(max(v, 0), 1) }
    guard panel.w > 0, panel.h > 0 else { return (0, 0) }
    return (clamp(p.x / panel.w), clamp(p.y / panel.h))
  }
}

/// Un écran tel que le décrit l'action CoreDevice `displayinfo`.
public struct DisplayState: Equatable, Sendable {
  public var uniqueId: String
  public var name: String
  public var active: Bool
  /// `backlightState` vaut `activeOn`.
  public var lit: Bool
  /// Écran principal de l'appareil (`primary`) : l'écran extérieur de l'iPhone Duo (relevé).
  public var primary: Bool
  public init(uniqueId: String, name: String, active: Bool, lit: Bool, primary: Bool = false) {
    self.uniqueId = uniqueId
    self.name = name
    self.active = active
    self.lit = lit
    self.primary = primary
  }

  /// Lit la réponse de `displayinfo` (liste d'écrans, clés relevées le 2026-12-09). Un écran
  /// sans identifiant est ignoré.
  public static func parse(_ displays: [[String: Any]]) -> [DisplayState] {
    displays.compactMap { d in
      guard let id = d["uniqueId"] as? String, !id.isEmpty else { return nil }
      return DisplayState(
        uniqueId: id,
        name: d["name"] as? String ?? "",
        active: d["active"] as? Bool ?? false,
        lit: (d["backlightState"] as? String) == "activeOn",
        primary: d["primary"] as? Bool ?? false
      )
    }
  }

  /// L'écran allumé : le seul actif et éclairé. Aucun ou plusieurs : on ne devine pas (nil).
  public static func lit(_ displays: [DisplayState]) -> DisplayState? {
    let on = displays.filter { $0.active && $0.lit }
    return on.count == 1 ? on[0] : nil
  }
}

/// Service HID annoncé par `connectedServices` (universal HID).
public struct HIDServiceInfo: Equatable, Sendable {
  public var serviceID: UInt64
  public var usagePage: Int
  public var usage: Int
  public var displayUUID: String?
  public init(serviceID: UInt64, usagePage: Int, usage: Int, displayUUID: String?) {
    self.serviceID = serviceID
    self.usagePage = usagePage
    self.usage = usage
    self.displayUUID = displayUUID
  }

  /// Cible tactile (champ `target` de l'évènement digitizer) de chaque écran, par `uniqueId` :
  /// les écrans tactiles (page 13, usage 4) donnent `_ServiceID & 0xFF`.
  public static func touchTargets(_ services: [HIDServiceInfo]) -> [String: UInt32] {
    var targets: [String: UInt32] = [:]
    for s in services where s.usagePage == 13 && s.usage == 4 {
      guard let display = s.displayUUID, !display.isEmpty else { continue }
      targets[display] = UInt32(s.serviceID & 0xFF)
    }
    return targets
  }

  /// Cible tactile de l'écran allumé (relevé au toucher le 2026-12-09, iPhone Duo) : l'écran
  /// principal (extérieur) se touche par la cible par défaut 0 — sa cible annoncée (1) reste sans
  /// effet ; un autre écran (intérieur) par sa cible annoncée (3) — la cible 0 ne l'atteint pas.
  /// Cible inconnue : 0.
  public static func touchTarget(for display: DisplayState, in targets: [String: UInt32]) -> UInt32 {
    display.primary ? 0 : targets[display.uniqueId] ?? 0
  }
}

/// Posture d'un appareil à charnière, choisie par l'utilisateur ou l'agent.
public enum Posture: String, Equatable, Sendable, CaseIterable {
  case closed
  case halfOpen = "half_open"
  case open

  /// Angle de la charnière envoyé au simulateur, en degrés (0 fermé, 180 à plat).
  public var angle: Double {
    switch self {
    case .closed: return 0
    case .halfOpen: return 90
    case .open: return 180
    }
  }
}
