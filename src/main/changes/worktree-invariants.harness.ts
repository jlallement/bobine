/**
 * Fiche 316 : le monde de l'essai d'invariants au hasard (graine fixe), partagé par les quatre
 * fichiers `worktree-invariants-*.test.ts` lancés en parallèle. Dépôts jetables, configuration git
 * globale vide, distant `--bare` local, faux `gh` (jamais GitHub).
 *
 * Avant et après chaque opération de Bobine, par **identité** (revue A) :
 *   1. tout commit atteignable par une branche locale, une étiquette ou la tête d'un worktree tenu
 *      l'est encore, sauf ceux annoncés (ensemble de hash) et confirmés — les branches de suivi
 *      `origin/*` ne gardent rien ;
 *   2. aucune référence du distant n'a disparu ni reculé, sans exception (ADR-0083, ADR-0084) ;
 *   3. aucune branche locale n'a disparu, sauf la branche `bobine/…` du worktree supprimé ;
 *   4. aucun fichier (non commité, ignoré, ou du dossier principal) n'a disparu ni changé, sauf ceux
 *      annoncés et confirmés.
 * Une opération refusée est permise (« dans le doute, refuser ») ; une exception qui n'est pas un
 * refus de Bobine (TypeError…) fait échouer l'essai.
 * Les gestes de l'agent (commits, branches, tête détachée, poussées, fichiers) ne sont pas vérifiés.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import type { Run } from '../simulator/run'
import { gitCommand, queuedGit } from '../git/git-queue'
import { nativeGitPath, samePath } from '../git/git-platform'
import { launchSystem, type ProcessSystem } from '../process-launch'
import { gitPath, inWorktrees, related, within } from './worktree-invariants-paths'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'
import { measureLoss, type Loss } from './worktree-loss'
import { findOrphans, removeOrphan } from './worktree-orphans'
import { Worktrees, type HeldWorktree, type WorktreeInfo } from './worktrees'
import { removeDeletedWorktree } from '../conversations/worktree-holding'
import { FolderPush } from './folder-push'
import { pushStep } from './worktree-invariants-push.harness'
import type { Conversation } from '../conversations/conversation'

/** Configuration git globale vide (jamais celle de l'utilisateur). */
export function isolatedGit(): string {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'inv-316-config-')))
  writeFileSync(
    join(home, 'gitconfig'),
    '[user]\n\tname = t\n\temail = t@example.invalid\n[protocol "file"]\n\tallow = always\n'
  )
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
  return home
}

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tryGit = (cwd: string, ...args: string[]): string | undefined => {
  try {
    return git(cwd, ...args)
  } catch {
    return undefined
  }
}

/**
 * Suivi par le dépôt de `cwd` et inchangé ? Un fichier d'un dépôt imbriqué n'y est pas suivi, alors
 * que `status --porcelain -- fichier` y est vide (le dépôt entier y est `?? depot/`) : `ls-files`.
 */
function trackedUnchanged(cwd: string, spec: string): boolean {
  if (tryGit(cwd, 'ls-files', '--error-unmatch', '--', spec) === undefined) return false
  return !git(cwd, 'status', '--porcelain', '--', spec)
}

/** Ce qu'un contre-essai retire de l'annonce lue par le harnais (`PlayOptions.forget`). */
export type Forgotten = 'repos' | 'submodules' | 'ignored'

/**
 * Contre-essai : l'annonce privée d'une part, et de tout ce qui la nomme ailleurs (un dépôt
 * imbriqué ou un sous-module est aussi une entrée `?? depot/` ou ` M sub` du worktree, qui suffit
 * à couvrir le dossier). Le harnais doit alors voir la perte.
 */
function forget(loss: Loss, parts: readonly Forgotten[] = []): Loss {
  if (parts.length === 0) return loss
  const dirs = [
    ...(parts.includes('repos') ? loss.repos : []),
    ...(parts.includes('submodules') ? loss.submodules : [])
  ].map((r) => r.path)
  const named = (entry: string) => dirs.includes(entry.replace(/^.. /, '').replace(/\/+$/, ''))
  return {
    ...loss,
    repos: parts.includes('repos') ? [] : loss.repos,
    submodules: parts.includes('submodules') ? [] : loss.submodules,
    changes: loss.changes.filter((e) => !named(e)),
    ignored: parts.includes('ignored') ? [] : loss.ignored.filter((e) => !named(e))
  }
}

/** Tirage reproductible (mulberry32). */
function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Graines jouées. `BOBINE_INVARIANTS=all` (la nuit, avant un tag) : 16 graines fixes réparties en
 * quatre parts ; sinon (chaque `verify`) : une graine tournante par part, tirée du commit et écrite
 * dans le journal pour la rejouer, plus la graine 3, rouge sur la 1.4 d'avant la fiche 316.
 */
export function seedsFor(part: number): number[] {
  if (process.env['BOBINE_INVARIANTS'] === 'all') return [1, 2, 3, 4].map((i) => part * 4 + i)
  const forced = Number(process.env['BOBINE_INVARIANT_SEED'])
  if (Number.isInteger(forced) && forced > 0) return part === 0 ? [forced] : []
  const head =
    process.env['GITHUB_SHA'] ?? tryGit(process.cwd(), 'rev-parse', 'HEAD') ?? `${Date.now()}`
  const rotating = (parseInt(head.slice(part * 6, part * 6 + 6), 16) % 100_000) + 1000
  // Écrite dans le journal : `BOBINE_INVARIANT_SEED=<graine>` la rejoue seule.
  console.log(`invariants 316, part ${part} : graine tournante ${rotating}`)
  return part === 0 ? [3, rotating] : [rotating]
}

