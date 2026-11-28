/**
 * Barre « Appareil » du navigateur intégré (fiche 295, lot 2) contre un faux `window.api` : ce
 * qu'elle montre de l'état du main, et le réglage que chaque geste envoie (menu, champs, collage,
 * clavier, rotation, thème, essai de l'agent, réglage non appliqué). La pose réelle de la page, la
 * zone qui ne bouge pas d'un pixel et les captures sont dans l'e2e `browser-device-bar`.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { t } from 'i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserDeviceRequest, BrowserState } from '@shared/browser'
import { BrowserTab } from './BrowserTab'

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
)

const CONV = 'c-device'
const base: BrowserState = {
  conversationId: CONV,
  tabs: [{ id: 't1', title: 'Accueil', url: 'http://localhost:5173/' }],
  activeTab: 't1',
  url: 'http://localhost:5173/',
  title: 'Accueil',
  loading: false,
  canGoBack: false,
  canGoForward: false,
  zoom: 1,
  areaSize: { width: 558, height: 689 }
}
const RESPONSIVE: BrowserDeviceRequest = { kind: 'responsive', colorScheme: null }
const IPHONE_14: BrowserDeviceRequest = {
  kind: 'preset',
  id: 'iphone-14',
  landscape: false,
  colorScheme: null
}
const USER = { screen: 'user', colorScheme: 'user' } as const

let stateListener: ((s: BrowserState) => void) | null = null
const api = {
  getState: vi.fn(),
  onState: vi.fn((listener: (s: BrowserState) => void) => {
    stateListener = listener
    return () => {}
  }),
  onDownload: vi.fn(() => () => {}),
  onCommand: vi.fn(() => () => {}),
  onAnnotate: vi.fn(() => () => {}),
  show: vi.fn(),
  hide: vi.fn(),
  setDevice: vi.fn(),
  clearEmulation: vi.fn(),
  zoom: vi.fn(),
  go: vi.fn()
}

beforeEach(() => {
  stateListener = null
  for (const fn of [api.show, api.hide, api.setDevice, api.clearEmulation, api.zoom, api.go]) {
    fn.mockReset().mockResolvedValue(undefined)
  }
  window.api.browser = api as unknown as Window['api']['browser']
  window.api.preview = {
    list: async () => [],
    logs: async () => [],
    onChanged: () => () => {}
  } as unknown as Window['api']['preview']
})

async function shownWith(state: BrowserState) {
  api.getState.mockResolvedValue(state)
  render(
    <Tooltip.Provider>
      <BrowserTab conversationId={state.conversationId} />
    </Tooltip.Provider>
  )
  await waitFor(() => expect(screen.getByTestId('browser-device')).toBeTruthy())
  await waitFor(() =>
    expect((screen.getByTestId('browser-address') as HTMLInputElement).value).not.toBe('')
  )
}

function push(state: BrowserState) {
  act(() => stateListener?.(state))
}

const withDevice = (device: BrowserDeviceRequest, more: Partial<BrowserState> = {}) =>
  ({ ...base, device, control: USER, ...more }) as BrowserState
const field = (name: 'width' | 'height') => screen.getByTestId(`device-${name}`) as HTMLInputElement
const lastSent = () => api.setDevice.mock.calls.at(-1)?.[2] as BrowserDeviceRequest | null
const openMenu = () =>
  fireEvent.pointerDown(screen.getByTestId('device-menu'), { button: 0, ctrlKey: false })

describe('bouton « Appareil » (fiche 295)', () => {
  it('fermé : un clic ouvre la barre en Adaptatif ; ouvert, enfoncé, un clic la ferme', async () => {
    await shownWith({ ...base, conversationId: 'c-button' })
    const button = screen.getByTestId('browser-device')
    expect(button.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByTestId('device-bar')).toBeNull()
    fireEvent.click(button)
    expect(api.setDevice).toHaveBeenCalledWith('c-button', 't1', RESPONSIVE)
    push({ ...withDevice(IPHONE_14), conversationId: 'c-button' })
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('device-bar')).toBeTruthy()
    fireEvent.click(button)
    expect(lastSent()).toBeNull()
  })

  it('rouverte, la barre rend le dernier réglage de la conversation', async () => {
    await shownWith({ ...base, conversationId: 'c-memory' })
    fireEvent.click(screen.getByTestId('browser-device'))
    push({ ...withDevice(RESPONSIVE), conversationId: 'c-memory' })
    openMenu()
    fireEvent.click(await screen.findByTestId('device-choice-pixel-7'))
    const pixel = lastSent()
    expect(pixel).toEqual({ kind: 'preset', id: 'pixel-7', landscape: false, colorScheme: null })
    push({ ...withDevice(pixel as BrowserDeviceRequest), conversationId: 'c-memory' })
    fireEvent.click(screen.getByTestId('browser-device'))
    expect(lastSent()).toBeNull()
    // Le main tient le dernier réglage (`lastDevice`) ; le bouton le rend.
    push({ ...base, conversationId: 'c-memory', lastDevice: pixel as BrowserDeviceRequest })
    fireEvent.click(screen.getByTestId('browser-device'))
    expect(lastSent()).toEqual(pixel)
    // Conversation fermée puis rouverte : le main l'a oublié, la barre repart en Adaptatif.
    push({ ...base, conversationId: 'c-memory' })
    fireEvent.click(screen.getByTestId('browser-device'))
    expect(lastSent()).toEqual(RESPONSIVE)
  })

  it('barre fermée, ouverture refusée : une puce de l’adresse le dit ; un clic l’efface', async () => {
    await shownWith({ ...base, conversationId: 'c-closed' })
    api.setDevice.mockRejectedValueOnce(new Error('Onglet inconnu : t1'))
    fireEvent.click(screen.getByTestId('browser-device'))
    const chip = await screen.findByTestId('device-refused-chip')
    expect(chip.getAttribute('aria-label')).toBe(t('browser.device.refused'))
    expect(document.querySelector('.browser-error')).toBeNull()
    fireEvent.click(chip)
    expect(screen.queryByTestId('device-refused-chip')).toBeNull()
  })

  it('un refus du main se voit, il n’est jamais avalé', async () => {
    await shownWith(withDevice(IPHONE_14))
    api.setDevice.mockRejectedValueOnce(new Error('Onglet inconnu : t1'))
    fireEvent.click(screen.getByTestId('device-rotate'))
    await waitFor(() =>
      expect(screen.getByTestId('device-refused').textContent).toBe(t('browser.device.refused'))
    )
  })
})

describe('barre « Appareil » : menu, champs, rotation (fiche 295)', () => {
  it('Adaptatif : la taille de la zone en gris, rotation grisée, thème Auto', async () => {
    await shownWith(withDevice(RESPONSIVE))
    expect(screen.getByTestId('device-menu').textContent).toContain(t('browser.device.responsive'))
    expect(field('width').value).toBe('558')
    expect(field('height').value).toBe('689')
    expect(field('width').className).toContain('auto')
    expect((screen.getByTestId('device-rotate') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('device-theme-auto').getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByTestId('device-scale')).toBeNull()
  })

  it('menu : Adaptatif, les huit appareils avec leur taille, la limite en bas ; un choix part au main', async () => {
    await shownWith(withDevice(IPHONE_14))
    openMenu()
    const list = await screen.findByTestId('device-menu-list')
    expect(list.textContent).toContain('iPhone 14 Pro Max')
    expect(list.textContent).toContain(t('browser.device.size', { width: 1032, height: 1376 }))
    expect(list.textContent).toContain(t('browser.device.laptop'))
    expect(list.textContent).toContain(t('browser.device.honest'))
    expect(list.textContent).toContain(t('browser.device.reload'))
    expect(screen.queryByTestId('device-choice-custom')).toBeNull()
    expect(screen.getByTestId('device-choice-iphone-14').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByTestId('device-choice-ipad-pro'))
    expect(lastSent()).toEqual({
      kind: 'preset',
      id: 'ipad-pro',
      landscape: false,
      colorScheme: null
    })
  })

  it('taille libre : cochée dans le menu avec sa taille', async () => {
    await shownWith(
      withDevice({ kind: 'custom', width: 600, height: 400, mobile: false, colorScheme: 'dark' })
    )
    expect(screen.getByTestId('device-menu').textContent).toContain(t('browser.device.custom'))
    openMenu()
    const custom = await screen.findByTestId('device-choice-custom')
    expect(custom.getAttribute('aria-checked')).toBe('true')
    expect(custom.textContent).toContain(t('browser.device.size', { width: 600, height: 400 }))
  })

  it('Entrée applique une taille libre ; le libellé passe à « Taille libre » dès la frappe', async () => {
    await shownWith(withDevice(IPHONE_14))
    fireEvent.focus(field('width'))
    fireEvent.change(field('width'), { target: { value: '400' } })
    expect(screen.getByTestId('device-menu').textContent).toContain(t('browser.device.custom'))
    expect(api.setDevice).not.toHaveBeenCalled()
    fireEvent.keyDown(field('width'), { key: 'Enter' })
    // L'appareil d'où elle part est un téléphone : le type d'écran est gardé.
    expect(lastSent()).toEqual({
      kind: 'custom',
      width: 400,
      height: 844,
      mobile: true,
      colorScheme: null
    })
  })

  it('Adaptatif, zone hors bornes (page zoomée à 500 %) : l’autre champ est ramené à 200', async () => {
    await shownWith(withDevice(RESPONSIVE, { areaSize: { width: 95, height: 138 } }))
    fireEvent.change(field('width'), { target: { value: '390' } })
    fireEvent.keyDown(field('width'), { key: 'Enter' })
    expect(lastSent()).toMatchObject({ kind: 'custom', width: 390, height: 200 })
  })

  it('Adaptatif : une valeur tapée garde la taille de la zone dans l’autre champ, pas mobile', async () => {
    await shownWith(withDevice(RESPONSIVE))
    fireEvent.change(field('height'), { target: { value: '700,4' } })
    fireEvent.keyDown(field('height'), { key: 'Enter' })
    expect(lastSent()).toEqual({
      kind: 'custom',
      width: 558,
      height: 700,
      mobile: false,
      colorScheme: null
    })
  })

  it.each(['199', '4001', '', 'abc'])(
    'saisie invalide « %s » : rien ne part, bord rouge, message, la page garde sa taille',
    async (text) => {
      await shownWith(withDevice(IPHONE_14))
      fireEvent.change(field('width'), { target: { value: text } })
      fireEvent.keyDown(field('width'), { key: 'Enter' })
      expect(api.setDevice).not.toHaveBeenCalled()
      expect(field('width').getAttribute('aria-invalid')).toBe('true')
      const alert = screen.getByTestId('device-invalid')
      expect(alert.getAttribute('role')).toBe('alert')
      expect(alert.textContent).toBe(
        t('browser.device.invalid', {
          min: new Intl.NumberFormat('fr').format(200),
          max: new Intl.NumberFormat('fr').format(4000)
        })
      )
      expect(field('width').getAttribute('aria-describedby')).toBe(alert.id)
      // Sortie du champ : la dernière valeur appliquée revient.
      fireEvent.blur(field('width'))
      expect(field('width').value).toBe('390')
      expect(screen.queryByTestId('device-invalid')).toBeNull()
    }
  )

  it('Échap rend la dernière valeur et le focus au menu d’appareils', async () => {
    await shownWith(withDevice(IPHONE_14))
    field('width').focus()
    fireEvent.change(field('width'), { target: { value: '12' } })
    fireEvent.keyDown(field('width'), { key: 'Escape' })
    expect(field('width').value).toBe('390')
    expect(document.activeElement).toBe(screen.getByTestId('device-menu'))
    expect(api.setDevice).not.toHaveBeenCalled()
  })

  it('↑ / ↓ ± 1, Maj ± 10, appliqués tout de suite et bornés', async () => {
    await shownWith(withDevice(IPHONE_14))
    fireEvent.keyDown(field('width'), { key: 'ArrowUp' })
    expect(lastSent()).toMatchObject({ kind: 'custom', width: 391, height: 844 })
    // Deux gestes plus vite que le main : le second part du premier, pas de l'ancien.
    fireEvent.keyDown(field('height'), { key: 'ArrowDown', shiftKey: true })
    expect(lastSent()).toMatchObject({ kind: 'custom', width: 391, height: 834 })
    await act(async () => {})
    push(withDevice({ kind: 'custom', width: 205, height: 844, mobile: true, colorScheme: null }))
    fireEvent.keyDown(field('width'), { key: 'ArrowDown', shiftKey: true })
    expect(lastSent()).toMatchObject({ width: 200 })
  })

  it('« 390x844 » collé remplit les deux champs et part ; « 199x844 » collé est refusé', async () => {
    await shownWith(withDevice(RESPONSIVE))
    fireEvent.paste(field('width'), { clipboardData: { getData: () => '390 × 844' } })
    expect(lastSent()).toEqual({
      kind: 'custom',
      width: 390,
      height: 844,
      mobile: false,
      colorScheme: null
    })
    api.setDevice.mockClear()
    fireEvent.paste(field('height'), { clipboardData: { getData: () => '199x844' } })
    expect(api.setDevice).not.toHaveBeenCalled()
    expect(screen.getByTestId('device-invalid')).toBeTruthy()
  })

  it('une taille libre garde le thème choisi', async () => {
    await shownWith(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    fireEvent.change(field('width'), { target: { value: '500' } })
    fireEvent.keyDown(field('width'), { key: 'Enter' })
    expect(lastSent()).toMatchObject({ kind: 'custom', width: 500, colorScheme: 'dark' })
  })

  it('sortie du champ : une valeur valable s’applique', async () => {
    await shownWith(withDevice(IPHONE_14))
    fireEvent.change(field('height'), { target: { value: '900' } })
    fireEvent.blur(field('height'))
    expect(lastSent()).toMatchObject({ kind: 'custom', width: 390, height: 900 })
  })

  it('rotation : un appareil passe en paysage, une taille libre s’échange', async () => {
    await shownWith(withDevice(IPHONE_14))
    fireEvent.click(screen.getByTestId('device-rotate'))
    expect(lastSent()).toEqual({ ...IPHONE_14, landscape: true })
    await act(async () => {})
    push(withDevice({ ...IPHONE_14, landscape: true }))
    expect(screen.getByTestId('device-menu').textContent).toContain(
      t('browser.device.landscape', { name: 'iPhone 14' })
    )
    expect(field('width').value).toBe('844')
    push(withDevice({ kind: 'custom', width: 600, height: 400, mobile: false, colorScheme: null }))
    fireEvent.click(screen.getByTestId('device-rotate'))
    expect(lastSent()).toMatchObject({ kind: 'custom', width: 400, height: 600 })
  })

  it('échelle affichée seulement quand la page est réduite', async () => {
    await shownWith(
      withDevice(IPHONE_14, { emulation: { width: 390, height: 844, mobile: true, scale: 0.5 } })
    )
    expect(screen.getByTestId('device-scale').textContent).toBe(
      t('browser.device.scale', { percent: 50 })
    )
    push(withDevice(IPHONE_14, { emulation: { width: 390, height: 844, mobile: true, scale: 1 } }))
    expect(screen.queryByTestId('device-scale')).toBeNull()
  })
})

describe('thème de la page (fiche 295)', () => {
  it('clic et flèches comme des boutons radio ; un seul arrêt de tabulation', async () => {
    await shownWith(withDevice(IPHONE_14))
    const dark = screen.getByTestId('device-theme-dark')
    fireEvent.click(dark)
    expect(lastSent()).toEqual({ ...IPHONE_14, colorScheme: 'dark' })
    push(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    expect(dark.getAttribute('aria-checked')).toBe('true')
    expect(dark.tabIndex).toBe(0)
    expect(screen.getByTestId('device-theme-auto').tabIndex).toBe(-1)
    fireEvent.keyDown(dark, { key: 'ArrowRight' })
    expect(lastSent()).toEqual({ ...IPHONE_14, colorScheme: null })
    expect(document.activeElement).toBe(screen.getByTestId('device-theme-auto'))
    fireEvent.keyDown(screen.getByTestId('device-theme-auto'), { key: 'ArrowLeft' })
    expect(lastSent()).toEqual({ ...IPHONE_14, colorScheme: 'dark' })
  })
})

describe('qui a la main (fiche 295)', () => {
  const agentSize = withDevice(
    { ...IPHONE_14, colorScheme: 'dark' },
    {
      emulation: { width: 768, height: 1024, mobile: true, scale: 0.65 },
      agent: { screen: { width: 768, height: 1024, mobile: true } },
      control: { screen: 'agent', colorScheme: 'user' }
    }
  )

  /** Ce que la ligne de l'agent montre (texte visible, sans l'annonce). */
  const agentLine = () => screen.getByTestId('device-agent').textContent ?? ''

  it('l’agent tient la taille : une seule ligne, plus de menu, de champs ni de thème', async () => {
    await shownWith(agentSize)
    for (const gone of ['device-menu', 'device-width', 'device-rotate', 'device-theme']) {
      expect(screen.queryByTestId(gone), gone).toBeNull()
    }
    const what = t('browser.device.size', { width: 768, height: 1024 })
    expect(agentLine()).toContain(t('browser.device.agent', { what }))
    expect(agentLine()).toContain(t('browser.device.agentScale', { percent: 65 }))
    expect(screen.getByTestId('device-take-back').textContent).toBe(t('browser.device.takeBack'))
    // Annoncée en région « status », la phrase entière (jusqu'à la fin de son tour).
    const status = screen.getByTestId('device-announce')
    expect(status.getAttribute('role')).toBe('status')
    expect(status.textContent).toBe(t('browser.device.agentTip', { what }))
    // La puce de l'adresse : l'essai de l'agent seulement.
    expect(screen.getByTestId('browser-emulation').textContent).toBe(
      t('browser.emulation.chip', { width: 768, height: 1024 })
    )
  })

  it('la ligne n’est pas réannoncée à chaque rendu', async () => {
    await shownWith(agentSize)
    const status = screen.getByTestId('device-announce')
    const text = status.textContent
    const node = status.firstChild
    push({ ...agentSize, loading: true })
    push({ ...agentSize, loading: false })
    expect(status.textContent).toBe(text)
    expect(status.firstChild).toBe(node)
  })

  it('le thème seul : « L’agent essaie le thème sombre » ; taille et thème : « 768 × 1024 en sombre »', async () => {
    await shownWith(
      withDevice(IPHONE_14, {
        agent: { colorScheme: 'dark' },
        control: { screen: 'user', colorScheme: 'agent' }
      })
    )
    expect(screen.queryByTestId('device-width')).toBeNull()
    expect(agentLine()).toContain(
      t('browser.device.agent', { what: t('browser.device.agentThemeDark') })
    )
    expect(screen.getByTestId('browser-emulation').textContent).toBe(t('browser.emulation.dark'))
    push(
      withDevice(IPHONE_14, {
        agent: { screen: { width: 768, height: 1024, mobile: true }, colorScheme: 'light' },
        control: { screen: 'agent', colorScheme: 'agent' }
      })
    )
    const size = t('browser.device.size', { width: 768, height: 1024 })
    expect(agentLine()).toContain(
      t('browser.device.agent', { what: t('browser.device.agentLight', { what: size }) })
    )
  })

  it('« Reprendre la main » renvoie le réglage ; au retour, le focus va au bouton « Appareil »', async () => {
    await shownWith(agentSize)
    const takeBack = screen.getByTestId('device-take-back')
    takeBack.focus()
    fireEvent.click(takeBack)
    expect(lastSent()).toEqual({ ...IPHONE_14, colorScheme: 'dark' })
    push(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    expect(screen.queryByTestId('device-take-back')).toBeNull()
    expect(screen.getByTestId('device-menu')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByTestId('browser-device'))
    expect(screen.queryByTestId('browser-emulation')).toBeNull()
  })

  it('focus dans un champ quand l’essai commence : il va sur « Reprendre la main »', async () => {
    await shownWith(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    field('width').focus()
    fireEvent.change(field('width'), { target: { value: '5' } })
    push(agentSize)
    expect(document.activeElement).toBe(screen.getByTestId('device-take-back'))
    // Le brouillon est abandonné : à la fin, le champ montre le réglage.
    push(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    expect(field('width').value).toBe('390')
  })

  it('focus ailleurs quand la forme change : il n’est pas déplacé', async () => {
    await shownWith(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    const address = screen.getByTestId('browser-address')
    address.focus()
    push(agentSize)
    expect(document.activeElement).toBe(address)
    push(withDevice({ ...IPHONE_14, colorScheme: 'dark' }))
    expect(document.activeElement).toBe(address)
  })

  it('sans réglage, taille et thème de l’agent : puce « 375 × 812 · sombre », pas de barre', async () => {
    await shownWith({
      ...base,
      emulation: { width: 375, height: 812, mobile: true, scale: 0.8 },
      agent: { screen: { width: 375, height: 812, mobile: true }, colorScheme: 'dark' },
      control: { screen: 'agent', colorScheme: 'agent' }
    })
    expect(screen.queryByTestId('device-bar')).toBeNull()
    const chip = screen.getByTestId('browser-emulation')
    expect(chip.textContent).toBe(
      t('browser.emulation.chipTheme', {
        size: t('browser.emulation.chip', { width: 375, height: 812 }),
        theme: t('browser.emulation.dark')
      })
    )
    fireEvent.click(chip)
    expect(api.clearEmulation).toHaveBeenCalledWith(CONV)
  })

  it('réglage de l’utilisateur seul : aucune puce (la barre le dit)', async () => {
    await shownWith(
      withDevice(IPHONE_14, { emulation: { width: 390, height: 844, mobile: true, scale: 0.8 } })
    )
    expect(screen.queryByTestId('browser-emulation')).toBeNull()
  })
})

describe('réglage non appliqué (fiche 295, revue du second passage)', () => {
  it('barre ouverte : dit dans la barre, « Réessayer » renvoie le même réglage', async () => {
    await shownWith(withDevice(IPHONE_14, { unapplied: true }))
    expect(screen.getByTestId('device-status').textContent).toContain(t('browser.device.unapplied'))
    fireEvent.click(screen.getByTestId('device-retry'))
    expect(api.setDevice).toHaveBeenCalledTimes(1)
    expect(lastSent()).toEqual(IPHONE_14)
  })

  it('barre fermée : une puce dans l’adresse, qui réessaie la largeur du panneau', async () => {
    await shownWith({ ...base, unapplied: true })
    fireEvent.click(screen.getByTestId('browser-unapplied'))
    expect(api.setDevice).toHaveBeenCalledWith(CONV, 't1', null)
  })
})

describe('la zone de la page ne dépend pas de l’état (fiche 295)', () => {
  it('entre la barre d’adresse et la page, les mêmes éléments quel que soit l’état', async () => {
    const states: BrowserState[] = [
      withDevice(IPHONE_14),
      withDevice(IPHONE_14, { emulation: { width: 390, height: 844, mobile: true, scale: 0.4 } }),
      withDevice(IPHONE_14, { unapplied: true }),
      withDevice(IPHONE_14, {
        agent: { screen: 'panel', colorScheme: 'auto' },
        control: { screen: 'agent', colorScheme: 'agent' }
      }),
      withDevice(IPHONE_14, {
        emulation: { width: 768, height: 1024, mobile: true, scale: 0.6 },
        agent: { screen: { width: 768, height: 1024, mobile: true } },
        control: { screen: 'agent', colorScheme: 'user' }
      })
    ]
    await shownWith(states[0] as BrowserState)
    const rows = () =>
      [...screen.getByTestId('browser-tab').children].map(
        // Les classes peuvent changer (fond gris sous une taille réglée), pas les rangées.
        (child) => `${child.tagName}#${child.getAttribute('data-testid') ?? child.className}`
      )
    const first = rows()
    for (const state of states) {
      push(state)
      expect(rows()).toEqual(first)
    }
  })
})
