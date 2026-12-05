import { t } from 'i18next'
import { describe, expect, it, vi } from 'vitest'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'

function setup(
  options: {
    others?: { id: string; title: string; workspace: string; status: string }[]
    inWorktree?: boolean
    /** Fiche 316 : « Repartir » — c3 partage le worktree de c1, et son agent travaille. */
    sharedBusy?: boolean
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
      merged: false
    })),
    commit: vi.fn(async () => ({ hash: 'deadbeef', short: 'deadbee' })),
    commitIn: vi.fn(async () => ({ hash: 'beef456', short: 'beef456' })),
    inRepoQueue: vi.fn(<T>(_cwd: string, action: () => Promise<T>) => action()),
    top: vi.fn(async () => undefined),
    baseBranch: vi.fn(async () => 'main'),
    orphans: vi.fn(async (roots: readonly string[], known: ReadonlySet<string>) =>
      [...roots]
        .map((root) => ({ root, path: `${root}/.worktrees/o`, branch: 'b' }))
        .filter((o) => !known.has(o.path))
    )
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
    prompt: vi.fn(async (): Promise<void> => {}),
    post: vi.fn(() => true),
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
    workspaceOf: vi.fn((id: string) => (id === 'c2' ? '/autre/app' : target.workspace))
  }
  const openTerminal = vi.fn(async (_path: string) => {})
  const deps = {
    cycle,
    conversations,
    recentWorkspaces: () => ['/repo', '/recent'],
    openTerminal
  } as unknown as WorktreeCycleDeps
  return {
    handlers: worktreeHandlers(deps),
    deps,
    cycle,
    conversations,
    openTerminal,
    target,
    extra
  }
}

