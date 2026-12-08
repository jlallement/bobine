// Table « caractère → touches » d'une disposition de clavier (fiche 338), calculée par les API
// publiques de macOS : Text Input Sources pour trouver la disposition, `UCKeyTranslate` pour lire
// ce que produit chaque touche. Les noms de disposition d'iOS (`hw=` des modes de saisie) sont ceux
// de macOS : la même table vaut pour le clavier matériel du simulateur.
import Carbon
import Foundation

/// Une frappe : usage USB HID (page clavier 0x07) et modificateurs gauches tenus pendant l'appui.
public struct KeyStroke: Equatable, Sendable {
  public let usage: UInt8
  public let shift: Bool
  public let option: Bool

  public init(usage: UInt8, shift: Bool = false, option: Bool = false) {
    self.usage = usage
    self.shift = shift
    self.option = option
  }

  /// Forme du protocole (`usage:modificateurs`, Maj = 1, Option = 2), lue par `KeyStroke.parse`.
  public var token: String { "\(usage):\((shift ? 1 : 0) | (option ? 2 : 0))" }

  /// Frappes du protocole : `usage:modificateurs` séparés par des espaces.
  public static func parse(_ keys: String) throws -> [KeyStroke] {
    try keys.split(separator: " ").map { token in
      let parts = token.split(separator: ":")
      guard parts.count == 2, let usage = UInt8(parts[0]), let mods = UInt8(parts[1]), mods <= 3,
        usage >= 0x04, usage <= 0x64
      else { throw KeyLayoutError.badStroke(String(token)) }
      return KeyStroke(usage: usage, shift: mods & 1 != 0, option: mods & 2 != 0)
    }
  }
}

public enum KeyLayoutError: Error, CustomStringConvertible {
  case unknownLayout(String)
  case noLayoutData(String)
  case badStroke(String)

  public var description: String {
    switch self {
    case let .unknownLayout(id): "keyboard layout \(id) is not installed on this Mac"
    case let .noLayoutData(id): "keyboard layout \(id) has no key map"
    case let .badStroke(token): "bad key stroke \(token)"
    }
  }
}

public enum KeyLayout {
  /// Touches de la zone alphanumérique : code virtuel de macOS (`kVK_*`, `Events.h`) → usage HID.
  /// Relevé sur iOS 27.2 (fiche 338), en US comme en français : l'usage 0x35 donne la touche de
  /// `kVK_ANSI_Grave` (0x32 ; `` ` `` en US, `<` en français) et 0x64 celle de `kVK_ISO_Section`
  /// (0x0A ; `§` en US, `@` en français), sans l'inversion des claviers ISO de macOS.
  static let keys: [(virtual: UInt16, usage: UInt8)] = [
    (0x00, 0x04), (0x0B, 0x05), (0x08, 0x06), (0x02, 0x07), (0x0E, 0x08), (0x03, 0x09),
    (0x05, 0x0A), (0x04, 0x0B), (0x22, 0x0C), (0x26, 0x0D), (0x28, 0x0E), (0x25, 0x0F),
    (0x2E, 0x10), (0x2D, 0x11), (0x1F, 0x12), (0x23, 0x13), (0x0C, 0x14), (0x0F, 0x15),
    (0x01, 0x16), (0x11, 0x17), (0x20, 0x18), (0x09, 0x19), (0x0D, 0x1A), (0x07, 0x1B),
    (0x10, 0x1C), (0x06, 0x1D),
    (0x12, 0x1E), (0x13, 0x1F), (0x14, 0x20), (0x15, 0x21), (0x17, 0x22), (0x16, 0x23),
    (0x1A, 0x24), (0x1C, 0x25), (0x19, 0x26), (0x1D, 0x27),
    (0x31, 0x2C), (0x1B, 0x2D), (0x18, 0x2E), (0x21, 0x2F), (0x1E, 0x30), (0x2A, 0x31),
    (0x29, 0x33), (0x27, 0x34), (0x32, 0x35), (0x2B, 0x36), (0x2F, 0x37), (0x2C, 0x38),
    (0x0A, 0x64),
  ]

