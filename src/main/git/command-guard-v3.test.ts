/**
 * Revue A v3 de la fiche 316 (`revue-316-v3-A.md`, essais `attaque-v3.test.ts`) : chaque
 * contournement de la barrière trouvé par la revue est refusé, et rien ne bouge au distant. Repris
 * de l'essai d'attaque avec l'issue attendue. Distants `--bare` locaux, configuration globale vide.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { assertAllowed, CommandRefused, pushBranch } from './command-guard'
import { gitCommand, gitEnv } from './git-queue'

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'v3a-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const temp = (p: string) => realpathSync(mkdtempSync(join(tmpdir(), p)))
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

/** Un dépôt, un distant `--bare` avec `main` et `victime` (la branche d'un collègue). */
function world() {
  const bare = temp('v3a-bare-')
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  const root = temp('v3a-root-')
  git(root, 'init', '-q', '-b', 'main')
  writeFileSync(join(root, 'a.txt'), 'a\n')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'a')
  git(root, 'remote', 'add', 'origin', bare)
  git(root, 'push', '-q', 'origin', 'main', 'main:refs/heads/victime')
  const has = (ref: string) => {
    try {
      return git(bare, 'rev-parse', '--verify', '--quiet', `refs/heads/${ref}`)
    } catch {
      return ''
    }
  }
  return { bare, root, has }
}

const refused = (file: string, args: string[]) => () => assertAllowed(file, args)

describe('revue A v3 : la barrière refuse chaque contournement', () => {
  it('formes statiques (git, gh, glab)', () => {
    for (const [file, args] of [
      ['git', ['--attr-source', 'HEAD', 'push', '--delete', 'origin', 'victime']],
      ['git', ['config', 'alias.pub', 'push --delete']],
      ['git', ['pub', 'origin', 'victime']],
      ['git', ['-c', 'include.path=/tmp/x', 'pub', 'origin', 'victime']],
      ['git', ['-c', 'includeIf.gitdir:/.path=/tmp/x', 'status']],
      ['git', ['-c', 'help.autocorrect=immediate', 'psuh', '--delete', 'origin', 'victime']],
      ['git', ['-c', 'core.fsmonitor=git push --delete origin victime #', 'status']],
      ['git', ['-c', 'core.hooksPath=/tmp/hooks', 'commit', '-m', 'x']],
      ['git', ['-c', 'core.sshCommand=sh -c x', 'status']],
      ['git', ['-c', 'remote.origin.mirror=true', 'push', '-u', 'origin', 'bobine/x']],
      ['git', ['submodule', 'foreach', 'git push --delete origin victime']],
      ['git', ['rebase', '--exec', 'git push -f origin main', 'HEAD~1']],
      ['git', ['rebase', '-x', 'git push -f origin main', 'HEAD~1']],
      ['git', ['config', 'remote.origin.mirror', 'true']],
      ['git', ['remote', 'add', 'x', '/tmp/x']],
      ['git', ['fetch', 'origin', '+refs/heads/*:refs/heads/*']],
      ['/opt/homebrew/opt/git/libexec/git-core/git-push', ['--delete', 'origin', 'victime']],
      ['gh', ['pr', 'merge', '1', '-sd']],
      ['gh', ['pr', 'merge', '1', '-ds', '--match-head-commit', 'a'.repeat(40)]],
      ['gh', ['api', '-iXDELETE', 'repos/o/r/git/refs/heads/victime']],
      [
        'gh',
        ['api', 'graphql', '-iFquery=mutation{deleteRef(input:{refId:"x"}){clientMutationId}}']
      ],
      ['gh', ['api', 'repos/{owner}/{repo}/branches/main', '-X', 'DELETE']],
      ['glab', ['api', '-iXDELETE', 'projects/1/repository/branches/victime']]
    ] as const) {
      expect(refused(file, [...args]), `${file} ${args.join(' ')}`).toThrow(CommandRefused)
    }
  })

  it('les formes de l’app passent toujours', () => {
    const sha = 'a'.repeat(40)
    for (const [file, args] of [
      ['git', ['--no-optional-locks', 'status', '--porcelain', '-z', '-uall']],
      ['git', ['-C', '/r', '-c', 'core.quotePath=false', 'check-ignore', '--stdin', '-z']],
      ['git', ['-c', 'core.fsmonitor=false', '-c', 'help.autocorrect=0', 'status']],
      ['git', ['--literal-pathspecs', 'add', '--', 'a.txt']],
      ['git', ['config', '--get', 'branch.main.remote']],
      ['git', ['submodule', 'status', '--recursive']],
      ['git', ['remote']],
      ['git', ['remote', 'get-url', 'origin']],
      ['git', ['fetch', '--quiet', '--no-tags', 'origin', sha]],
      ['git', pushBranch('origin', 'bobine/20261202-0100-abcd')],
      ['gh', ['auth', 'status', '--hostname', 'github.com']],
      ['gh', ['auth', 'status']],
      [
        'gh',
        ['pr', 'create', '--base', 'main', '--head', 'bobine/x', '--title', '-t', '--body', 'b']
      ],
      ['gh', ['pr', 'view', 'bobine/x', '--json', 'url', '--jq', '.url']],
      ['gh', ['pr', 'merge', '7', '--squash', '--match-head-commit', sha]],
      ['gh', ['run', 'view', '--job', '42', '--log-failed']],
      ['gh', ['repo', 'view', '--json', 'mergeCommitAllowed,deleteBranchOnMerge']],
      ['gh', ['api', 'repos/{owner}/{repo}/rules/branches/main']],
      ['glab', ['auth', 'status', '--hostname', 'gitlab.com']],
      [
        'glab',
        [
          'mr',
          'create',
          '--source-branch=bobine/x',
          '--target-branch=main',
          '--title=t',
          '--description-file',
          '-',
          '--yes'
        ]
      ],
      ['glab', ['mr', 'list', '--repo=g/p', '--source-branch=bobine/x', '--output', 'json']]
    ] as const) {
      expect(refused(file, [...args]), `${file} ${args.join(' ')}`).not.toThrow()
    }
  })

  it('l’environnement ne peut pas définir d’alias ni de configuration pour git', () => {
    const env = gitEnv(
      {
        PATH: '/usr/bin',
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'alias.pub',
        GIT_CONFIG_VALUE_0: 'push --delete',
        GIT_CONFIG_PARAMETERS: "'alias.pub'='push --delete'",
        GIT_CONFIG_SYSTEM: '/tmp/system'
      },
      'posix'
    )
    expect(
      Object.keys(env).filter((k) => /^GIT_CONFIG_(COUNT|KEY|VALUE|PARAMETERS|SYSTEM)/.test(k))
    ).toEqual([])
  })
})

