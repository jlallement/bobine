import type { TranscriptItem } from '@shared/transcript'

/**
 * Dernier message de l'utilisateur, à renvoyer tel quel après une erreur (chasse 1.4, n° 12) : le
 * sien (pas celui d'une autre conversation ni une compaction), sans pièce jointe (elles ne se
 * renvoient pas d'ici).
 */
function lastRetryable(items: readonly TranscriptItem[]): string | undefined {
  const last = items.findLast((i) => i.kind === 'user')
  if (last?.kind !== 'user' || last.from || last.compaction || last.attachments?.length) return
  return last.text
}

/**
 * Dernier message de l'utilisateur, et ce que « Réessayer » d'un avis renvoie : ce message, pour un
 * avis venu après lui seulement (une erreur d'un tour d'avant n'a plus de bouton).
 */
export function threadMarks(items: readonly TranscriptItem[]): {
  lastUser: number | undefined
  retryOf: (item: TranscriptItem) => { retry?: string }
} {
  const lastUser = items.findLast((i) => i.kind === 'user')?.id
  const text = lastRetryable(items)
  const retryOf = (item: TranscriptItem) =>
    text !== undefined && item.kind === 'notice' && lastUser !== undefined && item.id > lastUser
      ? { retry: text }
      : {}
  return { lastUser, retryOf }
}
