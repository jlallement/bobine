/**
 * Message de commit proposé par Bobine (fiche 312, P3) : le sujet seul, en anglais, d'après les
 * fichiers cochés, au format réglé pour toute l'app (Conventional Commits, gitmoji). Et la remise au
 * format d'une réponse de l'agent (fiche 246) : complétée, jamais rejetée. Générique : aucun agent.
 */
import type { CommitFile } from './worktree-cycle'

/** Format du message, réglé dans Réglages › Général › Message de commit. */
export interface CommitStyle {
  /** `type(portée): sujet` ; sinon une phrase simple, majuscule initiale. */
  conventional: boolean
  /** Un émoji d'après le type : après les deux-points, ou en tête sans Conventional Commits. */
  gitmoji: boolean
}

/** Par défaut : Conventional Commits seul (décision D4). */
export const DEFAULT_COMMIT_STYLE: CommitStyle = { conventional: true, gitmoji: false }

/** Type déduit des fichiers (Bobine ne connaît pas l'intention). */
export type CommitKind = 'feat' | 'docs' | 'test' | 'chore'

/** Gitmoji des types Conventional Commits (gitmoji.dev). */
export const GITMOJI: Readonly<Record<string, string>> = {
  feat: '✨',
  fix: '🐛',
  docs: '📝',
  test: '✅',
  refactor: '♻️',
  perf: '⚡️',
  style: '🎨',
  build: '📦️',
  ci: '👷',
  chore: '🔧',
  revert: '⏪️'
}

/** Au-delà, le sujet change de forme (« update 5 files in src ») plutôt que d'être coupé. */
export const SUBJECT_MAX = 72
/** Noms cités au plus, puis « and N more ». */
const NAMES_MAX = 3

const DOC_FILE = /(^|\/)(docs?)\/|\.(md|mdx|markdown|txt|rst|adoc)$/i
const TEST_FILE = /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|rb)$/i
const CODE_FILE =
  /\.([cm]?[jt]sx?|vue|svelte|py|go|rs|rb|java|kt|kts|swift|c|cc|cpp|h|hpp|cs|php|scala|dart|ex|exs|lua|sh)$/i
/** Dossiers de rangement : jamais une portée à eux seuls. */
const GENERIC_DIRS = new Set([
  'src',
  'lib',
  'source',
  'sources',
  'app',
  'test',
  'tests',
  'spec',
  '__tests__',
  'docs',
  'doc',
  'internal',
  'pkg',
  'main'
])
/** Monorepos : la portée est le paquet (`packages/core/…` → `core`). */
const WORKSPACE_DIRS = new Set(['packages', 'apps', 'libs', 'crates', 'modules', 'services'])
const SCOPE = /^[a-z0-9][a-z0-9._-]*$/i

const isNew = (f: CommitFile) => f.status === 'added' || f.status === 'untracked'
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1) || path

/** `feat` s'il y a un nouveau fichier de code (hors essais) ; `docs`, `test` si tous le sont. */
export function commitKind(files: readonly CommitFile[]): CommitKind {
  if (files.length > 0 && files.every((f) => TEST_FILE.test(f.path))) return 'test'
  if (files.length > 0 && files.every((f) => DOC_FILE.test(f.path))) return 'docs'
  if (files.some((f) => isNew(f) && CODE_FILE.test(f.path) && !TEST_FILE.test(f.path))) {
    return 'feat'
  }
  return 'chore'
}

/** Dossier commun à ces chemins, en segments. */
function commonDir(paths: readonly string[]): string[] {
  const dirs = paths.map((p) => p.split('/').slice(0, -1))
  const first = dirs[0] ?? []
  let length = first.length
  for (const dir of dirs) {
    let same = 0
    while (same < Math.min(length, dir.length) && dir[same] === first[same]) same++
    length = same
  }
  return first.slice(0, length)
}

/**
 * Portée : le paquet d'un monorepo, sinon le dernier dossier commun qui n'est pas un dossier de
 * rangement (`src`, `lib`…) ; rien quand le dossier commun n'est pas net.
 */
export function commitScope(files: readonly CommitFile[]): string {
  const dir = commonDir(files.map((f) => f.path))
  if (dir.length >= 2 && WORKSPACE_DIRS.has(dir[0] ?? '')) {
    const pkg = dir[1] ?? ''
    return SCOPE.test(pkg) ? pkg : ''
  }
  for (let i = dir.length - 1; i >= 0; i--) {
    const segment = dir[i] ?? ''
    if (WORKSPACE_DIRS.has(segment)) return ''
    if (!GENERIC_DIRS.has(segment.toLowerCase())) return SCOPE.test(segment) ? segment : ''
  }
  return ''
}

/** « a », « a and b », « a, b and c ». */
const listed = (items: readonly string[]): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/**
 * Le sujet sans type : verbes par état (`add` les nouveaux, `update` les modifiés, `rename`,
 * `remove` les supprimés), trois noms au plus puis « and N more ». Trop long : « update 5 files in
 * src/panel ».
 */
