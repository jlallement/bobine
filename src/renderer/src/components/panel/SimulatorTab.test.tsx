/**
 * Onglet « Simulateur » rendu sans l'app ni moteur (fiches 008, 009, 044, 066, 084) : remplaçant
 * des vérifications de composant de la suite e2e `simulator` (inventaire B, #5, #7 à #9, #11, #14
 * côté onglet, #15, #16, #19, #20). Le main est simulé par `window.api.simulator`. jsdom n'a ni
 * mise en page ni décodage d'image : la place de l'onglet et la boîte de l'écran sont données
 * (`clientWidth`, `getBoundingClientRect`), `createImageBitmap` et le canevas sont simulés. Le vrai
 * flux (moteur → main → canevas), le châssis dessiné et la barre sous l'appareil restent à l'e2e et
 * aux captures.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import i18next from 'i18next'
import type { SimulatorAgentGesture, SimulatorRecordStart, SimulatorState } from '@shared/simulator'
import { SimulatorTab, homeSide } from './SimulatorTab'

const original = window.api
/** Place de la zone de l'écran : de quoi faire tenir l'appareil à 50 % environ. */
const ROOM = { width: 260, height: 520 }
const descriptors = {
  clientWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth'),
  clientHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')
}
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('simulator-screen') ? ROOM.width : 0
    }
  })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('simulator-screen') ? ROOM.height : 0
    }
  })
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 402, height: 874, close: () => {} }))
  )
  HTMLCanvasElement.prototype.getContext = (() => ({
    drawImage: () => {}
  })) as unknown as HTMLCanvasElement['getContext']
})
afterAll(() => {
  for (const [name, descriptor] of Object.entries(descriptors)) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor)
  }
  vi.unstubAllGlobals()
})
afterEach(() => {
  window.api = original
})

const DEVICE = {
  udid: 'U1',
  name: 'iPhone 17',
  state: 'Booted',
  runtime: 'iOS 26.5',
  deviceType: 'com.apple.CoreSimulator.SimDeviceType.iPhone-17'
}
const STATE: SimulatorState = {
  conversationId: 'c1',
  device: DEVICE,
  screen: { width: 402, height: 874 },
  touch: true,
  engine: { version: '0.4.0', path: '/app/sim-helper/bobine-sim-helper' }
}

/** Le main simulé : état, flux (démarré ou non), captures, gestes. */
function main(options: { stream?: boolean; state?: SimulatorState } = {}) {
  const listeners: {
    frame?: (f: { conversationId: string; data: Uint8Array }) => void
    ended?: (e: { conversationId: string; reason: string }) => void
    gesture?: (g: SimulatorAgentGesture) => void
    state?: (s: SimulatorState) => void
  } = {}
  const simulator = {
    getState: vi.fn(async () => options.state ?? STATE),
    onState: (listener: NonNullable<typeof listeners.state>) => {
      listeners.state = listener
      return () => {}
    },
    onFrame: (listener: NonNullable<typeof listeners.frame>) => {
      listeners.frame = listener
      return () => {}
    },
    onStreamEnded: (listener: NonNullable<typeof listeners.ended>) => {
      listeners.ended = listener
      return () => {}
    },
    onGesture: (listener: NonNullable<typeof listeners.gesture>) => {
      listeners.gesture = listener
      return () => {}
    },
    record: vi.fn(async (): Promise<SimulatorRecordStart> => ({})),
    openRecording: vi.fn(async () => undefined),
    startStream: vi.fn(async () => options.stream ?? false),
    stopStream: vi.fn(async () => undefined),
    screenshot: vi.fn(async () => ({ data: 'U0hPVA==', width: 402, height: 874 })),
    tap: vi.fn(async () => undefined),
    swipe: vi.fn(async () => undefined),
    button: vi.fn(async () => undefined),
    // Démarrage depuis le panneau (fiche 324) : catalogue d'un seul simulateur.
    catalog: vi.fn(async () => ({
      tools: 'ok',
      canOpenIde: true,
      preferred: 'U1',
      devices: [{ id: 'U1', name: 'iPhone 17', group: 'iOS 26.5', running: false, kind: 'phone' }]
    })),
    boot: vi.fn(async () => true),
    stopBoot: vi.fn(async () => true)
  }
  const conversations = {
    ...original.conversations,
    appTools: async () => ({ names: [], tokens: 0 })
  }
  window.api = { ...original, simulator, conversations } as unknown as Window['api']
  return {
    simulator,
    frame: () => listeners.frame?.({ conversationId: 'c1', data: new Uint8Array([1, 2, 3]) }),
    end: (reason: string) => act(() => listeners.ended?.({ conversationId: 'c1', reason })),
    agent: (g: SimulatorAgentGesture) => act(() => listeners.gesture?.(g)),
    /** Nouvel état poussé par le main (`simulator:state`). */
    state: (next: SimulatorState) => act(() => listeners.state?.(next))
  }
}

