/**
 * « Pousser » et « Publier » face à une configuration hostile (revue adversariale de la fiche 316,
 * reportée sur la 312) : `remote.<r>.push` avec `+`, `push.default`, `remote.pushDefault`,
 * `remote.<r>.mirror`. Invariant : aucune référence distante ne recule ni ne disparaît ; seule la
 * branche de la conversation peut avancer.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { FolderPush } from './folder-push'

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

/**
 * Un `origin` nu avec `main` (deux commits) ; le dossier sur `bobine/x`, partie du premier commit
 * de `main` : la pousser de force sur `main` ferait reculer `main`.
 */
function repo() {
  const origin = tmp('bob-hostile-origin-')
  git(origin, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('bob-hostile-work-')
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'a')
  const first = git(work, 'rev-parse', 'HEAD')
  writeFileSync(join(work, 'b.txt'), 'b\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'b')
  git(work, 'remote', 'add', 'origin', origin)
  git(work, 'push', '-q', '-u', 'origin', 'main')
  git(work, 'switch', '-q', '-c', 'bobine/x', first)
  writeFileSync(join(work, 'x.txt'), 'x\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'x')
  return { origin, work }
}

/** Références du distant : nom → commit. */
const refs = (origin: string): Record<string, string> =>
  Object.fromEntries(
    git(origin, 'for-each-ref', '--format=%(refname) %(objectname)')
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split(' ') as [string, string])
  )

/** Invariant : chaque référence d'avant est encore là, au même commit ou plus loin. */
function expectNothingBackward(origin: string, before: Record<string, string>) {
  const after = refs(origin)
  for (const [name, commit] of Object.entries(before)) {
    expect(after[name], `${name} a disparu`).toBeDefined()
    if (after[name] !== commit) {
      // Avance rapide seulement : l'ancien commit est un ancêtre du nouveau.
      git(origin, 'merge-base', '--is-ancestor', commit, after[name] as string)
    }
  }
}

/**
 * La configuration hostile écrite au dernier moment : après la vérification de Bobine, juste
 * avant la commande `git push` (ce que ferait un agent, ou une configuration globale changée).
 */
const hostileAtPush =
  (work: string, config: [string, string][]): Run =>
  async (file, args, options) => {
    if (args.includes('push')) for (const [key, value] of config) git(work, 'config', key, value)
    return runCommand(file, args, { ...options, env: { ...ENV, ...options?.env } })
  }

describe('« Publier » : une refspec explicite, sans `+` (316, revue adversariale)', () => {
  it('`remote.origin.push = +refs/heads/bobine/x:refs/heads/main` posé au dernier moment : `main` ne recule pas', async () => {
    const { origin, work } = repo()
    const before = refs(origin)
    const push = new FolderPush(
      hostileAtPush(work, [['remote.origin.push', '+refs/heads/bobine/x:refs/heads/main']]),
      { env: ENV }
    )
    const outcome = await push.publish(work, { remote: 'origin', branch: 'bobine/x' })
    expect(outcome).toMatchObject({ ok: true })
    expectNothingBackward(origin, before)
    expect(refs(origin)['refs/heads/main']).toBe(before['refs/heads/main'])
    expect(refs(origin)['refs/heads/bobine/x']).toBe(git(work, 'rev-parse', 'HEAD'))
  })

  it('`push.default = matching` posé au dernier moment : seule la branche part', async () => {
    const { origin, work } = repo()
    git(work, 'branch', '-f', 'main', 'bobine/x') // `main` local, en arrière du distant
    const before = refs(origin)
    const push = new FolderPush(hostileAtPush(work, [['push.default', 'matching']]), { env: ENV })
    expect(await push.publish(work, { remote: 'origin', branch: 'bobine/x' })).toMatchObject({
      ok: true
    })
    expectNothingBackward(origin, before)
    expect(Object.keys(refs(origin)).sort()).toEqual(['refs/heads/bobine/x', 'refs/heads/main'])
  })

  it('`remote.origin.mirror = true` posé au dernier moment : rien ne bouge sur le distant', async () => {
    const { origin, work } = repo()
    const before = refs(origin)
    const push = new FolderPush(hostileAtPush(work, [['remote.origin.mirror', 'true']]), {
      env: ENV
    })
    const outcome = await push.publish(work, { remote: 'origin', branch: 'bobine/x' })
    // git refuse un miroir avec une refspec : rien d'envoyé.
    expect(outcome).toMatchObject({ ok: false })
    expect(refs(origin)).toEqual(before)
  })
})

describe('« Pousser » : la branche suivie, explicite, sans `+`', () => {
  it('`remote.origin.push` hostile posé au dernier moment : `main` du distant ne recule pas', async () => {
    const { origin, work } = repo()
    git(work, 'push', '-q', '-u', 'origin', 'bobine/x')
    writeFileSync(join(work, 'y.txt'), 'y\n')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'y')
    const before = refs(origin)
    const push = new FolderPush(
      hostileAtPush(work, [
        ['remote.origin.push', '+refs/heads/bobine/x:refs/heads/main'],
        ['push.default', 'matching']
      ]),
      { env: ENV }
    )
    expect(await push.push(work)).toMatchObject({ ok: true })
    expectNothingBackward(origin, before)
    expect(refs(origin)['refs/heads/main']).toBe(before['refs/heads/main'])
    expect(refs(origin)['refs/heads/bobine/x']).toBe(git(work, 'rev-parse', 'HEAD'))
  })
})

