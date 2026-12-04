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
 * le commit ; ce qui est listé pendant le tour et à sa fin est vu. Quatrième revue, R7 : après la
 * fin, seule la liste lue *pour* la fin du tour de la conversation (`turnEndRead`, un jeton, pas
 * une durée) est vue, avec les dernières écritures du tour ; toute autre lecture (« Actualiser »,
 * plus tard) ne marque rien : un fichier écrit après le tour est « apparu depuis ». Cinquième
 * revue, R9 : un fichier déjà « apparu » quand le tour commence le reste (`held`), pendant le tour
 * et à sa fin, jusqu'au commit ou jusqu'à ce qu'on le coche à la main (`markSeen`). F21 : la vue
 * démontée puis remontée reprend ses marques (`kept`) ; ce qui est arrivé pendant l'absence est vu,
 * comme à une première ouverture. Fiche 325 : un fichier en conflit (fusion) n'est jamais « apparu ».
 */
export function useSeen(
  files: readonly GitFileChange[],
  running: boolean,
  turnEndRead: number,
  /** Les « apparus » d'avant le démontage (F21) : ils le restent, même si un tour est en cours. */
  kept: ReadonlySet<string> = new Set()
) {
  const [seen, setSeen] = useState<ReadonlySet<string>>(
    () => new Set(files.map((f) => f.path).filter((p) => !kept.has(p)))
  )
  const [turn, setTurn] = useState<{
    running: boolean
    token: number
    held: ReadonlySet<string>
  }>(() => ({ running, token: turnEndRead, held: running ? kept : new Set() }))
  let absorb = running
  let held = turn.held
  if (turn.running !== running || turn.token !== turnEndRead) {
    // Un tour commence : ce qui est « apparu » à cet instant le reste (R9).
    if (running && !turn.running) held = appearedSince(files, seen)
    setTurn({ running, token: turnEndRead, held })
    absorb = true
  }
  const markSeen = (paths: readonly string[]) => setSeen((before) => new Set([...before, ...paths]))
  // Les chemins de la liste précédente : un conflit qui y était déjà (« apparu ») le reste (revue
  // A m2, revue B m5) ; ajusté pendant le rendu, comme le reste.
  const paths = files.map((f) => f.path).join('\n')
  const [shown, setShown] = useState(paths)
  // Jusqu'à la mise à jour ci-dessous, `shown` est encore la liste du rendu d'avant.
  const before = new Set(shown.split('\n'))
  if (shown !== paths) setShown(paths)
  // Ajusté pendant le rendu (pas dans un effet), seulement s'il manque quelque chose.
  // Fiche 325 (recette 1.4, r3) : un fichier en conflit **arrivé avec la fusion** (geste de l'app,
  // pas un ajout pendant la relecture) est vu dès qu'il est listé, et le reste une fois résolu.
  const fromMerge = (f: GitFileChange) => !!f.conflict && !held.has(f.path) && !before.has(f.path)
  const owned = files.filter(
    (f) => !seen.has(f.path) && ((absorb && !held.has(f.path)) || fromMerge(f))
  )
  if (owned.length > 0) markSeen(owned.map((f) => f.path))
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
