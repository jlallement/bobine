/**
 * Worktrees git des conversations en parallèle (fiche 036) : chaque conversation lancée « dans un
 * worktree » travaille sur sa propre branche, dans son propre dossier, sans toucher à la copie de
 * travail principale. Les worktrees vont dans `<dépôt>/.worktrees/`, exclu de git localement
 * (`.git/info/exclude`) : aucun fichier suivi n'est modifié, et le dossier hérite de la confiance
 * donnée à l'agent pour le dépôt. Fiche 316 (ADR-0082) : toujours sous le dépôt principal, même
 * lancé depuis le worktree d'une autre conversation (une fille de fille), jamais imbriqués.
 */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isDirectory } from '../agent/process-utils'
import type { Run } from '../simulator/run'
import { gitError } from './git-errors'
import { nativeGitPath } from '../git/git-platform'
import { gitEnv } from '../git/git-queue'
import { assertAllowed, HARDENED } from '../git/command-guard'
import { delay } from '../delay'
import { log } from '../log'
import { repoQueue } from './repo-queue'
import {
  beingErased,
  homeOf,
  leftovers,
  PURGE_PREFIX,
  purge,
  purgeBlock,
  purgeLeftovers,
  restoreAside,
  type InQueue,
  type LeftoverPurge
} from './worktree-purge'
import { launchSystem, relayed, type ProcessSystem } from '../process-launch'
import { t } from 'i18next'
import { startFolder, storageRepo, WORKTREES_DIR } from './worktree-folders'
import {
  dirtyOf,
  disposableSync,
  IGNORED_ARGS,
  lossDetail,
  lossMessage,
  lostRevisions,
  measureLoss,
  nothingToLose,
  type GitAt,
  type Loss
} from './worktree-loss'

export { WORKTREES_DIR, lossDetail }
import type { LossDetail } from '@shared/worktree-cycle'
import { REFUSAL_NOTICE } from '@shared/agent'

/** Branche d'un worktree : `bobine/<date>-<heure>-<hasard>` (`bob/…` avant la fiche 096). */
export const BRANCH_PREFIX = 'bobine/'

export interface WorktreeInfo {
  /**
   * Racine du dossier d'où part le worktree : le dépôt principal, ou le worktree de la mère pour une
   * fille de fille. La fusion y fait avancer la base quand elle y est extraite (fiche 123).
   */
  root: string
  /**
   * Dépôt principal, où le worktree est rangé (`<home>/.worktrees/`, fiche 316). Absent (avant la
   * fiche 316) : `root`, où il était rangé.
   */
  home?: string
  /** Dossier du worktree. */
  path: string
  branch: string
  /** Commit de départ (pour compter les commits faits dans la branche). */
  base: string
  /**
   * Départ explicite (fiche 110) : branche de base, date et sujet du commit de départ, et
   * modifications non commitées du dossier d'origine, qui ne sont pas dans le worktree. Absents
   * des enregistrements d'avant la fiche 110.
   */
  baseBranch?: string
  baseDate?: string
  baseSubject?: string
  dirtyAtStart?: number
}

export interface WorktreeStatus {
  branch: string
  path: string
  /** Fichiers modifiés ou nouveaux, pas encore commités. */
  dirty: number
  /**
   * Commits de la branche qui seraient perdus avec elle : faits depuis le départ et gardés par
   * aucune autre branche ni étiquette (D1 de la recette 1.0.0, fiche 280 ; hors `offBranch`).
   */
  ahead: number
  /** Commits perdus qui ne sont sur aucune branche (tête détachée, revue C v3 D4). */
  offBranch?: number
  /** La branche n'existe plus (renommée) : aucune branche n'est supprimée. */
  branchGone?: true
  /**
   * Fichiers ou dossiers ignorés que la suppression effacerait (`.env.local`, base locale… —
   * fiche 316), hors copies du dossier de départ.
   */
  ignored: number
  /** Les noms des éléments ignorés (fiche 316, revue C M1 : cités tels quels). */
  ignoredNames: string[]
  /** Le reste de ce qui serait perdu, annoncé à part (revue A D3, D8, D9 ; dossiers régénérables). */
  detail: LossDetail
  /**
   * Empreinte de ce qui est montré (revue B, P1-1) : renvoyée telle quelle avec la confirmation,
   * exigée identique au moment de supprimer.
   */
  print: string
  /** Le dossier a disparu (supprimé à la main). */
  missing?: boolean
}

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** Tirages d'un nom de worktree, au plus, avant de laisser l'erreur de git (fix20). */
const NAME_ATTEMPTS = 5
/** `worktree remove` quand le dossier n'a pas pu être mis de côté : un gros worktree prend du temps. */
const REMOVE_TIMEOUT_MS = 10 * 60_000
/** Marque d'une commande git arrêtée par son délai (`exec`). */
const TIMED_OUT = 'BOBINE_TIMED_OUT'

