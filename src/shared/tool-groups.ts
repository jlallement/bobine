/**
 * Appels d'outils regroupés dans le fil (fiche 047) : des outils qui se suivent forment un bloc
 * repliable (« 3 lectures et 2 recherches »), comme dans Claude Desktop ; la narration courte entre
 * deux outils y entre aussi (fiche 313). Ce qui attend
 * l'utilisateur (autorisation, plan à valider) reste toujours visible. Les sous-agents consécutifs
 * ont leur propre carte, « Sous-agents » (fiche 117), même seuls.
 */
import { t } from 'i18next'
import type { AppToolGroup } from './app-tools'
import { currentLocale } from './i18n/format'
import { isBlankNarration, isBlankText, isNarration, type NarrationItem } from './narration'
import type { TranscriptItem } from './transcript'
import { endedBadly } from './turn-end'

export type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>

/** Membre d'un groupe : un outil, ou la narration entre deux outils (fiche 313). */
export type GroupMember = ToolItem | NarrationItem

/**
 * Élément du fil à afficher : un élément seul, ou un groupe d'outils. `items` : les outils du
 * groupe ; `members` : ses outils et ses narrations, dans l'ordre du fil (fiche 313).
 */
export type ThreadEntry =
  | { kind: 'item'; item: TranscriptItem }
  | { kind: 'tools'; key: number; items: ToolItem[]; members: GroupMember[] }
  | { kind: 'subagents'; key: number; items: ToolItem[] }

/** L'outil lance-t-il un sous-agent (carte « Sous-agents », fiche 117) ? */
export const isSubagent = (item: TranscriptItem): item is ToolItem =>
  item.kind === 'tool' && !!item.subagent

/**
 * Un outil peut-il entrer dans un groupe ? Pas un sous-agent, et pas un outil passé par une carte
 * d'autorisation, en attente ou déjà répondue (fiche 313, règle 5) : il reste seul, avec sa
 * réponse (« ✓ Autoriser une fois »). Une autorisation donnée d'office par l'app (fiche 042) ne
 * pose pas de carte : son outil se regroupe.
 */
export function groupable(item: TranscriptItem): item is ToolItem {
  return item.kind === 'tool' && !item.subagent && !item.permission
}

/**
 * Outil de suivi, qui ne fait pas avancer le travail : une réponse suivie de lui reste la réponse
 * (mise à jour de la liste de tâches, réflexion outillée, changement de mode).
 */
const bookkeeping = (item: TranscriptItem) =>
  item.kind === 'tool' &&
  (item.toolKind === 'think' || item.toolKind === 'switch_mode' || item.todos !== undefined)

/**
 * Réponse de chaque tour, jamais dans un groupe (fiche 313, règle 3) : son dernier texte, s'il
 * n'est suivi d'aucun outil regroupable du tour. Ne comptent pas : les outils de suivi, et ceux
 * arrivés après la fin du tour (`late`, outils hors tour d'OpenCode 2.3, fiche 232 ; seconde revue,
 * B). Un tour qui finit sur des commandes, sans texte final, n'a pas de réponse inventée : sa
 * dernière phrase reste dans son groupe, et son bilan s'affiche après le groupe (décision du
 * tech lead, troisième passe). Un tour mal fini (Arrêter, erreur, limite d'étapes, `endedBadly`)
 * non plus. Le tour en cours (`live`) n'a pas de réponse tant que rien n'est daté.
 */
function turnReplies(items: readonly TranscriptItem[], live: boolean): Set<number> {
  const replies = new Set<number>()
  let turn: TranscriptItem[] = []
  const close = (last: boolean) => {
    const ended = !(last && live) || turn.some((item) => item.kind === 'agent' && item.at)
    if (ended && !endedBadly(turn)) {
      const index = turn.findLastIndex((item) => item.kind === 'agent' && !isBlankText(item.text))
      const reply = turn[index]
      const worked = turn
        .slice(index + 1)
        .some((item) => groupable(item) && !bookkeeping(item) && !item.late)
      if (reply && !worked) replies.add(reply.id)
    }
    turn = []
  }
  for (const item of items) {
    if (item.kind === 'user' || item.kind === 'branch') close(false)
    else turn.push(item)
  }
  close(true)
  return replies
}

/** Options de `groupTools`. */
export interface GroupOptions {
  /** Le dernier tour est en cours : sa dernière phrase n'est pas encore sa réponse. */
  live?: boolean
}

/**
 * Regroupe les outils (au moins deux), et les sous-agents consécutifs (dès un seul, fiche 117, y
 * compris celui qui attend une autorisation). Entre deux outils d'un même groupe, la narration
 * (réflexions, phrases courtes, `isNarration`) entre dans le groupe (fiche 313), comme celle qui
 * précède son premier outil (chasse UX, F22 : sinon elle doublait la ligne du groupe) ; ailleurs —
 * après le dernier outil, avant une carte, réponse d'un tour — elle reste seule. Une phrase n'entre
 * donc qu'une fois suivie d'un outil : tant qu'elle s'écrit, elle est seule.
 * `standalone` : éléments à laisser seuls en plus (outil auquel une carte de plan est rattachée,
 * réponse qui porte un pied).
 */
