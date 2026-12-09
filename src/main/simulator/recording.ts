/**
 * Enregistrements vidéo du simulateur, par conversation (fiche 342, ADR-0091) : un à la fois sur
 * l'appareil de la conversation, lancé par le bouton du panneau ou par l'outil `ios_record`. Le
 * moteur écrit le fichier ; ici, son nom et son dossier, la place sur le disque, l'état montré à
 * l'onglet, et la fin gardée pour tous : la dernière fin de chaque conversation reste dans l'état
 * de l'onglet jusqu'à ce qu'on la ferme (même onglet fermé entre-temps), et celle d'un
 * enregistrement de l'agent attend son `stop` s'il ne l'a pas arrêté lui-même.
 */
import { access, mkdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { messageOf } from '@shared/errors'
import type {
  SimDevice,
  SimulatorRecordingEnded,
  SimulatorRecordingFile,
  SimulatorRecordingView
} from '@shared/simulator'
import type { Recording, RecordingResult, SimulatorDriver } from './driver'
import { freeBytes, MIN_FREE_BYTES, recordingFileName } from './recording-file'

/** Durée au plus d'un enregistrement (5 min) ; l'outil de l'agent s'arrête à 60 s par défaut. */
export const MAX_RECORDING_SECONDS = 300
export const AGENT_RECORDING_SECONDS = 60

/** Refus d'un moteur qui n'enregistre pas (AXe), pour l'agent (anglais). */
export const RECORDING_NEEDS_NATIVE =
  'Video recording needs the native simulator engine (Xcode 27); the engine in use is AXe. Ask the user to choose "Automatic" or "Native" in Settings › General › iOS Simulator engine. Meanwhile, ios_filmstrip shows what happens during gestures.'

export interface SimulatorRecordingsOptions {
  /** Dossier des vidéos (créé au premier enregistrement). */
  dir: () => string
  /** L'état de la conversation a changé (compteur, dernière fin). */
  changed: (conversationId: string) => void
  now?: () => number
  free?: (dir: string) => Promise<number | undefined>
}

interface Running {
  udid: string
  view: SimulatorRecordingView
  recording: Recording
  /** Arrêt demandé par l'agent (ou par l'utilisateur pour son propre enregistrement) : sa fin
   *  revient à qui l'a demandé. Un enregistrement de l'agent arrêté par l'utilisateur ne l'est pas :
   *  l'agent reçoit la vidéo à son `stop`. */
  claimed: boolean
}

/**
 * Refus de démarrer, avec sa raison pour l'onglet (traduite là-bas) ; le message, en anglais, va à
 * l'agent. `failed` : le moteur n'a pas pu démarrer l'encodeur ou écrire le fichier.
 */
export class RecordingRefused extends Error {
  readonly reason: 'busy' | 'engine' | 'disk' | 'failed'
  constructor(reason: RecordingRefused['reason'], message: string) {
    super(message)
    this.name = 'RecordingRefused'
    this.reason = reason
  }
}

/** Issue d'un enregistrement fini que personne n'a encore réclamé (agent qui n'a pas dit `stop`). */
type Outcome = { file: SimulatorRecordingFile } | { error: string }

export class SimulatorRecordings {
  private readonly options: SimulatorRecordingsOptions
  private readonly running = new Map<string, Running>()
  /** Départs en cours (conversation → appareil), réservés avant toute attente. */
  private readonly starting = new Map<string, string>()
  /** Chemins promis à un départ en cours : deux appareils du même nom n'en ont jamais un commun. */
  private readonly reserved = new Set<string>()
  /** Dernière fin de chaque conversation, montrée par l'onglet jusqu'à `dismiss`. */
  private readonly last = new Map<string, SimulatorRecordingEnded>()
  /** Fins d'enregistrements de l'agent arrivées sans `stop` (limite, coupure), par conversation. */
  private readonly unclaimed = new Map<string, Outcome>()
  /** Fichiers écrits par Bobine : les seuls que l'onglet peut ouvrir ou montrer dans le Finder. */
  private readonly produced = new Set<string>()

  constructor(options: SimulatorRecordingsOptions) {
    this.options = options
  }

  view(conversationId: string): SimulatorRecordingView | undefined {
    return this.running.get(conversationId)?.view
  }

  /** Fin du dernier enregistrement de la conversation, tant qu'elle n'a pas été fermée. */
  lastEnded(conversationId: string): SimulatorRecordingEnded | undefined {
    return this.last.get(conversationId)
  }

  /** L'onglet a fermé le bandeau de fin. */
  dismiss(conversationId: string): void {
    if (this.last.delete(conversationId)) this.options.changed(conversationId)
  }

  /** Un enregistrement tourne ou démarre-t-il sur cet appareil (toutes conversations) ? */
  private busy(udid: string): boolean {
    return (
      [...this.running.values()].some((running) => running.udid === udid) ||
      [...this.starting.values()].includes(udid)
    )
  }

  /** Démarre un enregistrement de l'appareil de la conversation ; rejette en disant pourquoi. */
  async start(
    conversationId: string,
    device: SimDevice,
    driver: SimulatorDriver,
    by: SimulatorRecordingView['by'],
    maxSeconds: number
  ): Promise<SimulatorRecordingView> {
    if (
      this.running.has(conversationId) ||
      this.starting.has(conversationId) ||
      this.busy(device.udid)
    )
      throw new RecordingRefused('busy', 'A recording is already in progress on this simulator.')
    if (!driver.record) throw new RecordingRefused('engine', RECORDING_NEEDS_NATIVE)
    // Réservé avant la première attente : un second départ simultané est refusé ici.
    this.starting.set(conversationId, device.udid)
    let path: string | undefined
    try {
      path = await this.prepare(device)
      return await this.begin(conversationId, device, driver, by, maxSeconds, path)
    } finally {
      this.starting.delete(conversationId)
      if (path) this.reserved.delete(path)
    }
  }

  /** Dossier, place sur le disque, chemin libre (réservé). */
  private async prepare(device: SimDevice): Promise<string> {
    const dir = this.options.dir()
    await mkdir(dir, { recursive: true })
    const free = await (this.options.free ?? freeBytes)(dir)
    if (free !== undefined && free < MIN_FREE_BYTES)
      throw new RecordingRefused(
        'disk',
        `Not enough free disk space to record a video (${Math.floor(free / 1024 ** 2)} MB left in ${dir}, 1 GB needed).`
      )
    const path = await freePath(
      dir,
      device.name,
      new Date((this.options.now ?? Date.now)()),
      this.reserved
    )
    return path
  }

  private async begin(
    conversationId: string,
    device: SimDevice,
    driver: SimulatorDriver,
    by: SimulatorRecordingView['by'],
    maxSeconds: number,
    path: string
  ): Promise<SimulatorRecordingView> {
    if (!driver.record) throw new RecordingRefused('engine', RECORDING_NEEDS_NATIVE)
    const seconds = Math.min(Math.max(Math.round(maxSeconds), 1), MAX_RECORDING_SECONDS)
    let recording: Recording
    try {
      recording = await driver.record(device.udid, { path, maxSeconds: seconds })
    } catch (error) {
      if (error instanceof RecordingRefused) throw error
      throw new RecordingRefused('failed', `The recording could not start: ${messageOf(error)}`)
    }
    const view: SimulatorRecordingView = {
      startedAt: (this.options.now ?? Date.now)(),
      by,
      maxSeconds: seconds
    }
    const running: Running = { udid: device.udid, view, recording, claimed: false }
    this.running.set(conversationId, running)
    this.unclaimed.delete(conversationId)
    this.last.delete(conversationId)
    recording.done.then(
      (result) => this.ended(conversationId, running, { file: fileOf(result) }),
      (error: unknown) => this.ended(conversationId, running, { error: messageOf(error) })
    )
    this.options.changed(conversationId)
    return view
  }

  /**
   * Arrête l'enregistrement de la conversation et rend son fichier. Sans enregistrement en cours,
   * pour l'agent : le sien, fini entre-temps sans qu'il l'ait arrêté (limite, coupure, arrêt par
   * l'utilisateur) ; sinon une erreur.
   */
  async stop(
    conversationId: string,
    by: SimulatorRecordingView['by']
  ): Promise<SimulatorRecordingFile> {
    const running = this.running.get(conversationId)
    if (!running) {
      const outcome = by === 'agent' ? this.unclaimed.get(conversationId) : undefined
      if (!outcome) throw new Error('No recording in progress on this simulator.')
      this.unclaimed.delete(conversationId)
      if ('error' in outcome) throw new Error(outcome.error)
      return outcome.file
    }
    // L'utilisateur arrête l'enregistrement de l'agent : la vidéo reste due à l'agent.
    if (!(by === 'user' && running.view.by === 'agent')) running.claimed = true
    running.recording.stop()
    return fileOf(await running.recording.done)
  }

  /** L'onglet ne peut ouvrir que les vidéos écrites par Bobine. */
  owns(path: string): boolean {
    return this.produced.has(path)
  }

  private ended(conversationId: string, running: Running, outcome: Outcome): void {
    if (this.running.get(conversationId) === running) this.running.delete(conversationId)
    if ('file' in outcome) this.produced.add(outcome.file.path)
    // Fin que l'agent n'a pas demandée : son prochain `stop` la reçoit.
    if (!running.claimed && running.view.by === 'agent') this.unclaimed.set(conversationId, outcome)
    this.last.set(conversationId, { conversationId, by: running.view.by, ...outcome })
    this.options.changed(conversationId)
  }
}

function fileOf(result: RecordingResult): SimulatorRecordingFile {
  return {
    path: result.path,
    name: basename(result.path),
    ending: result.ending,
    durationMs: result.durationMs,
    bytes: result.bytes
  }
}

/** Un chemin libre dans `dir`, promis dans `reserved` : le nom daté, puis ` 2`, ` 3`… s'il est
 *  pris ou déjà promis. */
async function freePath(
  dir: string,
  device: string,
  at: Date,
  reserved: Set<string>
): Promise<string> {
  for (let n = 1; n <= 99; n++) {
    const path = join(dir, recordingFileName(device, at, n === 1 ? '' : ` ${n}`))
    if (reserved.has(path)) continue
    const taken = await access(path).then(
      () => true,
      () => false
    )
    // Revu après l'attente : un départ voisin a pu le promettre entre-temps. Promis aussitôt.
    if (!taken && !reserved.has(path)) {
      reserved.add(path)
      return path
    }
  }
  throw new Error(`No free file name for the recording in ${dir}.`)
}

/** Texte rendu à l'agent pour un fichier fini (anglais). */
export function recordingText(file: SimulatorRecordingFile): string {
  const seconds = (file.durationMs / 1000).toFixed(1)
  const size = (file.bytes / 1024 ** 2).toFixed(1)
  const how =
    file.ending === 'limit'
      ? ' It stopped at its time limit.'
      : file.ending === 'interrupted'
        ? ' It was interrupted (the simulator or its helper stopped); the file is kept up to the cut, its duration is approximate.'
        : ''
  return `Video saved: ${file.path} (${seconds} s, ${size} MB, H.264 MP4).${how}`
}
