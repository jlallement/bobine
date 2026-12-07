/**
 * Relecture avant fusion (fiche 177) : une conversation fille relit le travail d'une autre (sa sœur,
 * ou sa mère) et rend ses remarques par l'outil `report_findings` du serveur MCP de l'app. Ici, ce
 * que partagent main et renderer : la consigne du relecteur (en anglais, ADR-0014), la validation
 * des arguments de l'outil, l'élément du fil de l'auteur et les remarques de diff qu'on en tire.
 */
import { clip } from './children'
import type { DiffNote } from './diff-notes'
import type { TranscriptItem, TranscriptState } from './transcript'
import type { UsageDigest } from './usage'

export const REVIEW_SEVERITIES = ['high', 'medium', 'low'] as const
export type ReviewSeverity = (typeof REVIEW_SEVERITIES)[number]
export const REVIEW_CATEGORIES = ['correctness', 'simplification'] as const
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number]

/** Bornes des arguments de `report_findings` : une remarque reste une remarque. */
export const MAX_FINDINGS = 40
/** Remarques d'une relecture en tout, tous appels confondus (revue QA de la fiche 265). */
export const MAX_REVIEW_FINDINGS = 100
export const FINDING_TITLE_CHARS = 160
export const FINDING_WHY_CHARS = 1_200
export const REVIEW_SUMMARY_CHARS = 600
/** Réponse du relecteur gardée sur la carte quand il n'a pas appelé l'outil (au plus). */
export const REVIEW_REPLY_CHARS = 4_000
/** Lignes de code citées au plus par remarque (lues dans le fichier par le main). */
export const FINDING_CODE_LINES = 12
/** Fichiers cités au plus dans la consigne. */
export const BRIEF_FILES = 40

/** Une remarque du relecteur, vérifiée par l'app. */
export interface ReviewFinding {
  /** `<relecteur>:<rang>` : la remarque de diff qu'on en tire garde cet identifiant. */
  id: string
  /** Chemin relatif au dossier de la conversation relue. */
  file: string
  line: number
  endLine?: number
  severity: ReviewSeverity
  category: ReviewCategory
  title: string
  why: string
  /** Code cité, lu dans le fichier au moment du rapport ; vide si illisible. */
  code: string
}

/**
 * - `running` : le relecteur travaille ;
 * - `reported` : il a rendu ses remarques (au moins un `report_findings`, peut-être vide) ;
 * - `silent` : un tour fini sans `report_findings` (sa réponse est dans son fil) ;
 * - `failed` : la consigne n'a pas pu partir.
 */
export type ReviewStatus = 'running' | 'reported' | 'silent' | 'failed'

/**
 * Ce qui est relu (décision 7 de la fiche) ; `commit` : le dernier commit (portée d'office de la
 * fiche 265, gardée pour les relectures d'avant) ; `commits` : les commits de la conversation sur
 * la branche principale, non commité compris peut-être (portée d'office, fiche 267).
 */
export type ReviewScope = 'branch' | 'uncommitted' | 'commit' | 'commits'

/**
 * D'où part une portée `commits` (fiche 267) : la dernière relecture (`reviewed`), la création de
 * la conversation (`conversation`), la même plage relue de nouveau (`again`). `fallback` (les
 * derniers commits, à défaut) n'est plus produit depuis la fiche 333 : gardé pour les cartes
 * enregistrées avant.
 */
export type ReviewRangeOrigin = 'reviewed' | 'conversation' | 'again' | 'fallback'

/** Ce que disent d'une portée la carte et la consigne (fiche 267). */
interface RangeFacts {
  /** Portée `commits` : d'où part la plage. */
  origin?: ReviewRangeOrigin
  /** Clone superficiel : la plage part du commit frontière, l'historique d'avant manque. */
  shallow?: true
  /** Sous-modules changés, pas relus (un identifiant de commit seulement). */
  submodules?: number
  /** HEAD au départ de la relecture, toujours : la suivante part de là (`lastReviewed`). */
  reviewedHead?: string
}

