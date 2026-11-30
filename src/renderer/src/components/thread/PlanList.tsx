import { CircleDashed, CircleDot, createLucideIcon, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import type { PlanEntry } from '../../../../shared/acp-sdk.mts'
import type { TranscriptItem } from '@shared/transcript'

/** Tracé de la coche d'une tâche faite : de gauche à droite, comme un geste de la main. */
export const PLAN_TICK = 'M8 12L10.5 14.5L16 9'

/**
 * Le cercle coché de Lucide (`circle-check`), redessiné pour que sa coche se trace (fiche 311, 7) :
 * tracé de gauche à droite, longueur ramenée à 1 (`pathLength`) — `stroke-dasharray: 1` couvre
 * toute la coche quelle que soit sa longueur réelle (≈ 11,3), au repos comme pendant le geste.
 */
export const PlanCheck = createLucideIcon('plan-check', [
  ['circle', { cx: '12', cy: '12', r: '10', key: 'circle' }],
  ['path', { d: PLAN_TICK, pathLength: '1', key: 'tick' }]
])

const PLAN_ICONS = {
  pending: CircleDashed,
  in_progress: CircleDot,
  completed: PlanCheck
} as const

/** Icône d'une tâche ; `live` : l'agent y travaille en ce moment, le cercle tourne. */
export function PlanIcon({
  status,
  live = false
}: {
  status: PlanEntry['status']
  live?: boolean
}) {
  if (live && status === 'in_progress') return <LoaderCircle size={14} className="spin" />
  const Icon = PLAN_ICONS[status]
  return <Icon size={14} />
}

/**
 * Entrées d'un plan de l'agent (fil, onglet « Tâches », liste épinglée). `live` : plan du tour en
 * cours, la tâche en cours a un cercle qui tourne (fiche 077).
 */
export function PlanList({ entries, live = false }: { entries: PlanEntry[]; live?: boolean }) {
  const done = useJustDone(entries)
  return (
    <ul className="plan-list">
      {entries.map((entry, i) => (
        <li
          key={i}
          className={done.has(i) ? `${entry.status} just-done` : entry.status}
          {...(entry.status === 'in_progress' ? { 'aria-current': 'step' as const } : {})}
        >
          <PlanIcon status={entry.status} live={live} />
          <span>{entry.content}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Tâches qui viennent de passer à « faite » sous les yeux (fiche 311, 7) : leur coche se trace. Une
 * liste montée déjà faite (conversation rouverte, carte du plan en fin de tour) ne bouge pas ; une
 * tâche revenue à faire perd la marque (elle se tracera de nouveau à sa prochaine fin).
 */
export function useJustDone(entries: readonly PlanEntry[]): ReadonlySet<number> {
  const statuses = entries.map((e) => e.status)
  const [seen, setSeen] = useState(() => ({ statuses, done: NO_DONE }))
  if (statuses.join() !== seen.statuses.join()) {
    const done = nextDone(seen.statuses, statuses, seen.done)
    // État ajusté pendant le rendu (motif documenté de React) : rendu de nouveau tout de suite.
    setSeen({ statuses, done })
    return done
  }
  return seen.done
}

const NO_DONE: ReadonlySet<number> = new Set()

/** Marques après un changement de statuts : faites à l'instant ajoutées, défaites retirées. */
export function nextDone(
  before: readonly PlanEntry['status'][],
  after: readonly PlanEntry['status'][],
  done: ReadonlySet<number>
): ReadonlySet<number> {
  const next = new Set<number>()
  after.forEach((status, i) => {
    if (status !== 'completed') return
    const was = before[i]
    if (done.has(i) || (was !== undefined && was !== 'completed')) next.add(i)
  })
  return next
}

/** Dernier plan du fil, s'il y en a un. */
export function lastPlan<T extends { kind: string }>(
  items: readonly T[]
): Extract<T, { kind: 'plan' }> | undefined {
  return items.findLast((item): item is Extract<T, { kind: 'plan' }> => item.kind === 'plan')
}

/** Plan du tour en cours (après le dernier message de l'utilisateur), s'il y en a un. */
export function turnPlan<T extends { kind: string }>(
  items: readonly T[]
): Extract<T, { kind: 'plan' }> | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]
    if (!item || item.kind === 'user') return undefined
    if (item.kind === 'plan') return item as Extract<T, { kind: 'plan' }>
  }
  return undefined
}

/**
 * Plan à épingler au-dessus de la zone de saisie (fiche 077) : celui du tour, tant que l'agent
 * travaille. Son fil n'en montre alors pas la carte, ni l'en-tête le compteur.
 */
export function pinnedPlanOf(
  items: readonly TranscriptItem[],
  busy: boolean
): Extract<TranscriptItem, { kind: 'plan' }> | undefined {
  const plan = busy ? turnPlan(items) : undefined
  return plan && plan.entries.length > 0 ? plan : undefined
}

/** Tâche à montrer seule (liste repliée) : en cours, sinon la prochaine à faire, sinon la dernière. */
export function currentEntry(entries: readonly PlanEntry[]): PlanEntry | undefined {
  return (
    entries.find((e) => e.status === 'in_progress') ??
    entries.find((e) => e.status === 'pending') ??
    entries.at(-1)
  )
}