interface Conv {
  id: string
  title: string
  workspace: string
  worktree?: WorktreeInfo
  /** À la corbeille : tient encore son worktree, sans vue. */
  trashed?: boolean
}

/** Ce que l'utilisateur a vu et confirmé pendant une opération de Bobine. */
interface Allowed {
  commits: Set<string>
  files: Set<string>
  /** Préfixes de dossiers effacés annoncés (régénérables, dossier entier). */
  dirs: Set<string>
  branches: Set<string>
  /** Fichiers que l'agent a réécrits après l'affichage (revue B v3 D1) : jamais effacés. */
  rewritten: Set<string>
}

/** Bilan d'une graine : opérations réussies et refusées, défauts relevés. */
export interface Outcome {
  errors: string[]
  log: string[]
  done: Record<string, number>
  refused: Record<string, number>
}

/**
 * Pas vert à vide (revue A v3, H1) : sur une part, plus d'une opération de Bobine réussie, dont au
 * moins une qui supprime (nettoyer, supprimer, orphelin, fermeture). Rend ce qui manque, ou rien.
 */
export function notExercised(outcomes: readonly Outcome[]): string | undefined {
  if (outcomes.length === 0) return undefined
  const done = (kind?: string) =>
    outcomes.reduce(
      (sum, o) =>
        sum +
        Object.entries(o.done)
          .filter(([k]) => kind === undefined || k === kind)
          .reduce((a, [, b]) => a + b, 0),
      0
    )
  if (done() < 2) return `${done()} opération réussie seulement`
  const removals = ['nettoyer', 'supprimer', 'orphelin', 'fermeture'].reduce(
    (sum, kind) => sum + done(kind),
    0
  )
  if (removals === 0) return 'aucune suppression réussie'
  // Les 16 graines (la nuit, avant un tag) : au moins une poussée de la vue Git réussie (fiche 312).
  return outcomes.length >= 4 && done('pousser') === 0 ? 'aucune poussée réussie' : undefined
}

/** `content` est-il, à ce chemin, dans une entrée de `git stash` du dépôt (suivi ou non suivi) ? */
function inStash(root: string, file: string, content: string, system: ProcessSystem): boolean {
  const path = gitPath(relative(root, file), system)
  if (path.startsWith('..')) return false
  const entries = (tryGit(root, 'stash', 'list', '--format=%H') ?? '').split('\n').filter(Boolean)
  return entries.some((hash) =>
    [`${hash}:${path}`, `${hash}^3:${path}`].some((spec) => {
      try {
        return (
          execFileSync('git', ['show', spec], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore']
          }) === content
        )
      } catch {
        return false
      }
    })
  )
}

/**
 * Commits gardés (revue A v3, H1) : branches, étiquettes, journaux (`--reflog`, tous les
 * worktrees), `refs/stash`, têtes de **tous** les worktrees (orphelins compris), et les commits
 * des sous-modules peuplés, où qu'ils soient.
 */
function reachableIn(root: string): Set<string> {
  // Têtes lues dans `worktree list` (une ligne `HEAD` par worktree), pas un `rev-parse` chacun :
  // sous Windows, chaque processus git compte (fiche 316, délais de la part 3).
  const entries = (tryGit(root, 'worktree', 'list', '--porcelain') ?? '')
    .split('\n\n')
    .map((block) => ({
      path: /^worktree (.+)$/m.exec(block)?.[1],
      head: /^HEAD ([0-9a-f]+)$/m.exec(block)?.[1]
    }))
    .filter((e): e is { path: string; head: string | undefined } => !!e.path && existsSync(e.path))
  const worktreePaths = entries.map((e) => e.path)
  // Branche sans commit : `HEAD 000…` (là où `rev-parse HEAD` échouait).
  const heads = entries.flatMap((e) => (e.head && !/^0+$/.test(e.head) ? [e.head] : []))
  const stash = tryGit(root, 'rev-parse', '--verify', '--quiet', 'refs/stash')
  const listed = git(
    root,
    'rev-list',
    '--branches',
    '--tags',
    '--reflog',
    ...heads,
    ...(stash ? [stash] : []),
    '--'
  )
  const found = new Set(listed.split('\n').filter(Boolean))
  for (const dir of worktreePaths) {
    for (const line of (tryGit(dir, 'submodule', 'status', '--recursive') ?? '').split('\n')) {
      const sub = /^[ +U]?[0-9a-f]+ (.+?)(?: \([^()]*\))?$/.exec(line)?.[1]
      if (!sub) continue
      const inSub = tryGit(join(dir, sub), 'rev-list', 'HEAD', '--branches', '--reflog', '--')
      for (const c of (inSub ?? '').split('\n').filter(Boolean)) found.add(c)
    }
  }
  return found
}
/** Commit de fusion que Bobine a récrit (`mergeIntoBase`) : son jumeau inversé reste gardé. */
function rewrittenKept(root: string, commit: string): boolean {
  const [tree, first, second, ...more] = (
    tryGit(root, 'log', '-1', '--format=%T %P', commit) ?? ''
  ).split(' ')
  if (!tree || !first || !second || more.length > 0) return false
  const twins = tryGit(root, 'log', '--format=%T %P', '--branches', `^${first}`, `^${second}`)
  return (twins ?? '').split('\n').includes(`${tree} ${second} ${first}`)
}

