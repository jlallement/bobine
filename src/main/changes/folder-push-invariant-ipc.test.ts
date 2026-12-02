/**
 * Invariant de la vue Git, par les canaux IPC (revue A de la fiche 312, seconde revue) : rien de
 * perdu sans annonce, rien d'effacé ni d'avancé ailleurs. Contre un `origin` nu local, deux
 * conversations, la garde E1 réellement exercée, et un relevé complet avant et après chaque
 * opération : toutes les références du dossier et du distant (branches, suivis, étiquettes),
 * l'ensemble des commits atteignables des deux côtés comparé par hash, le contenu de chaque fichier
 * (ignorés compris) et l'index. La fiche 320 (« Annuler » sous « Ce tour ») y est aussi.
 */
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { pushAction } from '@shared/git-push'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { lastTurn, turnMark } from '@shared/turns'
import { revertChange } from '../conversations/branching'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { FolderPush } from './folder-push'
import { WorktreeCycle } from './worktree-cycle'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Essai',
  GIT_AUTHOR_EMAIL: 'essai@example.invalid',
  GIT_COMMITTER_NAME: 'Essai',
  GIT_COMMITTER_EMAIL: 'essai@example.invalid',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null'
}
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim()
const tmp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}
const reachable = (repo: string) =>
  new Set(git(repo, 'rev-list', '--all').split('\n').filter(Boolean))

/** Le dossier de travail (contenu de chaque fichier, ignorés compris) et l'index tel quel. */
function workState(work: string): { files: Map<string, string>; index: string } {
  const names = git(work, 'ls-files', '-co', '-z').split('\0').filter(Boolean).sort()
  const files = new Map(
    names.map((f) => {
      try {
        return [f, readFileSync(join(work, f), 'utf8')] as const
      } catch {
        return [f, '<absent>'] as const
      }
    })
  )
  return { files, index: git(work, 'ls-files', '-s') }
}

/** Toutes les références d'un dépôt : `refs/heads`, `refs/remotes`, `refs/tags`, et `HEAD`. */
function refs(repo: string): Map<string, string> {
  const lines = git(repo, 'for-each-ref', '--format=%(refname) %(objectname) %(symref)').split('\n')
  // Une référence symbolique (`origin/HEAD`) est relevée par sa cible, qui suit sa branche.
  const all = new Map(
    lines.filter(Boolean).map((l) => {
      const [ref = '', hash = '', target] = l.split(' ')
      return [ref, target ? `-> ${target}` : hash] as const
    })
  )
  // `HEAD` : la branche qu'il désigne, ou son commit s'il est détaché.
  let head = ''
  try {
    head = `-> ${git(repo, 'symbolic-ref', '-q', 'HEAD')}`
  } catch {
    head = git(repo, 'rev-parse', '-q', '--verify', 'HEAD')
  }
  all.set('HEAD', head)
  return all
}

interface Snapshot {
  work: { refs: Map<string, string>; reachable: Set<string>; state: ReturnType<typeof workState> }
  origin?: { refs: Map<string, string>; reachable: Set<string> }
}

/** Relevé complet avant ou après une opération (seconde revue A). */
function snapshot(work: string, origin?: string): Snapshot {
  return {
    work: { refs: refs(work), reachable: reachable(work), state: workState(work) },
    ...(origin ? { origin: { refs: refs(origin), reachable: reachable(origin) } } : {})
  }
}

/** Ce que l'opération annonce : références déplacées ou créées, commit défait, fichiers écrits. */
interface Announced {
  /** Référence du dossier → son nouveau hash. */
  work?: Record<string, string>
  /** Référence du distant → son nouveau hash (jamais en arrière). */
  origin?: Record<string, string>
  /** Le commit que « Défaire » retire, seul autorisé à ne plus être atteignable. */
  undone?: string
  /** Fichiers dont le contenu peut changer. */
  files?: readonly string[]
  /** L'index peut changer (un commit indexe les fichiers cochés). */
  index?: boolean
}

function expectRefs(
  name: string,
  before: Map<string, string>,
  after: Map<string, string>,
  moves: Record<string, string> = {}
) {
  for (const [ref, hash] of before) {
    expect(after.has(ref), `${name} : ${ref} a disparu`).toBe(true)
    expect(after.get(ref), `${name} : ${ref} a bougé`).toBe(moves[ref] ?? hash)
  }
  for (const [ref, hash] of after) {
    if (!before.has(ref)) expect(hash, `${name} : ${ref} est apparue`).toBe(moves[ref])
  }
  for (const [ref, hash] of Object.entries(moves))
    expect(after.get(ref), `${name} : ${ref}`).toBe(hash)
}

