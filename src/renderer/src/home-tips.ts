/**
 * Astuce du jour de l'accueil (fiche 306) : une ligne calme sous les suggestions, sur ce qui fait
 * la valeur de Bobine et ne se découvre pas seul. Tirée parmi les fonctions que l'utilisateur n'a
 * jamais utilisées — ce que la liste des conversations en dit déjà (tour de table, relecture,
 * branche d'un message) —, les autres en rotation ; une nouvelle par jour. Sans état à elle : ni
 * quota partagé avec les astuces contextuelles (fiche 191), ni compteur. Rien de propre à un agent.
 */
import type { ConversationSpace, ConversationSummary } from '@shared/agent'
import type { HelpTopic } from '@shared/help-topics'
import { QUICK_SHORTCUTS, type QuickEntryStatus, type QuickShortcut } from '@shared/quick-entry'
import { SHORTCUTS } from '@shared/shortcuts'

export const HOME_TIP_IDS = [
  'roundtable',
  'review',
  'restart',
  'quick',
  'help',
  'annotate',
  'device'
] as const
export type HomeTipId = (typeof HOME_TIP_IDS)[number]

/**
 * Ce que fait « Essayer » : `roundtable` remplit la saisie de `/roundtable ` (la saisie passe en
 * tour de table), `quick` ouvre la fenêtre rapide, `help` l'aide ; les fonctions qui ont besoin
 * d'une conversation en cours (relire un changement, repartir d'un message, annoter une page,
 * l'appareil du navigateur) ouvrent la page du guide qui la montre (« Voir comment »).
 */
export type HomeTipAction =
  { kind: 'roundtable' } | { kind: 'quick' } | { kind: 'help'; topic: HelpTopic | null }

export interface HomeTip {
  id: HomeTipId
  /** Touche montrée en `<kbd>` dans le texte (`{{keys}}`), dans la notation de la plateforme. */
  keys?: string
  action: HomeTipAction
  /** « Essayer » (la fonction elle-même) ou « Voir comment » (la page du guide). */
  label: 'try' | 'learn'
}

/** Ce que l'astuce du jour lit de l'app. */
export interface HomeTipContext {
  space: ConversationSpace
  conversations: readonly ConversationSummary[]
  /** Raccourci global de la fenêtre rapide (réglage) et s'il a été accepté par le système. */
  quickShortcut: QuickShortcut | undefined
  quickStatus: QuickEntryStatus | undefined
}

/** Fonction déjà utilisée, d'après la liste des conversations ; `false` : on ne sait pas. */
const USED: Partial<Record<HomeTipId, (list: readonly ConversationSummary[]) => boolean>> = {
  roundtable: (list) => list.some((c) => !!c.roundtable),
  review: (list) => list.some((c) => !!c.reviewOf),
  restart: (list) => list.some((c) => !!c.branchedFrom)
}

/** Raccourci de la fenêtre rapide, s'il est réglé et accepté ; `undefined` sinon. */
function quickKeys(ctx: HomeTipContext): string | undefined {
  const shortcut = ctx.quickStatus?.shortcut ?? ctx.quickShortcut
  if (!shortcut || shortcut === 'off' || ctx.quickStatus?.refused) return undefined
  return QUICK_SHORTCUTS[shortcut].keys || undefined
}

const menuKeys = (command: 'help' | 'show-changes'): string | undefined =>
  SHORTCUTS.find((s) => s.command === command)?.keys

/** L'astuce telle qu'elle peut paraître ici, ou `undefined` (pas dans cet espace, pas réglée). */
function tipFor(id: HomeTipId, ctx: HomeTipContext): HomeTip | undefined {
  const code = ctx.space === 'code'
  switch (id) {
    // Ni tour de table ni relecture dans l'espace Discussion (fiches 177, 285).
    case 'roundtable':
      return code ? { id, action: { kind: 'roundtable' }, label: 'try' } : undefined
    case 'review': {
      const keys = menuKeys('show-changes')
      return code && keys
        ? { id, keys, action: { kind: 'help', topic: 'review' }, label: 'learn' }
        : undefined
    }
    case 'restart':
      return { id, action: { kind: 'help', topic: 'restart' }, label: 'learn' }
    case 'quick': {
      const keys = quickKeys(ctx)
      return keys ? { id, keys, action: { kind: 'quick' }, label: 'try' } : undefined
    }
    case 'help': {
      const keys = menuKeys('help')
      return keys ? { id, keys, action: { kind: 'help', topic: null }, label: 'try' } : undefined
    }
    case 'annotate':
      return code ? { id, action: { kind: 'help', topic: 'annotate' }, label: 'learn' } : undefined
    case 'device':
      return code
        ? { id, action: { kind: 'help', topic: 'devicePreview' }, label: 'learn' }
        : undefined
  }
}

/** Numéro du jour local `AAAA-MM-JJ` (jours depuis 1970) : la même astuce toute la journée. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  if (!y || !m || !d) return 0
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

/**
 * Astuces possibles ici, dans l'ordre du catalogue : d'abord celles dont la fonction n'a jamais
 * servi ; si toutes ont servi, aucune (rien à apprendre).
 */
export function homeTipCandidates(ctx: HomeTipContext): HomeTip[] {
  return HOME_TIP_IDS.flatMap((id) => {
    if (USED[id]?.(ctx.conversations)) return []
    const tip = tipFor(id, ctx)
    return tip ? [tip] : []
  })
}

/** L'astuce du jour : une par jour, en rotation parmi les possibles ; `undefined` s'il n'y en a pas. */
export function homeTipOfDay(ctx: HomeTipContext, day: string): HomeTip | undefined {
  const candidates = homeTipCandidates(ctx)
  if (candidates.length === 0) return undefined
  const n = dayNumber(day)
  return candidates[((n % candidates.length) + candidates.length) % candidates.length]
}
