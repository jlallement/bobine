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
import { AgentTurnOver } from './device-emulation'
import { browserResize } from './resize-result'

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
const truthOf = (tab: InnerTab) => contentsOf(tab).truth

/**
 * Boîte de la page ouverte ou fermée : vue par le vrai `DialogWatch` et par la page. Après un
 * débogueur détaché, la boîte reste ouverte dans la page alors que `DialogWatch` l'a oubliée
 * (relevé sur Electron 45.4.1, S22) : c'est la page qui dit si elle est ouverte.
 */
function toggleDialog(tab: InnerTab) {
  const contents = contentsOf(tab)
  if (contents.dialogOpen || tab.cdp.dialogs.current) {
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

/* ---------- Modèle de référence, écrit d'après la fiche (rien d'importé de ce qu'il vérifie) ---------- */

/** Tableau de la fiche (« Liste d'appareils »), recopié. */
const FICHE_DEVICES: Record<string, [number, number, boolean]> = {
  'iphone-se': [375, 667, true],
  'iphone-14': [390, 844, true],
  'iphone-14-pro-max': [430, 932, true],
  'pixel-7': [412, 915, true],
  'ipad-mini': [768, 1024, true],
  'ipad-pro': [1032, 1376, true],
  laptop: [1280, 800, false],
  desktop: [1920, 1080, false]
}
type Screen = { width: number; height: number; mobile: boolean }
type AgentTrial = { screen?: Screen | 'panel'; colorScheme?: 'light' | 'dark' | 'auto' }

interface Model {
  devices: Map<string, BrowserDeviceRequest>
  trials: Map<string, AgentTrial>
  /** Conversations dont un tour de l'agent tourne (fiche 295 : un essai n'est pris que pendant). */
  running: Set<string>
  /** Dernier réglage accepté de chaque conversation, rendu à la réouverture de la barre. */
  last: Map<string, BrowserDeviceRequest>
}

/** « Ce qui s'applique » (fiche, « Qui a la main ») : l'essai de l'agent, sinon le réglage. */
function expected(model: Model, conversationId: string, tabId: string) {
  const device = model.devices.get(conversationId)
  const trial = model.trials.get(tabId) ?? {}
  let userScreen: Screen | undefined
  if (device?.kind === 'custom') {
    userScreen = { width: device.width, height: device.height, mobile: device.mobile }
  } else if (device?.kind === 'preset') {
    const [w, h, mobile] = must(FICHE_DEVICES[device.id], device.id)
    userScreen = device.landscape
      ? { width: h, height: w, mobile }
      : { width: w, height: h, mobile }
  }
  let screen = userScreen
  if (trial.screen === 'panel') screen = undefined
  else if (trial.screen) screen = trial.screen
  let scheme: string | undefined = device?.colorScheme ?? undefined
  if (trial.colorScheme === 'auto') scheme = undefined
  else if (trial.colorScheme) scheme = trial.colorScheme
  const holder = (agent: boolean) => (agent ? 'agent' : device ? 'user' : undefined)
  const control: Record<string, string> = {}
  const screenHolder = holder(trial.screen !== undefined)
  const schemeHolder = holder(trial.colorScheme !== undefined)
  if (screenHolder) control['screen'] = screenHolder
  if (schemeHolder) control['colorScheme'] = schemeHolder
  const hasTrial = trial.screen !== undefined || trial.colorScheme !== undefined
  return {
    screen,
    scheme,
    control: Object.keys(control).length ? control : undefined,
    device,
    trial: hasTrial ? trial : undefined
  }
}

/* ---------- Tirages ---------- */

const CONVERSATIONS = ['c1', 'c2', 'c3']

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)] as T
}

function randomScheme(random: () => number) {
  return pick(random, ['light', 'dark', null] as const)
}

function randomDevice(random: () => number): BrowserDeviceRequest | null {
  const roll = random()
  if (roll < 0.15) return null
  if (roll < 0.3) return { kind: 'responsive', colorScheme: randomScheme(random) }
  if (roll < 0.7) {
    return {
      kind: 'preset',
      id: pick(random, Object.keys(FICHE_DEVICES)),
      landscape: random() < 0.3,
      colorScheme: randomScheme(random)
    }
  }
  return {
    kind: 'custom',
    width: 200 + Math.floor(random() * 3801),
    height: 200 + Math.floor(random() * 3801),
    mobile: random() < 0.5,
    colorScheme: randomScheme(random)
  }
}

function randomArea(random: () => number) {
  // Zones dégénérées comprises (largeur ou hauteur 0, revue 6b).
  const degenerate = random() < 0.08
  return {
    x: Math.floor(random() * 600),
    y: Math.floor(random() * 120),
    width: degenerate && random() < 0.5 ? 0 : 280 + Math.floor(random() * 1100),
    height: degenerate ? 0 : 200 + Math.floor(random() * 700)
  }
}

/* ---------- Vérifications ---------- */

