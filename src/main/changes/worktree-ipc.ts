/**
 * Canaux IPC du cycle complet d'un worktree (fiche 110), branchés par `ipc.ts` (à son plafond de
 * lignes), comme `childHandlers`. Les arguments viennent du renderer : vérifiés ici. Fiche 123 :
 * « Committer d'abord » dans le dossier principal, et « Committer » hors worktree
 * (`changes:commit`), par le même code, dans le dossier de la conversation.
 */
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { t } from 'i18next'
import type { IpcEventContract, IpcHandlers } from '@shared/ipc'
import { messageOf } from '@shared/errors'
import {
  conflictPrompt,
  type MergeOutcome,
  type OrphanWorktree,
  type RemoteBranchOutcome,
  type ResolveOutcome
} from '@shared/worktree-cycle'
import { findExecutable } from '../agent/profiles'
import { ChildMergeRecorder, type MergedFacts } from '../conversations/child-merge-record'
import type { ConversationManager } from '../conversations/manager'
import { agentLog } from '../log'
import type { ConversationTrash } from '../conversations/trash'
import type { Run } from '../simulator/run'
import type { PrOptions } from '@shared/pr-tracking'
import { PrWatcher } from './pr-watch'
import type { WorktreeInfo, Worktrees } from './worktrees'
import { commitThenMerge } from './commit-then-merge'
import { inTurn, turnInFolder } from './folder-turn'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { FolderPush } from './folder-push'
import { assertIdle, folderPushHandlers, type FolderPushChannel } from './folder-push-ipc'

/** Ce que le cycle demande au gestionnaire de conversations. */
export type WorktreeHost = Pick<
  ConversationManager,
  | 'worktreeOf'
  | 'worktreePaths'
  | 'leaveWorktree'
  | 'prompt'
  | 'state'
  | 'workspaceOf'
  | 'view'
  | 'post'
>

export interface WorktreeCycleDeps {
  cycle: Pick<
    WorktreeCycle,
    | 'info'
    | 'commit'
    | 'undoCommit'
    | 'commitMain'
    | 'mainDirty'
    | 'baseElsewhere'
    | 'branchState'
    | 'shortHead'
    | 'commitIn'
    | 'undoCommitIn'
    | 'inRepoQueue'
    | 'merge'
    | 'mergeContinue'
    | 'markAgentResolution'
    | 'markReviewed'
    | 'concludeAgent'
    | 'mergeAbort'
    | 'pickSide'
    | 'pullRequest'
    | 'forgetGh'
    | 'deleteRemoteBranch'
    | 'orphans'
    | 'removeOrphan'
  >
  /** Suivi de la PR et de la CI (fiche 176) ; absent : canaux `pr:*` sans suivi. */
  prs?: Pick<
    PrWatcher,
    | 'status'
    | 'refresh'
    | 'refreshNow'
    | 'pushed'
    | 'setOptions'
    | 'fixChecks'
    | 'mergeNow'
    | 'mergedHead'
    | 'forget'
  >
  conversations: WorktreeHost
  /** Suppression d'un worktree et de sa branche (fiche 036), et son garde-fou (fiche 301). */
  worktrees: Pick<Worktrees, 'remove' | 'assertRemovable'>
  /** Dossiers récents (Réglages) : des dépôts où chercher des orphelins. */
  recentWorkspaces: () => string[]
  /** Worktrees des conversations de la corbeille : gardés avec elles, jamais orphelins (fiche 228). */
  trashed?: () => WorktreeInfo[]
  /** « Pousser » et « Publier la branche » (fiche 312) ; absent : canaux indisponibles. */
  push?: Pick<FolderPush, 'state' | 'push' | 'publish' | 'top'>
}