/** Nom court et unique : date et heure, puis quatre caractères au hasard. */
export function worktreeName(now = new Date(), random = randomBytes(2).toString('hex')): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}-${random}`
}

/**
 * Ce que l'utilisateur a vu et confirmé, ou ce qui est déjà sauf (fiches 301, 316) : `seen`,
 * l'empreinte de ce qui lui a été montré (revue B, P1-1 : une identité, pas des nombres) ; `kept`,
 * têtes de PR fusionnées (squash, rebase), dont les commits sont dans la base. Tout est remesuré au
 * moment de supprimer : s'il y a quelque chose à perdre et que ce n'est pas exactement ce qui a été
 * vu, c'est refusé, et rien n'est touché.
 */
export interface RemoveGuard {
  seen?: string
  kept?: readonly string[]
  /** Conversation qui le supprime : son propre enregistrement ne compte pas comme « tenu ». */
  by?: string
  /**
   * Relu dans la file du dépôt, juste avant de supprimer (fiche 316) : lève si un tour travaille
   * dans ce worktree. Les worktrees tenus (`held`) y sont relus aussi, par `assertRemovable`.
   */
  idle?: () => void
}

/** Un worktree tenu par une conversation (historique ou corbeille). */
export interface HeldWorktree {
  id: string
  worktree: WorktreeInfo
}

export class Worktrees {
  private readonly run: Run
  private readonly git: string
  /**
   * Avant la suppression d'un worktree encore sur le disque (fiche 175) : commande `archive` du
   * projet. Ne doit pas lever ; un échec n'empêche pas la suppression.
   */
  beforeRemove?: (info: WorktreeInfo) => Promise<void>
  /**
   * Worktrees tenus en ce moment par des conversations (historique et corbeille), relus à chaque
   * suppression (fiche 316) : un worktree qui sert encore à une autre conversation, ou d'où part
   * celui d'une autre (fille de fille), n'est jamais supprimé. Donné au constructeur ; absent, toute
   * suppression échoue bruyamment (revue B, P3-4).
   */
  private readonly held: (() => readonly HeldWorktree[]) | undefined
  private readonly draw: () => string
  private readonly now: () => Date

  private readonly system: ProcessSystem
  /** Attente avant de réessayer une suppression gênée par un fichier ouvert (Windows). */
  private readonly lockedRetryMs: number
  /** Efface un dossier (essais : simulé). */
  private readonly removeDir: (path: string) => Promise<void>

  constructor(
    run: Run,
    git = 'git',
    options: {
      system?: ProcessSystem
      lockedRetryMs?: number
      removeDir?: (path: string) => Promise<void>
      /** Tirage du suffixe des noms (essais ; quatre caractères hexadécimaux au hasard sinon). */
      draw?: () => string
      /** Worktrees tenus par des conversations (voir `held`) ; l'app les lit au gestionnaire. */
      held?: () => readonly HeldWorktree[]
      /**
       * Horloge des noms (essais) : sans elle, un essai qui compte sur « la même minute » rougit
       * quand la minute tourne entre deux créations (verify macOS du 2026-12-04).
       */
      now?: () => Date
    } = {}
  ) {
    this.run = run
    this.held = options.held
    this.git = git
    this.system = options.system ?? launchSystem()
    this.lockedRetryMs = options.lockedRetryMs ?? 2000
    this.draw = options.draw ?? (() => randomBytes(2).toString('hex'))
    this.now = options.now ?? (() => new Date())
    this.removeDir =
      options.removeDir ??
      ((path) => rm(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }))
  }

  /**
   * `git worktree remove`. Sous Windows (fiche 229), un fichier ouvert par un autre programme
   * (serveur de développement, éditeur, antivirus) empêche d'effacer le dossier. git a pourtant déjà
   * désinscrit le worktree et effacé le reste (vu dans la VM : le relancer répond « is not a
   * working tree ») : on attend, puis on efface ce qui reste du dossier (dans `.worktrees`
   * seulement) et `worktree prune` ; encore verrouillé, on le dit. Unix : une tentative, comme avant.
   */
  private async removeWorktree(info: WorktreeInfo, force: boolean): Promise<void> {
    const args = ['worktree', 'remove', ...(force ? ['--force'] : []), info.path]
    const repo = storageRepo(info)
    // Revue finale C (F1) : un gros `node_modules` (100 000 fichiers et plus) dépassait le délai de
    // `worktree remove`, qui laissait un worktree à moitié effacé. Le dossier vérifié part d'un coup
    // (renommé à côté, dans `.worktrees`), git oublie le worktree, et l'effacement se fait ensuite.
    // Recette 1.4 finale (w1) : verrouillé, git refuse ; dit en une ligne traduite, rien ne bouge.
    if (await this.locked(repo, info.path)) {
      throw new Error(t('worktrees.locked', { name: basename(info.path) }))
    }
    if (await this.moveAside(info, repo)) return
    if (this.system === 'posix') {
      await this.exec(repo, args, REMOVE_TIMEOUT_MS).catch((error: unknown) => {
        throw this.removeFailed(info, error)
      })
      return
    }
    try {
      await this.exec(repo, args)
    } catch (error) {
      if (!WINDOWS_LOCKED.test(String(error))) throw error
      await delay(this.lockedRetryMs, { unref: true })
      await this.removeLeftover(info.path).catch((again: unknown) => {
        throw new Error(
          t('worktrees.lockedWindows', {
            error: again instanceof Error ? again.message : String(again)
          })
        )
      })
      await this.forget(repo, info.path)
    }
  }

  /** Le worktree `path` est-il verrouillé (`git worktree lock`) ? Illisible : non (git le dira). */
  private async locked(repo: string, path: string): Promise<boolean> {
    const list = await this.run(this.git, ['worktree', 'list', '--porcelain'], { cwd: repo })
    if (list.code !== 0) return false
    const blocks = list.stdout.toString('utf8').split('\n\n')
    return blocks.some((block) => {
      const lines = block.split('\n')
      const head = lines[0] ?? ''
      return (
        head.startsWith('worktree ') &&
        samePath(head.slice(9), path) &&
        lines.some((line) => line === 'locked' || line.startsWith('locked '))
      )
    })
  }

  /**
   * Oublie l'enregistrement de **ce** worktree seul, dossier déjà parti (revue finale A 2, G1) :
   * jamais `git worktree prune`, qui oublierait aussi tout autre worktree absent à ce moment
   * (déplacé, sur un disque débranché) avec son index et sa tête détachée.
   */
  private forget(repo: string, path: string): Promise<string> {
    return this.exec(repo, ['worktree', 'remove', '--force', path]).catch(() => '')
  }

  /**
   * Renomme le worktree (déjà vérifié : exactement ce qui a été annoncé) en `.worktrees/` +
   * `PURGE_PREFIX`, puis git oublie son seul enregistrement (`forget`) ; le dossier renommé est
   * effacé en arrière-plan, et le serait au prochain passage s'il restait. Rend `false` (rien n'a
   * bougé) si le renommage échoue, ou si git garde l'enregistrement (worktree verrouillé) : le
   * dossier revient alors à sa place, et `worktree remove` fait le reste.
   */
  private async moveAside(info: WorktreeInfo, repo: string): Promise<boolean> {
    const aside = join(dirname(info.path), `${PURGE_PREFIX}${basename(info.path)}-${this.draw()}`)
    try {
      await rename(info.path, aside)
    } catch {
      return false
    }
    await this.forget(repo, info.path)
    const still = await this.run(this.git, ['worktree', 'list', '--porcelain'], { cwd: repo })
    const listed = still.stdout
      .toString('utf8')
      .split('\n')
      .some((line) => line.startsWith('worktree ') && samePath(line.slice(9), info.path))
    if (still.code !== 0 || listed) {
      // Revue C de l'incrément 3 : un renommage retour raté n'est jamais avalé. Le dossier reste
      // mis de côté, git l'enregistre encore (la purge le refuse) ; c'est dit, et Réglages › Données
      // le montre.
      try {
        await rename(aside, info.path)
      } catch (error) {
        log.warn(`Worktree resté mis de côté (${aside}) :`, error)
        throw new Error(t('worktrees.leftAside', { name: basename(info.path) }))
      }
      return false
    }
    void this.purge(repo, aside)
    return true
  }

  /**
   * Revue C (G5) : « Nettoyer » un orphelin (dans la file du dépôt, après ses vérifications) : le
   * dossier part de côté, git oublie son enregistrement, et l'effacement se fait après la file.
   * `false` : rien n'a bougé (renommage impossible, ou worktree verrouillé remis à sa place).
   */
  setAside(root: string, path: string): Promise<boolean> {
    return this.moveAside({ root, path, branch: '', base: '' }, root)
  }

  /** Dossiers mis de côté dont l'effacement attend la file ou tourne (Réglages : « en cours »). */
  private readonly scheduled = new Set<string>()

  /** Efface un dossier mis de côté, après revérification (`worktree-purge.ts`). */
  private async purge(repo: string, aside: string): Promise<void> {
    this.scheduled.add(aside)
    try {
      if (!(await purge(this.gitAt, repo, aside, this.removeDir, this.queueOf(repo)))) {
        log.warn(`Worktree mis de côté pas encore effacé (${aside})`)
      }
    } finally {
      this.scheduled.delete(aside)
    }
  }

  /**
   * La vérification de toute purge passe par la file du dépôt (revue C de l'incrément 3, H1) :
   * jamais pendant qu'un `moveAside` attend le renommage retour d'un worktree verrouillé.
   * L'effacement, lui, se fait hors de la file (J1, `worktree-purge.ts`).
   */
  private queueOf(repo: string): InQueue {
    const git = (args: string[]) => this.run(this.git, args, { cwd: repo })
    return (action) => repoQueue.inRepo(git, repo, action)
  }

  /** Les effacements interrompus de `repo` (app quittée), repris ; rend ceux qui restent. */
  purgeLeftovers(repo: string): Promise<string[]> {
    return purgeLeftovers(this.gitAt, repo, this.removeDir, this.queueOf(repo))
  }

  /** Les effacements interrompus de `repo`, avec la raison de ceux qui ne peuvent pas reprendre. */
  async leftoverPurges(repo: string): Promise<LeftoverPurge[]> {
    const found = await leftovers(repo)
    return Promise.all(
      found.map(async (path) => {
        // Revue C (G5) : un effacement qui tourne se dit « en cours », sans « Reprendre ».
        if (this.scheduled.has(path) || beingErased(path)) return { path, erasing: true }
        const block = await purgeBlock(this.gitAt, repo, path)
        if (!block) return { path }
        // J2 : un worktree que git enregistre encore peut revenir à sa place, si elle est libre.
        const home = block === 'registered' ? await homeOf(this.gitAt, repo, path) : undefined
        return { path, block, ...(home ? { home: home.home, homeTaken: home.taken } : {}) }
      })
    )
  }

  /** « Remettre à sa place » un worktree resté mis de côté (J2), dans la file du dépôt. */
  restoreAside(repo: string, aside: string): Promise<'restored' | 'taken' | 'refused'> {
    return restoreAside(this.gitAt, repo, aside, this.queueOf(repo))
  }

  /** Reprend un effacement interrompu (Réglages › Données) ; `true` si le dossier est parti. */
  resumePurge(repo: string, aside: string): Promise<boolean> {
    return purge(this.gitAt, repo, aside, this.removeDir, this.queueOf(repo))
  }

  /** `worktree remove` interrompu (délai) : dit en clair, avec la reprise (« Nettoyer » à nouveau). */
  private removeFailed(info: WorktreeInfo, error: unknown): Error {
    const timedOut = String(error).includes(TIMED_OUT)
    return timedOut
      ? new Error(t('worktrees.removeTimedOut', { name: basename(info.path) }))
      : error instanceof Error
        ? error
        : new Error(String(error))
  }

  /** Reste d'un worktree que git n'a pas pu effacer (Windows) ; jamais hors de `.worktrees`. */
  private removeLeftover(path: string): Promise<void> {
    return this.removeDir(path)
  }

  private async exec(cwd: string, args: string[], timeoutMs = 30_000): Promise<string> {
    const result = await this.run(this.git, args, { cwd, timeoutMs })
    if (result.timedOut) throw new Error(`${TIMED_OUT} ${args[0] ?? ''}`)
    if (result.code !== 0) {
      // En entier (fiche 123) : pour un verrou, la dernière ligne seule ne dit pas lequel.
      throw new Error(
        gitError(result.stderr) || t('worktrees.gitFailed', { command: args[0] ?? '' })
      )
    }
    return text(result.stdout)
  }

  /**
   * Où ranger le worktree (fiche 316) : le dépôt principal (le premier de `git worktree list`)
   * quand le dossier de départ est lui-même un worktree de Bobine rangé chez lui (une fille qui
   * lance sa fille) ; sinon le dossier de départ, comme avant — un worktree que l'utilisateur a
   * ajouté ailleurs garde les siens chez lui, et un dépôt nu n'a pas de copie de travail.
   */
  private async homeOf(root: string): Promise<string> {
    const listed = await this.exec(root, ['worktree', 'list', '--porcelain']).catch(() => '')
    const [first = '', ...fields] = listed.split('\n\n')[0]?.split('\n') ?? []
    if (!first.startsWith('worktree ') || fields.includes('bare')) return root
    const main = nativeGitPath(first.slice('worktree '.length))
    return isDirectory(main) && isInside(join(main, WORKTREES_DIR), root) ? main : root
  }

  /** Le dossier est-il dans un dépôt git qui a déjà un commit ? */
  async canCreate(workspace: string): Promise<boolean> {
    const head = await this.run(this.git, ['rev-parse', '--verify', '--quiet', 'HEAD'], {
      cwd: workspace,
      timeoutMs: 10_000
    })
    return head.code === 0
  }

  /**
   * Nouveau worktree sur une nouvelle branche, depuis le commit courant du dossier, rangé sous le
   * dépôt principal (fiche 316). Rend aussi le dossier de travail de la conversation : le même
   * sous-dossier, dans le worktree. Un sous-dossier pas encore commité n'y serait pas : refusé
   * avant de rien créer (fiche 316), jamais une conversation « en worktree » qui travaille ailleurs.
   */
  async create(workspace: string): Promise<WorktreeInfo & { workspace: string }> {
    // Dossier disparu (worktree nettoyé, 0.9.1, D21) : dit tout de suite, sans lancer git.
    if (!isDirectory(workspace)) throw new Error(t('worktrees.folderGone', { folder: workspace }))
    const root = nativeGitPath(
      await this.exec(workspace, ['rev-parse', '--show-toplevel']).catch(() => {
        throw new Error(t('worktrees.notRepo'))
      })
    )
    const base = await this.exec(workspace, ['rev-parse', 'HEAD']).catch(() => {
      throw new Error(t('worktrees.noCommit'))
    })
    const prefix = await this.exec(workspace, ['rev-parse', '--show-prefix'])
    if (prefix) await this.assertCommitted(workspace, prefix)
    const start = await this.startOf(workspace)
    const home = await this.homeOf(root)
    await this.exclude(root)
    await mkdir(join(home, WORKTREES_DIR), { recursive: true })
    const { branch, path } = await this.addFresh(home, base)
    return {
      root,
      home,
      path,
      branch,
      base,
      ...start,
      workspace: prefix ? join(path, prefix.replace(/\/+$/, '')) : path
    }
  }

  /** Le sous-dossier est-il dans le commit de départ (sinon absent du worktree) ? */
  private async assertCommitted(workspace: string, prefix: string): Promise<void> {
    const folder = prefix.replace(/\/+$/, '')
    const found = await this.run(this.git, ['cat-file', '-e', `HEAD:${folder}`], {
      cwd: workspace,
      timeoutMs: 10_000
    })
    if (found.code !== 0) {
      throw new Error(`${REFUSAL_NOTICE}: ${t('worktrees.notCommitted', { folder })}`)
    }
  }

  /**
   * `git worktree add` sous un nom neuf. Le suffixe est tiré au hasard dans la minute : deux
   * worktrees du même dépôt dans la même minute (« Tout lancer » de cinq tâches filles) peuvent
   * tomber sur le même nom (CI Linux du 2026-11-26, fix20). Une branche ou un dossier déjà là : un
   * autre tirage, quelques fois au plus ; perdu entre la vérification et l'ajout (créations
   * simultanées), de même. Le format des noms ne change pas.
   */
  private async addFresh(root: string, base: string): Promise<{ branch: string; path: string }> {
    for (let attempt = 1; ; attempt++) {
      const name = worktreeName(this.now(), this.draw())
      // Préfixe au nom de l'app (ADR-0013), quel que soit l'agent. Les branches `bob/…` des
      // worktrees créés avant restent gérées : la suppression part de la branche de la conversation.
      const branch = `${BRANCH_PREFIX}${name}`
      const path = join(root, WORKTREES_DIR, name)
      const taken = async () =>
        isDirectory(path) ||
        (await this.run(this.git, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
          cwd: root,
          timeoutMs: 10_000
        }).then((r) => r.code === 0))
      const last = attempt >= NAME_ATTEMPTS
      if (!last && (await taken())) continue
      try {
        await this.exec(root, ['worktree', 'add', '-b', branch, path, base], 120_000)
        return { branch, path }
      } catch (error) {
        if (last || !(await taken())) throw error
      }
    }
  }

  /**
   * D'où part le worktree (fiche 110) : branche courante du dossier (absente : HEAD détachée),
   * date et sujet de son commit, et nombre de modifications non commitées du dossier.
   */
  private async startOf(
    workspace: string
  ): Promise<Pick<WorktreeInfo, 'baseBranch' | 'baseDate' | 'baseSubject' | 'dirtyAtStart'>> {
    const branch = await this.run(this.git, ['symbolic-ref', '--quiet', '--short', 'HEAD'], {
      cwd: workspace,
      timeoutMs: 10_000
    })
    const shown = await this.exec(workspace, ['show', '-s', '--format=%cI%n%s', 'HEAD']).catch(
      () => ''
    )
    const [baseDate = '', ...subject] = shown.split('\n')
    const porcelain = await this.run(this.git, ['status', '--porcelain', '-uall'], {
      cwd: workspace,
      timeoutMs: 30_000
    })
    const dirtyAtStart =
      porcelain.code === 0 ? text(porcelain.stdout).split('\n').filter(Boolean).length : 0
    return {
      ...(branch.code === 0 ? { baseBranch: text(branch.stdout) } : {}),
      ...(baseDate ? { baseDate } : {}),
      ...(subject.length ? { baseSubject: subject.join('\n').trim() } : {}),
      dirtyAtStart
    }
  }

  /** Git lancé dans un dossier, pour les comptes de `worktree-loss.ts`. */
  private readonly gitAt: GitAt = (cwd, args) =>
    this.run(this.git, args, { cwd, timeoutMs: 30_000 })

  /**
   * Ce que la suppression emporterait (fiche 316, un seul compte : `worktree-loss.ts`) :
   * modifications non commitées, commits gardés nulle part ailleurs, fichiers ignorés, et
   * l'empreinte de tout cela. Dossier disparu : `missing`. Un compte illisible lève, jamais 0.
   */
  async status(info: WorktreeInfo, kept: readonly string[] = []): Promise<WorktreeStatus> {
    const loss = await measureLoss(this.gitAt, info, kept)
    return {
      branch: info.branch,
      path: info.path,
      dirty: dirtyOf(loss.changes),
      // Revue C v3 D4 : les commits de la branche, et à part ceux qui ne sont sur aucune.
      ahead: loss.commits.length - loss.offBranch.length,
      ...(loss.offBranch.length > 0 ? { offBranch: loss.offBranch.length } : {}),
      ...(loss.branchKept ? {} : { branchGone: true as const }),
      ignored: loss.ignored.length,
      ignoredNames: loss.ignored,
      detail: lossDetail(loss),
      print: loss.print,
      ...(loss.missing ? { missing: true } : {})
    }
  }

  /** Les conversations qui tiennent des worktrees, hors `by` ; absent : erreur (revue B, P3-4). */
  private othersThan(by: string | undefined): WorktreeInfo[] {
    if (!this.held) throw new Error('Worktrees : liste des worktrees tenus absente (held)')
    return this.held()
      .filter((h) => h.id !== by)
      .map((h) => h.worktree)
  }

  /** Les conversations qui partent de ce worktree ou de sa branche (fille de fille). */
  dependentsOf(info: WorktreeInfo, by?: string): WorktreeInfo[] {
    return this.othersThan(by).filter(
      (w) =>
        w.path !== info.path &&
        (samePath(w.root, info.path) ||
          (w.baseBranch === info.branch && samePath(storageRepo(w), storageRepo(info))))
    )
  }

  /**
   * Garde-fou de toute suppression (fiches 301, 316), vérifié avant de toucher à quoi que ce
   * soit ; lève, et rien n'est supprimé :
   * - si le worktree sert encore à une autre conversation (« Repartir »), ou si une autre part de
   *   lui ou de sa branche (fille de fille : sa base, et les commits de la mère qu'elle porte) ;
   * - s'il y a quelque chose à perdre (commits, modifications, fichiers ignorés) et que ce n'est pas
   *   exactement ce que l'utilisateur a vu (`seen`, empreinte : revue B, P1-1) ;
   * - si le dossier contient le worktree d'une autre conversation (rangé dedans avant la 316).
   * Rend ce qui sera perdu : `--force` seulement s'il y a des modifications (vues et confirmées).
   */
  async assertRemovable(info: WorktreeInfo, options: RemoveGuard = {}): Promise<Loss> {
    const others = this.othersThan(options.by)
    if (others.some((w) => samePath(w.path, info.path))) {
      throw new Error(t('worktrees.stillHeld', { path: info.path }))
    }
    const dependents = this.dependentsOf(info, options.by)
    if (dependents.length > 0) {
      throw new Error(
        t('worktrees.baseOfOthers', { count: dependents.length, branch: info.branch })
      )
    }
    const nested = await this.nestedIn(info)
    if (nested.length > 0) throw new Error(t('worktrees.nested', { count: nested.length }))
    const loss = await measureLoss(this.gitAt, info, options.kept ?? [])
    if (!nothingToLose(loss) && loss.print !== options.seen) {
      throw new Error(await lossMessage(this.gitAt, info, loss, options.seen !== undefined))
    }
    return loss
  }

  /** Le dossier du worktree est-il encore là (git y répond) ? Sinon : supprimé à la main. */
  private async present(path: string): Promise<boolean> {
    const status = await this.run(this.git, ['status', '--porcelain'], {
      cwd: path,
      timeoutMs: 30_000
    })
    return status.code === 0
  }

  /** Worktrees du dépôt rangés dans ce dossier (encore sur le disque), lui excepté. */
  private async nestedIn(info: WorktreeInfo): Promise<string[]> {
    // Sans `-z` (git 2.36 et plus seulement) : un chemin par ligne `worktree <chemin>`.
    const list = await this.exec(storageRepo(info), ['worktree', 'list', '--porcelain'])
    return list
      .split('\n')
      .filter((field) => field.startsWith('worktree '))
      .map((field) => nativeGitPath(field.slice('worktree '.length)))
      .filter((path) => isInside(info.path, path) && isDirectory(path))
  }

  /**
   * Supprime le worktree et sa branche, après le garde-fou (`assertRemovable`) : jamais plus de
   * commits, de modifications ou de fichiers ignorés que ce que l'utilisateur a vu. `--force`
   * seulement s'il y a des modifications non commitées, et qu'elles ont été confirmées.
   */
  async remove(info: WorktreeInfo, options: RemoveGuard = {}): Promise<void> {
    const repo = storageRepo(info)
    if (!isInside(join(repo, WORKTREES_DIR), info.path)) {
      throw new Error(t('worktrees.outside', { root: WORKTREES_DIR, path: info.path }))
    }
    const loss = await this.assertRemovable(info, options)
    // Un effacement d'avant, interrompu (app quittée) : fini maintenant (revue finale C, F1).
    void this.purgeLeftovers(repo)
    if (await this.present(info.path)) await this.beforeRemove?.(info).catch(() => {})
    // Fiche 316 (intégration de la 312) : la suppression dans la file du dépôt, après une fusion,
    // un commit ou une poussée en cours ; tours et worktrees tenus relus là, au moment même.
    const git = (args: string[]) => this.run(this.git, args, { cwd: repo })
    await repoQueue.inRepo(git, repo, async () => {
      options.idle?.()
      if (await this.present(info.path)) {
        // `archive` a pu durer : remesuré, et toujours identique à ce qui a été vu (revue B, P2-3).
        const again = await this.assertRemovable(info, options)
        if (again.print !== loss.print) {
          throw new Error(await lossMessage(this.gitAt, info, again, options.seen !== undefined))
        }
        // `--force` seulement pour ce qui a été vu : des modifications, ou des sous-modules (git
        // refuse sans, revue A D4), leurs commits comptés à part.
        await this.removeWorktree(info, again.changes.length > 0 || again.submodules.length > 0)
      } else {
        await this.forget(repo, info.path)
      }
      await this.exec(repo, ['branch', '-D', info.branch]).catch(() => '')
    })
  }

  /**
   * Version immédiate de `remove`, sans `--force`, pour la fermeture de l'app : un worktree resté
   * intact (conversation jamais commencée) disparaît ; un worktree modifié reste, comme une branche
   * qui porte des commits faits à la main (terminal, éditeur), ou dont le compte est illisible.
   */
  removeIfUntouchedSync(info: WorktreeInfo, by?: string): void {
    const repo = storageRepo(info)
    if (!isInside(join(repo, WORKTREES_DIR), info.path)) return
    // Fiche 316 : jamais un worktree tenu par une autre conversation, ou d'où part une autre (son
    // dossier ou sa branche) ; la liste absente, rien n'est retiré.
    if (!this.held) return
    if (this.othersThan(by).some((w) => samePath(w.path, info.path))) return
    if (this.dependentsOf(info, by).length > 0) return
    // L'environnement de git de l'app : chemins longs sous Windows (fiche 229), configuration
    // venue de l'environnement retirée partout (revue A v3, B1).
    const env = { env: gitEnv(process.env, this.system) }
    // Borné : à la fermeture, jamais plus de quelques secondes par brouillon (revue B, P3-2).
    // La même barrière et les mêmes réglages imposés que le lanceur de l'app (revue A v3).
    const git = (cwd: string, args: readonly string[], timeout = 5_000) => {
      assertAllowed(this.git, args)
      return execFileSync(...relayed(this.git, [...HARDENED, ...args], process.env, { cwd }), {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout,
        maxBuffer: 16 * 1024 * 1024,
        ...env
      })
    }
    try {
      // Le même compte que `worktree-loss.ts` : tête du worktree, branche si elle existe,
      // modifications, ignorés (`--directory`, hors copies du départ) — rien, ou il reste.
      const head = git(info.path, ['rev-parse', '--verify', '--quiet', 'HEAD']).trim()
      let exists = true
      try {
        git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${info.branch}`])
      } catch {
        exists = false
      }
      const revisions = lostRevisions({
        ...(exists ? { branch: info.branch } : {}),
        tips: head ? [head] : []
      })
      if (git(repo, ['rev-list', '--count', ...revisions]).trim() !== '0') return
      if (git(info.path, ['status', '--porcelain', '-uall']).trim()) return
      const from = startFolder(info)
      const ignored = git(info.path, IGNORED_ARGS).split('\0').filter(Boolean)
      if (ignored.some((entry) => !disposableSync(join(info.path, entry), join(from, entry))))
        return
      // Sans `--force` : modifié entre-temps, git refuse, et le worktree reste.
      // Effacer un `node_modules` préparé peut prendre plus que les lectures.
      git(repo, ['worktree', 'remove', info.path], 30_000)
      git(repo, ['branch', '-D', info.branch])
    } catch {
      // Modifié entre-temps, illisible, ou déjà parti : on n'insiste pas, le worktree reste.
    }
  }

  /** `/.worktrees/` dans `.git/info/exclude` (local au dépôt, jamais commité). */
  private async exclude(root: string): Promise<void> {
    const common = nativeGitPath(await this.exec(root, ['rev-parse', '--git-common-dir']))
    const dir = isAbsolute(common) ? common : resolve(root, common)
    const file = join(dir, 'info', 'exclude')
    const current = await readFile(file, 'utf8').catch(() => '')
    const line = `/${WORKTREES_DIR}/`
    if (current.split('\n').some((l) => l.trim() === line)) return
    await mkdir(join(dir, 'info'), { recursive: true })
    await appendFile(
      file,
      `${current && !current.endsWith('\n') ? '\n' : ''}# Worktrees de Bobine\n${line}\n`
    )
  }
}

/** Effacement refusé par Windows : fichier ouvert ailleurs, ou accès refusé pendant l'effacement. */
const WINDOWS_LOCKED =
  /Permission denied|Directory not empty|Invalid argument|being used by another process|unable to (unlink|rmdir)|failed to delete/i

function samePath(a: string, b: string): boolean {
  return resolve(a) === resolve(b)
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel) && !rel.includes(`..${sep}`)
}
