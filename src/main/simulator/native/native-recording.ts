/**
 * Enregistrements vidéo du moteur natif (fiche 342, ADR-0091) : un par appareil, écrit par l'aide
 * (`recordStart` / `recordStop`). Sa fin se règle une fois : arrêt demandé, limite atteinte (dite
 * par l'aide, `recordEnded`), ou fin non voulue — aide tombée, encodeur en échec, arrêt sans
 * réponse —, où le fichier est gardé s'il se lit (MP4 fragmenté), supprimé sinon.
 */
import { stat } from 'node:fs/promises'
import { messageOf } from '@shared/errors'
import { log } from '../../log'
import type { Recording, RecordingOptions, RecordingResult } from '../driver'
import { discard, mp4Outline, outlineMs, playable } from '../recording-file'
import { HelperError, type HelperProcess } from './helper-process'
import {
  recordingOf,
  type HelperRecordEnded,
  type HelperRecording,
  type HelperReplyOk
} from './protocol'

/** Délai de `recordStart` (ouverture de l'encodeur) et de `recordStop` (fin du fichier, ≤ 5 s). */
const RECORD_START_TIMEOUT_MS = 10_000
/** L'aide attend la fin du fichier 10 s au plus (`RecordingPlan.finishSeconds`). */
const RECORD_STOP_TIMEOUT_MS = 12_000

export const RECORDING_BUSY = 'A recording is already in progress on this simulator.'

interface ActiveRecording {
  udid: string
  done: Promise<RecordingResult>
  path: string
  helper: HelperProcess
  width: number
  height: number
  /** Arrêt demandé, en cours : sa fin, que `finish` attend. */
  stopping: Promise<void> | undefined
  settled: boolean
  resolve: (result: RecordingResult) => void
  reject: (error: Error) => void
}

export class HelperRecordings {
  private readonly recordings = new Map<string, ActiveRecording>()
  /**
   * Départs en cours, réservés avant toute attente : deux départs simultanés (bouton et agent) ne
   * passent jamais tous les deux, et l'arrêt d'inactivité n'arrête pas l'aide pendant un départ.
   */
  private readonly starting = new Map<string, Promise<ActiveRecording | undefined>>()
  /**
   * Arrêts envoyés après un départ resté sans réponse : l'aide enregistre peut-être encore. Tant
   * qu'ils courent, l'appareil compte comme actif (ni nouveau départ, ni arrêt d'inactivité), et
   * l'inactivité n'est réarmée qu'à leur fin (fiche 346).
   */
  private readonly orphanStops = new Map<string, Promise<void>>()

  /** `idle(udid)` : l'enregistrement est fini, l'aide peut de nouveau s'arrêter à l'inactivité. */
  private readonly idle: (udid: string) => void

  constructor(idle: (udid: string) => void) {
    this.idle = idle
  }

  /** Un enregistrement tourne ou démarre sur cet appareil. */
  active(udid: string): boolean {
    return this.recordings.has(udid) || this.starting.has(udid) || this.orphanStops.has(udid)
  }

  /**
   * Démarre un enregistrement sur l'aide de l'appareil (`helper` la lance au besoin). L'appareil
   * est réservé avant la première attente. Un départ refusé ne supprime rien ici : l'aide retire
   * elle-même un fichier qu'elle a créé et n'a pas pu remplir, et jamais un fichier qui n'est pas
   * le sien (refus « déjà en cours », fichier déjà là).
   */
  async start(
    udid: string,
    helper: () => Promise<HelperProcess>,
    options: RecordingOptions
  ): Promise<Recording> {
    if (this.active(udid)) throw new Error(RECORDING_BUSY)
    let release: (active: ActiveRecording | undefined) => void = () => {}
    this.starting.set(
      udid,
      new Promise((done) => {
        release = done
      })
    )
    let active: ActiveRecording | undefined
    try {
      const started = await this.begin(udid, await helper(), options)
      active = started
      return { done: started.done, stop: () => void this.stop(started) }
    } finally {
      this.starting.delete(udid)
      release(active)
      // Un arrêt envoyé après un départ sans réponse réarmera l'inactivité à sa fin.
      if (!active && !this.orphanStops.has(udid)) this.idle(udid)
    }
  }

