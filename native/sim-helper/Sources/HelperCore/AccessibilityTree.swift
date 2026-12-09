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
  /// Processus de l'application qui porte l'élément ; nil s'il ne le dit pas.
  func process(of element: Element) -> Int32?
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
  /// Élément dont le contenu est dessiné par un autre processus (vue web…) : un groupe, comme le
  /// lit AppKit (règle relevée dans idb, `AXRawTranslationReader`).
  public static let isRemoteElement = 66
  /// Ce que lit chaque élément, en une requête.
  public static let read = [frame, role, label, value, identifier, isEnabled, isRemoteElement, children]
}

/// Taille de l'écran en points, annoncée par `hello`.
public struct ScreenSize: Equatable {
  public var width: Double
  public var height: Double
  public init(width: Double, height: Double) {
    self.width = width
    self.height = height
  }

  /// Le cadre couvre-t-il l'écran, dans l'une ou l'autre orientation (à un point près) ?
  public func isCovered(by frame: [String: Double]) -> Bool {
    guard let x = frame["x"], let y = frame["y"], let w = frame["width"], let h = frame["height"] else {
      return false
    }
    let covers = { (width: Double, height: Double) in
      x <= 1 && y <= 1 && x + w >= width - 1 && y + h >= height - 1
    }
    return covers(width, height) || covers(height, width)
  }
}

public enum AccessibilityReadError: Error, CustomStringConvertible, Equatable {
  /// Le service n'a rendu aucune application au premier plan : sur un simulateur neuf, son
  /// accessibilité démarre encore (≈ 30 s après la première requête, relevé à l'essai, fiche 340).
  case noApplication
  /// Aucune application au premier plan depuis trop longtemps après la mise en route : la lecture
  /// par l'aide n'est pas disponible sur cet appareil.
  case notStarted(seconds: TimeInterval)
  /// L'écran a changé pendant la lecture (autre application au premier plan à la fin, racine qui
  /// n'est pas une application plein écran, ou plus d'application après avoir été prête).
  case screenChanged
  /// La lecture entière a dépassé sa borne.
  case tooSlow(seconds: TimeInterval)

  /// Code d'erreur du protocole de l'aide.
  public var code: String {
    switch self {
    case .noApplication: return "accessibility-starting"
    case .notStarted: return "accessibility-unavailable"
    case .screenChanged: return "screen-changed"
    case .tooSlow: return "accessibility-timeout"
    }
  }

  public var description: String {
    switch self {
    case .noApplication:
      return "The simulator's accessibility returned no foreground application: it is probably still starting, which takes about 30 s after the first read on a newly booted simulator. Call ios_describe again in a few seconds; ios_screenshot and taps by x/y work meanwhile."
    case let .notStarted(seconds):
      return "The simulator's accessibility still returns no foreground application \(Int(seconds)) s after the helper asked it to start: reading the screen natively is not available on this simulator."
    case .screenChanged:
      return "The simulator screen changed while it was being read (another app came to the foreground or the screen was switching). Call ios_describe again."
    case let .tooSlow(seconds):
      return "The simulator's accessibility service did not answer: reading the screen took more than \(Int(seconds)) s"
    }
  }
}

/// Mise en route de l'accessibilité d'un appareil (fiche 340) : tant qu'elle n'a jamais rendu
/// d'application, une lecture sans application est « démarre encore », puis, passé `limit`
/// secondes depuis la première question, « pas disponible ». Une fois prête, une lecture sans
/// application est un écran en train de changer.
public struct AccessibilityStartup {
  public let limit: TimeInterval
  public private(set) var askedAt: TimeInterval?
  public private(set) var ready = false

  /// 120 s : mises en route mesurées de 35 à 51 s (fiche 340) ; une marge large, car le refus qui
  /// suit (lecture indisponible, fiche 344) vaut jusqu'à la relance de l'aide.
  public init(limit: TimeInterval = 120) { self.limit = limit }

  /// La première question est posée (lancement de l'aide).
  public mutating func asked(at time: TimeInterval) { if askedAt == nil { askedAt = time } }

  /// Une application a été rendue.
  public mutating func answered() { ready = true }

  /// Service muet (délai dépassé, pas de réponse) : avant d'avoir jamais rendu d'application,
  /// c'est la mise en route qui se poursuit (relevé à l'essai réel : une requête peut expirer
  /// juste avant que l'accessibilité réponde), bornée comme elle ; une fois prête, nil (l'erreur
  /// du service reste telle quelle).
  public func unanswered(at time: TimeInterval) -> AccessibilityReadError? {
    ready ? nil : noApplication(at: time)
  }

