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

/** Documentation : son extension, ou un dossier `docs/` à la racine hors code (revue B, 7). */
const DOC_EXT = /\.(md|mdx|markdown|rst|adoc)$/i
const DOC_DIR = /^docs?\//i
const TEST_FILE =
  /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|rb)$|(^|\/)test_[^/]+\.py$|[A-Za-z0-9]Tests?\.(java|kt|swift|cs)$/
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
  'internal',
  'pkg',
  'main'
])
/** Monorepos : la portée est le paquet (`packages/core/…` → `core`). */
const WORKSPACE_DIRS = new Set(['packages', 'apps', 'libs', 'crates', 'modules', 'services'])
const SCOPE = /^[a-z0-9][a-z0-9._-]*$/i

const isNew = (f: CommitFile) => f.status === 'added' || f.status === 'untracked'
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1) || path

const isDoc = (path: string) =>
  DOC_EXT.test(path) || (DOC_DIR.test(path) && !CODE_FILE.test(path) && !TEST_FILE.test(path))

/** `feat` s'il y a un nouveau fichier de code (hors essais) ; `docs`, `test` si tous le sont. */
export function commitKind(files: readonly CommitFile[]): CommitKind {
  if (files.length > 0 && files.every((f) => TEST_FILE.test(f.path))) return 'test'
  if (files.length > 0 && files.every((f) => isDoc(f.path))) return 'docs'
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
  const parts: { verb: string; names: string[]; left: number }[] = []
  for (const [verb, list] of groups) {
    if (list.length === 0) continue
    const names = list.slice(0, budget).map((f) => nameOf(f.path))
    budget -= names.length
    parts.push({ verb, names, left: list.length - names.length })
  }
  // « and N more » seulement pour des fichiers du même état que le dernier cité (chasse 1.4, F4) :
  // jamais « add a, b, c and 2 more » quand les 2 sont modifiés ou supprimés.
  const listedParts = parts.filter((p) => p.names.length > 0)
  const last = listedParts[listedParts.length - 1]
  const rest = parts.reduce((n, p) => n + p.left, 0)
  const honest = rest === 0 || (last !== undefined && last.left === rest)
  if (last && rest > 0 && honest) last.names.push(`${rest} more`)
  const subject = listedParts.map((p) => `${p.verb} ${listed(p.names)}`).join(', ')
  if (honest && subject.length <= room) return subject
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
  // Une portée qui répète le type (`docs(docs):`) ne dit rien.
  const scope = commitScope(files) === kind ? '' : commitScope(files)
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

/**
 * `type(portée)!: reste` : le type d'un sujet Conventional Commits, s'il en a un. Les deux-points
 * sont suivis d'une espace (ou finissent le sujet) : `https://…` n'est pas un type (revue B, 7).
 */
// Seulement les types connus : « Note: tweak » ou « Update: README » ne sont pas des types
// (seconde revue B, 7).
const CONVENTIONAL = new RegExp(
  `^(${Object.keys(GITMOJI).join('|')})(\\([^()\\n]*\\))?(!)?:(?:\\s+(.*))?$`,
  'i'
)
/**
 * Un émoji en tête, entier : sélecteur de variante (U+FE0F) et séquences ZWJ compris, ou un code
 * `:sparkles:`.
 */
const LEADING_EMOJI =
  /^(?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*|:[a-z0-9_+-]+:)/u

/** Le type d'un gitmoji connu (`♻️` → `refactor`), sélecteur de variante ignoré. */
function typeOfEmoji(emoji: string): string | undefined {
  const bare = emoji.replace(/\uFE0F/g, '')
  return Object.entries(GITMOJI).find(([, e]) => e.replace(/\uFE0F/g, '') === bare)?.[0]
}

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
  // Le sujet seul (D5, revue C) : la première ligne non vide ; le corps n'est pas gardé.
  let subject =
    text
      .split('\n')
      .find((line) => line.trim())
      ?.trim() ?? ''
  // `✨ feat: add x` : l'émoji passe après le type, jamais un second type (revue B, 7).
  const lead = LEADING_EMOJI.exec(subject)
  const after = lead ? subject.slice(lead[0].length).trimStart() : ''
  if (lead && CONVENTIONAL.test(after)) subject = after.replace(/:\s*/, `: ${lead[0]} `)
  const typed = CONVENTIONAL.exec(subject)
  if (typed) {
    const [, type = '', scope = '', bang = '', rest = ''] = typed
    let tail = rest.trimStart()
    if (style.gitmoji && !LEADING_EMOJI.test(tail)) {
      tail = `${GITMOJI[type.toLowerCase()] ?? GITMOJI['chore']} ${tail}`
    }
    subject = `${type}${scope}${bang}: ${tail}`
  } else if (style.conventional) {
    let tail = subject
    let emoji = ''
    const head = LEADING_EMOJI.exec(tail)
    if (head) {
      emoji = `${head[0]} `
      tail = tail.slice(head[0].length).trimStart()
    }
    const kind = (head && typeOfEmoji(head[0])) || commitKind(files)
    const scope = commitScope(files) === kind ? '' : commitScope(files)
    if (!head && style.gitmoji) emoji = `${GITMOJI[kind] ?? GITMOJI['chore']} `
    // Minuscule initiale, sauf un sigle (« README », « API »).
    if (/^\p{Lu}\p{Ll}/u.test(tail)) tail = tail.charAt(0).toLowerCase() + tail.slice(1)
    subject = `${kind}${scope ? `(${scope})` : ''}: ${emoji}${tail}`
  } else if (style.gitmoji && !LEADING_EMOJI.test(subject)) {
    subject = `${GITMOJI[commitKind(files)]} ${subject}`
  }
  return subject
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