export function groupTools(
  items: readonly TranscriptItem[],
  standalone: (item: TranscriptItem) => boolean = () => false,
  { live = false }: GroupOptions = {}
): ThreadEntry[] {
  const replies = turnReplies(items, live)
  const entries: ThreadEntry[] = []
  /** Groupe en cours : commence et finit par un outil. */
  let run: GroupMember[] = []
  /** Narration après le dernier outil du groupe, ou avant le premier : y entre si un outil la suit. */
  let held: NarrationItem[] = []
  let subagents: ToolItem[] = []
  const close = () => {
    const tools = run.filter((member): member is ToolItem => member.kind === 'tool')
    const [first] = tools
    if (tools.length >= 2 && first) {
      entries.push({ kind: 'tools', key: first.id, items: tools, members: run })
    } else for (const item of run) entries.push({ kind: 'item', item })
    for (const item of held) entries.push({ kind: 'item', item })
    run = []
    held = []
  }
  const closeSubagents = () => {
    const [first] = subagents
    if (first) entries.push({ kind: 'subagents', key: first.id, items: subagents })
    subagents = []
  }
  for (const item of items) {
    if (standalone(item)) {
      close()
      closeSubagents()
      entries.push({ kind: 'item', item })
    } else if (isSubagent(item)) {
      close()
      subagents.push(item)
    } else if (groupable(item)) {
      closeSubagents()
      run.push(...held, item)
      held = []
    } else if (!replies.has(item.id) && (isNarration(item) || isBlankNarration(item))) {
      // Narration, ou texte vide qui ne coupe rien (revue de la 313, point 5) ; sans groupe en
      // cours, celle qui ouvre la série suivante (chasse UX, F22).
      if (run.length === 0) closeSubagents()
      held.push(item)
    } else {
      close()
      closeSubagents()
      entries.push({ kind: 'item', item })
    }
  }
  close()
  closeSubagents()
  return entries
}

/** État d'une carte « Sous-agents » (fiche 117) : un compte par état, et le coût total connu. */
export interface SubagentsState {
  running: number
  waiting: number
  done: number
  failed: number
  /** Refusés par l'utilisateur (fiche 122). */
  refused: number
  cancelled: number
  /** Suivi perdu (chasse 1.4, revue UI 323) : on ne sait pas comment ils ont fini. */
  lost: number
  /** Somme des coûts connus, s'ils sont tous dans la même unité. */
  cost?: { amount: number; currency: string }
}

/** Sous-agent dont le suivi est perdu (`followFailed`) : ni fini, ni en échec. */
export const lostTrack = (item: ToolItem): boolean => item.subagentRun?.followFailed === true

export function subagentsState(items: readonly ToolItem[]): SubagentsState {
  const waiting = (i: ToolItem) => i.permission?.state === 'pending'
  const count = (test: (i: ToolItem) => boolean) => items.filter(test).length
  const costs = items.flatMap((i) => (i.subagentRun?.cost ? [i.subagentRun.cost] : []))
  const currency = costs[0]?.currency
  const cost =
    currency !== undefined && costs.every((c) => c.currency === currency)
      ? {
          amount: Math.round(costs.reduce((n, c) => n + c.amount, 0) * 1e6) / 1e6,
          currency
        }
      : undefined
  return {
    running: count((i) => !waiting(i) && (i.status === 'pending' || i.status === 'in_progress')),
    waiting: count(waiting),
    done: count((i) => !waiting(i) && i.status === 'completed'),
    failed: count((i) => !waiting(i) && i.status === 'failed'),
    refused: count((i) => !waiting(i) && i.status === 'refused'),
    cancelled: count((i) => !waiting(i) && !lostTrack(i) && i.status === 'cancelled'),
    lost: count((i) => !waiting(i) && lostTrack(i)),
    ...(cost ? { cost } : {})
  }
}

/** Genres d'outils ACP qui ont leur nom dans le résumé (clé `toolGroup.summary.kind.<genre>`). */
const KINDS = [
  'read',
  'edit',
  'delete',
  'move',
  'search',
  'execute',
  'think',
  'fetch',
  'switch_mode',
  'other'
] as const
const kindOf = (key: string): (typeof KINDS)[number] =>
  KINDS.find((kind) => kind === key) ?? 'other'

/** Résumé d'un groupe : « 5 actions dans le navigateur », « 3 lectures et 2 recherches ». */
export function toolGroupSummary(items: readonly ToolItem[]): string {
  const counts = new Map<string, number>()
  for (const item of items) {
    const key = item.appTool ? `app:${item.appTool.group}` : (item.toolKind ?? 'other')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const parts = [...counts].map(([key, n]) =>
    key.startsWith('app:')
      ? t(`toolGroup.summary.app.${key.slice(4) as AppToolGroup}`, { count: n })
      : t(`toolGroup.summary.kind.${kindOf(key)}`, { count: n })
  )
  // « a, b et c » en français, « a, b, and c » en anglais.
  return new Intl.ListFormat(currentLocale(), { type: 'conjunction' }).format(parts)
}

/** État d'un groupe : en cours (et quel outil), échecs, refus (fiche 122), annulations. */
export function toolGroupState(items: readonly ToolItem[]): {
  running?: ToolItem
  failed: number
  refused: number
  cancelled: number
} {
  const running = items.findLast((i) => i.status === 'pending' || i.status === 'in_progress')
  return {
    ...(running ? { running } : {}),
    failed: items.filter((i) => i.status === 'failed').length,
    refused: items.filter((i) => i.status === 'refused').length,
    cancelled: items.filter((i) => i.status === 'cancelled').length
  }
}
