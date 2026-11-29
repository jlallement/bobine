/**
 * Revue adverse, quatrième passage (fiche 295), gardée comme essais permanents. Adaptations aux
 * décisions prises après la revue, dites ici : le refus se montre **dans la barre**
 * (`device-refused`, pas une rangée `.browser-error` qui pousserait la page) — V1 et V2 y
 * cherchent le refus ; une saisie en cours est abandonnée quand l'agent prend la main (décision du
 * tech lead) mais dite aux lecteurs d'écran — V4 vérifie l'annonce et l'abandon.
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

/* ---------- Revue adverse, quatrième passage (fiche 295) ---------- */

describe('revue 295, quatrième passage', () => {
  it('V1 : un refus du main dit dans la ligne d’erreur disparaît au geste suivant qui réussit', async () => {
    await shownWith(withDevice(IPHONE_14, { conversationId: 'c-v1' }))
    api.setDevice.mockRejectedValueOnce(
      new Error("Error invoking remote method 'browser:setDevice': Error: Onglet inconnu : t1")
    )
    fireEvent.click(screen.getByTestId('device-rotate'))
    await waitFor(() => expect(screen.queryByTestId('device-refused')).toBeTruthy())
    // Jamais une rangée sous la barre : la zone de la page ne bouge pas.
    expect(document.querySelector('.browser-error')).toBeNull()
    // Le geste suivant est accepté par le main.
    fireEvent.click(screen.getByTestId('device-rotate'))
    await waitFor(() => expect(api.setDevice).toHaveBeenCalledTimes(2))
    await act(async () => {})
    expect(screen.queryByTestId('device-refused')).toBeNull()
  })

  it('V2 : le refus est dit dans la langue de l’interface, jamais le texte brut du main', async () => {
    await shownWith(withDevice(IPHONE_14, { conversationId: 'c-v2' }))
    api.setDevice.mockRejectedValueOnce(
      new Error("Error invoking remote method 'browser:setDevice': Error: Onglet inconnu : t1")
    )
    fireEvent.click(screen.getByTestId('device-rotate'))
    await waitFor(() => expect(screen.queryByTestId('device-refused')).toBeTruthy())
    expect(screen.getByTestId('device-refused').textContent).not.toContain('Onglet inconnu')
    expect(screen.getByTestId('device-refused').textContent).toBe(t('browser.device.refused'))
  })

  it('V3 : en Adaptatif, l’annonce `status` ne change pas à chaque pixel du panneau', async () => {
    await shownWith(withDevice(RESPONSIVE, { conversationId: 'c-v3' }))
    const announce = () => screen.getByTestId('device-announce').textContent
    const first = announce()
    push({
      ...withDevice(RESPONSIVE),
      conversationId: 'c-v3',
      areaSize: { width: 559, height: 689 }
    })
    push({
      ...withDevice(RESPONSIVE),
      conversationId: 'c-v3',
      areaSize: { width: 560, height: 689 }
    })
    expect(announce()).toBe(first)
  })

  it('V4 : une saisie en cours n’est pas perdue sans un mot quand l’agent prend la main', async () => {
    await shownWith(withDevice(IPHONE_14, { conversationId: 'c-v4' }))
    fireEvent.focus(field('width'))
    fireEvent.change(field('width'), { target: { value: '1024' } })
    push({
      ...withDevice(IPHONE_14),
      conversationId: 'c-v4',
      agent: { screen: { width: 375, height: 812, mobile: true } },
      control: { screen: 'agent', colorScheme: 'user' }
    })
    // Décision du tech lead : abandonnée (l'agent a la main), mais dite.
    const sentence = t('browser.device.agentTip', {
      what: t('browser.device.size', { width: 375, height: 812 })
    })
    expect(screen.getByTestId('device-announce').textContent).toBe(
      t('browser.device.agentDropped', { sentence })
    )
    push({ ...withDevice(IPHONE_14), conversationId: 'c-v4' })
    const sent = api.setDevice.mock.calls.some(
      (c) => (c[2] as { width?: number } | null)?.width === 1024
    )
    expect(sent).toBe(false)
    expect(field('width').value).toBe('390')
  })

  it('V4 bis : sans saisie en cours, l’essai de l’agent est annoncé seul', async () => {
    await shownWith(withDevice(IPHONE_14, { conversationId: 'c-v4b' }))
    push({
      ...withDevice(IPHONE_14),
      conversationId: 'c-v4b',
      agent: { screen: { width: 375, height: 812, mobile: true } },
      control: { screen: 'agent', colorScheme: 'user' }
    })
    expect(screen.getByTestId('device-announce').textContent).toBe(
      t('browser.device.agentTip', { what: t('browser.device.size', { width: 375, height: 812 }) })
    )
  })
})