/** Carte « Relecture » du fil de l'auteur : un seul élément par relecture, remplacé à chaque étape. */
export interface Review extends RangeFacts {
  /** Conversation du relecteur. */
  reviewId: string
  /**
   * Conversation relue (fiche 265). La carte est posée dans son fil et, si la relecture a été
   * demandée ailleurs (fil de sa mère), aussi dans celui-là : seules ses propres remarques
   * deviennent des remarques de diff d'une conversation. Absente des relectures d'avant (fiche 177),
   * toujours posées dans le fil de la conversation relue.
   */
  authorId?: string
  /** Titre du relecteur, agent choisi. */
  title: string
  profileLabel: string
  scope: ReviewScope
  /** Point de comparaison (commit abrégé) et branche de base, pour une branche. */
  base?: string
  baseBranch?: string
  /** Fichiers à relire au départ. */
  files: number
  /**
   * Point de comparaison du diff d'une remarque (fiche 265) : la base de la branche, le parent du
   * commit relu (l'arbre vide pour le premier commit) ; absent : le non commité, contre `HEAD`.
   */
  since?: string
  /**
   * Commit de fin relu (HEAD au départ) pour une portée commitée (fiche 267) : le diff d'une
   * remarque est celui de la portée relue (`since..head`), même si le fichier a changé depuis ;
   * absent avec du non commité (`withUncommitted`, branche, non commité) : comparé au disque.
   */
  head?: string
  /** Portée `commits` : nombre de commits relus (fiche 267). */
  commits?: number
  /** Le non commité était relu aussi (fiche 267). */
  withUncommitted?: true
  status: ReviewStatus
  findings: ReviewFinding[]
  /** Avis d'ensemble du relecteur. */
  summary?: string
  /**
   * Fin de tour sans `report_findings` (`silent`, `failed`) : la réponse du relecteur à ce tour,
   * bornée, pour qu'une relecture rendue en texte libre ne soit pas perdue.
   */
  reply?: string
  /** Le dossier a changé pendant la relecture (empreinte, décision 2). */
  changed?: true
  error?: string
  /** Ce qu'a coûté le relecteur jusque-là (fiche 109), tel que son fil le sait. */
  usage?: UsageDigest
  /**
   * Points à surveiller demandés (fiche 265) : gardés avec la relecture pour que « Relancer » les
   * renvoie, même après un redémarrage.
   */
  focus?: string
  at: number
}

/** Ce que la consigne cite du travail relu. */
export interface ReviewTarget extends RangeFacts {
  scope: ReviewScope
  /** Commit complet du point de comparaison (branche), ou le parent du commit relu (`commit`). */
  base?: string
  baseBranch?: string
  /** Branche courante relue, hors worktree (`@code-reviewer`, fiche 265). */
  branch?: string
  /**
   * Portée `commit` : le commit relu (`base` : son premier parent, absent pour le premier) ;
   * `commits` : HEAD, fin de la plage relue (`base` : son début, l'arbre vide s'il part du début).
   */
  commit?: string
  /** Portée `commits` : nombre de commits de la plage (fiche 267). */
  commits?: number
  /** Portée `commits` : le non commité est relu aussi (`git diff <base>`). */
  withUncommitted?: true
  /** Dépôt sans commit : tout est nouveau, rien à comparer. */
  noCommit?: true
  /**
   * « Faire relire… » (fiche 330) : les commits de la conversation ne sont pas relus, seulement le
   * non commité — `mixed` : des commits d'autres personnes (ou d'avant) y sont mêlés ; `noEmail` :
   * git ne dit pas l'adresse de l'utilisateur.
   */
  skipped?: 'mixed' | 'noEmail'
  /** Fichiers modifiés (`git diff --name-only`, nouveaux compris). */
  files: string[]
  /** Titre de la conversation relue. */
  authorTitle: string
}

/**
 * Ce que relirait « Faire relire… », annoncé par le dialogue avant le clic (fiche 330) ; `files`
 * à 0 : rien à relire, le bouton est désactivé.
 */