function checkAlways(
  manager: Manager,
  emitted: Map<string, BrowserState>,
  model: Model,
  where: string
) {
  for (const [conversationId, browser] of inner(manager)) {
    for (const tab of browser.tabs) {
      const truth = truthOf(tab)
      // Ce que l'état annoncerait pour l'onglet est ce que la page a pris.
      expect(tab.cdp.emulation, `${where} ${tab.id} taille`).toEqual(truth.metrics)
      expect(tab.cdp.touch, `${where} ${tab.id} tactile`).toBe(truth.touch)
      expect(tab.cdp.colorScheme ?? '', `${where} ${tab.id} thème`).toBe(truth.scheme)
      if (truth.metrics) expect(truth.metrics.scale, `${where} réduction > 0`).toBeGreaterThan(0)
    }
    const active = browser.tabs.find((tab) => tab.id === browser.active)
    if (!active) continue
    // Ce que voit le renderer : le dernier état émis pour la conversation.
    const state = must(emitted.get(conversationId), `${where} état émis de ${conversationId}`)
    const want = expected(model, conversationId, active.id)
    const truth = truthOf(active)
    expect(state.activeTab, `${where} état.onglet`).toBe(active.id)
    expect(state.emulation, `${where} état.taille`).toEqual(truth.metrics)
    expect(state.touch ?? false, `${where} état.tactile`).toBe(truth.touch)
    expect(state.colorScheme ?? '', `${where} état.thème`).toBe(truth.scheme)
    expect(state.device, `${where} état.réglage`).toEqual(want.device)
    expect(state.agent, `${where} état.agent`).toEqual(want.trial)
    expect(state.control, `${where} état.qui tient quoi`).toEqual(want.control)
    expect(state.lastDevice, `${where} état.dernier réglage`).toEqual(
      want.device ? undefined : model.last.get(conversationId)
    )
    expect(state.unapplied ?? false, `${where} état.non appliqué`).toBe(
      engine(manager).view(conversationId, active).unapplied ?? false
    )
  }
}

/** La page de l'onglet a pris ce que la fiche dit (taille réduite pour tenir, tactile, thème). */
function pageSettled(browser: InnerBrowser, model: Model, conversationId: string, tab: InnerTab) {
  const want = expected(model, conversationId, tab.id)
  const truth = truthOf(tab)
  const frame = want.screen ? emulationFrame(browser.area, want.screen) : undefined
  if (frame) {
    if (!truth.metrics) return false
    const { scale, ...size } = truth.metrics
    const same = (Object.keys(size) as (keyof typeof size)[]).every(
      (key) => size[key] === (want.screen as Screen)[key]
    )
    if (!same || Math.abs(scale - frame.emulation.scale) > 0.001) return false
  } else if (truth.metrics) return false
  return truth.touch === !!want.screen?.mobile && truth.scheme === (want.scheme ?? '')
}

function checkAtRest(manager: Manager, model: Model, where: string) {
  for (const [conversationId, browser] of inner(manager)) {
    for (const tab of browser.tabs) {
      const want = expected(model, conversationId, tab.id)
      const truth = truthOf(tab)
      const frame = want.screen ? emulationFrame(browser.area, want.screen) : undefined
      if (frame) {
        expect(truth.metrics, `${where} ${tab.id} posé`).toBeDefined()
        const { scale, ...size } = must(truth.metrics, 'taille posée')
        expect(size, `${where} ${tab.id} taille posée`).toEqual(want.screen)
        // Même tolérance que le main (`sameEmulation`) : au millième près.
        expect(
          Math.abs(scale - frame.emulation.scale),
          `${where} ${tab.id} réduction`
        ).toBeLessThanOrEqual(0.001)
      } else {
        expect(truth.metrics, `${where} ${tab.id} largeur du panneau`).toBeUndefined()
      }
      expect(truth.touch, `${where} ${tab.id} tactile`).toBe(!!want.screen?.mobile)
      expect(truth.scheme, `${where} ${tab.id} thème posé`).toBe(want.scheme ?? '')
      const shown = !!browser.bounds && tab.id === browser.active
      expect(tab.view.visible, `${where} ${tab.id} visible`).toBe(shown)
      if (shown && browser.bounds) {
        expect(tab.view.bounds, `${where} ${tab.id} vue`).toEqual(
          frame ? frame.bounds : browser.bounds
        )
      }
    }
  }
}

/* ---------- Une suite d'actions ---------- */

interface Step {
  label: string
  action: () => Promise<unknown> | unknown
}

/** Essai de l'agent dans le modèle : noté quand il part, retiré s'il est refusé (revue 2). */
async function agentStep(
  model: Model,
  tab: string,
  patch: AgentTrial,
  promise: Promise<void>
): Promise<void> {
  const before = model.trials.get(tab)
  const next = { ...before, ...patch }
  model.trials.set(tab, next)
  await promise.catch((error: unknown) => {
    if (model.trials.get(tab) === next) {
      if (before) model.trials.set(tab, before)
      else model.trials.delete(tab)
    }
    throw error
  })
}