describe('canaux IPC du cycle des worktrees (fiche 110)', () => {
  it('info : null hors worktree ; cible vérifiée ; arguments vérifiés', async () => {
    const { handlers, cycle } = setup()
    expect(await handlers['worktree:info']('c2')).toBeNull()
    expect(await handlers['worktree:info']('c1')).toMatchObject({ branch: 'bobine/x' })
    expect(() => handlers['worktree:commit']('c2', { message: 'm', files: ['a'] })).toThrow(
      t('worktreeCycle.error.noWorktree')
    )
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
  })

  it('agent qui démarre (redémarrage de l’app) : pas un tour, « Committer » n’est ni grisé ni refusé (rc.2, Mac lent)', async () => {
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
    await starting.handlers['worktree:commit']('c1', { message: 'm', files: ['a'] })
    expect(starting.cycle.commit).toHaveBeenCalled()
  })

  it('fiche 316 (revue P7) : worktree partagé, l’autre conversation au travail : commit refusé', async () => {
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
    expect(
      await refusal(() => handlers['worktree:commit']('c1', { message: 'm', files: ['a.txt'] }))
    ).toContain('répond encore')
    expect(env.cycle.commit).not.toHaveBeenCalled()
    // La vue le dit : boutons grisés pendant le tour de l'autre.
    expect(await handlers['worktree:info']('c1')).toMatchObject({ turn: true })
  })

  it('orphelins : dépôts des worktrees tenus, dossiers récents et dossiers des conversations', async () => {
    const { handlers, cycle } = setup()
    const found = await handlers['worktree:orphans']()
    expect(cycle.orphans).toHaveBeenCalledWith(
      ['/repo', '/recent', '/autre'],
      new Set(['/repo/.worktrees/x'])
    )
    expect(found).toHaveLength(3)
  })

  it('orphelins, « Ouvrir le terminal » (fiche 329) : seulement un orphelin relu à l’instant', async () => {
    const { handlers, openTerminal, cycle } = setup()
    await handlers['worktree:openTerminal']('/repo/.worktrees/o')
    expect(openTerminal).toHaveBeenCalledWith('/repo/.worktrees/o')
    // Un worktree tenu, un dossier quelconque, un argument vide : refusés, rien d'ouvert.
    for (const path of ['/repo/.worktrees/x', '/etc', '/repo']) {
      await expect(handlers['worktree:openTerminal'](path)).rejects.toThrow(
        t('worktreeCycle.error.noWorktree')
      )
    }
    await expect(handlers['worktree:openTerminal']('')).rejects.toThrow('path')
    // Dossier déjà parti : listé, mais pas de terminal à y ouvrir.
    cycle.orphans.mockResolvedValueOnce([
      { root: '/repo', path: '/repo/.worktrees/o', branch: 'b', missing: true } as never
    ])
    await expect(handlers['worktree:openTerminal']('/repo/.worktrees/o')).rejects.toThrow(
      t('worktreeCycle.error.noWorktree')
    )
    expect(openTerminal).toHaveBeenCalledTimes(1)
  })

  it('orphelins : les worktrees de la corbeille sont tenus, relus à chaque appel (fiche 228)', async () => {
    const { cycle, conversations } = setup()
    let trashed = [{ root: '/corbeille', path: '/corbeille/.worktrees/t', branch: 't', base: 'a' }]
    const handlers = worktreeHandlers({
      cycle,
      conversations,
      recentWorkspaces: () => [],
      trashed: () => trashed
    } as unknown as WorktreeCycleDeps)
    expect(await handlers['worktree:orphans']()).toEqual([
      { root: '/repo', path: '/repo/.worktrees/o', branch: 'b' },
      { root: '/corbeille', path: '/corbeille/.worktrees/o', branch: 'b' },
      { root: '/autre', path: '/autre/.worktrees/o', branch: 'b' }
    ])
    const held = new Set(['/repo/.worktrees/x', '/corbeille/.worktrees/t'])
    expect(cycle.orphans).toHaveBeenCalledWith(['/repo', '/corbeille', '/autre'], held)
    trashed = []
    // Relus à chaque appel : la corbeille vidée ne tient plus rien.
    await handlers['worktree:orphans']()
    expect(cycle.orphans).toHaveBeenLastCalledWith(
      ['/repo', '/autre'],
      new Set(['/repo/.worktrees/x'])
    )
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
    expect(() =>
      handlers['changes:commit']('c2', { message: 'm', files: [] as never })
    ).not.toThrow()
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

  it('revue M1 : la consigne partie, l’IPC rend la main ; la vue la dit envoyée jusqu’à la fin du tour', async () => {
    const { handlers, conversations } = setup()
    let finish: () => void = () => {}
    conversations.prompt.mockImplementation(() => new Promise<void>((r) => (finish = r)))
    await handlers['worktree:askMerge'](['c1'])
    expect(await handlers['worktree:info']('c1')).toMatchObject({ asked: true })
    // Rien d'occupé : « Committer » passe pendant que l'agent fusionne.
    await handlers['worktree:commit']('c1', { message: 'm', files: ['a'] })
    await expect(handlers['worktree:askMerge'](['c1'])).rejects.toThrow()
    finish()
    await vi.waitFor(async () =>
      expect((await handlers['worktree:info']('c1'))?.asked).toBeUndefined()
    )
  })

  it('chasse rc.1 : « Demander à l’agent de fusionner » relit le worktree ; non commité, refusé', async () => {
    const { handlers, cycle, conversations } = setup()
    cycle.info.mockResolvedValueOnce({ ...(await cycle.info()), dirty: 2 })
    await expect(handlers['worktree:askMerge'](['c1'])).rejects.toThrow(
      t('askMerge.blocked.dirty', { count: 2 })
    )
    expect(conversations.prompt).not.toHaveBeenCalled()
    // Plus rien de non commité : la consigne part.
    await handlers['worktree:askMerge'](['c1'])
    expect(conversations.prompt).toHaveBeenCalledTimes(1)
  })

  it('indisponible : chaque canal le dit', () => {
    expect(() => worktreeHandlers(undefined)['worktree:info']('c1')).toThrow(
      t('ipc.unavailable.worktree')
    )
  })
})
