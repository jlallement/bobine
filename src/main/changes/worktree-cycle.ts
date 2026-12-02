/**
 * Cycle complet d'un worktree (fiche 110, ADR-0022) : commit des fichiers cochés, PR par la forge
 * du dépôt distant (`gh` ou `glab`, détectés, jamais requis : fiche 189, ADR-0041), fusion dans la base (la base entre d'abord dans le worktree, puis
 * avance en fast-forward), nettoyage et worktrees orphelins. Tout passe par `git` en ligne de
 * commande, ici dans le main process, et chaque commande va dans `agents.log` (fiche 080).
 *
 * Fiche 123 : la fusion lit d'abord l'arbre du dossier principal quand la base y est extraite ;
 * sale, elle ne part pas (`main-dirty`), sauf à le mettre de côté (`git stash -u`) le temps de la
 * fusion. Le commit sert aussi au dossier principal et aux conversations hors worktree.
 */
import { posix, relative, resolve, sep } from 'node:path'
import { t } from 'i18next'
import { messageOf } from '@shared/errors'
import {
  shortHash,
  type CommitOutcome,
  type MainDirty,
  type MergeOutcome,
  type OrphanRef,
  type OrphanWorktree,
  prBlockerKey,
  type PrAvailability,
  type PrOutcome,
  type StashOutcome,
  type WorktreeCycleView
} from '@shared/worktree-cycle'
import type { Run, RunResult } from '../simulator/run'
import { redact } from './forge'
import { ForgeBudget, FORGE_BUDGET_MS } from './forge-budget'
import { commitDateIn, forgeErrorText, PrHeads, remoteOfBase } from './pr-heads'
import {
  ForgeResolver,
  type ForgeResolverOptions,
  type RemoteInfo,
  type ResolvedForge
} from './forge-resolver'
import { concludeMerge, insideWorkspace, onDisk, parseStatus, statusOf } from './git'
import { isDirectory } from '../agent/process-utils'
import { gitError, gitErrorLine } from './git-errors'
import type { WorktreeInfo } from './worktrees'
import { findOrphans, listWorktrees, removeOrphan } from './worktree-orphans'
import * as agentMerge from './merge-conclude'
import {
  openConflicts,
  pickSide,
  unmergedFiles,
  zList,
  type ConflictSide,
  type GitIn
} from './conflict-sides'
import { stashKeptText, stashPush, stashRestore, type StashHandle } from './main-stash'
import { lineCounts } from './git-text'
import { repoQueue, type QueueLabel } from './repo-queue'
import { attached, checkout, detachedCount, detachedStart } from './branch-checkout'
import { startFolder } from './worktree-folders'
import { lossView, measureLoss } from './worktree-loss'
import {
  blocks,
  ignoredInTheWay,
  keepOutsideMerge,
  ResolutionStarted,
  resolutionStarted,
  writtenByMerge
} from './merge-guards'
import { headOf, madeCommit, undoLastCommit, type UndoGuard } from './undo-commit'
import { pushForPr } from './push-redirect'

/**
 * Chemin relatif tel que git l'écrit (`docs/new.md`) : sous Windows, `relative` rend des `\`, que
 * la sortie de git (`status`, `ls-files`) n'a jamais (fiche 229). Ailleurs, inchangé.
 */
const gitRelative = (from: string, to: string) => relative(from, to).split(sep).join('/')

/** `fresh` : « Actualiser » ; `kept` : têtes de PR fusionnées, commits non perdus (fiche 301). */
type InfoOptions = { fresh?: boolean; kept?: string[] }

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

export type { StashHandle } from './main-stash'

/** État d'une branche de fille, lu avant une fusion enchaînée (fiche 120). */
export interface BranchState {
  base: string
  /** Branche vraiment extraite dans le worktree (fiche 316 : l'agent a pu en changer). */
  branch: string
  dirty: number
  ahead: number
  /** Commits de la branche depuis son départ (0 : rien n'a été commité). */
  sinceBase: number
  files: string[]
  /** Lignes ajoutées et retirées par la branche depuis la base (`git diff --numstat`, fiche 264). */
  added: number
  removed: number
  /** Fusion arrêtée sur des conflits : fichiers encore en conflit. */
  conflicts?: string[]
  /** Parmi eux, les conflits sans marqueurs dont le côté reste à choisir (fiche 301). */
  undecided?: string[]
}

/**
 * `gh`, `glab`, leurs caches et la lecture de leurs configurations : voir `ForgeResolver`
 * (fiche 189, ADR-0041).
 */
export interface WorktreeCycleOptions extends ForgeResolverOptions {
  git?: string
  /** Une ligne du journal des commandes (`agents.log`). */
  log?: (conversationId: string | undefined, line: string) => void
  /**
   * Attente au plus de la forge dans `info()` (250 ms par défaut) : au-delà, la vue part avec « en
   * cours de vérification », et `onForgeSettled` dit quand relire.
   */
  forgeBudgetMs?: number
  /** La vérification de la forge d'une conversation, partie trop longue pour `info()`, est finie. */
  onForgeSettled?: (conversationId: string) => void
}

