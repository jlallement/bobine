/**
 * Cycle d'un worktree (fiche 110) : son état pour la barre de la vue Git, le commit des fichiers
 * cochés, et les worktrees orphelins. Tout passe par `git` en ligne de commande, ici dans le main
 * process, et chaque commande va dans `agents.log` (fiche 080). Le commit sert aussi aux
 * conversations hors worktree. Fiche 329 (ADR-0085) : Bobine ne fusionne plus ; la fusion est
 * demandée à l'agent (`ask-merge.ts`).
 */
import { posix, relative, resolve, sep } from 'node:path'
import { t } from 'i18next'
import {
  shortHash,
  type CommitOutcome,
  type OrphanRef,
  type OrphanWorktree,
  type WorktreeCycleView
} from '@shared/worktree-cycle'
import type { Run, RunResult } from '../simulator/run'
import { insideWorkspace, onDisk, parseStatus } from './git'
import { nativeGitPath } from '../git/git-platform'
import { gitError, gitErrorLine, redact } from './git-errors'
import type { WorktreeInfo } from './worktrees'
import { findOrphans, removeOrphan } from './worktree-orphans'
import type { GitIn } from './git-in'
import { countOriginDirty } from './origin-status'
import { repoQueue, type QueueLabel } from './repo-queue'
import { checkout, detachedCount, detachedStart } from './branch-checkout'
import { startFolder } from './worktree-folders'
import { lossView, measureLoss } from './worktree-loss'
import { headOf, madeCommit } from './commit-made'

/**
 * Chemin relatif tel que git l'écrit (`docs/new.md`) : sous Windows, `relative` rend des `\`, que
 * la sortie de git (`status`, `ls-files`) n'a jamais (fiche 229). Ailleurs, inchangé.
 */
const gitRelative = (from: string, to: string) => relative(from, to).split(sep).join('/')

/** `fresh` : « Actualiser » ; `kept` : têtes de PR fusionnées, commits non perdus (fiche 301). */

/** Ce que le cycle sait d'une conversation en worktree. */
export interface CycleTarget {
  id: string
  /** Titre de la conversation : base du message de commit et de la PR proposés. */
  title: string
  workspace: string
  worktree: WorktreeInfo
  /**
   * Fiche 316 : titre d'une autre conversation qui travaille dans le même worktree (« Repartir ») ;
   * « Nettoyer » attend qu'il n'y en ait plus qu'une.
   */
  sharedWith?: string
  /** Son identifiant : les retours après « Archiver » s'y posent (revue C v3 D5). */
  sharedWithId?: string
}

/**
 * Où committer : le dossier de git (`cwd`), celui de la conversation (`workspace`, auquel les
 * chemins cochés sont relatifs). Worktree, dossier principal, ou conversation ordinaire (fiche 123).
 */
export interface CommitPlace {
  id?: string
  workspace: string
  cwd: string
}

export interface WorktreeCycleOptions {
  git?: string
  /** Une ligne du journal des commandes (`agents.log`). */
  log?: (conversationId: string | undefined, line: string) => void
}

const text = (buffer: Buffer) => buffer.toString('utf8').trim()
const lines = (buffer: Buffer) => text(buffer).split('\n').filter(Boolean)

export class WorktreeCycle {
  private readonly run: Run
  private readonly git: string
  private readonly options: WorktreeCycleOptions
  /** File git par dépôt (fiche 301) : un commit à la fois. */
  private readonly queues = repoQueue

  constructor(run: Run, options: WorktreeCycleOptions = {}) {
    this.run = run
    this.git = options.git ?? 'git'
    this.options = options
  }

  /** Lance git, journalise, et rend le résultat tel quel. */
  private async gitRun(
    cwd: string,
    args: string[],
    conversationId?: string,
    timeoutMs = 30_000
  ): Promise<RunResult> {
    const result = await this.run(this.git, args, { cwd, timeoutMs })
    this.options.log?.(
      conversationId,
      `${redact(`git ${args.join(' ')}`)} (${cwd}) → ${result.code}${
        result.code !== 0 && result.stderr.trim() ? ` : ${redact(gitErrorLine(result.stderr))}` : ''
      }`
    )
    return result
  }

