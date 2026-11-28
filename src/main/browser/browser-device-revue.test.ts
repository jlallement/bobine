/**
 * Essais de la revue adverse du lot 1 (fiche 295), recopiés tels quels de la revue (tests A, A2,
 * B, C, D, E, F, G, H ; assertions inchangées, sauf `toBe` → `toEqual` en G, `control` étant
 * devenu un objet, et des assertions ajoutées à F qui n'en avait pas). Le reste de l'en-tête et
 * l'Électron simulé sont ceux de `browser-device.test.ts` à la date de la revue.
 *
 * Taille d'écran et thème réglés par l'utilisateur, essai de l'agent (fiche 295, ADR-0078), côté
 * main, sans Chromium : le vrai `BrowserManager` et le vrai `CdpTab`, sur des vues et un débogueur
 * simulés. Le débogueur tient la « vérité de la page » (ce que Chromium aurait pris : taille,
 * tactile, thème), répond après un nombre tiré de tours de boucle, et peut refuser une commande.
 *
 * Invariant « aucun état caché », essayé sur des suites d'actions tirées au sort (graine fixe),
 * lancées parfois sans attendre la précédente (courses) :
 *  - à tout instant, ce que dit l'état (`emulation`, `colorScheme`) est ce que la page a pris ;
 *    `device`, `agent` et `control` sont ceux du modèle de référence écrit d'après la fiche ;
 *  - au repos (files vidées, sans refus en cours), la page a pris ce que la fiche dit
 *    (essai de l'agent, sinon réglage de l'utilisateur, sinon largeur du panneau), réduit pour
 *    tenir dans la zone, et la vue native est posée sur l'écran réduit.
 * Le vrai Chromium (sonde du lot 0, e2e `browser-device`) reste l'autorité sur ce que fait le CDP.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { BrowserBounds, BrowserDeviceRequest, BrowserState } from '@shared/browser'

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

/** Ce que chaque essai règle : aléa des délais et des refus du débogueur. */
const world = {
  random: rng(1),
  failRate: 0,
  maxDelay: 3,
  views: [] as FakeView[],
  failOnce: undefined as string | undefined
}

class FakeContents {
  destroyed = false
  readonly truth: Truth = { touch: false, scheme: '' }
  private readonly pending = new Set<(error: Error) => void>()
  private url = 'about:blank'
  readonly debugger = {
    isAttached: () => true,
    attach: () => {},
    on: () => {},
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
  }

