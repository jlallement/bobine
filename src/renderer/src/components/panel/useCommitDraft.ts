import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { AgentStatus } from '@shared/agent'
import type { CommitDraftPlace, CommitDraftResult } from '@shared/commit-draft'
import type { CommitFile } from '@shared/worktree-cycle'
import { keepDraft, keptDraftOf } from './git/view-memory'

/**
 * Nom de l'agent de chaque conversation (« OpenCode »), pour « Rédaction par… » avant la réponse :
 * tenu par `useConversations` à chaque liste reçue du main. Lu au départ d'une rédaction seulement.
 */
const agentLabels = new Map<string, string>()

/** Nom de l'agent d'une conversation (« OpenCode »), ou rien. */
export const agentLabelOf = (id: string): string | undefined => agentLabels.get(id)

/**
 * État de l'agent de chaque conversation (fiche 327, inc. 3) : le pupitre grise « ✦ Rédiger » et ne
 * lance aucune rédaction quand l'agent n'est pas connecté. Suivi à chaque liste reçue du main.
 */
const agentStatuses = new Map<string, AgentStatus | 'stopped'>()
const statusListeners = new Set<() => void>()

export function rememberAgentLabels(
  list: readonly { id: string; profileLabel: string; status?: AgentStatus | 'stopped' }[]
): void {
  agentLabels.clear()
  for (const c of list) agentLabels.set(c.id, c.profileLabel)
  const before = new Map(agentStatuses)
  agentStatuses.clear()
  for (const c of list) if (c.status) agentStatuses.set(c.id, c.status)
  const changed =
    before.size !== agentStatuses.size ||
    [...agentStatuses].some(([id, status]) => before.get(id) !== status)
  if (changed) statusListeners.forEach((listener) => listener())
}

/** États où l'agent ne peut pas rédiger : connexion à faire, erreur, conversation en lecture seule. */
const UNAVAILABLE: ReadonlySet<string> = new Set(['needs-action', 'error', 'read-only'])

/** L'agent de cette conversation peut-il rédiger ? Suivi quand son état change. */
export function useAgentAvailable(conversationId: string): boolean {
  const status = useSyncExternalStore(
    (listener) => {
      statusListeners.add(listener)
      return () => statusListeners.delete(listener)
    },
    () => agentStatuses.get(conversationId)
  )
  return !status || !UNAVAILABLE.has(status)
}

/** État de la rédaction du message de commit (fiche 246), tel que le formulaire le montre. */
export type CommitDraftState =
  | {
      status: 'drafting'
      agentLabel?: string
      startedAt: number
      /** Le sujet reçu jusqu'ici (fiche 327, inc. 3) : le pupitre le montre dans le champ. */
      text?: string
    }
  | {
      status: 'done'
      result: CommitDraftResult
      /** Fichiers cochés quand la rédaction a commencé : comparés à ceux d'à présent. */
      files: string
      /** Combien de fichiers. */
      count: number
    }

const keyOf = (files: readonly CommitFile[]) => files.map((f) => `${f.status}:${f.path}`).join('\n')

/**
 * Rédaction par l'agent à l'ouverture du formulaire de commit (fiche 246, ADR-0056) : une demande
 * au main par rédaction, jamais relancée sans clic (« Rédiger à nouveau », « Réessayer ») ; une
 * réponse d'une rédaction dépassée est jetée. `files` : les fichiers cochés en ce moment.
 * `memory` : la réponse reçue est gardée sous cette clé et reprise au remontage (F21).
 */
export function useCommitDraft(
  conversationId: string,
  files: readonly CommitFile[],
  place: CommitDraftPlace,
  memory?: string
) {
  const [state, setState] = useState<CommitDraftState | null>(() =>
    memory ? (keptDraftOf<CommitDraftState>(memory) ?? null) : null
  )
  useEffect(() => {
    if (memory) keepDraft(memory, state?.status === 'done' ? state : undefined)
  }, [memory, state])
  /** Numéro de la rédaction : le formulaire oublie le message retouché à chaque nouvelle. */
  const [round, setRound] = useState(0)
  const generation = useRef(0)
  const current = useRef(files)
  useEffect(() => {
    current.current = files
  })

  const start = useCallback(() => {
    const chosen = current.current
    if (chosen.length === 0 || !conversationId) return
    const mine = ++generation.current
    const agentLabel = agentLabels.get(conversationId)
    setRound(mine)
    setState({
      status: 'drafting',
      startedAt: Date.now(),
      ...(agentLabel ? { agentLabel } : {})
    })
    window.api.commit
      .draft(conversationId, { files: [...chosen], place })
      .then((result) => {
        if (generation.current === mine) {
          setState({ status: 'done', result, files: keyOf(chosen), count: chosen.length })
        }
      })
      .catch((error: unknown) => {
        // Le main ne lève pas ; un canal refusé (profil en lecture seule…) : le repli, sans relance.
        if (generation.current !== mine) return
        setState({
          status: 'done',
          result: {
            source: 'fallback',
            // Le formulaire montre la proposition de Bobine, recalculée d'après les cases.
            message: '',
            reason: 'failed',
            detail: error instanceof Error ? error.message : String(error)
          },
          files: keyOf(chosen),
          count: chosen.length
        })
      })
  }, [conversationId, place])

  /**
   * Après un commit ou « Défaire » (chasse dev 1.4, F3) : la rédaction d'avant est oubliée, la
   * prochaine sélection a la sienne sans clic.
   */
  const reset = useCallback(() => {
    generation.current++
    setState(null)
  }, [])

  const stop = useCallback(() => {
    void window.api.commit.stop(conversationId).catch(() => undefined)
  }, [conversationId])

  // Formulaire fermé ou démonté pendant la rédaction : l'agent s'arrête.
  const drafting = state?.status === 'drafting'
  const drafted = useRef(drafting)
  useEffect(() => {
    drafted.current = drafting
  })
  useEffect(
    () => () => {
      generation.current++
      if (drafted.current) void window.api.commit.stop(conversationId).catch(() => undefined)
    },
    [conversationId]
  )

  // Le sujet au fil de la réponse (fiche 327, inc. 3), pendant la rédaction seulement.
  useEffect(() => {
    if (!drafting) return
    // Essais de composants sans ce canal : rien à suivre.
    const on = (window.api.commit as Partial<Window['api']['commit']>).onDraftText
    return on?.((event) => {
      if (event.conversationId !== conversationId) return
      setState((s) => (s?.status === 'drafting' ? { ...s, text: event.text } : s))
    })
  }, [drafting, conversationId])

  const stale = state?.status === 'done' && state.files !== keyOf(files)
  return { state, round, start, stop, stale, reset }
}

/** Secondes écoulées depuis `startedAt`, relues chaque seconde tant que `on`. */
export function useElapsed(startedAt: number | undefined, on: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [on, startedAt])
  return startedAt === undefined ? 0 : Math.max(0, Math.round((now - startedAt) / 1000))
}