  /** Lance git et lève ses lignes d'erreur s'il échoue (fiche 123 : en entier). */
  private async exec(
    cwd: string,
    args: string[],
    conversationId?: string,
    timeoutMs = 30_000
  ): Promise<string> {
    const result = await this.gitRun(cwd, args, conversationId, timeoutMs)
    if (result.code !== 0) {
      throw new Error(
        gitError(result.stderr) || t('worktrees.gitFailed', { command: args[0] ?? '' })
      )
    }
    return text(result.stdout)
  }

  /**
   * Branche de base : celle relevée à la création, sinon celle du dépôt principal, sinon `main`.
   * Parti d'une HEAD détachée (fiche 316) : aucune.
   */
  async baseBranch(target: CycleTarget): Promise<string> {
    if (target.worktree.baseBranch) return target.worktree.baseBranch
    if (detachedStart(target.worktree)) return ''
    const head = await this.gitRun(startFolder(target.worktree), [
      'symbolic-ref',
      '--quiet',
      '--short',
      'HEAD'
    ])
    return head.code === 0 ? text(head.stdout) : 'main'
  }

  /** `git rev-list --count` ; illisible, lève (fiche 301 : jamais 0, qui disait « fusionnée »). */
  private async count(cwd: string, ...revisions: string[]): Promise<number> {
    const result = await this.gitRun(cwd, ['rev-list', '--count', ...revisions])
    const n = Number(text(result.stdout))
    if (result.code === 0 && text(result.stdout) && Number.isFinite(n)) return n
    throw new Error(gitError(result.stderr) || t('worktrees.gitFailed', { command: 'rev-list' }))
  }

  /** La branche de base existe-t-elle encore (renommée, supprimée : fiche 301) ? */
  private async baseExists(cwd: string, base: string): Promise<boolean> {
    const found = await this.gitRun(cwd, [
      'rev-parse',
      '-q',
      '--verify',
      `refs/heads/${base}^{commit}`
    ])
    return found.code === 0
  }

