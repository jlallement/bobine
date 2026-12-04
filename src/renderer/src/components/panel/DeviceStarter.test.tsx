/**
 * Démarrer un appareil depuis le panneau (fiche 324) : choix, « Démarrer », démarrage et
 * « Arrêter », focus et annonces, dans l'onglet iOS rendu sans l'app (le main est simulé par
 * `window.api`). La vraie fenêtre et les menus ouverts restent aux essais e2e et aux captures.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import type { SimulatorState } from '@shared/simulator'
import { SimulatorTab } from './SimulatorTab'
import { starterView, deviceGroups, chosenDevice, pickableDevices } from '../../device-starter'

const original = window.api
afterEach(() => {
  window.api = original
})

const CATALOG: DeviceCatalog = {
  tools: 'ok',
  canOpenIde: true,
  preferred: 'U2',
  devices: [
    { id: 'U1', name: 'iPhone 17', group: 'iOS 26.5', running: false, kind: 'phone' },
    { id: 'U2', name: 'iPhone 17 Pro', group: 'iOS 26.5', running: false, kind: 'phone' },
    { id: 'U3', name: 'iPad Pro 13-inch (M5)', group: 'iOS 26.5', running: false, kind: 'tablet' },
    { id: 'U4', name: 'iPhone 16', group: 'iOS 18.6', running: false, kind: 'phone' }
  ]
}
const EMPTY: SimulatorState = { conversationId: 'c1', device: null, screen: null, touch: true }
const booting = (over: Partial<DeviceBoot> = {}): DeviceBoot => ({
  id: 'U2',
  name: 'iPhone 17 Pro',
  origin: 'panel',
  startedAt: Date.now() - 12_000,
  status: 'booting',
  canStop: true,
  ...over
})

/** Le main simulé : `push` envoie un nouvel état comme `simulator:state`. */
function main(options: { state?: SimulatorState; agentTools?: string[] } = {}) {
  let listener: ((s: SimulatorState) => void) | undefined
  let current = options.state ?? EMPTY
  const simulator = {
    getState: vi.fn(async () => current),
    onState: (l: (s: SimulatorState) => void) => {
      listener = l
      return () => {}
    },
    onFrame: () => () => {},
    onStreamEnded: () => () => {},
    startStream: vi.fn(async () => false),
    stopStream: vi.fn(async () => undefined),
    screenshot: vi.fn(async () => ({ data: 'U0hPVA==', width: 402, height: 874 })),
    tap: vi.fn(async () => undefined),
    swipe: vi.fn(async () => undefined),
    button: vi.fn(async () => undefined),
    catalog: vi.fn(async () => CATALOG),
    boot: vi.fn(async () => true),
    stopBoot: vi.fn(async () => true)
  }
  const conversations = {
    ...original.conversations,
    appTools: vi.fn(async () => ({ names: options.agentTools ?? [], tokens: 0 }))
  }
  window.api = { ...original, simulator, conversations } as unknown as Window['api']
  return {
    simulator,
    push: (state: SimulatorState) => {
      current = state
      act(() => listener?.(state))
    }
  }
}

const show = () =>
  render(
    <Tooltip.Provider>
      <SimulatorTab conversationId="c1" />
    </Tooltip.Provider>
  )
const flat = (value: string | null) => (value ?? '').replace(/\s+/g, ' ')
const text = () => flat(screen.getByTestId('device-start').textContent)

