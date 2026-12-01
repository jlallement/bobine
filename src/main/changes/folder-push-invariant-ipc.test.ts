/**
 * Invariant de la vue Git, par les canaux IPC (revue A de la fiche 312) : rien de perdu sans
 * annonce, rien d'effacé ni d'avancé ailleurs. Contre un `origin` nu local, deux conversations, la
 * garde E1 réellement exercée, et un relevé du dossier de travail et de l'index avant et après
 * chaque opération (contenu de chaque fichier suivi ou non suivi, `git ls-files -s`).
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
import { pushAction } from '@shared/git-push'
import { runCommand, type Run } from '../simulator/run'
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

/** Le dossier de travail et l'index : le contenu de chaque fichier, et l'index tel quel. */
function workState(work: string): string {
  const files = git(work, 'ls-files', '-co', '--exclude-standard', '-z')
    .split('\0')
    .filter(Boolean)
    .sort()
  const contents = files.map((f) => {
    try {
      return `${f}=${readFileSync(join(work, f), 'utf8')}`
    } catch {
      return `${f}=<absent>`
    }
  })
  return `${contents.join('\n')}\n--index--\n${git(work, 'ls-files', '-s')}`
}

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
  const work = tmp('bob-inva-work-')
  git(work, 'clone', '-q', origin, '.')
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
  return { origin, seed, work, handlers, conversations, commit }
}

