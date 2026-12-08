// Clavier et boutons par le service `dtuhidd`. Usages USB HID (page clavier 0x07) d'un clavier
// américain ; boutons par usages de la page « Consumer » (0x0C), relevés dans idb (MIT).
import Foundation

public enum KeyboardError: Error, CustomStringConvertible {
  case unsupportedCharacter(Character)
  case unknownButton(String)

  public var description: String {
    switch self {
    case let .unsupportedCharacter(c): "cannot type \(String(reflecting: String(c))) with a US keyboard"
    case let .unknownButton(name): "unknown hardware button \(name)"
    }
  }
}

public enum USKeyboard {
  public static let leftShift: UInt64 = 0xE1
  public static let leftOption: UInt64 = 0xE2
  public static let leftCommand: UInt64 = 0xE3
  public static let v: UInt64 = 0x19

  private static let plain: [Character: UInt64] = {
    var map: [Character: UInt64] = [:]
    for (offset, c) in "abcdefghijklmnopqrstuvwxyz".enumerated() { map[c] = 0x04 + UInt64(offset) }
    for (offset, c) in "1234567890".enumerated() { map[c] = 0x1E + UInt64(offset) }
    let others: [(Character, UInt64)] = [
      ("\n", 0x28), ("\t", 0x2B), (" ", 0x2C), ("-", 0x2D), ("=", 0x2E), ("[", 0x2F), ("]", 0x30),
      ("\\", 0x31), (";", 0x33), ("'", 0x34), ("`", 0x35), (",", 0x36), (".", 0x37), ("/", 0x38),
    ]
    for (c, usage) in others { map[c] = usage }
    return map
  }()

  private static let shifted: [Character: Character] = {
    var map: [Character: Character] = [:]
    for c in "abcdefghijklmnopqrstuvwxyz" { map[Character(c.uppercased())] = c }
    let pairs = Array(zip("!@#$%^&*()_+{}|:\"~<>?", "1234567890-=[]\\;'`,./"))
    for (shifted, base) in pairs { map[shifted] = base }
    return map
  }()

  /// L'usage d'un caractère, et s'il faut Maj.
  public static func usage(for character: Character) throws -> (usage: UInt64, shift: Bool) {
    if let usage = plain[character] { return (usage, false) }
    if let base = shifted[character], let usage = plain[base] { return (usage, true) }
    throw KeyboardError.unsupportedCharacter(character)
  }
}

public enum HardwareButtons {
  /// (page, usage) ; Apple Pay : deux appuis sur le bouton latéral.
  public static func usage(_ name: String) throws -> (page: UInt64, code: UInt64) {
    switch name {
    case "home": return (0x0C, 0x40)
    case "lock", "side-button", "apple-pay": return (0x0C, 0x30)
    case "siri": return (0x0C, 0xCF)
    default: throw KeyboardError.unknownButton(name)
    }
  }
}
