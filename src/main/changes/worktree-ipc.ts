/**
 * Canaux IPC du cycle complet d'un worktree (fiche 110), branchés par `ipc.ts` (à son plafond de
 * lignes), comme `childHandlers`. Les arguments viennent du renderer : vérifiés ici. Fiche 123 :
 * « Committer d'abord » dans le dossier principal, et « Committer » hors worktree
 * (`changes:commit`), par le même code, dans le dossier de la conversation.
 */
import { appNotice, packagedApp } from '../app-notices'
import type { Message } from '@shared/i18n/message'
import { readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { t } from 'i18next'
import type { IpcEventContract, IpcHandlers } from '@shared/ipc'
import {
  conflictPrompt,
  type MergeOutcome,
  type OrphanWorktree,
  type OrphanRef,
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
import { ResolutionStarted } from './merge-guards'
import { FolderPush } from './folder-push'
import { assertIdle, folderPushHandlers, type FolderPushChannel } from './folder-push-ipc'

/** Ce que le cycle demande au gestionnaire de conversations. */
export type WorktreeHost = Pick<
  ConversationManager,
  | 'worktreeOf'
  | 'worktreePaths'
  | 'leaveWorktree'
  | 'canLeaveWorktree'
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
    | 'orphans'
    | 'removeOrphan'
    | 'knowCommit'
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
  worktrees: Pick<
    Worktrees,
    | 'remove'
    | 'assertRemovable'
    | 'dependentsOf'
    | 'purgeLeftovers'
    | 'resumePurge'
    | 'leftoverPurges'
  >
  /** Dossiers récents (Réglages) : des dépôts où chercher des orphelins. */
  recentWorkspaces: () => string[]
  /** Worktrees des conversations de la corbeille : gardés avec elles, jamais orphelins (fiche 228). */
  trashed?: () => WorktreeInfo[]
  /** Retour après coup sans conversation affichée où se poser (avis en haut de la fenêtre). */
  appNotice?: (message: Message) => void
  /** « Pousser » et « Publier la branche » (fiche 312) ; absent : canaux indisponibles. */
  push?: Pick<FolderPush, 'state' | 'push' | 'publish' | 'top'>
}

/** Branchement réel (`index.ts`) : `gh` cherché dans le PATH, commandes dans `agents.log`. */
/**
 * BOBINE_GH, BOBINE_GLAB : outil imposé (essais de bout en bout : un faux `gh` ou `glab`, jamais
 * GitHub ni GitLab) ; vide = pas d'outil. Sans effet dans l'app installée (fiche 316, revue A v3,
 * B3) : un programme d'un autre nom y échapperait à la barrière.
 */
export function forcedForgeTools(
  env: NodeJS.ProcessEnv,
  packaged: boolean
): { gh?: string; glab?: string } {
  if (packaged) return {}
  return {
    ...(env['BOBINE_GH'] !== undefined ? { gh: env['BOBINE_GH'] } : {}),
    ...(env['BOBINE_GLAB'] !== undefined ? { glab: env['BOBINE_GLAB'] } : {})
  }
}

export function worktreeCycleDeps(
  run: Run,
  conversations: WorktreeHost,
  worktrees: Pick<
    Worktrees,
    | 'remove'
    | 'assertRemovable'
    | 'dependentsOf'
    | 'purgeLeftovers'
    | 'resumePurge'
    | 'leftoverPurges'
  >,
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
  env: {
    path?: () => string | undefined
    packaged?: boolean
  } = {}
): WorktreeCycleDeps {
  const pathEnv = env.path ?? (() => process.env['PATH'])
  const log = (id: string | undefined, line: string) =>
    agentLog.line({ ...(id ? { conversation: id } : {}), agent: 'git' }, line)
  const { gh: forced, glab: forcedGlab } = forcedForgeTools(
    process.env,
    env.packaged ?? packagedApp()
  )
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
    // Fiche 316 (revue P2) : la PR de la branche créée par Bobine, jamais celle d'une branche que
    // l'agent a prise (peut-être celle d'un collègue) : fusion et corrections d'office comprises.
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
  // Revue finale C 2 (G1) : au démarrage, les effacements interrompus des dépôts connus de Bobine
  // (conversations, corbeille, dossiers récents ; jamais un balayage du disque) sont repris.
  const known = knownRepos({
    conversations,
    ...(trash ? { trashed: () => trash.worktrees() } : {}),
    recentWorkspaces: () => settings.current.recentWorkspaces
  })
  void Promise.all(known.map((repo) => worktrees.purgeLeftovers(repo))).then(
    () => send?.('worktree:orphansChanged', null),
    () => {}
  )
  const push = new FolderPush(run, {
    log,
    queue: (cwd, action) => cycle.inRepoQueue(cwd, action, 'push')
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
      // Fiche 316 : worktrees rangés sous le dépôt principal, même ceux des filles de filles.
      ...holding.flatMap((w) => w.home ?? []),
      ...recentWorkspaces(),
      ...conversations.state().conversations.map((c) => c.workspace)
    ]
    const known = [...new Set(roots)]
    const found = await cycle.orphans(known, new Set(holding.map((w) => w.path)))
    // Revue finale C 2 (G1) : les effacements interrompus restent visibles, à reprendre.
    return [...found, ...(await purgesIn(available().worktrees, known))]
  }
  /**
   * La conversation du worktree est-elle au travail (tour en cours, accord attendu) ? Un agent qui
   * démarre (`starting`, au redémarrage de l'app) n'écrit rien : ce n'est pas un tour (rc.2 : sur un
   * Mac lent, la vue Git lue à ce moment restait grisée).
   */
  const ownTurn = (found: CycleTarget) => {
    const { conversations } = available()
    // Fiche 316 (revue P7) : toute conversation qui travaille dans ce worktree (« Repartir »).
    const here = (c: { id: string }) =>
      c.id === found.id ||
      (found.sharedWith !== undefined &&
        conversations.worktreeOf(c.id)?.worktree.path === found.worktree.path)
    return conversations
      .state()
      .conversations.find((c) => here(c) && c.status !== 'starting' && inTurn(c))
  }
  /** Titres des conversations dont le worktree part de celui-ci (fille de fille, fiche 316). */
  const dependentTitles = (found: CycleTarget): string[] => {
    const { conversations, worktrees } = available()
    const starts = new Set(worktrees.dependentsOf(found.worktree, found.id).map((w) => w.path))
    if (starts.size === 0) return []
    return conversations
      .state()
      .conversations.filter((c) => {
        const path = conversations.worktreeOf(c.id)?.worktree.path
        return !!path && starts.has(path)
      })
      .map((c) => c.title)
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
   * Relu dans la file du dépôt, juste avant une commande qui supprime ou réécrit (fiche 316) :
   * aucun tour de cette conversation, de qui partage son worktree, ni de qui travaille dedans.
   */
  const idleNow = (id: string) => () => {
    const { conversations } = available()
    const now = conversations.worktreeOf(id)
    if (!now) return
    assertOwnIdle(now)
    assertIdle(conversations.state().conversations, now.worktree.path, id)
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
        // Fiche 316 : la branche vraiment fusionnée (l'agent a pu en changer).
        branch: before?.branch ?? found.worktree.branch,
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
  /** Worktrees en cours de nettoyage (revue B v4 N3). */
  const cleaning = new Set<string>()
  /** « Nettoyer » (fiches 110, 301, 316) : le corps du canal, appelé un seul à la fois par worktree. */
  async function cleanupNow(
    conversation: string,
    found: ReturnType<WorktreeHost['worktreeOf']>,
    options: unknown
  ) {
    const { conversations, worktrees, cycle } = available()
    // Fiche 301 : tout ce qui refuserait le nettoyage est vérifié avant d'y toucher — un tour
    // dans ce worktree (fiche 316 : de toute conversation qui le partage), des commits, des
    // modifications ou des fichiers ignorés au-delà de ce que l'utilisateur a vu.
    const head = available().prs?.mergedHead(conversation)
    // Tête de la PR jamais vue ici : récupérée en lecture seule avant de compter (revue B, P3-5).
    if (found && head) await cycle.knowCommit(found, head)
    // PR fusionnée par squash ou rebase : ses commits sont dans la base, sans y être contenus.
    const guard = {
      ...seenOf(options),
      ...(head ? { kept: [head] } : {}),
      by: conversation,
      idle: idleNow(conversation)
    }
    // Fiche 316 : partagé (« Repartir »), cette conversation le quitte, il reste à l'autre.
    const shared = found?.sharedWith !== undefined
    if (found) {
      assertOwnIdle(found)
      // Revue B v3 D5 : la conversation pourra-t-elle quitter le worktree (une fille qui répond
      // ailleurs refuse l'archivage) ? Vérifié avant toute suppression ; `remove` vérifie le reste.
      conversations.canLeaveWorktree(conversation)
    }
    // Fiche 287 : lu avant que la fille soit archivée et sa branche supprimée.
    const recorder = new ChildMergeRecorder(conversations)
    const motherId = recorder.motherOf(conversation)
    const merged = motherId && found ? await mergedFacts(cycle, found, !!head) : undefined
    // Revue A D4 : supprimé d'abord ; la conversation ne quitte son worktree qu'en cas de succès
    // (un refus de git la laisse telle quelle). ADR-0083 : rien sur le distant.
    if (found && !shared) await worktrees.remove(found.worktree, guard)
    available().prs?.forget(conversation)
    conversations.leaveWorktree(conversation)
    if (found && shared) {
      // Revue C M5, v3 D5 : dit dans la conversation qui garde le worktree, et en haut de la
      // fenêtre (la conversation affichée ensuite n'y est pour rien).
      const message: Message = {
        key: 'worktreeCycle.cleanup.sharedDone',
        params: { title: found.title }
      }
      if (found.sharedWithId) {
        conversations.post(found.sharedWithId, { type: 'notice', level: 'info', message })
      }
      const notify = available().appNotice ?? appNotice
      notify(message)
    }
    recorder.cleaned(conversation, motherId, merged)
    return { state: conversations.state() }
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
          const busy = ownTurn(found)
          // Revue C F4 : nommer l'autre conversation dont le tour retient la fusion.
          const turn = busy
            ? { turn: true as const, ...(busy.id !== found.id ? { turnBy: busy.title } : {}) }
            : {}
          // Revue C M6 : « Nettoyer » grisé d'avance quand une conversation part de ce worktree.
          const dependents = dependentTitles(found)
          const extra = { ...turn, ...(dependents.length ? { dependents } : {}) }
          return review && !view.merged && !view.merging
            ? { ...view, review, ...extra }
            : { ...view, ...extra }
        })
    },
    'worktree:commit': (id, request) => {
      const found = target(id)
      const commit = parseCommit(request)
      const { cycle, conversations } = available()
      // Fiche 312 (revue B, 2) : dans la file du dépôt, après une poussée ou une fusion en cours ;
      // E1 vérifié là, au moment même. Fiche 316 : aussi les tours de qui partage ce worktree.
      return cycle.inRepoQueue(found.worktree.path, async () => {
        assertIdle(conversations.state().conversations, found.worktree.path, found.id)
        assertOwnIdle(target(id))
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
        assertOwnIdle(target(id))
        return cycle.undoCommit(found, commit)
      })
      return undefined
    },
    'worktree:merge': (id, options) => {
      const found = target(id)
      assertOwnIdle(found)
      assertFolderIdle(available(), found)
      const stash = { stash: wantsStash(options) }
      const commit = commitOf(options)
      if (!commit) return recorded(found, () => available().cycle.merge(found, stash))
      assertNoTurn(available(), found)
      const { conversations } = available()
      const idle = () => assertIdle(conversations.state().conversations, found.worktree.root)
      return recorded(found, () => commitThenMerge(available().cycle, found, commit, stash, idle))
    },
    'worktree:mergeContinue': (id, options) => {
      const found = target(id)
      assertOwnIdle(found)
      assertFolderIdle(available(), found)
      return recorded(found, () =>
        available().cycle.mergeContinue(found, { stash: wantsStash(options) })
      )
    },
    'worktree:mergeAbort': async (id, options) => {
      const found = target(id)
      // Fiche 300 : `git merge --abort` réécrit le dossier du worktree, où l'agent écrirait encore.
      assertOwnIdle(found)
      // Fiche 316 : une résolution commencée ne se perd que sur confirmation ; sans elle, rien
      // n'est touché et l'interface la demande.
      const done = await available()
        .cycle.mergeAbort(found, { confirmed: isConfirmed(options) }, idleNow(found.id))
        .then(
          () => undefined,
          (error: unknown) => {
            if (error instanceof ResolutionStarted) return { needsConfirm: true as const }
            throw error
          }
        )
      return done
    },
    'worktree:pickSide': async (id, file, side) => {
      const found = target(id)
      // Comme « Abandonner » : réécrit un fichier du worktree, où l'agent écrirait encore.
      assertOwnIdle(found)
      if (side !== 'branch' && side !== 'base') throw new Error('Paramètre invalide : side')
      await available().cycle.pickSide(found, str(file, 'file'), side, idleNow(found.id))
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
        assertFolderIdle(available(), found)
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
      const conversation = str(id, 'id')
      const found = available().conversations.worktreeOf(conversation)
      // Revue B v4 N3 : un seul nettoyage à la fois par worktree (double clic) ; le second est refusé.
      const key = found?.worktree.path ?? conversation
      if (cleaning.has(key)) throw new Error(t('worktreeCycle.cleanup.already'))
      cleaning.add(key)
      try {
        return await cleanupNow(conversation, found, options)
      } finally {
        cleaning.delete(key)
      }
    },
    ...folderHandlers(available),
    'worktree:orphans': orphans,
    'worktree:removeOrphan': async (value) => {
      await removeOrphanNow(available(), parseOrphan(value), held)
      return orphans()
    }
  }
}