function show(onAttach?: (image: unknown) => void) {
  return render(
    <Tooltip.Provider>
      <SimulatorTab conversationId="c1" {...(onAttach ? { onAttach } : {})} />
    </Tooltip.Provider>
  )
}

/** Boîte de l'écran affiché : `scale` pixels par point, décalée de `offset` (défilement). */
function placeDisplay(scale: number, offset = { x: 0, y: 0 }) {
  const display = screen.getByTestId('simulator-display')
  display.getBoundingClientRect = () =>
    ({
      left: offset.x,
      top: offset.y,
      width: 402 * scale,
      height: 874 * scale,
      right: offset.x + 402 * scale,
      bottom: offset.y + 874 * scale,
      x: offset.x,
      y: offset.y,
      toJSON: () => ({})
    }) as DOMRect
  display.setPointerCapture = () => {}
  return display
}
/**
 * Un tour de molette, puis le délai de regroupement des crans écoulé (horloges simulées) : le
 * nombre de balayages demandés.
 */
function wheelSwipes(
  display: HTMLElement,
  swipe: { mock: { calls: unknown[] } },
  at = { x: 100, y: 200 }
): number {
  vi.useFakeTimers()
  try {
    fireEvent.wheel(display, { deltaY: 200, clientX: at.x, clientY: at.y })
    act(() => void vi.advanceTimersByTime(1000))
    return swipe.mock.calls.length
  } finally {
    vi.useRealTimers()
  }
}
const click = (element: HTMLElement, x: number, y: number) => {
  fireEvent.pointerDown(element, { button: 0, pointerId: 1, clientX: x, clientY: y })
  fireEvent.pointerUp(element, { button: 0, pointerId: 1, clientX: x, clientY: y })
}

