/**
 * Taille d'écran et thème de la page du navigateur intégré, en deux couches (fiche 295, ADR-0078) :
 * le **réglage de l'utilisateur**, par conversation (tous ses onglets, nouveaux compris), et
 * l'**essai de l'agent** (`browser_resize`), par onglet, jusqu'à la fin de son tour. Ce qui
 * s'applique est calculé ici (`appliedSettings`, pur) ; seul ce module le pose par le CDP.
 *
 * Aucun état caché : `CdpTab.emulation`, `touch` et `colorScheme` sont ce que Chromium a pris
 * (notés après sa réponse, champ par champ) ; l'état de l'interface les lit tels quels. Les poses
 * d'un onglet passent une à une dans une file, et chaque passage recalcule ce qui doit s'appliquer
 * au moment où il part : une demande arrivée pendant un passage en fait un autre, et plusieurs
 * demandes en attente n'en font qu'un (sonde S9).
 *
 * **Aucune boucle sans rendre la main**, par construction (revue du lot 1) :
 *  1. un passage ne prévient l'hôte (`changed` : mise en page, état émis) que si Chromium a
 *     vraiment pris quelque chose de neuf ; un passage refusé ou sans effet ne relance rien ;
 *  2. un passage refusé parce qu'une boîte de la page est ouverte bloque l'onglet (`blocked`) :
 *     plus aucune demande ne vient de la mise en page, la reprise vient de la fermeture de la boîte ;
 *  3. un autre refus programme **une** reprise, après un tour de la boucle d'évènements ; une
 *     reprise n'en programme jamais d'autre ;
 *  4. un passage réussi n'en demande un autre que si ce qui doit s'appliquer a changé pendant
 *     qu'il tournait (zone, couches : un évènement extérieur) ;
 *  5. tout autre passage part d'un évènement extérieur (geste, outil de l'agent, fin de tour,
 *     panneau, onglet neuf, boîte fermée, débogueur détaché) : chaque chaîne de passages est donc
 *     finie, et rend la main à la boucle d'évènements.
 *
 * Rien n'est écrit sur le disque : la mémoire dure jusqu'à la fermeture de la conversation ou de
 * l'app (fiche 295, question 4).
 */
import type {
  BrowserAgentTrial,
  BrowserBounds,
  BrowserColorScheme,
  BrowserDeviceRequest,
  BrowserEmulation,
  BrowserState
} from '@shared/browser'
import { PageDialogOpen } from './page-dialogs'
import { appliedSettings, emulationFrame, sameEmulation } from './page-view'

/** Ce que le moteur demande à un onglet : son CDP (`CdpTab`). */
export interface EmulationTarget {
  cdp: {
    emulation: BrowserEmulation | undefined
    touch: boolean
    colorScheme: BrowserColorScheme | undefined
    /** Page fermée : rien à reprendre. */
    contents?: { isDestroyed(): boolean }
    /** Posé par ce module : Chromium a pris quelque chose de neuf (voir `CdpTab.onTaken`). */
    onTaken?: (() => void) | undefined
    emulate(emulation: BrowserEmulation | undefined): Promise<void>
    setColorScheme(scheme: BrowserColorScheme | undefined): Promise<void>
  }
}

export interface DeviceEmulationHost {
  /** Zone du navigateur de la conversation (pixels de la fenêtre) ; `undefined` : il n'existe plus. */
  area(conversationId: string): BrowserBounds | undefined
  /** Ce qui est posé sur un onglet a changé : reposer les vues, émettre l'état. */
  changed(conversationId: string): void
}

/** Ce qui doit être posé sur un onglet : écran réduit pour tenir dans la zone, thème. */
export interface WantedEmulation {
  emulation?: BrowserEmulation
  colorScheme?: BrowserColorScheme
}

/** Partie de l'état de l'interface que ce module tient (voir `BrowserState`). */
export type DeviceView = Pick<
  BrowserState,
  | 'emulation'
  | 'touch'
  | 'colorScheme'
  | 'device'
  | 'agent'
  | 'control'
  | 'unapplied'
  | 'lastDevice'
>