  /** État du worktree pour la barre de la vue « Git ». */
  async info(target: CycleTarget): Promise<WorktreeCycleView> {
    // Fiche 316 : la branche vraiment extraite (changée, renommée par l'agent), et ce qui la gêne.
    const found = await checkout(this.worktreeGit(target), target)
    const { worktree } = found.target
    const detached = detachedStart(worktree)
    const base = await this.baseBranch(target)
    const porcelain = await this.gitRun(
      worktree.path,
      // Revue A (m5) : en lecture seule, comme le dossier d'origine : l'index n'est jamais réécrit.
      ['--no-optional-locks', 'status', '--porcelain', '-uall'],
      target.id
    )
    if (porcelain.code !== 0) throw new Error(gitError(porcelain.stderr) || t('git.statusFailed'))
    const dirty = lines(porcelain.stdout).length
    // Affichage seulement : un compte illisible vaut 0, comme avant ; la base introuvable est lue à
    // part (fiche 301), et chaque suppression recompte elle-même (`Worktrees.assertRemovable`).
    const shown = (...revisions: string[]) => this.count(worktree.path, ...revisions).catch(() => 0)
    const sinceBase = await shown(`${worktree.base}..${worktree.branch}`)
    // Fiche 301 : base renommée ou supprimée — rien n'est compté contre elle, et c'est dit. Fiche
    // 316 : parti d'une HEAD détachée, de même, compté depuis le commit de départ.
    const baseMissing = !detached && !(await this.baseExists(worktree.path, base))
    const missing = detached || baseMissing
    const from = missing ? worktree.base : base
    const ahead = missing ? sinceBase : await shown(`${base}..${worktree.branch}`)
    const behind = missing ? 0 : await shown(`${worktree.branch}..${base}`)
    const log = await this.gitRun(worktree.path, [
      'log',
      '--format=%s',
      '--max-count=50',
      `${from}..${worktree.branch}`
    ])
    // Ce que « Nettoyer » perdrait, le même compte que le garde-fou (`worktree-loss.ts`, fiche
    // 316) : commits gardés nulle part ailleurs, tête du worktree comprise, et fichiers ignorés.
    // Illisible : la vue le dit (erreur), jamais « 0 ».
    const gitAt = (cwd: string, args: string[]) => this.gitRun(cwd, args, target.id)
    const loss = await measureLoss(gitAt, target.worktree, [])
    // Le bandeau « du dossier d'origine » relu à chaque vue, pas l'instantané de la création (325).
    const originDirty = await countOriginDirty(this.gitIn(worktree.root, target.id))
    // Revue finale C (F2) : la tête relue, à laquelle la note « Commit fait · Défaire » se compare.
    const head = await this.gitRun(
      worktree.path,
      ['rev-parse', '-q', '--verify', 'HEAD'],
      target.id
    )
    return {
      ...(head.code === 0 ? { head: text(head.stdout) } : {}),
      title: target.title,
      branch: worktree.branch,
      path: worktree.path,
      root: worktree.root,
      base: worktree.base,
      baseShort: shortHash(worktree.base),
      baseBranch: base,
      ...(worktree.baseDate ? { baseDate: worktree.baseDate } : {}),
      ...(worktree.baseSubject ? { baseSubject: worktree.baseSubject } : {}),
      ...(worktree.dirtyAtStart !== undefined ? { dirtyAtStart: worktree.dirtyAtStart } : {}),
      ...(originDirty !== undefined ? { originDirty } : {}),
      dirty,
      ahead,
      behind,
      commits: log.code === 0 ? lines(log.stdout) : [],
      merged: !missing && sinceBase > 0 && ahead === 0,
      ...(baseMissing ? { baseMissing: true as const } : {}),
      ...(detached ? { detachedStart: true as const } : {}),
      ...(found.moved ? { moved: found.moved } : {}),
      ...(found.headDetached
        ? {
            headDetached: true as const,
            detachedCommits: await detachedCount(this.worktreeGit(target))
          }
        : {}),
      ...(target.sharedWith ? { sharedWith: target.sharedWith } : {}),
      ...lossView(loss)
    }
  }

  private place(target: CycleTarget): CommitPlace {
    return { id: target.id, workspace: target.workspace, cwd: target.worktree.path }
  }

  /** Committe les fichiers cochés, et rien d'autre, dans le worktree. */
  commit(
    target: CycleTarget,
    request: { message: string; files: string[] }
  ): Promise<CommitOutcome> {
    return this.commitIn(this.place(target), request)
  }

  /** Racine du dépôt de `cwd` (`--show-toplevel`), ou `undefined` hors dépôt. */
  async top(cwd: string): Promise<string | undefined> {
    const found = await this.gitRun(cwd, ['rev-parse', '--show-toplevel'])
    return found.code === 0 ? nativeGitPath(text(found.stdout)) || undefined : undefined
  }

  /** Committe les fichiers cochés (relatifs au dossier), et rien d'autre. */
  async commitIn(
    place: CommitPlace,
    request: { message: string; files: string[] }
  ): Promise<CommitOutcome> {
    const message = request.message.trim()
    if (!message) throw new Error(t('worktreeCycle.error.emptyMessage'))
    if (request.files.length === 0) throw new Error(t('worktreeCycle.error.noFile'))
    const chosen = request.files.map((file) => insideWorkspace(place.workspace, file))
    const { cwd, id } = place
    // Renommage (`git mv`) : l'ancien chemin part avec le nouveau, sinon le commit n'en prend que
    // la moitié et laisse la suppression indexée (0.9.1).
    const paths = [...new Set([...chosen, ...(await this.renamedFrom(cwd, chosen, id))])]
    // Suppression déjà indexée (`git rm`) : ni sur le disque ni dans l'index, `git add` la refuse
    // (« pathspec did not match »), mais `commit --only` la prend (0.9.1, D22).
    const missing = paths.filter((path) => !onDisk(path))
    // Encore dans l'index (suppression pas encore indexée) : `git add` la prend. Chemins rendus
    // relatifs au dossier où git est lancé.
    const indexed = missing.length
      ? (await this.gitRun(cwd, [...LITERAL, 'ls-files', '-z', '--', ...missing], id)).stdout
          .toString('utf8')
          .split('\0')
          .filter(Boolean)
      : []
    const staged = new Set(missing.filter((path) => !indexed.includes(gitRelative(cwd, path))))
    const toAdd = paths.filter((path) => !staged.has(path))
    if (toAdd.length) await this.exec(cwd, [...LITERAL, 'add', '-A', '--', ...toAdd], id)
    const git = (args: string[]) => this.gitRun(cwd, args, id)
    const before = await headOf(git)
    await this.exec(
      cwd,
      [...LITERAL, 'commit', '-q', '--only', '-m', message, '--', ...paths],
      id,
      60_000
    )
    return madeCommit(git, before, paths, await this.exec(cwd, ['rev-parse', 'HEAD'], id))
  }

