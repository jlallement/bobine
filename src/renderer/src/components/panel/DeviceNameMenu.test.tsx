/**
 * Appareil en marche (fiche 324, incrément 4) : le nom en bouton-menu (C25), le retour à l'ancien
 * appareil avec son bandeau quand un autre n'a pas démarré (C26), « en direct », et la phrase de C1
 * qui suit les outils de l'agent en cours de session.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import type { SimulatorState } from '@shared/simulator'
import { SimulatorTab } from './SimulatorTab'

const original = window.api
/** Les insécables de la typographie française comptent comme des espaces. */
const flat = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ')
afterEach(() => {
  window.api = original
})

const CATALOG: DeviceCatalog = {
  tools: 'ok',
  canOpenIde: true,
  devices: [
    { id: 'U1', name: 'iPhone 17', group: 'iOS 26.5', running: false, kind: 'phone' },
    { id: 'U2', name: 'iPhone 17 Pro', group: 'iOS 26.5', running: true, kind: 'phone' },
    { id: 'U3', name: 'iPad Air', group: 'iOS 26.5', running: true, kind: 'tablet' },
    { id: 'U4', name: 'iPhone 16', group: 'iOS 18.6', running: false, kind: 'phone' }
  ]
}
const device = (udid: string, name: string, state = 'Booted') => ({
  udid,
  name,
  state,
  runtime: 'iOS 26.5'
})
const RUNNING: SimulatorState = {
  conversationId: 'c1',
  device: device('U2', 'iPhone 17 Pro'),
  screen: { width: 402, height: 874 },
  touch: true
}

function main(state: SimulatorState = RUNNING) {
  let listener: ((s: SimulatorState) => void) | undefined
  let agentListener: ((p: { conversationId: string; event: unknown }) => void) | undefined
  let current = state
  const simulator = {
    getState: vi.fn(async () => current),
    onState: (l: (s: SimulatorState) => void) => {
      listener = l
      return () => {}
    },
    onFrame: () => () => {},
    onGesture: () => () => {},
    onRecordingEnded: () => () => {},
    onStreamEnded: () => () => {},
    startStream: vi.fn(async () => false),
    stopStream: vi.fn(async () => undefined),
    screenshot: vi.fn(async () => ({ data: 'U0hPVA==', width: 402, height: 874 })),
    catalog: vi.fn(async () => CATALOG),
    boot: vi.fn(async () => true),
    stopBoot: vi.fn(async () => true),
    select: vi.fn(async () => true),
    shutdown: vi.fn(async () => true)
  }
  const tools = { names: [] as string[] }
  const conversations = {
    ...original.conversations,
    appTools: vi.fn(async () => ({ names: tools.names, tokens: 0 }))
  }
  const agent = {
    ...original.agent,
    onEvent: (l: typeof agentListener) => {
      agentListener = l
      return () => {}
    }
  }
  window.api = { ...original, simulator, conversations, agent } as unknown as Window['api']
  render(
    <Tooltip.Provider>
      <SimulatorTab conversationId="c1" />
    </Tooltip.Provider>
  )
  return {
    simulator,
    tools,
    push: (next: SimulatorState) => {
      current = next
      act(() => listener?.(next))
    },
    agentEvent: (event: unknown) => act(() => agentListener?.({ conversationId: 'c1', event }))
  }
}

/** Ouvre le menu du nom au clavier (Radix : Entrée sur le bouton). */
async function openMenu() {
  const trigger = await screen.findByTestId('device-name')
  fireEvent.keyDown(trigger, { key: 'Enter' })
  return screen.findByTestId('device-name-menu')
}

