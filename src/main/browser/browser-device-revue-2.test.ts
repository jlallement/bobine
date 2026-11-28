/**
 * Taille d'écran et thème réglés par l'utilisateur, essai de l'agent (fiche 295, ADR-0078), côté
 * main, sans Chromium : le vrai `BrowserManager`, le vrai `CdpTab` et le vrai `DialogWatch`, sur des
 * vues et un débogueur simulés. Le débogueur tient la « vérité de la page » (ce que Chromium aurait
 * pris : taille, tactile, thème), répond après un nombre tiré de tours de boucle, refuse parfois une
 * commande ou un rattachement (refus passager : les commandes qui suivent passent, de quoi faire
 * la reprise unique du moteur ; un refus qui dure a son propre essai), refuse comme Chromium une taille
 * non entière ou une réduction hors de ]0, 10], et peut se détacher (Chromium efface alors tout,
 * sonde de la revue).
 *
 * Invariant « aucun état caché », essayé sur des suites d'actions tirées au sort (graine fixe),
 * lancées parfois sans attendre la précédente (courses), boîtes de la page et débogueur détaché
 * compris :
 *  - à chaque relevé, le **dernier état émis** (ce que voit le renderer) dit ce que la page a pris
 *    (taille, tactile, thème), et `device`, `agent`, `control` sont ceux d'un modèle de référence
 *    écrit d'après la fiche, sans rien importer de ce qu'il vérifie ;
 *  - au repos (boîtes fermées, files vidées, **sans passe forcée**), la page a pris ce que la fiche
 *    dit, réduit pour tenir, et la vue native est posée sur l'écran réduit : tout ce qui n'a pas été
 *    pris a été repris par le moteur lui-même (reprise après un refus, fermeture de la boîte,
 *    débogueur rattaché).
 * Le vrai Chromium (sonde du lot 0, e2e `browser-device`) reste l'autorité sur ce que fait le CDP.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { BrowserBounds, BrowserDeviceRequest, BrowserState } from '@shared/browser'
import { emulationFrame, windowBounds } from './page-view'

const userData = mkdtempSync(join(tmpdir(), 'bobine-browser-device-'))
afterAll(() => rmSync(userData, { recursive: true, force: true }))

/* ---------- Électron simulé ---------- */

interface Truth {
  metrics?: { width: number; height: number; mobile: boolean; scale: number }
  touch: boolean
  scheme: string
}

/** Tirage reproductible (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

/** Commandes que Chromium garde jusqu'à la fermeture d'une boîte de la page (relevées). */
const HELD_BY_DIALOG = new Set([
  'Emulation.setDeviceMetricsOverride',
  'Emulation.clearDeviceMetricsOverride',
  'Emulation.setTouchEmulationEnabled',
  'Emulation.setEmulatedMedia'
])

/** Ce que chaque essai règle : aléa des délais et des refus du débogueur. */
const world = {
  random: rng(1),
  failRate: 0,
  maxDelay: 3,
  /** Commandes réussies garanties après un refus : un refus est passager. */
  grace: 6
}

class FakeContents {
  destroyed = false
  readonly truth: Truth = { touch: false, scheme: '' }
  private readonly pending = new Set<(error: Error) => void>()
  private readonly detachListeners: (() => void)[] = []
  private attached = true
  private graceLeft = 0
  /** Rattachement refusé une fois (DevTools ouverts sur la page). */
  refuseAttach = false
  /**
   * Boîte de la page ouverte : Chromium garde les commandes d'émulation et ne les prend qu'à sa
   * fermeture (relevé sur Electron 45.4.1, revue du lot 1).
   */
  dialogOpen = false
  private dialogWaiters: (() => void)[] = []
  private order: Promise<void> = Promise.resolve()
  setDialog(open: boolean) {
    this.dialogOpen = open
    if (!open) for (const wake of this.dialogWaiters.splice(0)) wake()
  }
  dialogClosed() {
    return new Promise<void>((resolve) => this.dialogWaiters.push(resolve))
  }
  private url = 'about:blank'
  readonly debugger = {
    isAttached: () => this.attached,
    attach: () => {
      if (this.refuseAttach) {
        this.refuseAttach = false
        // Un refus passager, comme les autres : la reprise qui suit passe.
        this.graceLeft = world.grace
        throw new Error('Another debugger is already attached')
      }
      this.attached = true
    },
    on: (event: string, listener: () => void) => {
      if (event === 'detach') this.detachListeners.push(listener)
    },
    sendCommand: (method: string, params: Record<string, unknown> = {}) =>
      this.command(method, params)
  }
  readonly navigationHistory = { canGoBack: () => false, canGoForward: () => false }
  on() {
    return this
  }
  once() {
    return this
  }
  setWindowOpenHandler() {}
  isDestroyed() {
    return this.destroyed
  }
  getURL() {
    return this.url
  }
  getTitle() {
    return 'page'
  }
  isLoading() {
    return false
  }
  getZoomFactor() {
    return 1
  }
  focus() {}
  async loadURL(url: string) {
    if (this.destroyed) throw new Error('Object has been destroyed')
    this.url = url
  }
  close() {
    this.destroyed = true
    // Sonde S13 : une commande en vol est rejetée à la fermeture.
    for (const reject of this.pending) reject(new Error('target closed while handling command'))
    this.pending.clear()
    for (const wake of this.dialogWaiters.splice(0)) wake()
  }
  /** Débogueur détaché (DevTools…) : Chromium efface taille, tactile et thème. */
  detach() {
    if (!this.attached || this.destroyed) return
    this.attached = false
    for (const reject of this.pending) reject(new Error('target closed while handling command'))
    this.pending.clear()
    for (const wake of this.dialogWaiters.splice(0)) wake()
    delete this.truth.metrics
    this.truth.touch = false
    this.truth.scheme = ''
    for (const listener of this.detachListeners) listener()
  }