  /** Anciens chemins des renommages dont le nouveau chemin est choisi (`git status`). */
  private async renamedFrom(cwd: string, chosen: string[], id?: string): Promise<string[]> {
    const status = await this.gitRun(cwd, ['status', '--porcelain=v1', '-z', '-uall'], id)
    if (status.code !== 0) return []
    // `git status` donne des chemins depuis la racine du dépôt ; `prefix` : où est `cwd` dedans.
    const prefix = (await this.exec(cwd, ['rev-parse', '--show-prefix'], id)).replace(/\/$/, '')
    const fromRoot = new Set(chosen.map((path) => posix.join(prefix, gitRelative(cwd, path))))
    return parseStatus(status.stdout.toString('utf8'))
      .filter((entry) => entry.from && fromRoot.has(entry.path))
      .map((entry) => resolve(cwd, posix.relative(prefix, entry.from ?? '')))
  }

  /** Git dans le worktree de cette conversation (`branch-checkout.ts`). */
  private worktreeGit(target: CycleTarget): GitIn {
    return this.gitIn(target.worktree.path, target.id)
  }

  /** Git dans un dossier, journalisé au nom de la conversation. */
  private gitIn(cwd: string, id?: string): GitIn {
    return {
      cwd,
      run: (args, timeoutMs) => this.gitRun(cwd, args, id, timeoutMs),
      exec: (args, timeoutMs) => this.exec(cwd, args, id, timeoutMs)
    }
  }

  /**
   * File git du dépôt de `cwd`, clé : le dossier git commun : les commits d'un même dépôt l'un après
   * l'autre (fiches 301, 312).
   */
  inRepoQueue<T>(cwd: string, action: () => Promise<T>, label?: QueueLabel): Promise<T> {
    return this.queues.inRepo((args) => this.gitRun(cwd, args), cwd, action, label)
  }

  /* ----- Worktrees sans conversation (`worktree-orphans.ts`) ----- */

  /** Worktrees de Bobine sans conversation, dans ces dépôts (`known` : ceux encore tenus). */
  orphans(roots: readonly string[], known: ReadonlySet<string>): Promise<OrphanWorktree[]> {
    return findOrphans((cwd, args) => this.gitRun(cwd, args), roots, known)
  }

  /**
   * Supprime un worktree orphelin et sa branche. `held` : les worktrees tenus et les dossiers d'où
   * part un worktree tenu, relus dans la file du dépôt, juste avant de supprimer (fiche 316).
   */
  removeOrphan(
    orphan: OrphanRef,
    held: () => { holding: ReadonlySet<string>; starts: ReadonlySet<string> },
    setAside?: (root: string, path: string) => Promise<boolean>
  ): Promise<void> {
    return this.inRepoQueue(orphan.root, () => {
      const { holding, starts } = held()
      const git = (cwd: string, args: string[]) => this.gitRun(cwd, args)
      return removeOrphan(git, orphan, holding, starts, setAside)
    })
  }
}

/**
 * Chemins choisis par l'utilisateur : pris tels quels, jamais comme motifs (`a[1].txt` ne doit pas
 * prendre `a1.txt`, ni `*.txt` tous les fichiers).
 */
const LITERAL = ['--literal-pathspecs']
