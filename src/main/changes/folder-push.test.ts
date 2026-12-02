/**
 * « Pousser » et « Publier la branche » (fiche 312) sur de vrais dépôts jetables, contre un `origin`
 * nu local : jamais de vrai distant.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import { RepoQueue } from './repo-queue'
import { FolderPush } from './folder-push'
import { POSIX_MODES } from '../test-platform'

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

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim()
}

function tmp(prefix: string): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}

/** Un `origin` nu, et un clone qui suit `main`, avec un commit poussé. */
function cloned(branch = 'main') {
  const origin = tmp('bob-origin-')
  git(origin, 'init', '-q', '--bare', '-b', branch)
  const seed = tmp('bob-seed-')
  git(seed, 'init', '-q', '-b', branch)
  writeFileSync(join(seed, 'README.md'), '# essai\n')
  git(seed, 'add', '.')
  git(seed, 'commit', '-qm', 'init')
  git(seed, 'remote', 'add', 'origin', origin)
  git(seed, 'push', '-q', '-u', 'origin', branch)
  const work = tmp('bob-work-')
  git(work, 'clone', '-q', origin, '.')
  return { origin, work, seed }
}

function commit(cwd: string, file: string, content: string) {
  writeFileSync(join(cwd, file), content)
  git(cwd, 'add', file)
  git(cwd, 'commit', '-qm', `change ${file}`)
}

/** `runCommand` avec l'identité de l'essai (les commits sont faits par `git()`). */
const pusher = () =>
  new FolderPush(runCommand, {
    env: ENV,
    queue: (cwd, action) => new RepoQueue().run(cwd, action)
  })