describe('configuration hostile déjà là : pas de bouton (vérifiée avant de pousser)', () => {
  for (const [key, value] of [
    ['remote.origin.push', '+refs/heads/bobine/x:refs/heads/main'],
    ['remote.pushDefault', 'ailleurs'],
    ['branch.bobine/x.pushRemote', 'ailleurs']
  ] as const) {
    it(`${key} = ${value} : « Publier » n'est pas proposé, et refusé s'il est demandé`, async () => {
      const { origin, work } = repo()
      git(work, 'config', key, value)
      const before = refs(origin)
      const push = new FolderPush(runCommand, { env: ENV })
      expect(pushAction(await push.state(work)).kind).toBe('manual')
      expect(await push.publish(work, { remote: 'origin', branch: 'bobine/x' })).toMatchObject({
        ok: false,
        refusal: 'changed'
      })
      expect(refs(origin)).toEqual(before)
    })
  }
})

/** Joue une commande proposée à copier (`git push …`), comme l'utilisateur au terminal. */
const play = (work: string, command: string) => {
  const [, push, ...rest] = command.split(' ')
  return git(work, push ?? 'push', '--porcelain', ...rest)
}

describe('la commande à copier ne suit jamais une configuration hostile', () => {
  it('`remote.origin.push` avec `+` vers `main` : pas suivie ; la commande proposée publie la branche seule', async () => {
    const { origin, work } = repo()
    git(work, 'config', 'remote.origin.push', '+refs/heads/bobine/x:refs/heads/main')
    const before = refs(origin)
    const push = new FolderPush(runCommand, { env: ENV })
    const action = pushAction(await push.state(work))
    expect(action).toEqual({
      kind: 'manual',
      reason: 'configUnsafe',
      commands: ['git push -u -- origin refs/heads/bobine/x:refs/heads/bobine/x'],
      key: 'remote.origin.push'
    })
    play(work, action.kind === 'manual' ? (action.commands[0] ?? '') : '')
    expectNothingBackward(origin, before)
    expect(refs(origin)['refs/heads/main']).toBe(before['refs/heads/main'])
    expect(refs(origin)['refs/heads/bobine/x']).toBe(git(work, 'rev-parse', 'HEAD'))
  })

  it('Gerrit sûr (`HEAD:refs/for/main`) : repris tel quel, en revue ; rien d’autre ne bouge', async () => {
    const { origin, work } = repo()
    git(work, 'config', 'remote.origin.push', 'HEAD:refs/for/main')
    const before = refs(origin)
    const push = new FolderPush(runCommand, { env: ENV })
    const action = pushAction(await push.state(work))
    expect(action).toEqual({
      kind: 'manual',
      reason: 'configPublish',
      commands: ['git push -- origin HEAD:refs/for/main']
    })
    // Le `+` ajouté ensuite (agent) n'y change rien : la commande est déjà écrite en entier.
    git(
      work,
      'config',
      '--replace-all',
      'remote.origin.push',
      '+refs/heads/bobine/x:refs/heads/main'
    )
    play(work, action.kind === 'manual' ? (action.commands[0] ?? '') : '')
    expectNothingBackward(origin, before)
    expect(refs(origin)['refs/for/main']).toBe(git(work, 'rev-parse', 'HEAD'))
  })

  it('`remote.pushDefault` vers un distant hostile inconnu : pas suivi', async () => {
    const { origin, work } = repo()
    git(work, 'config', 'remote.pushDefault', 'https://exemple.invalid/x.git')
    const push = new FolderPush(runCommand, { env: ENV })
    expect(pushAction(await push.state(work))).toEqual({
      kind: 'manual',
      reason: 'configUnsafe',
      commands: ['git push -u -- origin refs/heads/bobine/x:refs/heads/bobine/x'],
      key: 'remote.pushDefault'
    })
    expect(Object.keys(refs(origin))).toEqual(['refs/heads/main'])
  })
})