/** Une action tirée au sort ; le modèle change avec le main, quand l'action part. */
function drawStep(
  random: () => number,
  manager: Manager,
  window: ReturnType<typeof fakeWindow>,
  model: Model,
  options: { user: boolean }
): Step {
  const conversationId = pick(random, CONVERSATIONS)
  const roll = random()
  const pickTab = random()
  const browserNow = () => inner(manager).get(conversationId)
  const activeOf = () => browserNow()?.active
  const someTab = () => {
    const tabs = browserNow()?.tabs ?? []
    return tabs[Math.floor(pickTab * tabs.length)]
  }
  if (random() < 0.16) return turnOrCrashStep(random, manager, model, conversationId, someTab)
  if (roll < 0.13 && options.user) {
    const device = randomDevice(random)
    const foreign = random() < 0.1
    return {
      label: `setDevice ${conversationId} ${foreign ? 'étranger' : 'actif'} ${JSON.stringify(device)}`,
      action: async () => {
        const tabId = foreign ? 'onglet-999' : activeOf()
        if (!tabId || foreign) {
          await expect(
            manager.setDevice(conversationId, tabId ?? 'onglet-0', device)
          ).rejects.toThrow('Onglet inconnu')
          return
        }
        if (device) {
          model.devices.set(conversationId, device)
          model.last.set(conversationId, device)
        } else model.devices.delete(conversationId)
        model.trials.delete(tabId)
        await manager.setDevice(conversationId, tabId, device)
      }
    }
  }
  if (roll < 0.28) {
    const size =
      random() < 0.25
        ? undefined
        : {
            width: 200 + Math.floor(random() * 2000),
            height: 200 + Math.floor(random() * 2000),
            mobile: random() < 0.5
          }
    return {
      label: `agent.resize ${conversationId} ${JSON.stringify(size)}`,
      action: () =>
        agentTool(model, manager, conversationId, size ?? { preset: 'desktop' }, activeOf, {
          screen: size ?? 'panel'
        })
    }
  }
  if (roll < 0.37) {
    const scheme = pick(random, ['light', 'dark', undefined] as const)
    return {
      label: `agent.scheme ${conversationId} ${scheme}`,
      action: () =>
        agentTool(model, manager, conversationId, { color_scheme: scheme ?? 'auto' }, activeOf, {
          colorScheme: scheme ?? 'auto'
        })
    }
  }
  if (roll < 0.45) {
    return {
      label: `endAgentTurn (fini, en erreur ou annulé) ${conversationId}`,
      action: () => {
        for (const tab of browserNow()?.tabs ?? []) model.trials.delete(tab.id)
        model.running.delete(conversationId)
        return manager.endAgentTurn(conversationId)
      }
    }
  }
  if (roll < 0.5) {
    return {
      label: `chip ${conversationId}`,
      action: () => {
        // La puce efface tout l'essai de l'agent pour l'onglet (fiche 295, revue 8).
        const tab = activeOf()
        if (tab) model.trials.delete(tab)
        return manager.clearEmulation(conversationId)
      }
    }
  }
  if (roll < 0.58) {
    return {
      label: `newTab ${conversationId}`,
      action: () => {
        try {
          manager.newTab(conversationId)
        } catch {
          // Dix onglets au plus.
        }
      }
    }
  }
  if (roll < 0.68) {
    const close = roll >= 0.63
    return {
      label: `${close ? 'closeTab' : 'selectTab'} ${conversationId}`,
      action: () => {
        const tab = someTab()?.id
        if (!tab) return
        if (close) {
          model.trials.delete(tab)
          manager.closeTab(conversationId, tab)
        } else manager.selectTab(conversationId, tab)
      }
    }
  }
  if (roll < 0.77) {
    const area = randomArea(random)
    const zoom = random() < 0.3 ? pick(random, [0.8, 1, 1.5]) : undefined
    return {
      label: `show ${conversationId} ${JSON.stringify(area)} ×${zoom ?? '='}`,
      action: () => {
        if (zoom) window.zoom = zoom
        manager.show(conversationId, area)
      }
    }
  }
  if (roll < 0.79) return { label: 'hide', action: () => manager.hide() }
  if (roll < 0.81) {
    return {
      label: `close ${conversationId}`,
      action: () => {
        model.devices.delete(conversationId)
        model.last.delete(conversationId)
        model.running.delete(conversationId)
        for (const tab of browserNow()?.tabs ?? []) model.trials.delete(tab.id)
        manager.close(conversationId)
      }
    }
  }
  if (roll < 0.91) {
    // Boîte de la page (le vrai `DialogWatch`) : ouverte ou fermée sur un onglet.
    return {
      label: `dialog ${conversationId}`,
      action: () => {
        const tab = someTab()
        if (!tab) return
        toggleDialog(tab)
      }
    }
  }
  if (roll < 0.96) {
    const refuseAttach = random() < 0.4
    return {
      label: `detach ${conversationId}${refuseAttach ? ' (rattachement refusé une fois)' : ''}`,
      action: () => {
        const tab = someTab()
        if (!tab) return
        const contents = contentsOf(tab)
        contents.refuseAttach = refuseAttach
        contents.detach()
      }
    }
  }
  return {
    label: 'flaky',
    action: () => {
      // Sans refus → refus passagers → refus qui durent → sans refus.
      if (world.durable) world.durable = false
      else if (world.failRate > 0) {
        world.failRate = 0
        world.durable = true
      } else world.failRate = 0.3
    }
  }
}

/**
 * `browser_resize` de l'agent par le vrai outil (relève du tour, fiche 295) : hors tour, refusé
 * sans rien poser ni ouvrir ; pendant le tour, noté dans le modèle quand il part.
 */
function agentTool(
  model: Model,
  manager: Manager,
  conversationId: string,
  args: Record<string, unknown>,
  activeOf: () => string | undefined,
  patch: AgentTrial
): Promise<void> {
  const running = model.running.has(conversationId)
  const tabs = inner(manager).get(conversationId)?.tabs.length ?? 0
  const promise = browserResize(manager.driverFor(conversationId), args).then(() => {})
  if (!running) {
    return expect(promise)
      .rejects.toThrow(AgentTurnOver)
      .then(() => expect(inner(manager).get(conversationId)?.tabs.length ?? 0).toBe(tabs))
  }
  return agentStep(model, must(activeOf(), 'onglet actif'), patch, promise)
}

