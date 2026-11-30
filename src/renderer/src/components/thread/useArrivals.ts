import { useState } from 'react'
import type { TranscriptItem } from '@shared/transcript'

/** Un message envoyé il y a moins que cela est « arrivé sous les yeux » (fiche 311, 6). */
export const ARRIVAL_WINDOW_MS = 4000

const NONE: ReadonlySet<number> = new Set()

/** Message de l'utilisateur envoyé à l'instant d'ici (pas un réveil, une consigne de l'app, un rejeu). */
export function isFresh(item: TranscriptItem, now: number): boolean {
  return (
    item.kind === 'user' &&
    item.at !== undefined &&
    now - item.at >= 0 &&
    now - item.at < ARRIVAL_WINDOW_MS &&
    !item.from &&
    !item.compaction
  )
}

/**
 * Le fil tel qu'il est au premier rendu non vide : rien n'y bouge (`null` tant qu'il est vide), sauf
 * un message que l'on vient d'envoyer (première question d'une conversation neuve, montée avec lui).
 */
export function baselineOf(items: readonly TranscriptItem[], now: number): number | null {
  if (items.length === 0) return null
  const fresh = items.filter((item) => isFresh(item, now))
  return fresh.length
    ? Math.min(...fresh.map((item) => item.id)) - 1
    : items.reduce((max, item) => Math.max(max, item.id), 0)
}

/**
 * Ce qui se pose (fiche 311, 6), après `baseline` : un message tout juste envoyé, et le premier bloc
 * de la réponse du tour en cours (après le dernier message de l'utilisateur). Une réponse finie
 * perd la marque : son animation est jouée, rien ne bouge en la retirant, et elle ne rejoue plus.
 */
export function arrivalsOf(
  items: readonly TranscriptItem[],
  baseline: number,
  streaming: boolean,
  now: number
): ReadonlySet<number> {
  const out = new Set<number>()
  const lastUser = items.findLastIndex((item) => item.kind === 'user')
  items.forEach((item, i) => {
    if (item.id <= baseline) return
    if (item.kind === 'user' && isFresh(item, now)) out.add(item.id)
    if (item.kind === 'agent' && streaming && lastUser >= 0 && i > lastUser) {
      const firstReply = items.findIndex((other, j) => j > lastUser && other.kind === 'agent')
      if (firstReply === i) out.add(item.id)
    }
  })
  return out
}

/**
 * Ce qui arrive sous les yeux dans le fil (fiche 311, 6) : le message que l'on vient d'envoyer et le
 * premier bloc de la réponse qui commence. Jamais au chargement d'une conversation (tout ce qui est
 * là au premier rendu non vide en est exclu), ni en remontant l'historique (les éléments plus
 * anciens ont un numéro plus petit), ni pour un fil rejoué ou relu (message sans heure ou ancienne,
 * réponse hors d'un tour en cours). Rien ne touche au défilement (fiche 250) : le fil ne reçoit
 * qu'une classe, l'animation est en CSS.
 */
export function useArrivals(
  items: readonly TranscriptItem[],
  streaming: boolean,
  now: () => number = Date.now
): ReadonlySet<number> {
  const [baseline, setBaseline] = useState<number | null>(() => baselineOf(items, now()))
  if (baseline === null) {
    const first = baselineOf(items, now())
    // État ajusté pendant le rendu (motif documenté de React) : rendu de nouveau tout de suite.
    if (first !== null) setBaseline(first)
    return NONE
  }
  return arrivalsOf(items, baseline, streaming, now())
}