/**
 * File des poses d'un onglet : un passage à la fois ; une demande faite pendant qu'un passage
 * attend son tour le rejoint (il recalculera tout en partant).
 */
class TabQueue {
  private tail: Promise<void> = Promise.resolve()
  private waiting: Promise<void> | undefined

  request(job: () => Promise<void>): Promise<void> {
    if (this.waiting) return this.waiting
    const run = this.tail.then(() => {
      this.waiting = undefined
      return job()
    })
    this.waiting = run
    this.tail = run.then(
      () => {},
      () => {}
    )
    return run
  }

  /** Toutes les poses demandées jusqu'ici sont passées (jamais rejetée). */
  settled(): Promise<void> {
    return this.tail
  }
}

/**
 * Essai de l'agent arrivé quand aucun de ses tours ne tourne pour la conversation (appel d'outil
 * en retard sur la fin du tour, ou tour fini pendant l'appel) : refusé, rien n'est posé. En
 * anglais : c'est pour l'agent (ADR-0014).
 */
export class AgentTurnOver extends Error {
  constructor() {
    super(
      'browser_resize arrived after the end of your turn in this conversation: nothing was changed. Screen size and theme only apply during a turn.'
    )
  }
}

/** Numéros de tour uniques dans tout le main : un numéro n'est jamais repris, même après `forget`. */
let lastTurn = 0

/** Un tour de la boucle d'évènements : une reprise ne part jamais dans la même suite de micro-tâches. */
const nextTurnOfLoop = () => new Promise<void>((resolve) => setImmediate(resolve))

export class DeviceEmulation<T extends EmulationTarget> {
  private readonly devices = new Map<string, BrowserDeviceRequest>()
  /**
   * Dernier réglage de chaque conversation, rendu quand la barre se rouvre (fiche 295 : par
   * conversation, jusqu'à sa fermeture). Seul un réglage accepté par le main y entre ; oublié avec
   * la conversation (supprimée, archivée, évincée).
   */
  private readonly lastDevices = new Map<string, BrowserDeviceRequest>()
  private readonly trials = new WeakMap<T, BrowserAgentTrial>()
  private readonly queues = new WeakMap<T, TabQueue>()
  /**
   * Tour de l'agent **en cours**, par conversation (numéroté à son début, retiré à sa fin) : un
   * essai qui ne vient pas du tour en cours est refusé.
   */
  private readonly turns = new Map<string, number>()
  /** Onglets dont une pose a échoué : tout est reposé au passage suivant. */
  private readonly dirty = new WeakSet<T>()
  /** Onglets dont la pose a été refusée par une boîte de la page : repris à sa fermeture. */
  private readonly dialogBlocked = new WeakSet<T>()
  /**
   * Onglets où ce qui doit s'appliquer n'a pas été pris et où le moteur ne réessaiera plus de
   * lui-même (refus qui dure, revue du second passage) : l'état le dit (`unapplied`), l'interface
   * propose de réessayer. Retiré au premier passage réussi.
   */
  private readonly unapplied = new WeakSet<T>()
  private readonly host: DeviceEmulationHost

  constructor(host: DeviceEmulationHost) {
    this.host = host
  }

  /** Réglage de l'utilisateur pour la conversation ; `undefined` : barre fermée. */
  device(conversationId: string): BrowserDeviceRequest | undefined {
    return this.devices.get(conversationId)
  }

  setDevice(conversationId: string, device: BrowserDeviceRequest | undefined): void {
    if (device) {
      this.devices.set(conversationId, device)
      this.lastDevices.set(conversationId, device)
    } else this.devices.delete(conversationId)
  }

  /** Conversation fermée : son réglage et son tour s'en vont avec elle. */
  forget(conversationId: string): void {
    this.devices.delete(conversationId)
    this.lastDevices.delete(conversationId)
    this.turns.delete(conversationId)
  }

  /** Numéro du tour de l'agent en cours pour la conversation ; `undefined` : aucun ne tourne. */
  turn(conversationId: string): number | undefined {
    return this.turns.get(conversationId)
  }

  /** Début d'un tour de l'agent ; sans effet si un tour tourne déjà. */
  beginTurn(conversationId: string): void {
    if (!this.turns.has(conversationId)) this.turns.set(conversationId, ++lastTurn)
  }