export function filesSubjectLine(files: readonly CommitFile[], room = SUBJECT_MAX): string {
  if (files.length === 0) return 'update files'
  const groups: [string, CommitFile[]][] = [
    ['add', files.filter(isNew)],
    ['update', files.filter((f) => f.status === 'modified')],
    ['rename', files.filter((f) => f.status === 'renamed')],
    ['remove', files.filter((f) => f.status === 'deleted')]
  ]
  let budget = NAMES_MAX
  const parts: { verb: string; names: string[] }[] = []
  for (const [verb, list] of groups) {
    if (list.length === 0 || budget === 0) continue
    const names = list.slice(0, budget).map((f) => nameOf(f.path))
    budget -= names.length
    parts.push({ verb, names })
  }
  const shown = parts.reduce((n, p) => n + p.names.length, 0)
  const rest = files.length - shown
  const last = parts[parts.length - 1]
  if (last && rest > 0) last.names.push(`${rest} more`)
  const subject = parts.map((p) => `${p.verb} ${listed(p.names)}`).join(', ')
  if (subject.length <= room) return subject
  const verb = files.every(isNew)
    ? 'add'
    : files.every((f) => f.status === 'deleted')
      ? 'remove'
      : 'update'
  const counted = `${verb} ${files.length} files`
  const dir = commonDir(files.map((f) => f.path)).join('/')
  const inDir = dir ? `${counted} in ${dir}` : counted
  return inDir.length <= room ? inDir : counted
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Préfixe d'un message au format réglé : `feat(core): ✨ `, `✨ `, ou rien. */
function prefix(kind: string, scope: string, style: CommitStyle): string {
  const emoji = style.gitmoji ? `${GITMOJI[kind] ?? GITMOJI['chore']} ` : ''
  if (!style.conventional) return emoji
  return `${kind}${scope ? `(${scope})` : ''}: ${emoji}`
}

/**
 * Le message proposé par Bobine (fiche 312, D5) : le sujet seul, sans corps, d'après les fichiers
 * **cochés** ; `feat(core): add a.ts`, `✨ Add a.ts`, `Update a.ts`…
 */
export function proposeCommitMessage(files: readonly CommitFile[], style: CommitStyle): string {
  const kind = commitKind(files)
  const scope = commitScope(files)
  const head = prefix(kind, scope, style)
  // La portée tombe d'abord si la ligne déborde, avant de réduire les noms.
  const room = SUBJECT_MAX - [...head].length
  const subject = filesSubjectLine(files, room)
  if (!style.conventional) return `${head}${capitalize(subject)}`
  return `${head}${subject}`
}

/** Exemple du format, pour la pastille du pupitre : `type:`, `type: ✨`, `✨ Aa`, `Aa`. */
export function formatSample(style: CommitStyle): string {
  if (style.conventional) return style.gitmoji ? 'type: ✨' : 'type:'
  return style.gitmoji ? '✨ Aa' : 'Aa'
}

/** `type(portée)!: reste` : le type d'un sujet Conventional Commits, s'il en a un. */
const CONVENTIONAL = /^([a-z]+)(\([^()\n]*\))?(!)?: ?(.*)$/i
/** Un émoji (ou un code `:sparkles:`) en tête du texte. */
const LEADING_EMOJI = /^(\p{Extended_Pictographic}|:[a-z0-9_+-]+:)/u

/**
 * Réponse de l'agent remise au format réglé (fiche 312, P3) : le type ajouté s'il manque (avec
 * Conventional Commits), le gitmoji ajouté s'il manque (avec gitmoji). Rien n'est retiré, ni le
 * corps, ni un type ou un émoji que le réglage ne demande pas : une réponse hors format est
 * complétée, jamais rejetée.
 */
export function conformCommitMessage(
  message: string,
  files: readonly CommitFile[],
  style: CommitStyle
): string {
  const text = message.replace(/\r\n/g, '\n').trim()
  if (!text) return text
  const breakAt = text.indexOf('\n')
  let subject = breakAt < 0 ? text : text.slice(0, breakAt)
  const body = breakAt < 0 ? '' : text.slice(breakAt)
  const typed = CONVENTIONAL.exec(subject)
  if (typed) {
    const [, type = '', scope = '', bang = '', rest = ''] = typed
    let tail = rest.trimStart()
    if (style.gitmoji && !LEADING_EMOJI.test(tail)) {
      tail = `${GITMOJI[type.toLowerCase()] ?? GITMOJI['chore']} ${tail}`
    }
    subject = `${type}${scope}${bang}: ${tail}`
  } else if (style.conventional) {
    const kind = commitKind(files)
    const scope = commitScope(files)
    let tail = subject
    let emoji = ''
    const lead = LEADING_EMOJI.exec(tail)
    if (lead) {
      emoji = `${lead[0]} `
      tail = tail.slice(lead[0].length).trimStart()
    } else if (style.gitmoji) emoji = `${GITMOJI[kind]} `
    // Minuscule initiale, sauf un sigle (« README », « API »).
    if (/^\p{Lu}\p{Ll}/u.test(tail)) tail = tail.charAt(0).toLowerCase() + tail.slice(1)
    subject = `${kind}${scope ? `(${scope})` : ''}: ${emoji}${tail}`
  } else if (style.gitmoji && !LEADING_EMOJI.test(subject)) {
    subject = `${GITMOJI[commitKind(files)]} ${subject}`
  }
  return `${subject}${body}`
}

/** La consigne de format envoyée à l'agent (en anglais, ADR-0014). */
export function styleInstruction(style: CommitStyle): string {
  const shape = style.conventional
    ? 'use Conventional Commits in English (type(scope): subject)'
    : 'write the subject as a plain English sentence starting with a capital letter, without a type prefix'
  const emoji = style.gitmoji
    ? style.conventional
      ? ', with a gitmoji right after the colon (feat: ✨ add …)'
      : ', starting with a gitmoji (✨ Add …)'
    : ''
  return `${shape}${emoji}`
}