  private async command(method: string, params: Record<string, unknown>): Promise<unknown> {
    if (this.destroyed) throw new Error('Object has been destroyed')
    if (!this.attached) throw new Error('Debugger is not attached')
    let fails = false
    if (method.startsWith('Emulation.')) {
      if (this.graceLeft > 0) this.graceLeft--
      else if (world.random() < world.failRate) {
        fails = true
        this.graceLeft = world.grace
      }
    }
    // Comme Chromium : taille entière, réduction dans ]0, 10] (relevé sur Electron 45.4.1).
    if (method === 'Emulation.setDeviceMetricsOverride') {
      const { width, height, scale } = params as { width: number; height: number; scale: number }
      if (!Number.isInteger(width) || !Number.isInteger(height) || !(scale > 0 && scale <= 10)) {
        fails = true
      }
    }
    const delay = Math.floor(world.random() * (world.maxDelay + 1))
    // Réponses dans l'ordre d'envoi, comme Chromium (sonde S9).
    const previous = this.order
    let done = () => {}
    this.order = new Promise<void>((resolve) => (done = resolve))
    try {
      await new Promise<void>((resolve, reject) => {
        this.pending.add(reject)
        const settle = async () => {
          for (let i = 0; i < delay; i++) await tick()
          await previous
          while (HELD_BY_DIALOG.has(method) && this.dialogOpen && !this.destroyed) {
            await this.dialogClosed()
          }
          if (!this.pending.delete(reject)) return
          resolve()
        }
        void settle()
      })
    } finally {
      done()
    }
    if (this.destroyed || !this.attached) throw new Error('target closed while handling command')
    if (fails) throw new Error(`refused: ${method}`)
    // La page prend la commande au moment où le débogueur répond (ordre d'envoi, sonde S9).
    if (method === 'Emulation.setDeviceMetricsOverride') {
      this.truth.metrics = {
        width: params['width'] as number,
        height: params['height'] as number,
        mobile: params['mobile'] as boolean,
        scale: params['scale'] as number
      }
    } else if (method === 'Emulation.clearDeviceMetricsOverride') {
      delete this.truth.metrics
    } else if (method === 'Emulation.setTouchEmulationEnabled') {
      this.truth.touch = params['enabled'] as boolean
    } else if (method === 'Emulation.setEmulatedMedia') {
      const features = params['features'] as { value: string }[]
      this.truth.scheme = features[0]?.value ?? ''
    }
    return {}
  }
}

class FakeView {
  contents: FakeContents | undefined = new FakeContents()
  bounds: BrowserBounds = { x: 0, y: 0, width: 0, height: 0 }
  visible = false
  get webContents() {
    // Sonde S13 : après `close()`, `view.webContents` vaut `undefined`.
    return this.contents && !this.contents.destroyed ? this.contents : (undefined as never)
  }
  setBounds(bounds: BrowserBounds) {
    this.bounds = { ...bounds }
  }
  getBounds() {
    return { ...this.bounds }
  }
  setVisible(visible: boolean) {
    this.visible = visible
  }
  getVisible() {
    return this.visible
  }
  setBackgroundColor() {}
}

