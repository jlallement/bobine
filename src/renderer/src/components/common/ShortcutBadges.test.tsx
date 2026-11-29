/**
 * Maintenir ⌘ montre les raccourcis (fiche 306) : apparition après l'appui tenu, disparition au
 * relâchement et à tout ce qui montre qu'on fait autre chose ; aucune touche avalée ; rien de
 * focalisable ni d'annoncé (les boutons annoncent eux-mêmes leur raccourci).
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALL_FEATURES } from '@shared/platform'
import { setKeyNotation, SHORTCUTS } from '@shared/shortcuts'
import { Tip } from './Menus'
import { HOLD_MS, ShortcutBadges, shortcutBadges } from './ShortcutBadges'

const app = (window.api as unknown as { app: Record<string, unknown> }).app
let original: unknown

/** Boîte visible pour tout élément (jsdom n'en calcule pas). */
function boxes(box = { left: 100, top: 100, width: 30, height: 24 }) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        ...box,
        right: box.left + box.width,
        bottom: box.top + box.height,
        x: box.left,
        y: box.top,
        toJSON: () => ({})
      }) as DOMRect
  )
}

function page(features = ALL_FEATURES) {
  app['features'] = features
  render(
    <Tooltip.Provider>
      <Tip label="Barre latérale" command="toggle-sidebar">
        <button data-testid="sidebar">B</button>
      </Tip>
      <Tip label="Rechercher" command="search">
        <button data-testid="search">K</button>
      </Tip>
      <Tip label="Sans raccourci">
        <button data-testid="plain">P</button>
      </Tip>
      <input data-testid="field" />
      <ShortcutBadges />
    </Tooltip.Provider>
  )
}

const hold = (key = 'Meta', init: KeyboardEventInit = {}) => {
  fireEvent.keyDown(window, { key, metaKey: key === 'Meta', ctrlKey: key === 'Control', ...init })
  act(() => void vi.advanceTimersByTime(HOLD_MS))
}
const shown = () => screen.queryAllByTestId('shortcut-badge').map((b) => b.textContent)