  /** Fin d'un tour (terminé, en erreur, annulé) : un essai encore en route est refusé. */
  endTurn(conversationId: string): void {
    this.turns.delete(conversationId)
  }

  /** Essai de l'agent sur l'onglet ; `undefined` : aucun. */
  trial(tab: T): BrowserAgentTrial | undefined {
    const trial = this.trials.get(tab)
    if (!trial || (trial.screen === undefined && trial.colorScheme === undefined)) return undefined
    return trial
  }

  setTrial(tab: T, patch: BrowserAgentTrial): void {
    this.trials.set(tab, { ...this.trials.get(tab), ...patch })
  }

  /**
   * Essai de l'agent, lié à son tour et à sa pose : s'il ne vient pas du tour en cours, il est
   * refusé (`AgentTurnOver`) et rien n'est posé ; refusé par le CDP, il est retiré (l'essai d'avant
   * revient) et l'erreur remonte à l'outil, comme en 1.2 où un refus ne changeait rien.
   * `turn` absent : appel interne, sans tour (essais).
   */
  async agentTrial(
    conversationId: string,
    tab: T,
    patch: BrowserAgentTrial,
    turn: number | undefined
  ): Promise<void> {
    if (turn !== undefined && turn !== this.turn(conversationId)) throw new AgentTurnOver()
    const before = this.trials.get(tab)
    const next = { ...before, ...patch }
    this.trials.set(tab, next)
    this.host.changed(conversationId)
    try {
      await this.sync(conversationId, tab)
    } catch (error) {
      if (this.trials.get(tab) === next) {
        if (before) this.trials.set(tab, before)
        else this.trials.delete(tab)
        this.host.changed(conversationId)
      }
      throw error
    }
  }

  /** Efface tout l'essai de l'agent sur l'onglet ; vrai s'il y avait quelque chose. */
  clearTrial(tab: T): boolean {
    const had = this.trial(tab) !== undefined
    this.trials.delete(tab)
    return had
  }

  /** Pose refusée par une boîte de la page : la mise en page n'en redemande pas. */
  blocked(tab: T): boolean {
    return this.dialogBlocked.has(tab)
  }

  /**
   * Boîte de la page fermée ou oubliée (plantage, navigation, débogueur détaché) : l'onglet n'est
   * plus bloqué, tout ce qui diffère est reposé.
   */
  dialogGone(conversationId: string, tab: T): void {
    this.dialogBlocked.delete(tab)
    void this.sync(conversationId, tab).catch(() => {})
  }

  /** Ce qui doit être posé sur l'onglet maintenant, réduit pour tenir dans `area`. */
  wanted(conversationId: string, tab: T, area: BrowserBounds): WantedEmulation {
    const applied = appliedSettings(this.devices.get(conversationId), this.trial(tab))
    return {
      ...(applied.screen ? { emulation: emulationFrame(area, applied.screen).emulation } : {}),
      ...(applied.colorScheme ? { colorScheme: applied.colorScheme } : {})
    }
  }

  /**
   * Pose sur l'onglet ce qui doit s'appliquer (rien si c'est déjà posé). Rejetée si le CDP refuse
   * (boîte de la page, onglet fermé…) ; l'état dit alors ce qui a vraiment été pris.
   */
  sync(conversationId: string, tab: T): Promise<void> {
    return this.queue(tab, conversationId).request(() => this.reconcile(conversationId, tab, false))
  }

  /** Les poses demandées pour l'onglet sont passées (jamais rejetée). */
  settled(tab: T): Promise<void> {
    return this.queues.get(tab)?.settled() ?? Promise.resolve()
  }