  private async begin(
    udid: string,
    helper: HelperProcess,
    options: RecordingOptions
  ): Promise<ActiveRecording> {
    let reply: HelperReplyOk
    try {
      reply = await helper.request(
        'recordStart',
        { path: options.path, maxSeconds: options.maxSeconds },
        RECORD_START_TIMEOUT_MS
      )
    } catch (error) {
      // Sans réponse (délai dépassé) : l'aide a peut-être démarré. Elle est priée d'arrêter et de
      // finir le fichier, qui reste où il est (jamais supprimé à l'aveugle).
      if (error instanceof HelperError && error.kind === 'timeout' && !helper.gone) {
        const stopping = helper
          .request('recordStop', {}, RECORD_STOP_TIMEOUT_MS)
          .then(
            () => log.warn(`Enregistrement démarré sans réponse à temps, arrêté : ${options.path}`),
            () => {}
          )
          .finally(() => {
            if (this.orphanStops.get(udid) === stopping) this.orphanStops.delete(udid)
            this.idle(udid)
          })
        this.orphanStops.set(udid, stopping)
      }
      throw error
    }
    let resolve: (result: RecordingResult) => void = () => {}
    let reject: (error: Error) => void = () => {}
    const done = new Promise<RecordingResult>((ok, ko) => {
      resolve = ok
      reject = ko
    })
    const active: ActiveRecording = {
      udid,
      done,
      path: options.path,
      helper,
      width: typeof reply.width === 'number' ? reply.width : 0,
      height: typeof reply.height === 'number' ? reply.height : 0,
      stopping: undefined,
      settled: false,
      resolve,
      reject
    }
    this.recordings.set(udid, active)
    // Aide tombée entre sa réponse et maintenant : ce qui a été écrit est examiné.
    if (helper.gone) void this.salvage(active, 'The simulator helper stopped')
    return active
  }

  /** L'aide a fini l'enregistrement d'elle-même (`recordEnded`). */
  ended(udid: string, helper: HelperProcess, ended: HelperRecordEnded): void {
    const active = this.recordings.get(udid)
    if (!active || active.helper !== helper || active.path !== ended.path) return
    // Limite atteinte : fichier fini par l'aide. Encodeur en échec : ce qui en reste.
    if (ended.reason === 'limit' && !ended.failure) this.settle(active, ended)
    else void this.salvage(active, ended.message ?? ended.failure ?? 'The video encoder stopped')
  }

  /** L'aide est sortie : l'enregistrement qu'elle portait est examiné. */
  exited(udid: string, helper: HelperProcess, reason: string): void {
    const active = this.recordings.get(udid)
    if (active?.helper === helper) void this.salvage(active, reason)
  }

  /**
   * Appareil oublié (arrêt, autre moteur, sortie de l'app) : l'enregistrement en cours est arrêté,
   * et la promesse rendue se résout quand le fichier est fini (l'aide peut alors s'arrêter).
   */
  finish(udid: string): Promise<void> | undefined {
    const active = this.recordings.get(udid)
    if (active) return this.stop(active)
    // Départ en cours : arrêté dès qu'il a démarré.
    return this.starting.get(udid)?.then((started) => (started ? this.stop(started) : undefined))
  }

  /** Arrêt demandé : l'aide finit le fichier ; une aide qui ne répond pas laisse ce qu'elle a écrit. */
  private stop(active: ActiveRecording): Promise<void> {
    if (active.settled) return Promise.resolve()
    active.stopping ??= (async () => {
      try {
        const reply = await active.helper.request('recordStop', {}, RECORD_STOP_TIMEOUT_MS)
        const recording = recordingOf(reply)
        if (!recording) throw new Error('The simulator helper returned an unreadable recording')
        if (recording.failure) await this.salvage(active, recording.failure)
        else this.settle(active, recording)
      } catch (error) {
        // Déjà fini (limite au même instant, aide tombée) : la première fin l'emporte.
        await this.salvage(active, messageOf(error))
      }
    })()
    return active.stopping
  }

  /** Fin réglée : plus en cours. `false` si elle l'était déjà. */
  private close(active: ActiveRecording): boolean {
    if (active.settled) return false
    active.settled = true
    if (this.recordings.get(active.udid) === active) this.recordings.delete(active.udid)
    this.idle(active.udid)
    return true
  }

  private settle(active: ActiveRecording, recording: HelperRecording): void {
    if (!this.close(active)) return
    active.resolve({
      path: active.path,
      ending: recording.reason === 'limit' ? 'limit' : 'stopped',
      durationMs: recording.durationMs,
      bytes: recording.bytes,
      frames: recording.frames,
      width: recording.width,
      height: recording.height
    })
  }

  /** Fin non voulue : le fichier est gardé s'il se lit, sinon supprimé et la fin rejetée. */
  private async salvage(active: ActiveRecording, reason: string): Promise<void> {
    if (!this.close(active)) return
    const outline = await mp4Outline(active.path).catch(() => undefined)
    if (outline && playable(outline)) {
      const bytes = await stat(active.path).then(
        (info) => info.size,
        () => 0
      )
      log.warn(`Enregistrement du simulateur interrompu (${reason}) ; gardé : ${active.path}`)
      active.resolve({
        path: active.path,
        ending: 'interrupted',
        durationMs: outlineMs(outline),
        bytes,
        frames: 0,
        width: active.width,
        height: active.height,
        note: reason
      })
      return
    }
    await discard(active.path)
    log.warn(`Enregistrement du simulateur perdu (${reason}) : ${active.path}`)
    active.reject(new Error(`The recording was lost: ${reason}`))
  }
}