/** Branchement réel (`index.ts`) : `gh` cherché dans le PATH, commandes dans `agents.log`. */
export function worktreeCycleDeps(
  run: Run,
  conversations: WorktreeHost,
  worktrees: Pick<Worktrees, 'remove' | 'assertRemovable'>,
  settings: { current: { recentWorkspaces: string[] } },
  /**
   * Évènements vers les fenêtres (`pr:changed`, fiche 176). Donné, le suivi des PR suit aussi le
   * premier plan des fenêtres (`pr-watch-focus.ts`, chargé à part : les essais de ce module
   * n'importent pas Electron).
   */
  send?: <C extends 'pr:changed' | 'worktree:forge' | 'worktree:orphansChanged'>(
    channel: C,
    change: IpcEventContract[C]
  ) => void,
  /** Le profil : sa corbeille tient des worktrees, et dit quand elle change (fiche 228). */
  profile?: { trash: Pick<ConversationTrash, 'worktrees' | 'onChange'> },
  pathEnv: () => string | undefined = () => process.env['PATH']
): WorktreeCycleDeps {
  const log = (id: string | undefined, line: string) =>
    agentLog.line({ ...(id ? { conversation: id } : {}), agent: 'git' }, line)
  // BOBINE_GH, BOBINE_GLAB : outil imposé (essais de bout en bout : un faux `gh` ou `glab`, jamais
  // GitHub ni GitLab) ; vide = pas d'outil.
  const forced = process.env['BOBINE_GH']
  const forcedGlab = process.env['BOBINE_GLAB']
  const cycle = new WorktreeCycle(run, {
    gh: () => (forced !== undefined ? forced || undefined : findExecutable('gh', pathEnv())),
    glab: () =>
      forcedGlab !== undefined ? forcedGlab || undefined : findExecutable('glab', pathEnv()),
    log,
    onForgeSettled: (id) => send?.('worktree:forge', { id })
  })
  const prs = new PrWatcher({
    run,
    log,
    targetOf: (id) => {
      const found = conversations.worktreeOf(id)
      return found ? { id, cwd: found.worktree.path, branch: found.worktree.branch } : undefined
    },
    ghFor: async (id) => {
      const found = conversations.worktreeOf(id)
      return found ? cycle.ghFor(found) : undefined
    },
    emit: (id, track) => send?.('pr:changed', { id, track }),
    prompt: (id, text) => conversations.prompt(id, text),
    commitDate: async (id, commit) => {
      const found = conversations.worktreeOf(id)
      return found ? cycle.commitDate(found, commit) : undefined
    },
    workflows: async (id) => {
      const found = conversations.worktreeOf(id)
      return found ? hasWorkflows(found.worktree.path) : true
    }
  })
  if (send) void import('./pr-watch-focus').then(({ watchFocus }) => watchFocus(prs))
  // Conversation mise à la corbeille, restaurée ou effacée : la liste des orphelins est à relire.
  const trash = profile?.trash
  trash?.onChange(() => send?.('worktree:orphansChanged', null))
  const push = new FolderPush(run, {
    log,
    queue: (cwd, action) => cycle.inRepoQueue(cwd, action)
  })
  return {
    cycle,
    prs,
    push,
    conversations,
    worktrees,
    recentWorkspaces: () => settings.current.recentWorkspaces,
    ...(trash ? { trashed: () => trash.worktrees() } : {})
  }
}

type WorktreeChannel =
  | Extract<keyof IpcHandlers, `worktree:${string}` | `pr:${string}`>
  | 'changes:commit'
  | 'changes:undoCommit'
  | FolderPushChannel

const str = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !value) throw new Error(`Paramètre invalide : ${name}`)
  return value
}