/**
 * « Committer puis fusionner » (fiche 287) : refusé avant tout commit tant qu'un tour tourne
 * dans la conversation elle-même (son worktree bouge) ou dans le dossier principal du dépôt.
 */
function assertNoTurn(deps: WorktreeCycleDeps, found: CycleTarget): void {
  const { conversations } = deps.conversations.state()
  const own = conversations.find((c) => c.id === found.id)
  const busy = own && inTurn(own) ? own : turnInFolder(conversations, found.worktree.root)
  if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
}
/**
 * Fiche 300 : la fusion fait avancer la base dans le dossier principal, et « Mettre de côté » y
 * range les modifications (`git stash -u`) ; refusée tant qu'un tour y écrit (la mère, une fille
 * en lecture seule…), avec ou sans commit d'abord.
 */
function assertFolderIdle(deps: WorktreeCycleDeps, found: CycleTarget): void {
  const { conversations } = deps.conversations.state()
  const busy = turnInFolder(conversations, found.worktree.root)
  if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
}
/**
 * Conversation hors worktree (fiches 123, 312) : « Committer », « Défaire », « Pousser » et
 * « Publier », dans la file du dépôt ; un tour dans le dossier, vérifié au moment même, les refuse.
 */
function folderHandlers(
  available: () => WorktreeCycleDeps
): Pick<IpcHandlers, 'changes:commit' | 'changes:undoCommit' | FolderPushChannel> {
  /** Dossier d'une conversation ordinaire : où « Committer » hors worktree committe. */
  const folder = (id: unknown) => {
    const conversation = str(id, 'id')
    const workspace = available().conversations.workspaceOf(conversation)
    return { id: conversation, workspace, cwd: workspace }
  }
  return {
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
    })
  }
}

