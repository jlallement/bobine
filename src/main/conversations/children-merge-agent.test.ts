import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'
import { mergeable } from '@shared/children-merge'
import { WorktreeCycle } from '../changes/worktree-cycle'
import { gitCommand } from '../git/git-queue'
import { ChildrenMerger } from './children-merge'
import { cleanupDirs, git, ids, last, setup, states, type Child } from './children-merge.fixture'

/**
 * Fiche 289, rapport du testeur (2026-11-27) : « résolu par l'agent » est une marque enregistrée
 * dans le worktree dès que la consigne de conflit part, pas un déroulé en mémoire. Tant qu'elle
 * existe, toute conclusion de cette fusion s'arrête « à relire », quel que soit le chemin ; une
 * résolution qui garde des marqueurs, ou qui a défait la branche, n'est jamais dite « résolue ».
 * Repris de `scratchpad/testeur-289/` (T1, T2, T3, T5b, T6b, T9, T10, T11).
 */
afterEach(cleanupDirs)

const README_A = '# Démo\n\nVersion A\n'
const README_B = '# Démo\n\nVersion B\n'
const markers = /^(<{7}|={7}|>{7})/m

/** A et B modifient README.md (B entre en conflit), C à part. */
async function conflicting(extra: { x?: boolean } = {}) {
  const env = await setup(['A', 'B', 'C'])
  const [a, b, c] = env.children as [Child, Child, Child]
  env.commit(a, 'README.md', README_A)
  env.commit(b, 'README.md', README_B)
  if (extra.x) {
    env.commit(a, 'x.txt', 'xa\n')
    env.commit(b, 'x.txt', 'xb\n')
  }
  env.commit(c, 'c.txt', 'c\n')
  return { env, a, b, c }
}

/** Ce que l'agent fait de la consigne, et `main` au moment où il la reçoit. */
function agent(
  env: Awaited<ReturnType<typeof setup>>,
  does: (child: Child, files: string[]) => unknown
) {
  const seen = { main: '' }
  env.options.resolve = async (child, files) => {
    seen.main = git(env.root, 'rev-parse', 'main')
    await does(child, files)
  }
  return seen
}

