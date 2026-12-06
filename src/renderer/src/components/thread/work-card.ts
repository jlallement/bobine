/**
 * Ce que dit une carte-réponse (fiche 263), sans rendu : son état, le début de l'échange en cours,
 * la réponse à montrer, sa transmission à l'agent de la mère et son coût. Pur : essayé à part.
 */
import type { ConversationSummary } from '@shared/agent'
import type { AttentionKind } from '@shared/attention'
import { childState } from '@shared/children'
import type { WorkCardData } from '@shared/role-request'
import type { TranscriptItem } from '@shared/transcript'
import { withFree, type UsageDigest } from '@shared/usage'

type Report = Extract<TranscriptItem, { kind: 'child-report' }>

/**
 * État d'un travail : il travaille (ou démarre), attend l'utilisateur, a répondu, s'est arrêté
 * avant la fin, a échoué ; `pending` : il a fini, sa réponse attend la fin de la réponse de la
 * mère pour être posée ; `silent` : au repos sans réponse pour sa dernière demande (envoi qui n'a
 * pas eu lieu, plafond de coût, réponse perdue) ; `gone` : sa conversation n'existe plus (à la
 * corbeille), qu'il ait répondu ou non (fiche 272) ; `unknown` : le fil est lu sans la liste des conversations (côte à côte).
 */
export type WorkState =
  | 'running'
  | 'waiting'
  | 'replied'
  | 'pending'
  | 'silent'
  | 'stopped'
  | 'error'
  | 'gone'
  | 'unknown'

/** La dernière réponse du travail, si l'échange en cours en a une (pas de suite sans réponse). */
export function currentReport(card: WorkCardData): Report | undefined {
  const last = card.steps.at(-1)
  return last?.kind === 'report' ? last.item : undefined
}

/**
 * Une suite vient de partir et sa conversation ne dit pas encore « occupée » (empreinte du dossier
 * d'un rôle en lecture seule, démarrage de son agent) : elle travaille pendant ce délai au plus.
 */
export const SENDING_GRACE_MS = 10_000

/**
 * État du travail : la conversation fait foi tant qu'elle travaille ou attend (fiche 258) ; sinon
 * la réponse de l'échange en cours. Une conversation au repos sans réponse posée pour l'échange en
 * cours : une suite qui part (`SENDING_GRACE_MS`) travaille ; sinon elle a répondu et sa réponse
 * attend d'être posée (la mère répondait : elle l'est à la fin de sa réponse).
 */
export function workState(
  card: WorkCardData,
  child: Pick<ConversationSummary, 'status' | 'turnStopped'> | undefined,
  attention: AttentionKind | undefined,
  now: number,
  context: {
    known: boolean
    motherBusy?: boolean
    /**
     * Sa conversation existe encore quelque part dans la liste (fiche 272) : détachée de cette
     * conversation, elle n'est pas « à la corbeille ». Absent : on ne sait pas.
     */
    exists?: boolean
  } = { known: true }
): WorkState {
  const report = currentReport(card)
  if (child) {
    const state = childState(child, attention)
    if (state === 'running' || state === 'waiting') return state
    if (report) return outcomeState(report)
    if (state === 'error' || state === 'stopped') return state
    const last = card.steps.at(-1)
    const asked = last && last.kind !== 'report' ? last.item.at : card.askedAt
    if (now - asked < SENDING_GRACE_MS) return 'running'
    // Au repos sans réponse posée : retenue pendant que la mère répond, ou jamais venue.
    return context.motherBusy ? 'pending' : 'silent'
  }
  // Sa conversation n'existe plus (mise à la corbeille), même après avoir répondu : la carte le
  // dit, plus d'action, sa réponse ne part plus à l'agent (fiche 272). Détachée mais existante
  // (mère restaurée sans ses filles…) : l'état de sa dernière réponse.
  if (context.known && context.exists === false) return 'gone'
  if (report) return outcomeState(report)
  return context.known && context.exists === undefined ? 'gone' : 'unknown'
}

function outcomeState(report: Report): WorkState {
  return report.outcome === 'done' ? 'replied' : report.outcome
}

/**
 * Heure de la demande en cours : la dernière bulle de suite ou le dernier message de l'agent au
 * travail (`message_child`, fiche 264), sinon la demande qui l'a lancé.
 */
