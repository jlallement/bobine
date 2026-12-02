import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from 'i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import type { ChildrenMerge } from '@shared/children-merge'
import type { MergeOutcome } from '@shared/worktree-cycle'
import { emptyTranscript, reduceTranscript, type TranscriptState } from '@shared/transcript'
import { hasWorkflows, worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'
import type { CycleTarget } from './worktree-cycle'

/** Fiche 316 : le relevé des tours, relu dans la file du dépôt juste avant de supprimer. */
const IDLE = expect.any(Function)
/** Les worktrees tenus que le cycle relirait au moment de supprimer un orphelin. */
const heldAt = (removeOrphan: unknown) =>
  (vi.mocked(removeOrphan as (...a: unknown[]) => unknown).mock.lastCall?.[1] as () => unknown)()

function setup(
  options: {
    others?: { id: string; title: string; workspace: string; status: string }[]
    merging?: string[]
    inWorktree?: boolean
    prs?: boolean
    merged?: boolean
    /** Fiche 316 : « Repartir » — c3 partage le worktree de c1, et son agent travaille. */
    sharedBusy?: boolean
    /** Fiche 316 : l'agent a changé de branche dans le worktree (`develop`). */
    moved?: boolean
    unremovable?: string
  } = {}
) {
  const target = {
    id: 'c1',
    title: 'Essai',
    workspace: '/repo/.worktrees/x',
    worktree: { root: '/repo', path: '/repo/.worktrees/x', branch: 'bobine/x', base: 'abc' },
    ...(options.sharedBusy ? { sharedWith: 'Essai · branche' } : {})
  }
  const cycle = {
    info: vi.fn(async () => ({
      title: 'Essai',
      branch: 'bobine/x',
      path: target.worktree.path,
      root: '/repo',
      base: 'abc',
      baseShort: 'abc',
      baseBranch: 'main',
      dirty: 0,
      ahead: 1,
      behind: 0,
      commits: ['feat: x'],
      merged: false,
      ...(options.merging ? { merging: { files: options.merging } } : {}),
      pr: { ok: false as const, reason: 'no-gh' as const }
    })),
    commit: vi.fn(async () => ({ hash: 'deadbeef', short: 'deadbee' })),
    undoCommit: vi.fn(async () => {}),
    commitMain: vi.fn(async () => ({ hash: 'cafe123', short: 'cafe123' })),
    mainDirty: vi.fn(async () => ({
      root: '/repo',
      base: 'main',
      files: [{ path: 'a', status: 'modified' as const }]
    })),
    baseElsewhere: vi.fn(async (): Promise<string | undefined> => undefined),
    branchState: vi.fn(async () => ({
      base: 'main',
      dirty: 0,
      ahead: options.merged ? 0 : 1,
      sinceBase: 1,
      files: ['a.txt', 'b.txt'],
      added: 5,
      removed: 1
    })),
    shortHead: vi.fn(async () => 'f00ba12'),
    commitIn: vi.fn(async () => ({ hash: 'beef456', short: 'beef456' })),
    inRepoQueue: vi.fn(<T>(_cwd: string, action: () => Promise<T>) => action()),
    undoCommitIn: vi.fn(async () => {}),
    merge: vi.fn(async () => ({ status: 'nothing' as const, base: 'main' })),
    mergeContinue: vi.fn(async (): Promise<MergeOutcome> => ({
      status: 'merged',
      kind: 'merge',
      base: 'main'
    })),
    markAgentResolution: vi.fn(async () => true),
    markReviewed: vi.fn(async () => {}),
    concludeAgent: vi.fn(async (): Promise<MergeOutcome> => ({
      status: 'resolved',
      files: ['README.md'],
      base: 'main'
    })),
    mergeAbort: vi.fn(async (_target: CycleTarget, _options?: { confirmed?: boolean }) => {}),
    pickSide: vi.fn(async () => {}),
    pullRequest: vi.fn(async () => ({ url: 'https://x/pull/1', existed: false })),
    orphans: vi.fn(async (roots: readonly string[], known: ReadonlySet<string>) =>
      [...roots]
        .map((root) => ({ root, path: `${root}/.worktrees/o`, branch: 'b', dirty: 0, ahead: 0 }))
        .filter((o) => !known.has(o.path))
    ),
    removeOrphan: vi.fn(async () => {}),
    checkedOutBranch: vi.fn(async (found: CycleTarget) =>
      options.moved ? 'develop' : found.worktree.branch
    ),
    knowCommit: vi.fn(async () => {}),
    forgetGh: vi.fn()
  }
  // « Repartir » (fiche 316) : c3 travaille dans le même worktree que c1.
  if (options.sharedBusy) {
    ;(options.others ??= []).push({
      id: 'c3',
      title: 'Essai · branche',
      workspace: target.workspace,
      status: 'busy'
    })
  }
  /** Autres conversations (la mère dans le dossier principal, fiche 287). */
  const extra = [...(options.others ?? [])]
  const conversations = {
    worktreeOf: vi.fn((id: string) =>
      options.inWorktree === false
        ? null
        : id === 'c1'
          ? target
          : id === 'c3' && options.sharedBusy
            ? { ...target, id: 'c3', title: 'Essai · branche', sharedWith: 'Essai' }
            : null
    ),
    worktreePaths: vi.fn(() => [{ ...target.worktree }, { ...target.worktree }]),
    leaveWorktree: vi.fn(() => target.worktree),
    canLeaveWorktree: vi.fn(() => {}),
    prompt: vi.fn(async () => {}),
    state: vi.fn(() => ({
      activeId: 'c1',
      conversations: [
        {
          id: 'c1',
          title: 'Essai',
          workspace: '/autre',
          branch: 'bobine/x',
          status: 'ready',
          startedFrom: { id: 'm', title: 'Mère' }
        },
        { id: 'c2', title: 'Autre', workspace: '/autre', status: 'ready' },
        ...extra
      ]
    })),
    view: vi.fn(() => ({ transcript: mother })),
    post: vi.fn((id: string, event: AgentEvent) => {
      if (id !== 'm') return false
      mother = reduceTranscript(mother, event)
      if (event.type === 'children-merge') posted.push(event.merge)
      return true
    }),
    workspaceOf: vi.fn((id: string) => (id === 'c2' ? '/autre/app' : target.workspace))
  }
  // Fiche 301 : garde-fou d'avant toute suppression ; refus imposé par `options.unremovable`.
  // Comme `Worktrees.remove`, la suppression passe d'abord par lui (revue B v3 : plus d'appel à
  // part dans le canal, une mesure de moins).
  const assertRemovable = vi.fn(async (_worktree: unknown, _guard?: unknown) => {
    if (options.unremovable) throw new Error(options.unremovable)
  })
  const worktrees = {
    dependentsOf: vi.fn(() => []),
    remove: vi.fn(async (worktree: unknown, guard?: unknown) => {
      await assertRemovable(worktree, guard)
    }),
    assertRemovable,
    purgeLeftovers: vi.fn(async () => []),
    resumePurge: vi.fn(async () => true),
    leftoverPurges: vi.fn(async () => [])
  }
  /** Fil de la mère « m » de c1 : les fusions faites depuis l'onglet Git y sont dites (fiche 287). */
  let mother: TranscriptState = emptyTranscript
  const posted: ChildrenMerge[] = []
  const track = { status: 'none' as const, checkedAt: 0 }
  const prs = {
    status: vi.fn(async () => track),
    refresh: vi.fn(async () => track),
    refreshNow: vi.fn(async () => track),
    pushed: vi.fn(async () => track),
    setOptions: vi.fn(async () => track),
    fixChecks: vi.fn(async () => track),
    mergeNow: vi.fn(async () => track),
    mergedHead: vi.fn(() => (options.merged ? 'h9' : undefined)),
    forget: vi.fn()
  }
  const deps = {
    cycle,
    ...(options.prs === false ? {} : { prs }),
    conversations,
    worktrees,
    recentWorkspaces: () => ['/repo', '/recent']
  } as unknown as WorktreeCycleDeps
  return {
    handlers: worktreeHandlers(deps),
    deps,
    cycle,
    conversations,
    worktrees,
    target,
    prs,
    posted,
    extra
  }
}

describe('canaux IPC du cycle des worktrees (fiche 110)', () => {
  it('info : null hors worktree ; cible vérifiée ; arguments vérifiés', async () => {
    const { handlers, cycle } = setup()
    expect(await handlers['worktree:info']('c2')).toBeNull()
    expect(await handlers['worktree:info']('c1')).toMatchObject({ branch: 'bobine/x' })
    expect(() => handlers['worktree:merge']('c2')).toThrow(t('worktreeCycle.error.noWorktree'))
    expect(() => handlers['worktree:info']('')).toThrow('id')
    expect(() => handlers['worktree:commit']('c1', { message: 'm', files: [''] })).toThrow('files')
    expect(() =>
      handlers['worktree:commit']('c1', { message: 1, files: [] } as unknown as {
        message: string
        files: string[]
      })
    ).toThrow('message')
    expect(await handlers['worktree:commit']('c1', { message: 'm', files: ['a'] })).toEqual({
      hash: 'deadbeef',
      short: 'deadbee'
    })
    expect(cycle.commit).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }), {
      message: 'm',
      files: ['a']
    })
    expect(() =>
      handlers['worktree:pullRequest']('c1', { title: 'x' } as { title: string; body: string })
    ).toThrow('body')
    expect(await handlers['worktree:pullRequest']('c1', { title: 'x', body: '' })).toEqual({
      url: 'https://x/pull/1',
      existed: false
    })
    expect(await handlers['worktree:undoCommit']('c1', 'deadbeef')).toBeUndefined()
    expect(await handlers['worktree:mergeAbort']('c1')).toBeUndefined()
  })

  it('laisser l’agent résoudre : marque, consigne, tour attendu, puis conclusion « à relire » ; rien dans la base (fiche 289)', async () => {
    const { handlers, cycle, conversations, posted } = setup({ merging: ['README.md', 'src/a.ts'] })
    const order: string[] = []
    cycle.markAgentResolution.mockImplementation(async () => {
      order.push('mark')
      return true
    })
    conversations.prompt.mockImplementation(async () => {
      order.push('prompt')
    })
    cycle.concludeAgent.mockImplementation(async () => {
      order.push('conclude')
      return { status: 'resolved' as const, files: ['README.md', 'src/a.ts'], base: 'main' }
    })
    cycle.markReviewed.mockImplementation(async () => {
      order.push('reviewed')
    })
    expect(await handlers['worktree:resolveWithAgent']('c1')).toEqual({
      status: 'resolved',
      files: ['README.md', 'src/a.ts'],
      base: 'main'
    })
    // La marque avant la consigne ; « relu » seulement une fois l'arrêt dit chez la mère.
    expect(order).toEqual(['mark', 'prompt', 'conclude', 'reviewed'])
    expect(cycle.mergeContinue).not.toHaveBeenCalled()
    expect(cycle.merge).not.toHaveBeenCalled()
    const text = String((conversations.prompt.mock.calls as unknown[][])[0]?.[1])
    expect(text).toContain('`main` into `bobine/x`')
    expect(text).toContain('- README.md\n- src/a.ts')
    // Fiche 301 : une consigne de Bobine, dite comme telle dans le fil (pas un message de l'utilisateur).
    expect((conversations.prompt.mock.calls as unknown[][])[0]?.slice(2)).toEqual([
      [],
      { from: { kind: 'merge', id: 'c1', title: 'Essai' } }
    ])
    expect(posted.at(-1)).toMatchObject({
      status: 'review',
      base: 'main',
      rows: [{ childId: 'c1', state: 'resolved', files: ['README.md', 'src/a.ts'] }]
    })
    // La vue Git relue après le commit de la résolution : plus de fusion en cours.
    const { merging: _merging, ...settled } = await cycle.info()
    cycle.info.mockResolvedValueOnce(settled)
    expect(await handlers['worktree:info']('c1')).toMatchObject({
      review: { files: ['README.md', 'src/a.ts'] }
    })
    // Sans conflit en cours (résolu à la main) : ni marque ni consigne, la fusion reprend.
    const quiet = setup()
    await quiet.handlers['worktree:resolveWithAgent']('c1')
    expect(quiet.conversations.prompt).not.toHaveBeenCalled()
    expect(quiet.cycle.markAgentResolution).not.toHaveBeenCalled()
    expect(quiet.cycle.mergeContinue).toHaveBeenCalled()
  })

  it('agent qui démarre (redémarrage de l’app) : pas un tour, « Fusionner » n’est ni grisé ni refusé (rc.2, Mac lent)', async () => {
    const starting = setup()
    starting.conversations.state.mockImplementation(() => ({
      activeId: 'c1',
      conversations: [
        {
          id: 'c1',
          title: 'Essai',
          workspace: '/autre',
          branch: 'bobine/x',
          status: 'starting',
          startedFrom: { id: 'm', title: 'Mère' }
        }
      ]
    }))
    expect((await starting.handlers['worktree:info']('c1'))?.turn).toBeUndefined()
    await starting.handlers['worktree:merge']('c1')
    expect(starting.cycle.merge).toHaveBeenCalled()
  })

  it('fusion, reprise ou « Laisser l’agent résoudre » pendant un tour de la conversation : refusés (fiche 289)', async () => {
    const busy = setup({ merging: ['README.md'] })
    busy.conversations.state.mockImplementation(() => ({
      activeId: 'c1',
      conversations: [
        {
          id: 'c1',
          title: 'Essai',
          workspace: '/autre',
          branch: 'bobine/x',
          status: 'busy',
          startedFrom: { id: 'm', title: 'Mère' }
        }
      ]
    }))
    const why = t('worktreeCycle.error.turnRunning', { title: 'Essai' })
    expect(() => busy.handlers['worktree:merge']('c1')).toThrow(why)
    expect(() => busy.handlers['worktree:mergeContinue']('c1')).toThrow(why)
    await expect(busy.handlers['worktree:resolveWithAgent']('c1')).rejects.toThrow(why)
    expect(busy.cycle.merge).not.toHaveBeenCalled()
    expect(busy.cycle.mergeContinue).not.toHaveBeenCalled()
    expect(busy.conversations.prompt).not.toHaveBeenCalled()
    // La vue Git le sait : « Fusionner » est grisé avec sa raison.
    expect(await busy.handlers['worktree:info']('c1')).toMatchObject({ turn: true })
  })

  it('nettoyage : la conversation quitte le worktree, puis il est supprimé avec sa branche', async () => {
    const { handlers, conversations, worktrees, target } = setup()
    const done = await handlers['worktree:cleanup']('c1')
    expect(done.state).toMatchObject({ activeId: 'c1' })
    expect(done).not.toHaveProperty('remote')
    expect(conversations.leaveWorktree).toHaveBeenCalledWith('c1')
    expect(worktrees.remove).toHaveBeenCalledWith(target.worktree, { by: 'c1', idle: IDLE })
    // PR pas fusionnée : la branche distante reste.
  })

  it('choisir un côté d’un conflit sans marqueurs (fiche 301) : vérifié, refusé pendant un tour', async () => {
    const { handlers, cycle, target } = setup()
    await handlers['worktree:pickSide']('c1', 'image.bin', 'base')
    expect(cycle.pickSide).toHaveBeenCalledWith(target, 'image.bin', 'base', IDLE)
    await expect(
      handlers['worktree:pickSide']('c1', 'image.bin', 'theirs' as unknown as 'base')
    ).rejects.toThrow('side')
    await expect(handlers['worktree:pickSide']('c1', '', 'branch')).rejects.toThrow('file')
    await expect(handlers['worktree:pickSide']('c2', 'image.bin', 'branch')).rejects.toThrow(
      t('worktreeCycle.error.noWorktree')
    )
    expect(cycle.pickSide).toHaveBeenCalledTimes(1)
    const busy = setup()
    busy.conversations.state.mockReturnValue({
      activeId: 'c1',
      conversations: [{ id: 'c1', title: 'Essai', workspace: '/autre', status: 'busy' }]
    } as never)
    await expect(busy.handlers['worktree:pickSide']('c1', 'image.bin', 'base')).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Essai' })
    )
    expect(busy.cycle.pickSide).not.toHaveBeenCalled()
  })

  it('nettoyage refusé par le garde-fou (fiche 301) : rien n’est touché, ni la branche distante', async () => {
    const refused = setup({ merged: true, unremovable: '2 commits seraient perdus' })
    await expect(refused.handlers['worktree:cleanup']('c1')).rejects.toThrow('2 commits')
    expect(refused.conversations.leaveWorktree).not.toHaveBeenCalled()
    // Le garde-fou est celui de `remove` : il refuse avant de rien supprimer.
    expect(refused.worktrees.assertRemovable).toHaveBeenCalled()
    expect(refused.prs.forget).not.toHaveBeenCalled()
  })

  it('nettoyage confirmé : ce qui a été vu (empreinte) va au garde-fou et à la suppression', async () => {
    const { handlers, worktrees, target } = setup()
    await handlers['worktree:cleanup']('c1', { seen: 'a1b2c3d4e5f60718' })
    expect(worktrees.assertRemovable).toHaveBeenCalledWith(target.worktree, {
      seen: 'a1b2c3d4e5f60718',
      by: 'c1',
      idle: IDLE
    })
    // Fiche 316 : plus de `force` d'office ; le garde-fou le décide d'après ce qui a été vu.
    expect(worktrees.remove).toHaveBeenCalledWith(target.worktree, {
      seen: 'a1b2c3d4e5f60718',
      by: 'c1',
      idle: IDLE
    })
  })

  it('empreinte invalide (anciens comptes, texte, nombre) : absente, jamais une permission', async () => {
    for (const options of [{ lost: 3 }, { seen: 'pas une empreinte' }, { seen: 12 }, null]) {
      const { handlers, worktrees, target } = setup()
      await handlers['worktree:cleanup']('c1', options as unknown as { seen: string })
      expect(worktrees.assertRemovable).toHaveBeenCalledWith(target.worktree, {
        by: 'c1',
        idle: IDLE
      })
      expect(worktrees.remove).toHaveBeenCalledWith(target.worktree, { by: 'c1', idle: IDLE })
    }
  })

  it('PR fusionnée (squash, rebase) : sa tête va au garde-fou, à la suppression et à l’état (fiche 301)', async () => {
    const merged = setup({ merged: true })
    await merged.handlers['worktree:info']('c1')
    expect(merged.cycle.info).toHaveBeenLastCalledWith(merged.target, { kept: ['h9'] })
    await merged.handlers['worktree:info']('c1', { fresh: true })
    expect(merged.cycle.info).toHaveBeenLastCalledWith(merged.target, { fresh: true, kept: ['h9'] })
    await merged.handlers['worktree:cleanup']('c1', { seen: 'a1b2c3d4e5f60718' })
    expect(merged.worktrees.assertRemovable).toHaveBeenCalledWith(merged.target.worktree, {
      seen: 'a1b2c3d4e5f60718',
      kept: ['h9'],
      by: 'c1',
      idle: IDLE
    })
    expect(merged.worktrees.remove).toHaveBeenCalledWith(merged.target.worktree, {
      seen: 'a1b2c3d4e5f60718',
      kept: ['h9'],
      by: 'c1',
      idle: IDLE
    })
    // Sans PR fusionnée : rien de gardé en plus, comme avant.
    const plain = setup()
    await plain.handlers['worktree:info']('c1')
    expect(plain.cycle.info).toHaveBeenLastCalledWith(plain.target, {})
  })

  it('nettoyage pendant un tour de la conversation (fiche 301) : refusé avant tout changement', async () => {
    const env = setup({ merged: true })
    env.conversations.state.mockReturnValue({
      activeId: 'c1',
      conversations: [
        {
          id: 'c1',
          title: 'Essai',
          workspace: '/autre',
          branch: 'bobine/x',
          status: 'busy',
          startedFrom: { id: 'm', title: 'Mère' }
        }
      ]
    } as never)
    await expect(env.handlers['worktree:cleanup']('c1')).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Essai' })
    )
    expect(env.conversations.leaveWorktree).not.toHaveBeenCalled()
    expect(env.worktrees.remove).not.toHaveBeenCalled()
  })

  it('fiche 316 : après une PR fusionnée, « Nettoyer » ne touche jamais au distant', async () => {
    const merged = setup({ merged: true })
    const done = await merged.handlers['worktree:cleanup']('c1')
    expect(merged.worktrees.remove).toHaveBeenCalled()
    expect(done).not.toHaveProperty('remote')
    expect(Object.keys(merged.cycle)).not.toContain('deleteRemoteBranch')
  })

  it('fiche 316 (revue P2) : l’agent a pris la branche d’un collègue, PR fusionnée : rien au distant', async () => {
    const moved = setup({ merged: true, moved: true })
    const done = await moved.handlers['worktree:cleanup']('c1')
    expect(done).not.toHaveProperty('remote')
  })

  it('fiche 316 (revue P7) : worktree partagé, l’autre conversation au travail : tout est refusé', async () => {
    const env = setup({ sharedBusy: true })
    const { handlers } = env
    // Certains canaux refusent avant leur promesse (comme avant) : l'erreur, d'où qu'elle vienne.
    const refusal = async (call: () => unknown) => {
      try {
        await call()
      } catch (error) {
        return (error as Error).message
      }
      return ''
    }
    const calls = [
      () => handlers['worktree:merge']('c1'),
      () => handlers['worktree:mergeContinue']('c1'),
      () => handlers['worktree:mergeAbort']('c1'),
      () => handlers['worktree:pickSide']('c1', 'a.txt', 'branch'),
      () => handlers['worktree:commit']('c1', { message: 'm', files: ['a.txt'] }),
      () => handlers['worktree:undoCommit']('c1', 'deadbeef'),
      () => handlers['worktree:resolveWithAgent']('c1')
    ]
    for (const call of calls) expect(await refusal(call)).toContain('répond encore')
    expect(env.cycle.merge).not.toHaveBeenCalled()
    expect(env.cycle.mergeAbort).not.toHaveBeenCalled()
    expect(env.cycle.pickSide).not.toHaveBeenCalled()
    expect(env.cycle.commit).not.toHaveBeenCalled()
    expect(env.cycle.undoCommit).not.toHaveBeenCalled()
    // La vue le dit : boutons grisés pendant le tour de l'autre.
    expect(await handlers['worktree:info']('c1')).toMatchObject({ turn: true })
  })

  it('fiche 316 : « Nettoyer » d’un worktree partagé : la conversation le quitte, il reste à l’autre', async () => {
    const env = setup({ sharedBusy: true })
    env.extra.splice(0)
    await env.handlers['worktree:cleanup']('c1')
    expect(env.conversations.leaveWorktree).toHaveBeenCalledWith('c1')
    expect(env.worktrees.remove).not.toHaveBeenCalled()
  })

  it('revue C v3 D5 : « Archiver » d’un worktree partagé le dit à la conversation qui le garde, et en haut de la fenêtre', async () => {
    const env = setup({ sharedBusy: true })
    env.extra.splice(0)
    const appNotice = vi.fn()
    const before = env.conversations.worktreeOf
    env.conversations.worktreeOf = vi.fn((id: string) => {
      const found = before(id)
      return found && id === 'c1' ? { ...found, sharedWithId: 'c3' } : found
    }) as never
    const handlers = worktreeHandlers({ ...env.deps, appNotice } as unknown as WorktreeCycleDeps)
    await handlers['worktree:cleanup']('c1')
    const message = { key: 'worktreeCycle.cleanup.sharedDone', params: { title: 'Essai' } }
    expect(env.conversations.post).toHaveBeenCalledWith('c3', {
      type: 'notice',
      level: 'info',
      message
    })
    expect(env.conversations.post).not.toHaveBeenCalledWith('c1', expect.anything())
    expect(appNotice).toHaveBeenCalledWith(message)
  })

  it('fiche 316 : « Abandonner » transmet la confirmation de l’utilisateur', async () => {
    const env = setup()
    await env.handlers['worktree:mergeAbort']('c1', { confirmed: true })
    expect(env.cycle.mergeAbort).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'c1' }),
      { confirmed: true },
      IDLE
    )
    await env.handlers['worktree:mergeAbort']('c1')
    expect(env.cycle.mergeAbort).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'c1' }),
      { confirmed: false },
      IDLE
    )
  })

  it('revue finale C 2 (G1) : « Reprendre » un effacement interrompu, revérifié par Worktrees', async () => {
    const { handlers, cycle, worktrees } = setup()
    const purge = {
      root: '/repo',
      path: '/repo/.worktrees/.bobine-purge-x',
      branch: '',
      purge: true as const
    }
    await handlers['worktree:removeOrphan'](purge)
    expect(worktrees.resumePurge).toHaveBeenCalledWith('/repo', '/repo/.worktrees/.bobine-purge-x')
    expect(cycle.removeOrphan).not.toHaveBeenCalled()
    // H2 (revue C de l'incrément 3) : un dépôt que Bobine ne connaît pas : refusé, rien de lancé.
    worktrees.resumePurge.mockClear()
    await expect(
      handlers['worktree:removeOrphan']({
        ...purge,
        root: '/inconnu',
        path: '/inconnu/.worktrees/.bobine-purge-x'
      })
    ).rejects.toThrow(/Rien n’a été effacé/)
    expect(worktrees.resumePurge).not.toHaveBeenCalled()
    worktrees.resumePurge.mockResolvedValueOnce(false)
    await expect(handlers['worktree:removeOrphan'](purge)).rejects.toThrow(/Rien n’a été effacé/)
    // Un orphelin ordinaire : nettoyé, puis les effacements interrompus du dépôt repris.
    await handlers['worktree:removeOrphan']({
      root: '/repo',
      path: '/repo/.worktrees/o',
      branch: 'b'
    })
    expect(worktrees.purgeLeftovers).toHaveBeenCalledWith('/repo')
  })

  it('orphelins : dépôts des worktrees tenus, dossiers récents et dossiers des conversations', async () => {
    const { handlers, cycle } = setup()
    const found = await handlers['worktree:orphans']()
    expect(cycle.orphans).toHaveBeenCalledWith(
      ['/repo', '/recent', '/autre'],
      new Set(['/repo/.worktrees/x'])
    )
    expect(found).toHaveLength(3)
    expect(
      await handlers['worktree:removeOrphan']({
        root: '/repo',
        path: '/repo/.worktrees/o',
        branch: 'b'
      })
    ).toHaveLength(3)
    // Revérifiés au moment de supprimer : les worktrees tenus sont passés au cycle, qui refuse.
    // Fiche 316 : et les dossiers d'où partent des worktrees tenus (une mère n'est pas orpheline).
    // Fiche 316 (revue B) : ce qui a été vu voyage en empreinte (`print`), plus en comptes ; les
    // worktrees tenus sont relus par le cycle, dans la file du dépôt.
    expect(cycle.removeOrphan).toHaveBeenCalledWith(
      { root: '/repo', path: '/repo/.worktrees/o', branch: 'b' },
      expect.any(Function),
      expect.any(Function)
    )
    expect(heldAt(cycle.removeOrphan)).toEqual({
      holding: new Set(['/repo/.worktrees/x']),
      starts: new Set(['/repo'])
    })
    await expect(
      handlers['worktree:removeOrphan']({ root: '', path: 'p', branch: '' })
    ).rejects.toThrow('root')
  })

  it('orphelins : les worktrees de la corbeille sont tenus, relus à chaque appel (fiche 228)', async () => {
    const { cycle, conversations, worktrees } = setup()
    let trashed = [{ root: '/corbeille', path: '/corbeille/.worktrees/t', branch: 't', base: 'a' }]
    const handlers = worktreeHandlers({
      cycle,
      conversations,
      worktrees,
      recentWorkspaces: () => [],
      trashed: () => trashed
    } as unknown as WorktreeCycleDeps)
    expect(await handlers['worktree:orphans']()).toEqual([
      { root: '/repo', path: '/repo/.worktrees/o', branch: 'b', dirty: 0, ahead: 0 },
      { root: '/corbeille', path: '/corbeille/.worktrees/o', branch: 'b', dirty: 0, ahead: 0 },
      { root: '/autre', path: '/autre/.worktrees/o', branch: 'b', dirty: 0, ahead: 0 }
    ])
    const held = new Set(['/repo/.worktrees/x', '/corbeille/.worktrees/t'])
    expect(cycle.orphans).toHaveBeenCalledWith(['/repo', '/corbeille', '/autre'], held)
    const orphan = { root: '/corbeille', path: '/corbeille/.worktrees/t', branch: 't' }
    const seen = orphan
    await handlers['worktree:removeOrphan'](orphan)
    expect(cycle.removeOrphan).toHaveBeenLastCalledWith(
      seen,
      expect.any(Function),
      expect.any(Function)
    )
    expect(heldAt(cycle.removeOrphan)).toEqual({
      holding: held,
      starts: new Set(['/repo', '/corbeille'])
    })
    trashed = []
    // Relus au moment même : la corbeille vidée ne tient plus rien.
    expect(heldAt(cycle.removeOrphan)).toEqual({
      holding: new Set(['/repo/.worktrees/x']),
      starts: new Set(['/repo'])
    })
  })

  it('fusion : « Mettre de côté » transmis ; refus d’avance avec le titre de la mère (fiche 123)', async () => {
    const { handlers, cycle } = setup()
    await handlers['worktree:merge']('c1', { stash: true })
    expect(cycle.merge).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'c1' }), {
      stash: true
    })
    await handlers['worktree:merge']('c1')
    expect(cycle.merge).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'c1' }), {
      stash: false
    })
    cycle.merge.mockImplementationOnce(
      async () =>
        ({
          status: 'main-dirty',
          root: '/repo',
          base: 'main',
          files: [{ path: 'a', status: 'modified' }]
        }) as never
    )
    expect(await handlers['worktree:merge']('c1')).toMatchObject({
      status: 'main-dirty',
      title: 'Mère'
    })
    await handlers['worktree:resolveWithAgent']('c1', { stash: true })
    expect(cycle.mergeContinue).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'c1' }), {
      stash: true
    })
    // « Committer puis fusionner » (fiche 287) : un seul appel, commit vérifié.
    expect(() =>
      handlers['worktree:merge']('c1', { commit: { message: 'm', files: [''] } })
    ).toThrow('files')
    await handlers['worktree:merge']('c1', { stash: true, commit: { message: 'm', files: ['a'] } })
    // E1 part avec le commit, revérifié dans la file du dépôt (seconde revue B, 3).
    expect(cycle.commitMain).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'c1' }),
      { message: 'm', files: ['a'] },
      expect.any(Function)
    )
    expect(cycle.merge).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'c1' }), {
      stash: true
    })
  })

  it('« Committer » hors worktree : dans le dossier de la conversation (fiche 123)', async () => {
    const { handlers, cycle } = setup()
    expect(await handlers['changes:commit']('c2', { message: 'm', files: ['a'] })).toEqual({
      hash: 'beef456',
      short: 'beef456'
    })
    expect(cycle.commitIn).toHaveBeenCalledWith(
      { id: 'c2', workspace: '/autre/app', cwd: '/autre/app' },
      { message: 'm', files: ['a'] }
    )
    expect(await handlers['changes:undoCommit']('c2', 'beef456')).toBeUndefined()
    expect(cycle.undoCommitIn).toHaveBeenCalledWith(
      { id: 'c2', workspace: '/autre/app', cwd: '/autre/app' },
      'beef456'
    )
    expect(() =>
      handlers['changes:commit']('c2', { message: 'm', files: [] as never })
    ).not.toThrow()
    await expect(handlers['changes:undoCommit']('c2', '')).rejects.toThrow('hash')
  })

  it('E1 (fiche 312) : commit refusé pendant un tour qui écrit dans le dossier, rien de commité', async () => {
    const busy = { id: 'b', title: 'Au travail', workspace: '/autre/app/sous', status: 'busy' }
    const { handlers, cycle } = setup({ others: [busy] })
    await expect(handlers['changes:commit']('c2', { message: 'm', files: ['a'] })).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Au travail' })
    )
    expect(cycle.commitIn).not.toHaveBeenCalled()
    // Un tour dans un autre dossier ne bloque rien.
    const elsewhere = setup({ others: [{ ...busy, workspace: '/ailleurs' }] })
    await elsewhere.handlers['changes:commit']('c2', { message: 'm', files: ['a'] })
    expect(elsewhere.cycle.commitIn).toHaveBeenCalled()
  })

  it('E1 (fiche 312) : commit d’un worktree refusé pendant le tour de sa conversation', async () => {
    const inside = { id: 'f', title: 'Fille', workspace: '/repo/.worktrees/x', status: 'busy' }
    const { handlers, cycle } = setup({ others: [inside] })
    await expect(handlers['worktree:commit']('c1', { message: 'm', files: ['a'] })).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Fille' })
    )
    expect(cycle.commit).not.toHaveBeenCalled()
    // La mère au travail dans le dossier principal ne bloque pas le commit du worktree.
    const mother = setup({ others: [{ ...inside, workspace: '/repo' }] })
    await mother.handlers['worktree:commit']('c1', { message: 'm', files: ['a'] })
    expect(mother.cycle.commit).toHaveBeenCalled()
  })

  it('suivi de la PR (fiche 176) : canaux, options vérifiées, suivi après « Ouvrir une PR »', async () => {
    const { handlers, prs } = setup()
    await handlers['pr:status']('c1')
    expect(prs.status).toHaveBeenCalledWith('c1')
    await handlers['pr:fixChecks']('c1')
    expect(prs.fixChecks).toHaveBeenCalledWith('c1')
    await handlers['pr:options']('c1', {
      autoMerge: true,
      autoFix: 'oui',
      other: 1
    } as unknown as { autoMerge: boolean })
    expect(prs.setOptions).toHaveBeenCalledWith('c1', { autoMerge: true })
    expect(() => handlers['pr:options']('c1', null as unknown as object)).toThrow()
    expect(() => handlers['pr:status']('')).toThrow()
    await handlers['worktree:pullRequest']('c1', { title: 'x', body: '' })
    // Branche poussée : relève rapprochée (0.9.1, D16).
    expect(prs.pushed).toHaveBeenCalledWith('c1')
    await handlers['pr:mergeNow']('c1')
    expect(prs.mergeNow).toHaveBeenCalledWith('c1')
    await handlers['worktree:cleanup']('c1')
    expect(prs.forget).toHaveBeenCalledWith('c1')
    const without = setup({ prs: false })
    expect(() => without.handlers['pr:status']('c1')).toThrow(t('ipc.unavailable.worktree'))
  })

  it('« Actualiser » relit l’état de gh (0.9.1, D7)', async () => {
    const { handlers, cycle, prs } = setup()
    await handlers['worktree:info']('c1')
    expect(cycle.forgetGh).not.toHaveBeenCalled()
    await handlers['worktree:info']('c1', { fresh: true })
    expect(cycle.forgetGh).toHaveBeenCalledTimes(1)
    await handlers['pr:refresh']('c1')
    expect(cycle.forgetGh).toHaveBeenCalledTimes(2)
    // « Actualiser » de la carte relit aussi des règles de la base illisibles (remarque 2).
    expect(prs.refreshNow).toHaveBeenCalledWith('c1')
  })

  it('CI de la branche : un workflow GitHub dans .github/workflows (0.9.1, D20)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bob-ci-'))
    try {
      expect(await hasWorkflows(dir)).toBe(false)
      mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
      writeFileSync(join(dir, '.github', 'workflows', 'README.md'), '')
      expect(await hasWorkflows(dir)).toBe(false)
      writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'on: pull_request\n')
      expect(await hasWorkflows(dir)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('indisponible : chaque canal le dit', () => {
    expect(() => worktreeHandlers(undefined)['worktree:info']('c1')).toThrow(
      t('ipc.unavailable.worktree')
    )
  })
})