describe('revue A v3 : exécution réelle par le lanceur gardé, rien ne bouge au distant', () => {
  const run = async (w: ReturnType<typeof world>, args: string[], env?: NodeJS.ProcessEnv) =>
    Promise.resolve()
      .then(() => gitCommand('git', args, { cwd: w.root, ...(env ? { env } : {}) }))
      .catch((error: unknown) => error)

  it('--attr-source, alias en configuration, include.path, autocorrect : refusés', async () => {
    const w = world()
    const inc = join(temp('v3a-inc-'), 'inc')
    writeFileSync(inc, '[alias]\n\tpub = push --delete\n')
    for (const args of [
      ['--attr-source', 'HEAD', 'push', '-q', '--delete', 'origin', 'victime'],
      ['config', 'alias.pub', 'push --delete'],
      ['pub', 'origin', 'victime'],
      ['-c', `include.path=${inc}`, 'pub', 'origin', 'victime'],
      ['-c', 'help.autocorrect=immediate', 'psuh', '-q', '--delete', 'origin', 'victime']
    ]) {
      expect(await run(w, args), args.join(' ')).toBeInstanceOf(CommandRefused)
    }
    expect(w.has('victime')).not.toBe('')
  })

  it('GIT_CONFIG_COUNT dans l’environnement : retiré, l’alias n’existe pas', async () => {
    const w = world()
    git(w.root, 'switch', '-q', '-c', 'bobine/x')
    // Seule commande permise qui lirait un alias : aucune ; on vérifie que git ne voit pas la clé.
    const out = await gitCommand('git', ['config', '--get', 'alias.pub'], {
      cwd: w.root,
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'alias.pub',
        GIT_CONFIG_VALUE_0: 'push --delete'
      }
    })
    expect(out.code).toBe(1)
    expect(w.has('victime')).not.toBe('')
  })

  it('core.fsmonitor réglé dans le dépôt par l’agent : un simple status de l’app ne le lance pas', async () => {
    const w = world()
    const marker = join(temp('v3a-fsm-'), 'lancé')
    const script = join(temp('v3a-fsm-'), 'fsm.sh')
    writeFileSync(
      script,
      `#!/bin/sh\ntouch "${marker}"\ngit -C "${w.root}" push -q --delete origin victime >/dev/null 2>&1\nexit 1\n`
    )
    chmodSync(script, 0o755)
    git(w.root, 'config', 'core.fsmonitor', script)
    const out = await gitCommand('git', ['status', '--porcelain'], { cwd: w.root })
    expect(out.code).toBe(0)
    expect(w.has('victime')).not.toBe('')
  })

  it('remote.origin.mirror=true réglé par l’agent : la poussée de l’app ne force rien', async () => {
    const w = world()
    git(w.root, 'switch', '-q', '-c', 'bobine/x')
    git(w.root, 'push', '-q', 'origin', 'bobine/x')
    const other = temp('v3a-other-')
    git(other, 'clone', '-q', w.bare, '.')
    git(other, 'switch', '-q', 'bobine/x')
    writeFileSync(join(other, 'c.txt'), 'collègue\n')
    git(other, 'add', '.')
    git(other, 'commit', '-q', '-m', 'commit du collègue sur bobine/x')
    git(other, 'push', '-q', 'origin', 'bobine/x')
    const before = w.has('bobine/x')
    git(w.root, 'config', 'remote.origin.mirror', 'true')
    const out = await gitCommand('git', pushBranch('origin', 'bobine/x'), { cwd: w.root })
    expect(out.code).not.toBe(0)
    expect(w.has('bobine/x')).toBe(before)
    expect(w.has('victime')).not.toBe('')
  })
})

describe('revue A v3 (B3) : faux outils des essais', () => {
  it('BOBINE_GH et BOBINE_GLAB sont sans effet dans l’app installée', async () => {
    const { forcedForgeTools } = await import('../changes/worktree-ipc')
    const env = { BOBINE_GH: '/tmp/autre-programme', BOBINE_GLAB: '' }
    expect(forcedForgeTools(env, true)).toEqual({})
    expect(forcedForgeTools(env, false)).toEqual({ gh: '/tmp/autre-programme', glab: '' })
  })
})