export function exchangeStart(card: WorkCardData): number {
  const ask = card.steps.findLast((s) => s.kind !== 'report')
  return ask ? ask.item.at : card.askedAt
}

/**
 * Transmission de la réponse à l'agent de la mère (décision 3 de la fiche 260) : elle part avec le
 * prochain message de l'utilisateur à la mère (`childContext`) ; transmise dès qu'un message de la
 * mère la suit dans le fil. `undefined` sans réponse.
 */
export function relayOf(
  report: Report | undefined,
  items: readonly TranscriptItem[]
): { sent: false } | { sent: true; at: number | undefined } | undefined {
  if (!report) return undefined
  // Un message dont le tour a fini en erreur sans réponse (ni reprise réussie) ne compte pas : rien
  // ne dit que l'agent a reçu ce qui partait avec lui (revue QA).
  for (let i = items.findIndex((x) => x.id > report.id); i !== -1 && i < items.length; i++) {
    const item = items[i]
    // Une compaction n'emporte pas les réponses (fiche 272) : elles attendent un vrai message.
    if (item?.kind !== 'user' || item.compaction) continue
    if (!failedTurn(items, i)) return { sent: true, at: item.at }
  }
  return { sent: false }
}

/** Le tour ouvert par le message `start` a-t-il fini en erreur, sans aucune réponse de l'agent ? */
function failedTurn(items: readonly TranscriptItem[], start: number): boolean {
  let failed = false
  for (let i = start + 1; i < items.length; i++) {
    const item = items[i]
    if (!item || item.kind === 'user') break
    if (item.kind === 'agent' && item.text.trim()) return false
    if (
      item.kind === 'notice' &&
      item.level === 'error' &&
      item.message?.key === 'transcript.notice.error'
    ) {
      failed = true
    }
  }
  return failed
}

/**
 * Demande faite à l'agent de la conversation au sujet de ce travail (« Demander à … de corriger »,
 * « Appliquer », « Envoyer à l'agent » des remarques, fiches 263, 265) après sa dernière réponse :
 * son heure ; `undefined` sinon.
 */
export function askedAbout(
  card: Pick<WorkCardData, 'childId' | 'steps'>,
  items: readonly TranscriptItem[]
): { at: number | undefined } | undefined {
  const report = currentReport(card as WorkCardData)
  if (!report) return undefined
  const asked = items.find((i) => i.id > report.id && i.kind === 'user' && i.about === card.childId)
  return asked?.kind === 'user' ? { at: asked.at } : undefined
}

/** Remarques hautes ou moyennes d'une relecture rendue (fiche 265). */
export const urgentFindings = (card: Pick<WorkCardData, 'review'>): number =>
  card.review?.status === 'reported'
    ? card.review.findings.filter((f) => f.severity !== 'low').length
    : 0

/**
 * Consommation à afficher au pied : celle de la conversation au repos (un agent peut rapporter son
 * coût juste après sa réponse, fiche 117), sinon celle de la dernière réponse.
 */
export function workUsage(
  report: Report | undefined,
  child: Pick<ConversationSummary, 'status' | 'usage'> | undefined
): UsageDigest | undefined {
  if (child?.usage && child.status !== 'busy') return child.usage
  // Réponse d'avant la fiche 266 : sa gratuité, celle de la conversation (fiche 266).
  return withFree(report?.usage, child?.usage)
}

/** Mots d'un texte, sans casse, ponctuation ni Markdown. */
const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/**
 * Un paragraphe redit l'avis s'il n'apporte aucun mot qui n'y soit pas (chiffres compris) : la
 * moindre réserve (« sauf test lent »), un nom ou un numéro de ligne le garde visible.
 */
function restates(paragraph: string[], said: ReadonlySet<string>): boolean {
  return paragraph.length > 0 && paragraph.every((word) => said.has(word))
}

