/**
 * Rotation et posture du panneau Simulateur (fiche 343, variante A de la maquette), rendues sans
 * l'app : le main est simulé par `window.api.simulator`.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18next from 'i18next'
import type { SimulatorState } from '@shared/simulator'
import { PostureControl, RotateButtons, RotationNotice } from './SimulatorOrientationControls'

const original = window.api
afterEach(() => {
  window.api = original
})

const NATIVE: SimulatorState = {
  conversationId: 'c1',
  device: { udid: 'U1', name: 'iPhone Duo', state: 'Booted', runtime: 'iOS 27.0' },
  screen: { width: 466, height: 678 },
  touch: true,
  driver: 'native',
  canRotate: true,
  orientation: { rotation: 0 },
  displays: { lit: 'outer', posture: 'closed' }
}

function api(
  posture?: () => Promise<{ lit: 'outer' | 'inner' | 'unknown'; changed: boolean }>,
  rotate?: () => Promise<undefined>
) {
  const simulator = {
    rotate: vi.fn(rotate ?? (async () => undefined)),
    posture: vi.fn(posture ?? (async () => ({ lit: 'inner' as const, changed: true })))
  }
  window.api = { ...original, simulator } as unknown as Window['api']
  return simulator
}

function controls(state: SimulatorState, onError = vi.fn()) {
  render(
    <Tooltip.Provider>
      <RotateButtons conversationId="c1" state={state} onError={onError} />
      <PostureControl conversationId="c1" state={state} onError={onError} />
      <RotationNotice state={state} />
    </Tooltip.Provider>
  )
  return onError
}

describe('rotation (fiche 343)', () => {
  it('moteur natif : les deux boutons tournent, nommés pour le lecteur d’écran', () => {
    const simulator = api()
    controls(NATIVE)
    const left = screen.getByTestId('simulator-rotate-left')
    expect(left.getAttribute('aria-label')).toBe(i18next.t('simulator.rotation.left'))
    expect(left.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(left)
    fireEvent.click(screen.getByTestId('simulator-rotate-right'))
    expect(simulator.rotate).toHaveBeenCalledWith('c1', 'left')
  })

  it('moteur AXe : grisés mais focalisables, la raison reliée ; un clic ne fait rien', () => {
    const simulator = api()
    controls({ ...NATIVE, driver: 'axe', canRotate: undefined, displays: undefined })
    const left = screen.getByTestId('simulator-rotate-left')
    expect(left.getAttribute('aria-disabled')).toBe('true')
    const reason = document.getElementById(left.getAttribute('aria-describedby') ?? '')
    expect(reason?.textContent).toBe(i18next.t('simulator.rotation.blocked.needsNative'))
    fireEvent.click(left)
    expect(simulator.rotate).not.toHaveBeenCalled()
  })

  it('pendant un enregistrement : grisés avec la raison, posture aussi', () => {
    const simulator = api()
    controls({
      ...NATIVE,
      recording: { startedAt: Date.now(), maxSeconds: 300, by: 'user' }
    } as SimulatorState)
    const right = screen.getByTestId('simulator-rotate-right')
    expect(right.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(right)
    fireEvent.click(screen.getByTestId('simulator-posture-open'))
    expect(simulator.rotate).not.toHaveBeenCalled()
    expect(simulator.posture).not.toHaveBeenCalled()
    expect(screen.getByTestId('simulator-lit').textContent).toBe(
      i18next.t('simulator.posture.blocked.recording')
    )
  })

  it('refus du main : dit sous la barre', async () => {
    const simulator = api()
    simulator.rotate.mockRejectedValueOnce(new Error('The simulator helper did not answer'))
    const onError = controls(NATIVE)
    fireEvent.click(screen.getByTestId('simulator-rotate-left'))
    await waitFor(() =>
      expect(onError).toHaveBeenLastCalledWith(expect.stringContaining('did not answer'))
    )
  })

  it('app qui ne suit pas : bandeau d’information (pas une alerte), en mots', () => {
    api()
    controls({ ...NATIVE, orientation: { rotation: 0, notFollowed: 'landscapeLeft' } })
    const notice = screen.getByTestId('simulator-rotation-notice')
    expect(notice.getAttribute('role')).toBe('status')
    expect(notice.textContent).toBe(
      i18next.t('simulator.rotation.notFollowed', {
        app: i18next.t('simulator.rotation.words.portrait'),
        device: i18next.t('simulator.rotation.words.landscape')
      })
    )
  })

  it('app qui suit : pas de bandeau', () => {
    api()
    controls({ ...NATIVE, orientation: { rotation: 90 } })
    expect(screen.queryByTestId('simulator-rotation-notice')).toBeNull()
  })
})

describe('posture du Duo (fiche 343)', () => {
  it('trois choix, le courant coché et seul arrêt de tabulation ; l’écran allumé en texte', () => {
    api()
    controls(NATIVE)
    const group = screen.getByRole('radiogroup')
    expect(group.getAttribute('aria-label')).toBe(i18next.t('simulator.posture.label'))
    const closed = screen.getByTestId('simulator-posture-closed')
    expect(closed.getAttribute('aria-checked')).toBe('true')
    expect(closed.tabIndex).toBe(0)
    expect(screen.getByTestId('simulator-posture-open').tabIndex).toBe(-1)
    expect(screen.getByTestId('simulator-lit').textContent).toBe(
      `${i18next.t('simulator.posture.lit')} ${i18next.t('simulator.posture.screens.outer')}`
    )
  })

  it('ouvrir : choix marqué tout de suite, les trois bloqués pendant le changement', async () => {
    let answer: (value: { lit: 'outer' | 'inner'; changed: boolean }) => void = () => {}
    const simulator = api(() => new Promise((resolve) => (answer = resolve)))
    controls(NATIVE)
    fireEvent.click(screen.getByTestId('simulator-posture-open'))
    expect(simulator.posture).toHaveBeenCalledWith('c1', 'open')
    const open = screen.getByTestId('simulator-posture-open')
    expect(open.getAttribute('aria-checked')).toBe('true')
    expect(open.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('radiogroup').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByTestId('simulator-lit').textContent).toBe(
      i18next.t('simulator.posture.changing')
    )
    // Un second choix pendant le changement n'envoie rien.
    fireEvent.click(screen.getByTestId('simulator-posture-half_open'))
    expect(simulator.posture).toHaveBeenCalledTimes(1)
    answer({ lit: 'inner', changed: true })
    await waitFor(() => expect(screen.getByRole('radiogroup').getAttribute('aria-busy')).toBeNull())
  })

  it('écran pas changé : le panneau le dit, le choix revient à l’état du main', async () => {
    api(async () => ({ lit: 'outer', changed: false }))
    const onError = controls(NATIVE)
    fireEvent.click(screen.getByTestId('simulator-posture-open'))
    await waitFor(() =>
      expect(onError).toHaveBeenLastCalledWith(
        i18next.t('simulator.posture.notChanged', {
          posture: i18next.t('simulator.posture.open')
        })
      )
    )
    expect(screen.getByTestId('simulator-posture-closed').getAttribute('aria-checked')).toBe('true')
  })

  it('entrouvert : « choisi par iOS » ; un écran inchangé n’est pas une erreur', async () => {
    api(async () => ({ lit: 'outer', changed: false }))
    const onError = controls({ ...NATIVE, displays: { lit: 'inner', posture: 'half_open' } })
    expect(screen.getByTestId('simulator-lit').textContent).toContain(
      i18next.t('simulator.posture.chosenByIos')
    )
    fireEvent.click(screen.getByTestId('simulator-posture-closed'))
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
    expect(onError).toHaveBeenCalledWith(null)
  })

  it('clavier : les flèches déplacent le focus sans changer de posture', () => {
    const simulator = api()
    controls(NATIVE)
    const closed = screen.getByTestId('simulator-posture-closed')
    closed.focus()
    fireEvent.keyDown(closed, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByTestId('simulator-posture-half_open'))
    expect(simulator.posture).not.toHaveBeenCalled()
  })

  it('appareil sans charnière : pas de choix de posture', () => {
    api()
    controls({ ...NATIVE, displays: undefined })
    expect(screen.queryByTestId('simulator-posture')).toBeNull()
  })
})

describe('état venu du main et refus traduits (relecture 343, M2, m3, m5, m6, m9)', () => {
  it('rotation ou posture en cours (même lancée ailleurs) : tout grisé, la posture visée cochée', () => {
    api()
    controls({ ...NATIVE, turning: { action: 'posture', posture: 'open' } })
    expect(screen.getByTestId('simulator-rotate-left').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByTestId('simulator-posture-open').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('simulator-posture-closed').getAttribute('aria-disabled')).toBe(
      'true'
    )
    expect(screen.getByTestId('simulator-lit').textContent).toBe(
      i18next.t('simulator.posture.changing')
    )
  })

  it('rotation en cours : posture grisée avec sa raison', () => {
    api()
    controls({ ...NATIVE, turning: { action: 'rotate' } })
    expect(screen.getByTestId('simulator-posture-open').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByTestId('simulator-lit').textContent).toBe(
      i18next.t('simulator.posture.blocked.turning')
    )
  })

  it('enregistrement d’une autre conversation sur l’appareil : grisés avec la raison', () => {
    api()
    controls({ ...NATIVE, deviceRecording: true })
    expect(screen.getByTestId('simulator-rotate-right').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByTestId('simulator-lit').textContent).toBe(
      i18next.t('simulator.posture.blocked.recording')
    )
  })

  it('refus connu du main : dit dans la langue de l’interface, pas en anglais', async () => {
    api(undefined, async () => {
      throw new Error(
        "Error invoking remote method 'simulator:rotate': Error: SIMULATOR_TURN_REFUSED:touching"
      )
    })
    const onError = controls(NATIVE)
    fireEvent.click(screen.getByTestId('simulator-rotate-left'))
    await waitFor(() =>
      expect(onError).toHaveBeenLastCalledWith(i18next.t('simulator.rotation.refused.touching'))
    )
  })

  it('repli automatique sur AXe : la raison dit que le natif n’a pas démarré', () => {
    api()
    controls({ ...NATIVE, canRotate: undefined, nativeFellBack: true })
    const left = screen.getByTestId('simulator-rotate-left')
    const reason = document.getElementById(left.getAttribute('aria-describedby') ?? '')
    expect(reason?.textContent).toBe(i18next.t('simulator.rotation.blocked.nativeFailed'))
    expect(reason?.textContent).not.toBe(i18next.t('simulator.rotation.blocked.needsNative'))
  })

  it('écran allumé illisible : « inconnu », aucune posture cochée, le premier reste atteignable', () => {
    api()
    controls({ ...NATIVE, displays: {} })
    expect(screen.getByTestId('simulator-lit').textContent).toContain(
      i18next.t('simulator.posture.screens.unknown')
    )
    for (const p of ['closed', 'half_open', 'open'])
      expect(screen.getByTestId(`simulator-posture-${p}`).getAttribute('aria-checked')).toBe(
        'false'
      )
    expect(screen.getByTestId('simulator-posture-closed').tabIndex).toBe(0)
  })
})
