/**
 * Ce que relit le Code reviewer (fiches 177, 265, 267, 330) : lu dans git, sans rien modifier. Une
 * seule portée, quel que soit le chemin (« Faire relire… », `@code-reviewer` tapé dans la saisie,
 * `start_child` de l'agent, « Relancer ») — fiche 333 : avant, le mode d'office (`auto`) relisait
 * encore une branche contre sa base, ou à défaut les 5 derniers commits, de n'importe qui.
 *
 * - Un travail dans un worktree : tout depuis le départ de sa branche (`merge-base` avec sa
 *   branche de base, sinon son commit de départ), commits **et** modifications non commitées.
 * - Sinon (fiche 330, recette de la 1.4.0-rc.2 : « rien à relire » juste après un commit) : les
 *   commits faits depuis le début de la conversation (ou la dernière relecture, fiche 267) et le
 *   non commité — jamais une branche contre sa base, jamais les derniers commits d'avant. La plage
 *   n'est gardée que si **tous** ses commits, fusions comprises, sont de l'utilisateur
 *   (`user.email`) et d'après le début : un `git pull` qui fusionne le travail d'un collègue, ou
 *   une adresse inconnue, et seul le non commité est relu (`skipped` le dit).
 *
 * Les sous-modules changés ne sont pas relus (un seul identifiant de commit) : comptés à part. Une
 * commande git qui échoue ou dépasse son délai fait échouer la portée (`ReviewListError`), jamais
 * « rien à relire ». Les révisions qui viennent d'ailleurs (base d'un worktree, branche de base,
 * dernier commit relu) passent après `--end-of-options`.
 */
import { EMPTY_TREE, type ReviewRangeOrigin, type ReviewTarget } from '@shared/review'
import type { Run } from '../simulator/run'

export interface TargetSource {
  workspace: string
  title: string
  /** Worktree du travail relu (fiche 036) ; absent : un dossier ordinaire. */
  worktree?: { base: string; baseBranch?: string } | undefined
  /** Création de la conversation relue (ms) : ses commits sont ceux d'après (fiche 267). */
  startedAt?: number | undefined
  /** HEAD relu par la dernière relecture finie de cette conversation (fiche 267). */
  lastReviewed?: string | undefined
}

/** Une commande git indispensable à la portée a échoué (délai dépassé, dépôt abîmé). */
export class ReviewListError extends Error {}

const text = (buffer: Buffer) => buffer.toString('utf8')
const lines = (output: string) => output.split('\n').filter(Boolean)
const unique = (files: string[]) => [...new Set(files)]
const COMMIT_ID = /^[0-9a-f]{4,64}$/

/** `undefined` : la commande a échoué ; `must` : elle doit réussir, sinon `ReviewListError`. */
type Read = (args: string[], must?: boolean) => Promise<string | undefined>

export async function reviewTarget(run: Run, author: TargetSource): Promise<ReviewTarget> {
  const read: Read = async (args, must = false) => {
    const result = await run('git', args, { cwd: author.workspace, timeoutMs: 30_000 })
    if (result.code === 0) return text(result.stdout)
    if (must || result.timedOut) throw new ReviewListError(`git ${args[0]}: ${result.stderr}`)
    return undefined
  }
  const authorTitle = author.title
  const untracked = lines((await read(['ls-files', '--others', '--exclude-standard'], true)) ?? '')
  const head = (await read(['rev-parse', '--verify', '--quiet', 'HEAD']))?.trim()
  // Dépôt sans commit : tout est nouveau, rien à comparer (la consigne le dit, sans `git diff`).
  if (!head) {
    const staged = lines(
      (await read(['diff', '--name-only', '--relative', '--cached'], true)) ?? ''
    )
    return {
      scope: 'uncommitted',
      files: unique([...staged, ...untracked]),
      noCommit: true,
      authorTitle
    }
  }
  const changedFiles = (revisions: string[]) => changedIn(read, revisions)
  const { worktree } = author
  if (worktree) {
    const merged = worktree.baseBranch
      ? await read(['merge-base', '--end-of-options', 'HEAD', worktree.baseBranch])
      : undefined
    const base = merged?.trim() || worktree.base
    const changed = await changedFiles([base])
    return {
      scope: 'branch',
      base,
      ...(worktree.baseBranch ? { baseBranch: worktree.baseBranch } : {}),
      files: unique([...changed.files, ...untracked]),
      ...submodules(changed.skipped),
      reviewedHead: head,
      authorTitle
    }
  }
  const tracked = await changedFiles(['HEAD'])
  const uncommitted = unique([...tracked.files, ...untracked])
  const plain = (): ReviewTarget => ({
    scope: 'uncommitted',
    files: uncommitted,
    ...submodules(tracked.skipped),
    reviewedHead: head,
    authorTitle
  })
  const range = await conversationRange(read, head, author, uncommitted.length > 0)
  if (!range) return plain()
  const skipped = await allOurs(read, range.base, head, author.startedAt)
  if (skipped) return { ...plain(), skipped }
  const changed = await changedFiles(range.withUncommitted ? [range.base] : [range.base, head])
  return {
    scope: 'commits',
    base: range.base,
    commit: head,
    commits: range.commits,
    origin: range.origin,
    ...(range.shallow ? { shallow: true as const } : {}),
    ...(range.withUncommitted ? { withUncommitted: true as const } : {}),
    files: unique([...changed.files, ...(range.withUncommitted ? untracked : [])]),
    ...submodules(changed.skipped),
    reviewedHead: head,
    authorTitle
  }
}

