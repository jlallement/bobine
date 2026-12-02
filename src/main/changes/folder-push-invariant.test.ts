/**
 * Invariant de la vue Git (fiche 312, ADR-0081, règle absolue de l'utilisateur) : **ne jamais
 * perdre de code, ne jamais effacer ni réécrire quoi que ce soit sur un distant.** Contre un
 * `origin` nu local, après chaque opération de la vue (commit, « Défaire », « Pousser »,
 * « Publier », réussis ou refusés) :
 * - aucune référence du distant n'a disparu ni reculé (l'ancienne tête est ancêtre de la nouvelle) ;
 * - aucun commit atteignable du distant ne l'est plus ;
 * - aucun commit atteignable du dossier ne l'est plus, sauf celui que « Défaire » annonce (ses
 *   modifications restent dans le dossier) ;
 * - aucune commande git lancée ne force, ne supprime, ni ne pousse une référence en `+` ou `:`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { pushAction } from '@shared/git-push'
import { FolderPush } from './folder-push'
import { RepoQueue } from './repo-queue'
import { WorktreeCycle } from './worktree-cycle'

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

/** Références d'un dépôt (nom → commit). */
function refs(repo: string): Map<string, string> {
  const out = git(repo, 'for-each-ref', '--format=%(refname) %(objectname)')
  return new Map(
    out
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split(' ') as [string, string])
  )
}

/** Commits atteignables depuis toutes les références (et HEAD) d'un dépôt. */
function reachable(repo: string): Set<string> {
  return new Set(git(repo, 'rev-list', '--all').split('\n').filter(Boolean))
}

const isAncestor = (repo: string, older: string, newer: string) => {
  try {
    git(repo, 'merge-base', '--is-ancestor', older, newer)
    return true
  } catch {
    return false
  }
}

/** Ce qu'on vérifie avant et après chaque opération. */
function snapshot(origin: string, work: string) {
  return { remote: refs(origin), remoteCommits: reachable(origin), local: reachable(work) }
}

function assertInvariant(
  origin: string,
  work: string,
  before: ReturnType<typeof snapshot>,
  step: string,
  /** Commit défait par « Défaire », annoncé à l'utilisateur. */
  undone?: string
) {
  const after = snapshot(origin, work)
  for (const [ref, old] of before.remote) {
    const now = after.remote.get(ref)
    expect(now, `${step} : ${ref} a disparu du distant`).toBeDefined()
    if (now && now !== old) {
      expect(
        isAncestor(origin, old, now),
        `${step} : ${ref} a reculé ou divergé sur le distant`
      ).toBe(true)
    }
  }
  for (const commit of before.remoteCommits) {
    expect(after.remoteCommits.has(commit), `${step} : ${commit} perdu sur le distant`).toBe(true)
  }
  for (const commit of before.local) {
    if (commit === undone) continue
    expect(after.local.has(commit), `${step} : ${commit} perdu dans le dossier`).toBe(true)
  }
}

/** Arguments interdits dans une commande git lancée par la vue. */
function dangerous(args: readonly string[]): string | undefined {
  if (args[0] !== 'push' && !args.includes('push')) {
    return args.some((a) => /^--force/.test(a)) ? args.join(' ') : undefined
  }
  const bad = args.some(
    (a) =>
      a === '-f' ||
      /^--force/.test(a) ||
      a === '--delete' ||
      a === '-d' ||
      a === '--mirror' ||
      a === '--prune' ||
      a === '--no-verify' ||
      a.startsWith('+') ||
      a.startsWith(':')
  )
  return bad ? args.join(' ') : undefined
}

function setup() {
  const origin = tmp('bob-inv-origin-')
  git(origin, 'init', '-q', '--bare', '-b', 'main')
  const seed = tmp('bob-inv-seed-')
  git(seed, 'init', '-q', '-b', 'main')
  writeFileSync(join(seed, 'a.txt'), 'a\n')
  git(seed, 'add', '.')
  git(seed, 'commit', '-qm', 'init')
  git(seed, 'remote', 'add', 'origin', origin)
  git(seed, 'push', '-q', '-u', 'origin', 'main')
  git(seed, 'push', '-q', 'origin', 'main:refs/heads/autre')
  const work = tmp('bob-inv-work-')
  git(work, 'clone', '-q', origin, '.')
  const launched: string[][] = []
  const run: Run = (file, args, options) => {
    launched.push([...args])
    return runCommand(file, args, { ...options, env: { ...ENV, ...options?.env } })
  }
  const cycle = new WorktreeCycle(run)
  const push = new FolderPush(run, {
    env: ENV,
    queue: (cwd, a) => new RepoQueue().inRepo((g) => run('git', g, { cwd }), cwd, a)
  })
  const place = { id: 'c1', workspace: work, cwd: work }
  return { origin, seed, work, launched, cycle, push, place }
}