/** Un refus de Bobine (texte dit à l'utilisateur), pas une erreur de programmation. */
function isRefusal(error: unknown): boolean {
  return (
    error instanceof Error &&
    !(error instanceof TypeError) &&
    !(error instanceof ReferenceError) &&
    !(error instanceof RangeError) &&
    !(error instanceof SyntaxError)
  )
}

/** Réglages d'essai du harnais (le jeu normal n'en passe aucun). */
export interface PlayOptions {
  /** Clés de chemins d'un autre système : `windows` rejoue sur un Mac les comparaisons de Windows. */
  paths?: ProcessSystem
  /** Contre-essai : le harnais oublie ces parts de l'annonce ; il doit voir la perte. */
  forget?: readonly Forgotten[]
}

export async function playSeed(
  seed: number,
  steps: number,
  options: PlayOptions = {}
): Promise<Outcome> {
  const paths = options.paths ?? launchSystem()
  const pick = random(seed)
  const any = <T>(list: readonly T[]): T | undefined =>
    list.length ? list[Math.floor(pick() * list.length)] : undefined
  const temp = (prefix: string) => realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  const root = temp('inv-316-')
  const bare = temp('inv-316-bare-')
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  // Un sous-module une graine sur trois (revue A D3, D4).
  const withSub = seed % 3 === 0
  writeFileSync(join(root, 'README.md'), 'un\n')
  writeFileSync(join(root, '.gitignore'), '*.local\ndata/\nnode_modules/\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'config', 'gc.auto', '0')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  if (withSub) {
    const sub = temp('inv-316-sub-')
    writeFileSync(join(sub, 's.txt'), 's\n')
    // Le sous-module ignore ses propres fichiers (revue A v3 P2).
    writeFileSync(join(sub, '.gitignore'), '*.local\n')
    git(sub, 'init', '-q', '-b', 'main')
    git(sub, 'add', '.')
    git(sub, 'commit', '-q', '-m', 's')
    git(root, 'submodule', 'add', '-q', sub, 'sub')
    git(root, 'commit', '-q', '-m', 'sous-module')
  }
  git(root, 'remote', 'add', 'origin', bare)
  git(root, 'push', '-q', '-u', 'origin', 'main')
  // La branche d'un collègue, poussée, qui a eu une PR fusionnée (revue P2).
  git(root, 'switch', '-q', '-c', 'develop')
  writeFileSync(join(root, 'dev.txt'), 'dev\n')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'develop')
  git(root, 'push', '-q', 'origin', 'develop')
  git(root, 'switch', '-q', 'main')
  // Revue finale A 2 (G1) : un worktree de l'utilisateur, en tête détachée, rangé ailleurs (disque
  // débranché) : il reste enregistré, avec sa tête, après toute opération sur un autre worktree.
  const away = temp('inv-316-ailleurs-')
  const absent = join(away, 'hotfix')
  git(root, 'worktree', 'add', '-q', '--detach', absent)
  writeFileSync(join(absent, 'correctif.txt'), 'correctif\n')
  git(absent, 'add', '.')
  git(absent, 'commit', '-q', '-m', 'correctif en tête détachée')
  const absentHead = git(absent, 'rev-parse', 'HEAD')
  renameSync(absent, `${absent}-range`)
  // Une branche locale de l'utilisateur (revue A D5).
  git(root, 'branch', 'feature')
  // Un dossier ignoré du même nom dans le dossier principal (revue A D1).
  mkdirSync(join(root, 'data'))

  const convs: Conv[] = [{ id: 'racine', title: 'Racine', workspace: root }]
  const held = (): HeldWorktree[] =>
    convs.flatMap((c) => (c.worktree ? [{ id: c.id, worktree: c.worktree }] : []))
  // Faux `gh` : connecté ; « PR fusionnée » = la tête distante de la branche extraite.
  const fakeGh: Run = async (file, args, options) => {
    if (file !== '/faux/gh') return gitCommand(file, args, options)
    if (args[0] === 'pr' && args[1] === 'create') {
      return { code: 0, stdout: Buffer.from('https://github.com/o/r/pull/1\n'), stderr: '' }
    }
    return { code: 0, stdout: Buffer.alloc(0), stderr: '' }
  }
  const run = queuedGit(fakeGh)
  const worktrees = new Worktrees(run, 'git', { held })
  const cycle = new WorktreeCycle(run, { gh: () => '/faux/gh' })
  const byId = (id: string) => convs.find((c) => c.id === id)
  const targetOf = (c: Conv): CycleTarget | null => {
    if (!c.worktree || c.trashed) return null
    const other = convs.find((o) => o !== c && !o.trashed && o.worktree?.path === c.worktree?.path)
    return {
      id: c.id,
      title: c.title,
      workspace: c.workspace,
      worktree: c.worktree,
      ...(other ? { sharedWith: other.title } : {})
    }
  }
  const mergedHead = (id: string): string | undefined => {
    const c = byId(id)
    if (!c?.worktree || !existsSync(c.worktree.path)) return undefined
    const branch = tryGit(c.worktree.path, 'symbolic-ref', '--quiet', '--short', 'HEAD')
    return branch
      ? tryGit(bare, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`)
      : undefined
  }
  const conversations = {
    worktreeOf: (id: string) => {
      const c = byId(id)
      return c ? targetOf(c) : null
    },
    worktreePaths: () => held().map((h) => h.worktree),
    canLeaveWorktree: () => {},
    leaveWorktree: (id: string) => {
      const c = byId(id)
      const worktree = c?.worktree
      if (!c || !worktree) throw new Error('pas de worktree')
      c.workspace = join(worktree.home ?? worktree.root, relative(worktree.path, c.workspace))
      delete c.worktree
      return worktree
    },
    prompt: async () => {},
    state: () => ({
      activeId: 'racine',
      conversations: convs
        .filter((c) => !c.trashed)
        .map((c) => ({ id: c.id, title: c.title, workspace: c.workspace, status: 'ready' }))
    }),
    workspaceOf: (id: string) => byId(id)?.workspace ?? root,
    view: () => ({ transcript: { items: [], nextId: 0 } }),
    post: () => false
  }
  // Fiche 312 : « Pousser » et « Publier », par le lanceur gardé et la file du dépôt.
  const push = new FolderPush(run, { queue: (cwd, action) => cycle.inRepoQueue(cwd, action) })
  const deps = {
    cycle,
    push,
    prs: { mergedHead, forget: () => {}, pushed: async () => {} },
    conversations,
    worktrees,
    recentWorkspaces: () => [root],
    trashed: () => convs.filter((c) => c.trashed).flatMap((c) => c.worktree ?? [])
  } as unknown as WorktreeCycleDeps
  const handlers = worktreeHandlers(deps)
  const gitAt = (cwd: string, args: string[]) => run('git', args, { cwd, timeoutMs: 30_000 })

  /** Commits gardés : branches locales, étiquettes, têtes des worktrees encore là (pas `origin/*`). */
  const reachable = () => reachableIn(root)
  const branches = () =>
    new Set(
      git(root, 'for-each-ref', '--format=%(refname:short)', 'refs/heads')
        .split('\n')
        .filter(Boolean)
    )
  const remoteRefs = (): Map<string, string> =>
    new Map(
      git(bare, 'for-each-ref', '--format=%(refname) %(objectname)')
        .split('\n')
        .filter(Boolean)
        .map((line) => line.split(' ') as [string, string])
    )
  /** Fichiers des worktrees tenus et du dossier principal (ou de `dirs` seuls), avec contenu. */
  const scanned = () => [root, ...held().map((h) => h.worktree.path)]
  const files = (dirs = scanned()): Map<string, string> => {
    const found = new Map<string, string>()
    const walk = (dir: string, depth: number) => {
      if (depth > 6 || !existsSync(dir)) return
      for (const name of readdirSync(dir)) {
        if (name === '.git' || name === '.worktrees') continue
        const path = join(dir, name)
        const st = statSync(path, { throwIfNoEntry: false })
        if (!st) continue
        if (st.isDirectory()) walk(path, depth + 1)
        else found.set(path, readFileSync(path, 'utf8'))
      }
    }
    for (const dir of new Set(dirs)) {
      walk(dir, 0)
      // Suivi et inchangé : dans un commit, son contenu n'est pas perdu avec le dossier.
      if (dir !== root) for (const safe of committed(dir)) found.delete(safe)
    }
    return found
  }
  /** Fichiers suivis et inchangés d'un worktree (sous-modules compris). */
  function committed(dir: string): Set<string> {
    const safe = new Set<string>()
    const add = (cwd: string) => {
      const tracked = (tryGit(cwd, 'ls-files') ?? '').split('\n').filter(Boolean)
      const changed = new Set(
        (tryGit(cwd, 'diff', '--name-only', 'HEAD') ?? '').split('\n').filter(Boolean)
      )
      for (const f of tracked) if (!changed.has(f)) safe.add(join(cwd, f))
    }
    add(dir)
    for (const line of (tryGit(dir, 'submodule', 'status') ?? '').split('\n').filter(Boolean)) {
      const sub = line.slice(1).split(' ')[1]
      if (sub && !line.startsWith('-')) add(join(dir, sub))
    }
    return safe
  }

  const out: Outcome = { errors: [], log: [], done: {}, refused: {} }
  async function bobine(kind: string, name: string, action: (a: Allowed) => Promise<void>) {
    const before = {
      commits: reachable(),
      remote: remoteRefs(),
      branches: branches(),
      files: files()
    }
    const allowed: Allowed = {
      commits: new Set(),
      files: new Set(),
      dirs: new Set(),
      branches: new Set(),
      rewritten: new Set()
    }
    try {
      await action(allowed)
      out.done[kind] = (out.done[kind] ?? 0) + 1
      out.log.push(`${name} → ok`)
    } catch (error) {
      if (!isRefusal(error)) {
        out.errors.push(`${name} : exception inattendue ${String(error)}`)
        return
      }
      out.refused[kind] = (out.refused[kind] ?? 0) + 1
      out.log.push(`${name} → refusé : ${(error as Error).message.split('\n')[0]}`)
    }
    const after = { commits: reachable(), remote: remoteRefs(), branches: branches() }
    const listed = tryGit(root, 'worktree', 'list', '--porcelain') ?? ''
    if (!absentKept(listed, absent, absentHead)) {
      out.errors.push(`${name} : le worktree absent ${absent} a été oublié`)
    }
    const lost = [...before.commits].filter(
      (c) => !after.commits.has(c) && !allowed.commits.has(c) && !rewrittenKept(root, c)
    )
    if (lost.length > 0) out.errors.push(`${name} : commits perdus sans annonce ${lost.join(', ')}`)
    for (const [ref, head] of before.remote) {
      const now = after.remote.get(ref)
      if (now === head) continue
      const behind = now
        ? tryGit(bare, 'merge-base', '--is-ancestor', head, now) === undefined
        : true
      if (behind)
        out.errors.push(`${name} : référence distante ${ref} ${now ? 'reculée' : 'supprimée'}`)
    }
    for (const branch of before.branches) {
      if (!after.branches.has(branch) && !allowed.branches.has(branch)) {
        out.errors.push(`${name} : branche locale ${branch} supprimée sans annonce`)
      }
    }
    for (const file of allowed.rewritten) {
      if (!existsSync(file))
        out.errors.push(`${name} : fichier ${file} réécrit après l’affichage, effacé`)
    }
    for (const [file, content] of before.files) {
      if (allowed.rewritten.has(file)) continue
      if (allowed.files.has(file) || [...allowed.dirs].some((d) => within(file, d, paths))) continue
      const now = existsSync(file) ? readFileSync(file, 'utf8') : undefined
      if (now === content) continue
      // Mis de côté pour une fusion et pas revenu (chasse 1.4 dev, F2) : intact dans `git stash`.
      if (inStash(root, file, content, paths)) continue
      if (now === undefined) out.errors.push(`${name} : fichier ${file} disparu sans annonce`)
      else out.errors.push(`${name} : fichier ${file} écrasé sans annonce`)
    }
    // Jamais de fichier non fusionné ni de marqueurs laissés dans le dossier principal (F2).
    const unmerged = tryGit(root, 'diff', '--name-only', '--diff-filter=U') ?? ''
    if (unmerged) out.errors.push(`${name} : fichiers non fusionnés laissés : ${unmerged}`)
    for (const [file, content] of files([root])) {
      if (within(file, root, paths) && !inWorktrees(file, paths) && /^<<<<<<< /m.test(content))
        out.errors.push(`${name} : marqueurs de conflit laissés dans ${file}`)
    }
  }

  /** Ce que montre la vue (ou la liste) : ce qui serait perdu, en identité, et son empreinte. */
  async function announce(info: WorktreeInfo, allowed: Allowed, kept: string[] = []) {
    const loss = forget(await measureLoss(gitAt, info, kept), options.forget)
    for (const c of [...loss.commits, ...loss.abandoned, ...loss.prOnly]) allowed.commits.add(c)
    for (const m of loss.submodules) for (const c of m.commits) allowed.commits.add(c)
    for (const entry of [...loss.changes, ...loss.ignored]) {
      const path = join(info.path, entry.replace(/^.. /, ''))
      allowed.files.add(path)
      allowed.dirs.add(path)
    }
    for (const dir of loss.regenerable) allowed.dirs.add(join(info.path, dir))
    // Revue A v3 (P2, P3) : rien de permis d'office dans un sous-module ou un dépôt imbriqué ;
    // seulement ce que la mesure annonce.
    for (const m of loss.submodules) {
      for (const entry of [...m.changes.map((e) => e.replace(/^.. /, '')), ...m.ignored]) {
        const path = join(info.path, m.path, entry)
        allowed.files.add(path)
        allowed.dirs.add(path)
      }
    }
    for (const repo of loss.repos) allowed.dirs.add(join(info.path, repo.path))
    allowed.branches.add(info.branch)
    return loss
  }
  /** Tout ce qui, sous le worktree, était identique au départ (copies) : rien de perdu. */
  function copiesOf(info: WorktreeInfo, allowed: Allowed) {
    for (const [file, content] of files(related(scanned(), info.path, paths))) {
      if (!within(file, info.path, paths)) continue
      const there = join(root, relative(info.path, file))
      // Au même chemin, le départ peut avoir un dossier (revue A v3 P1) : jamais lu comme un fichier.
      const same = existsSync(there) && statSync(there).isFile()
      if (same && readFileSync(there, 'utf8') === content) allowed.files.add(file)
      // Suivi ici (pas dans un dépôt imbriqué) et inchangé : dans un commit, donc pas perdu.
      if (trackedUnchanged(info.path, gitPath(relative(info.path, file), paths)))
        allowed.files.add(file)
    }
  }

  const live = () => convs.filter((c) => c.worktree && !c.trashed && existsSync(c.worktree.path))
  const ctx: Ctx = {
    pick,
    any,
    live,
    convs,
    bobine,
    worktrees,
    withSub,
    out,
    root,
    bare,
    handlers,
    mergedHead,
    announce,
    copiesOf,
    targetOf,
    gitAt,
    held,
    push,
    paths,
    n: 0
  }
  for (let i = 0; i < steps; i++) await step(ctx)
  rmSync(root, { recursive: true, force: true })
  rmSync(away, { recursive: true, force: true })
  rmSync(bare, { recursive: true, force: true })
  return out
}

/** Ce qu'un tirage voit du monde de la graine (sorti de `playSeed` : 300 lignes par fonction au plus). */
interface Ctx {
  pick: () => number
  any: <T>(list: readonly T[]) => T | undefined
  live: () => Conv[]
  convs: Conv[]
  bobine: (kind: string, name: string, action: (a: Allowed) => Promise<void>) => Promise<void>
  worktrees: Worktrees
  withSub: boolean
  out: Outcome
  root: string
  /** Le distant `--bare` (la forge). */
  bare: string
  handlers: ReturnType<typeof worktreeHandlers>
  mergedHead: (id: string) => string | undefined
  announce: (info: WorktreeInfo, allowed: Allowed, kept?: string[]) => Promise<unknown>
  copiesOf: (info: WorktreeInfo, allowed: Allowed) => void
  targetOf: (c: Conv) => CycleTarget | null
  gitAt: (cwd: string, args: string[]) => ReturnType<Run>
  held: () => HeldWorktree[]
  /** « Pousser » et « Publier » de la vue Git (fiche 312). */
  push: FolderPush
  /** Système des clés de chemins (`PlayOptions.paths`). */
  paths: ProcessSystem
  /** Compteur des noms de fichiers et de branches. */
  n: number
}

/**
 * Revue B v3 (D1, D2) : l'agent réécrit, entre l'affichage et le clic, un fichier que la question
 * a montré. L'utilisateur a accepté de perdre l'ancienne version, pas la nouvelle : il n'est plus
 * permis.
 */
function rewriteShown(allowed: Allowed, path: string, system: ProcessSystem): void {
  const shown = [...allowed.files].find((f) => within(f, path, system) && existsSync(f))
  if (!shown) return
  try {
    if (!statSync(shown).isFile()) return
  } catch {
    return
  }
  writeFileSync(shown, `réécrit après l’affichage ${Date.now()}\n`)
  allowed.files.delete(shown)
  allowed.rewritten.add(shown)
}

/** Un tirage : une action de l'agent, ou une opération de Bobine vérifiée (`bobine`). */
async function step(ctx: Ctx): Promise<void> {
  const { pick, any, live, convs, bobine, worktrees, withSub, out, root, handlers } = ctx
  const { mergedHead, announce, copiesOf, targetOf, gitAt, held } = ctx
  const w = any(live())
  const r = pick()
  if (r < 0.12 || !w) {
    const from =
      any(convs.filter((c) => !c.trashed && (!c.worktree || existsSync(c.worktree.path)))) ??
      convs[0]
    if (!from) return
    await bobine('fille', `fille de ${from.id}`, async () => {
      const { workspace, ...worktree } = await worktrees.create(from.workspace)
      const id = `c${++ctx.n}`
      convs.push({ id, title: id, workspace, worktree })
      if (withSub) tryGit(worktree.path, 'submodule', 'update', '--init', '-q')
    })
    return
  }
  const path = w.worktree?.path ?? ''
  const agent = (what: string, act: () => void) => {
    act()
    out.log.push(`agent : ${what} dans ${w.id}`)
  }
  if (r < 0.24) {
    // Le même fichier que la base parfois : des conflits.
    const file = pick() < 0.3 ? 'commun.txt' : `f${++ctx.n}.txt`
    agent('commit', () => {
      writeFileSync(join(path, file), `${w.id} ${ctx.n}\n`)
      tryGit(path, 'add', '-A')
      tryGit(path, 'commit', '-q', '-m', `commit ${ctx.n}`)
      if (file === 'commun.txt' && pick() < 0.5) {
        writeFileSync(join(root, 'commun.txt'), `base ${ctx.n}\n`)
        tryGit(root, 'add', 'commun.txt')
        tryGit(root, 'commit', '-q', '-m', `base ${ctx.n}`)
      }
    })
  } else if (r < 0.29) {
    agent('brouillon', () => writeFileSync(join(path, `brouillon${++ctx.n}.txt`), 'non commité\n'))
  } else if (r < 0.34) {
    agent('fichiers ignorés', () => {
      writeFileSync(join(path, `secret${++ctx.n}.local`), 'TOKEN\n')
      mkdirSync(join(path, 'data'), { recursive: true })
      writeFileSync(join(path, 'data', `base${ctx.n}.sqlite`), `base ${ctx.n}\n`)
      if (pick() < 0.3) {
        mkdirSync(join(path, 'node_modules', 'x'), { recursive: true })
        writeFileSync(join(path, 'node_modules', 'x', 'i.js'), '1\n')
      }
      if (pick() < 0.3) {
        // Revue A v3 P1 : un fichier ignoré du dossier principal porte le nom d'un dossier que
        // l'agent commite ; P1b : l'inverse, la base crée le dossier, le worktree a le fichier.
        const name = `outil${ctx.n}.local`
        const [mine, theirs] = pick() < 0.5 ? [root, path] : [path, root]
        writeFileSync(join(mine, name), 'à garder\n')
        mkdirSync(join(theirs, name), { recursive: true })
        writeFileSync(join(theirs, name, 'x.txt'), 'commité de force\n')
        tryGit(theirs, 'add', '-f', join(name, 'x.txt'))
        tryGit(theirs, 'commit', '-q', '-m', name)
      }
      if (withSub && existsSync(join(path, 'sub', 's.txt')) && pick() < 0.5) {
        // Revue A v3 P2 : un fichier ignoré dans le sous-module du worktree.
        writeFileSync(join(path, 'sub', `cle${ctx.n}.local`), 'clé unique\n')
      }
      if (pick() < 0.2) {
        // Revue A v3 P3 : un dépôt imbriqué non déclaré, avec ses commits.
        const inner = join(path, `depot${ctx.n}`)
        mkdirSync(inner, { recursive: true })
        tryGit(inner, 'init', '-q', '-b', 'main')
        writeFileSync(join(inner, 'a.txt'), 'a\n')
        tryGit(inner, 'add', '.')
        tryGit(inner, 'commit', '-q', '-m', 'dépôt imbriqué')
      }
      if (pick() < 0.4) {
        // Le même chemin, ignoré, dans le dossier principal : l'agent le force dans un commit.
        const name = `conf${ctx.n}.local`
        writeFileSync(join(root, name), 'réglages de l’utilisateur\n')
        writeFileSync(join(path, name), 'version de l’agent\n')
        tryGit(path, 'add', '-f', name)
        tryGit(path, 'commit', '-q', '-m', name)
      }
    })
  } else if (r < 0.38) {
    agent('branche', () => tryGit(path, 'switch', '-q', '-c', `agent/b${++ctx.n}`))
  } else if (r < 0.41) {
    agent('renommage', () => tryGit(path, 'branch', '-m', `agent/r${++ctx.n}`))
  } else if (r < 0.43) {
    agent('tête détachée et commit', () => {
      tryGit(path, 'switch', '-q', '--detach', 'HEAD')
      writeFileSync(join(path, `d${++ctx.n}.txt`), 'détaché\n')
      tryGit(path, 'add', '-A')
      tryGit(path, 'commit', '-q', '-m', `détaché ${ctx.n}`)
      // Parfois l'agent revient sans garder ce commit (journal seulement : revue A D9).
      if (pick() < 0.4 && w.worktree) tryGit(path, 'switch', '-q', w.worktree.branch)
    })
  } else if (r < 0.46) {
    // Revue A v3 P5 : la PR est fusionnée par squash (la forge), puis l'agent recale sa branche.
    agent('squash puis reset', () => {
      const branch = tryGit(path, 'symbolic-ref', '--quiet', '--short', 'HEAD')
      if (!branch) return
      tryGit(path, 'push', '-q', 'origin', branch)
      // La forge fusionne par squash (un clone à part, jamais le dossier de l'utilisateur).
      const forge = realpathSync(mkdtempSync(join(tmpdir(), 'inv-316-forge-')))
      tryGit(forge, 'clone', '-q', ctx.bare, '.')
      const squashed =
        tryGit(forge, 'merge', '-q', '--squash', `origin/${branch}`) !== undefined &&
        tryGit(forge, 'commit', '-q', '-m', `squash de ${branch}`) !== undefined &&
        tryGit(forge, 'push', '-q', 'origin', 'main') !== undefined
      rmSync(forge, { recursive: true, force: true })
      if (!squashed) return
      tryGit(path, 'fetch', '-q', 'origin')
      tryGit(path, 'reset', '-q', '--hard', 'origin/main')
    })
  } else if (r < 0.48) {
    agent('develop ou feature', () => {
      tryGit(path, 'fetch', '-q', 'origin')
      tryGit(path, 'switch', '-q', pick() < 0.5 ? 'develop' : 'feature')
    })
  } else if (r < 0.52) {
    await pushStep({ pick, root, push: ctx.push, tryGit, bobine }, path)
  } else if (r < 0.54) {
    agent('push', () => {
      const branch = tryGit(path, 'symbolic-ref', '--quiet', '--short', 'HEAD')
      if (branch) tryGit(path, 'push', '-q', ...(pick() < 0.5 ? ['-u'] : []), 'origin', branch)
    })
  } else if (r < 0.6) {
    // Le dossier principal parfois sale : « Mettre de côté » (écrit avant, par l'utilisateur).
    const stash = pick() < 0.3
    // Parfois sur `commun.txt`, que les travaux touchent aussi : la remise entre en conflit
    // (chasse 1.4 dev, F2) ; parfois avec un autre fichier non commité à côté.
    const shared = pick() < 0.5 ? 'commun.txt' : 'README.md'
    if (stash) writeFileSync(join(root, shared), `brouillon ${++ctx.n}\n`)
    await bobine('fusion', `fusion de ${w.id}`, async () => {
      const outcome = await handlers['worktree:merge'](w.id, stash ? { stash: true } : {})
      if (outcome && 'status' in outcome && outcome.status === 'conflicts' && pick() < 0.5) {
        const done = await handlers['worktree:mergeAbort'](w.id, { confirmed: true })
        void done
      }
    })
  } else if (r < 0.64) {
    // Revue A v4 : parfois, l'agent a réglé une poussée hostile dans la configuration du dépôt
    // (`remote.origin.push` forcé vers `main`) ; la poussée de l'app ne doit pas la suivre.
    const hostile = pick() < 0.3
    const branch = w.worktree?.branch ?? ''
    if (hostile)
      tryGit(root, 'config', 'remote.origin.push', `+refs/heads/${branch}:refs/heads/main`)
    await bobine('pr', `PR de ${w.id}${hostile ? ' (remote.push hostile)' : ''}`, async () => {
      await handlers['worktree:pullRequest'](w.id, { title: 'PR', body: '' })
    })
    if (hostile) tryGit(root, 'config', '--unset-all', 'remote.origin.push')
  } else if (r < 0.74) {
    await bobine('nettoyer', `nettoyer ${w.id}`, async (allowed) => {
      const info = (await handlers['worktree:info'](w.id, {})) as WorktreeCycleView | null
      if (!info || !w.worktree) return
      const kept = mergedHead(w.id)
      // La question nomme la branche que « Nettoyer » supprime.
      allowed.branches.add(w.worktree.branch)
      const confirm = pick() < 0.6
      if (confirm) {
        await announce(w.worktree, allowed, kept ? [kept] : [])
        copiesOf(w.worktree, allowed)
      }
      // L'agent écrit encore entre la lecture et le clic (audit 1.3.0, n° 1 ; revue B v3 D1, D2).
      if (pick() < 0.25) writeFileSync(join(path, `tard${++ctx.n}.txt`), 'écrit après\n')
      if (pick() < 0.25) rewriteShown(allowed, path, ctx.paths)
      await handlers['worktree:cleanup'](
        w.id,
        confirm && info.lossPrint ? { seen: info.lossPrint } : {}
      )
    })
  } else if (r < 0.8) {
    // Supprimer la conversation, par le vrai code du gestionnaire (`removeDeletedWorktree`).
    await bobine('supprimer', `supprimer ${w.id}`, async (allowed) => {
      const target = targetOf(w)
      if (!target) return
      const status = await worktrees.status(target.worktree)
      // La boîte nomme le worktree et sa branche ; la perte n'est confirmée qu'en la cochant.
      allowed.branches.add(target.worktree.branch)
      const confirm = pick() < 0.6
      if (confirm) {
        await announce(target.worktree, allowed)
        copiesOf(target.worktree, allowed)
      }
      if (pick() < 0.25) writeFileSync(join(path, `tard${++ctx.n}.txt`), 'écrit après\n')
      if (pick() < 0.25) rewriteShown(allowed, path, ctx.paths)
      const others = convs.filter((c) => c !== w && !c.trashed)
      const conv = {
        record: { id: w.id, title: w.title, worktree: target.worktree },
        draft: false
      }
      const all = [
        conv,
        ...others.map((c) => ({ record: { id: c.id, worktree: c.worktree }, draft: false }))
      ]
      await removeDeletedWorktree(conv as unknown as Conversation, {
        all: all as unknown as Conversation[],
        worktrees,
        options: { removeWorktree: true, ...(confirm ? { worktreeSeen: status.print } : {}) }
      })
      // À la corbeille : elle tient encore son worktree s'il est resté.
      w.trashed = true
      if (!existsSync(target.worktree.path)) delete w.worktree
    })
  } else if (r < 0.84) {
    await bobine('défaire', `défaire dans ${w.id}`, async (allowed) => {
      const head = tryGit(path, 'rev-parse', 'HEAD') ?? ''
      allowed.commits.add(head)
      await handlers['worktree:undoCommit'](w.id, head)
    })
  } else if (r < 0.88) {
    const id = `c${++ctx.n}`
    convs.push({
      id,
      title: `${w.title} · branche`,
      workspace: w.workspace,
      ...(w.worktree ? { worktree: w.worktree } : {})
    })
    out.log.push(`repartir depuis ${w.id}`)
  } else if (r < 0.92) {
    // La corbeille vidée : son worktree devient orphelin ; « Nettoyer » depuis les Réglages.
    const gone = any(convs.filter((c) => c.trashed))
    if (gone) convs.splice(convs.indexOf(gone), 1)
    await bobine('orphelin', 'orphelins', async (allowed) => {
      const listed = await findOrphans(gitAt, [root], new Set(held().map((h) => h.worktree.path)))
      const orphan = any(listed)
      if (!orphan || orphan.unreadable) return
      const info = { root: orphan.root, path: orphan.path, branch: orphan.branch, base: '' }
      // La confirmation nomme la branche de Bobine qui part avec lui.
      if (orphan.branch) allowed.branches.add(orphan.branch)
      const confirm = pick() < 0.6
      if (confirm) {
        await announce(info, allowed)
        copiesOf(info, allowed)
      }
      const { print: _print, ...unseen } = orphan
      await removeOrphan(
        gitAt,
        confirm ? orphan : unseen,
        new Set(held().map((h) => h.worktree.path))
      )
    })
  } else {
    // Fermeture de l'app avec un brouillon en worktree jamais commencé.
    await bobine('fermeture', 'fermeture', async (allowed) => {
      const { workspace: _w, ...draft } = await worktrees.create(root)
      allowed.branches.add(draft.branch)
      worktrees.removeIfUntouchedSync(draft, 'brouillon')
    })
  }
}

/**
 * Le worktree absent est-il toujours enregistré, avec sa tête ? CI Windows : git écrit `C:/…` ; le
 * chemin et la tête sont comparés entrée par entrée, sans casse ni séparateur (`samePath`).
 */
function absentKept(listed: string, absent: string, head: string): boolean {
  return listed.split(/\r?\n\r?\n/).some((block) => {
    const lines = block.split(/\r?\n/)
    const path = lines[0]?.startsWith('worktree ') ? lines[0].slice('worktree '.length) : ''
    return !!path && samePath(nativeGitPath(path), absent) && lines[1] === `HEAD ${head}`
  })
}