describe('le nom de l’appareil en bouton-menu (fiche 324, C25)', () => {
  it('« Démarrés » coche celui de la conversation ; en choisir un autre en fait celui de la conversation', async () => {
    const t = main()
    const menu = await openMenu()
    await waitFor(() => expect(menu.textContent).toContain('Démarrés'))
    const items = [...menu.querySelectorAll('[role=menuitemradio]')]
    expect(items.map((i) => [i.textContent, i.getAttribute('aria-checked')])).toEqual([
      ['iPhone 17 ProiOS 26.5', 'true'],
      ['iPad AiriOS 26.5', 'false']
    ])
    fireEvent.click(items[1] as Element)
    await waitFor(() => expect(t.simulator.select).toHaveBeenCalledWith('c1', 'U3'))
  })

  it('« Démarrer un autre appareil › » : la liste remplace le menu, sans ceux qui tournent ; Échap revient', async () => {
    const t = main()
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-start-other'))
    const back = await screen.findByTestId('device-name-back')
    const menu = screen.getByTestId('device-name-menu')
    expect(menu.textContent).toContain('iPhone 17')
    expect(menu.textContent).toContain('iPhone 16')
    expect(menu.textContent).not.toContain('iPad Air')
    expect(back.textContent).toBe('Démarrer un autre appareil')
    await waitFor(() => expect(document.activeElement).toBe(back))
    fireEvent.keyDown(menu, { key: 'Escape' })
    await screen.findByTestId('device-name-start-other')
    // Retour au menu : le focus sur « Démarrer un autre appareil », pas perdu (e2e, revue 324-4).
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('device-name-start-other'))
    )
    fireEvent.click(screen.getByTestId('device-name-start-other'))
    fireEvent.click(await screen.findByTestId('device-name-other-U1'))
    await waitFor(() => expect(t.simulator.boot).toHaveBeenCalledWith('c1', 'U1'))
  })

  it('« Arrêter « iPhone 17 Pro » » arrête l’appareil de la conversation, sans confirmation (C27)', async () => {
    const t = main()
    await openMenu()
    const stop = await screen.findByTestId('device-name-stop')
    expect(flat(stop.textContent)).toBe('Arrêter « iPhone 17 Pro »')
    fireEvent.click(stop)
    await waitFor(() => expect(t.simulator.shutdown).toHaveBeenCalledWith('c1', 'U2'))
  })

  it('le runtime part de la barre (infobulle) ; « en direct » a un nom accessible (point sous 300 px)', async () => {
    main()
    const name = await screen.findByTestId('device-name')
    expect(name.textContent).toBe('iPhone 17 Pro')
    expect(name.getAttribute('title')).toBe('iPhone 17 Pro · iOS 26.5')
  })
})

describe('un autre appareil n’a pas démarré : retour à l’ancien (fiche 324, C26)', () => {
  const failed = (over: Partial<DeviceBoot> = {}): DeviceBoot => ({
    id: 'U1',
    name: 'iPhone 17',
    origin: 'panel',
    startedAt: Date.now() - 3000,
    status: 'failed',
    canStop: false,
    said: 'launchd failed to respond.',
    detail: 'Unable to boot.\nlaunchd failed to respond.',
    ...over
  })

  it('le panneau choisit de nouveau l’ancien ; bandeau « n’a pas démarré », « Détails », « Masquer »', async () => {
    const t = main()
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-start-other'))
    fireEvent.click(await screen.findByTestId('device-name-other-U1'))
    // Le démarrage se voit, puis échoue (l'appareil choisi est le nouveau, arrêté).
    t.push({
      ...RUNNING,
      device: device('U1', 'iPhone 17', 'Shutdown'),
      boot: failed({ status: 'booting' })
    })
    t.push({ ...RUNNING, device: device('U1', 'iPhone 17', 'Shutdown'), boot: failed() })
    await waitFor(() => expect(t.simulator.select).toHaveBeenCalledWith('c1', 'U2'))
    t.push({ ...RUNNING, boot: failed() })
    const banner = await screen.findByTestId('device-other-failed')
    expect(flat(banner.textContent)).toContain('« iPhone 17 » n’a pas démarré')
    expect(banner.getAttribute('role')).toBeNull()
    expect(flat(screen.getByTestId('device-start-announce').textContent)).toContain(
      '« iPhone 17 » n’a pas démarré'
    )
    fireEvent.click(screen.getByTestId('device-other-details'))
    expect(screen.getByTestId('device-other-log').textContent).toContain('launchd')
    fireEvent.click(screen.getByTestId('device-other-dismiss'))
    expect(screen.queryByTestId('device-other-failed')).toBeNull()
  })

  it('arrêté pendant son démarrage : retour à l’ancien, sans bandeau', async () => {
    const t = main()
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-start-other'))
    fireEvent.click(await screen.findByTestId('device-name-other-U1'))
    t.push({
      ...RUNNING,
      device: device('U1', 'iPhone 17', 'Booting'),
      boot: failed({ status: 'booting' })
    })
    t.push({ ...RUNNING, device: device('U1', 'iPhone 17', 'Shutdown') })
    await waitFor(() => expect(t.simulator.select).toHaveBeenCalledWith('c1', 'U2'))
    t.push(RUNNING)
    await screen.findByTestId('device-name')
    expect(screen.queryByTestId('device-other-failed')).toBeNull()
  })
})

