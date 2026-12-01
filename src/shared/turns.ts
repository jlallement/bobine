/**
 * Les tours du fil (fiches 185, 255, 261, 320) : les éléments après chaque message envoyé à
 * l'agent (le vôtre ou une consigne de Bobine), jusqu'au suivant. Une seule borne pour le pied de
 * chaque tour et pour le diff « Ce tour » de Modifications : les deux chiffres sont toujours égaux.
 */
import type { MessageOrigin } from './children'
import type { TranscriptItem } from './transcript'
import { withSubagentWork } from './subagent'

export type TurnVisit = (
  turn: readonly TranscriptItem[],
  bounds: { sentAt: number; nextAt: number | undefined; last: boolean }
) => void

type UserItem = Extract<TranscriptItem, { kind: 'user' }>

/** Chaque tour du fil : ses éléments après le message de l'utilisateur, jusqu'au suivant. */
export function eachTurn(items: readonly TranscriptItem[], visit: TurnVisit): void {
  const starts = items.flatMap((item, i) => (item.kind === 'user' ? [i] : []))
  starts.forEach((start, k) => {
    const next = starts[k + 1]
    const sentAt = (items[start] as UserItem).at ?? 0
    const nextAt = next === undefined ? undefined : (items[next] as { at?: number }).at
    visit(items.slice(start + 1, next), { sentAt, nextAt, last: next === undefined })
  })
}

/** Le dernier tour du fil : ses éléments, l'index de son premier élément, son message. */
export interface LastTurn {
  items: readonly TranscriptItem[]
  /** Index dans le fil du premier élément du tour (après le message). */
  start: number
  /** Heure d'envoi du message ; absente pour un fil rejoué par l'agent. */
  sentAt?: number
  /** Message d'une autre conversation ou consigne de Bobine (fiche 097). */
  from?: MessageOrigin
}

/** Le dernier tour, avec la même borne que `eachTurn` ; aucun sans message envoyé. */
export function lastTurn(items: readonly TranscriptItem[]): LastTurn | undefined {
  const at = items.findLastIndex((item) => item.kind === 'user')
  if (at < 0) return undefined
  const message = items[at] as UserItem
  return {
    items: items.slice(at + 1),
    start: at + 1,
    ...(message.at ? { sentAt: message.at } : {}),
    ...(message.from ? { from: message.from } : {})
  }
}

/**
 * Commandes lancées pendant ces éléments (outils d'exécution partis, sous-agents compris) : ce
 * qu'elles ont écrit n'est pas connu de Bobine (fiche 320).
 */
export function commandsIn(items: readonly TranscriptItem[]): number {
  return withSubagentWork(items).filter(
    (item) => item.kind === 'tool' && item.toolKind === 'execute' && item.status !== 'pending'
  ).length
}