describe('onglet iOS sans appareil : choisir et démarrer (fiche 324)', () => {
  it('titre, sélecteur sur l’appareil proposé, un seul bouton plein « Démarrer »', async () => {
    main()
    show()
    const picker = await screen.findByTestId('device-start-picker')
    expect(text()).toContain('Aucun simulateur démarré')
    expect(picker.textContent).toContain('iPhone 17 Pro')
    expect(picker.textContent).toContain('iOS 26.5')
    // Nom accessible : libellé puis valeur (C5).
    const ids = (picker.getAttribute('aria-labelledby') ?? '').split(' ')
    const name = ids.map((id) => document.getElementById(id)?.textContent).join(' ')
    expect(name.replace(/\s+/g, ' ')).toMatch(/Simulateur à démarrer\s*: iPhone 17 Pro\s*iOS 26.5/)
    const primaries = screen.getByTestId('device-start').querySelectorAll('.btn.primary')
    expect([...primaries].map((b) => b.textContent)).toEqual(['Démarrer'])
  })

  it('la phrase sur l’agent seulement s’il a `ios_boot` (C1)', async () => {
    main()
    const view = show()
    await screen.findByTestId('device-start-picker')
    expect(text()).not.toContain('L’agent peut aussi')
    view.unmount()
    main({ agentTools: ['ios_boot', 'ios_build'] })
    show()
    await waitFor(() => expect(text()).toContain('L’agent peut aussi en démarrer un'))
  })

  it('« Démarrer » demande l’appareil choisi ; l’état démarrage montre le temps et « Arrêter »', async () => {
    const app = main()
    show()
    fireEvent.click(await screen.findByTestId('device-start-button'))
    expect(app.simulator.boot).toHaveBeenCalledWith('c1', 'U2')
    app.push({ ...EMPTY, boot: booting() })
    await waitFor(() => expect(text()).toMatch(/Démarrage de « iPhone 17 Pro »…/))
    expect(screen.getByTestId('device-start-elapsed').textContent).toMatch(/1[23]\s+s/)
    expect(screen.getByTestId('device-start-elapsed').getAttribute('aria-hidden')).toBe('true')
    expect(text()).not.toContain('plusieurs minutes')
    fireEvent.click(screen.getByTestId('device-start-stop'))
    expect(app.simulator.stopBoot).toHaveBeenCalledWith('c1', 'U2')
  })

  it('après 30 s : la phrase du premier démarrage ; démarrage de l’agent : pas d’« Arrêter »', async () => {
    const app = main({ state: { ...EMPTY, boot: booting({ startedAt: Date.now() - 65_000 }) } })
    show()
    await waitFor(() =>
      expect(text()).toContain('Un premier démarrage peut prendre plusieurs minutes.')
    )
    expect(screen.getByTestId('device-start-elapsed').textContent).toMatch(/1\s+min 5\s+s/)
    app.push({ ...EMPTY, boot: booting({ origin: 'agent', canStop: false }) })
    await waitFor(() => expect(text()).toMatch(/L’agent démarre « iPhone 17 Pro »…/))
    expect(screen.queryByTestId('device-start-stop')).toBeNull()
  })

  it('focus : « Démarrer » → « Arrêter » → « Démarrer », sans jamais aller dans la saisie (C30)', async () => {
    const app = main()
    show()
    const start = await screen.findByTestId('device-start-button')
    start.focus()
    fireEvent.click(start)
    app.push({ ...EMPTY, boot: booting() })
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('device-start-stop'))
    )
    screen.getByTestId('device-start-stop').focus()
    fireEvent.click(screen.getByTestId('device-start-stop'))
    app.push({ ...EMPTY })
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('device-start-button'))
    )
  })

  it('un démarrage qui arrive pendant qu’on écrit ailleurs ne prend pas le focus', async () => {
    const app = main()
    show()
    await screen.findByTestId('device-start-button')
    const composer = document.createElement('textarea')
    document.body.append(composer)
    composer.focus()
    app.push({ ...EMPTY, boot: booting({ origin: 'agent', canStop: false }) })
    await waitFor(() => expect(text()).toMatch(/L’agent démarre/))
    expect(document.activeElement).toBe(composer)
    composer.remove()
  })

  it('annonces : début, puis « est prêt » quand l’écran arrive ; jamais le temps qui passe', async () => {
    const app = main()
    show()
    await screen.findByTestId('device-start-button')
    app.push({ ...EMPTY, boot: booting() })
    const live = screen.getByTestId('device-start-announce')
    await waitFor(() => expect(flat(live.textContent)).toMatch(/Démarrage de « iPhone 17 Pro »/))
    app.push({
      ...EMPTY,
      device: { udid: 'U2', name: 'iPhone 17 Pro', state: 'Booted', runtime: 'iOS 26.5' },
      screen: { width: 402, height: 874 }
    })
    await waitFor(() =>
      expect(flat(screen.getByTestId('device-start-announce').textContent)).toMatch(
        /« iPhone 17 Pro » est prêt/
      )
    )
  })

  it('l’appareil dit « Booted » avant la fin du démarrage : le démarrage reste affiché (C6)', async () => {
    main({
      state: {
        ...EMPTY,
        device: { udid: 'U2', name: 'iPhone 17 Pro', state: 'Booted', runtime: 'iOS 26.5' },
        boot: booting()
      }
    })
    show()
    await waitFor(() => expect(text()).toMatch(/Démarrage de « iPhone 17 Pro »/))
    expect(screen.queryByTestId('simulator-tab')).toBeNull()
  })
})