  /// L'erreur à rendre pour une lecture qui a échoué à `time`. `foundApplication` : le service a
  /// rendu une application au premier plan pendant cette lecture — il est donc prêt, quoi qu'il
  /// arrive ensuite (revue MA1). `silent` : l'erreur est un service muet (délai, pas de réponse) ;
  /// `tooSlow` l'est toujours. Seule l'absence d'application, ou un service muet avant d'avoir
  /// jamais rendu d'application, compte comme mise en route.
  public mutating func failure(
    _ error: Error, foundApplication: Bool, silent: Bool, at time: TimeInterval
  ) -> Error {
    if foundApplication { ready = true }
    if let read = error as? AccessibilityReadError {
      switch read {
      case .noApplication: return noApplication(at: time)
      case .tooSlow: return unanswered(at: time) ?? read
      default: return read
      }
    }
    return silent ? unanswered(at: time) ?? error : error
  }

  /// L'erreur à rendre pour une lecture sans application à `time`.
  public func noApplication(at time: TimeInterval) -> AccessibilityReadError {
    if ready { return .screenChanged }
    let elapsed = time - (askedAt ?? time)
    return elapsed > limit ? .notStarted(seconds: elapsed) : .noApplication
  }
}

public struct AccessibilityLimits: Equatable {
  /// Attente au plus d'une requête.
  public var requestTimeout: TimeInterval = 5
  /// Lecture entière au plus.
  public var readTimeout: TimeInterval = 10
  public var maxDepth = 50
  public var maxElements = 3000
  /// Écran annoncé par `hello` : la racine doit le couvrir ; nil : pas de contrôle.
  public var screen: ScreenSize?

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
  /// Le service a rendu une application au premier plan pendant cette lecture (mise en route
  /// finie), même si la lecture échoue ensuite.
  public private(set) var foundApplication = false

  public init(source: Source, limits: AccessibilityLimits = AccessibilityLimits(), now: @escaping () -> TimeInterval) {
    self.source = source
    self.limits = limits
    self.now = now
  }

  /// L'écran : un tableau d'une racine (l'application), objets JSON d'`axe describe-ui`. Refusé
  /// (`screenChanged`) si la racine n'est pas une application qui couvre l'écran, ou si une autre
  /// application est au premier plan à la fin de la lecture : jamais l'arbre d'un écran qui bouge.
  public mutating func read() throws -> [[String: Any]] {
    let deadline = now() + limits.readTimeout
    guard let root = try source.frontmost(timeout: try remaining(until: deadline)) else {
      throw AccessibilityReadError.noApplication
    }
    foundApplication = true
    let rootValues = try source.attributes(AXAttribute.read, of: root, timeout: try remaining(until: deadline))
    let rootObject = Self.convert(rootValues)
    guard rootObject["role"] as? String == "AXApplication" else { throw AccessibilityReadError.screenChanged }
    if let screen = limits.screen {
      guard let frame = rootObject["frame"] as? [String: Double], screen.isCovered(by: frame) else {
        throw AccessibilityReadError.screenChanged
      }
    }
    var count = 0
    var ancestors = Set<String>()
    let tree = try element(
      root, values: rootValues, depth: 0, deadline: deadline, count: &count, ancestors: &ancestors)
    let after = try source.frontmost(timeout: try remaining(until: deadline))
    guard let before = source.process(of: root), let after, source.process(of: after) == before else {
      throw AccessibilityReadError.screenChanged
    }
    return [tree]
  }

  private func remaining(until deadline: TimeInterval) throws -> TimeInterval {
    let left = deadline - now()
    guard left > 0 else { throw AccessibilityReadError.tooSlow(seconds: limits.readTimeout) }
    return min(limits.requestTimeout, left)
  }

  private mutating func element(
    _ node: Source.Element, values known: [Int: Any]? = nil, depth: Int, deadline: TimeInterval,
    count: inout Int, ancestors: inout Set<String>
  ) throws -> [String: Any] {
    count += 1
    let identity = source.identity(of: node)
    ancestors.insert(identity)
    defer { ancestors.remove(identity) }
    let values = try known ?? source.attributes(AXAttribute.read, of: node, timeout: try remaining(until: deadline))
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
    let known = translatorRoles.indices.contains(roleNumber - 1) ? translatorRoles[roleNumber - 1] : nil
    let remote = (values[AXAttribute.isRemoteElement] as? NSNumber)?.boolValue ?? false
    let roleName = remote && known != nil ? "Group" : known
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