/**
 * Invariant : aucune référence ne disparaît, ne bouge ni n'apparaît sans annonce ; le distant
 * n'avance qu'en avant ; tout commit atteignable avant l'est encore après, sauf celui que
 * « Défaire » annonce ; le dossier et l'index ne changent que là où c'est annoncé.
 */
function expectKept(before: Snapshot, after: Snapshot, announced: Announced = {}) {
  expectRefs('dossier', before.work.refs, after.work.refs, announced.work)
  for (const hash of before.work.reachable) {
    if (hash !== announced.undone)
      expect(after.work.reachable.has(hash), `commit ${hash} perdu`).toBe(true)
  }
  if (before.origin && after.origin) {
    expectRefs('distant', before.origin.refs, after.origin.refs, announced.origin)
    for (const hash of before.origin.reachable) {
      expect(after.origin.reachable.has(hash), `commit ${hash} perdu sur le distant`).toBe(true)
    }
  }
  const files = new Set(announced.files)
  const names = new Set([...before.work.state.files.keys(), ...after.work.state.files.keys()])
  for (const f of names) {
    if (!files.has(f))
      expect(after.work.state.files.get(f), `fichier ${f}`).toBe(before.work.state.files.get(f))
  }
  if (!announced.index) expect(after.work.state.index).toBe(before.work.state.index)
}

/** Une écriture de l'agent, avec son diff (fiche 320). */
const edit = (id: string, path: string, oldText: string, newText: string): AgentEvent => ({
  type: 'update',
  update: {
    sessionUpdate: 'tool_call',
    toolCallId: id,
    title: `Écrire ${path}`,
    kind: 'edit',
    status: 'completed',
    content: [{ type: 'diff', path, oldText, newText }]
  }
})

type Conv = { id: string; title: string; workspace: string; status: 'ready' | 'busy' }

/** Un clone qui suit `origin/main` ; les canaux IPC de la vue Git branchés sur le vrai code. */
function setup(options: { hook?: (args: readonly string[]) => void } = {}) {
  const origin = tmp('bob-inva-origin-')
  git(origin, 'init', '-q', '--bare', '-b', 'main')
  const seed = tmp('bob-inva-seed-')
  git(seed, 'init', '-q', '-b', 'main')
  writeFileSync(join(seed, 'a.txt'), 'a\n')
  git(seed, 'add', '.')
  git(seed, 'commit', '-qm', 'init')
  git(seed, 'remote', 'add', 'origin', origin)
  git(seed, 'push', '-q', '-u', 'origin', 'main')
  // Une autre branche et deux étiquettes sur le distant : le relevé les suit aussi.
  git(seed, 'switch', '-q', '-c', 'autre')
  writeFileSync(join(seed, 'autre.txt'), 'autre\n')
  git(seed, 'add', '.')
  git(seed, 'commit', '-qm', 'autre')
  git(seed, 'tag', 'v0')
  git(seed, 'tag', '-a', '-m', 'version', 'v1', 'main')
  git(seed, 'push', '-q', 'origin', 'autre', 'v0', 'v1')
  const work = tmp('bob-inva-work-')
  git(work, 'clone', '-q', origin, '.')
  // Sur le dépôt de travail : un fichier ignoré, présent dans le relevé.
  writeFileSync(join(work, '.git', 'info', 'exclude'), 'ignore.log\n')
  writeFileSync(join(work, 'ignore.log'), 'journal\n')
  const run: Run = (file, args, opts) => {
    options.hook?.(args)
    return runCommand(file, args, { ...opts, env: { ...ENV, ...opts?.env } })
  }
  const conversations: Conv[] = [{ id: 'c1', title: 'Moi', workspace: work, status: 'ready' }]
  const cycle = new WorktreeCycle(run)
  const handlers = worktreeHandlers({
    cycle,
    push: new FolderPush(run, { env: ENV, queue: (cwd, action) => cycle.inRepoQueue(cwd, action) }),
    conversations: {
      worktreeOf: () => null,
      workspaceOf: (id: string) => conversations.find((c) => c.id === id)?.workspace ?? '',
      state: () => ({ activeId: 'c1', conversations })
    },
    worktrees: {},
    recentWorkspaces: () => []
  } as unknown as WorktreeCycleDeps)
  const commit = (file: string, content: string, message = `feat: ${file}`) => {
    writeFileSync(join(work, file), content)
    return handlers['changes:commit']('c1', { message, files: [file] })
  }
  const snap = () => snapshot(work, origin)
  return { origin, seed, work, handlers, conversations, commit, snap }
}