describe('« Committer puis fusionner » depuis l’onglet Git (fiche 287)', () => {
  it('un tour dans le dossier principal : refusé avant le commit, la raison dite', () => {
    const { handlers, cycle } = setup({
      others: [{ id: 'm', title: 'Mère', workspace: '/repo', status: 'busy' }]
    })
    expect(() =>
      handlers['worktree:merge']('c1', { commit: { message: 'm', files: ['a'] } })
    ).toThrow(t('worktreeCycle.error.turnRunning', { title: 'Mère' }))
    expect(cycle.commitMain).not.toHaveBeenCalled()
  })

  it('la fille elle-même répond encore : refusé de même', () => {
    const env = setup()
    const own = env.conversations.state().conversations[0] as { status: string }
    env.conversations.state.mockReturnValueOnce({
      activeId: 'c1',
      conversations: [{ ...own, status: 'busy' } as never]
    })
    expect(() =>
      env.handlers['worktree:merge']('c1', { commit: { message: 'm', files: ['a'] } })
    ).toThrow(t('worktreeCycle.error.turnRunning', { title: 'Essai' }))
    expect(env.cycle.commitMain).not.toHaveBeenCalled()
  })

  it('une conversation dans un autre dossier ou dans un worktree ne bloque pas', async () => {
    const { handlers, cycle } = setup({
      others: [{ id: 'x', title: 'Ailleurs', workspace: '/ailleurs', status: 'busy' }]
    })
    await handlers['worktree:merge']('c1', { commit: { message: 'm', files: ['a'] } })
    expect(cycle.commitMain).toHaveBeenCalledTimes(1)
  })

  it('base extraite ailleurs : refusé avant le commit', async () => {
    const { handlers, cycle } = setup()
    cycle.baseElsewhere.mockImplementationOnce(async () => '/repo/autre')
    await expect(
      handlers['worktree:merge']('c1', { commit: { message: 'm', files: ['a'] } })
    ).rejects.toThrow('/repo/autre')
    expect(cycle.commitMain).not.toHaveBeenCalled()
  })
})