/** Commits de la plage regardés au plus ; au-delà, elle n'est pas retenue. */
const OURS_MAX_COMMITS = 500

/**
 * `undefined` : tous les commits de `base..head`, tous parents suivis, sont de l'utilisateur
 * (`user.email`) et d'après le début de la conversation ; sinon pourquoi la plage n'est pas
 * retenue (fiche 330) : `noEmail` (adresse inconnue), `mixed` (un commit d'un autre, d'avant, ou
 * trop de commits pour le dire).
 */
async function allOurs(
  read: Read,
  base: string,
  head: string,
  startedAt: number | undefined
): Promise<'noEmail' | 'mixed' | undefined> {
  const me = (await read(['config', '--get', 'user.email']))?.trim().toLowerCase()
  if (!me) return 'noEmail'
  if (startedAt === undefined) return 'mixed'
  const start = Math.floor(startedAt / 1000)
  const log = lines(
    (await read(
      [
        'log',
        `--max-count=${OURS_MAX_COMMITS + 1}`,
        '--format=%ct %ae',
        '--end-of-options',
        base === EMPTY_TREE ? head : `${base}..${head}`,
        '--'
      ],
      true
    )) ?? ''
  )
  if (log.length > OURS_MAX_COMMITS) return 'mixed'
  const ours = log.every((line) => {
    const [time = '0', email = ''] = line.split(' ')
    return Number(time) > start && email.toLowerCase() === me
  })
  return ours ? undefined : 'mixed'
}

const submodules = (count: number): Pick<ReviewTarget, 'submodules'> =>
  count > 0 ? { submodules: count } : {}

/**
 * Fichiers changés depuis `revisions` (`git diff --raw`), sans les sous-modules : leur « diff »
 * n'est qu'un identifiant de commit, le relecteur ne peut pas le relire d'ici (revue QA de la
 * fiche 267) ; comptés à part.
 */
async function changedIn(
  read: Read,
  revisions: string[]
): Promise<{ files: string[]; skipped: number }> {
  const raw = lines(
    (await read(['diff', '--raw', '--relative', '--end-of-options', ...revisions, '--'], true)) ??
      ''
  )
  const files: string[] = []
  let skipped = 0
  for (const line of raw) {
    // « :100644 100644 a b M\tchemin » ; renommé : « …\tancien\tnouveau ».
    const [meta = '', ...paths] = line.split('\t')
    const path = paths.at(-1)
    if (!path) continue
    const [oldMode, newMode] = meta.slice(1).split(' ')
    if (oldMode === '160000' || newMode === '160000') skipped++
    else files.push(path)
  }
  return { files, skipped }
}

/** Commits de la conversation remontés au plus (premier parent) ; au-delà, coupé là. */
export const RANGE_MAX_COMMITS = 50

interface LogEntry {
  sha: string
  time: number
  email: string
  parents: string[]
}

type Range = {
  base: string
  commits: number
  origin: ReviewRangeOrigin
  withUncommitted: boolean
  shallow?: true
}