describe('FolderPush (fiche 312)', () => {
  it('branche suivie à jour : rien à pousser', async () => {
    const { work } = cloned()
    const state = await pusher().state(work)
    expect(state).toMatchObject({ branch: 'main', upstream: 'origin/main', ahead: 0, behind: 0 })
    expect(pushAction(state).kind).toBe('none')
  })

  it('commits en avance : « Pousser », puis poussé, sans forcer', async () => {
    const { work, origin } = cloned()
    commit(work, 'a.txt', 'a\n')
    commit(work, 'b.txt', 'b\n')
    const push = pusher()
    expect(pushAction(await push.state(work))).toEqual({
      kind: 'push',
      upstream: 'origin/main',
      ahead: 2,
      behind: 0
    })
    expect(await push.push(work)).toEqual({ ok: true, upstream: 'origin/main', published: false })
    expect(git(origin, 'rev-parse', 'main')).toBe(git(work, 'rev-parse', 'HEAD'))
    expect((await push.state(work))?.ahead).toBe(0)
  })

  it('le distant a d’autres commits : refus « fetch first », sortie de git entière, rien de forcé', async () => {
    const { work, seed, origin } = cloned()
    commit(seed, 'autre.txt', 'x\n')
    git(seed, 'push', '-q')
    const before = git(origin, 'rev-parse', 'main')
    commit(work, 'a.txt', 'a\n')
    const outcome = await pusher().push(work)
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.refusal).toBe('behind')
    expect(outcome.output).toMatch(/\[rejected\]\s*\(fetch first\)/)
    expect(outcome.output).toMatch(/^To /m)
    expect(git(origin, 'rev-parse', 'main')).toBe(before)
  })

  it('retard au dernier fetch : compté, sans fetch lancé par Bobine', async () => {
    const { work, seed } = cloned()
    commit(seed, 'autre.txt', 'x\n')
    git(seed, 'push', '-q')
    commit(work, 'a.txt', 'a\n')
    // Pas encore de fetch : le retard n'est pas connu.
    expect((await pusher().state(work))?.behind).toBe(0)
    git(work, 'fetch', '-q')
    expect(await pusher().state(work)).toMatchObject({ ahead: 1, behind: 1 })
  })

  // Le crochet est un script `sh` rendu exécutable par `chmod` : droits Unix (fiche 229).
  it.skipIf(!POSIX_MODES)(
    'crochet pre-push qui échoue : refus « hook », sa sortie telle quelle, rien d’envoyé',
    async () => {
      const { work, origin } = cloned()
      const hook = join(work, '.git', 'hooks', 'pre-push')
      writeFileSync(hook, '#!/bin/sh\necho "FAIL  src/calc.test.js > add"\nexit 1\n')
      chmodSync(hook, 0o755)
      const before = git(origin, 'rev-parse', 'main')
      commit(work, 'a.txt', 'a\n')
      const outcome = await pusher().push(work)
      expect(outcome).toMatchObject({ ok: false, refusal: 'hook' })
      if (!outcome.ok) expect(outcome.output).toContain('FAIL  src/calc.test.js > add')
      expect(git(origin, 'rev-parse', 'main')).toBe(before)
    }
  )

  it('branche locale sans suivi, un seul distant : « Publier », puis suivie', async () => {
    const { work, origin } = cloned()
    git(work, 'switch', '-q', '-c', 'recherche')
    commit(work, 'r.txt', 'r\n')
    const push = pusher()
    expect(pushAction(await push.state(work))).toEqual({
      kind: 'publish',
      remote: 'origin',
      branch: 'recherche',
      existing: false,
      confirm: false
    })
    expect(await push.publish(work, { remote: 'origin', branch: 'recherche' })).toEqual({
      ok: true,
      upstream: 'origin/recherche',
      published: true
    })
    expect(git(origin, 'rev-parse', 'recherche')).toBe(git(work, 'rev-parse', 'HEAD'))
    expect(await push.state(work)).toMatchObject({ upstream: 'origin/recherche', ahead: 0 })
  })

  it('la référence distante existe déjà (au dernier fetch) : « Suivre … et pousser »', async () => {
    const { work, seed } = cloned()
    git(seed, 'switch', '-q', '-c', 'recherche')
    git(seed, 'push', '-q', 'origin', 'recherche')
    git(work, 'fetch', '-q')
    git(work, 'switch', '-q', '--no-track', '-c', 'recherche', 'origin/recherche')
    commit(work, 'r.txt', 'r\n')
    const action = pushAction(await pusher().state(work))
    expect(action).toMatchObject({ kind: 'publish', existing: true })
    expect(await pusher().publish(work, { remote: 'origin', branch: 'recherche' })).toMatchObject({
      ok: true
    })
  })

  it('main sans suivi : confirmation exigée par le main lui-même', async () => {
    const origin = tmp('bob-origin-')
    git(origin, 'init', '-q', '--bare', '-b', 'main')
    const work = tmp('bob-work-')
    git(work, 'init', '-q', '-b', 'main')
    commit(work, 'a.txt', 'a\n')
    git(work, 'remote', 'add', 'origin', origin)
    const push = pusher()
    expect(pushAction(await push.state(work))).toMatchObject({ kind: 'publish', confirm: true })
    const refused = await push.publish(work, { remote: 'origin', branch: 'main' })
    expect(refused).toMatchObject({ ok: false, refusal: 'changed' })
    expect(() => git(origin, 'rev-parse', '--verify', 'main')).toThrow()
    expect(
      await push.publish(work, { remote: 'origin', branch: 'main', confirmed: true })
    ).toMatchObject({
      ok: true
    })
  })

  it('deux distants : pas de bouton, la commande à copier ; aucun : rien', async () => {
    const { work } = cloned()
    git(work, 'switch', '-q', '-c', 'recherche')
    git(work, 'remote', 'add', 'upstream', tmp('bob-up-'))
    const action = pushAction(await pusher().state(work))
    expect(action).toMatchObject({ kind: 'manual', reason: 'remotes' })
    // Le main refuse aussi de publier : plus un seul distant.
    expect(await pusher().publish(work, { remote: 'origin', branch: 'recherche' })).toMatchObject({
      ok: false,
      refusal: 'changed'
    })
    const alone = tmp('bob-alone-')
    git(alone, 'init', '-q', '-b', 'main')
    commit(alone, 'a.txt', 'a\n')
    expect(pushAction(await pusher().state(alone)).kind).toBe('none')
  })

  it('HEAD détachée : rien', async () => {
    const { work } = cloned()
    git(work, 'checkout', '-q', '--detach')
    expect(pushAction(await pusher().state(work)).kind).toBe('none')
  })

  it('poussée demandée sans rien en avance : refusée par le main, rien lancé', async () => {
    const { work } = cloned()
    expect(await pusher().push(work)).toMatchObject({ ok: false, refusal: 'changed' })
  })

  it('distant injoignable : refus lisible, jamais d’invite (GIT_TERMINAL_PROMPT=0)', async () => {
    const { work } = cloned()
    const gone = join(tmp('bob-gone-'), 'nulle-part.git')
    mkdirSync(gone)
    git(work, 'remote', 'set-url', 'origin', gone)
    commit(work, 'a.txt', 'a\n')
    const outcome = await pusher().push(work)
    expect(outcome.ok).toBe(false)
    if (!outcome.ok)
      expect(outcome.output).toMatch(/does not appear to be a git repository|not a git repository/i)
  })
})