describe('invariant par l’IPC : rien perdu, rien avancé ailleurs (revue A)', () => {
  /** Un commit coché par le canal : seuls la branche, `HEAD`, le fichier et l'index bougent. */
  async function committed(ctx: ReturnType<typeof setup>, file: string, content: string) {
    const branch = git(ctx.work, 'branch', '--show-current')
    const before = ctx.snap()
    const done = await ctx.commit(file, content)
    expectKept(before, ctx.snap(), {
      work: { [`refs/heads/${branch}`]: done.hash },
      files: [file],
      index: true
    })
    return done
  }

  it('A1 : `fix` qui suit `origin/main` : pas de « Pousser », rien ne bouge nulle part', async () => {
    const ctx = setup()
    const { work, handlers } = ctx
    git(work, 'switch', '-q', '-c', 'fix', 'origin/main')
    await committed(ctx, 'fix.txt', 'fix\n')
    expect(pushAction(await handlers['changes:pushState']('c1')).kind).toBe('manual')
    const before = ctx.snap()
    expect(await handlers['changes:push']('c1')).toMatchObject({
      ok: false,
      refusal: 'changed',
      detail: t('changes.push.error.redirected')
    })
    expectKept(before, ctx.snap())
  })

  it('A2 : `x` qui suit la branche locale `main` : pas de « Pousser », rien ne bouge', async () => {
    const ctx = setup()
    const { work, handlers } = ctx
    git(work, 'branch', '--track', 'x', 'main')
    git(work, 'switch', '-q', 'x')
    await committed(ctx, 'x.txt', 'x\n')
    expect(pushAction(await handlers['changes:pushState']('c1')).kind).toBe('manual')
    const before = ctx.snap()
    expect(await handlers['changes:push']('c1')).toMatchObject({
      ok: false,
      refusal: 'changed',
      detail: t('changes.push.error.redirected')
    })
    expectKept(before, ctx.snap())
  })

  it('D3 : l’agent committe pendant « Défaire » : son commit n’est jamais défait à la place', async () => {
    let inject: (() => void) | undefined
    const ctx = setup({
      hook: (args) => {
        // Juste avant l'écriture de « Défaire » : un commit de l'agent se glisse.
        if ((args[0] === 'reset' || args[0] === 'update-ref') && inject) {
          const now = inject
          inject = undefined
          now()
        }
      }
    })
    const { work, handlers } = ctx
    const mine = await committed(ctx, 'u.txt', 'user\n')
    let agent = ''
    inject = () => {
      writeFileSync(join(work, 'agent.txt'), 'agent\n')
      git(work, 'add', 'agent.txt')
      git(work, 'commit', '-qm', 'agent commit')
      agent = git(work, 'rev-parse', 'HEAD')
    }
    const before = ctx.snap()
    await expect(handlers['changes:undoCommit']('c1', mine.hash)).rejects.toThrow()
    // Seul le commit de l'agent a bougé `main` ; celui de l'utilisateur reste atteignable.
    expectKept(before, ctx.snap(), {
      work: { 'refs/heads/main': agent },
      files: ['agent.txt'],
      index: true
    })
  })

  it('D3 : « Défaire » refusé pendant le tour d’une autre conversation du dossier (E1)', async () => {
    const ctx = setup()
    const { work, handlers, conversations } = ctx
    const mine = await committed(ctx, 'u.txt', 'user\n')
    conversations.push({ id: 'c2', title: 'Autre', workspace: work, status: 'busy' })
    const before = ctx.snap()
    await expect(handlers['changes:undoCommit']('c1', mine.hash)).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Autre' })
    )
    expectKept(before, ctx.snap())
  })

  it('D4 : « Défaire » d’un commit déjà publié sur une autre branche distante : refusé', async () => {
    const ctx = setup()
    const { work, handlers } = ctx
    git(work, 'switch', '-q', '-c', 'feat')
    const mine = await committed(ctx, 'f.txt', 'f\n')
    git(work, 'push', '-q', 'origin', 'feat')
    const before = ctx.snap()
    await expect(handlers['changes:undoCommit']('c1', mine.hash)).rejects.toThrow(
      t('worktreeCycle.error.pushed')
    )
    expectKept(before, ctx.snap())
  })

  it('D1 : « Défaire » d’un commit de fusion : refusé, la branche fusionnée reste atteignable', async () => {
    const ctx = setup()
    const { work, handlers } = ctx
    git(work, 'switch', '-q', '-c', 'topic')
    writeFileSync(join(work, 't.txt'), 't\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'topic')
    git(work, 'switch', '-q', 'main')
    writeFileSync(join(work, 'm.txt'), 'm\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'main')
    git(work, 'merge', '-q', '--no-ff', '-m', 'Merge topic', 'topic')
    git(work, 'branch', '-q', '-D', 'topic')
    const before = ctx.snap()
    await expect(
      handlers['changes:undoCommit']('c1', git(work, 'rev-parse', 'HEAD'))
    ).rejects.toThrow(t('worktreeCycle.error.mergeCommit'))
    expectKept(before, ctx.snap())
  })

  it('D2 : « Défaire » du tout premier commit : refusé, avec une phrase claire', async () => {
    const work = tmp('bob-inva-root-')
    git(work, 'init', '-q', '-b', 'main')
    writeFileSync(join(work, 'a.txt'), 'a\n')
    const cycle = new WorktreeCycle((f, a, o) => runCommand(f, a, { ...o, env: ENV }))
    const place = { id: 'x', workspace: work, cwd: work }
    const done = await cycle.commitIn(place, { message: 'a', files: ['a.txt'] })
    const before = snapshot(work)
    await expect(cycle.undoCommitIn(place, done.hash)).rejects.toThrow(
      t('worktreeCycle.error.rootCommit')
    )
    expectKept(before, snapshot(work))
  })

  it('F1 : un dossier ouvert par un lien : le tour de l’autre conversation bloque commit et poussée', async () => {
    const ctx = setup()
    const { work, handlers, conversations } = ctx
    await committed(ctx, 'p.txt', 'p\n')
    const link = join(tmp('bob-inva-link-'), 'depot')
    symlinkSync(work, link)
    conversations.push({ id: 'c2', title: 'Par le lien', workspace: link, status: 'busy' })
    writeFileSync(join(work, 'l.txt'), 'l\n')
    const before = ctx.snap()
    const busy = t('worktreeCycle.error.turnRunning', { title: 'Par le lien' })
    await expect(
      handlers['changes:commit']('c1', { message: 'feat: l', files: ['l.txt'] })
    ).rejects.toThrow(busy)
    await expect(handlers['changes:push']('c1')).rejects.toThrow(busy)
    expectKept(before, ctx.snap())
  })

  it.skipIf(process.platform !== 'darwin')(
    'F1 : la même chose quand la casse du chemin diffère (macOS, volume insensible à la casse)',
    async () => {
      const ctx = setup()
      const { work, handlers, conversations } = ctx
      conversations.push({
        id: 'c2',
        title: 'Autre casse',
        workspace: work.toUpperCase(),
        status: 'busy'
      })
      writeFileSync(join(work, 'l.txt'), 'l\n')
      const before = ctx.snap()
      await expect(
        handlers['changes:commit']('c1', { message: 'feat: l', files: ['l.txt'] })
      ).rejects.toThrow(t('worktreeCycle.error.turnRunning', { title: 'Autre casse' }))
      expectKept(before, ctx.snap())
    }
  )

  // Le crochet est un script `sh` rendu exécutable (droits Unix, fiche 229).
  it.skipIf(process.platform === 'win32')(
    'pre-commit qui ajoute un fichier non coché : le commit le signale (`extra`)',
    async () => {
      const ctx = setup()
      const { work, handlers } = ctx
      writeFileSync(join(work, 'b.txt'), 'b\n')
      git(work, 'add', '.')
      git(work, 'commit', '-qm', 'b')
      const hook = join(work, '.git', 'hooks', 'pre-commit')
      writeFileSync(hook, '#!/bin/sh\nprintf "b fmt\\n" > b.txt\ngit add -u\n')
      chmodSync(hook, 0o755)
      writeFileSync(join(work, 'a.txt'), 'a coché\n')
      writeFileSync(join(work, 'b.txt'), 'b non coché\n')
      const before = ctx.snap()
      const done = await handlers['changes:commit']('c1', { message: 'feat: a', files: ['a.txt'] })
      expect(done.extra).toEqual(['b.txt'])
      // Le crochet a réécrit b.txt : annoncé par `extra`, rien d'autre ne bouge.
      expectKept(before, ctx.snap(), {
        work: { 'refs/heads/main': done.hash },
        files: ['b.txt'],
        index: true
      })
    }
  )

  // Seconde revue A, G1 : le commit contient le lien, pas sa cible ; rien d'« en plus ».
  it.skipIf(process.platform === 'win32')(
    'G1 : un lien symbolique coché n’est pas annoncé comme committé en plus',
    async () => {
      const ctx = setup()
      const { work, handlers } = ctx
      writeFileSync(join(work, 'cible.txt'), 'c\n')
      git(work, 'add', 'cible.txt')
      git(work, 'commit', '-qm', 'cible')
      symlinkSync('cible.txt', join(work, 'lien.txt'))
      const before = ctx.snap()
      const done = await handlers['changes:commit']('c1', {
        message: 'feat: lien',
        files: ['lien.txt']
      })
      expect(git(work, 'show', '--name-only', '--format=', done.hash)).toBe('lien.txt')
      expect(done.extra).toBeUndefined()
      expectKept(before, ctx.snap(), {
        work: { 'refs/heads/main': done.hash },
        index: true
      })
    }
  )

  it('commit, « Défaire », poussée, publication : seul ce qui est annoncé bouge', async () => {
    const ctx = setup()
    const { origin, work, handlers } = ctx
    writeFileSync(join(work, 'non-coche.txt'), 'travail en cours\n')
    const parent = git(work, 'rev-parse', 'HEAD')
    const done = await committed(ctx, 'b.txt', 'b\n')
    // « Défaire » : la branche revient au parent ; seul ce commit n'est plus atteignable, le
    // fichier reste indexé (comme `--soft`).
    let before = ctx.snap()
    await handlers['changes:undoCommit']('c1', done.hash)
    expectKept(before, ctx.snap(), {
      work: { 'refs/heads/main': parent },
      undone: done.hash
    })
    git(work, 'reset', '-q', 'b.txt')
    const again = await committed(ctx, 'b.txt', 'b\n')
    // « Pousser » : `main` du distant et son suivi avancent, en avant, jusqu'au commit ; rien d'autre.
    const main = git(origin, 'rev-parse', 'main')
    before = ctx.snap()
    expect(await handlers['changes:push']('c1')).toMatchObject({ ok: true })
    expectKept(before, ctx.snap(), {
      work: { 'refs/remotes/origin/main': again.hash },
      origin: { 'refs/heads/main': again.hash }
    })
    expect(git(origin, 'merge-base', '--is-ancestor', main, 'main')).toBe('')
    // « Publier » une branche neuve : une branche distante et son suivi apparaissent, rien d'autre.
    git(work, 'switch', '-q', '-c', 'neuve')
    const neuve = await committed(ctx, 'n.txt', 'n\n')
    before = ctx.snap()
    expect(
      await handlers['changes:publish']('c1', {
        remote: 'origin',
        branch: 'neuve',
        confirmed: true
      })
    ).toMatchObject({ ok: true })
    expectKept(before, ctx.snap(), {
      work: { 'refs/remotes/origin/neuve': neuve.hash },
      origin: { 'refs/heads/neuve': neuve.hash }
    })
  })

  it('fiche 320 : « Annuler » sous « Ce tour » ne touche que ce fichier ; refusé, rien du tout', async () => {
    const ctx = setup()
    const { work } = ctx
    await committed(ctx, 'f.txt', 'v1\n')
    writeFileSync(join(work, 'f.txt'), 'v2\n')
    writeFileSync(join(work, 'g.txt'), 'g à la main\n')
    const f = join(work, 'f.txt')
    const events: AgentEvent[] = [
      { type: 'user-message', text: 'Premier tour', at: 1000 },
      edit('t1', f, 'v0\n', 'v1\n'),
      { type: 'turn-end', stopReason: 'end_turn' },
      { type: 'user-message', text: 'Second tour', at: 2000 },
      edit('t2', f, 'v1\n', 'v2\n'),
      { type: 'turn-end', stopReason: 'end_turn' }
    ]
    const fil = events.reduce(reduceTranscript, emptyTranscript).items
    // Un tour qui n'est plus le dernier : refus, rien ne bouge.
    let before = ctx.snap()
    await expect(revertChange(fil, f, work, 'turn', { rank: 0, at: 1000 })).rejects.toThrow(
      t('conversations.error.turnChanged')
    )
    expectKept(before, ctx.snap())
    // Le dernier tour : f.txt revient à v1, seul ; références et commits intacts.
    before = ctx.snap()
    const shown = turnMark(lastTurn(fil))
    expect((await revertChange(fil, f, work, 'turn', shown)).outcome).toBe('restored')
    expect(readFileSync(f, 'utf8')).toBe('v1\n')
    expectKept(before, ctx.snap(), { files: ['f.txt'] })
  })
})