describe('fusion depuis l’onglet Git pendant un tour dans le dossier principal (fiche 300)', () => {
  const mother = { id: 'm', title: 'Mère', workspace: '/repo', status: 'busy' }
  const why = t('worktreeCycle.error.turnRunning', { title: 'Mère' })

  it('« Fusionner » (avec ou sans « Mettre de côté ») et « Reprendre » : refusés, rien ne part', async () => {
    const { handlers, cycle } = setup({ others: [mother] })
    expect(() => handlers['worktree:merge']('c1', { stash: true })).toThrow(why)
    expect(() => handlers['worktree:merge']('c1')).toThrow(why)
    expect(() => handlers['worktree:mergeContinue']('c1', { stash: true })).toThrow(why)
    expect(cycle.merge).not.toHaveBeenCalled()
    expect(cycle.mergeContinue).not.toHaveBeenCalled()
  })

  it('« Laisser l’agent résoudre » sans conflit restant (la fusion reprendrait) : refusé', async () => {
    const { handlers, cycle } = setup({ others: [mother], merging: [] })
    await expect(handlers['worktree:resolveWithAgent']('c1', { stash: true })).rejects.toThrow(why)
    expect(cycle.mergeContinue).not.toHaveBeenCalled()
  })

  it('ce qui ne touche pas au dossier principal passe : commit, « Défaire », consigne de conflit', async () => {
    const { handlers, cycle, conversations } = setup({ others: [mother], merging: ['README.md'] })
    await handlers['worktree:commit']('c1', { message: 'm', files: ['a'] })
    await handlers['worktree:undoCommit']('c1', 'deadbeef')
    await handlers['worktree:resolveWithAgent']('c1')
    expect(cycle.commit).toHaveBeenCalledTimes(1)
    expect(cycle.undoCommit).toHaveBeenCalledTimes(1)
    expect(conversations.prompt).toHaveBeenCalledTimes(1)
  })

  it('la mère dont l’agent démarre (redémarrage de l’app) : la fusion part', async () => {
    const env = setup({ others: [{ ...mother, status: 'starting' }] })
    await env.handlers['worktree:merge']('c1', { stash: true })
    expect(env.cycle.merge).toHaveBeenCalledTimes(1)
  })

  it('le tour fini, ou une conversation dans un autre dossier : la fusion part', async () => {
    const env = setup({ others: [{ ...mother, workspace: '/ailleurs' }] })
    await env.handlers['worktree:merge']('c1', { stash: true })
    expect(env.cycle.merge).toHaveBeenCalledTimes(1)
    const done = setup({ others: [{ ...mother, status: 'ready' }] })
    await done.handlers['worktree:merge']('c1', { stash: true })
    expect(done.cycle.merge).toHaveBeenCalledTimes(1)
  })

  it('« Abandonner la fusion » pendant un tour de la conversation du worktree : refusé', async () => {
    const env = setup()
    const own = env.conversations.state().conversations[0] as { status: string }
    env.conversations.state.mockReturnValue({
      activeId: 'c1',
      conversations: [{ ...own, status: 'busy' } as never]
    })
    await expect(env.handlers['worktree:mergeAbort']('c1')).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Essai' })
    )
    expect(env.cycle.mergeAbort).not.toHaveBeenCalled()
  })
})

