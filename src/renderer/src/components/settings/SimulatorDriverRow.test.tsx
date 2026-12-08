import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  SimulatorDriverId,
  SimulatorDriverInfo,
  SimulatorDriversView
} from '@shared/simulator'
import { ALL_FEATURES } from '@shared/platform'
import { SimulatorDriverRow } from './SimulatorDriverRow'

/** Réglages › Général › Mac › « Moteur du simulateur iOS » (fiches 336, 339). */

const api = window.api
afterEach(() => {
  Object.assign(window, { api })
})

const withDrivers = (
  list: SimulatorDriverInfo[],
  simulator = true,
  extra: Partial<SimulatorDriversView> = {}
) => {
  // « Automatique » emploie le natif s'il est disponible (comme le main, fiche 339).
  const auto: SimulatorDriverId = list.find((d) => d.id === 'native')?.available ? 'native' : 'axe'
  const view: SimulatorDriversView = { drivers: list, auto, ...extra }
  const listeners: Array<(view: SimulatorDriversView) => void> = []
  Object.assign(window, {
    api: {
      ...api,
      app: { ...api.app, features: { ...ALL_FEATURES, simulator } },
      simulator: {
        ...api.simulator,
        drivers: vi.fn(async () => view),
        onDriversChanged: (listener: (view: SimulatorDriversView) => void) => {
          listeners.push(listener)
          return () => listeners.splice(listeners.indexOf(listener), 1)
        }
      }
    }
  })
  return { emit: (next: SimulatorDriversView) => listeners.forEach((l) => l(next)) }
}

const XCODE_27: SimulatorDriverInfo[] = [
  { id: 'axe', available: true },
  { id: 'native', available: true }
]

const NOT_YET: SimulatorDriverInfo[] = [
  { id: 'axe', available: true },
  { id: 'native', available: false, reason: 'notYet' }
]

describe('Réglage du moteur du simulateur (fiche 336)', () => {
  it('« Automatique » par défaut, en tête, avec le moteur qu’il emploie : le natif (fiche 339)', async () => {
    withDrivers(XCODE_27)
    render(<SimulatorDriverRow value="auto" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.value).toBe('auto')
    expect([...select.options].map((o) => [o.value, o.textContent])).toEqual([
      ['auto', 'Automatique (natif)'],
      ['axe', 'AXe'],
      ['native', 'Natif']
    ])
    expect(screen.queryByText(/bêta/)).toBeNull()
  })

  it('« Automatique » sans Xcode 27 : « Automatique (AXe) », la raison dite, sans erreur', async () => {
    withDrivers([
      { id: 'axe', available: true },
      { id: 'native', available: false, reason: 'needsXcode27' }
    ])
    render(<SimulatorDriverRow value="auto" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.value).toBe('auto')
    expect(select.options[0]?.textContent).toBe('Automatique (AXe)')
    expect(screen.getByText(/Natif\s:\snécessite Xcode 27\./)).toBeTruthy()
  })

  it('« Automatique » replié sur AXe : sa propre ligne, avec une icône, qui dit comment réessayer (m3)', async () => {
    withDrivers(XCODE_27, true, { auto: 'axe', autoFellBack: true })
    render(<SimulatorDriverRow value="auto" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.options[0]?.textContent).toBe('Automatique (AXe)')
    const note = screen.getByTestId('settings-simulator-driver-fellback')
    expect(note.textContent).toMatch(/Le moteur natif n’a pas démarré/)
    expect(note.textContent).toMatch(/choisissez Natif, ou relancez Bobine/)
    expect(note.querySelector('svg')).toBeTruthy()
    // Pas dans l'aide de la ligne : une ligne à part.
    expect(note.classList.contains('settings-row-hint')).toBe(false)
  })

  it('repli survenu Réglages ouverts : montré aussitôt, par l’événement du main (m4)', async () => {
    const { emit } = withDrivers(XCODE_27)
    render(<SimulatorDriverRow value="auto" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.options[0]?.textContent).toBe('Automatique (natif)')
    act(() => emit({ drivers: XCODE_27, auto: 'axe', autoFellBack: true }))
    expect(select.options[0]?.textContent).toBe('Automatique (AXe)')
    expect(screen.getByTestId('settings-simulator-driver-fellback')).toBeTruthy()
    expect(window.api.simulator.drivers).toHaveBeenCalledTimes(1)
  })

  it('AXe choisi à la main : respecté, sans mention d’« Automatique » replié', async () => {
    withDrivers(XCODE_27)
    const onChange = vi.fn()
    render(<SimulatorDriverRow value="axe" onChange={onChange} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.value).toBe('axe')
    fireEvent.change(select, { target: { value: 'auto' } })
    expect(onChange).toHaveBeenCalledWith('auto')
  })

  it('AXe choisi ; « Natif » grisé, et la raison dite sous la ligne', async () => {
    withDrivers(NOT_YET)
    render(<SimulatorDriverRow value="axe" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.value).toBe('axe')
    const native = [...select.options].find((o) => o.value === 'native')
    expect(native?.disabled).toBe(true)
    expect(native?.textContent).toBe('Natif')
    expect(screen.getByText(/Natif\s:\spas encore disponible dans cette version\./)).toBeTruthy()
  })

  it('Xcode trop ancien pour le natif : grisé, « nécessite Xcode 27 » (fiche 337)', async () => {
    withDrivers([
      { id: 'axe', available: true },
      { id: 'native', available: false, reason: 'needsXcode27' }
    ])
    render(<SimulatorDriverRow value="axe" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect([...select.options].find((o) => o.value === 'native')?.disabled).toBe(true)
    expect(screen.getByText(/Natif\s:\snécessite Xcode 27\./)).toBeTruthy()
  })

  it('natif enregistré mais indisponible : la liste montre AXe, qui sert', async () => {
    withDrivers(NOT_YET)
    render(<SimulatorDriverRow value="native" onChange={vi.fn()} />)
    const select = (await screen.findByTestId('settings-simulator-driver')) as HTMLSelectElement
    expect(select.value).toBe('axe')
  })

  it('natif disponible : il se choisit', async () => {
    withDrivers([
      { id: 'axe', available: true },
      { id: 'native', available: true }
    ])
    const onChange = vi.fn()
    render(<SimulatorDriverRow value="axe" onChange={onChange} />)
    const select = await screen.findByTestId('settings-simulator-driver')
    fireEvent.change(select, { target: { value: 'native' } })
    expect(onChange).toHaveBeenCalledWith('native')
    expect(screen.queryByText(/pas encore disponible/)).toBeNull()
  })

  it('hors Mac : pas de ligne, rien demandé au main', async () => {
    withDrivers(NOT_YET, false)
    const { container } = render(<SimulatorDriverRow value="axe" onChange={vi.fn()} />)
    await Promise.resolve()
    expect(container.innerHTML).toBe('')
    expect(window.api.simulator.drivers).not.toHaveBeenCalled()
  })
})