export function worktreeHandlers(
  deps: WorktreeCycleDeps | undefined
): Pick<IpcHandlers, WorktreeChannel> {
  const available = () => {
    if (!deps) throw new Error(t('ipc.unavailable.worktree'))
    return deps
  }
  const prs = () => {
    const found = available().prs
    if (!found) throw new Error(t('ipc.unavailable.worktree'))
    return found
  }
  const target = (id: unknown): CycleTarget => {
    const found = available().conversations.worktreeOf(str(id, 'id'))
    if (!found) throw new Error(t('worktreeCycle.error.noWorktree'))
    return found
  }
  /** Worktrees tenus en ce moment : conversations de l'historique et de la corbeille. */
  const held = (): WorktreeInfo[] => {
    const { conversations, trashed } = available()
    return [...conversations.worktreePaths(), ...(trashed?.() ?? [])]
  }
  const orphans = async (): Promise<OrphanWorktree[]> => {
    const { cycle, conversations, recentWorkspaces } = available()
    const holding = held()
    const roots = [
      ...holding.map((w) => w.root),
      ...recentWorkspaces(),
      ...conversations.state().conversations.map((c) => c.workspace)
    ]
    return cycle.orphans([...new Set(roots)], new Set(holding.map((w) => w.path)))
  }
  /** Dossier d'une conversation ordinaire : où « Committer » hors worktree committe. */
  const folder = (id: unknown) => {
    const conversation = str(id, 'id')
    const workspace = available().conversations.workspaceOf(conversation)
    return { id: conversation, workspace, cwd: workspace }
  }
  /**
   * « Committer puis fusionner » (fiche 287) : refusé avant tout commit tant qu'un tour tourne
   * dans la conversation elle-même (son worktree bouge) ou dans le dossier principal du dépôt.
   */
  const assertNoTurn = (found: CycleTarget) => {
    const { conversations } = available().conversations.state()
    const own = conversations.find((c) => c.id === found.id)
    const busy = own && inTurn(own) ? own : turnInFolder(conversations, found.worktree.root)
    if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
  }
  /**
   * Fiche 300 : la fusion fait avancer la base dans le dossier principal, et « Mettre de côté » y
   * range les modifications (`git stash -u`) ; refusée tant qu'un tour y écrit (la mère, une fille
   * en lecture seule…), avec ou sans commit d'abord.
   */
  const assertFolderIdle = (found: CycleTarget) => {
    const { conversations } = available().conversations.state()
    const busy = turnInFolder(conversations, found.worktree.root)
    if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
  }
  /**
   * La conversation du worktree est-elle au travail (tour en cours, accord attendu) ? Un agent qui
   * démarre (`starting`, au redémarrage de l'app) n'écrit rien : ce n'est pas un tour (rc.2 : sur un
   * Mac lent, la vue Git lue à ce moment restait grisée).
   */
  const ownTurn = (found: CycleTarget) => {
    const own = available()
      .conversations.state()
      .conversations.find((c) => c.id === found.id)
    return own && own.status !== 'starting' && inTurn(own) ? own : undefined
  }
  /**
   * Fiche 289 (testeur, T10, I2) : pas de fusion pendant un tour de la conversation du worktree ;
   * sinon une demi-résolution partirait, le reste du tour restant non commité.
   */
  const assertOwnIdle = (found: CycleTarget) => {
    const busy = ownTurn(found)
    if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
  }
  /**
   * Fusion d'une fille depuis son onglet Git (fiche 287) : réussie, elle est dite dans le fil de sa
   * mère, comme une fusion faite depuis la carte. Fiche 289 : une résolution de l'agent arrêtée « à
   * relire » y est dite aussi, puis la marque passe au stade relu.
   */
  const recorded = async (
    found: CycleTarget,
    merge: () => Promise<MergeOutcome>
  ): Promise<MergeOutcome> => {
    const { cycle, conversations } = available()
    const recorder = new ChildMergeRecorder(conversations)
    const child = !!recorder.motherOf(found.id)
    const before = child ? await cycle.branchState(found).catch(() => undefined) : undefined
    const outcome = await merge()
    if (outcome.status === 'resolved') {
      if (child) {
        recorder.resolved(found.id, {
          base: outcome.base,
          branch: found.worktree.branch,
          files: outcome.files
        })
      }
      await cycle.markReviewed(found)
    }
    if (child && outcome.status === 'merged') {
      const commit = await cycle.shortHead(found, outcome.base).catch(() => undefined)
      recorder.merged(found.id, {
        base: outcome.base,
        branch: found.worktree.branch,
        ...(commit ? { commit } : {}),
        ...(before
          ? { fileCount: before.files.length, added: before.added, removed: before.removed }
          : {})
      })
    }
    return withTitle(found.id, outcome)
  }
  /** Fusion refusée d'avance : le titre de la mère, d'où proposer le message de commit. */
  const withTitle = (id: string, outcome: MergeOutcome): MergeOutcome => {
    if (outcome.status !== 'main-dirty') return outcome
    const summary = available()
      .conversations.state()
      .conversations.find((c) => c.id === id)
    return summary?.startedFrom ? { ...outcome, title: summary.startedFrom.title } : outcome
  }
  return {
    'worktree:info': (id, options) => {
      const found = available().conversations.worktreeOf(str(id, 'id'))
      if (!found) return Promise.resolve(null)
      const fresh = isFresh(options)
      if (fresh) available().cycle.forgetGh()
      // Fiche 289 : une résolution de l'agent à relire, dite chez la mère, revient dans la vue Git.
      // Fiche 301 : une PR fusionnée (squash, rebase) garde ses commits ; « Nettoyer » ne les compte pas.
      const kept = available().prs?.mergedHead(found.id)
      return available()
        .cycle.info(found, { ...(fresh ? { fresh } : {}), ...(kept ? { kept: [kept] } : {}) })
        .then((view) => {
          const review = new ChildMergeRecorder(available().conversations).review(found.id)
          const turn = ownTurn(found) ? { turn: true as const } : {}
          return review && !view.merged && !view.merging
            ? { ...view, review, ...turn }
            : { ...view, ...turn }
        })
    },
    'worktree:commit': (id, request) => {
      const found = target(id)
      const commit = parseCommit(request)
      const { cycle, conversations } = available()
      // Fiche 312 (revue B, 2) : dans la file du dépôt, après une poussée ou une fusion en cours ;
      // E1 vérifié là, au moment même.
      return cycle.inRepoQueue(found.worktree.path, async () => {
        assertIdle(conversations.state().conversations, found.worktree.path, found.id)
        return cycle.commit(found, commit)
      })
    },
    'worktree:undoCommit': async (id, hash) => {
      const found = target(id)
      const commit = str(hash, 'hash')
      const { cycle, conversations } = available()
      await cycle.inRepoQueue(found.worktree.path, () => {
        // E1 (revue A, D3) : pas de « Défaire » pendant un tour qui écrit dans ce worktree.
        assertIdle(conversations.state().conversations, found.worktree.path, found.id)
        return cycle.undoCommit(found, commit)
      })
      return undefined
    },
    'worktree:merge': (id, options) => {
      const found = target(id)
      assertOwnIdle(found)
      assertFolderIdle(found)
      const stash = { stash: wantsStash(options) }
      const commit = commitOf(options)
      if (!commit) return recorded(found, () => available().cycle.merge(found, stash))
      assertNoTurn(found)
      const { conversations } = available()
      const idle = () => assertIdle(conversations.state().conversations, found.worktree.root)
      return recorded(found, () => commitThenMerge(available().cycle, found, commit, stash, idle))
    },
    'worktree:mergeContinue': (id, options) => {
      const found = target(id)
      assertOwnIdle(found)
      assertFolderIdle(found)
      return recorded(found, () =>
        available().cycle.mergeContinue(found, { stash: wantsStash(options) })
      )
    },
    'worktree:mergeAbort': async (id) => {
      const found = target(id)
      // Fiche 300 : `git merge --abort` réécrit le dossier du worktree, où l'agent écrirait encore.
      assertOwnIdle(found)
      await available().cycle.mergeAbort(found)
      return undefined
    },
    'worktree:pickSide': async (id, file, side) => {
      const found = target(id)
      // Comme « Abandonner » : réécrit un fichier du worktree, où l'agent écrirait encore.
      assertOwnIdle(found)
      if (side !== 'branch' && side !== 'base') throw new Error('Paramètre invalide : side')
      await available().cycle.pickSide(found, str(file, 'file'), side)
      return undefined
    },
    'worktree:resolveWithAgent': async (id, options): Promise<ResolveOutcome> => {
      const { cycle, conversations } = available()
      const found = target(id)
      // Point 7 du testeur : un tour en cours mettrait la consigne en file, sans l'attendre.
      assertOwnIdle(found)
      const info = await cycle.info(found)
      const files = info.merging?.files ?? []
      // Sans conflit en cours (résolu à la main) : la fusion reprend sur ce clic, comme avant.
      if (files.length === 0) {
        assertFolderIdle(found)
        return recorded(found, () => cycle.mergeContinue(found, { stash: wantsStash(options) }))
      }
      // Fiche 289 : le fait est enregistré avant que la consigne parte. Le tour est attendu
      // (`prompt` rend la main à sa fin) ; puis la conclusion s'arrête dans la branche, à relire.
      await cycle.markAgentResolution(found, files)
      // Fiche 301 : une consigne de Bobine, dite comme telle dans le fil (pas un message de
      // l'utilisateur), comme celle d'une fusion lancée depuis la carte des travaux.
      await conversations.prompt(
        found.id,
        conflictPrompt(info.baseBranch, info.branch, files),
        [],
        {
          from: { kind: 'merge', id: found.id, title: found.title }
        }
      )
      return recorded(found, () => cycle.concludeAgent(found))
    },
    'worktree:pullRequest': (id, request) => {
      const found = target(id)
      return available()
        .cycle.pullRequest(found, parsePr(request))
        .then((outcome) => {
          // Fiche 176 : la PR ouverte est suivie tout de suite, de près le temps que GitHub
          // inscrive les contrôles (0.9.1, D16).
          void available()
            .prs?.pushed(found.id)
            .catch(() => {})
          return outcome
        })
    },
    'pr:status': (id) => prs().status(str(id, 'id')),
    'pr:refresh': (id) => {
      const conversation = str(id, 'id')
      available().cycle.forgetGh()
      return prs().refreshNow(conversation)
    },
    'pr:options': (id, options) => prs().setOptions(str(id, 'id'), parsePrOptions(options)),
    'pr:fixChecks': (id) => prs().fixChecks(str(id, 'id')),
    'pr:mergeNow': (id) => prs().mergeNow(str(id, 'id')),
    'worktree:cleanup': async (id, options) => {
      const { conversations, worktrees, cycle } = available()
      const conversation = str(id, 'id')
      // PR fusionnée : la branche distante part aussi, si elle porte encore le dernier commit
      // de la PR (0.9.1, D19), après le nettoyage local ; son échec est rendu.
      let remote: RemoteBranchOutcome | undefined
      const found = conversations.worktreeOf(conversation)
      // Fiche 301 : tout ce qui refuserait le nettoyage est vérifié avant d'y toucher — un tour de
      // la conversation (l'agent travaille dans ce worktree), des commits qui seraient perdus
      // au-delà du compte confirmé, le worktree d'une fille rangé dedans.
      const head = available().prs?.mergedHead(conversation)
      const lost = lostOf(options)
      // PR fusionnée par squash ou rebase : ses commits sont dans la base, sans y être contenus.
      const guard = { ...(lost ? { lost } : {}), ...(head ? { kept: [head] } : {}) }
      if (found) {
        assertOwnIdle(found)
        await worktrees.assertRemovable(found.worktree, guard)
      }
      // Fiche 287 : lu avant que la fille soit archivée et sa branche supprimée.
      const recorder = new ChildMergeRecorder(conversations)
      const motherId = recorder.motherOf(conversation)
      const merged = motherId && found ? await mergedFacts(cycle, found, !!head) : undefined
      available().prs?.forget(conversation)
      const worktree = conversations.leaveWorktree(conversation)
      await worktrees.remove(worktree, { force: true, ...guard })
      // Branche distante après la suppression locale (revue d'intégration, A2) : avant, sa
      // suppression retirait aussi `origin/<branche>`, seul gardien des commits poussés quand la
      // tête de la PR n'est pas connue ici (« Update branch » de GitHub) ; la suppression locale
      // refusait alors après coup, branche distante déjà partie. Elle ne part que si elle porte
      // encore exactement la tête de la PR fusionnée (bail), que la forge garde avec la PR.
      if (found && head) {
        remote = await cycle.deleteRemoteBranch(found, head).then(
          (outcome) =>
            outcome === 'moved' ? { kept: 'moved' as const } : { deleted: true as const },
          (error: unknown) => ({ error: messageOf(error) })
        )
      }
      recorder.cleaned(conversation, motherId, merged)
      return { state: conversations.state(), ...(remote ? { remote } : {}) }
    },
    'changes:commit': async (id, request) => {
      const place = folder(id)
      const commit = parseCommit(request)
      const { cycle, conversations, push } = available()
      const top = (await push?.top(place.cwd)) ?? place.cwd
      // Fiche 312 (revue B, 2) : dans la file du dépôt, jamais pendant une poussée ; E1 vérifié
      // là, au moment même : pas de commit pendant un tour qui écrit dans ce dépôt.
      return cycle.inRepoQueue(place.cwd, async () => {
        assertIdle(conversations.state().conversations, top, place.id)
        return cycle.commitIn(place, commit)
      })
    },
    'changes:undoCommit': async (id, hash) => {
      const place = folder(id)
      const commit = str(hash, 'hash')
      const { cycle, conversations, push } = available()
      const top = (await push?.top(place.cwd)) ?? place.cwd
      // Dans la file : une poussée en cours finit d'abord, et la garde de « Défaire » (commit déjà
      // dans la branche suivie) lit l'état d'après elle (revue B, 2) ; E1 vérifié là (revue A, D3).
      await cycle.inRepoQueue(place.cwd, () => {
        assertIdle(conversations.state().conversations, top, place.id)
        return cycle.undoCommitIn(place, commit)
      })
      return undefined
    },
    ...folderPushHandlers(() => {
      const { push, conversations } = available()
      if (!push) throw new Error(t('ipc.unavailable.worktree'))
      return {
        push,
        folderOf: (id) =>
          conversations.worktreeOf(id) ? undefined : conversations.workspaceOf(id) || undefined,
        conversations: () => conversations.state().conversations
      }
    }),
    'worktree:orphans': orphans,
    'worktree:removeOrphan': async (orphan) => {
      // Revérifié au moment de supprimer : la liste de l'interface a pu vieillir (restauration).
      const holding = new Set(held().map((w) => w.path))
      await available().cycle.removeOrphan(parseOrphan(orphan), holding)
      return orphans()
    }
  }
}