export interface ReviewScopeView {
  scope: ReviewScope
  files: number
  /** Commits relus : ceux de la conversation (`commits`), ceux de la branche (`branch`). */
  commits?: number
  /** Portée `commits` : le non commité est relu aussi. */
  withUncommitted?: true
  /** Portée `commits` : depuis la dernière relecture plutôt que depuis le début. */
  sinceReview?: true
  /** Branche relue (worktree d'une fille). */
  branch?: string
  /** Commits non relus (seulement le non commité), et pourquoi. */
  skipped?: 'mixed' | 'noEmail'
  /** Empreinte de la portée : « Lancer » la renvoie, une portée qui a changé depuis est refusée. */
  key: string
}

/** Début de la consigne : l'agent factice reconnaît une relecture à ces mots (fiche 177). */
export const REVIEW_BRIEF_LEAD = 'Code review request from Bobine.'

/**
 * Consigne fixe du relecteur : correction d'abord, simplification ensuite ; ne rien modifier ;
 * rendre les remarques par `report_findings`. `focus` : ce que l'utilisateur veut qu'on regarde.
 */
export function reviewBrief(target: ReviewTarget, focus?: string): string {
  const what =
    target.scope === 'commits' && target.base && target.commit
      ? commitsBrief(target.base, target.commit, target.commits ?? 1, !!target.withUncommitted)
      : target.scope === 'commit' && target.commit
        ? `the last commit ${target.commit} of this folder. Read it with ` +
          (target.base
            ? `\`git diff ${target.base} ${target.commit}\` (against its first parent).`
            : `\`git show ${target.commit}\` (the first commit of the repository).`)
        : target.noCommit
          ? 'every file of this folder: the repository has no commit yet, so there is nothing to ' +
            'compare with. Read the files listed below, and `git status`.'
          : target.scope === 'branch' && target.base
            ? `everything changed since commit ${target.base}${target.baseBranch ? ` (where this branch left ${target.baseBranch})` : ''}: ` +
              `the commits of this branch and the uncommitted changes. Read it with \`git diff ${target.base}\`, ` +
              'and `git status` for new files.'
            : 'the uncommitted changes of this folder. Read them with `git diff HEAD`, and `git status` ' +
              'for new files.'
  const shown = target.files.slice(0, BRIEF_FILES)
  const more = target.files.length - shown.length
  const files = [
    ...shown.map((file) => `- ${file}`),
    ...(more > 0 ? [`- … and ${more} more`] : [])
  ].join('\n')
  const notes = [
    ...(target.shallow
      ? [
          'This repository is a shallow clone: the range starts at the oldest commit available, older history is missing.'
        ]
      : []),
    ...(target.submodules
      ? [
          `${target.submodules} changed submodule(s) are not part of this review (only their commit id changed here).`
        ]
      : [])
  ]
  const noted = notes.length ? `\n\n${notes.join('\n')}` : ''
  const extra = focus?.trim()
    ? `\n\nThe user asks you to look in particular at:\n${focus.trim()}`
    : ''
  return (
    `${REVIEW_BRIEF_LEAD} Review the work of the conversation "${target.authorTitle}" before ` +
    `the user keeps or merges it.\n\n` +
    `What to review: ${what}${noted}\n\nFiles changed:\n${files}${extra}\n\n` +
    'How:\n' +
    '1. Correctness first: bugs, wrong logic, missed cases, broken error handling, security, ' +
    'races, tests that do not test what they claim. Then simplification: duplicated code, needless ' +
    'complexity, existing helpers that should be reused. Skip style nits and anything a linter ' +
    'catches.\n' +
    '2. Read the surrounding code and run read-only commands (git, tests, type checks) as needed. ' +
    'Do NOT modify, create, delete, stage or commit any file, and do not switch branches: this ' +
    'folder is the author’s working copy. The app checks that nothing changed.\n' +
    '3. Report with the `report_findings` tool of the bobine server, once, with every finding: ' +
    'file (relative to this folder), line (and endLine) in the current version of the file, ' +
    'severity (high: must fix before merging; medium: should fix; low: worth considering), ' +
    'category (correctness or simplification), a short title, and why (the concrete failure or ' +
    'cost, and the fix). Only report what you are confident about; an empty list is a valid ' +
    'answer. Your findings become comments on the diff that the user may send to the author.\n' +
    '4. Then end your turn with one or two sentences: your overall verdict.'
  )
}

