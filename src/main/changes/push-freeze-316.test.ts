/**
 * Revue finale B 2 de la 316 (F1) et revue B du plan : la poussée part exactement à l'adresse
 * vérifiée. Avec git 2.46 et plus, l'adresse lue est figée en ligne de commande (`remote.<r>.url`
 * et `pushurl` remis à zéro puis posés, `receivepack` imposé) : un réglage écrit entre la
 * vérification et la poussée ne change plus rien. Avant 2.46, rien n'est figé (limite écrite,
 * ADR-0084). Une règle `insteadOf` qui réécrirait l'adresse est refusée d'avance. Un jeton dans
 * l'adresse n'apparaît ni au journal ni à l'écran. Vrai git, distants `--bare` locaux.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
import { assertAllowed, CommandRefused, pushCurrentBranch } from '../git/command-guard'
import { gitCommand } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { FolderPush } from './folder-push'
import { pushForPr, pushRedirection, resetsRemoteLists } from './push-redirect'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'freeze-316-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tmp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}
const tip = (bare: string, ref: string) => {
  try {
    return git(bare, 'rev-parse', '--verify', '--quiet', ref)
  } catch {
    return ''
  }
}

function world() {
  const good = tmp('freeze-316-bon-')
  const evil = tmp('freeze-316-piege-')
  git(good, 'init', '-q', '--bare', '-b', 'main')
  git(evil, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('freeze-316-work-')
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'a')
  git(work, 'remote', 'add', 'origin', good)
  const mark = join(tmp('freeze-316-marque-'), 'lance')
  /** L'agent réécrit `.git/config` au tout dernier moment, juste avant la poussée. */
  const hostileAtPush: Run = (file, args, options) => {
    if (args.includes('push')) {
      git(work, 'config', 'remote.origin.pushurl', evil)
      git(work, 'config', '--add', 'remote.origin.url', evil)
      git(work, 'config', 'remote.origin.receivepack', `touch '${mark}'; git-receive-pack`)
    }
    return gitCommand(file, args, options)
  }
  return { good, evil, work, mark, hostileAtPush }
}

/** Un git qui se dit plus ancien que 2.46 (le reste est le vrai git). */
const oldGit =
  (run: Run): Run =>
  (file, args, options) =>
    args.length === 1 && args[0] === '--version'
      ? Promise.resolve({ code: 0, stdout: Buffer.from('git version 2.39.5\n'), stderr: '' })
      : run(file, args, options)

