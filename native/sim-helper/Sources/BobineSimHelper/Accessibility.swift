// Lecture de l'écran par l'accessibilité (fiche 340, ADR-0090) : le traducteur d'Apple, par
// CoreSimulator, sur une file à part (une lecture ne retarde ni gestes ni captures).
import CSimBridge
import Foundation
import HelperCore

/// La source réelle : `BSAccessibility` (Objective-C), créée au premier usage.
struct DeviceAccessibility: AccessibilitySource {
  let reader: BSAccessibility

  func frontmost(timeout: TimeInterval) throws -> AnyObject? {
    // nil sans erreur : pas d'application au premier plan (mise en route, fiche 340).
    let root: Any? = try reader.frontmost(withTimeout: timeout)
    return root as AnyObject?
  }

  func attributes(_ attributes: [Int], of element: AnyObject, timeout: TimeInterval) throws -> [Int: Any] {
    let values = try reader.attributes(attributes.map { NSNumber(value: $0) }, ofElement: element, timeout: timeout)
    var result: [Int: Any] = [:]
    for (key, value) in values { result[key.intValue] = value }
    return result
  }

  func identity(of element: AnyObject) -> String { BSAccessibility.identity(ofElement: element) }

  func process(of element: AnyObject) -> Int32? {
    let pid = BSAccessibility.process(ofElement: element)
    return pid >= 0 ? pid : nil
  }
}

final class ScreenReader {
  let queue = DispatchQueue(label: "bobine.accessibility", qos: .userInitiated)
  private let device: BSDevice
  private let screen: ScreenSize?
  private var source: DeviceAccessibility?
  /// Sur `queue` : mise en route de l'accessibilité (bornée à 60 s, fiche 340).
  private var startup = AccessibilityStartup()
  private let clock = { ProcessInfo.processInfo.systemUptime }

  /// `screen` : taille de l'écran en points annoncée par `hello` (la racine lue doit la couvrir).
  init(device: BSDevice, screen: ScreenSize?) {
    self.device = device
    self.screen = screen
  }

  /// Sur `queue` : la source, créée au premier appel (cadriciel chargé, traducteur créé).
  private func ready() throws -> DeviceAccessibility {
    if let source { return source }
    let made = DeviceAccessibility(reader: try BSAccessibility(device: device))
    source = made
    return made
  }

  /// Sur `queue` : charge le cadriciel et pose une première question au service. Sur un simulateur
  /// neuf, c'est elle qui met en route son accessibilité (≈ 30 s, relevé à l'essai, fiche 340) :
  /// posée dès le lancement de l'aide, la lecture de l'agent arrive plus tard, prête.
  func prepare() throws {
    startup.asked(at: clock())
    let source = try ready()
    let root = try source.frontmost(timeout: AccessibilityLimits().requestTimeout)
    if root != nil { startup.answered() }
    log(root == nil ? "accessibility: starting (no foreground application yet)" : "accessibility: ready")
  }

  /// Sur `queue` : l'écran, sous la forme d'`axe describe-ui`, et le nombre d'éléments laissés de
  /// côté (bornes de profondeur ou de nombre ; 0 : arbre complet).
  func describe() throws -> (elements: [[String: Any]], truncated: Int) {
    startup.asked(at: clock())
    var limits = AccessibilityLimits()
    limits.screen = screen
    var tree = AccessibilityTree(source: try ready(), limits: limits, now: clock)
    do {
      let elements = try tree.read()
      startup.answered()
      if tree.skipped > 0 { log("describe: \(tree.skipped) elements left out (depth or count bound)") }
      return (elements, tree.skipped)
    } catch AccessibilityReadError.noApplication {
      throw startup.noApplication(at: clock())
    } catch let error as AccessibilityReadError where error == .tooSlow(seconds: limits.readTimeout) {
      throw startup.unanswered(at: clock()) ?? error
    } catch let error as NSError
      where error.domain == BSAccessibilityErrorDomain
      && (error.code == BSAccessibilityTimeout || error.code == BSAccessibilityNoAnswer)
    {
      throw startup.unanswered(at: clock()) ?? error
    }
  }
}