/** « Actualiser » : l'état de `gh` est relu aussi. */
const isFresh = (options: unknown): boolean =>
  typeof options === 'object' && options !== null && (options as { fresh?: unknown }).fresh === true

/**
 * Une CI GitHub dans la branche : un fichier `.yml` ou `.yaml` dans `.github/workflows`. Lu sur le
 * disque, sans appel à GitHub ; une CI externe (statuts) n'est vue qu'à son premier contrôle.
 */
export async function hasWorkflows(worktree: string): Promise<boolean> {
  try {
    const files = await readdir(join(worktree, '.github', 'workflows'))
    return files.some((f) => /\.ya?ml$/i.test(f))
  } catch {
    return false
  }
}

/**
 * Branche d'une fille au moment de la nettoyer (fiche 287) : déjà dans la base, ou sa PR
 * fusionnée (`prMerged`) ; `undefined` sinon, ou illisible.
 */
async function mergedFacts(
  cycle: Pick<WorktreeCycle, 'branchState' | 'shortHead'>,
  found: CycleTarget,
  prMerged: boolean
): Promise<(MergedFacts & { title: string }) | undefined> {
  const state = await cycle.branchState(found).catch(() => undefined)
  const inBase = !!state && state.sinceBase > 0 && state.ahead === 0
  if (!state || !(inBase || prMerged)) return undefined
  const commit = inBase
    ? await cycle.shortHead(found, state.base).catch(() => undefined)
    : undefined
  return {
    title: found.title,
    base: state.base,
    branch: found.worktree.branch,
    ...(commit ? { commit } : {})
  }
}