describe('onglet « Simulateur » (fiches 008, 009)', () => {
  it('appareil démarré : son nom, sa capture ; rien sur le moteur quand il sert (fiche 344)', async () => {
    main()
    show()
    expect(await screen.findByTestId('simulator-screen')).toBeTruthy()
    expect(screen.getByTestId('simulator-tab').textContent).toContain('iPhone 17')
    // Le runtime part de la barre (fiche 324, C25) : il reste dans l'infobulle du nom.
    expect(screen.getByTestId('device-name').getAttribute('title')).toBe('iPhone 17 · iOS 26.5')
    expect(screen.getByAltText('Écran d’iPhone 17').getAttribute('src')).toBe(
      'data:image/jpeg;base64,U0hPVA=='
    )
    expect(screen.queryByTestId('simulator-fps')).toBeNull()
    expect(screen.queryByTestId('simulator-engine-hint')).toBeNull()
    expect(screen.getByTestId('simulator-tab').textContent).not.toMatch(/AXe|Natif/)
  })

  it('moteur inutilisable : sa raison sous la barre, telle que le main la traduit (fiche 344)', async () => {
    const reason = i18next.t('simulator.engineProblem.needsXcode27')
    main({ state: { ...STATE, touch: false, engine: { error: reason } } })
    show()
    const hint = await screen.findByTestId('simulator-engine-hint')
    expect(hint.textContent).toBe(reason)
    expect(hint.textContent).toMatch(/Installez Xcode 27/)
  })

  it('moteur inutilisable sans raison connue : le texte générique, jamais vide (fiche 344)', async () => {
    main({ state: { ...STATE, touch: false, engine: {} } })
    show()
    const hint = await screen.findByTestId('simulator-engine-hint')
    expect(hint.textContent).toBe(i18next.t('simulator.noEngine'))
  })

  it('appareil de la conversation arrêté : c’est dit, sans écran, avec « Démarrer » (fiche 324)', async () => {
    main({ state: { ...STATE, device: { ...DEVICE, state: 'Shutdown' } } })
    show()
    await waitFor(() =>
      expect(screen.getByTestId('device-start').textContent).toMatch(/«\s+iPhone 17\s+» est arrêté/)
    )
    expect(screen.getByTestId('device-start-button')).toBeTruthy()
    expect(screen.queryByTestId('simulator-screen')).toBeNull()
  })

  it('en direct : débit affiché, la version du moteur en infobulle', async () => {
    const app = main({ stream: true })
    show()
    await waitFor(() => expect(screen.getByTestId('simulator-live')).toBeTruthy())
    // Des images arrivent : la vidéo remplace la capture, le débit se mesure chaque seconde.
    const pump = setInterval(() => app.frame(), 50)
    try {
      const fps = await screen.findByTestId('simulator-fps', {}, { timeout: 2500 })
      expect(fps.textContent).toMatch(/^\d+ fps$/)
      expect(fps.getAttribute('title')).toBe(
        'Images dessinées par seconde (moteur du simulateur 0.4.0)'
      )
      expect(screen.getByTestId('simulator-video').classList.contains('hidden')).toBe(false)
    } finally {
      clearInterval(pump)
    }
  })

  it('flux fini avant la réponse de son démarrage : pas « en direct » (relecture 339, m1)', async () => {
    const app = main()
    let resolve: (started: boolean) => void = () => {}
    app.simulator.startStream.mockImplementation(() => new Promise<boolean>((r) => (resolve = r)))
    show()
    await waitFor(() => expect(app.simulator.startStream).toHaveBeenCalled())
    app.end('helper exited')
    // Réponse tardive (main d'avant la correction, ou course) : ne remet pas « en direct ».
    await act(async () => resolve(true))
    expect(screen.queryByTestId('simulator-live')).toBeNull()
  })

  it('flux interrompu : la raison est dite, et les captures successives reprennent', async () => {
    const app = main({ stream: true })
    show()
    await waitFor(() => expect(screen.getByTestId('simulator-live')).toBeTruthy())
    // Une capture a pu partir avant que le flux ne réponde ; en direct, plus aucune.
    const before = app.simulator.screenshot.mock.calls.length
    vi.useFakeTimers()
    try {
      act(() => void vi.advanceTimersByTime(5000))
      expect(app.simulator.screenshot).toHaveBeenCalledTimes(before)
    } finally {
      vi.useRealTimers()
    }
    app.end('Simulator device disconnected')
    expect(screen.queryByTestId('simulator-live')).toBeNull()
    expect(
      screen.getByText(
        'Flux vidéo interrompu (Simulator device disconnected) : captures successives.'
      )
    ).toBeTruthy()
    await waitFor(() => expect(app.simulator.screenshot.mock.calls.length).toBeGreaterThan(before))
    expect(await screen.findByTestId('simulator-screen')).toBeTruthy()
  })

  it('moteur qui ne démarre pas pour l’appareil : sa raison une seule fois, sous la barre (fiche 344)', async () => {
    const app = main({ stream: true })
    show()
    await waitFor(() => expect(screen.getByTestId('simulator-live')).toBeTruthy())
    const reason = 'Touchers, lecture de l’écran et vidéo indisponibles : ils demandent Xcode 27.'
    app.end(reason)
    app.state({ ...STATE, touch: false, engine: { ...STATE.engine, error: reason } })
    expect(screen.getByTestId('simulator-engine-hint').textContent).toBe(reason)
    expect(screen.getAllByText(reason, { exact: false })).toHaveLength(1)
    expect(screen.queryByText(/Flux vidéo interrompu/)).toBeNull()
  })

  it('« Joindre au message » : l’écran part dans la zone de saisie', async () => {
    const app = main()
    const onAttach = vi.fn()
    show(onAttach)
    fireEvent.click(await screen.findByTestId('simulator-attach'))
    await waitFor(() =>
      expect(onAttach).toHaveBeenCalledWith({
        kind: 'image',
        name: 'Simulateur iPhone 17.jpg',
        mimeType: 'image/jpeg',
        data: 'U0hPVA=='
      })
    )
    expect(app.simulator.screenshot).toHaveBeenCalledWith('c1')
  })
})