  /// Modificateurs essayés, du plus simple au plus chargé (état de `UCKeyTranslate` : `>> 8`).
  static let modifiers: [(shift: Bool, option: Bool, state: UInt32)] = [
    (false, false, 0), (true, false, UInt32(shiftKey >> 8)), (false, true, UInt32(optionKey >> 8)),
    (true, true, UInt32((shiftKey | optionKey) >> 8)),
  ]

  /// Données `uchr` de la disposition `id` (`com.apple.keylayout.French`), parmi les sources
  /// installées (pas seulement celles choisies par l'utilisateur).
  public static func layoutData(id: String) throws -> Data {
    let filter = [kTISPropertyInputSourceID as String: id] as CFDictionary
    guard let list = TISCreateInputSourceList(filter, true)?.takeRetainedValue() as? [TISInputSource],
      let source = list.first
    else { throw KeyLayoutError.unknownLayout(id) }
    guard let raw = TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData) else {
      throw KeyLayoutError.noLayoutData(id)
    }
    return Unmanaged<CFData>.fromOpaque(raw).takeUnretainedValue() as Data
  }

  /// Premier type de clavier ISO connu du système (4 sur les Mac actuels) : celui d'iOS (la touche
  /// 0x64 existe).
  static let isoKeyboardType: UInt32 = {
    for type in 0..<256 where KBGetLayoutType(Int16(type)) == kKeyboardISO { return UInt32(type) }
    return 4
  }()

  /// La table : pour chaque caractère (une graphie), la suite de frappes la plus courte, à longueur
  /// égale celle aux moindres modificateurs. Retour et tabulation sont ajoutés (touches fixes).
  public static func table(layoutData data: Data) -> [Character: [KeyStroke]] {
    var table: [Character: [KeyStroke]] = ["\n": [KeyStroke(usage: 0x28)], "\t": [KeyStroke(usage: 0x2B)]]
    data.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
      guard let base = bytes.baseAddress else { return }
      let layout = base.assumingMemoryBound(to: UCKeyboardLayout.self)
      var deadKeys: [(stroke: KeyStroke, state: UInt32)] = []
      func translate(_ key: UInt16, _ mods: UInt32, _ dead: inout UInt32) -> String {
        var length = 0
        var chars = [UniChar](repeating: 0, count: 8)
        let status = UCKeyTranslate(
          layout, key, UInt16(kUCKeyActionDown), mods, isoKeyboardType, 0, &dead, chars.count, &length, &chars)
        return status == noErr ? String(utf16CodeUnits: chars, count: length) : ""
      }
      func record(_ text: String, _ strokes: [KeyStroke]) {
        guard text.count == 1, let c = text.first, table[c] == nil else { return }
        guard let scalar = c.unicodeScalars.first, scalar.value >= 0x20, scalar.value != 0x7F else { return }
        table[c] = strokes
      }
      // Une frappe.
      for mod in modifiers {
        for key in keys {
          var dead: UInt32 = 0
          let text = translate(key.virtual, mod.state, &dead)
          let stroke = KeyStroke(usage: key.usage, shift: mod.shift, option: mod.option)
          // Touche morte : rien d'écrit, un état d'attente rendu.
          if text.isEmpty && dead != 0 { deadKeys.append((stroke, dead)) } else { record(text, [stroke]) }
        }
      }
      // Touche morte puis une touche (`^` puis `e` → `ê`, `^` puis espace → `^`).
      for (deadStroke, state) in deadKeys {
        for mod in modifiers {
          for key in keys {
            var dead = state
            // Une seconde touche morte ne compose rien (texte vide) : ignorée.
            let text = translate(key.virtual, mod.state, &dead)
            record(text, [deadStroke, KeyStroke(usage: key.usage, shift: mod.shift, option: mod.option)])
          }
        }
      }
    }
    return table
  }

  /// Table au format JSON de `--keymap` : `{"layout": id, "keys": {"é": "31:0", "ê": "47:0 8:0"}}`.
  public static func json(id: String, table: [Character: [KeyStroke]]) throws -> Data {
    var keys: [String: String] = [:]
    for (c, strokes) in table { keys[String(c)] = strokes.map(\.token).joined(separator: " ") }
    return try JSONSerialization.data(withJSONObject: ["layout": id, "keys": keys], options: [.sortedKeys])
  }
}
