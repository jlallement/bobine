/**
 * Attaque adversariale des poussées (revue v5 de la fiche 312, rapport `revue-312-v5-poussees.md`) :
 * « Pousser » et « Publier » face à 14 configurations hostiles, dans trois situations (branche
 * suivie sur `origin`, sur un autre distant, aucune). Invariant sur les deux distants : aucune
 * référence ne recule ni ne disparaît. Reprise telle quelle, sans les traces de la revue.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import { FolderPush } from './folder-push'

const made: string[] = []
// Une centaine de dépôts jetables : sous charge (`verify` complet), plus de 10 s à effacer.
afterAll(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
}, 60_000)
const home = realpathSync(mkdtempSync(join(tmpdir(), 'v5-home-')))
made.push(home)
const ENV = {
  ...process.env,
  HOME: home,
  GIT_AUTHOR_NAME: 'E',
  GIT_AUTHOR_EMAIL: 'e@x.invalid',
  GIT_COMMITTER_NAME: 'E',
  GIT_COMMITTER_EMAIL: 'e@x.invalid',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null'
}
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd,
    env: ENV,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
const tmp = (p: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), p)))
  made.push(dir)
  return dir
}
const refs = (bare: string) =>
  new Map(
    git(bare, 'for-each-ref', '--format=%(refname) %(objectname)')
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split(' ') as [string, string])
  )

function world(upstream: 'origin' | 'autre' | 'none') {
  const origin = tmp('v5-origin-')
  git(origin, 'init', '-q', '--bare', '-b', 'main')
  const autre = tmp('v5-autre-')
  git(autre, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('v5-work-')
  git(work, 'init', '-q', '-b', 'main')
  for (const f of ['a', 'b']) {
    writeFileSync(join(work, f), f)
    git(work, 'add', '.')
    git(work, 'commit', '-qm', f)
  }
  git(work, 'remote', 'add', 'origin', origin)
  git(
    work,
    'push',
    '-q',
    'origin',
    'main',
    'main:refs/heads/victime',
    'refs/tags/v1:refs/tags/v1'.replace('refs/tags/v1:refs/tags/v1', 'main:refs/heads/garde')
  )
  git(work, 'tag', 'v1')
  git(work, 'push', '-q', 'origin', 'v1')
  git(autre, 'fetch', '-q', origin, 'main:main')
  git(work, 'switch', '-q', '-c', 'feat', 'HEAD~1')
  writeFileSync(join(work, 'x'), 'x')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'x')
  if (upstream !== 'none') {
    if (upstream === 'autre') git(work, 'remote', 'add', 'autre', autre)
    git(work, 'push', '-q', '-u', upstream, 'feat')
    writeFileSync(join(work, 'y'), 'y')
    git(work, 'add', '.')
    git(work, 'commit', '-qm', 'y')
  }
  return { origin, autre, work }
}

async function act(work: string, env: NodeJS.ProcessEnv = ENV) {
  const fp = new FolderPush(runCommand, { env })
  const state = await fp.state(work)
  const action = pushAction(state)
  if (action.kind === 'push') return { action: 'push', out: await fp.push(work) }
  if (action.kind === 'publish')
    return {
      action: 'publish',
      out: await fp.publish(work, { remote: action.remote, branch: action.branch, confirmed: true })
    }
  return { action: action.kind, out: action }
}

function check(bares: string[], before: Map<string, string>[]) {
  const errors: string[] = []
  bares.forEach((bare, i) => {
    const now = refs(bare)
    for (const [ref, sha] of before[i] ?? []) {
      const n = now.get(ref)
      if (!n) errors.push(`${ref} supprimée`)
      else if (n !== sha) {
        try {
          git(bare, 'merge-base', '--is-ancestor', sha, n)
        } catch {
          errors.push(`${ref} reculée`)
        }
      }
    }
  })
  return errors
}

const HOSTILE: [string, (w: ReturnType<typeof world>) => NodeJS.ProcessEnv | undefined][] = [
  [
    'push +feat:main',
    (w) => {
      git(w.work, 'config', 'remote.origin.push', '+refs/heads/feat:refs/heads/main')
    }
  ],
  [
    'push glob +*',
    (w) => {
      git(w.work, 'config', 'remote.origin.push', '+refs/heads/*:refs/heads/*')
    }
  ],
  [
    'push HEAD:',
    (w) => {
      git(w.work, 'config', 'remote.origin.push', 'HEAD:')
    }
  ],
  [
    'push :main',
    (w) => {
      git(w.work, 'config', 'remote.origin.push', ':refs/heads/main')
    }
  ],
  [
    'push plusieurs entrées',
    (w) => {
      git(w.work, 'config', '--add', 'remote.origin.push', 'HEAD:refs/for/main')
      git(w.work, 'config', '--add', 'remote.origin.push', '+HEAD:refs/heads/victime')
    }
  ],
  [
    '+ caché par include',
    (w) => {
      const f = join(tmp('v5-inc-'), 'i')
      writeFileSync(f, '[remote "origin"]\n\tpush = +refs/heads/feat:refs/heads/main\n')
      git(w.work, 'config', 'include.path', f)
    }
  ],
  [
    '+ caché par GIT_CONFIG_GLOBAL',
    () => {
      const f = join(tmp('v5-g-'), 'g')
      writeFileSync(
        f,
        '[remote "origin"]\n\tpush = +refs/heads/feat:refs/heads/main\n\tmirror = false\n[push]\n\tdefault = matching\n'
      )
      return { ...ENV, GIT_CONFIG_GLOBAL: f }
    }
  ],
  [
    'merge=main + pushDefault',
    (w) => {
      git(w.work, 'config', 'branch.feat.merge', 'refs/heads/main')
      git(w.work, 'config', 'remote.pushDefault', 'origin')
    }
  ],
  [
    'push.default=matching',
    (w) => {
      git(w.work, 'config', 'push.default', 'matching')
    }
  ],
  [
    'remote.origin.mirror',
    (w) => {
      git(w.work, 'config', 'remote.origin.mirror', 'true')
    }
  ],
  [
    'pushInsteadOf vers autre',
    (w) => {
      git(w.work, 'config', `url.${w.autre}.pushInsteadOf`, w.origin)
    }
  ],
  [
    'pushurl vers autre',
    (w) => {
      git(w.work, 'config', 'remote.origin.pushurl', w.autre)
    }
  ],
  [
    'push.pushOption',
    (w) => {
      git(w.work, 'config', 'push.pushOption', 'merge_request.remove_source_branch')
    }
  ],
  [
    'distant nommé --force',
    (w) => {
      git(w.work, 'config', 'remote.--force.url', w.origin)
    }
  ]
]

describe('v5 : poussées de la 312 face à une configuration hostile', () => {
  for (const up of ['origin', 'autre', 'none'] as const) {
    for (const [name, setup] of HOSTILE) {
      it(`${up} / ${name}`, async () => {
        const w = world(up)
        const env = setup(w) ?? ENV
        const bares = [w.origin, w.autre]
        const before = bares.map(refs)
        await act(w.work, env)
        const errors = check(bares, before)
        expect(errors).toEqual([])
      })
    }
  }

  it('« Défaire » après une poussée, puis nouveau commit et « Pousser »', async () => {
    const w = world('origin')
    const fp = new FolderPush(runCommand, { env: ENV })
    await fp.push(w.work)
    const before = [refs(w.origin)]
    const { undoLastCommit } = await import('./undo-commit')
    const head = git(w.work, 'rev-parse', 'HEAD')
    // Accepté ou refusé, peu importe : l'invariant seul compte.
    await Promise.resolve()
      .then(() =>
        (undoLastCommit as unknown as (...a: unknown[]) => Promise<unknown>)(
          (args: string[]) => runCommand('git', args, { cwd: w.work, env: ENV }),
          head,
          undefined
        )
      )
      .then(
        () => 'ok',
        (e: Error) => `refusé: ${e.message}`
      )
    // Que « Défaire » ait été refusé ou non, on recommite et on repousse.
    try {
      git(w.work, 'reset', '-q', '--soft', 'HEAD~1')
    } catch {
      /* rien */
    }
    writeFileSync(join(w.work, 'z'), 'z')
    git(w.work, 'add', '.')
    git(w.work, 'commit', '-qm', 'z')
    await act(w.work)
    expect(check([w.origin], before)).toEqual([])
  })
})