describe('onglet « Simulateur » : châssis, zoom et gestes (fiches 044, 084)', () => {
  it('iPhone récent : châssis sans bouton d’accueil ; zoom « ajuster » au départ, niveau affiché', async () => {
    main()
    show()
    const device = await screen.findByTestId('simulator-device')
    expect(device.hasAttribute('data-home-button')).toBe(false)
    expect(screen.queryByRole('button', { name: 'Accueil', hidden: false })).toBeTruthy()
    expect(screen.getByTestId('simulator-zoom-fit').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('simulator-zoom-level').textContent).toMatch(/^\d+\s%$/)
    expect(screen.getByTestId('simulator-stage').classList.contains('zoomed')).toBe(false)
  })

  it('bouton d’accueil couché (fiche 343) : tourné à gauche (270°) à droite, tourné à droite (90°) à gauche', () => {
    // Relevé à l'essai réel : tourné à gauche, l'interface est à 270° et le bas de l'appareil
    // (son bouton) passe à droite.
    expect(homeSide(270, 8)).toMatchObject({ right: 8 })
    expect(homeSide(270, 8)).not.toHaveProperty('left')
    expect(homeSide(90, 8)).toMatchObject({ left: 8 })
    expect(homeSide(90, 8)).not.toHaveProperty('right')
  })

  it('écran couché (fiche 343) : châssis en paysage, plus large que haut', async () => {
    main({ state: { ...STATE, screen: { width: 874, height: 402 }, canRotate: true } })
    show()
    const device = await screen.findByTestId('simulator-device')
    const width = parseFloat(device.style.width)
    const height = parseFloat(device.style.height)
    expect(width).toBeGreaterThan(height)
    const display = screen.getByTestId('simulator-display')
    expect(parseFloat(display.style.width) / parseFloat(display.style.height)).toBeCloseTo(
      874 / 402
    )
    expect(screen.getByTestId('simulator-rotate-left')).toBeTruthy()
  })

  it('clic sur l’écran : toucher au point correspondant, à l’échelle affichée', async () => {
    const app = main()
    show()
    await screen.findByTestId('simulator-device')
    const display = placeDisplay(0.5)
    click(display, 100.5, 218.5)
    await waitFor(() => expect(app.simulator.tap).toHaveBeenCalledWith('c1', 201, 437))
  })

  it('toucher dont le moteur ne démarre pas : la raison traduite, une seule fois (relecture 344)', async () => {
    const app = main()
    const reason = 'Touchers, lecture de l’écran et vidéo indisponibles : ils demandent Xcode 27.'
    app.simulator.tap.mockRejectedValueOnce(
      new Error(`Error invoking remote method 'simulator:tap': Error: ${reason}`)
    )
    show()
    await screen.findByTestId('simulator-device')
    click(placeDisplay(0.5), 100.5, 218.5)
    // Avant le nouvel état : l'alerte dit la raison traduite (le main a traduit l'erreur).
    await waitFor(() => expect(screen.getByTestId('simulator-error').textContent).toBe(reason))
    // L'état arrive : la raison est sous la barre, l'alerte ne la répète pas.
    app.state({ ...STATE, touch: false, engine: { ...STATE.engine, error: reason } })
    expect(screen.getByTestId('simulator-engine-hint').textContent).toBe(reason)
    expect(screen.queryByTestId('simulator-error')).toBeNull()
  })

  it('zoomé et défilé : un clic touche le point vu ; la molette ne fait pas défiler l’app', async () => {
    const app = main()
    show()
    await screen.findByTestId('simulator-device')
    fireEvent.click(screen.getByTestId('simulator-zoom-in'))
    expect(screen.getByTestId('simulator-stage').classList.contains('zoomed')).toBe(true)
    expect(screen.getByTestId('simulator-zoom-fit').getAttribute('aria-pressed')).toBe('false')
    // Agrandi à 2 pixels par point, la vue défilée de 300 × 600 pixels.
    const display = placeDisplay(2, { x: -300, y: -600 })
    click(display, 100, 200)
    await waitFor(() => expect(app.simulator.tap).toHaveBeenCalledWith('c1', 200, 400))
    expect(wheelSwipes(display, app.simulator.swipe)).toBe(0)
  })

  it('« ajuster » : la molette fait défiler l’app (balayage court au pointeur)', async () => {
    const app = main()
    show()
    await screen.findByTestId('simulator-device')
    const display = placeDisplay(0.5)
    // Contre-épreuve du test d'avant : la même mesure voit bien le balayage ici.
    expect(wheelSwipes(display, app.simulator.swipe, { x: 100, y: 218 })).toBe(1)
    const [, from, to] = app.simulator.swipe.mock.calls[0] as unknown as [
      string,
      { x: number; y: number },
      { x: number; y: number }
    ]
    expect(from.x).toBeCloseTo(200)
    expect(to.y).toBeLessThan(from.y)
  })

  it('calque du pointeur (fiche 341) : survol, appui, traînée du glissé, trace relâchée', async () => {
    main()
    show()
    await screen.findByTestId('simulator-device')
    const display = placeDisplay(0.5)
    expect(screen.getByTestId('gesture-overlay').getAttribute('aria-hidden')).toBe('true')
    fireEvent.pointerEnter(display, { clientX: 50, clientY: 100, pointerId: 1 })
    expect(screen.getByTestId('gesture-hover')).toBeTruthy()
    fireEvent.pointerDown(display, { clientX: 50, clientY: 100, pointerId: 1, button: 0 })
    expect(screen.getByTestId('gesture-press')).toBeTruthy()
    expect(screen.queryByTestId('gesture-hover')).toBeNull()
    fireEvent.pointerMove(display, { clientX: 50, clientY: 70, pointerId: 1 })
    fireEvent.pointerMove(display, { clientX: 50, clientY: 40, pointerId: 1 })
    expect(screen.getByTestId('gesture-trail')).toBeTruthy()
    fireEvent.pointerUp(display, { clientX: 50, clientY: 40, pointerId: 1 })
    expect(screen.queryByTestId('gesture-trail')).toBeNull()
    expect(screen.getByTestId('gesture-released')).toBeTruthy()
    expect(screen.getByTestId('gesture-hover')).toBeTruthy()
    fireEvent.pointerLeave(display, { pointerId: 1 })
    expect(screen.queryByTestId('gesture-hover')).toBeNull()
  })

  it('écran non tactile : pas de calque (curseur ordinaire)', async () => {
    main({ state: { ...STATE, touch: false } })
    show()
    await screen.findByTestId('simulator-device')
    expect(screen.queryByTestId('gesture-overlay')).toBeNull()
  })

  it('geste de l’agent : montré avec « Agent », jamais celui d’une autre conversation', async () => {
    const app = main()
    show()
    await screen.findByTestId('simulator-device')
    app.agent({ conversationId: 'c2', kind: 'tap', at: { x: 100, y: 200 } })
    expect(screen.queryByTestId('gesture-agent')).toBeNull()
    app.agent({
      conversationId: 'c1',
      kind: 'swipe',
      from: { x: 200, y: 700 },
      to: { x: 200, y: 300 }
    })
    expect(screen.getByTestId('gesture-agent')).toBeTruthy()
    expect(screen.getByTestId('gesture-agent-label').textContent).toBe('Agent')
  })
})

