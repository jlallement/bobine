// Arbre d'accessibilité de l'application au premier plan (fiche 340, ADR-0090), sous la forme
// d'`axe describe-ui` : parcours borné d'une source (le traducteur d'Apple dans l'aide, une fausse
// source dans les essais) et conversion des réponses. Numéros des attributs et des rôles du
// traducteur relevés dans idb (Meta, MIT, voir IDB_REVISION) ; ce code est réécrit.
import Foundation

/// Ce que l'aide sait demander au service d'accessibilité de l'appareil.
public protocol AccessibilitySource {
  associatedtype Element
  /// L'élément racine de l'application au premier plan ; nil si le service n'en donne pas.
  func frontmost(timeout: TimeInterval) throws -> Element?
  /// Les attributs demandés d'un élément, en une requête (numéro → valeur).
  func attributes(_ attributes: [Int], of element: Element, timeout: TimeInterval) throws -> [Int: Any]
  /// Identité stable d'un élément (cycles).
  func identity(of element: Element) -> String
}

/// Numéros d'attribut du traducteur.
public enum AXAttribute {
  public static let children = 8
  public static let frame = 21
  public static let identifier = 25
  public static let isEnabled = 27
  public static let label = 33
  public static let role = 45
  public static let value = 53
  /// Ce que lit chaque élément, en une requête.
  public static let read = [frame, role, label, value, identifier, isEnabled, children]
}

public enum AccessibilityReadError: Error, CustomStringConvertible, Equatable {
  /// Le service n'a rendu aucune application au premier plan : sur un simulateur neuf, son
  /// accessibilité démarre encore (≈ 30 s après la première requête, relevé à l'essai, fiche 340).
  case noApplication
  /// La lecture entière a dépassé sa borne.
  case tooSlow(seconds: TimeInterval)

  public var description: String {
    switch self {
    case .noApplication:
      return "The simulator's accessibility returned no foreground application: it is probably still starting, which takes about 30 s after the first read on a newly booted simulator. Call ios_describe again in a few seconds; ios_screenshot and taps by x/y work meanwhile."
    case let .tooSlow(seconds):
      return "The simulator's accessibility service did not answer: reading the screen took more than \(Int(seconds)) s"
    }
  }
}

public struct AccessibilityLimits: Equatable {
  /// Attente au plus d'une requête.
  public var requestTimeout: TimeInterval = 5
  /// Lecture entière au plus.
  public var readTimeout: TimeInterval = 10
  public var maxDepth = 50
  public var maxElements = 3000

  public init() {}
}

/// Rôles du traducteur, de 1 à 21 (`AX` + nom ; le nom seul est le `type` d'`axe describe-ui`).
public let translatorRoles = [
  "Application", "Button", "CheckBox", "GenericElement", "Group", "Heading", "Image", "Link",
  "RadioButton", "ScrollArea", "ScrollBar", "TabGroup", "Slider", "StaticText", "TextField",
  "WebArea", "TextArea", "Splitter", "PopUpButton", "Sheet", "Grid",
]

public struct AccessibilityTree<Source: AccessibilitySource> {
  public let source: Source
  public let limits: AccessibilityLimits
  /// Horloge en secondes (fausse dans les essais).
  public let now: () -> TimeInterval
  /// Éléments laissés de côté (bornes de profondeur ou de nombre), pour le journal.
  public private(set) var skipped = 0

  public init(source: Source, limits: AccessibilityLimits = AccessibilityLimits(), now: @escaping () -> TimeInterval) {
    self.source = source
    self.limits = limits
    self.now = now
  }

  /// L'écran : un tableau d'une racine (l'application), objets JSON d'`axe describe-ui`.
  public mutating func read() throws -> [[String: Any]] {
    let deadline = now() + limits.readTimeout
    guard let root = try source.frontmost(timeout: try remaining(until: deadline)) else {
      throw AccessibilityReadError.noApplication
    }
    var count = 0
    var ancestors = Set<String>()
    return [try element(root, depth: 0, deadline: deadline, count: &count, ancestors: &ancestors)]
  }

  private func remaining(until deadline: TimeInterval) throws -> TimeInterval {
    let left = deadline - now()
    guard left > 0 else { throw AccessibilityReadError.tooSlow(seconds: limits.readTimeout) }
    return min(limits.requestTimeout, left)
  }

  private mutating func element(
    _ node: Source.Element, depth: Int, deadline: TimeInterval, count: inout Int, ancestors: inout Set<String>
  ) throws -> [String: Any] {
    count += 1
    let identity = source.identity(of: node)
    ancestors.insert(identity)
    defer { ancestors.remove(identity) }
    let values = try source.attributes(AXAttribute.read, of: node, timeout: try remaining(until: deadline))
    var object = Self.convert(values)
    var children: [[String: Any]] = []
    for child in (values[AXAttribute.children] as? [Source.Element]) ?? [] {
      if ancestors.contains(source.identity(of: child)) { continue }
      if depth + 1 > limits.maxDepth || count >= limits.maxElements {
        skipped += 1
        continue
      }
      children.append(try element(child, depth: depth + 1, deadline: deadline, count: &count, ancestors: &ancestors))
    }
    object["children"] = children
    return object
  }

  /// Les attributs d'un élément, sous la forme d'`axe describe-ui` (sans ses enfants).
  public static func convert(_ values: [Int: Any]) -> [String: Any] {
    var object: [String: Any] = [:]
    let roleNumber = (values[AXAttribute.role] as? NSNumber)?.intValue ?? 0
    let roleName = translatorRoles.indices.contains(roleNumber - 1) ? translatorRoles[roleNumber - 1] : nil
    object["type"] = roleName ?? NSNull()
    object["role"] = roleName.map { "AX\($0)" } ?? NSNull()
    object["AXLabel"] = text(values[AXAttribute.label]) ?? NSNull()
    object["AXValue"] = text(values[AXAttribute.value]) ?? NSNull()
    object["AXUniqueId"] = text(values[AXAttribute.identifier]) ?? NSNull()
    if let enabled = values[AXAttribute.isEnabled] as? NSNumber { object["enabled"] = enabled.boolValue }
    if let frame = values[AXAttribute.frame] as? NSValue {
      let rect = frame.rectValue
      object["frame"] = [
        "x": Double(rect.origin.x), "y": Double(rect.origin.y),
        "width": Double(rect.size.width), "height": Double(rect.size.height),
      ]
    }
    return object
  }

  /// Texte d'un attribut : chaîne, texte enrichi ou nombre ; rien d'autre (jamais une description
  /// d'objet).
  static func text(_ value: Any?) -> String? {
    switch value {
    case let string as String: return string
    case let attributed as NSAttributedString: return attributed.string
    case let number as NSNumber: return number.stringValue
    default: return nil
    }
  }
}