beforeEach(() => {
  original = app['features']
  vi.useFakeTimers()
  boxes()
})
afterEach(() => {
  app['features'] = original
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('boutons : leur raccourci annoncé', () => {
  it('un bouton avec un raccourci du menu l’annonce (`aria-keyshortcuts`) et le porte pour la pastille', () => {
    page()
    const button = screen.getByTestId('sidebar')
    expect(button.getAttribute('aria-keyshortcuts')).toBe('Meta+B')
    expect(button.dataset['shortcutKeys']).toBe(
      SHORTCUTS.find((s) => s.command === 'toggle-sidebar')?.keys
    )
    // Sans raccourci : rien de plus qu'avant.
    const plain = screen.getByTestId('plain')
    expect(plain.hasAttribute('aria-keyshortcuts')).toBe(false)
    expect(plain.hasAttribute('data-shortcut-keys')).toBe(false)
  })
})

describe('maintenir ⌘', () => {
  it('appui tenu : une pastille par bouton à raccourci, décorative, sans pointeur ni focus', () => {
    page()
    fireEvent.keyDown(window, { key: 'Meta', metaKey: true })
    act(() => void vi.advanceTimersByTime(HOLD_MS - 50))
    expect(shown()).toEqual([])
    act(() => void vi.advanceTimersByTime(50))
    expect(shown()).toEqual(['⌘B', '⌘K'])
    const layer = screen.getByTestId('shortcut-badges')
    expect(layer.getAttribute('aria-hidden')).toBe('true')
    expect(layer.querySelector('button, a, input, [tabindex]')).toBeNull()
    expect(document.activeElement).toBe(document.body)
  })

  it('relâcher ⌘ les retire ; relâcher avant le délai : rien ne paraît', () => {
    page()
    hold()
    fireEvent.keyUp(window, { key: 'Meta' })
    expect(shown()).toEqual([])
    fireEvent.keyDown(window, { key: 'Meta', metaKey: true })
    act(() => void vi.advanceTimersByTime(HOLD_MS / 2))
    fireEvent.keyUp(window, { key: 'Meta' })
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(shown()).toEqual([])
  })

  it('un raccourci tapé (⌘B) : aucune pastille, et la touche passe (ni empêchée ni arrêtée)', () => {
    page()
    const seen = vi.fn()
    window.addEventListener('keydown', seen)
    fireEvent.keyDown(window, { key: 'Meta', metaKey: true })
    const b = new KeyboardEvent('keydown', {
      key: 'b',
      metaKey: true,
      bubbles: true,
      cancelable: true
    })
    window.dispatchEvent(b)
    act(() => void vi.advanceTimersByTime(HOLD_MS * 2))
    expect(shown()).toEqual([])
    expect(b.defaultPrevented).toBe(false)
    expect(seen).toHaveBeenCalledTimes(2)
    window.removeEventListener('keydown', seen)
  })

  it('une autre touche pendant qu’elles sont là les retire (le raccourci part quand même)', () => {
    page()
    hold()
    expect(shown()).toHaveLength(2)
    const k = new KeyboardEvent('keydown', {
      key: 'k',
      metaKey: true,
      bubbles: true,
      cancelable: true
    })
    act(() => void window.dispatchEvent(k))
    expect(shown()).toEqual([])
    expect(k.defaultPrevented).toBe(false)
  })

  it('l’appui répété (touche tenue) ne relance pas le délai ; clic, fenêtre qui perd le focus, taille qui change : retirées', () => {
    page()
    fireEvent.keyDown(window, { key: 'Meta', metaKey: true })
    act(() => void vi.advanceTimersByTime(HOLD_MS - 100))
    fireEvent.keyDown(window, { key: 'Meta', metaKey: true, repeat: true })
    act(() => void vi.advanceTimersByTime(100))
    expect(shown()).toHaveLength(2)
    fireEvent.pointerDown(window)
    expect(shown()).toEqual([])
    hold()
    act(() => void window.dispatchEvent(new Event('blur')))
    expect(shown()).toEqual([])
    hold()
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(shown()).toEqual([])
  })

  it('⌘ avec ⇧, ⌥ ou ⌃ : pas un appui seul, rien', () => {
    page()
    hold('Meta', { shiftKey: true })
    hold('Meta', { altKey: true })
    hold('Meta', { ctrlKey: true })
    expect(shown()).toEqual([])
  })

  it('macOS : Ctrl tenu ne montre rien (ce n’est pas la touche des raccourcis)', () => {
    page()
    hold('Control')
    expect(shown()).toEqual([])
  })

  it('hors macOS : Ctrl tenu les montre, dans la notation de la plateforme ; ⌘ (touche Windows) rien', () => {
    setKeyNotation(false)
    try {
      page({ ...ALL_FEATURES, commandKey: false })
      hold('Meta')
      expect(shown()).toEqual([])
      fireEvent.keyUp(window, { key: 'Meta' })
      hold('Control')
      expect(shown()).toEqual(['Ctrl+B', 'Ctrl+K'])
      expect(screen.getByTestId('sidebar').getAttribute('aria-keyshortcuts')).toBe('Control+B')
    } finally {
      setKeyNotation(true)
    }
  })

  it('dans un champ de saisie aussi, sans rien y écrire ni y voler le focus', () => {
    page()
    const field = screen.getByTestId('field') as HTMLInputElement
    field.focus()
    fireEvent.keyDown(field, { key: 'Meta', metaKey: true })
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(shown()).toHaveLength(2)
    expect(document.activeElement).toBe(field)
    expect(field.value).toBe('')
  })
})

describe('quels boutons', () => {
  it('ni caché, ni hors de la fenêtre, ni sous un dialogue (caché aux lecteurs d’écran), ni sans taille', () => {
    vi.restoreAllMocks()
    const root = document.createElement('div')
    root.innerHTML = `
      <button data-shortcut-keys="⌘A" id="ok"></button>
      <div aria-hidden="true"><button data-shortcut-keys="⌘B" id="behind"></button></div>
      <button data-shortcut-keys="⌘C" id="far"></button>
      <button data-shortcut-keys="⌘D" id="flat"></button>
      <div inert><button data-shortcut-keys="⌘E"></button></div>
    `
    document.body.appendChild(root)
    const at = (left: number, top: number, width = 20, height = 20) =>
      ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
    const where: Record<string, DOMRect> = {
      ok: at(10, 10),
      far: at(window.innerWidth + 50, 10),
      flat: at(10, 10, 0, 0)
    }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      return where[this.id] ?? at(10, 10)
    })
    expect(shortcutBadges(root).map((b) => b.keys)).toEqual(['⌘A'])
    root.remove()
  })

  it('couvert par autre chose au point visé : pas de pastille', () => {
    const root = document.createElement('div')
    root.innerHTML = `<button data-shortcut-keys="⌘A"></button><div id="cover"></div>`
    document.body.appendChild(root)
    const cover = root.querySelector('#cover') as Element
    const doc = document as Document & {
      elementFromPoint?: (x: number, y: number) => Element | null
    }
    const before = doc.elementFromPoint
    doc.elementFromPoint = () => cover
    expect(shortcutBadges(root)).toEqual([])
    doc.elementFromPoint = before as never
    root.remove()
  })

  it('près du bord : la pastille reste dans la fenêtre', () => {
    boxes({ left: window.innerWidth - 10, top: window.innerHeight - 10, width: 10, height: 10 })
    const root = document.createElement('div')
    root.innerHTML = `<button data-shortcut-keys="⌘A"></button>`
    document.body.appendChild(root)
    const [badge] = shortcutBadges(root)
    expect(badge?.left).toBeLessThanOrEqual(window.innerWidth - 8)
    expect(badge?.top).toBeLessThanOrEqual(window.innerHeight - 8)
    root.remove()
  })
})