  /** Ce que l'état de l'interface dit de l'onglet : posé (CDP), couches, qui tient quoi. */
  view(conversationId: string, tab: T): DeviceView {
    const device = this.devices.get(conversationId)
    const agent = this.trial(tab)
    const { control } = appliedSettings(device, agent)
    const emulation = tab.cdp.emulation
    const colorScheme = tab.cdp.colorScheme
    return {
      ...(emulation ? { emulation } : {}),
      ...(tab.cdp.touch ? { touch: true as const } : {}),
      ...(colorScheme ? { colorScheme } : {}),
      ...(device ? { device: { ...device } } : {}),
      ...(!device && this.lastDevices.has(conversationId)
        ? { lastDevice: { ...(this.lastDevices.get(conversationId) as BrowserDeviceRequest) } }
        : {}),
      ...(agent ? { agent: copyTrial(agent) } : {}),
      ...(control ? { control: { ...control } } : {}),
      ...(this.unapplied.has(tab) ? { unapplied: true as const } : {})
    }
  }

  /**
   * File de l'onglet, créée au premier passage ; l'hôte est prévenu à chaque prise de Chromium
   * (et seulement alors), même au milieu d'un passage : l'état émis suit la page.
   */
  private queue(tab: T, conversationId: string): TabQueue {
    let queue = this.queues.get(tab)
    if (!queue) {
      queue = new TabQueue()
      this.queues.set(tab, queue)
      tab.cdp.onTaken = () => this.host.changed(conversationId)
    }
    return queue
  }

  /**
   * Un passage : taille et tactile, puis thème, posés indépendamment (un refus de l'un n'empêche
   * pas l'autre). Voir en tête du module pour ce qu'un passage relance, et ce qu'il ne relance pas.
   */
  private async reconcile(conversationId: string, tab: T, retry: boolean): Promise<void> {
    if (retry) await nextTurnOfLoop()
    const area = this.host.area(conversationId)
    if (!area) return
    const wanted = this.wanted(conversationId, tab, area)
    const force = this.dirty.has(tab)
    const errors: unknown[] = []
    const wantTouch = !!wanted.emulation?.mobile
    if (
      force ||
      !sameEmulation(tab.cdp.emulation, wanted.emulation) ||
      tab.cdp.touch !== wantTouch
    ) {
      await tab.cdp.emulate(wanted.emulation).catch((error: unknown) => errors.push(error))
    }
    if (force || tab.cdp.colorScheme !== wanted.colorScheme) {
      await tab.cdp.setColorScheme(wanted.colorScheme).catch((error: unknown) => errors.push(error))
    }
    if (errors.length === 0) {
      this.dirty.delete(tab)
      this.dialogBlocked.delete(tab)
      // Repris : l'état ne le dit plus (une fois, au passage qui le reprend).
      if (this.unapplied.delete(tab)) this.host.changed(conversationId)
      // La zone a changé pendant le passage (panneau masqué entre-temps : la mise en page ne le
      // redemandera pas) : un passage de plus, avec la zone d'à présent. Fini : il part d'un
      // évènement extérieur (la zone changée) et ne se relance que si elle change encore.
      const now = this.host.area(conversationId)
      const again = now && this.wanted(conversationId, tab, now).emulation
      if (now && !sameEmulation(again, wanted.emulation)) {
        void this.sync(conversationId, tab).catch(() => {})
      }
    } else {
      this.dirty.add(tab)
      const byDialog = errors.some((error) => error instanceof PageDialogOpen)
      if (byDialog) this.dialogBlocked.add(tab)
      const alive = !tab.cdp.contents?.isDestroyed()
      if (!retry && !byDialog && alive) {
        void this.queue(tab, conversationId)
          .request(() => this.reconcile(conversationId, tab, true))
          .catch(() => {})
      } else if (retry && !byDialog && alive && !this.unapplied.has(tab)) {
        // La reprise unique a échoué aussi : plus rien ne sera tenté de lui-même. L'état le dit,
        // **une** fois (au changement) : la mise en page qui suit ne relance rien de neuf, puisque
        // un nouveau refus ne change plus `unapplied` (règle 1 tenue).
        this.unapplied.add(tab)
        this.host.changed(conversationId)
      }
    }
    if (errors.length > 0) throw errors[0]
  }
}

function copyTrial(trial: BrowserAgentTrial): BrowserAgentTrial {
  const { screen, colorScheme } = trial
  return {
    ...(screen !== undefined ? { screen: screen === 'panel' ? 'panel' : { ...screen } } : {}),
    ...(colorScheme !== undefined ? { colorScheme } : {})
  }
}