describe('modèle de l’état vide (fiche 324)', () => {
  it('vue : démarrage et délai d’abord, puis outils, échec, choix', () => {
    expect(starterView(null, undefined).kind).toBe('loading')
    expect(starterView(CATALOG, booting()).kind).toBe('booting')
    expect(starterView(CATALOG, booting({ status: 'timeout' })).kind).toBe('timeout')
    expect(starterView({ ...CATALOG, tools: 'no-xcode' }, undefined).kind).toBe('tools')
    expect(starterView(CATALOG, booting({ status: 'failed' })).kind).toBe('failed')
    expect(starterView(CATALOG, undefined).kind).toBe('choice')
  })

  it('groupes dans l’ordre du catalogue ; appareil proposé, puis le choix de l’utilisateur', () => {
    expect(deviceGroups(CATALOG.devices).map((g) => [g.title, g.devices.length])).toEqual([
      ['iOS 26.5', 3],
      ['iOS 18.6', 1]
    ])
    expect(chosenDevice(CATALOG, undefined)?.id).toBe('U2')
    expect(chosenDevice(CATALOG, 'U4')?.id).toBe('U4')
    expect(chosenDevice(CATALOG, 'disparu')?.id).toBe('U2')
  })

  it('un téléphone branché n’est jamais proposé ni choisi d’office (revue 324-1b, b1)', () => {
    const catalog: DeviceCatalog = {
      tools: 'ok',
      canOpenIde: false,
      devices: [
        { id: 'R5CT', name: 'Pixel 8', group: '', running: true, kind: 'phone', plugged: true },
        { id: 'Medium', name: 'Medium Phone', group: '', running: false, kind: 'phone' }
      ]
    }
    expect(pickableDevices(catalog.devices).map((d) => d.id)).toEqual(['Medium'])
    expect(chosenDevice(catalog, undefined)?.id).toBe('Medium')
    expect(chosenDevice(catalog, 'R5CT')?.id).toBe('Medium')
  })
})

describe('onglet Android sans appareil (fiche 324)', () => {
  it('titre Android, AVD sous son nom d’Android Studio, « Démarrer » demande l’AVD', async () => {
    const android = {
      getState: vi.fn(async () => ({
        conversationId: 'c1',
        device: null,
        screen: null,
        sdk: true
      })),
      onState: () => () => {},
      onFrame: () => () => {},
      onStreamEnded: () => () => {},
      startStream: vi.fn(async () => false),
      stopStream: vi.fn(async () => undefined),
      catalog: vi.fn(async () => ({
        tools: 'ok',
        canOpenIde: false,
        preferred: 'Medium_Phone_API_37.0',
        devices: [
          {
            id: 'Medium_Phone_API_37.0',
            name: 'Medium Phone API 37.0',
            group: '',
            running: false,
            kind: 'phone'
          }
        ]
      })),
      boot: vi.fn(async () => true)
    }
    const conversations = {
      ...original.conversations,
      appTools: vi.fn(async () => ({ names: ['android_boot'], tokens: 0 }))
    }
    window.api = { ...original, android, conversations } as unknown as Window['api']
    const { AndroidTab } = await import('./AndroidTab')
    render(
      <Tooltip.Provider>
        <AndroidTab conversationId="c1" />
      </Tooltip.Provider>
    )
    const picker = await screen.findByTestId('device-start-picker')
    expect(picker.textContent).toContain('Medium Phone API 37.0')
    expect(picker.getAttribute('title')).toBe('Medium Phone API 37.0 (Medium_Phone_API_37.0)')
    await waitFor(() => expect(text()).toContain('Aucun appareil Android prêt'))
    expect(text()).toContain('L’agent peut aussi en démarrer un')
    fireEvent.click(screen.getByTestId('device-start-button'))
    expect(android.boot).toHaveBeenCalledWith('c1', 'Medium_Phone_API_37.0')
  })
})
