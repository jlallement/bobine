/**
 * Fermeture du fil : en fin de tour, à l'arrêt de l'agent et à la relecture du disque, ce qui ne peut
 * plus aboutir (outils en attente ou en cours, permissions, questions, compaction, travail des
 * sous-agents) est interrompu ou annulé. Sorti de `transcript.ts` (taille bornée, fiche 089).
 */
import type { TranscriptItem, TranscriptState } from './transcript'
import { turnStart } from './turn-stamps'

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>

/**
 * Fil relu du disque : rien n'y est plus en cours (l'app a pu être quittée, ou plantée, en plein
 * tour). Outils en attente → interrompus, permissions et questions en attente → annulées.
 */
export function settleTranscript(state: TranscriptState): TranscriptState {
  let changed = false
  const items = state.items.map((item) => {
    if (item.kind === 'elicitation' && item.state === 'pending') {
      changed = true
      return { ...item, state: 'cancel' as const }
    }
    if (item.kind === 'compaction' && item.status === 'in_progress') {
      changed = true
      return { ...item, status: 'cancelled' }
    }
    if (item.kind !== 'tool') return item
    const permission =
      item.permission?.state === 'pending'
        ? { ...item.permission, state: 'cancelled' as const }
        : item.permission
    const unfinished = item.status === 'pending' || item.status === 'in_progress'
    const closed = closeWork(item)
    if (!unfinished && permission === item.permission && closed === item) return item
    changed = true
    return {
      ...closed,
      permission,
      status: unfinished ? (item.outcome ?? 'cancelled') : item.status
    }
  })
  return changed ? { ...state, items } : state
}

/**
 * En fin de tour, les outils du tour encore en attente ou en cours n'aboutiront plus, et aucune
 * permission ne reste en attente.
 */
export function closeUnfinishedTools(
  state: TranscriptState,
  keepBackground = false
): TranscriptState {
  const start = turnStart(state.items)
  let changed = false
  const items = state.items.map((item, i) => {
    if (item.kind === 'elicitation' && item.state === 'pending') {
      // Question de l'outil `ask_user` : on peut encore y répondre après le tour (fiche 028).
      if (item.prompt.mode === 'form' && item.prompt.outlivesTurn) return item
      changed = true
      return { ...item, state: 'cancel' as const }
    }
    if (item.kind !== 'tool') return item
    // Une permission ne survit jamais à la fin d'un tour.
    const permission =
      item.permission?.state === 'pending'
        ? { ...item.permission, state: 'cancelled' as const }
        : item.permission
    // Un sous-agent en arrière-plan survit au tour (fiche 122) ; son travail aussi.
    const kept = keepBackground && runsInBackground(item)
    const unfinished =
      i > start && !kept && (item.status === 'pending' || item.status === 'in_progress')
    const closed = i > start && !kept ? closeWork(item) : item
    if (!unfinished && permission === item.permission && closed === item) return item
    changed = true
    return {
      ...closed,
      permission,
      status: unfinished ? (item.outcome ?? 'cancelled') : item.status
    }
  })
  return changed ? { ...state, items } : state
}

/** Sous-agent lancé en arrière-plan qui n'a pas encore fini (fiche 122). */
const runsInBackground = (item: ToolItem) =>
  !!item.subagentRun?.background && item.subagentRun.endedAt === undefined && !item.subagentRun.lost

/**
 * Agent arrêté : les sous-agents en arrière-plan, de n'importe quel tour, n'ont plus de suivi
 * (`lost`) ; leur tour ne « travaille » plus (pied de la fiche 261), même rouvert après une relance.
 */
export function closeBackground(state: TranscriptState): TranscriptState {
  if (!state.items.some((item) => item.kind === 'tool' && runsInBackground(item))) return state
  const lost = (item: ToolItem): ToolItem =>
    closeWork({ ...item, status: 'cancelled', subagentRun: { ...item.subagentRun, lost: true } })
  const items = state.items.map((i) => (i.kind === 'tool' && runsInBackground(i) ? lost(i) : i))
  return { ...state, items }
}

/** Outils du sous-agent rangés sous sa carte, encore en attente ou en cours : interrompus. */
export function closeWork(item: ToolItem): ToolItem {
  if (!item.work?.some((w) => w.kind === 'tool' && isUnfinished(w.status))) return item
  return {
    ...item,
    work: item.work.map((w) =>
      w.kind === 'tool' && isUnfinished(w.status) ? { ...w, status: 'cancelled' as const } : w
    )
  }
}

const isUnfinished = (status: ToolItem['status']) =>
  status === 'pending' || status === 'in_progress'

/**
 * Tour arrêté (Stop) ou en erreur : plus personne ne travaille à l'étape « en cours » du plan du
 * tour ; elle redevient à faire (chasse 1.4, n° 8). Les étapes faites restent faites.
 */
export function pauseTurnPlan(state: TranscriptState): TranscriptState {
  const start = turnStart(state.items)
  let changed = false
  const items = state.items.map((item, i) => {
    if (i <= start || item.kind !== 'plan') return item
    if (!item.entries.some((e) => e.status === 'in_progress')) return item
    changed = true
    const entries = item.entries.map((e) =>
      e.status === 'in_progress' ? { ...e, status: 'pending' as const } : e
    )
    return { ...item, entries }
  })
  return changed ? { ...state, items } : state
}