/** Tours de l'agent et page plantée (revue du second passage). */
function turnOrCrashStep(
  random: () => number,
  manager: Manager,
  model: Model,
  conversationId: string,
  someTab: () => InnerTab | undefined
): Step {
  const roll = random()
  if (roll < 0.55) {
    return {
      label: `beginAgentTurn ${conversationId}`,
      action: () => {
        model.running.add(conversationId)
        manager.beginAgentTurn(conversationId)
      }
    }
  }
  if (roll < 0.75) {
    // Appel d'outil en retard : relevé pendant le tour, posé après sa fin (MCP et ACP sans ordre).
    const size = { width: 300 + Math.floor(random() * 900), height: 500, mobile: random() < 0.5 }
    return {
      label: `late browser_resize ${conversationId} ${JSON.stringify(size)}`,
      action: async () => {
        model.running.add(conversationId)
        manager.beginAgentTurn(conversationId)
        const turn = manager.agentTurn(conversationId)
        expect(turn).toBeTypeOf('number')
        for (const tab of inner(manager).get(conversationId)?.tabs ?? [])
          model.trials.delete(tab.id)
        model.running.delete(conversationId)
        const ended = manager.endAgentTurn(conversationId)
        const tabs = inner(manager).get(conversationId)?.tabs.length ?? 0
        await expect(manager.emulate(conversationId, size, turn)).rejects.toThrow(AgentTurnOver)
        await expect(manager.agentColorScheme(conversationId, 'dark', turn)).rejects.toThrow(
          AgentTurnOver
        )
        expect(inner(manager).get(conversationId)?.tabs.length ?? 0).toBe(tabs)
        await ended
      }
    }
  }
  return {
    label: `crash ${conversationId}`,
    action: () => {
      const tab = someTab()
      if (tab) contentsOf(tab).crash()
    }
  }
}

async function runSequence(seed: number, steps: number, options: { user: boolean }) {
  world.random = rng(seed * 7919 + 13)
  world.failRate = 0
  world.durable = false
  const random = rng(seed)
  const { manager, window, emitted } = setup()
  const model: Model = {
    devices: new Map(),
    trials: new Map(),
    running: new Set(),
    last: new Map()
  }
  const pending: Promise<unknown>[] = []
  const log: string[] = []

  for (let step = 0; step < steps; step++) {
    const { label, action } = drawStep(random, manager, window, model, options)
    log.push(label)
    const where = `graine ${seed}, pas ${step} (${label})\n  ${log.slice(-6).join('\n  ')}\n`
    const promise = Promise.resolve()
      .then(action)
      .catch((error: unknown) => {
        // Refus du débogueur ou de la boîte, onglet fermé : l'outil ou l'interface le dirait.
        const known =
          /refused|target closed|has been destroyed|not attached|already attached|dialog|after the end of your turn/
        if (!known.test(String(error))) throw error
      })
    // Attendue parfois ; une pose tenue par une boîte restée ouverte dans la page après un
    // débogueur détaché (S22) n'aboutit qu'à sa fermeture : elle rejoint les actions en cours.
    if (random() < 0.5) {
      let done = false
      void promise.then(() => (done = true))
      for (let i = 0; i < 60 && !done; i++) await tick()
      if (!done) pending.push(promise)
    } else pending.push(promise)
    // Relevé entre deux tours de boucle (jamais au milieu d'une suite de micro-tâches) : c'est
    // quand le renderer reçoit un état.
    for (let i = 1 + Math.floor(random() * 3); i > 0; i--) await tick()
    checkAlways(manager, emitted, model, where)
  }
  // Au repos : plus de refus, les boîtes fermées (comme l'utilisateur) ; aucune passe forcée.
  // Toutes les actions aboutissent alors (une commande tenue par une boîte est prise à sa fermeture).
  world.failRate = 0
  world.durable = false
  for (const browser of inner(manager).values()) {
    for (const tab of browser.tabs) {
      if (tab.cdp.dialogs.current || contentsOf(tab).dialogOpen) toggleDialog(tab)
    }
  }
  await Promise.all(pending)
  await idle(manager)
  const where = `graine ${seed}, au repos\n  ${log.slice(-8).join('\n  ')}\n`
  // Jamais un réglage non posé sans que rien le dise (revue du second passage, R5) : une page qui
  // n'a pas pris ce que la fiche dit est annoncée « non appliqué » ; l'utilisateur « Réessaie »
  // (le même réglage, pour l'onglet qu'il regarde : son essai de l'agent s'efface, comme tout geste).
  for (const [conversationId, browser] of inner(manager)) {
    for (const tab of [...browser.tabs]) {
      const unapplied = engine(manager).view(conversationId, tab).unapplied === true
      if (!pageSettled(browser, model, conversationId, tab)) {
        expect(unapplied, `${where} ${tab.id} pas posé et pas annoncé`).toBe(true)
      }
      if (!unapplied) continue
      manager.selectTab(conversationId, tab.id)
      model.trials.delete(tab.id)
      await manager.setDevice(conversationId, tab.id, model.devices.get(conversationId) ?? null)
    }
  }
  await idle(manager)
  checkAlways(manager, emitted, model, where)
  checkAtRest(manager, model, where)
  return manager
}