/** Paragraphes d'une réponse Markdown ; un bloc de code (clôturé ou indenté) en est un, marqué. */
function paragraphs(text: string): { text: string; code: boolean }[] {
  const out: { text: string; code: boolean }[] = []
  let lines: string[] = []
  let code = false
  let fence = false
  const flush = () => {
    if (lines.length > 0) out.push({ text: lines.join('\n'), code })
    lines = []
    code = false
  }
  for (const line of text.split('\n')) {
    const marker = /^\s*(```|~~~)/.test(line)
    if (!fence && !marker && line.trim() === '') {
      flush()
      continue
    }
    lines.push(line)
    if (marker) fence = !fence
    if (marker || fence || /^( {4}|\t)/.test(line)) code = true
  }
  flush()
  return out
}

/**
 * La réponse du Code reviewer sans les paragraphes qui redisent son avis d'ensemble, déjà affiché en
 * tête de sa carte (fiche 330, recette de la 1.4.0-rc.2 : la même phrase deux fois, au-dessus et
 * au-dessous de « Rien à signaler »). Seul un paragraphe sans aucun mot nouveau est retiré ; le
 * reste, et tout bloc de code, est gardé tel quel.
 */
export function withoutSummary(text: string, summary: string | undefined): string {
  const said = new Set(words(summary ?? ''))
  if (said.size === 0) return text
  return paragraphs(text)
    .filter((p) => p.code || !restates(words(p.text), said))
    .map((p) => p.text)
    .join('\n\n')
    .trim()
}

/** Texte de la réponse pour la carte : entier (`reply`), sinon l'extrait d'une ancienne réponse. */
export function answerText(report: Report): string {
  return report.reply ?? report.excerpt
}

/** Début de l'échange qui a donné cette réponse : la bulle de suite d'avant, sinon la demande. */
export function stepStart(card: WorkCardData, report: Report): number {
  const index = card.steps.findIndex((s) => s.kind === 'report' && s.item.id === report.id)
  const ask = card.steps.slice(0, Math.max(0, index)).findLast((s) => s.kind !== 'report')
  return ask ? ask.item.at : card.askedAt
}

/** La réponse d'avant celle-ci, dans la carte (son coût cumulé se retranche). */
export function previousReport(card: WorkCardData, report: Report): Report | undefined {
  const index = card.steps.findIndex((s) => s.kind === 'report' && s.item.id === report.id)
  const before = card.steps.slice(0, Math.max(0, index)).findLast((s) => s.kind === 'report')
  return before?.kind === 'report' ? before.item : undefined
}

/**
 * Consommation d'un seul échange : celle de la conversation à cette réponse, moins celle de la
 * réponse d'avant (les comptes rendus portent le cumul, fiche 117). Coût dans une autre unité
 * qu'avant : le cumul n'est pas retranché, rien n'est inventé.
 */
export function exchangeUsage(
  usage: UsageDigest | undefined,
  before: UsageDigest | undefined
): UsageDigest | undefined {
  if (!usage || !before) return usage
  const minus = (a: number | undefined, b: number | undefined) =>
    a === undefined ? undefined : Math.max(0, a - (b ?? 0))
  const cost =
    usage.cost && before.cost && usage.cost.currency === before.cost.currency
      ? { ...usage.cost, amount: Math.max(0, usage.cost.amount - before.cost.amount) }
      : usage.cost
  const input = minus(usage.input, before.input)
  const output = minus(usage.output, before.output)
  const total = minus(usage.total, before.total)
  return {
    ...(input === undefined ? {} : { input }),
    ...(output === undefined ? {} : { output }),
    ...(total === undefined ? {} : { total }),
    ...(cost ? { cost } : {}),
    ...(usage.free !== undefined ? { free: usage.free } : {})
  }
}

/**
 * Titre d'une réponse qui commence par un titre Markdown (« ### Direction : … »), pour le message
 * préparé ; `undefined` sinon.
 */
export function answerTitle(text: string): string | undefined {
  const first = text.trim().split('\n')[0] ?? ''
  const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(first)?.[1]?.trim()
  if (!heading) return undefined
  // « Direction : « Le carnet… » » → « Le carnet… » : le préfixe avant les deux-points, puis les
  // guillemets qui entourent le titre, sans rien couper d'autre.
  const named = /^[^:«»"“”]{1,40}?\s*:\s+(.+)$/.exec(heading)?.[1] ?? heading
  const bare = /^[«"“]\s*(.+?)\s*[»"”]$/.exec(named)?.[1] ?? named
  return bare.trim() || undefined
}
