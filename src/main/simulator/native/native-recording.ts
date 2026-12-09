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
const RECORD_STOP_TIMEOUT_MS = 12_000

export const RECORDING_BUSY = 'A recording is already in progress on this simulator.'

interface ActiveRecording {
  udid: string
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

  /** `idle(udid)` : l'enregistrement est fini, l'aide peut de nouveau s'arrêter à l'inactivité. */
  private readonly idle: (udid: string) => void

  constructor(idle: (udid: string) => void) {
    this.idle = idle
  }

  active(udid: string): boolean {
    return this.recordings.has(udid)
  }

  /** Démarre un enregistrement sur l'aide de l'appareil (déjà lancée). */
  async start(udid: string, helper: HelperProcess, options: RecordingOptions): Promise<Recording> {
    if (this.recordings.has(udid)) throw new Error(RECORDING_BUSY)
    let reply: HelperReplyOk
    try {
      reply = await helper.request(
        'recordStart',
        { path: options.path, maxSeconds: options.maxSeconds },
        RECORD_START_TIMEOUT_MS
      )
    } catch (error) {
      // Encodeur refusé, aide tombée : un fichier vide a pu être créé (le chemin est neuf). Jamais
      // pour une requête refusée (`bad-request` : fichier déjà là, qui n'est pas à nous).
      if (!(error instanceof HelperError && error.code === 'bad-request'))
        await discard(options.path)
      throw error
    }
    if (this.recordings.has(udid)) throw new Error(RECORDING_BUSY)
    let resolve: (result: RecordingResult) => void = () => {}
    let reject: (error: Error) => void = () => {}
    const done = new Promise<RecordingResult>((ok, ko) => {
      resolve = ok
      reject = ko
    })
    const active: ActiveRecording = {
      udid,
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
    return { done, stop: () => void this.stop(active) }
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
    return active ? this.stop(active) : undefined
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