/** Sans demande ouverte connue, relue au plus toutes les minutes (pour « Pousser vers la MR »). */
const OPEN_TTL_MS = 60_000

const text = (buffer: Buffer) => buffer.toString('utf8').trim()
const lines = (buffer: Buffer) => text(buffer).split('\n').filter(Boolean)

export class WorktreeCycle {
  private readonly run: Run
  private readonly git: string
  private readonly options: WorktreeCycleOptions
  private readonly forges: ForgeResolver
  /** Demande ouverte d'une branche, pour une forge sans suivi (GitLab). */
  private readonly opened = new Map<
    string,
    { at: number; open?: { url: string; title?: string } }
  >()
  /** La forge attendue au plus `forgeBudgetMs` (`forge-budget.ts`). */
  private readonly budget: ForgeBudget
  /** File des fusions par dépôt (fiche 301). */
  private readonly queues = repoQueue
  private readonly openInflight = new Map<
    string,
    Promise<{ url: string; title?: string } | undefined>
  >()

  constructor(run: Run, options: WorktreeCycleOptions = {}) {
    this.run = run
    this.git = options.git ?? 'git'
    this.options = options
    this.forges = new ForgeResolver(run, options)
    this.budget = new ForgeBudget(options.forgeBudgetMs ?? FORGE_BUDGET_MS, options.onForgeSettled)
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
   * Parti d'une HEAD détachée (fiche 316) : aucune, fusion et PR sont refusées avant d'y arriver.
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

  /**
   * Tête du worktree et ses modifications non commitées (fiche 264) : ce que le nettoyage vérifie
   * avant de supprimer quoi que ce soit. `head` absent : illisible.
   */
  async worktreeHead(target: CycleTarget): Promise<{ head?: string; dirty: number }> {
    const cwd = target.worktree.path
    const head = await this.gitRun(cwd, ['rev-parse', 'HEAD'], target.id)
    const status = await this.gitRun(
      cwd,
      ['--no-optional-locks', 'status', '--porcelain', '-uall'],
      target.id
    )
    return {
      ...(head.code === 0 && text(head.stdout) ? { head: text(head.stdout) } : {}),
      dirty: status.code === 0 ? lines(status.stdout).length : 1
    }
  }

  /** Commit court au bout de `ref` dans le dépôt de ce worktree ; `undefined` s'il est illisible. */
  async shortHead(target: CycleTarget, ref: string): Promise<string | undefined> {
    const cwd = startFolder(target.worktree)
    const result = await this.gitRun(cwd, ['rev-parse', '--short', ref], target.id)
    return result.code === 0 ? text(result.stdout) || undefined : undefined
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

  /** Base introuvable : refus dit, avant toute fusion (sinon `branch -f` la recréerait). */
  private async assertBase(cwd: string, base: string): Promise<void> {
    if (!(await this.baseExists(cwd, base))) {
      throw new Error(t('worktreeCycle.error.baseMissing', { base }))
    }
  }

  /** Fichiers en conflit, noms tels quels (`-z` : jamais `"caf\303\251.txt"`, fiche 301). */
  private unmerged(cwd: string, id?: string): Promise<string[]> {
    return unmergedFiles({ run: (args) => this.gitRun(cwd, args, id) })
  }

  private async isMerging(cwd: string): Promise<boolean> {
    return (await this.gitRun(cwd, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'])).code === 0
  }

  /** État du worktree pour la barre de la vue « Git ». */
  async info(target: CycleTarget, options: InfoOptions = {}): Promise<WorktreeCycleView> {
    // Fiche 316 : la branche vraiment extraite (changée, renommée par l'agent), et ce qui la gêne.
    const found = await checkout(this.worktreeGit(target), target)
    const { worktree } = found.target
    const detached = detachedStart(worktree)
    const base = await this.baseBranch(target)
    const porcelain = await this.gitRun(
      worktree.path,
      ['status', '--porcelain', '-uall'],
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
    // Tête d'une PR fusionnée jamais vue ici (« Update branch ») : récupérée en lecture seule,
    // sinon ses commits seraient annoncés perdus à tort (revue B, P3-5).
    for (const head of options.kept ?? []) await this.knowCommit(target, head)
    const loss = await measureLoss(gitAt, target.worktree, options.kept ?? [])
    const pushed = await this.gitRun(worktree.path, [
      'rev-list',
      '--count',
      `${worktree.branch}@{u}..${worktree.branch}`
    ])
    const unpushed = pushed.code === 0 ? Number(text(pushed.stdout)) : NaN
    // Une seule lecture du dépôt distant par relève (seconde relecture, point 6).
    const remote = await this.remoteInfo(target, base)
    const merging = (await this.isMerging(worktree.path))
      ? await this.mergingView(target)
      : undefined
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
      dirty,
      ahead,
      behind,
      commits: log.code === 0 ? lines(log.stdout) : [],
      ...(Number.isFinite(unpushed) ? { unpushed } : {}),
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
      ...lossView(loss),
      ...(merging ? { merging } : {}),
      pr: await this.budget.of(
        target,
        remote,
        this.forgeStatus(found.target, remote, Number.isFinite(unpushed), options.fresh)
      ),
      ...(remote ? {} : { noRemote: true as const })
    }
  }

  /**
   * État d'une branche pour fusionner plusieurs filles à la suite (fiche 120), sans `gh` :
   * modifications non commitées, commits que la base n'a pas, fusion arrêtée sur des conflits, et
   * fichiers modifiés depuis le point de départ commun (`git diff --name-only <base>...<branche>`).
   */
  async branchState(chosen: CycleTarget): Promise<BranchState> {
    // Fiche 316 : la branche vraiment extraite ; refusé (et dit) sans branche où fusionner.
    const target = await attached(this.worktreeGit(chosen), chosen)
    const { worktree } = target
    const cwd = worktree.path
    const base = await this.baseBranch(target)
    await this.assertBase(cwd, base)
    // Lecture seule, à chaque changement d'une fille : sans le verrou optionnel de l'index, qui
    // ferait échouer un `git add` lancé au même moment par l'utilisateur ou par l'agent.
    const porcelain = await this.gitRun(
      cwd,
      ['--no-optional-locks', 'status', '--porcelain', '-uall'],
      target.id
    )
    if (porcelain.code !== 0) throw new Error(gitError(porcelain.stderr) || t('git.statusFailed'))
    const conflicts = (await this.isMerging(cwd)) ? await this.mergingView(target) : undefined
    const diff = await this.gitRun(
      cwd,
      ['diff', '--name-only', '-z', `${base}...${worktree.branch}`],
      target.id
    )
    // Ce que la fusion apportera (fiche 264) : lignes de la branche contre sa base, binaires à 0.
    const numstat = await this.gitRun(
      cwd,
      ['diff', '--numstat', `${base}...${worktree.branch}`],
      target.id
    )
    const counts = numstat.code === 0 ? lineCounts(text(numstat.stdout)) : { added: 0, removed: 0 }
    return {
      base,
      branch: worktree.branch,
      dirty: lines(porcelain.stdout).length,
      ...counts,
      ahead: await this.count(cwd, `${base}..${worktree.branch}`),
      sinceBase: await this.count(cwd, `${worktree.base}..${worktree.branch}`),
      files: zList(diff),
      ...(conflicts ? { conflicts: conflicts.files } : {}),
      ...(conflicts?.undecided ? { undecided: conflicts.undecided } : {})
    }
  }

  /**
   * Dossier d'un autre worktree où la base est extraite : la base ne peut pas y avancer
   * (ADR-0022), la fusion est refusée d'avance ; `undefined` sinon.
   */
  async baseElsewhere(target: CycleTarget): Promise<string | undefined> {
    const { worktree } = target
    const base = await this.baseBranch(target)
    if (!base) return undefined
    const head = await this.gitRun(worktree.root, ['symbolic-ref', '--quiet', '--short', 'HEAD'])
    if (head.code === 0 && text(head.stdout) === base) return undefined
    return (await this.worktreeList(startFolder(worktree))).find(
      (w) => w.branch === base && resolve(w.path) !== resolve(worktree.path)
    )?.path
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

  /**
   * « Committer d'abord » (fiche 123) : ces fichiers, dans le dossier principal du dépôt. Dans la
   * file du dépôt (seconde revue B, 3) : une fusion ou une mise de côté en cours est attendue, et
   * `idle` (E1) est revérifié une fois la file obtenue. La fusion qui suit reprend la file à son
   * tour : rien d'imbriqué.
   */
  commitMain(
    target: CycleTarget,
    request: { message: string; files: string[] },
    idle?: () => void
  ): Promise<CommitOutcome> {
    const { root } = target.worktree
    return this.inRepoQueue(root, async () => {
      idle?.()
      return this.commitIn({ id: target.id, workspace: root, cwd: root }, request)
    })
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

  /** Défait le dernier commit du worktree en gardant ses modifications, s'il n'est pas dans la base. */
  async undoCommit(target: CycleTarget, hash: string): Promise<void> {
    // Parti d'une HEAD détachée (fiche 316) : la base est le commit de départ.
    const base = (await this.baseBranch(target)) || target.worktree.base
    await this.undoCommitIn(this.place(target), hash, {
      ref: base,
      error: t('worktreeCycle.error.alreadyMerged')
    })
  }

  /**
   * « Défaire » le dernier commit (`undo-commit.ts`) ; `keep` : la base d'un worktree. La branche
   * suivie est toujours vérifiée aussi (fiche 316).
   */
  undoCommitIn(place: CommitPlace, hash: string, keep?: UndoGuard): Promise<void> {
    const { cwd, id } = place
    return undoLastCommit((args) => this.gitRun(cwd, args, id), hash, keep)
  }

  /* ----- Dossier principal (fiche 123) ----- */

  /** La base est la branche extraite dans le dossier principal du dépôt. */
  private async baseInRoot(target: CycleTarget, base: string): Promise<boolean> {
    // Dossier de départ disparu (worktree de la mère nettoyé, fiche 316) : la base n'y est pas.
    if (!base || !isDirectory(target.worktree.root)) return false
    const head = await this.gitRun(target.worktree.root, [
      'symbolic-ref',
      '--quiet',
      '--short',
      'HEAD'
    ])
    return head.code === 0 && text(head.stdout) === base
  }

  /**
   * Modifications non commitées du dossier principal (suivies ou non, pas les ignorées), quand la
   * base y est extraite : la fusion les toucherait. `undefined` : rien, ou base pas extraite là.
   */
  async mainDirty(target: CycleTarget): Promise<MainDirty | undefined> {
    const { root } = target.worktree
    const base = await this.baseBranch(target)
    if (!(await this.baseInRoot(target, base))) return undefined
    const status = await this.gitRun(
      root,
      ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '-uall'],
      target.id
    )
    if (status.code !== 0) throw new Error(gitError(status.stderr) || t('git.statusFailed'))
    const all = parseStatus(status.stdout.toString('utf8')).map((entry) => ({
      path: entry.path,
      status: statusOf(entry)
    }))
    // Recette 1.4 de la 316 : des fichiers non suivis que la fusion n'écrit pas ne la refusent
    // pas ; refusée pour autre chose, elle les liste tous (« Committer d'abord » peut les prendre).
    const written = await writtenByMerge(this.gitIn(root, target.id), target.worktree.branch)
    const blocking = (f: { path: string; status: string }) =>
      f.status !== 'untracked' || !written || blocks(f.path, written)
    if (!all.some(blocking)) return undefined
    // G2 de la revue A : ceux-là restent en place pendant la mise de côté.
    const untouched = all.filter((f) => !blocking(f)).map((f) => f.path)
    return { root, base, files: all, ...(untouched.length ? { untouched } : {}) }
  }

  /**
   * « Mettre de côté » : `git stash -u` du dossier principal ; `undefined` s'il est propre, ou si
   * git n'a rien mis de côté (fiche 301 : jamais l'ancienne entrée d'un utilisateur).
   */
  async stashMain(target: CycleTarget): Promise<StashHandle | undefined> {
    const dirty = await this.mainDirty(target)
    if (!dirty) return undefined
    const { root, branch } = target.worktree
    const message = `bobine: before merging ${branch}`
    const kept = dirty.untouched ?? []
    const git = this.gitIn(root, target.id)
    const count = dirty.files.length - kept.length
    const handle = await stashPush(git, root, target.id, message, count, kept)
    // G2 de la revue A : ce qui refuse encore la fusion (dépôt imbriqué, fichier écrit entre-temps)
    // est relu ; la mise de côté est alors remise, et la fusion refusée en le nommant.
    const still = await this.mainDirty(target)
    if (!still) return handle
    const left = still.files.filter((f) => !(still.untouched ?? []).includes(f.path))
    const refusal = t('worktreeCycle.mainDirty.stillBlocking', {
      count: left.length,
      files: left.map((f) => f.path).join(', ')
    })
    const restored = handle ? await this.restoreMain(handle) : undefined
    if (restored && !restored.restored) throw new Error(`${refusal}\n${stashKeptText(restored)}`)
    throw new Error(refusal)
  }

  /** Remet ce qui a été mis de côté, puis retire cette entrée (et elle seule) de la pile. */
  restoreMain(handle: StashHandle): Promise<StashOutcome> {
    return stashRestore(this.gitIn(handle.root, handle.id), handle)
  }

  /** L'action de fusion, entre une mise de côté du dossier principal et sa remise. */
  private async stashed(
    target: CycleTarget,
    stash: boolean,
    action: () => Promise<MergeOutcome>
  ): Promise<MergeOutcome> {
    const handle = stash ? await this.stashMain(target) : undefined
    if (!handle) return action()
    let outcome: MergeOutcome
    try {
      outcome = await action()
    } catch (error) {
      const restored = await this.restoreMain(handle)
      if (restored.restored) throw error
      throw new Error(`${messageOf(error)}\n${stashKeptText(restored)}`)
    }
    const restored = await this.restoreMain(handle)
    if (outcome.status === 'merged' || outcome.status === 'conflicts') {
      return { ...outcome, stash: restored }
    }
    // Chasse 1.4 dev (F2) : une mise de côté restée dans git stash est toujours dite, quelle que
    // soit l'issue ; celles qui n'ont pas de place pour elle la disent en erreur.
    if (!restored.restored) throw new Error(stashKeptText(restored))
    return outcome
  }

  /**
   * Fusionne dans la base (ADR-0022) : la base entre dans le worktree (`git merge`), puis la base
   * avance en fast-forward. Les conflits restent dans le worktree.
   */
  merge(target: CycleTarget, options: { stash?: boolean } = {}): Promise<MergeOutcome> {
    return this.inRepoQueue(target.worktree.path, () => this.mergeNow(target, options))
  }

  private async mergeNow(chosen: CycleTarget, options: { stash?: boolean }): Promise<MergeOutcome> {
    // Fiche 316 : ce qui est vraiment là (branche changée par l'agent), jamais sans branche.
    const target = await attached(this.worktreeGit(chosen), chosen)
    const gated = await agentMerge.agentGate(this.agent(target))
    if (gated) return gated
    const { worktree } = target
    const cwd = worktree.path
    const base = await this.baseBranch(target)
    if (await this.isMerging(cwd)) return this.continueNow(target, options)
    await this.assertBase(cwd, base)
    const dirty = (await this.exec(cwd, ['status', '--porcelain', '-uall'], target.id))
      .split('\n')
      .filter(Boolean).length
    if (dirty > 0) return { status: 'dirty', count: dirty }
    if ((await this.count(cwd, `${base}..${worktree.branch}`)) === 0) {
      await agentMerge.clearMark(this.worktreeGit(target))
      return { status: 'nothing', base }
    }
    // Fiche 123 : rien ne part tant que le dossier principal a des modifications.
    const main = await this.mainDirty(target)
    if (main && !options.stash) return { status: 'main-dirty', ...main }
    return this.stashed(target, !!main, async () => {
      const behind = await this.count(cwd, `${worktree.branch}..${base}`)
      if (behind > 0) {
        // Revue A D2 : la base qui entre dans le worktree n'écrase jamais un de ses fichiers ignorés.
        const inWay = await ignoredInTheWay(this.worktreeGit(target), 'HEAD', base)
        if (inWay.length > 0) {
          throw new Error(t('worktreeCycle.error.ignoredInWorktree', { files: inWay.join(', ') }))
        }
        // Recette 1.4 (j3) : fusionnée sans commit, puis commitée base d'abord, en une fois.
        const merged = await this.gitRun(
          cwd,
          ['merge', '--no-edit', '--no-commit', '--no-ff', base],
          target.id,
          120_000
        )
        if (merged.code !== 0) {
          const files = await this.unmerged(cwd, target.id)
          if (files.length > 0) {
            return (
              (await openConflicts(this.worktreeGit(target), files)) ?? {
                status: 'conflicts',
                files
              }
            )
          }
          throw new Error(gitError(merged.stderr) || t('worktrees.gitFailed', { command: 'merge' }))
        }
        await this.commitBaseFirst(target, base, true)
      }
      await this.advanceBase(target, base)
      await agentMerge.clearMark(this.worktreeGit(target))
      return { status: 'merged', kind: behind > 0 ? 'merge' : 'fast-forward', base }
    })
  }

  /**
   * Reprend une fusion arrêtée sur des conflits : les fichiers sans marqueur sont ajoutés, la
   * fusion est commitée, puis la base avance. Rend les fichiers où il reste des marqueurs.
   */
  mergeContinue(target: CycleTarget, options: { stash?: boolean } = {}): Promise<MergeOutcome> {
    return this.inRepoQueue(target.worktree.path, () => this.continueNow(target, options))
  }

  private async continueNow(
    chosen: CycleTarget,
    options: { stash?: boolean }
  ): Promise<MergeOutcome> {
    const target = await attached(this.worktreeGit(chosen), chosen)
    const gated = await agentMerge.agentGate(this.agent(target))
    if (gated) return gated
    const cwd = target.worktree.path
    const base = await this.baseBranch(target)
    await this.assertBase(cwd, base)
    const merging = await this.isMerging(cwd)
    const files = merging ? await this.unmerged(cwd, target.id) : []
    // Fiche 301 : un conflit sans marqueurs (binaire, modifié/supprimé) n'est pas « résolu ».
    const open = await openConflicts(this.worktreeGit(target), files)
    if (open) return open
    const main = await this.mainDirty(target)
    if (main && !options.stash) return { status: 'main-dirty', ...main }
    return this.stashed(target, !!main, async () => {
      if (merging) {
        if (files.length > 0) {
          await this.exec(cwd, ['--literal-pathspecs', 'add', '--', ...files], target.id)
        }
        await this.commitBaseFirst(target, base)
      }
      await this.advanceBase(target, base)
      await agentMerge.clearMark(this.worktreeGit(target))
      return { status: 'merged', kind: 'merge', base }
    })
  }

  /** La fusion en cours, conclue base d'abord (`concludeMerge`). */
  private commitBaseFirst(target: CycleTarget, base: string, fresh = false): Promise<void> {
    const { worktree } = target
    const exec = (args: string[]) => this.exec(worktree.path, args, target.id, 60_000)
    const note = (line: string) => this.options.log?.(target.id, line)
    return concludeMerge(exec, worktree.branch, base, { fresh, log: note })
  }

  /** Fiche 289 : la résolution confiée à l'agent, vue par `merge-conclude.ts`. */
  private agent(target: CycleTarget): agentMerge.AgentTarget {
    const git = this.worktreeGit(target)
    const { branch } = target.worktree
    return { git, branch, title: target.title, base: () => this.baseBranch(target) }
  }

  /** Fin du tour de l'agent sur un conflit (fiche 289) : conclue dans la branche, jamais la base. */
  concludeAgent(target: CycleTarget): Promise<MergeOutcome> {
    return agentMerge.concludeAgent(this.agent(target))
  }

  /** La consigne de conflit part à l'agent : la fusion en cours est marquée (fiche 289). */
  markAgentResolution(target: CycleTarget, files: readonly string[]): Promise<boolean> {
    return agentMerge.writeMark(this.worktreeGit(target), files)
  }

  /** L'arrêt « à relire » a été dit : la fusion suivante est celle de l'utilisateur (fiche 289). */
  async markReviewed(target: CycleTarget): Promise<void> {
    await agentMerge.markStage(this.worktreeGit(target), 'review')
  }

  /** La marque d'une résolution confiée à l'agent, s'il y en a une (fiche 289). */
  agentResolution(target: CycleTarget): Promise<agentMerge.AgentResolution | undefined> {
    return agentMerge.readMark(this.worktreeGit(target))
  }

  /** Git dans le worktree de cette conversation (`merge-conclude.ts`, `conflict-sides.ts`). */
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
   * Garde un côté d'un conflit sans marqueurs (binaire, modifié/supprimé), au choix (fiche 301).
   * Dans la file du dépôt ; `idle` (aucun tour dans ce worktree) relu juste avant (fiche 316).
   */
  pickSide(target: CycleTarget, file: string, side: ConflictSide, idle?: () => void) {
    return this.inRepoQueue(target.worktree.path, async () => {
      idle?.()
      await pickSide(this.worktreeGit(target), file, side)
    })
  }

  /**
   * Abandonne une fusion arrêtée sur des conflits. Fiche 316 (audit 1.3.0, n° 6) : si la
   * résolution a commencé (à la main ou par l'agent), seulement sur confirmation.
   */
  mergeAbort(
    target: CycleTarget,
    options: { confirmed?: boolean } = {},
    idle?: () => void
  ): Promise<void> {
    // Fiche 316 : dans la file du dépôt, `idle` relu juste avant `merge --abort`.
    return this.inRepoQueue(target.worktree.path, async () => {
      idle?.()
      const git = this.worktreeGit(target)
      // Revue finale A (F1, F2) : ce que l'agent a indexé hors de la fusion (fichier neuf, ignoré
      // ajouté par `add -f`, quelle que soit sa date) sort de l'index d'abord ; `merge --abort` le
      // laisse alors sur le disque.
      await keepOutsideMerge(git)
      if (!options.confirmed) {
        const started =
          (await agentMerge.readMark(git)) !== undefined || (await resolutionStarted(git))
        if (started) throw new ResolutionStarted(t('worktreeCycle.error.abortResolution'))
      }
      await this.exec(target.worktree.path, ['merge', '--abort'], target.id)
      await agentMerge.clearMark(this.worktreeGit(target))
    })
  }

  /**
   * La base avance jusqu'à la branche : dans le dépôt principal si elle y est extraite (le dossier
   * de l'utilisateur reçoit le travail ; git refuse si ses modifications chevauchent), sinon la
   * référence seule ; refusé si la base est extraite dans un autre worktree.
   */
  private async advanceBase(target: CycleTarget, base: string): Promise<void> {
    const { worktree } = target
    if (await this.baseInRoot(target, base)) {
      // Fiche 316 (audit 1.3.0, n° 5) : jamais un fichier ignoré du dossier principal écrasé.
      const main = this.gitIn(worktree.root, target.id)
      const inWay = await ignoredInTheWay(main, 'HEAD', worktree.branch)
      if (inWay.length > 0) {
        throw new Error(t('worktreeCycle.error.ignoredInTheWay', { files: inWay.join(', ') }))
      }
      const result = await this.gitRun(
        worktree.root,
        ['merge', '--ff-only', worktree.branch],
        target.id,
        120_000
      )
      if (result.code !== 0) {
        throw new Error(t('worktreeCycle.error.mainDirty', { detail: gitError(result.stderr) }))
      }
      return
    }
    const repo = startFolder(worktree)
    const elsewhere = (await this.worktreeList(repo)).find(
      (w) => w.branch === base && resolve(w.path) !== resolve(worktree.path)
    )
    if (elsewhere) throw new Error(t('worktreeCycle.error.baseElsewhere', { path: elsewhere.path }))
    // Fiche 301 : la base n'avance que si elle est dans la branche (aucun commit de la base perdu),
    // et seulement depuis la tête lue (comparer-échanger : une autre fusion l'a peut-être bougée).
    const head = await this.exec(repo, ['rev-parse', `refs/heads/${base}`], target.id)
    const inside = await this.gitRun(repo, ['merge-base', '--is-ancestor', head, worktree.branch])
    if (inside.code !== 0) throw new Error(t('worktreeCycle.error.baseMoved', { base }))
    const tip = await this.exec(repo, ['rev-parse', worktree.branch], target.id)
    const swap = ['update-ref', `refs/heads/${base}`, tip, head]
    const moved = await this.gitRun(repo, swap, target.id)
    if (moved.code !== 0) throw new Error(t('worktreeCycle.error.baseMoved', { base }))
  }

  /**
   * File git du dépôt de `cwd`, clé : le dossier git commun. Les fusions d'un même dépôt l'une après
   * l'autre (fiche 301) ; « Pousser » et « Publier » après elles, jamais en même temps (fiche 312).
   */
  inRepoQueue<T>(cwd: string, action: () => Promise<T>, label?: QueueLabel): Promise<T> {
    return this.queues.inRepo((args) => this.gitRun(cwd, args), cwd, action, label)
  }

  /** Fusion arrêtée : fichiers en conflit, dont les conflits sans marqueurs indécis (fiche 301). */
  private async mergingView(
    target: CycleTarget
  ): Promise<{ files: string[]; undecided?: string[] }> {
    const files = await this.unmerged(target.worktree.path, target.id)
    const open = await openConflicts(this.worktreeGit(target), files)
    return open?.undecided ? { files, undecided: open.undecided } : { files }
  }

  /* ----- PR ----- */

  /**
   * Forge du dépôt distant de la base (ADR-0041). `fresh` : « Actualiser », un hôte que rien ne
   * déclare est alors dit inconnu.
   */
  private async resolveForge(
    target: CycleTarget,
    base: string,
    fresh = false
  ): Promise<ResolvedForge> {
    return this.forges.resolve(await this.remoteInfo(target, base), fresh)
  }

  /** Dépôt distant de la base et son URL (git seulement, jamais la forge). */
  private async remoteInfo(target: CycleTarget, base: string): Promise<RemoteInfo | undefined> {
    const remote = await this.remoteOf(target, base)
    if (!remote) return undefined
    const url = await this.gitRun(target.worktree.path, ['remote', 'get-url', remote], target.id)
    return { name: remote, ...(url.code === 0 ? { url: text(url.stdout) } : {}) }
  }

  /** Date (ms) d'un commit du worktree ; `undefined` s'il n'est pas connu ici (0.9.1). */
  commitDate(target: CycleTarget, commit: string): Promise<number | undefined> {
    const git = (cwd: string, args: string[], timeoutMs?: number) =>
      this.gitRun(cwd, args, target.id, timeoutMs)
    return commitDateIn(git, target.worktree.path, commit)
  }

  /** « Actualiser » : l'état des outils (`gh`, `glab`) et des MR ouvertes est relu ensuite. */
  forgetGh(): void {
    this.forges.forget()
    this.opened.clear()
    this.budget.clear()
  }

  /** Têtes de PR récupérées en lecture seule (`pr-heads.ts`). */
  private readonly heads = new PrHeads()

  /** Tête d'une PR jamais vue ici : récupérée en lecture seule (ADR-0083), une fois par commit. */
  knowCommit(target: CycleTarget, commit: string): Promise<void> {
    const git = (cwd: string, args: string[], timeoutMs?: number) =>
      this.gitRun(cwd, args, target.id, timeoutMs)
    return this.heads.know(git, target.worktree, commit, () => this.baseBranch(target))
  }

  private remoteOf(target: CycleTarget, base: string): Promise<string | undefined> {
    return remoteOfBase((cwd, args) => this.gitRun(cwd, args), target.worktree, base)
  }

  private async forgeStatus(
    target: CycleTarget,
    remote: RemoteInfo | undefined,
    pushed: boolean,
    fresh?: boolean
  ): Promise<PrAvailability> {
    const forge = await this.forges.resolve(remote, fresh)
    if (!forge.ok) return forge
    const noun = forge.adapter.noun === 'mr' ? { noun: 'mr' as const } : {}
    // Forge sans suivi (GitLab) : la MR ouverte de la branche, si elle a été poussée.
    const open = !forge.adapter.tracks && pushed ? await this.openRequest(target, forge) : undefined
    return { ok: true, remote: forge.remote, ...noun, ...(open ? { open } : {}) }
  }

  /** Demande ouverte de la branche, gardée une minute (une relève par minute au plus). */
  private async openRequest(
    target: CycleTarget,
    forge: Extract<ResolvedForge, { ok: true }>
  ): Promise<{ url: string; title?: string } | undefined> {
    const key = `${target.worktree.path}|${target.worktree.branch}`
    const known = this.opened.get(key)
    if (known && Date.now() - known.at < OPEN_TTL_MS) return known.open
    const running = this.openInflight.get(key)
    if (running) return running
    const lookup = forge.adapter
      .findOpen(this.run, forge.path, {
        cwd: target.worktree.path,
        branch: target.worktree.branch,
        ...(forge.repo ? { repo: forge.repo } : {})
      })
      .then((open) => {
        this.options.log?.(target.id, `${forge.adapter.tool} mr list (open) → ${open ? 1 : 0}`)
        this.opened.set(key, { at: Date.now(), ...(open ? { open } : {}) })
        return open
      })
      .finally(() => this.openInflight.delete(key))
    this.openInflight.set(key, lookup)
    return lookup
  }

  /**
   * Chemin de `gh` pour suivre la PR de ce worktree (fiche 176) : forge GitHub (seule à avoir le
   * suivi, ADR-0041), `gh` installé, connecté, et un dépôt distant ; sinon `undefined`, et le
   * suivi ne lance rien.
   */
  async ghFor(target: CycleTarget): Promise<string | undefined> {
    const forge = await this.resolveForge(target, await this.baseBranch(target))
    return forge.ok && forge.adapter.tracks ? forge.path : undefined
  }

  /**
   * Pousse la branche et ouvre la demande de fusion vers la base par l'outil de la forge (PR par
   * `gh`, MR par `glab`) ; rend celle qui existe déjà.
   */
  async pullRequest(
    chosen: CycleTarget,
    request: { title: string; body: string }
  ): Promise<PrOutcome> {
    // Fiche 316 : la branche vraiment extraite ; sans branche de base ni tête rattachée, refusé.
    const target = await attached(this.worktreeGit(chosen), chosen, { own: true })
    const base = await this.baseBranch(target)
    const forge = await this.resolveForge(target, base)
    if (!forge.ok) {
      throw new Error(
        t(`worktreeCycle.pr.${prBlockerKey(forge.reason)}`, {
          ...(forge.noun ? { context: forge.noun } : {}),
          host: forge.host ?? ''
        })
      )
    }
    const { adapter } = forge
    const noun = adapter.noun === 'mr' ? { noun: 'mr' as const } : {}
    const title = request.title.trim()
    if (!title)
      throw new Error(t('worktreeCycle.error.emptyTitle', noun.noun ? { context: 'mr' } : {}))
    const cwd = target.worktree.path
    const branch = target.worktree.branch
    // Le seul `push` de l'app (ADR-0084), vérifié puis figé (`push-redirect.ts`).
    const run = (args: string[], timeoutMs?: number) => this.gitRun(cwd, args, target.id, timeoutMs)
    await pushForPr(run, forge.remote, branch, (stderr) =>
      adapter.kind === 'github'
        ? gitError(stderr) || t('worktrees.gitFailed', { command: 'push' })
        : forgeErrorText(forge.host, stderr, 'push', branch)
    )
    const repo = forge.repo ? { repo: forge.repo } : {}
    const created = await adapter.create(this.run, forge.path, {
      cwd,
      ...repo,
      base,
      branch,
      title,
      body: request.body
    })
    const verb = adapter.noun === 'mr' ? 'mr' : 'pr'
    this.options.log?.(
      target.id,
      `${adapter.tool} ${verb} create → ${'url' in created ? 0 : created.code}`
    )
    if ('url' in created) {
      this.opened.set(`${cwd}|${branch}`, { at: Date.now(), open: { url: created.url, title } })
      return { url: created.url, existed: false, ...noun }
    }
    const existing = await adapter.findOpen(this.run, forge.path, { cwd, branch, ...repo })
    this.options.log?.(
      target.id,
      `${adapter.tool} ${adapter.kind === 'github' ? 'pr view' : 'mr list'} → ${existing ? 0 : 1}`
    )
    if (existing) {
      this.opened.set(`${cwd}|${branch}`, { at: Date.now(), open: existing })
      return { url: existing.url, existed: true, ...noun }
    }
    if (adapter.kind === 'github') {
      throw new Error(gitError(created.stderr) || t('worktreeCycle.pr.failed'))
    }
    throw new Error(
      forgeErrorText(
        forge.host,
        created.timedOut ? 'i/o timeout' : created.stderr,
        'create',
        branch
      )
    )
  }

  /**
   * Message d'un échec sur GitLab (fiche 189) : ce qu'il faut faire quand la cause est connue
   * (non connecté, hôte injoignable, certificat, droits, branche protégée), sinon la ligne utile
   * de l'erreur ; jamais de jeton.
   */
  /* ----- Nettoyage (`worktree-orphans.ts`) ----- */

  private worktreeList(root: string): Promise<{ path: string; branch?: string }[]> {
    return listWorktrees((cwd, args) => this.gitRun(cwd, args), root)
  }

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