  private async command(method: string, params: Record<string, unknown>): Promise<unknown> {
    if (this.destroyed) throw new Error('Object has been destroyed')
    let fails = method.startsWith('Emulation.') && world.random() < world.failRate
    if (world.failOnce === method) {
      world.failOnce = undefined
      fails = true
    }
    // Chromium refuse des paramètres non entiers (NaN sérialisé en null).
    if (
      method === 'Emulation.setDeviceMetricsOverride' &&
      !Number.isFinite(params['width'] as number)
    )
      fails = true
    const delay = Math.floor(world.random() * (world.maxDelay + 1))
    await new Promise<void>((resolve, reject) => {
      this.pending.add(reject)
      const settle = async () => {
        for (let i = 0; i < delay; i++) await tick()
        if (!this.pending.delete(reject)) return
        resolve()
      }
      void settle()
    })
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
  constructor() {
    world.views.push(this)
  }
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

function setup() {
  world.views = []
  const states: BrowserState[] = []
  const manager = new BrowserManager({ emitState: (state) => states.push(state) })
  const window = fakeWindow()
  manager.setWindow(window as never)
  return { manager, window, states }
}

/** Ce que le main garde, lu pour l'essai (onglets, zone). */
interface InnerTab {
  id: string
  view: FakeView
  cdp: { emulation?: Truth['metrics']; colorScheme?: string }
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
  (
    manager as unknown as {
      devices: {
        sync(id: string, tab: InnerTab): Promise<void>
        settled(tab: InnerTab): Promise<void>
      }
    }
  ).devices
/** Ce qui doit exister pour continuer l'essai. */
function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new Error(`${what} : absent`)
  return value
}
const truthOf = (tab: InnerTab) => must(tab.view.contents, 'page').truth

async function idle(manager: Manager) {
  for (let round = 0; round < 3; round++) {
    for (const browser of inner(manager).values()) {
      for (const tab of browser.tabs) await engine(manager).settled(tab)
    }
    for (let i = 0; i < 10; i++) await tick()
  }
}

/* ---------- Cas nommés ---------- */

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

/* ---------- Revue adverse (fiche 295, lot 1) ---------- */
const { browserToolsModule } = await import('./browser-tools')

type Dialogs = { opened(p: object): void; closed(p: object): void }
const dialogsOf = (tab: InnerTab) => (tab as unknown as { cdp: { dialogs: Dialogs } }).cdp.dialogs

function resizeTool(manager: Manager) {
  const module = browserToolsModule({ driverFor: (id) => manager.driverFor(id) })
  const tools = module.tools({
    workspace: '/tmp',
    conversationId: 'c1',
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

describe('revue 295', () => {
  it('A : boîte de la page ouverte + zone qui change, taille posée : aucune boucle de poses', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    const cdp = tabs[0].cdp as unknown as { emulate: (e: unknown) => Promise<void> }
    const original = cdp.emulate.bind(cdp)
    let calls = 0
    let starved = true
    setImmediate(() => {
      starved = false
    })
    cdp.emulate = (e) => {
      calls++
      // Garde-fou de l'essai : sans lui, la boucle de micro-tâches ne rend jamais la main.
      if (calls === 2000) dialogsOf(tabs[0]).closed({ result: true })
      return original(e)
    }
    dialogsOf(tabs[0]).opened({ type: 'alert', message: 'x' })
    manager.show('c1', { x: 0, y: 0, width: 500, height: 600 })
    await idle(manager)
    console.log(
      `A: emulate appelé ${calls} fois ; boucle d'évènements affamée jusqu'au garde-fou : ${starved || calls >= 2000}`
    )
    expect(calls).toBeLessThan(10)
  })

  it('A2 : sans réglage de l’utilisateur (défaut 1.2) : essai de l’agent + boîte + fenêtre redimensionnée', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.emulate('c1', { width: 375, height: 812, mobile: true })
    const cdp = tabs[0].cdp as unknown as { emulate: (e: unknown) => Promise<void> }
    const original = cdp.emulate.bind(cdp)
    let calls = 0
    cdp.emulate = (e) => {
      calls++
      if (calls === 2000) dialogsOf(tabs[0]).closed({ result: true })
      return original(e)
    }
    dialogsOf(tabs[0]).opened({ type: 'alert', message: 'x' })
    manager.show('c1', { x: 0, y: 0, width: 640, height: 500 })
    await idle(manager)
    console.log(`A2: emulate appelé ${calls} fois`)
    expect(calls).toBeLessThan(10)
  })

  it('G : l’état émis (ce que voit le renderer) suit l’état calculé, essai identique au réglage', async () => {
    const { manager, tabs, states } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await manager.emulate('c1', { width: 390, height: 844, mobile: true })
    await idle(manager)
    const last = states.filter((s) => s.conversationId === 'c1').at(-1)
    expect(last?.control).toEqual(manager.state('c1')?.control)
    expect(last?.agent).toEqual(manager.state('c1')?.agent)
  })

  it('H : fin de tour pendant un browser_resize (taille + thème) : aucun essai ne survit au tour', async () => {
    const { manager, tabs } = await withTabs(1)
    // Un tour tourne : `browser_resize` n'est pris que pendant (revue du second passage).
    manager.beginAgentTurn('c1')
    const resize = resizeTool(manager)
    world.maxDelay = 6
    try {
      const call = resize({ preset: 'mobile', color_scheme: 'dark' }).catch(() => {})
      await tick()
      await manager.endAgentTurn('c1')
      await call
      await idle(manager)
    } finally {
      world.maxDelay = 3
    }
    console.log(
      'H:',
      JSON.stringify({
        control: manager.state('c1')?.control,
        agent: manager.state('c1')?.agent,
        truth: truthOf(tabs[0])
      })
    )
    expect(manager.state('c1')?.agent).toBeUndefined()
  })

  it('B : tactile refusé seul (sans boîte) : au repos, mobile annoncé sans tactile, thème jamais posé', async () => {
    const { manager, tabs } = await withTabs(1)
    world.failOnce = 'Emulation.setTouchEmulationEnabled'
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await idle(manager)
    for (let i = 0; i < 50; i++) await tick()
    const state = manager.state('c1')
    console.log(
      'B:',
      JSON.stringify({
        state: {
          emulation: state?.emulation,
          colorScheme: state?.colorScheme,
          device: state?.device,
          control: state?.control
        },
        truth: truthOf(tabs[0])
      })
    )
    expect(state?.emulation?.mobile).toBe(true)
    expect(truthOf(tabs[0]).touch).toBe(true)
    expect(truthOf(tabs[0]).scheme).toBe('dark')
  })

  it('C : browser_resize refusé (boîte ouverte) : rien ne doit s’appliquer après coup (comportement 1.2)', async () => {
    const { manager, tabs } = await withTabs(1)
    dialogsOf(tabs[0]).opened({ type: 'alert', message: 'x' })
    await expect(
      manager.emulate('c1', { width: 500, height: 500, mobile: false })
    ).rejects.toThrow()
    dialogsOf(tabs[0]).closed({ result: true })
    await idle(manager)
    console.log(
      'C:',
      JSON.stringify({
        truth: truthOf(tabs[0]),
        control: manager.state('c1')?.control,
        agent: manager.state('c1')?.agent
      })
    )
    expect(truthOf(tabs[0]).metrics).toBeUndefined()
  })

  it('D : preset « constructor » accepté par browser_resize : essai empoisonné jusqu’à la fin du tour', async () => {
    const { manager, tabs } = await withTabs(1)
    // Un tour tourne : `browser_resize` n'est pris que pendant (revue du second passage).
    manager.beginAgentTurn('c1')
    const resize = resizeTool(manager)
    const first = await resize({ preset: 'constructor' }).then(
      () => 'accepté',
      (e: unknown) => `refusé : ${String(e)}`
    )
    const agent = manager.state('c1')?.agent
    // Ensuite, une demande légitime de thème seul échoue, car chaque passage repose la taille NaN.
    const second = await resize({ color_scheme: 'dark' }).then(
      () => 'accepté',
      (e: unknown) => `refusé : ${String(e)}`
    )
    console.log('D:', JSON.stringify({ first, agent, second, truth: truthOf(tabs[0]) }))
    expect(first).toMatch(/preset/)
    expect(second).toBe('accepté')
  })

  it('E : panneau caché (hide) puis réglage : appliqué ; puis montré ailleurs : réduction juste', async () => {
    const { manager, tabs } = await withTabs(1)
    manager.hide()
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    manager.show('c1', { x: 0, y: 0, width: 300, height: 300 })
    await idle(manager)
    expect(truthOf(tabs[0]).metrics?.scale).toBeCloseTo(300 / 844, 5)
  })

  it('F : thème de l’agent seul + taille de l’utilisateur : clearEmulation (puce) ne rend pas la main', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await manager.agentColorScheme('c1', 'light')
    await manager.clearEmulation('c1')
    console.log(
      'F:',
      JSON.stringify({
        control: manager.state('c1')?.control,
        agent: manager.state('c1')?.agent,
        emulation: manager.state('c1')?.emulation
      })
    )
    // Ajouté (fiche 295, décision de la revue, point 8) : la puce efface tout l'essai de l'agent.
    expect(manager.state('c1')?.agent).toBeUndefined()
    expect(manager.state('c1')?.control).toEqual({ screen: 'user', colorScheme: 'user' })
    expect(truthOf(tabs[0]).scheme).toBe('dark')
  })
})