describe('marque « résolu par l’agent » (fiche 289, testeur)', () => {
  it('T11 : l’app se ferme pendant le tour de l’agent ; au redémarrage, le clic s’arrête « à relire »', async () => {
    const { env } = await conflicting()
    let asked!: () => void
    const turn = new Promise<void>((resolve) => (asked = resolve))
    const seen = agent(env, (child, files) => {
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'résolution non relue\n')
      asked()
      return new Promise(() => {}) // l'app se ferme : le tour ne rend jamais la main
    })
    await env.merger.start('mere', ids(env.children), false)
    await turn
    // Redémarrage : un nouveau moteur sur le même fil et le même dépôt.
    const fresh = new ChildrenMerger({
      conversations: env.host,
      cycle: new WorktreeCycle(gitCommand),
      worktrees: env.worktrees
    })
    const plan = await fresh.plan('mere')
    expect(mergeable(plan).map((c) => c.id)).toEqual(['f2', 'f3'])
    await fresh.start('mere', ['f2', 'f3'], false)
    await fresh.settled('mere')
    expect(last(env.merges).status).toBe('review')
    expect(states(last(env.merges))).toEqual(['resolved', 'pending'])
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
    // Le clic suivant, après relecture, fusionne.
    await fresh.start('mere', ['f2', 'f3'], false)
    await fresh.settled('mere')
    expect(states(last(env.merges))).toEqual(['merged', 'merged'])
    expect(readFileSync(join(env.root, 'README.md'), 'utf8')).toBe('résolution non relue\n')
  }, 30_000)

  it('T10 : « Fusionner » pendant le tour de l’agent ne fait rien entrer dans main', async () => {
    const { env } = await conflicting()
    const cycle = new WorktreeCycle(gitCommand)
    let mid: unknown
    const seen = agent(env, async (child, files) => {
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'moitié\n')
      mid = await cycle.merge({
        id: child.id,
        title: child.title,
        workspace: child.workspace,
        worktree: child.worktree
      })
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'fin du tour\n')
    })
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    expect(mid).toMatchObject({ status: 'resolved' })
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
    expect(last(env.merges).status).toBe('review')
  }, 30_000)

  it('T1 : marqueurs ajoutés à l’index par l’agent : conflit, jamais « résolu »', async () => {
    const { env, b } = await conflicting()
    const seen = agent(env, (child) => git(child.worktree.path, 'add', 'README.md'))
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('conflict')
    expect(last(env.merges).rows[1]).toMatchObject({ state: 'conflict', files: ['README.md'] })
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
    expect(git(b.worktree.path, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')).not.toBe('')
  }, 30_000)

  it('T2 : l’agent commite avec les marqueurs : conflit ; un clic ne les fait pas entrer dans main', async () => {
    const { env } = await conflicting()
    const seen = agent(env, (child) => {
      git(child.worktree.path, 'add', '.')
      git(child.worktree.path, '-c', 'core.editor=true', 'commit', '-q', '--no-edit')
    })
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('conflict')
    await env.merger.start('mere', ['f2'], false)
    await env.merger.settled('mere')
    expect(states(last(env.merges))).toEqual(['conflict'])
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
    expect(markers.test(readFileSync(join(env.root, 'README.md'), 'utf8'))).toBe(false)
  }, 30_000)

  it('T2b : l’agent commite une résolution propre lui-même : à relire, puis la base en premier parent', async () => {
    const { env, b } = await conflicting()
    const seen = agent(env, (child, files) => {
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'résolu\n')
      git(child.worktree.path, 'add', '.')
      git(child.worktree.path, '-c', 'core.editor=true', 'commit', '-q', '--no-edit')
    })
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('review')
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
    expect(git(b.worktree.path, 'log', '-1', '--format=%P').split(' ')[0]).toBe(seen.main)
    await env.merger.start('mere', ['f2'], false)
    await env.merger.settled('mere')
    expect(states(last(env.merges))).toEqual(['merged'])
    expect(git(env.root, 'log', '-1', '--format=%P', 'main').split(' ')[0]).toBe(seen.main)
  }, 30_000)

  it('T3 : résolution partielle de l’agent finie à la main, puis « Réessayer » : à relire, pas fusionnée', async () => {
    const { env, b } = await conflicting({ x: true })
    const seen = agent(env, (child) =>
      writeFileSync(join(child.worktree.path, 'README.md'), 'agent\n')
    )
    await env.merger.start('mere', ['f1', 'f2'], false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('conflict')
    expect(last(env.merges).rows[1]?.files).toEqual(['x.txt'])
    writeFileSync(join(b.worktree.path, 'x.txt'), 'à la main\n')
    await env.merger.start('mere', ['f2'], false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('review')
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
  }, 30_000)

  it('T5b : « à relire » nomme tous les fichiers que la résolution touche', async () => {
    const { env } = await conflicting()
    agent(env, (child, files) => {
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'résolu\n')
      writeFileSync(join(child.worktree.path, 'secret.txt'), 'indexé\n')
      git(child.worktree.path, 'add', 'secret.txt')
    })
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('review')
    expect(last(env.merges).rows[1]?.files).toEqual(['README.md', 'secret.txt'])
  }, 30_000)

  it('T6b : l’agent défait la branche (reset --hard main) : échec dit, jamais « à relire »', async () => {
    const { env, b } = await conflicting()
    const head = git(b.worktree.path, 'rev-parse', 'HEAD')
    const seen = agent(env, (child) => git(child.worktree.path, 'reset', '-q', '--hard', 'main'))
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    const stopped = last(env.merges)
    expect(stopped.status).toBe('failed')
    expect(stopped.rows[1]).toMatchObject({
      state: 'failed',
      error: t('childrenMerge.error.undone', { title: 'B', head: head.slice(0, 7) })
    })
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
  }, 30_000)

  it('T9 : le tour échoue après avoir retiré les marqueurs ; « Réessayer » s’arrête « à relire »', async () => {
    const { env } = await conflicting()
    const seen = agent(env, (child, files) => {
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'moitié\n')
      throw new Error('Server Error -32603')
    })
    await env.merger.start('mere', ids(env.children), false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('conflict')
    env.options.resolve = () => {}
    await env.merger.start('mere', ['f2'], false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('review')
    expect(git(env.root, 'rev-parse', 'main')).toBe(seen.main)
  }, 30_000)

  it('« Abandonner » efface la marque : la fusion suivante repart de zéro', async () => {
    const { env, b } = await conflicting()
    agent(env, () => {})
    await env.merger.start('mere', ['f1', 'f2'], false)
    await env.merger.settled('mere')
    const target = { id: b.id, title: b.title, workspace: b.workspace, worktree: b.worktree }
    const cycle = new WorktreeCycle(gitCommand)
    // Fiche 316 : une résolution confiée à l'agent ne se perd que sur confirmation.
    await expect(cycle.mergeAbort(target)).rejects.toThrow()
    expect(await cycle.agentResolution(target)).toBeDefined()
    await cycle.mergeAbort(target, { confirmed: true })
    expect(await cycle.agentResolution(target)).toBeUndefined()
  }, 30_000)
})

describe('marque illisible ou périmée (fiche 289, second passage du testeur)', () => {
  /** B en conflit dans son worktree, la marque posée, l'agent a retiré les marqueurs. */
  async function marked() {
    const { env, a, b } = await conflicting()
    const cycle = new WorktreeCycle(gitCommand)
    const target = (c: Child) => ({
      id: c.id,
      title: c.title,
      workspace: c.workspace,
      worktree: c.worktree
    })
    await cycle.merge(target(a))
    await cycle.merge(target(b))
    await cycle.markAgentResolution(target(b), ['README.md'])
    const markFile = join(
      git(b.worktree.path, 'rev-parse', '--absolute-git-dir'),
      'bobine-agent-resolution.json'
    )
    return { env, b, cycle, target: target(b), markFile, main: git(env.root, 'rev-parse', 'main') }
  }

  it('M3b : marque tronquée (app tuée pendant l’écriture) : « à relire », marque gardée, rien dans main', async () => {
    const m = await marked()
    writeFileSync(join(m.b.worktree.path, 'README.md'), 'résolu par agent\n')
    writeFileSync(m.markFile, readFileSync(m.markFile, 'utf8').slice(0, 20))
    expect(await m.cycle.merge(m.target)).toMatchObject({
      status: 'resolved',
      files: ['README.md']
    })
    expect(await m.cycle.merge(m.target)).toMatchObject({ status: 'resolved' })
    expect(git(m.env.root, 'rev-parse', 'main')).toBe(m.main)
    expect(readFileSync(m.markFile, 'utf8')).not.toBe('')
    // L'arrêt dit, la fusion suivante est celle de l'utilisateur.
    await m.cycle.markReviewed(m.target)
    expect(await m.cycle.merge(m.target)).toMatchObject({ status: 'merged' })
  }, 30_000)

  it('M4 : marque aux champs absents ou inconnus : même prudence, aucun message faux', async () => {
    const m = await marked()
    writeFileSync(join(m.b.worktree.path, 'README.md'), 'résolu par agent\n')
    writeFileSync(m.markFile, JSON.stringify({ version: 2, stage: 'checked', tip: 'x' }))
    expect(await m.cycle.merge(m.target)).toMatchObject({ status: 'resolved' })
    expect(git(m.env.root, 'rev-parse', 'main')).toBe(m.main)
  }, 30_000)

  it('M5b : branche refaite et base fusionnée à la main : message vrai, puis un clic fusionne', async () => {
    const m = await marked()
    const head = git(m.b.worktree.path, 'rev-parse', 'HEAD')
    git(m.b.worktree.path, 'merge', '--abort')
    git(m.b.worktree.path, 'reset', '-q', '--hard', 'HEAD~1')
    writeFileSync(join(m.b.worktree.path, 'b.txt'), 'b\n')
    git(m.b.worktree.path, 'add', '.')
    git(m.b.worktree.path, 'commit', '-q', '-m', 'b')
    git(m.b.worktree.path, 'merge', '-q', '--no-edit', 'main')
    await expect(m.cycle.merge(m.target)).rejects.toThrow(
      t('childrenMerge.error.undone', { title: 'B', head: head.slice(0, 7) })
    )
    expect(t('childrenMerge.error.undone', { title: 'B', head: 'x' })).not.toMatch(/défait/)
    expect(await m.cycle.merge(m.target)).toMatchObject({ status: 'merged' })
  }, 30_000)

  it('écriture d’un coup : aucun fichier temporaire ne reste à côté de la marque', async () => {
    const m = await marked()
    await m.cycle.markReviewed(m.target)
    const dir = git(m.b.worktree.path, 'rev-parse', '--absolute-git-dir')
    expect(readdirSync(dir).filter((f) => f.startsWith('bobine-agent-resolution'))).toEqual([
      'bobine-agent-resolution.json'
    ])
    expect(JSON.parse(readFileSync(m.markFile, 'utf8'))).toMatchObject({ stage: 'review' })
  }, 30_000)
})

describe('après redémarrage, un agent qui démarre (fiche 289, rc.2 sur le Mac de GitHub)', () => {
  it('un travail dont l’agent démarre encore n’est pas « au travail » : proposé et fusionné au clic', async () => {
    const { env, a, b } = await conflicting()
    agent(env, (child, files) => {
      for (const f of files) writeFileSync(join(child.worktree.path, f), 'résolu\n')
    })
    await env.merger.start('mere', ['f1', 'f2'], false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('review')
    // Redémarrage : l'agent de chaque travail démarre (session rechargée), il n'écrit rien.
    a.status = 'starting'
    b.status = 'starting'
    const plan = await env.merger.plan('mere')
    expect(plan.children.find((c) => c.id === 'f2')?.state).toBe('ready')
    await env.merger.start('mere', ['f2'], false)
    await env.merger.settled('mere')
    expect(states(last(env.merges))).toEqual(['merged'])
  }, 30_000)
})