describe('aucun état caché : suites d’actions tirées au sort (fiche 295)', () => {
  it('utilisateur, agent, fin de tour, puce, onglets, conversations, panneau, boîtes, débogueur, refus : 250 graines', async () => {
    for (let seed = 1; seed <= 250; seed++) await runSequence(seed, 45, { user: true })
  }, 120_000)

  it('sans réglage de l’utilisateur : le comportement d’avant (essai de l’agent, puis rien)', async () => {
    for (let seed = 1001; seed <= 1100; seed++) {
      const manager = await runSequence(seed, 30, { user: false })
      for (const [id, browser] of inner(manager)) {
        await manager.endAgentTurn(id)
        await idle(manager)
        for (const tab of browser.tabs) {
          expect(truthOf(tab)).toEqual({ touch: false, scheme: '' })
        }
        expect(manager.state(id)?.device).toBeUndefined()
        expect(manager.state(id)?.control).toBeUndefined()
      }
    }
  }, 120_000)
})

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
const USER = { screen: 'user', colorScheme: 'user' }
const IPHONE_TRUTH = {
  metrics: { width: 390, height: 844, mobile: true, scale: 700 / 844 },
  touch: true,
  scheme: 'dark'
}

describe('pose de la vue, même rapport (revue du troisième passage, S24)', () => {
  it('taille neuve aux mêmes bornes : aller-retour d’un pixel ; rien au repos ni pour un thème', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const view = tabs[0].view
    const before = view.getBounds()
    view.poses.length = 0
    await manager.setDevice('c1', tabs[0].id, {
      kind: 'custom',
      width: 375,
      height: 812,
      mobile: true,
      colorScheme: null
    })
    await idle(manager)
    expect(view.getBounds()).toEqual(before)
    expect(view.poses).toContainEqual({ ...before, width: before.width + 1 })
    view.poses.length = 0
    // Thème seul, zone redemandée telle quelle : aucune secousse.
    await manager.setDevice('c1', tabs[0].id, {
      kind: 'custom',
      width: 375,
      height: 812,
      mobile: true,
      colorScheme: 'dark'
    })
    manager.show('c1', { x: 0, y: 0, width: 600, height: 700 })
    await idle(manager)
    expect(view.poses.every((b) => b.width === before.width)).toBe(true)
  })

  it('onglet peint hors de la fenêtre, nouveau document : secoué là où il est, puis vraiment reposé à son retour', async () => {
    const { manager, tabs } = await withTabs(2)
    await manager.setDevice('c1', tabs[1].id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const back = tabs[0]
    const saved = back.view.getBounds()
    const restore = (
      manager as unknown as { paintHidden(view: unknown): (() => void) | undefined }
    ).paintHidden(back.view)
    const outside = back.view.getBounds()
    back.view.poses.length = 0
    contentsOf(back).fire('did-navigate')
    expect(back.view.poses).toEqual([{ ...outside, width: outside.width + 1 }, outside])
    restore?.()
    // Retour : des bornes différentes de celles du dehors, donc un vrai redimensionnement.
    expect(back.view.getBounds()).toEqual(saved)
    expect(back.view.poses).toContainEqual(saved)
  })

  it('panneau caché : retour de la peinture hors fenêtre noté ; un document suivant secoue la vue à sa place', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    manager.hide()
    const view = tabs[0].view
    const saved = view.getBounds()
    const restore = (
      manager as unknown as { paintHidden(view: unknown): (() => void) | undefined }
    ).paintHidden(view)
    restore?.()
    view.poses.length = 0
    view.posedVisible.length = 0
    // Vue cachée : un aller-retour y serait perdu sous Linux (revue M3, fiche 326) ; il est fait à
    // la pose suivante, vue montrée, à sa place.
    contentsOf(tabs[0]).fire('did-navigate')
    expect(view.poses).toEqual([])
    manager.show('c1', { x: 0, y: 0, width: 600, height: 700 })
    expect(view.poses).toEqual([{ ...saved, width: saved.width + 1 }, saved])
    expect(view.posedVisible).toEqual([true, true])
  })

  it('onglet neuf, panneau caché : sa première pose est notée (un document arrivé secoue là où il est)', async () => {
    const env = setup()
    env.manager.newTab('c1')
    const tab = must(inner(env.manager).get('c1')?.tabs[0], 'onglet')
    await env.manager.setDevice('c1', tab.id, { ...IPHONE_14, colorScheme: null })
    await idle(env.manager)
    const first = tab.view.poses[0] as BrowserBounds
    tab.view.poses.length = 0
    tab.view.posedVisible.length = 0
    // Cachée : rien n'est posé (un aller-retour y serait perdu sous Linux, revue M3, fiche 326).
    // Montrée, la vue est posée dans le cadre de l'appareil, d'une autre taille que sa première
    // pose : un vrai redimensionnement, vue montrée, que Chromium redessine.
    contentsOf(tab).fire('did-navigate')
    expect(tab.view.poses).toEqual([])
    env.manager.show('c1', { x: 0, y: 0, width: 600, height: 700 })
    const last = tab.view.poses.at(-1) as BrowserBounds
    expect([last.width, last.height]).not.toEqual([first.width, first.height])
    expect(tab.view.posedVisible.every(Boolean)).toBe(true)
  })

  it('type d’écran seul, mêmes taille et bornes : aller-retour (revue du quatrième passage, étape 1)', async () => {
    const { manager, tabs } = await withTabs(1)
    const custom = (mobile: boolean) =>
      ({ kind: 'custom', width: 375, height: 812, mobile, colorScheme: null }) as const
    await manager.setDevice('c1', tabs[0].id, custom(true))
    await idle(manager)
    const view = tabs[0].view
    const before = view.getBounds()
    view.poses.length = 0
    await manager.setDevice('c1', tabs[0].id, custom(false))
    await idle(manager)
    expect(view.poses).toContainEqual({ ...before, width: before.width + 1 })
  })

  it('nouveau document sous une taille émulée (autre site, rechargement) : aller-retour ; sans taille : rien', async () => {
    const { manager, tabs } = await withTabs(1)
    const view = tabs[0].view
    const contents = contentsOf(tabs[0])
    view.poses.length = 0
    contents.fire('did-navigate')
    expect(view.poses).toEqual([])
    await manager.setDevice('c1', tabs[0].id, { ...IPHONE_14, colorScheme: null })
    await idle(manager)
    const posed = view.getBounds()
    view.poses.length = 0
    for (const event of ['did-navigate', 'dom-ready', 'did-finish-load']) contents.fire(event)
    expect(view.poses).toEqual([
      { ...posed, width: posed.width + 1 },
      posed,
      { ...posed, width: posed.width + 1 },
      posed,
      { ...posed, width: posed.width + 1 },
      posed
    ])
  })
})

