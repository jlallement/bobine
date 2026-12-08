// Table « caractère → touches » (fiche 338), lue dans les dispositions installées avec macOS
// (français, allemand, britannique, américain : présentes sur tout Mac).
import Foundation
import HelperCore
import XCTest

final class KeyLayoutTests: XCTestCase {
  private func table(_ name: String) throws -> [Character: [KeyStroke]] {
    try KeyLayout.table(layoutData: KeyLayout.layoutData(id: "com.apple.keylayout.\(name)"))
  }

  private func key(_ usage: UInt8, shift: Bool = false, option: Bool = false) -> KeyStroke {
    KeyStroke(usage: usage, shift: shift, option: option)
  }

  func testFrenchAzerty() throws {
    let fr = try table("French")
    XCTAssertEqual(fr["a"], [key(0x14)])  // touche Q
    XCTAssertEqual(fr["q"], [key(0x04)])  // touche A
    XCTAssertEqual(fr["z"], [key(0x1A)])  // touche W
    XCTAssertEqual(fr["1"], [key(0x1E, shift: true)])  // Maj + &
    XCTAssertEqual(fr["&"], [key(0x1E)])
    XCTAssertEqual(fr["é"], [key(0x1F)])
    XCTAssertEqual(fr["@"], [key(0x64)])
    XCTAssertEqual(fr["#"], [key(0x64, shift: true)])
    XCTAssertEqual(fr["<"], [key(0x35)])
    XCTAssertEqual(fr["€"], [key(0x30, option: true)])
    XCTAssertEqual(fr["Z"], [key(0x1A, shift: true)])
    // Une frappe gagne sur une touche morte (Option + ^ → ô) ; sinon touche morte puis lettre.
    XCTAssertEqual(fr["ô"], [key(0x2F, option: true)])
    XCTAssertEqual(fr["û"], [key(0x2F), key(0x18)])
    XCTAssertEqual(fr["ö"], [key(0x2F, shift: true), key(0x12)])
    XCTAssertEqual(fr["^"], [key(0x2F), key(0x2C)])
    XCTAssertEqual(fr["\n"], [key(0x28)])
    XCTAssertEqual(fr[" "], [key(0x2C)])
  }

  func testGermanQwertz() throws {
    let de = try table("German")
    XCTAssertEqual(de["z"], [key(0x1C)])
    XCTAssertEqual(de["y"], [key(0x1D)])
    XCTAssertEqual(de["ü"], [key(0x2F)])
    XCTAssertEqual(de["ß"], [key(0x2D)])
    XCTAssertEqual(de["@"], [key(0x0F, option: true)])  // Option + L
    XCTAssertEqual(de["#"], [key(0x31)])
  }

  func testBritishAndUS() throws {
    let gb = try table("British")
    XCTAssertEqual(gb["£"], [key(0x20, shift: true)])
    XCTAssertEqual(gb["@"], [key(0x1F, shift: true)])
    let us = try table("US")
    XCTAssertEqual(us["a"], [key(0x04)])
    XCTAssertEqual(us["@"], [key(0x1F, shift: true)])
    XCTAssertEqual(us["`"], [key(0x35)])
    XCTAssertEqual(us["é"], [key(0x08, option: true), key(0x08)])  // ´ mort puis e
    // Tout l'ASCII imprimable de la table américaine d'avant reste tapable.
    for c in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_=+[]{};:'\",.<>/?`~ " {
      XCTAssertNotNil(us[c], "US \(c)")
    }
  }

  func testUnknownLayout() {
    XCTAssertThrowsError(try KeyLayout.layoutData(id: "com.apple.keylayout.Nope"))
  }

  func testStrokeTokens() throws {
    XCTAssertEqual(try KeyStroke.parse("20:0 30:1 8:2 4:3"), [
      key(20), key(30, shift: true), key(8, option: true), key(4, shift: true, option: true),
    ])
    XCTAssertEqual(key(0x1E, shift: true).token, "30:1")
    XCTAssertEqual(try KeyStroke.parse(""), [])
    for bad in ["20", "20:4", "x:0", "300:0", "3:0", "20:0:1"] {
      XCTAssertThrowsError(try KeyStroke.parse(bad), bad)
    }
  }
}