describe('arrêté depuis le menu après l’échec d’un autre appareil (e2e, incrément 4)', () => {
  it('l’onglet dit « est arrêté » pour son appareil, pas l’ancien échec de l’autre', async () => {
    const t = main()
    const old: DeviceBoot = {
      id: 'U1',
      name: 'iPhone 17',
      origin: 'panel',
      startedAt: Date.now() - 9000,
      status: 'failed',
      canStop: false,
      said: 'launchd failed to respond.'
    }
    await screen.findByTestId('device-name')
    t.push({ ...RUNNING, device: device('U2', 'iPhone 17 Pro', 'Shutdown'), boot: old })
    await screen.findByTestId('device-start-button')
    expect(flat(screen.getByTestId('device-start').textContent)).toContain(
      '« iPhone 17 Pro » est arrêté'
    )
    expect(flat(screen.getByTestId('device-start').textContent)).not.toContain('n’a pas démarré')
  })
})

describe('phrase de C1 et outils de l’agent en cours de session (revue de l’incrément 2)', () => {
  it('les outils iOS arrivent pendant la session : la phrase apparaît sans rouvrir l’onglet', async () => {
    const t = main({ conversationId: 'c1', device: null, screen: null, touch: true })
    await screen.findByTestId('device-start-picker')
    expect(screen.getByTestId('device-start').textContent).not.toContain('L’agent peut aussi')
    t.tools.names = ['ios_boot']
    t.agentEvent({ type: 'app-tools', family: 'ios-simulator', state: 'live' })
    await waitFor(() =>
      expect(screen.getByTestId('device-start').textContent).toContain('L’agent peut aussi')
    )
  })
})