describe('invariant : rien de perdu, rien d’effacé sur le distant (fiche 312)', () => {
  it('commit, Défaire, Pousser, Publier, refus : aucune référence distante perdue ni reculée', async () => {
    const { origin, seed, work, launched, cycle, push, place } = setup()
    let before = snapshot(origin, work)

    // Commit, puis « Défaire » (annoncé : ses modifications restent dans le dossier).
    writeFileSync(join(work, 'b.txt'), 'b\n')
    const done = await cycle.commitIn(place, { message: 'feat: b', files: ['b.txt'] })
    assertInvariant(origin, work, before, 'commit')
    before = snapshot(origin, work)
    await cycle.undoCommitIn(place, done.hash)
    assertInvariant(origin, work, before, 'Défaire', done.hash)
    expect(readFileSync(join(work, 'b.txt'), 'utf8')).toBe('b\n')

    // Pousser.
    const again = await cycle.commitIn(place, { message: 'feat: b', files: ['b.txt'] })
    before = snapshot(origin, work)
    expect(await push.push(work)).toMatchObject({ ok: true })
    assertInvariant(origin, work, before, 'Pousser')

    // « Défaire » refusé une fois poussé : rien ne bouge.
    before = snapshot(origin, work)
    await expect(cycle.undoCommitIn(place, again.hash)).rejects.toThrow()
    assertInvariant(origin, work, before, 'Défaire refusé')

    // Refus « fetch first » : le commit du collègue reste sur le distant, le nôtre dans le dossier.
    git(seed, 'pull', '-q', '--ff-only')
    writeFileSync(join(seed, 'c.txt'), 'c\n')
    git(seed, 'add', '.')
    git(seed, 'commit', '-qm', 'collègue')
    git(seed, 'push', '-q')
    writeFileSync(join(work, 'd.txt'), 'd\n')
    await cycle.commitIn(place, { message: 'feat: d', files: ['d.txt'] })
    before = snapshot(origin, work)
    expect(await push.push(work)).toMatchObject({ ok: false, refusal: 'behind' })
    assertInvariant(origin, work, before, 'Pousser refusé')

    // Publier une branche locale ; puis publier sur une branche distante existante qui a divergé :
    // refusé, jamais forcé.
    git(work, 'switch', '-q', '-c', 'recherche')
    before = snapshot(origin, work)
    expect(await push.publish(work, { remote: 'origin', branch: 'recherche' })).toMatchObject({
      ok: true
    })
    assertInvariant(origin, work, before, 'Publier')
    // Un collègue a avancé `autre` sur le distant ; notre `autre` local n'a pas ses commits.
    git(seed, 'fetch', '-q')
    git(seed, 'switch', '-q', '-c', 'autre', 'origin/autre')
    writeFileSync(join(seed, 'f.txt'), 'f\n')
    git(seed, 'add', '.')
    git(seed, 'commit', '-qm', 'collègue sur autre')
    git(seed, 'push', '-q', 'origin', 'autre')
    git(work, 'switch', '-q', '-c', 'autre', 'HEAD~1')
    writeFileSync(join(work, 'e.txt'), 'e\n')
    await cycle.commitIn(place, { message: 'feat: e', files: ['e.txt'] })
    before = snapshot(origin, work)
    const diverged = await push.publish(work, { remote: 'origin', branch: 'autre' })
    expect(diverged.ok).toBe(false)
    assertInvariant(origin, work, before, 'Publier refusé (branche distante divergente)')

    // Aucune commande lancée ne force ni ne supprime.
    expect(launched.map(dangerous).filter(Boolean)).toEqual([])
    expect(launched.some((a) => a.includes('push'))).toBe(true)
  })

  it('« Publier » ne lance qu’un `git push -u`, et « Pousser » vers la seule branche suivie', async () => {
    const { work, launched, push } = setup()
    git(work, 'switch', '-q', '-c', 'x')
    await push.publish(work, { remote: 'origin', branch: 'x' })
    const pushes = launched.filter((a) => a.includes('push'))
    // La branche seule : ni étiquettes suivies ni sous-modules (contre-revue v3, 3).
    const origin = git(work, 'config', '--get', 'remote.origin.url')
    expect(pushes).toEqual([
      [
        // L'adresse vérifiée, figée (revue finale B 2, F1 ; git 2.46 et plus).
        '-c',
        'remote.origin.url=',
        '-c',
        `remote.origin.url=${origin}`,
        '-c',
        'remote.origin.pushurl=',
        '-c',
        `remote.origin.pushurl=${origin}`,
        // Les `push.pushOption` de la configuration ne partent pas (revue v5, R3).
        '-c',
        'push.pushOption=',
        'push',
        '--porcelain',
        '--no-follow-tags',
        '--recurse-submodules=check',
        '--receive-pack=git-receive-pack',
        '-u',
        // Un distant nommé `--force` reste un nom (revue v5, R1).
        '--',
        'origin',
        'refs/heads/x:refs/heads/x'
      ]
    ])
  })
})

