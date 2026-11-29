/**
 * Raccourcis annoncés par les boutons (`aria-keyshortcuts`, fiche 306) : la syntaxe des noms de
 * touches (`KeyboardEvent.key`), ⌘ sur macOS et Ctrl ailleurs pour `CmdOrCtrl`.
 */
import { describe, expect, it } from 'vitest'
import { ariaKeyShortcut, SHORTCUTS } from './shortcuts'

describe('ariaKeyShortcut', () => {
  it.each([
    ['CmdOrCtrl+N', true, 'Meta+N'],
    ['CmdOrCtrl+N', false, 'Control+N'],
    ['CmdOrCtrl+Shift+A', true, 'Meta+Shift+A'],
    ['CommandOrControl+Shift+A', false, 'Control+Shift+A'],
    ['Alt+CmdOrCtrl+Up', true, 'Alt+Meta+ArrowUp'],
    ['Alt+CmdOrCtrl+Down', false, 'Alt+Control+ArrowDown'],
    ['Ctrl+`', true, 'Control+`'],
    ['CmdOrCtrl+,', true, 'Meta+,'],
    ['CmdOrCtrl+.', true, 'Meta+.'],
    ['CmdOrCtrl+/', true, 'Meta+/'],
    ['CmdOrCtrl+?', true, 'Meta+?'],
    ['CmdOrCtrl++', true, 'Meta++'],
    ['Alt+Space', true, 'Alt+Space'],
    ['Shift+Alt+Space', false, 'Shift+Alt+Space'],
    ['CmdOrCtrl+1', true, 'Meta+1'],
    ['Command+Option+B', true, 'Meta+Alt+B'],
    ['F5', true, 'F5'],
    ['', true, '']
  ])('%s (macOS : %s) → %s', (accelerator, mac, expected) => {
    expect(ariaKeyShortcut(accelerator, mac)).toBe(expected)
  })

  it('chaque raccourci du menu donne une annonce sans morceau vide ni nom d’Electron', () => {
    for (const s of SHORTCUTS) {
      for (const mac of [true, false]) {
        const aria = ariaKeyShortcut(s.accelerator, mac)
        expect(
          aria.split('+').every((part) => part.length > 0),
          aria
        ).toBe(true)
        expect(aria).not.toMatch(/CmdOrCtrl|CommandOrControl/)
      }
    }
  })
})
