import { describe, expect, it } from 'vitest'
import {
  MAIN_BRANCHES,
  publishCommand,
  safePushRefspecs,
  pushAction,
  pushRefusal,
  shellWord,
  type PushState
} from './git-push'

const state = (over: Partial<PushState>): PushState => ({
  branch: 'main',
  ahead: 0,
  behind: 0,
  remotes: ['origin'],
  ...over
})

describe('pushAction (fiche 312, D7, D8)', () => {
  it('« Pousser » seulement avec une branche suivie et des commits en avance', () => {
    expect(pushAction(state({ upstream: 'origin/main', ahead: 2, behind: 1 }))).toEqual({
      kind: 'push',
      upstream: 'origin/main',
      ahead: 2,
      behind: 1
    })
    expect(pushAction(state({ upstream: 'origin/main', ahead: 0 })).kind).toBe('none')
  })

  it('« Publier » sans branche suivie et avec un seul distant ; la référence distante dit « Suivre »', () => {
    expect(pushAction(state({ branch: 'recherche' }))).toEqual({
      kind: 'publish',
      remote: 'origin',
      branch: 'recherche',
      existing: false,
      confirm: false
    })
    expect(pushAction(state({ branch: 'recherche', remoteBranch: true }))).toMatchObject({
      existing: true
    })
  })

  it('main, master, develop : confirmation', () => {
    for (const branch of MAIN_BRANCHES) {
      expect(pushAction(state({ branch }))).toMatchObject({ kind: 'publish', confirm: true })
    }
    expect(pushAction(state({ branch: 'mainline' }))).toMatchObject({ confirm: false })
  })

  it('plusieurs distants : la commande à copier, jamais de choix ; aucun : rien', () => {
    expect(pushAction(state({ branch: 'x', remotes: ['origin', 'upstream'] }))).toEqual({
      kind: 'manual',
      reason: 'remotes',
      commands: ['git push -u -- origin x:x', 'git push -u -- upstream x:x']
    })
    expect(pushAction(state({ remotes: [] })).kind).toBe('none')
  })

  it('HEAD détachée, ou rien de connu : rien', () => {
    expect(pushAction({ ahead: 3, behind: 0, remotes: ['origin'] }).kind).toBe('none')
    expect(pushAction(null).kind).toBe('none')
    expect(pushAction(undefined).kind).toBe('none')
  })

  it('la commande montrée, citée pour le shell (revue B, 6)', () => {
    expect(publishCommand('origin', 'recherche')).toBe('git push -u -- origin recherche:recherche')
    expect(publishCommand('origin', 'feat/x-1.2')).toBe(
      'git push -u -- origin feat/x-1.2:feat/x-1.2'
    )
    expect(publishCommand('origin', 'feat;touch$(echo)x|sh')).toBe(
      "git push -u -- origin 'feat;touch$(echo)x|sh:feat;touch$(echo)x|sh'"
    )
    expect(shellWord("a'b")).toBe("'a'\\''b'")
  })

  it('poussée redirigée par la configuration : la commande écrite par le main, jamais de bouton', () => {
    const configPush = { command: 'git push origin HEAD:refs/for/main' }
    expect(
      pushAction(state({ upstream: 'origin/main', ahead: 1, redirected: true, configPush }))
    ).toEqual({ kind: 'manual', reason: 'config', commands: [configPush.command] })
    // Sans branche suivie (seconde revue B, R1).
    expect(pushAction(state({ branch: 'x', redirected: true, configPush }))).toEqual({
      kind: 'manual',
      reason: 'configPublish',
      commands: [configPush.command]
    })
    // Configuration qui forcerait : pas suivie (revue adversariale de la 316).
    const unsafe = {
      command: 'git push -u origin refs/heads/x:refs/heads/x',
      unsafe: true as const
    }
    expect(pushAction(state({ branch: 'x', redirected: true, configPush: unsafe }))).toEqual({
      kind: 'manual',
      reason: 'configUnsafe',
      commands: [unsafe.command]
    })
    // Rien de lu : jamais `git push` nu.
    expect(pushAction(state({ branch: 'x', redirected: true }))).toEqual({
      kind: 'manual',
      reason: 'configUnsafe',
      commands: []
    })
  })

  it('`remote.<r>.push` repris seulement s’il est sûr (revue adversariale de la 316)', () => {
    expect(safePushRefspecs(['HEAD:refs/for/main'], 'x')).toEqual(['HEAD:refs/for/main'])
    expect(
      safePushRefspecs(['refs/heads/x:refs/heads/x', 'HEAD:refs/for/main%topic=t'], 'x')
    ).toEqual(['refs/heads/x:refs/heads/x', 'HEAD:refs/for/main%topic=t'])
    for (const hostile of [
      '+refs/heads/x:refs/heads/main',
      '+HEAD:refs/for/main',
      'refs/heads/x:refs/heads/main',
      'refs/heads/autre:refs/for/main',
      'refs/heads/*:refs/heads/*',
      'HEAD',
      'HEAD:refs/for/',
      ':refs/heads/main',
      'refs/heads/x:refs/heads/x:y'
    ]) {
      expect(safePushRefspecs([hostile], 'x'), hostile).toBeUndefined()
      expect(safePushRefspecs(['HEAD:refs/for/main', hostile], 'x'), hostile).toBeUndefined()
    }
    expect(safePushRefspecs([], 'x')).toBeUndefined()
  })
})

describe('pushRefusal (fiche 312, D7)', () => {
  it('distant en avance', () => {
    expect(
      pushRefusal(
        'To github.com:exemple/carnet.git\n!\trefs/heads/main:refs/heads/main\t[rejected] (fetch first)\nDone'
      )
    ).toBe('behind')
    expect(pushRefusal('!\trefs/heads/a:refs/heads/a\t[rejected] (non-fast-forward)')).toBe(
      'behind'
    )
  })

  it('branche protégée, règle du serveur', () => {
    expect(
      pushRefusal(
        'remote: error: GH006: Protected branch update failed for refs/heads/main.\nTo github.com:x/y.git\n!\trefs/heads/main:refs/heads/main\t[remote rejected] (protected branch hook declined)'
      )
    ).toBe('remote')
    expect(
      pushRefusal(
        'remote: error: GH013: Repository rule violations found for refs/heads/recherche.\n!\trefs/heads/recherche:refs/heads/recherche\t[remote rejected] (push declined due to repository rule violations)'
      )
    ).toBe('remote')
  })

  it('authentification, clé SSH', () => {
    expect(
      pushRefusal(
        "fatal: could not read Username for 'https://github.com': terminal prompts disabled"
      )
    ).toBe('auth')
    expect(pushRefusal('remote: HTTP Basic: Access denied\nfatal: Authentication failed')).toBe(
      'auth'
    )
    expect(
      pushRefusal(
        'git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.'
      )
    ).toBe('ssh')
    expect(pushRefusal('Host key verification failed.')).toBe('ssh')
  })

  it('réseau, délai, crochet pre-push, le reste', () => {
    expect(pushRefusal("fatal: unable to access 'https://x/': Could not resolve host: x")).toBe(
      'network'
    )
    expect(pushRefusal('', true)).toBe('timeout')
    expect(
      pushRefusal(
        " FAIL  src/calc.test.js\nerror: failed to push some refs to 'github.com:x/y.git'"
      )
    ).toBe('hook')
    expect(pushRefusal('fatal: something else')).toBe('other')
    // Refus local de git, jamais pris pour un crochet (revue B, 13).
    expect(
      pushRefusal("error: src refspec x does not match any\nerror: failed to push some refs to 'o'")
    ).toBe('local')
  })
})