/** L'utilisateur a confirmé (« Abandonner la fusion » malgré une résolution commencée). */
const isConfirmed = (options: unknown): boolean =>
  typeof options === 'object' &&
  options !== null &&
  (options as { confirmed?: unknown }).confirmed === true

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
/**
 * L'empreinte de ce que l'utilisateur a vu et confirmé (fiche 316, revue B, P1-1) : remesurée au
 * moment de supprimer ; différente, refusé. Tout le reste : absente.
 */
const seenOf = (options: unknown): { seen?: string } => {
  if (typeof options !== 'object' || options === null) return {}
  const { seen } = options as Record<string, unknown>
  return typeof seen === 'string' && /^[0-9a-f]{8,64}$/.test(seen) ? { seen } : {}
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

function parseOrphan(value: unknown): OrphanRef {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { root, path, branch, print, purge } = value as Record<string, unknown>
  return {
    root: str(root, 'root'),
    path: str(path, 'path'),
    branch: typeof branch === 'string' ? branch : '',
    ...(purge === true ? { purge: true as const } : {}),
    // Fiche 316 : l'empreinte de ce que la liste a montré ; différente, la suppression est refusée.
    ...(typeof print === 'string' && /^[0-9a-f]{8,64}$/.test(print) ? { print } : {})
  }
}

/** Les effacements interrompus des dépôts connus, montrés comme des orphelins à reprendre. */
async function purgesIn(
  worktrees: Pick<Worktrees, 'leftoverPurges'>,
  repos: readonly string[]
): Promise<OrphanWorktree[]> {
  const found = await Promise.all(
    repos.map(async (root) => ({ root, left: await worktrees.leftoverPurges(root) }))
  )
  return found.flatMap(({ root, left }) =>
    left.map(({ path, block }) => ({
      root,
      path,
      branch: '',
      dirty: 0,
      ahead: 0,
      ignored: 0,
      print: '',
      purge: true as const,
      ...(block ? { purgeBlocked: block } : {})
    }))
  )
}

/**
 * Les dépôts que Bobine connaît (revue C de l'incrément 3, H2) : worktrees tenus (dépôt de départ
 * et dépôt principal), corbeille, dossiers récents, dossiers des conversations (les mêmes que la
 * recherche des orphelins). La reprise d'un effacement ne vise qu'eux, au
 * démarrage comme depuis Réglages › Données ; jamais un dossier venu d'ailleurs.
 */
export function knownRepos(deps: {
  conversations: Pick<WorktreeHost, 'worktreePaths' | 'state'>
  trashed?: () => WorktreeInfo[]
  recentWorkspaces: () => string[]
}): string[] {
  return [
    ...new Set([
      ...deps.conversations.worktreePaths().flatMap((w) => [w.root, w.home ?? w.root]),
      ...(deps.trashed?.() ?? []).flatMap((w) => [w.root, w.home ?? w.root]),
      ...deps.recentWorkspaces(),
      // Les dossiers des conversations, comme la recherche des orphelins.
      ...deps.conversations.state().conversations.map((c) => c.workspace)
    ])
  ].filter(Boolean)
}

/**
 * « Nettoyer » un orphelin (Réglages › Données), ou reprendre un effacement interrompu (revue
 * finale C 2, G1). Les worktrees tenus et les dossiers d'où ils partent sont relus dans la file du
 * dépôt, au moment de supprimer : la liste de l'interface a pu vieillir (restauration).
 */
async function removeOrphanNow(
  deps: WorktreeCycleDeps,
  orphan: OrphanRef,
  held: () => WorktreeInfo[]
): Promise<void> {
  const { cycle, worktrees } = deps
  if (orphan.purge) {
    // H2 : seulement un dépôt connu de Bobine, comme au démarrage.
    if (!knownRepos(deps).some((repo) => resolve(repo) === resolve(orphan.root))) {
      throw new Error(t('settings.data.orphans.purgeFailed'))
    }
    if (!(await worktrees.resumePurge(orphan.root, orphan.path))) {
      throw new Error(t('settings.data.orphans.purgeFailed'))
    }
    return
  }
  await cycle.removeOrphan(orphan, () => ({
    holding: new Set(held().map((w) => w.path)),
    starts: new Set(held().map((w) => w.root))
  }))
  // Les effacements interrompus du même dépôt sont repris au passage.
  await worktrees.purgeLeftovers(orphan.root).catch(() => [])
}