/** « Committer puis fusionner » (fiche 287) : le commit demandé avec la fusion, vérifié. */
const commitOf = (options: unknown): { message: string; files: string[] } | undefined => {
  if (typeof options !== 'object' || options === null) return undefined
  const { commit } = options as { commit?: unknown }
  return commit === undefined ? undefined : parseCommit(commit)
}

/**
 * Commits dont l'utilisateur a accepté la perte en confirmant « Nettoyer » (fiche 301) : un entier
 * positif ; tout le reste vaut 0 (le garde-fou refuse alors s'il y en a).
 */
const lostOf = (options: unknown): number => {
  if (typeof options !== 'object' || options === null) return 0
  const { lost } = options as { lost?: unknown }
  return typeof lost === 'number' && Number.isSafeInteger(lost) && lost > 0 ? lost : 0
}

/** « Mettre de côté » demandé (fiche 123) ; tout le reste vaut non. */
const wantsStash = (options: unknown): boolean =>
  typeof options === 'object' && options !== null && (options as { stash?: unknown }).stash === true

function parseCommit(value: unknown): { message: string; files: string[] } {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { message, files } = value as Record<string, unknown>
  if (typeof message !== 'string') throw new Error('Paramètre invalide : message')
  if (!Array.isArray(files) || !files.every((f) => typeof f === 'string' && f)) {
    throw new Error('Paramètre invalide : files')
  }
  return { message, files: files as string[] }
}

function parsePr(value: unknown): { title: string; body: string } {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { title, body } = value as Record<string, unknown>
  if (typeof title !== 'string') throw new Error('Paramètre invalide : title')
  if (typeof body !== 'string') throw new Error('Paramètre invalide : body')
  return { title, body }
}

/** Seuls les booléens connus passent ; le reste est ignoré. */
function parsePrOptions(value: unknown): Partial<PrOptions> {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const raw = value as Record<string, unknown>
  const options: Partial<PrOptions> = {}
  if (typeof raw['autoFix'] === 'boolean') options.autoFix = raw['autoFix']
  if (typeof raw['autoMerge'] === 'boolean') options.autoMerge = raw['autoMerge']
  return options
}

function parseOrphan(value: unknown): { root: string; path: string; branch: string } {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { root, path, branch } = value as Record<string, unknown>
  return {
    root: str(root, 'root'),
    path: str(path, 'path'),
    branch: typeof branch === 'string' ? branch : ''
  }
}