describe('enregistrement vidéo (fiche 342)', () => {
  it('moteur inutilisable (pas d’Xcode 27) : ⏺ grisé avec la raison, un clic ne démarre rien', async () => {
    const app = main({ state: { ...STATE, touch: false, engine: { error: 'Xcode 27' } } })
    show()
    const button = await screen.findByTestId('simulator-record')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('aria-label')).toBe(i18next.t('simulator.record.unavailable'))
    fireEvent.click(button)
    expect(app.simulator.record).not.toHaveBeenCalled()
  })

  it('moteur natif : ⏺ démarre ; un refus est dit sous la barre, traduit', async () => {
    const app = main({ state: { ...STATE, canRecord: true } })
    app.simulator.record.mockResolvedValueOnce({
      refused: 'disk',
      detail: 'Not enough free disk space'
    })
    show()
    const button = await screen.findByTestId('simulator-record')
    expect(button.getAttribute('aria-disabled')).toBeNull()
    expect(button.getAttribute('aria-label')).toBe(i18next.t('simulator.record.start'))
    fireEvent.click(button)
    expect(app.simulator.record).toHaveBeenCalledWith('c1', 'start')
    expect((await screen.findByTestId('simulator-error')).textContent).toBe(
      i18next.t('simulator.record.refused.disk')
    )
  })

  it('en cours : « REC », la durée qui avance, ■ « Arrêter » ; lancé par l’agent : « Agent »', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    try {
      vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
      const startedAt = Date.now() - 65_000
      const app = main({
        state: {
          ...STATE,
          canRecord: true,
          recording: { startedAt, by: 'agent', maxSeconds: 60 }
        }
      })
      show()
      await vi.waitFor(() => expect(screen.getByTestId('simulator-recording')).toBeTruthy())
      expect(screen.queryByTestId('simulator-record')).toBeNull()
      expect(screen.getByTestId('simulator-recording-time').textContent).toBe('1:05')
      expect(screen.getByTestId('simulator-recording-agent').textContent).toBe(
        i18next.t('simulator.record.agent')
      )
      expect(screen.getByTestId('simulator-recording').textContent).toContain(
        i18next.t('simulator.record.rec')
      )
      act(() => void vi.advanceTimersByTime(2000))
      expect(screen.getByTestId('simulator-recording-time').textContent).toBe('1:07')
      const stop = screen.getByTestId('simulator-record-stop')
      expect(stop.getAttribute('aria-label')).toBe(
        i18next.t('simulator.record.stopLabel', { time: '1:07' })
      )
      expect(stop.textContent).toBe(i18next.t('simulator.record.stop'))
      fireEvent.click(stop)
      expect(app.simulator.record).toHaveBeenCalledWith('c1', 'stop')
    } finally {
      vi.useRealTimers()
    }
  })

  const FILE = {
    path: '/Users/u/Movies/Bobine/Bobine iPhone 17 2026-12-09 10.00.00.mp4',
    name: 'Bobine iPhone 17 2026-12-09 10.00.00.mp4',
    ending: 'stopped' as const,
    durationMs: 12_400,
    bytes: 4.1 * 1024 ** 2
  }

  it('fin arrivée onglet fermé : le bandeau est là à l’ouverture (gardé par le main)', async () => {
    const ended = { conversationId: 'c1', by: 'user' as const, file: FILE }
    main({ state: { ...STATE, canRecord: true, lastRecording: ended } })
    show()
    const notice = await screen.findByTestId('simulator-recording-notice')
    expect(notice.getAttribute('role')).toBe('status')
    expect(notice.textContent).toContain(
      i18next.t('simulator.record.saved', { duration: '0:12', size: '4,1' })
    )
  })

  it('fin arrivée après l’arrêt de l’appareil : le bandeau reste, au-dessus du démarrage (346)', async () => {
    const ended = { conversationId: 'c1', by: 'user' as const, file: FILE }
    const device = { ...DEVICE, state: 'Shutdown' }
    main({ state: { ...STATE, device, screen: null, touch: false, lastRecording: ended } })
    show()
    const notice = await screen.findByTestId('simulator-recording-notice')
    expect(notice.textContent).toContain(
      i18next.t('simulator.record.saved', { duration: '0:12', size: '4,1' })
    )
    expect(screen.queryByTestId('simulator-record')).toBeNull()
  })

  it('fin : Ouvrir, Afficher dans le Finder ; Fermer la retire du main', async () => {
    const base = { ...STATE, canRecord: true as const }
    const app = main({ state: base })
    show()
    await screen.findByTestId('simulator-record')
    expect(screen.queryByTestId('simulator-recording-notice')).toBeNull()
    app.state({ ...base, lastRecording: { conversationId: 'c1', by: 'user', file: FILE } })
    fireEvent.click(screen.getByText(i18next.t('simulator.record.open')))
    fireEvent.click(screen.getByText(i18next.t('simulator.record.reveal')))
    expect(app.simulator.openRecording.mock.calls).toEqual([
      [FILE.path, 'open'],
      [FILE.path, 'reveal']
    ])
    fireEvent.click(screen.getByLabelText(i18next.t('simulator.record.dismiss')))
    expect(app.simulator.record).toHaveBeenCalledWith('c1', 'dismiss')
    // Le main renvoie l'état sans la fin : le bandeau s'en va.
    app.state(base)
    expect(screen.queryByTestId('simulator-recording-notice')).toBeNull()
  })

  it('fin interrompue : « gardée jusqu’à ≈ » ; perdue : une alerte sans boutons', async () => {
    const base = { ...STATE, canRecord: true as const }
    const app = main({ state: base })
    show()
    await screen.findByTestId('simulator-record')
    app.state({
      ...base,
      lastRecording: {
        conversationId: 'c1',
        by: 'agent',
        file: {
          path: '/v/a.mp4',
          name: 'a.mp4',
          ending: 'interrupted',
          durationMs: 9000,
          bytes: 1024 ** 2
        }
      }
    })
    expect(screen.getByTestId('simulator-recording-notice').textContent).toContain(
      i18next.t('simulator.record.interrupted', { duration: '0:09', size: '1,0' })
    )
    app.state({
      ...base,
      lastRecording: { conversationId: 'c1', by: 'agent', error: 'The recording was lost: boom' }
    })
    const notice = screen.getByTestId('simulator-recording-notice')
    expect(notice.getAttribute('role')).toBe('alert')
    expect(notice.textContent).toContain(i18next.t('simulator.record.lost'))
    expect(screen.queryByText(i18next.t('simulator.record.open'))).toBeNull()
  })
})