describe('« Pousser » ne va que là où `git push` irait (revue B, constat 1)', () => {
  /** Dépôt local sans distant, `feat` qui suit la branche locale `main`. */
  it('branche qui suit une branche locale : pas de bouton, et le main refuse ; `main` n’avance pas', async () => {
    const work = tmp('bob-inv-local-')
    git(work, 'init', '-q', '-b', 'main')
    writeFileSync(join(work, 'a.txt'), 'a\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'init')
    git(work, 'switch', '-q', '-c', 'feat', '--track', 'main')
    writeFileSync(join(work, 'b.txt'), 'b\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'feat')
    const main = git(work, 'rev-parse', 'main')
    const push = new FolderPush(runCommand, { env: ENV })
    expect(pushAction(await push.state(work)).kind).toBe('manual')
    expect(await push.push(work)).toMatchObject({ ok: false, refusal: 'changed' })
    expect(git(work, 'rev-parse', 'main')).toBe(main)
  })

  it('fork (`branch.<b>.pushRemote`, `remote.pushDefault`) : pas de bouton, rien n’est poussé vers origin', async () => {
    for (const config of [
      ['branch.main.pushRemote', 'fork'],
      ['remote.pushDefault', 'fork']
    ] as const) {
      const { origin, work } = setup()
      const fork = tmp('bob-inv-fork-')
      git(fork, 'init', '-q', '--bare', '-b', 'main')
      git(work, 'remote', 'add', 'fork', fork)
      git(work, 'config', config[0], config[1])
      writeFileSync(join(work, 'f.txt'), 'f\n')
      git(work, 'add', '.')
      git(work, 'commit', '-qm', 'f')
      const before = git(origin, 'rev-parse', 'main')
      const push = new FolderPush(runCommand, { env: ENV })
      const action = pushAction(await push.state(work))
      // Vers `fork`, la branche sous son nom, écrite en entier (revue adversariale de la 316).
      expect(action, config[0]).toMatchObject({
        kind: 'manual',
        reason: 'config',
        commands: ['git push -- fork refs/heads/main:refs/heads/main']
      })
      expect(await push.push(work)).toMatchObject({ ok: false, refusal: 'changed' })
      expect(git(origin, 'rev-parse', 'main')).toBe(before)
    }
  })

  it('`remote.<r>.push` (Gerrit) : pas de bouton ; « Publier » non plus', async () => {
    const { origin, work } = setup()
    git(work, 'config', 'remote.origin.push', 'HEAD:refs/for/main')
    writeFileSync(join(work, 'g.txt'), 'g\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'g')
    const before = git(origin, 'rev-parse', 'main')
    const push = new FolderPush(runCommand, { env: ENV })
    expect(pushAction(await push.state(work))).toMatchObject({ kind: 'manual' })
    expect(await push.push(work)).toMatchObject({ ok: false, refusal: 'changed' })
    expect(git(origin, 'rev-parse', 'main')).toBe(before)
    git(work, 'switch', '-q', '-c', 'nouvelle')
    const action = pushAction(await push.state(work))
    // La refspec de la configuration, sûre (sans `+`, de HEAD vers refs/for/…), écrite en entier.
    expect(action).toEqual({
      kind: 'manual',
      reason: 'configPublish',
      commands: ['git push -- origin HEAD:refs/for/main']
    })
    expect(await push.publish(work, { remote: 'origin', branch: 'nouvelle' })).toMatchObject({
      ok: false,
      refusal: 'changed'
    })
    expect(() => git(origin, 'rev-parse', '--verify', 'nouvelle')).toThrow()
    // La commande proposée suit la configuration : en revue, jamais sur `refs/heads/nouvelle`
    // (seconde revue B, R1).
    const [, verb = 'push', ...rest] = (
      action.kind === 'manual' ? (action.commands[0] ?? '') : ''
    ).split(' ')
    git(work, verb, '-q', ...rest)
    expect(git(origin, 'rev-parse', 'refs/for/main')).toBe(git(work, 'rev-parse', 'HEAD'))
    expect(() => git(origin, 'rev-parse', '--verify', 'refs/heads/nouvelle')).toThrow()
  })

  it('`remote.pushDefault` ou `pushRemote` vers le distant suivi lui-même : « Pousser » reste (R2)', async () => {
    for (const key of ['remote.pushDefault', 'branch.main.pushRemote']) {
      const { origin, work } = setup()
      git(work, 'config', key, 'origin')
      writeFileSync(join(work, 'p.txt'), 'p\n')
      git(work, 'add', '.')
      git(work, 'commit', '-qm', 'p')
      const push = new FolderPush(runCommand, { env: ENV })
      expect(pushAction(await push.state(work)), key).toMatchObject({ kind: 'push' })
      expect(await push.push(work)).toMatchObject({ ok: true })
      expect(git(origin, 'rev-parse', 'main')).toBe(git(work, 'rev-parse', 'HEAD'))
    }
  })
})