function fakeSession() {
  return {
    setPermissionRequestHandler: vi.fn(),
    setPermissionCheckHandler: vi.fn(),
    on: vi.fn(),
    getUserAgent: () => 'Mozilla/5.0 Chrome/156 Electron/45.4.1',
    setUserAgent: vi.fn()
  }
}

vi.mock('electron', () => ({
  app: { getPath: () => userData, on: vi.fn() },
  dialog: {},
  shell: {},
  nativeImage: {},
  WebContentsView: vi.fn(function WebContentsView() {
    return new FakeView()
  }),
  webContents: { getFocusedWebContents: () => undefined },
  session: { fromPartition: () => fakeSession() }
}))

const { BrowserManager } = await import('./browser-manager')
type Manager = InstanceType<typeof BrowserManager>

function fakeWindow() {
  const window = {
    zoom: 1,
    on: vi.fn(),
    isDestroyed: () => false,
    getContentBounds: () => ({ x: 0, y: 0, width: 1400, height: 900 }),
    contentView: { addChildView: vi.fn(), removeChildView: vi.fn() },
    webContents: { getZoomFactor: () => window.zoom, focus: vi.fn() }
  }
  return window
}

/** États émis, le dernier par conversation : ce que voit le renderer. */
function setup() {
  const emitted = new Map<string, BrowserState>()
  const manager = new BrowserManager({
    emitState: (state) => emitted.set(state.conversationId, structuredClone(state))
  })
  const window = fakeWindow()
  manager.setWindow(window as never)
  return { manager, window, emitted }
}

/** Ce que le main garde, lu pour l'essai (onglets, zone). */
interface Dialogs {
  current: unknown
  opened(params: object): void
  closed(params: object): void
}
interface InnerTab {
  id: string
  view: FakeView
  cdp: { emulation?: Truth['metrics']; touch: boolean; colorScheme?: string; dialogs: Dialogs }
}
interface InnerBrowser {
  tabs: InnerTab[]
  active?: string
  bounds?: BrowserBounds
  area: BrowserBounds
}
const inner = (manager: Manager) =>
  (manager as unknown as { browsers: Map<string, InnerBrowser> }).browsers
const engine = (manager: Manager) =>
  (manager as unknown as { devices: { settled(tab: InnerTab): Promise<void> } }).devices
/** Ce qui doit exister pour continuer l'essai. */
function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new Error(`${what} : absent`)
  return value
}
const contentsOf = (tab: InnerTab) => must(tab.view.contents, 'page')
const truthOf = (tab: InnerTab) => contentsOf(tab).truth

/** Boîte de la page ouverte ou fermée : vue par le vrai `DialogWatch` et par la page. */
function toggleDialog(tab: InnerTab) {
  const contents = contentsOf(tab)
  if (tab.cdp.dialogs.current) {
    contents.setDialog(false)
    tab.cdp.dialogs.closed({ result: true })
  } else {
    contents.setDialog(true)
    tab.cdp.dialogs.opened({ type: 'alert', message: 'x' })
  }
}

async function idle(manager: Manager) {
  for (let round = 0; round < 4; round++) {
    for (const browser of inner(manager).values()) {
      for (const tab of browser.tabs) await engine(manager).settled(tab)
    }
    for (let i = 0; i < 10; i++) await tick()
  }
}

async function withTabs(count: number, conversationId = 'c1') {
  const env = setup()
  env.manager.show(conversationId, { x: 0, y: 0, width: 600, height: 700 })
  const tabs = Array.from({ length: count }, () => env.manager.newTab(conversationId))
  await idle(env.manager)
  return { ...env, tabs: tabs as unknown as [InnerTab, InnerTab] }
}

const IPHONE_14: BrowserDeviceRequest = {
  kind: 'preset',
  id: 'iphone-14',
  landscape: false,
  colorScheme: 'dark'
}

/*
 * ---------- Revue adverse, second passage ----------
 * Essais du testeur indépendant (2026-11-28), gardés comme essais permanents, assertions intactes.
 * Adaptations, toutes dans la mise en place ou ajoutées : un tour de l'agent est ouvert là où l'essai
 * suppose qu'il tourne (R1, R6 : un `browser_resize` n'est plus pris hors d'un tour en cours) ; R1
 * attend aussi l'erreur rendue à l'outil ; R5 passe par « Réessayer » (le moteur ne reprend jamais
 * en boucle : il dit `unapplied`, l'interface redemande la pose).
 */