describe('deux couches (fiche 295)', () => {
  it('le réglage vaut pour tous les onglets, et pour un onglet ouvert ensuite', async () => {
    const { manager, tabs, emitted } = await withTabs(2)
    await manager.setDevice('c1', tabs[1].id, IPHONE_14)
    for (const tab of tabs) expect(truthOf(tab)).toEqual(IPHONE_TRUTH)
    const later = manager.newTab('c1') as unknown as InnerTab
    await idle(manager)
    expect(truthOf(later).metrics?.width).toBe(390)
    expect(emitted.get('c1')).toMatchObject({
      device: IPHONE_14,
      control: USER,
      colorScheme: 'dark',
      touch: true
    })
  })

  it('`browser_tabs new` : le réglage est posé avant que l’onglet soit rendu à l’agent', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    world.maxDelay = 6
    try {
      const id = await manager.driverFor('c1').newTab()
      const created = must(
        inner(manager)
          .get('c1')
          ?.tabs.find((tab) => tab.id === id),
        'onglet neuf'
      )
      // Rien attendu de plus : à son retour, la page a déjà pris le réglage.
      expect(truthOf(created)).toEqual(IPHONE_TRUTH)
    } finally {
      world.maxDelay = 3
    }
  })

  it('l’agent essaie pendant son tour, sur plusieurs onglets ; la fin du tour rend le réglage exact', async () => {
    const { manager, tabs, emitted } = await withTabs(2)
    await manager.setDevice('c1', tabs[1].id, IPHONE_14)
    manager.selectTab('c1', tabs[0].id)
    await manager.emulate('c1', { width: 768, height: 1024, mobile: true })
    manager.selectTab('c1', tabs[1].id)
    await manager.emulate('c1', undefined)
    await manager.agentColorScheme('c1', undefined)
    expect(truthOf(tabs[0]).metrics).toMatchObject({ width: 768, height: 1024 })
    // `desktop` et `auto` de l'agent passent devant le réglage : largeur du panneau, thème du système.
    expect(truthOf(tabs[1])).toEqual({ touch: false, scheme: '' })
    expect(emitted.get('c1')).toMatchObject({
      control: { screen: 'agent', colorScheme: 'agent' },
      agent: { screen: 'panel', colorScheme: 'auto' },
      device: IPHONE_14
    })
    await manager.endAgentTurn('c1')
    for (const tab of tabs) expect(truthOf(tab)).toEqual(IPHONE_TRUTH)
    expect(emitted.get('c1')?.agent).toBeUndefined()
    expect(emitted.get('c1')?.control).toEqual(USER)
  })

  it('le thème seul de l’agent laisse la taille de l’utilisateur ; l’agent ne tient que le thème', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await manager.agentColorScheme('c1', 'light')
    expect(truthOf(tabs[0])).toMatchObject({ metrics: { width: 390 }, scheme: 'light' })
    expect(emitted.get('c1')?.control).toEqual({ screen: 'user', colorScheme: 'agent' })
  })

  it('« Reprendre la main » : le réglage de l’utilisateur efface l’essai de l’onglet regardé, tout de suite', async () => {
    const { manager, tabs, emitted } = await withTabs(2)
    await manager.setDevice('c1', tabs[1].id, IPHONE_14)
    manager.selectTab('c1', tabs[0].id)
    await manager.emulate('c1', { width: 1024, height: 768, mobile: false })
    manager.selectTab('c1', tabs[1].id)
    await manager.emulate('c1', { width: 1024, height: 768, mobile: false })
    await manager.setDevice('c1', tabs[1].id, IPHONE_14)
    expect(truthOf(tabs[1]).metrics?.width).toBe(390)
    expect(emitted.get('c1')?.control).toEqual(USER)
    // L'autre onglet garde l'essai de l'agent jusqu'à la fin de son tour.
    expect(truthOf(tabs[0]).metrics?.width).toBe(1024)
  })

  it('la puce efface tout l’essai de l’agent, taille et thème : le réglage revient en entier', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await manager.emulate('c1', { width: 1024, height: 768, mobile: false })
    await manager.agentColorScheme('c1', 'light')
    await manager.clearEmulation('c1')
    expect(truthOf(tabs[0])).toEqual(IPHONE_TRUTH)
    expect(emitted.get('c1')?.agent).toBeUndefined()
    expect(emitted.get('c1')?.control).toEqual(USER)
  })

  it('la puce sans réglage : la largeur du panneau et le thème du système (thème forcé effacé aussi)', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.emulate('c1', { width: 1024, height: 768, mobile: false })
    await manager.agentColorScheme('c1', 'dark')
    await manager.clearEmulation('c1')
    expect(truthOf(tabs[0])).toEqual({ touch: false, scheme: '' })
  })

  it('barre fermée : largeur du panneau et thème Auto ; refermée pendant le tour, l’essai s’efface', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    await manager.emulate('c1', { width: 1024, height: 768, mobile: false })
    await manager.setDevice('c1', tabs[0].id, null)
    expect(truthOf(tabs[0])).toEqual({ touch: false, scheme: '' })
    expect(emitted.get('c1')?.device).toBeUndefined()
    expect(emitted.get('c1')?.control).toBeUndefined()
  })

  it('par conversation : l’autre conversation, une branche, une conversation fermée n’ont rien', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    const other = manager.newTab('c2') as unknown as InnerTab
    await idle(manager)
    expect(truthOf(other)).toEqual({ touch: false, scheme: '' })
    // Branche (fiche 094) : elle reprend la page, pas le réglage.
    await contentsOf(tabs[0]).loadURL('http://localhost:5173/')
    manager.inherit('c3', 'c1')
    await vi.waitFor(() => expect(inner(manager).get('c3')?.tabs.length).toBe(1))
    await idle(manager)
    expect(truthOf(must(inner(manager).get('c3')?.tabs[0], 'onglet de la branche'))).toEqual({
      touch: false,
      scheme: ''
    })
    expect(manager.state('c3')?.device).toBeUndefined()
    // Conversation fermée puis rouverte : rien n'en reste.
    manager.close('c1')
    const again = manager.newTab('c1') as unknown as InnerTab
    await idle(manager)
    expect(truthOf(again)).toEqual({ touch: false, scheme: '' })
    expect(manager.state('c1')?.device).toBeUndefined()
  })

  it('refus : onglet d’une autre conversation, onglet fermé, conversation sans onglet', async () => {
    const { manager, tabs } = await withTabs(1)
    const foreign = manager.newTab('c2') as unknown as InnerTab
    await expect(manager.setDevice('c1', foreign.id, IPHONE_14)).rejects.toThrow('Onglet inconnu')
    manager.closeTab('c1', tabs[0].id)
    await expect(manager.setDevice('c1', tabs[0].id, IPHONE_14)).rejects.toThrow('Onglet inconnu')
    manager.show('c9', { x: 0, y: 0, width: 600, height: 700 })
    await expect(manager.setDevice('c9', 'onglet-1', IPHONE_14)).rejects.toThrow('Onglet inconnu')
    expect(manager.state('c2')?.device).toBeUndefined()
  })

  it('panneau redimensionné, interface zoomée : la réduction suit, jamais au-delà de 100 %', async () => {
    const { manager, window, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, {
      kind: 'preset',
      id: 'ipad-pro',
      landscape: false,
      colorScheme: null
    })
    expect(truthOf(tabs[0]).metrics?.scale).toBeCloseTo(Math.min(600 / 1032, 700 / 1376), 5)
    window.zoom = 1.5
    manager.show('c1', { x: 10, y: 20, width: 1200, height: 1000 })
    await idle(manager)
    const area = windowBounds({ x: 10, y: 20, width: 1200, height: 1000 }, 1.5)
    const frame = emulationFrame(area, { width: 1032, height: 1376, mobile: true })
    expect(truthOf(tabs[0]).metrics?.scale).toBeCloseTo(frame.emulation.scale, 5)
    expect(tabs[0].view.bounds).toEqual(frame.bounds)
    manager.show('c1', { x: 0, y: 0, width: 3000, height: 3000 })
    await idle(manager)
    expect(truthOf(tabs[0]).metrics?.scale).toBe(1)
  })

  it('zone de largeur ou de hauteur 0 : réduction toujours positive, posée et annoncée (revue 6b)', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    manager.show('c1', { x: 0, y: 0, width: 0, height: 0 })
    await idle(manager)
    const scale = must(truthOf(tabs[0]).metrics, 'taille posée').scale
    expect(scale).toBeGreaterThan(0)
    expect(manager.state('c1')?.emulation?.scale).toBe(scale)
  })

  it('onglet fermé pendant une pose : aucune promesse pendante, l’état ne ment pas', async () => {
    const { manager, tabs } = await withTabs(2)
    world.maxDelay = 6
    try {
      const setting = manager.setDevice('c1', tabs[1].id, IPHONE_14)
      manager.closeTab('c1', tabs[0].id)
      await setting
      await idle(manager)
      expect(truthOf(tabs[1]).metrics?.width).toBe(390)
      expect(manager.state('c1')?.emulation?.width).toBe(390)
    } finally {
      world.maxDelay = 3
    }
  })

  it('refus du CDP qui dure : l’état dit ce qui a été pris ; une action suivante repose tout', async () => {
    const { manager, tabs } = await withTabs(1)
    world.failRate = 1
    world.grace = 0
    try {
      await manager.setDevice('c1', tabs[0].id, IPHONE_14)
      await idle(manager)
      expect(truthOf(tabs[0]).metrics).toBeUndefined()
      expect(manager.state('c1')?.emulation).toBeUndefined()
      expect(manager.state('c1')?.device).toEqual(IPHONE_14)
      await expect(
        manager.emulate('c1', { width: 500, height: 500, mobile: false })
      ).rejects.toThrow('refused')
      expect(manager.state('c1')?.emulation).toBeUndefined()
      expect(manager.state('c1')?.agent).toBeUndefined()
    } finally {
      world.failRate = 0
      world.grace = 6
    }
    await manager.endAgentTurn('c1')
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    expect(truthOf(tabs[0])).toEqual(IPHONE_TRUTH)
  })

  it('boîte de la page ouverte : la pose est refusée, l’état ne ment pas, reprise à la fermeture', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    toggleDialog(tabs[0])
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    expect(truthOf(tabs[0]).metrics).toBeUndefined()
    expect(emitted.get('c1')).toMatchObject({ device: IPHONE_14, control: USER })
    expect(emitted.get('c1')?.emulation).toBeUndefined()
    toggleDialog(tabs[0])
    await idle(manager)
    expect(truthOf(tabs[0])).toEqual(IPHONE_TRUTH)
    expect(emitted.get('c1')?.emulation?.width).toBe(390)
  })

  it('débogueur détaché : l’état le dit tout de suite, puis tout est reposé (revue 6a)', async () => {
    const { manager, tabs, emitted } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    const contents = contentsOf(tabs[0])
    contents.refuseAttach = true
    contents.detach()
    expect(emitted.get('c1')?.emulation).toBeUndefined()
    expect(emitted.get('c1')?.touch).toBeUndefined()
    await idle(manager)
    // Rattachement refusé une fois, puis la reprise rattache et repose tout.
    expect(truthOf(tabs[0])).toEqual(IPHONE_TRUTH)
    expect(emitted.get('c1')).toMatchObject({ emulation: { width: 390 }, touch: true })
  })

  it('essai venu d’un tour fini : refusé, rien de posé, aucun onglet ouvert pour lui (revue 3)', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    manager.beginAgentTurn('c1')
    const turn = manager.agentTurn('c1')
    await manager.endAgentTurn('c1')
    await expect(
      manager.emulate('c1', { width: 500, height: 500, mobile: false }, turn)
    ).rejects.toThrow(AgentTurnOver)
    await expect(manager.agentColorScheme('c1', 'light', turn)).rejects.toThrow(AgentTurnOver)
    expect(truthOf(tabs[0])).toEqual(IPHONE_TRUTH)
    expect(manager.state('c1')?.agent).toBeUndefined()
    // Conversation sans onglet : l'essai d'un tour fini n'en ouvre pas.
    manager.beginAgentTurn('c2')
    const later = manager.agentTurn('c2')
    await manager.endAgentTurn('c2')
    await expect(
      manager.emulate('c2', { width: 500, height: 500, mobile: false }, later)
    ).rejects.toThrow(AgentTurnOver)
    expect(inner(manager).get('c2')?.tabs.length ?? 0).toBe(0)
    // Le tour en cours, lui, est pris.
    manager.beginAgentTurn('c1')
    await manager.agentColorScheme('c1', 'light', manager.agentTurn('c1'))
    expect(truthOf(tabs[0]).scheme).toBe('light')
  })

  it('boîte de la page ouverte, panneau redimensionné plusieurs fois : aucune pose redemandée', async () => {
    const { manager, tabs } = await withTabs(1)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    const cdp = tabs[0].cdp as unknown as { emulate: (e: unknown) => Promise<void> }
    const original = cdp.emulate.bind(cdp)
    let calls = 0
    cdp.emulate = (e) => {
      calls++
      return original(e)
    }
    toggleDialog(tabs[0])
    for (const width of [500, 520, 540, 560, 580]) {
      manager.show('c1', { x: 0, y: 0, width, height: 600 })
      await idle(manager)
    }
    // Un passage, refusé ; la mise en page n'en redemande plus tant que la boîte est là.
    expect(calls).toBe(1)
    toggleDialog(tabs[0])
    await idle(manager)
    expect(truthOf(tabs[0]).metrics?.scale).toBeCloseTo(Math.min(1, 580 / 390, 600 / 844), 5)
  })

  it('fin de tour (terminé, en erreur, annulé) : jamais rejetée, même si le CDP refuse', async () => {
    const { manager, tabs } = await withTabs(2)
    await manager.emulate('c1', { width: 500, height: 500, mobile: true })
    toggleDialog(tabs[1])
    world.failRate = 1
    world.grace = 0
    try {
      await expect(manager.endAgentTurn('c1')).resolves.toBeUndefined()
    } finally {
      world.failRate = 0
      world.grace = 6
      toggleDialog(tabs[1])
    }
    expect(manager.state('c1')?.agent).toBeUndefined()
  })

  it('l’agent apprend que le réglage de l’utilisateur reviendra, rien d’autre', async () => {
    const { manager, tabs } = await withTabs(1)
    const driver = manager.driverFor('c1')
    expect(driver.userDevice?.()).toBe(false)
    await manager.setDevice('c1', tabs[0].id, IPHONE_14)
    expect(driver.userDevice?.()).toBe(true)
  })
})
