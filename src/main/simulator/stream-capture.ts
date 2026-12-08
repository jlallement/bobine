/**
 * Capture servie depuis le flux d'écran déjà ouvert (fiche 336) : `simctl io screenshot` coûte
 * ≈ 0,47 s, une image du flux BGRA d'AXe (≈ 30 images/s, même écran immobile) est déjà là.
 *
 * Une image n'est servie que si elle est **arrivée après le dernier geste**, avec une marge pour
 * la latence du flux (une image prise avant le geste peut arriver juste après) : jamais d'écran
 * périmé. Sinon, si le flux est rapide, on attend la suivante un court instant ; sinon `null`, et
 * l'appelant prend une capture ordinaire.
 */

/** Une image arrivée moins de ce délai après la fin d'un geste peut avoir été prise avant. */
export const STREAM_LATENCY_MS = 60
/** Au-delà, l'image gardée est trop vieille pour servir (flux figé, appareil qui ne dessine plus). */
export const STREAM_FRAME_MAX_AGE_MS = 1000
/** Attente au plus d'une image fraîche, seulement si le flux en donne au moins toutes les… */
export const STREAM_WAIT_MAX_MS = 300
export const FAST_STREAM_GAP_MS = 100

export interface KeptFrame {
  jpeg: Buffer
  /** Arrivée (horloge monotone). */
  at: number
}

/** Dernière image d'un flux et écart moyen entre deux images. */
export class FrameKeeper {
  latest: KeptFrame | undefined
  /** Écart moyen entre deux images (ms), lissé ; `undefined` avant la deuxième. */
  gapMs: number | undefined
  /** Le flux est fini : plus rien à attendre. */
  ended = false
  private readonly waiters = new Set<(frame: KeptFrame) => void>()

  push(jpeg: Buffer, at: number): void {
    if (this.latest) {
      const gap = at - this.latest.at
      this.gapMs = this.gapMs === undefined ? gap : this.gapMs * 0.8 + gap * 0.2
    }
    const frame = { jpeg, at }
    this.latest = frame
    for (const waiter of [...this.waiters]) waiter(frame)
  }

  /** Flux fini : les attentes en cours rendent `null`. */
  end(): void {
    this.ended = true
    for (const waiter of [...this.waiters]) waiter({ jpeg: Buffer.alloc(0), at: -Infinity })
  }

  /**
   * Image arrivée après `gestureAt + STREAM_LATENCY_MS` (et pas trop vieille), tout de suite ou
   * en l'attendant si le flux est rapide ; `null` sinon.
   */
  fresh(
    gestureAt: number,
    now: () => number,
    schedule: (run: () => void, ms: number) => unknown = (run, ms) => setTimeout(run, ms)
  ): Promise<Buffer | null> {
    const after = gestureAt + STREAM_LATENCY_MS
    const usable = (f: KeptFrame | undefined): f is KeptFrame =>
      !!f && f.at >= after && now() - f.at <= STREAM_FRAME_MAX_AGE_MS
    if (usable(this.latest)) return Promise.resolve(this.latest.jpeg)
    if (this.ended || this.gapMs === undefined || this.gapMs > FAST_STREAM_GAP_MS) {
      return Promise.resolve(null)
    }
    const waitMs = Math.min(STREAM_WAIT_MAX_MS, Math.max(0, after - now()) + 4 * this.gapMs)
    return new Promise((resolve) => {
      let done = false
      const finish = (jpeg: Buffer | null) => {
        if (done) return
        done = true
        this.waiters.delete(waiter)
        resolve(jpeg)
      }
      const waiter = (frame: KeptFrame) => {
        if (frame.at === -Infinity) finish(null)
        else if (frame.at >= after) finish(frame.jpeg)
      }
      this.waiters.add(waiter)
      schedule(() => finish(null), waitMs)
    })
  }
}