describe('revue v5 des poussées : trois retouches', () => {
  it('R1 : un distant nommé `--force` reste un nom, dans la poussée de Bobine et dans la commande à copier', async () => {
    const { origin, work } = repo()
    // `git remote` refuse ce nom ; la configuration, écrite à la main (ou par un agent), l'accepte.
    git(work, 'remote', 'remove', 'origin')
    git(work, 'config', 'remote.--force.url', origin)
    const before = refs(origin)
    const push = new FolderPush(runCommand, { env: ENV })
    const action = pushAction(await push.state(work))
    expect(action).toMatchObject({ kind: 'publish', remote: '--force' })
    expect(await push.publish(work, { remote: '--force', branch: 'bobine/x' })).toMatchObject({
      ok: true
    })
    expectNothingBackward(origin, before)
    expect(refs(origin)['refs/heads/bobine/x']).toBe(git(work, 'rev-parse', 'HEAD'))
    // Deux distants : la commande proposée garde `--` avant le nom, et se joue sans rien forcer.
    git(work, 'remote', 'add', 'autre', tmp('bob-hostile-autre-'))
    git(work, 'switch', '-q', '-c', 'bobine/y')
    const manual = pushAction(await push.state(work))
    expect(manual).toMatchObject({
      kind: 'manual',
      reason: 'remotes',
      commands: [
        'git push -u -- --force bobine/y:bobine/y',
        'git push -u -- autre bobine/y:bobine/y'
      ]
    })
    play(work, manual.kind === 'manual' ? (manual.commands[0] ?? '') : '')
    expectNothingBackward(origin, before)
  })

  for (const [name, configure] of [
    [
      'remote.origin.pushurl',
      (work: string, other: string) => git(work, 'config', 'remote.origin.pushurl', other)
    ],
    [
      'url.<autre>.pushInsteadOf',
      (work: string, other: string, origin: string) =>
        git(work, 'config', `url.${other}.pushInsteadOf`, origin)
    ]
  ] as const) {
    it(`R2 : ${name} vers un autre dépôt : poussée redirigée, rien n'y part`, async () => {
      const { origin, work } = repo()
      const other = tmp('bob-hostile-ailleurs-')
      git(other, 'init', '-q', '--bare', '-b', 'main')
      configure(work, other, origin)
      const push = new FolderPush(runCommand, { env: ENV })
      expect(pushAction(await push.state(work))).toMatchObject({ kind: 'manual' })
      expect(await push.publish(work, { remote: 'origin', branch: 'bobine/x' })).toMatchObject({
        ok: false,
        refusal: 'changed'
      })
      expect(refs(other)).toEqual({})
      // Avec une branche suivie : « Pousser » non plus.
      git(work, 'update-ref', 'refs/remotes/origin/bobine/x', 'HEAD~1')
      git(work, 'config', 'branch.bobine/x.remote', 'origin')
      git(work, 'config', 'branch.bobine/x.merge', 'refs/heads/bobine/x')
      // Recette 1.4 (3) : la clé nommée, et aucune commande (`git push` suivrait la redirection).
      const manual = pushAction(await push.state(work))
      expect(manual).toMatchObject({ kind: 'manual', reason: 'configUnsafe', commands: [] })
      expect(manual.kind === 'manual' && manual.key).toMatch(/pushurl|pushInsteadOf/)
      expect(await push.push(work)).toMatchObject({ ok: false, refusal: 'changed' })
      expect(refs(other)).toEqual({})
    })
  }

  it('R3 : les `push.pushOption` de la configuration ne partent pas', async () => {
    const { origin, work } = repo()
    git(work, 'config', 'push.pushOption', 'merge_request.remove_source_branch')
    // Un distant nu refuse toute option de poussée : la poussée passe parce qu'aucune ne part.
    const push = new FolderPush(runCommand, { env: ENV })
    expect(await push.publish(work, { remote: 'origin', branch: 'bobine/x' })).toMatchObject({
      ok: true
    })
    expect(refs(origin)['refs/heads/bobine/x']).toBe(git(work, 'rev-parse', 'HEAD'))
  })
})
