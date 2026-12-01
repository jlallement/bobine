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
import { appendFile, mkdir, readFile, rm } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isDirectory } from '../agent/process-utils'
import type { Run } from '../simulator/run'
import { gitError } from './git-errors'
import { nativeGitPath } from '../git/git-platform'
import { gitEnv } from '../git/git-queue'
import { delay } from '../delay'
import { launchSystem, relayed, type ProcessSystem } from '../process-launch'
import { t } from 'i18next'

export const WORKTREES_DIR = '.worktrees'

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
   * aucune autre branche, étiquette ou branche distante (D1 de la recette 1.0.0, fiche 280).
   */
  ahead: number
  /** Le dossier a disparu (supprimé à la main). */
  missing?: boolean
}

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** Tirages d'un nom de worktree, au plus, avant de laisser l'erreur de git (fix20). */
const NAME_ATTEMPTS = 5

/** Nom court et unique : date et heure, puis quatre caractères au hasard. */
export function worktreeName(now = new Date(), random = randomBytes(2).toString('hex')): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}-${random}`
}

/**
 * Révisions de `git rev-list --count` qui comptent les commits de `branch` qu'on perdrait en la supprimant
 * (D1 de la recette 1.0.0, fiche 280) : ceux qu'aucune autre référence ne garde, ni branche locale
 * (la cible où la fille a été fusionnée, celle de la mère, une petite-fille…), ni étiquette, ni
 * branche distante. Compter depuis le seul commit de départ (`base..branch`) annonçait « perdus »
 * des commits déjà fusionnés. `base` (facultatif) écarte en plus l'historique d'avant le départ,
 * que la conversation n'a pas fait. Les noms de branche ne contiennent ni `*`, ni `?`, ni `[`
 * (`git check-ref-format`) : `--exclude` les prend donc tels quels.
 */
export function lostRevisions(
  branch: string,
  base?: string,
  kept: readonly string[] = [],
  tips: readonly string[] = []
): string[] {
  return [
    ...(branch ? [branch] : []),
    // Fiche 316 : la tête du worktree détachée de sa branche part aussi avec lui.
    ...tips,
    ...(base ? [`^${base}`] : []),
    // Fiche 301 : tête d'une PR fusionnée (squash, rebase) — son contenu est dans la base.
    ...kept.map((commit) => `^${commit}`),
    '--not',
    ...(branch ? [`--exclude=${branch}`] : []),
    '--branches',
    '--tags',
    '--remotes',
    '--'
  ]
}

/**
 * Ce que l'utilisateur accepte ou ce qui est déjà sauf (fiche 301) : `lost`, commits annoncés perdus
 * et confirmés ; `kept`, têtes de PR fusionnées (squash, rebase), dont les commits sont dans la base.
 */
export interface RemoveGuard {
  lost?: number
  kept?: readonly string[]
}

export class Worktrees {
  private readonly run: Run
  private readonly git: string
  /**
   * Avant la suppression d'un worktree encore sur le disque (fiche 175) : commande `archive` du
   * projet. Ne doit pas lever ; un échec n'empêche pas la suppression.
   */
  beforeRemove?: (info: WorktreeInfo) => Promise<void>
  private readonly draw: () => string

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
    } = {}
  ) {
    this.run = run
    this.git = git
    this.system = options.system ?? launchSystem()
    this.lockedRetryMs = options.lockedRetryMs ?? 2000
    this.draw = options.draw ?? (() => randomBytes(2).toString('hex'))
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
    const repo = repoOf(info)
    if (this.system === 'posix') {
      await this.exec(repo, args)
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
      await this.exec(repo, ['worktree', 'prune']).catch(() => '')
    }
  }

  /** Reste d'un worktree que git n'a pas pu effacer (Windows) ; jamais hors de `.worktrees`. */
  private removeLeftover(path: string): Promise<void> {
    return this.removeDir(path)
  }

  private async exec(cwd: string, args: string[], timeoutMs = 30_000): Promise<string> {
    const result = await this.run(this.git, args, { cwd, timeoutMs })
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
    if (found.code !== 0) throw new Error(t('worktrees.notCommitted', { folder }))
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
      const name = worktreeName(new Date(), this.draw())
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

  /** Modifications non commitées et commits de la branche, avant de la supprimer. */
  async status(info: WorktreeInfo): Promise<WorktreeStatus> {
    const porcelain = await this.run(this.git, ['status', '--porcelain'], {
      cwd: info.path,
      timeoutMs: 30_000
    })
    if (porcelain.code !== 0) {
      return { branch: info.branch, path: info.path, dirty: 0, ahead: 0, missing: true }
    }
    const dirty = text(porcelain.stdout).split('\n').filter(Boolean).length
    const head = await this.headOf(info)
    const ahead = Number(
      await this.exec(repoOf(info), [
        'rev-list',
        '--count',
        ...lostRevisions(info.branch, info.base, [], head ? [head] : [])
      ]).catch(() => '0')
    )
    return {
      branch: info.branch,
      path: info.path,
      dirty,
      ahead: Number.isFinite(ahead) ? ahead : 0
    }
  }

  /**
   * Garde-fou de toute suppression (fiche 301), vérifié avant de toucher à quoi que ce soit : lève
   * si la branche porte des commits qu'aucune autre référence ne garde, au-delà de `lost` — le
   * compte que l'utilisateur a vu et accepté (« 3 commits seront perdus ») —, ou si le dossier
   * contient le worktree d'une autre conversation (une fille partie de ce worktree), que
   * `git worktree remove` emporterait avec lui, fichiers non commités compris.
   */
  async assertRemovable(info: WorktreeInfo, options: RemoveGuard = {}): Promise<void> {
    const lost = await this.lostCount(info, options.kept ?? [])
    if (lost > Math.max(0, options.lost ?? 0)) {
      throw new Error(t('worktrees.lostCommits', { count: lost, branch: info.branch }))
    }
    const nested = await this.nestedIn(info)
    if (nested.length > 0) throw new Error(t('worktrees.nested', { count: nested.length }))
  }

  /**
   * Commits de la branche qui seraient perdus avec elle ; 0 si elle n'existe plus. Illisible : lève
   * (jamais « 0 » par défaut, qui laisserait tout supprimer).
   */
  private async lostCount(info: WorktreeInfo, kept: readonly string[]): Promise<number> {
    const repo = repoOf(info)
    const ref = await this.run(
      this.git,
      ['show-ref', '--verify', '--quiet', `refs/heads/${info.branch}`],
      {
        cwd: repo,
        timeoutMs: 10_000
      }
    )
    // Fiche 316 : la tête du worktree, si elle n'est plus sur la branche (HEAD détachée par
    // l'agent), part avec lui ; ses commits gardés nulle part comptent aussi.
    const head = await this.headOf(info)
    if (ref.code !== 0 && !head) return 0
    const known = await this.knownCommits(repo, kept)
    const revisions = lostRevisions(
      ref.code === 0 ? info.branch : '',
      info.base,
      known,
      head ? [head] : []
    )
    const count = Number(await this.exec(repo, ['rev-list', '--count', ...revisions]))
    if (!Number.isFinite(count)) throw new Error(t('worktrees.gitFailed', { command: 'rev-list' }))
    return count
  }

  /** Commits présents dans le dépôt, parmi ceux-là (une tête de PR jamais récupérée est ignorée). */
  private async knownCommits(root: string, commits: readonly string[]): Promise<string[]> {
    const known: string[] = []
    for (const commit of commits) {
      if (!/^[0-9a-f]{7,64}$/i.test(commit)) continue
      const found = await this.run(this.git, ['cat-file', '-e', `${commit}^{commit}`], {
        cwd: root,
        timeoutMs: 10_000
      })
      if (found.code === 0) known.push(commit)
    }
    return known
  }

  /**
   * Commit en tête du worktree quand il n'est plus celui de sa branche (HEAD détachée, autre
   * branche) ; `undefined` sinon, ou dossier disparu.
   */
  private async headOf(info: WorktreeInfo): Promise<string | undefined> {
    if (!isDirectory(info.path)) return undefined
    const head = await this.run(this.git, ['rev-parse', '--verify', '--quiet', 'HEAD'], {
      cwd: info.path,
      timeoutMs: 10_000
    })
    const tip = await this.run(
      this.git,
      ['rev-parse', '--verify', '--quiet', `refs/heads/${info.branch}`],
      { cwd: info.path, timeoutMs: 10_000 }
    )
    const commit = text(head.stdout)
    return head.code === 0 && commit && commit !== text(tip.stdout) ? commit : undefined
  }

  /** Worktrees du dépôt rangés dans ce dossier (encore sur le disque), lui excepté. */
  private async nestedIn(info: WorktreeInfo): Promise<string[]> {
    // Sans `-z` (git 2.36 et plus seulement) : un chemin par ligne `worktree <chemin>`.
    const list = await this.exec(repoOf(info), ['worktree', 'list', '--porcelain'])
    return list
      .split('\n')
      .filter((field) => field.startsWith('worktree '))
      .map((field) => nativeGitPath(field.slice('worktree '.length)))
      .filter((path) => isInside(info.path, path) && isDirectory(path))
  }

  /**
   * Supprime le worktree et sa branche. Sans `force`, git refuse s'il reste des modifications non
   * commitées. Fiche 301 : refusé, sans rien toucher, si des commits seraient perdus au-delà de
   * `lost` (le compte confirmé par l'utilisateur), ou si un autre worktree est rangé dedans.
   */
  async remove(info: WorktreeInfo, options: RemoveGuard & { force?: boolean } = {}): Promise<void> {
    const repo = repoOf(info)
    if (!isInside(join(repo, WORKTREES_DIR), info.path)) {
      throw new Error(t('worktrees.outside', { root: WORKTREES_DIR, path: info.path }))
    }
    await this.assertRemovable(info, options)
    const status = await this.status(info)
    if (!status.missing) {
      await this.beforeRemove?.(info).catch(() => {})
      await this.removeWorktree(info, options.force === true)
    } else {
      await this.exec(repo, ['worktree', 'prune']).catch(() => '')
    }
    await this.exec(repo, ['branch', '-D', info.branch]).catch(() => '')
  }

  /**
   * Version immédiate de `remove`, sans `--force`, pour la fermeture de l'app : un worktree resté
   * intact (conversation jamais commencée) disparaît ; un worktree modifié reste, comme une branche
   * qui porte des commits faits à la main (terminal, éditeur), ou dont le compte est illisible.
   */
  removeIfUntouchedSync(info: WorktreeInfo): void {
    const repo = repoOf(info)
    if (!isInside(join(repo, WORKTREES_DIR), info.path)) return
    try {
      // Windows (fiche 229) : environnement de git de l'app (chemins longs) ; Unix : comme avant.
      const env = this.system === 'windows' ? { env: gitEnv(process.env, 'windows') } : {}
      // Fiche 316 : la tête du worktree (détachée par un commit fait à la main) compte aussi.
      const head = execFileSync(
        ...relayed(this.git, ['rev-parse', '--verify', '--quiet', 'HEAD'], process.env, {
          cwd: info.path
        }),
        {
          cwd: info.path,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
          timeout: 10_000,
          ...env
        }
      ).trim()
      const lost = execFileSync(
        ...relayed(
          this.git,
          ['rev-list', '--count', ...lostRevisions(info.branch, info.base, [], [head])],
          process.env,
          {
            cwd: repo
          }
        ),
        {
          cwd: repo,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
          timeout: 10_000,
          ...env
        }
      )
      if (lost.trim() !== '0') return
      execFileSync(
        ...relayed(this.git, ['worktree', 'remove', info.path], process.env, {
          cwd: repo
        }),
        {
          cwd: repo,
          stdio: 'ignore',
          timeout: 10_000,
          ...env
        }
      )
      execFileSync(
        ...relayed(this.git, ['branch', '-D', info.branch], process.env, {
          cwd: repo
        }),
        {
          cwd: repo,
          stdio: 'ignore',
          timeout: 10_000,
          ...env
        }
      )
    } catch {
      // Modifié entre-temps, ou déjà parti : on n'insiste pas.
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

/** Dépôt où le worktree est rangé, et où lancer git pour le supprimer (fiche 316). */
export function repoOf(info: Pick<WorktreeInfo, 'root' | 'home'>): string {
  return info.home ?? info.root
}

/**
 * Dossier principal d'une conversation en worktree (fiche 316) : le même sous-dossier dans le
 * dépôt principal. Un worktree rangé dans un autre (enregistrement d'avant la fiche 316) remonte
 * au dépôt qui les tient tous.
 */
export function mainFolder(
  info: Pick<WorktreeInfo, 'root' | 'home' | 'path'>,
  workspace: string
): string {
  const marker = `${sep}${WORKTREES_DIR}${sep}`
  const repo = repoOf(info)
  const at = repo.lastIndexOf(marker)
  const nested = at >= 0 && !repo.slice(at + marker.length).includes(sep)
  const home = info.home ?? (nested ? repo.slice(0, at) : repo)
  return join(home, relative(info.path, workspace))
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel) && !rel.includes(`..${sep}`)
}