/** L'arbre vide de git (SHA-1) : une plage qui part du premier commit du dépôt. */
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

/** Portée `commits` (fiche 267) : la plage, et comment la lire. */
function commitsBrief(base: string, head: string, count: number, uncommitted: boolean): string {
  const from = base === EMPTY_TREE ? 'the start of the repository' : `commit ${base}`
  const commits = count === 1 ? 'the commit' : `the ${count} commits`
  return uncommitted
    ? `${commits} made during this conversation (from ${from} to ${head}) and the uncommitted ` +
        `changes. Read everything with \`git diff ${base}\`, \`git log --oneline ${base === EMPTY_TREE ? head : `${base}..${head}`}\` ` +
        'for the commits, and `git status` for new files.'
    : `${commits} made during this conversation (from ${from} to ${head}), merges included. ` +
        `Read them with \`git diff ${base} ${head}\` and \`git log --oneline ${base === EMPTY_TREE ? head : `${base}..${head}`}\`.`
}

const isInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1

const text = (value: unknown, key: string, max: number, index: number): string => {
  if (typeof value !== 'string' || !value.trim())
    throw new Error(`findings[${index}].${key}: a non-empty string is expected`)
  return clip(value.trim(), max)
}

/** Remarque telle que l'agent l'envoie, vérifiée, sans le code (lu ensuite dans le fichier). */
export type ParsedFinding = Omit<ReviewFinding, 'id' | 'code'>

/**
 * Arguments de `report_findings`, vérifiés : une erreur claire pour l'agent plutôt qu'une remarque
 * à moitié comprise. Les chemins sont vérifiés ensuite par le main (dans le dossier).
 */
export function parseFindings(args: Record<string, unknown>): {
  findings: ParsedFinding[]
  summary?: string
} {
  const raw = args['findings']
  if (!Array.isArray(raw)) throw new Error('`findings`: an array is expected (it may be empty)')
  if (raw.length > MAX_FINDINGS)
    throw new Error(`\`findings\`: ${MAX_FINDINGS} at most; keep the most important ones`)
  const findings = raw.map((item: unknown, index): ParsedFinding => {
    if (typeof item !== 'object' || item === null)
      throw new Error(`findings[${index}]: an object is expected`)
    const f = item as Record<string, unknown>
    const file = text(f['file'], 'file', 500, index)
    if (!isInt(f['line'])) throw new Error(`findings[${index}].line: a line number (1 or more)`)
    const line = f['line']
    const endLine = f['endLine']
    if (endLine !== undefined && (!isInt(endLine) || endLine < line))
      throw new Error(`findings[${index}].endLine: a line number not before \`line\``)
    const severity = f['severity']
    if (!REVIEW_SEVERITIES.includes(severity as ReviewSeverity))
      throw new Error(`findings[${index}].severity: one of ${REVIEW_SEVERITIES.join(', ')}`)
    const category = f['category'] ?? 'correctness'
    if (!REVIEW_CATEGORIES.includes(category as ReviewCategory))
      throw new Error(`findings[${index}].category: one of ${REVIEW_CATEGORIES.join(', ')}`)
    return {
      file,
      line,
      ...(endLine !== undefined && endLine !== line ? { endLine } : {}),
      severity: severity as ReviewSeverity,
      category: category as ReviewCategory,
      title: text(f['title'], 'title', FINDING_TITLE_CHARS, index),
      why: text(f['why'], 'why', FINDING_WHY_CHARS, index)
    }
  })
  const summary = args['summary']
  if (summary !== undefined && typeof summary !== 'string')
    throw new Error('`summary`: a string is expected')
  return {
    findings,
    ...(typeof summary === 'string' && summary.trim()
      ? { summary: clip(summary.trim(), REVIEW_SUMMARY_CHARS) }
      : {})
  }
}