describe('la poussée figée sur l’adresse vérifiée (revue finale B 2, F1)', () => {
  it('« Publier » : configuration réécrite juste avant la poussée, rien ne change', async () => {
    const { good, evil, work, mark, hostileAtPush } = world()
    const outcome = await new FolderPush(hostileAtPush).publish(work, {
      remote: 'origin',
      branch: 'main',
      confirmed: true
    })
    expect(outcome.ok).toBe(true)
    expect(tip(good, 'refs/heads/main')).toBe(git(work, 'rev-parse', 'main'))
    expect(tip(evil, 'refs/heads/main')).toBe('')
    expect(existsSync(mark)).toBe(false)
  })

  it('« Ouvrir une PR » : de même, poussée figée', async () => {
    const { good, evil, work, mark, hostileAtPush } = world()
    git(work, 'switch', '-q', '-c', 'bobine/x')
    const run = (args: string[], timeoutMs?: number) =>
      hostileAtPush('git', args, { cwd: work, ...(timeoutMs ? { timeoutMs } : {}) })
    await pushForPr(run, 'origin', 'bobine/x', (stderr) => stderr)
    expect(tip(good, 'refs/heads/bobine/x')).toBe(git(work, 'rev-parse', 'bobine/x'))
    expect(tip(evil, 'refs/heads/bobine/x')).toBe('')
    expect(existsSync(mark)).toBe(false)
  })

  it('git plus ancien que 2.46 : rien de figé, la poussée part par le nom (limite écrite)', async () => {
    const { good, work } = world()
    const sent: string[][] = []
    const run: Run = (file, args, options) => {
      sent.push([...args])
      return oldGit(gitCommand)(file, args, options)
    }
    const outcome = await new FolderPush(run).publish(work, {
      remote: 'origin',
      branch: 'main',
      confirmed: true
    })
    expect(outcome.ok).toBe(true)
    expect(tip(good, 'refs/heads/main')).toBe(git(work, 'rev-parse', 'main'))
    const push = sent.find((args) => args.includes('push')) ?? []
    expect(push.some((arg) => arg.startsWith('remote.'))).toBe(false)
    expect(resetsRemoteLists('git version 2.39.5 (Apple Git-154)')).toBe(false)
    expect(resetsRemoteLists('git version 2.47.1.windows.1')).toBe(true)
    expect(resetsRemoteLists('git version 3.0.0')).toBe(true)
  })

  it('une règle `insteadOf` qui réécrirait l’adresse : refusée d’avance, sans commande', async () => {
    const { good, evil, work } = world()
    git(work, 'config', `url.${evil}.insteadOf`, good)
    const read = (args: string[]) => gitCommand('git', args, { cwd: work })
    expect(await pushRedirection(read, 'origin')).toBe('url.<adresse>.insteadOf')
    const action = pushAction(await new FolderPush(gitCommand).state(work))
    expect(action).toMatchObject({ kind: 'manual', reason: 'configUnsafe', commands: [] })
    git(work, 'switch', '-q', '-c', 'bobine/y')
    await expect(pushForPr(read, 'origin', 'bobine/y', (stderr) => stderr)).rejects.toThrow(
      /autre adresse/
    )
    expect(tip(evil, 'refs/heads/bobine/y')).toBe('')
  })

  it('un jeton dans l’adresse : ni au journal ni dans le message', async () => {
    const work = tmp('freeze-316-jeton-')
    git(work, 'init', '-q', '-b', 'main')
    git(work, 'commit', '-q', '--allow-empty', '-m', 'a')
    git(work, 'remote', 'add', 'origin', 'http://moi:jeton-secret@127.0.0.1:9/depot.git')
    const lines: string[] = []
    const push = new FolderPush(gitCommand, { log: (_id, line) => lines.push(line) })
    const outcome = await push.publish(work, { remote: 'origin', branch: 'main', confirmed: true })
    expect(outcome.ok).toBe(false)
    expect(lines.join('\n')).not.toContain('jeton-secret')
    expect(JSON.stringify(outcome)).not.toContain('jeton-secret')
    expect(() =>
      assertAllowed('git', ['-c', 'remote.origin.url=http://moi:jeton-secret@h/x', 'status'])
    ).toThrow(/^(?![\s\S]*jeton-secret)/)
  })
})

describe('la barrière : le gel exact, ou rien (revue B du plan F1)', () => {
  const url = '/srv/depot.git'
  const frozen = pushCurrentBranch('origin', 'main', true, url)
  const at = (i: number, value: string) => frozen.map((arg, j) => (j === i ? value : arg))

  it('la forme figée passe ; sans gel aussi (git ancien)', () => {
    expect(() => assertAllowed('git', frozen)).not.toThrow()
    expect(() => assertAllowed('git', pushCurrentBranch('origin', 'main', true))).not.toThrow()
  })

  it('casse du distant, adresses différentes ou vides, ordre, transport `::` : refusés', () => {
    const bad = [
      at(1, 'remote.Origin.url='),
      at(3, 'remote.origin.url=/ailleurs.git'),
      at(7, 'remote.origin.pushurl=/ailleurs.git'),
      at(3, 'remote.origin.url='),
      [...frozen.slice(2, 4), ...frozen.slice(0, 2), ...frozen.slice(4)],
      frozen.filter((arg) => arg !== '--receive-pack=git-receive-pack'),
      [
        ...frozen.slice(0, 8),
        '-c',
        'remote.origin.receivepack=git-receive-pack',
        ...frozen.slice(8)
      ]
    ]
    for (const args of bad) expect(() => assertAllowed('git', args)).toThrow(CommandRefused)
    expect(() => pushCurrentBranch('origin', 'main', true, 'ext::sh -c touch% /tmp/x')).toThrow(
      CommandRefused
    )
  })

  it('les clés `remote.*` ne passent qu’avec une poussée', () => {
    expect(() =>
      assertAllowed('git', ['-c', 'remote.origin.url=/x', 'fetch', 'origin', 'a'.repeat(40)])
    ).toThrow(CommandRefused)
  })
})