const { browserToolsModule } = await import('./browser-tools')
function resizeTool(manager: Manager, conversationId = 'c1') {
  const module = browserToolsModule({ driverFor: (id) => manager.driverFor(id) })
  const tools = module.tools({
    workspace: '/tmp',
    conversationId,
    ask: async () => null,
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: () => {}
  } as never)
  return (args: unknown) => {
    const tool = tools.find((t) => t.definition.name === 'browser_resize')
    if (!tool) throw new Error('browser_resize absent')
    return tool.call(args)
  }
}

describe('revue 295, second passage', () => {
  it('R1 : browser_resize qui arrive après la fin du tour (appel en retard) : aucun essai ne doit rester', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    const resize = resizeTool(manager)
    manager.beginAgentTurn('c1')
    await manager.endAgentTurn('c1')
    await expect(resize({ preset: 'tablet', color_scheme: 'light' })).rejects.toThrow(
      'after the end of your turn'
    )
    await idle(manager)
    console.log(
      'R1:',
      JSON.stringify({
        control: emitted.get('c1')?.control,
        agent: emitted.get('c1')?.agent,
        truth: truthOf(tabs[0])
      })
    )
    // Aucun tour en cours : rien ne l'effacera avant la fin du tour suivant.
    expect(emitted.get('c1')?.agent).toBeUndefined()
  })

  it('R4 : boîte fermée puis reprise refusée deux fois : l’onglet reste « bloqué », la réduction ne suit plus le panneau', async () => {
    const { manager, window, tabs, emitted } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await idle(manager)
    toggleDialog(tabs[0])
    manager.show('c1', { x: 0, y: 0, width: 500, height: 600 }) // refusé par la boîte : bloqué
    await idle(manager)
    const grace = world.grace
    world.grace = 0
    world.failRate = 1
    toggleDialog(tabs[0]) // fermée : reprise, puis reprise unique, toutes deux refusées
    await idle(manager)
    world.failRate = 0
    world.grace = grace
    // Plus de boîte, plus de refus : l'utilisateur redimensionne le panneau.
    manager.show('c1', { x: 0, y: 0, width: 400, height: 500 })
    await idle(manager)
    void window
    const want = emulationFrame(windowBounds({ x: 0, y: 0, width: 400, height: 500 }, 1), {
      width: 390,
      height: 844,
      mobile: true
    })
    console.log(
      'R4:',
      JSON.stringify({
        truthScale: truthOf(tabs[0]).metrics?.scale,
        wantScale: want.emulation.scale,
        stateScale: emitted.get('c1')?.emulation?.scale,
        view: tabs[0].view.bounds,
        wantView: want.bounds
      })
    )
    expect(truthOf(tabs[0]).metrics?.scale).toBeCloseTo(want.emulation.scale, 3)
  })

  it('R5 : refus qui dure (au-delà de la reprise unique) : le réglage n’est jamais posé, rien ne le reprend', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    const grace = world.grace
    world.grace = 0
    world.failRate = 1
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await idle(manager)
    world.failRate = 0
    world.grace = grace
    for (let i = 0; i < 50; i++) await tick()
    // Rien ne le reprend de lui-même (jamais de boucle), mais l'état le dit ; « Réessayer ».
    expect(emitted.get('c1')?.unapplied).toBe(true)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await idle(manager)
    expect(emitted.get('c1')?.unapplied).toBeUndefined()
    console.log(
      'R5:',
      JSON.stringify({
        device: (emitted.get('c1')?.device as { id?: string } | undefined)?.id,
        emulation: emitted.get('c1')?.emulation,
        truth: truthOf(tabs[0])
      })
    )
    expect(truthOf(tabs[0]).metrics?.width).toBe(390)
  })

  it('R6 : deux conversations : la fin du tour de c2 n’invalide pas un browser_resize de c1 en route', async () => {
    const { manager, tabs } = await withTabs(1)
    manager.newTab('c2')
    await idle(manager)
    manager.beginAgentTurn('c1')
    manager.beginAgentTurn('c2')
    const resize = resizeTool(manager, 'c1')
    world.maxDelay = 6
    const call = resize({ preset: 'mobile', color_scheme: 'dark' })
    await tick()
    await manager.endAgentTurn('c2')
    await call
    await idle(manager)
    world.maxDelay = 3
    expect(truthOf(tabs[0])).toMatchObject({ metrics: { width: 375 }, scheme: 'dark' })
  })
})