/** Remarques de gravité haute d'une relecture (carte, compte). */
export const severeCount = (review: Pick<Review, 'findings'>): number =>
  review.findings.filter((f) => f.severity === 'high').length

/** Remarque de diff (fiche 085) tirée d'une remarque de relecture : vue Git, sur ses lignes. */
export function findingNote(finding: ReviewFinding): DiffNote {
  return {
    id: finding.id,
    view: 'git',
    file: finding.file,
    path: finding.file,
    side: 'new',
    from: finding.line,
    to: finding.endLine ?? finding.line,
    code: finding.code,
    comment: `${finding.title}\n${finding.why}`,
    review: { severity: finding.severity, category: finding.category }
  }
}

/**
 * Remarques de toutes les relectures d'un fil, dans l'ordre. `conversationId` : seulement celles
 * qui relisent cette conversation (fiche 265 : une relecture d'un travail est aussi posée dans le
 * fil de sa mère, où ses remarques ne sont pas des remarques de diff).
 */
export function reviewFindings(
  items: readonly { kind: string; findings?: ReviewFinding[]; authorId?: string }[],
  conversationId?: string
): ReviewFinding[] {
  return items.flatMap((item) =>
    item.kind === 'review' &&
    (!conversationId || item.authorId === undefined || item.authorId === conversationId)
      ? (item.findings ?? [])
      : []
  )
}

/**
 * Un fichier à ouvrir dans la vue Git de la conversation relue (fiche 265) : celui d'une remarque,
 * sa plage de lignes, et le point relu (`Review.since`) pour une branche ou un commit.
 */
export interface DiffTarget {
  path: string
  line?: number
  endLine?: number
  since?: string
  /** Fin de la portée relue, toute commitée (`Review.head`, fiche 267) : le diff relu. */
  until?: string
}

/** Le fichier d'une remarque d'une relecture, à ouvrir. */
export const findingTarget = (
  finding: Pick<ReviewFinding, 'file' | 'line' | 'endLine'>,
  review: Pick<Review, 'since' | 'head'>
): DiffTarget => ({
  path: finding.file,
  line: finding.line,
  ...(finding.endLine ? { endLine: finding.endLine } : {}),
  ...(review.since ? { since: review.since } : {}),
  ...(review.since && review.head ? { until: review.head } : {})
})

/** Où se lit une remarque : « src/main.ts:42 », « src/main.ts:42-48 ». */
export const findingPlace = (finding: Pick<ReviewFinding, 'file' | 'line' | 'endLine'>): string =>
  `${finding.file}:${finding.line}${finding.endLine ? `-${finding.endLine}` : ''}`

/** Remarques rangées par gravité, haute d'abord, dans l'ordre du relecteur sinon. */
export function findingsBySeverity(findings: readonly ReviewFinding[]): ReviewFinding[] {
  const rank = (f: ReviewFinding) => REVIEW_SEVERITIES.indexOf(f.severity)
  return findings
    .map((finding, index) => ({ finding, index }))
    .sort((a, b) => rank(a.finding) - rank(b.finding) || a.index - b.index)
    .map((entry) => entry.finding)
}

/** Carte d'une relecture dans le fil : un seul élément par `reviewId`, remplacé à chaque étape. */
export function reduceReview(state: TranscriptState, review: Review): TranscriptState {
  const index = state.items.findLastIndex(
    (i) => i.kind === 'review' && i.reviewId === review.reviewId
  )
  const current = state.items[index]
  if (!current) {
    const item: TranscriptItem = { kind: 'review', id: state.nextId, ...review }
    return { ...state, items: [...state.items, item], nextId: state.nextId + 1 }
  }
  const items = state.items.slice()
  items[index] = { ...review, kind: 'review', id: current.id }
  return { ...state, items }
}