describe('gestes du menu : focus, annonce, échecs (revue 324-4)', () => {
  const failedU1 = (status: DeviceBoot['status']): DeviceBoot => ({
    id: 'U1',
    name: 'iPhone 17',
    origin: 'panel',
    startedAt: Date.now() - 3000,
    status,
    canStop: true,
    said: 'launchd failed to respond.'
  })

  it('B1 : démarrer un autre appareil, échec : le focus revient au nom, jamais à la saisie', async () => {
    const t = main()
    const trigger = await screen.findByTestId('device-name')
    trigger.focus()
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-start-other'))
    fireEvent.click(await screen.findByTestId('device-name-other-U1'))
    t.push({ ...RUNNING, device: device('U1', 'iPhone 17', 'Booting'), boot: failedU1('booting') })
    await screen.findByTestId('device-start')
    await waitFor(() =>
      expect(screen.getByTestId('device-start').contains(document.activeElement)).toBe(true)
    )
    t.push({ ...RUNNING, device: device('U1', 'iPhone 17', 'Shutdown'), boot: failedU1('failed') })
    await waitFor(() => expect(t.simulator.select).toHaveBeenCalledWith('c1', 'U2'))
    t.push({ ...RUNNING, boot: failedU1('failed') })
    await screen.findByTestId('device-other-failed')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('device-name')))
  })

  it('M3 : « Arrêter » depuis le menu est annoncé', async () => {
    main()
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-stop'))
    await waitFor(() =>
      expect(flat(screen.getByTestId('device-start-announce').textContent)).toBe(
        '« iPhone 17 Pro » arrêté'
      )
    )
  })

  it('M2 : arrêt refusé : texte vrai, et le focus n’est plus pris plus tard', async () => {
    const t = main()
    t.simulator.shutdown.mockResolvedValueOnce(false)
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-stop'))
    expect(flat((await screen.findByTestId('simulator-error')).textContent)).toBe(
      '« iPhone 17 Pro » ne s’est pas arrêté. Réessayez depuis ce menu.'
    )
    // L'utilisateur écrit ailleurs ; l'appareil s'arrête ensuite par Xcode.
    const input = document.body.appendChild(document.createElement('textarea'))
    input.focus()
    t.push({ ...RUNNING, device: device('U2', 'iPhone 17 Pro', 'Shutdown') })
    await screen.findByTestId('device-start-button')
    expect(document.activeElement).toBe(input)
    input.remove()
  })

  it('M2 : choix refusé (l’appareil ne tourne plus) : texte vrai', async () => {
    const t = main()
    t.simulator.select.mockResolvedValueOnce(false)
    const menu = await openMenu()
    await waitFor(() => expect(menu.querySelectorAll('[role=menuitemradio]').length).toBe(2))
    fireEvent.click(screen.getByTestId('device-name-running-U3'))
    expect(flat((await screen.findByTestId('simulator-error')).textContent)).toBe(
      '« iPad Air » ne répond plus. Choisissez un autre appareil.'
    )
  })

  it('mineur 4 : démarrage refusé : rien n’est attendu, un échec plus tard ne ramène rien', async () => {
    const t = main()
    t.simulator.boot.mockResolvedValueOnce(false)
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-start-other'))
    fireEvent.click(await screen.findByTestId('device-name-other-U1'))
    expect(flat((await screen.findByTestId('simulator-error')).textContent)).toBe(
      '« iPhone 17 » n’a pas démarré'
    )
    // Plus tard, l'agent démarre U1, qui échoue : l'onglet ne revient pas « à l'ancien ».
    t.push({ ...RUNNING, device: device('U1', 'iPhone 17', 'Booting'), boot: failedU1('booting') })
    t.push({ ...RUNNING, device: device('U1', 'iPhone 17', 'Shutdown'), boot: failedU1('failed') })
    await screen.findByTestId('device-start')
    expect(t.simulator.select).not.toHaveBeenCalled()
  })

  it('pas de retour prématuré : l’état d’avant la demande ne compte pas comme « arrêté »', async () => {
    const t = main()
    await openMenu()
    fireEvent.click(await screen.findByTestId('device-name-start-other'))
    fireEvent.click(await screen.findByTestId('device-name-other-U1'))
    // État encore celui d'avant (le démarrage n'est pas encore vu).
    t.push({ ...RUNNING })
    await new Promise((r) => setTimeout(r, 20))
    expect(t.simulator.select).not.toHaveBeenCalled()
  })

  it('mineur 3 : avant le catalogue, « Démarrés » montre déjà l’appareil de la conversation', async () => {
    const t = main()
    t.simulator.catalog.mockImplementation(() => new Promise(() => {}))
    const menu = await openMenu()
    const items = [...menu.querySelectorAll('[role=menuitemradio]')]
    expect(items.map((i) => [i.textContent, i.getAttribute('aria-checked')])).toEqual([
      ['iPhone 17 ProiOS 26.5', 'true']
    ])
  })
})
