import { useMemo, useState } from 'react'
import type { GitFileChange } from '@shared/changes'
import { appeared as appearedSince } from '@shared/git-sections'
import {
  lastCommitOf,
  rememberLastCommit,
  settleLastCommit,
  type LastCommit,
  type RepoAt
} from './last-commit'
import type { PushStep } from './PushRow'
import { IDLE } from './usePush'

/**
 * E3 (fiche 312) : les fichiers vus à l'ouverture, à chaque commit et à chaque « Défaire » (R3) ;
 * les autres sont « apparus depuis ». Troisième revue, R2 : pendant un tour de ce dossier, E1 bloque
 * le commit ; à sa fin, ce qui est listé est vu, et la première liste relue après la fin aussi (les
 * dernières écritures du tour). « Apparu depuis » reste ce qui arrive pendant la relecture, tour fini.
 */
export function useSeen(files: readonly GitFileChange[], running: boolean) {
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(files.map((f) => f.path)))
  const [turn, setTurn] = useState({ running, after: false, list: files })
  let absorb = running
  if (turn.running !== running) {
    setTurn({ running, after: !running, list: files })
    absorb = true
  } else if (turn.after && turn.list !== files) {
    setTurn({ running, after: false, list: files })
    absorb = true
  }
  const markSeen = (paths: readonly string[]) => setSeen((before) => new Set([...before, ...paths]))
  // Ajusté pendant le rendu (pas dans un effet), seulement s'il manque quelque chose.
  if (absorb && files.some((f) => !seen.has(f.path))) markSeen(files.map((f) => f.path))
  const appeared = useMemo(() => appearedSince(files, seen), [files, seen])
  return { appeared, markSeen }
}

/**
 * Le dernier commit de la vue, gardé par conversation (seconde revue C, D) et rattaché à la branche
 * et à `HEAD` (troisième revue, R1) : le dépôt ailleurs, il est oublié.
 */
export function useLastCommit(conversationId: string, repoAt: RepoAt) {
  const [lastState, setLastState] = useState<LastCommit>(() => lastCommitOf(conversationId))
  const last = settleLastCommit(lastState, repoAt)
  if (last !== lastState) {
    rememberLastCommit(conversationId, last)
    setLastState(last)
  }
  const setLast = (update: (before: LastCommit) => LastCommit) =>
    setLastState((before) => {
      const next = update(before)
      rememberLastCommit(conversationId, next)
      return next
    })
  return [last, setLast] as const
}

/** L'issue d'une poussée vaut pour la branche et le `HEAD` d'alors (R1) : une autre, elle part. */
export function useStepFollowsRepo(repoAt: RepoAt, step: PushStep, setStep: (s: PushStep) => void) {
  const key = `${repoAt.branch ?? ''}\n${repoAt.head ?? ''}`
  const [at, setAt] = useState(key)
  if (at !== key) {
    setAt(key)
    if (step.status !== 'idle' && step.status !== 'busy') setStep(IDLE)
  }
}
