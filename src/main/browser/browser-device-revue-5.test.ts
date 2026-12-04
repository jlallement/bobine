/**
 * Revue adverse, cinquième passage (fiche 295), gardée comme essai permanent : W1, un onglet de fond
 * montré hors de la fenêtre pour peindre (`paintHidden`) y reste quand un nouveau document arrive.
 * Harnais repris de `browser-device.test.ts` (Electron simulé), réduit à ce que W1 utilise.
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
  grace: 6,
  /**
   * Refus qui dure : toute commande d'émulation est refusée, sans grâce (revue du second passage,
   * R5) ; le moteur doit alors le dire (`unapplied`) au lieu de se taire.
   */
  durable: false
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
  private readonly listeners = new Map<string, ((...args: unknown[]) => void)[]>()
  on(event: string, listener: (...args: unknown[]) => void) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
    return this
  }
  /**
   * Page plantée : une boîte ouverte disparaît avec elle, sans `javascriptDialogClosed` ; taille,
   * tactile et thème restent attachés à la cible (sonde S12).
   */
  /** Évènement d'Electron sur la page (`did-navigate`, `dom-ready`…). */
  fire(event: string) {
    for (const listener of this.listeners.get(event) ?? []) listener({}, 'http://localhost/')
  }
  crash() {
    if (this.destroyed) return
    this.setDialog(false)
    for (const listener of this.listeners.get('render-process-gone') ?? []) listener({}, {})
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
      if (world.durable) fails = true
      else if (this.graceLeft > 0) this.graceLeft--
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
  /** Toutes les poses, dans l'ordre (aller-retour d'un pixel compris, `view-pose.ts`). */
  readonly poses: BrowserBounds[] = []
  /** Vue montrée ou non à chaque pose, dans le même ordre que `poses`. */
  readonly posedVisible: boolean[] = []
  setBounds(bounds: BrowserBounds) {
    this.bounds = { ...bounds }
    this.poses.push({ ...bounds })
    this.posedVisible.push(this.visible)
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
  (
    manager as unknown as {
      devices: {
        settled(tab: InnerTab): Promise<void>
        view(conversationId: string, tab: InnerTab): { unapplied?: true }
      }
    }
  ).devices
/** Ce qui doit exister pour continuer l'essai. */
function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new Error(`${what} : absent`)
  return value
}
const contentsOf = (tab: InnerTab) => must(tab.view.contents, 'page')

async function idle(manager: Manager) {
  for (let round = 0; round < 4; round++) {
    for (const browser of inner(manager).values()) {
      for (const tab of browser.tabs) await engine(manager).settled(tab)
    }
    for (let i = 0; i < 10; i++) await tick()
  }
}

/* ---------- Modèle de référence, écrit d'après la fiche (rien d'importé de ce qu'il vérifie) ---------- */

/* ---------- Tirages ---------- */

/* ---------- Vérifications ---------- */

/* ---------- Une suite d'actions ---------- */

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

/* ---------- Revue adverse, cinquième passage (fiche 295) ---------- */

describe('revue 295, cinquième passage', () => {
  it('W1 : un onglet de fond montré hors de la fenêtre pour peindre (paint-gate) y reste quand un nouveau document arrive', async () => {
    const { manager, tabs } = await withTabs(2)
    await manager.setDevice('c1', tabs[1].id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const back = tabs[0]
    expect(back.view.visible).toBe(false)
    const restore = (
      manager as unknown as { paintHidden(view: unknown): (() => void) | undefined }
    ).paintHidden(back.view)
    const revealed = back.view.getBounds()
    expect(back.view.visible).toBe(true)
    expect(revealed.x).toBe(1399)
    // L'action de l'agent sur cet onglet charge un nouveau document.
    for (const event of ['did-navigate', 'dom-ready', 'did-finish-load'])
      contentsOf(back).fire(event)
    const during = back.view.getBounds()
    restore?.()
    // Pendant l'action, l'onglet de fond ne doit pas venir couvrir la page de l'onglet actif.
    expect(during).toEqual(revealed)
  })
})

/* ---------- Fiabilité des essais (chasse 1.4) : bande blanche sous Linux ---------- */

describe('taille de même rapport prise pendant que la vue est cachée (menu d’appareils ouvert)', () => {
  it('au retour, l’aller-retour d’un pixel a lieu vue montrée : Chromium sous Linux ignore une vue cachée', async () => {
    const { manager, tabs } = await withTabs(1)
    const area = { x: 0, y: 0, width: 600, height: 700 }
    await manager.setDevice('c1', tabs[0].id, {
      kind: 'custom',
      width: 375,
      height: 812,
      mobile: true,
      colorScheme: null
    })
    await idle(manager)
    const view = tabs[0].view
    const framed = view.getBounds()
    // Menu d'appareils ouvert : la vue native est cachée ; l'utilisateur y choisit iPhone 14, de
    // même rapport (mêmes bornes de vue, échelle neuve).
    manager.hide()
    await manager.setDevice('c1', tabs[0].id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const before = view.poses.length
    manager.show('c1', area)
    const poses = view.poses.slice(before)
    const shown = view.posedVisible.slice(before)
    expect(view.getBounds()).toEqual(framed)
    // L'aller-retour d'un pixel (largeur + 1, puis les bornes) : Chromium redessine à la nouvelle
    // échelle. Posé vue cachée, il était perdu sous Linux (bande blanche, e2e browser-device-bar).
    const shake = poses.findIndex((b) => b.width === framed.width + 1)
    expect(shake).toBeGreaterThanOrEqual(0)
    expect(shown[shake]).toBe(true)
    expect(shown[shake + 1]).toBe(true)
    expect(view.visible).toBe(true)
  })
})

describe('onglet de fond : taille de même rapport prise caché (revue M3, fiche 326)', () => {
  it('à sa sélection, l’aller-retour d’un pixel a lieu vue montrée', async () => {
    const { manager, tabs } = await withTabs(2)
    const back = tabs[0]
    manager.selectTab('c1', back.id)
    await manager.setDevice('c1', back.id, {
      kind: 'custom',
      width: 375,
      height: 812,
      mobile: true,
      colorScheme: null
    })
    await idle(manager)
    const framed = back.view.getBounds()
    // L'onglet passe au fond ; un réglage de même rapport y est pris (mêmes bornes, échelle neuve).
    manager.selectTab('c1', tabs[1].id)
    expect(back.view.visible).toBe(false)
    await manager.setDevice('c1', back.id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const before = back.view.poses.length
    manager.selectTab('c1', back.id)
    const poses = back.view.poses.slice(before)
    const shown = back.view.posedVisible.slice(before)
    expect(back.view.getBounds()).toEqual(framed)
    const shake = poses.findIndex((b) => b.width === framed.width + 1)
    expect(shake).toBeGreaterThanOrEqual(0)
    expect(shown[shake]).toBe(true)
  })

  it('nouveau document dans un onglet de fond sous une taille émulée : secoué à sa sélection', async () => {
    const { manager, tabs } = await withTabs(2)
    const back = tabs[0]
    manager.selectTab('c1', back.id)
    await manager.setDevice('c1', back.id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const framed = back.view.getBounds()
    manager.selectTab('c1', tabs[1].id)
    for (const event of ['did-navigate', 'dom-ready', 'did-finish-load'])
      contentsOf(back).fire(event)
    const before = back.view.poses.length
    manager.selectTab('c1', back.id)
    const poses = back.view.poses.slice(before)
    const shown = back.view.posedVisible.slice(before)
    const shake = poses.findIndex((b) => b.width === framed.width + 1)
    expect(shake).toBeGreaterThanOrEqual(0)
    expect(shown[shake]).toBe(true)
  })
})