describe('invariant par l’IPC : rien perdu, rien avancé ailleurs (revue A)', () => {
  it('A1 : `fix` qui suit `origin/main` : pas de « Pousser », `main` du distant n’avance pas', async () => {
    const { origin, work, handlers, commit } = setup()
    git(work, 'switch', '-q', '-c', 'fix', 'origin/main')
    await commit('fix.txt', 'fix\n')
    expect(pushAction(await handlers['changes:pushState']('c1')).kind).toBe('manual')
    const before = { main: git(origin, 'rev-parse', 'main'), work: workState(work) }
    expect(await handlers['changes:push']('c1')).toMatchObject({ ok: false, refusal: 'changed' })
    expect(git(origin, 'rev-parse', 'main')).toBe(before.main)
    expect(workState(work)).toBe(before.work)
  })

  it('A2 : `x` qui suit la branche locale `main` : pas de « Pousser », `main` local n’avance pas', async () => {
    const { work, handlers, commit } = setup()
    git(work, 'branch', '--track', 'x', 'main')
    git(work, 'switch', '-q', 'x')
    await commit('x.txt', 'x\n')
    const main = git(work, 'rev-parse', 'main')
    expect(pushAction(await handlers['changes:pushState']('c1')).kind).toBe('manual')
    expect(await handlers['changes:push']('c1')).toMatchObject({ ok: false, refusal: 'changed' })
    expect(git(work, 'rev-parse', 'main')).toBe(main)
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
    const { work, handlers, commit } = ctx
    const mine = await commit('u.txt', 'user\n')
    let agent = ''
    inject = () => {
      writeFileSync(join(work, 'agent.txt'), 'agent\n')
      git(work, 'add', 'agent.txt')
      git(work, 'commit', '-qm', 'agent commit')
      agent = git(work, 'rev-parse', 'HEAD')
    }
    await expect(handlers['changes:undoCommit']('c1', mine.hash)).rejects.toThrow()
    expect(reachable(work).has(agent)).toBe(true)
    expect(git(work, 'rev-parse', 'HEAD')).toBe(agent)
  })

  it('D3 : « Défaire » refusé pendant le tour d’une autre conversation du dossier (E1)', async () => {
    const { work, handlers, conversations, commit } = setup()
    const mine = await commit('u.txt', 'user\n')
    conversations.push({ id: 'c2', title: 'Autre', workspace: work, status: 'busy' })
    const before = workState(work)
    await expect(handlers['changes:undoCommit']('c1', mine.hash)).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: 'Autre' })
    )
    expect(git(work, 'rev-parse', 'HEAD')).toBe(mine.hash)
    expect(workState(work)).toBe(before)
  })

  it('D4 : « Défaire » d’un commit déjà publié sur une autre branche distante : refusé', async () => {
    const { work, handlers, commit } = setup()
    git(work, 'switch', '-q', '-c', 'feat')
    const mine = await commit('f.txt', 'f\n')
    git(work, 'push', '-q', 'origin', 'feat')
    await expect(handlers['changes:undoCommit']('c1', mine.hash)).rejects.toThrow(
      t('worktreeCycle.error.pushed')
    )
    expect(git(work, 'rev-parse', 'HEAD')).toBe(mine.hash)
  })

  it('D1 : « Défaire » d’un commit de fusion : refusé, la branche fusionnée reste atteignable', async () => {
    const { work, handlers } = setup()
    git(work, 'switch', '-q', '-c', 'topic')
    writeFileSync(join(work, 't.txt'), 't\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'topic')
    const topic = git(work, 'rev-parse', 'HEAD')
    git(work, 'switch', '-q', 'main')
    writeFileSync(join(work, 'm.txt'), 'm\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'main')
    git(work, 'merge', '-q', '--no-ff', '-m', 'Merge topic', 'topic')
    git(work, 'branch', '-q', '-D', 'topic')
    const merge = git(work, 'rev-parse', 'HEAD')
    await expect(handlers['changes:undoCommit']('c1', merge)).rejects.toThrow(
      t('worktreeCycle.error.mergeCommit')
    )
    expect(reachable(work).has(topic)).toBe(true)
    expect(git(work, 'rev-parse', 'HEAD')).toBe(merge)
  })

  it('D2 : « Défaire » du tout premier commit : refusé, avec une phrase claire', async () => {
    const work = tmp('bob-inva-root-')
    git(work, 'init', '-q', '-b', 'main')
    writeFileSync(join(work, 'a.txt'), 'a\n')
    const cycle = new WorktreeCycle((f, a, o) => runCommand(f, a, { ...o, env: ENV }))
    const place = { id: 'x', workspace: work, cwd: work }
    const done = await cycle.commitIn(place, { message: 'a', files: ['a.txt'] })
    await expect(cycle.undoCommitIn(place, done.hash)).rejects.toThrow(
      t('worktreeCycle.error.rootCommit')
    )
    expect(git(work, 'rev-parse', 'HEAD')).toBe(done.hash)
  })

  it('F1 : un dossier ouvert par un lien : le tour de l’autre conversation bloque commit et poussée', async () => {
    const { work, handlers, conversations } = setup()
    const link = join(tmp('bob-inva-link-'), 'depot')
    symlinkSync(work, link)
    conversations.push({ id: 'c2', title: 'Par le lien', workspace: link, status: 'busy' })
    writeFileSync(join(work, 'l.txt'), 'l\n')
    const head = git(work, 'rev-parse', 'HEAD')
    await expect(
      handlers['changes:commit']('c1', { message: 'feat: l', files: ['l.txt'] })
    ).rejects.toThrow(t('worktreeCycle.error.turnRunning', { title: 'Par le lien' }))
    expect(git(work, 'rev-parse', 'HEAD')).toBe(head)
  })

  it.skipIf(process.platform !== 'darwin')(
    'F1 : la même chose quand la casse du chemin diffère (macOS)',
    async () => {
      const { work, handlers, conversations } = setup()
      conversations.push({
        id: 'c2',
        title: 'Autre casse',
        workspace: work.toUpperCase(),
        status: 'busy'
      })
      writeFileSync(join(work, 'l.txt'), 'l\n')
      await expect(
        handlers['changes:commit']('c1', { message: 'feat: l', files: ['l.txt'] })
      ).rejects.toThrow(t('worktreeCycle.error.turnRunning', { title: 'Autre casse' }))
    }
  )

  // Le crochet est un script `sh` rendu exécutable (droits Unix, fiche 229).
  it.skipIf(process.platform === 'win32')(
    'pre-commit qui ajoute un fichier non coché : le commit le signale (`extra`)',
    async () => {
      const { work, handlers } = setup()
      writeFileSync(join(work, 'b.txt'), 'b\n')
      git(work, 'add', '.')
      git(work, 'commit', '-qm', 'b')
      const hook = join(work, '.git', 'hooks', 'pre-commit')
      writeFileSync(hook, '#!/bin/sh\nprintf "b fmt\\n" > b.txt\ngit add -u\n')
      chmodSync(hook, 0o755)
      writeFileSync(join(work, 'a.txt'), 'a coché\n')
      writeFileSync(join(work, 'b.txt'), 'b non coché\n')
      const done = await handlers['changes:commit']('c1', { message: 'feat: a', files: ['a.txt'] })
      expect(done.extra).toEqual(['b.txt'])
    }
  )

  it('commit, « Défaire », poussée : dossier et index intacts, distant seulement avancé', async () => {
    const { origin, work, handlers, commit } = setup()
    writeFileSync(join(work, 'non-coche.txt'), 'travail en cours\n')
    const before = workState(work)
    const done = await commit('b.txt', 'b\n')
    await handlers['changes:undoCommit']('c1', done.hash)
    // Défait : le fichier reste, indexé (`--soft`), le non coché intact.
    expect(readFileSync(join(work, 'b.txt'), 'utf8')).toBe('b\n')
    expect(readFileSync(join(work, 'non-coche.txt'), 'utf8')).toBe('travail en cours\n')
    git(work, 'reset', '-q', 'b.txt')
    expect(workState(work).replace(/b\.txt=b\n\n?/, '')).toBe(before)
    const again = await commit('b.txt', 'b\n')
    const ws = workState(work)
    const main = git(origin, 'rev-parse', 'main')
    expect(await handlers['changes:push']('c1')).toMatchObject({ ok: true })
    expect(workState(work)).toBe(ws)
    expect(git(origin, 'merge-base', '--is-ancestor', main, 'main')).toBe('')
    expect(git(origin, 'rev-parse', 'main')).toBe(again.hash)
  })
})