describe('fusion et nettoyage depuis l’onglet Git, dits chez la mère (fiche 287)', () => {
  it('fusionnée : une ligne « fusionné » chez la mère ; nettoyée : la même ligne, nettoyée', async () => {
    const env = setup()
    env.cycle.merge.mockImplementationOnce(
      async () => ({ status: 'merged', kind: 'fast-forward', base: 'main' }) as never
    )
    await env.handlers['worktree:merge']('c1')
    expect(env.posted).toHaveLength(1)
    const merged = env.posted[0] as ChildrenMerge
    expect(merged).toMatchObject({ base: 'main', status: 'done', cleanup: false })
    expect(merged.rows).toEqual([
      {
        childId: 'c1',
        title: 'Essai',
        branch: 'bobine/x',
        state: 'merged',
        commit: 'f00ba12',
        fileCount: 2,
        added: 5,
        removed: 1
      }
    ])
    await env.handlers['worktree:cleanup']('c1')
    expect(env.posted).toHaveLength(2)
    const cleaned = env.posted[1] as ChildrenMerge
    expect(cleaned.runId).toBe(merged.runId)
    expect(cleaned.rows[0]).toMatchObject({ state: 'merged', cleaned: true })
  })

  it('rien à fusionner, conflit : rien n’est dit chez la mère', async () => {
    const env = setup()
    await env.handlers['worktree:merge']('c1')
    env.cycle.merge.mockImplementationOnce(
      async () => ({ status: 'conflicts', files: ['a'] }) as never
    )
    await env.handlers['worktree:merge']('c1')
    expect(env.posted).toHaveLength(0)
  })

  it('nettoyée sans fusion dite (faite hors de Bobine, ou PR fusionnée) : fusionnée et nettoyée', async () => {
    const inBase = setup({ merged: true, prs: false })
    await inBase.handlers['worktree:cleanup']('c1')
    expect(inBase.posted).toHaveLength(1)
    expect(inBase.posted[0]?.rows[0]).toMatchObject({
      childId: 'c1',
      state: 'merged',
      cleaned: true,
      commit: 'f00ba12'
    })
    const pr = setup({ merged: true })
    pr.cycle.branchState.mockImplementationOnce(async () => ({
      base: 'main',
      dirty: 0,
      ahead: 1,
      sinceBase: 1,
      files: [],
      added: 0,
      removed: 0
    }))
    await pr.handlers['worktree:cleanup']('c1')
    expect(pr.posted[0]?.rows[0]).toMatchObject({ state: 'merged', cleaned: true })
  })

  it('nettoyée sans être fusionnée : rien n’est inventé', async () => {
    const env = setup()
    await env.handlers['worktree:cleanup']('c1')
    expect(env.posted).toHaveLength(0)
  })

  it('revue B v4 N3 : deux « Nettoyer » du même worktree à la fois : le second est refusé', async () => {
    const env = setup()
    let release: () => void = () => {}
    env.worktrees.remove.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve))
    )
    const first = env.handlers['worktree:cleanup']('c1')
    await new Promise((r) => setTimeout(r, 0))
    await expect(env.handlers['worktree:cleanup']('c1')).rejects.toThrow(/déjà en cours/)
    release()
    await first
    expect(env.worktrees.remove).toHaveBeenCalledTimes(1)
  })
})