/**
 * Les commits de la conversation sur la branche principale (fiche 267, N1), en suivant le premier
 * parent depuis HEAD, 50 au plus :
 * - depuis le dernier HEAD relu, s'il est un ancêtre de HEAD et en est un autre (`reviewed`) ;
 * - sinon, ceux faits depuis la création de la conversation (date du commit postérieure, à la
 *   seconde) **et**, quand l'adresse de l'utilisateur (`git config user.email`) est connue, par
 *   lui : un commit d'un autre (un `git pull`) arrête la plage (`conversation`) ;
 * - tout est déjà relu jusqu'à HEAD : la même plage, relue de nouveau (`again`) ; avec du non
 *   commité (`dirty`), le non commité seul (`undefined`) ;
 * - sans commit de la conversation : aucune plage (`undefined`), jamais les derniers commits
 *   d'avant (fiches 330, 333).
 */
async function conversationRange(
  read: Read,
  head: string,
  author: TargetSource,
  dirty: boolean
): Promise<Range | undefined> {
  const log: LogEntry[] = lines(
    (await read(
      [
        'log',
        '--first-parent',
        `--max-count=${RANGE_MAX_COMMITS + 1}`,
        '--format=%H %ct %ae %P',
        '--end-of-options',
        head,
        '--'
      ],
      true
    )) ?? ''
  ).map((line) => {
    const [sha = '', time = '0', email = '', ...parents] = line.split(' ')
    return { sha, time: Number(time), email: email.toLowerCase(), parents }
  })
  if (log.length === 0) return undefined
  const reviewed = author.lastReviewed
  if (reviewed === head && dirty) return undefined
  const me = (await read(['config', '--get', 'user.email']))?.trim().toLowerCase()
  const start = author.startedAt !== undefined ? Math.floor(author.startedAt / 1000) : undefined
  // Dates de git à la seconde : un commit de la même seconde que la création compte d'avant.
  const ours = (c: LogEntry) =>
    start !== undefined && c.time > start && (!me || !c.email || c.email === me)
  const reviewedAt =
    reviewed && COMMIT_ID.test(reviewed) ? log.findIndex((c) => c.sha === reviewed) : -1
  let cut: number | undefined
  let origin: ReviewRangeOrigin = 'conversation'
  if (reviewedAt > 0) {
    cut = reviewedAt
    origin = 'reviewed'
  } else if (start !== undefined) {
    const first = log.findIndex((c) => !ours(c))
    if (first !== 0) {
      cut = first === -1 ? log.length : first
      origin = reviewed === head ? 'again' : 'conversation'
    }
  }
  if (cut === undefined) return undefined
  cut = Math.min(cut, RANGE_MAX_COMMITS)
  return rangeFrom(read, head, log, cut, { origin, dirty })
}

/**
 * La base de la plage `log[0..cut)` : le commit d'après, sinon le parent du dernier ; remontée au
 * premier commit, l'arbre vide — sauf dans un clone superficiel, où elle part du commit frontière
 * (`shallow`). Une plage réduite à un commit de fusion : contre son premier parent, ce que la fusion
 * apporte (fiche 333 : l'élargir au point commun de ses parents y ajoutait des commits d'avant la
 * conversation, et `allOurs` refusait alors toute la plage).
 */
async function rangeFrom(
  read: Read,
  head: string,
  log: LogEntry[],
  cut: number,
  context: { origin: ReviewRangeOrigin; dirty: boolean }
): Promise<Range | undefined> {
  const inRange = log.slice(0, cut)
  const last = inRange[inRange.length - 1]
  let base = log[cut]?.sha ?? last?.parents[0]
  let shallow: true | undefined
  if (!base && last) {
    const isShallow = (await read(['rev-parse', '--is-shallow-repository']))?.trim() === 'true'
    if (isShallow) {
      inRange.pop()
      base = last.sha
      shallow = true
      if (inRange.length === 0) return undefined
    } else base = EMPTY_TREE
  }
  if (!base) return undefined
  const counted = (
    await read([
      'rev-list',
      '--count',
      '--end-of-options',
      base === EMPTY_TREE ? head : `${base}..${head}`
    ])
  )?.trim()
  return {
    base,
    commits: Number(counted) || inRange.length,
    origin: context.origin,
    withUncommitted: context.dirty,
    ...(shallow ? { shallow } : {})
  }
}
