/**
 * « Pousser » et « Publier la branche » depuis la vue Git d'une conversation ordinaire (fiche 312,
 * ADR-0081). Le cas simple, et rien d'autre : `git push` vers la branche suivie, ou `git push -u`
 * vers le seul dépôt distant. Jamais de forçage, de `pull`, de `fetch`, de `--no-verify`, ni
 * d'identifiants saisis (`GIT_TERMINAL_PROMPT=0`) ; sortie en anglais (`LANGUAGE=C`) pour en lire le
 * genre de refus, montrée en entier, secrets masqués. Dans la file git du dépôt, après le reste.
 */
import { t } from 'i18next'
import {
  MAIN_BRANCHES,
  pushAction,
  pushRefusal,
  safePushRefspecs,
  shellWord,
  type PushOutcome,
  type PushState
} from '@shared/git-push'
import type { Run, RunResult } from '../simulator/run'
import { redact as redactLog } from '../log-redact'
import { redact as redactUrl } from './git-errors'
import { nativeGitPath } from '../git/git-platform'
import { pushCurrentBranch } from '../git/command-guard'
import { frozenUrl, pushRedirection } from './push-redirect'

/** Délai d'une poussée (réseau, crochet `pre-push`). */
export const PUSH_TIMEOUT_MS = 180_000

export interface FolderPushOptions {
  git?: string
  /** File git du dépôt de `cwd` (`WorktreeCycle.inRepoQueue`) : une action à la fois. */
  queue?: <T>(cwd: string, action: () => Promise<T>) => Promise<T>
  /** Une ligne du journal des commandes (`agents.log`). */
  log?: (conversationId: string | undefined, line: string) => void
  /** Environnement de base (essais) ; `process.env` sinon. */
  env?: NodeJS.ProcessEnv
}

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** Ce qui part à l'écran : identifiants d'URL, jetons et secrets connus masqués. */
const shown = (output: string) => redactLog(redactUrl(output))

export class FolderPush {
  private readonly run: Run
  private readonly git: string
  private readonly options: FolderPushOptions

  constructor(run: Run, options: FolderPushOptions = {}) {
    this.run = run
    this.git = options.git ?? 'git'
    this.options = options
  }

  private exec(cwd: string, args: string[], timeoutMs = 10_000): Promise<RunResult> {
    return this.run(this.git, args, { cwd, timeoutMs })
  }

  /**
   * Ce que la vue sait de la branche, sans réseau : branche, branche suivie et son distant, avance
   * et retard au dernier fetch, dépôts distants, et la référence distante du même nom.
   */
  async state(cwd: string): Promise<PushState | null> {
    // Le nom complet (revue finale B, R4) : `--short` rend `heads/x` quand une étiquette `x` existe.
    const head = await this.exec(cwd, ['symbolic-ref', '--quiet', 'HEAD'])
    const remotes = await this.exec(cwd, ['remote'])
    const list = remotes.code === 0 ? text(remotes.stdout).split('\n').filter(Boolean) : []
    const full = text(head.stdout)
    if (head.code !== 0 || !full.startsWith('refs/heads/')) {
      return { ahead: 0, behind: 0, remotes: list }
    }
    const branch = full.slice('refs/heads/'.length)
    const up = await this.exec(cwd, [
      'rev-parse',
      '--abbrev-ref',
      '--symbolic-full-name',
      '@{upstream}'
    ])
    const upstream = up.code === 0 ? text(up.stdout) : ''
    if (upstream) {
      const counts = await this.exec(cwd, [
        'rev-list',
        '--left-right',
        '--count',
        '@{upstream}...HEAD'
      ])
      const [behind = 0, ahead = 0] =
        counts.code === 0 ? text(counts.stdout).split(/\s+/).map(Number) : []
      const remote = await this.exec(cwd, ['config', '--get', `branch.${branch}.remote`])
      const upstreamRemote = remote.code === 0 ? text(remote.stdout) : ''
      const merge = await this.exec(cwd, ['config', '--get', `branch.${branch}.merge`])
      const redirected =
        !upstreamRemote ||
        !list.includes(upstreamRemote) ||
        // Une branche suivie d'un autre nom (`fix` qui suit `origin/main`, revue A, A1) : jamais.
        text(merge.stdout) !== `refs/heads/${branch}` ||
        (await this.pushConfigured(cwd, branch, upstreamRemote)) ||
        (await this.pushTarget(cwd)) !== upstream
      return {
        branch,
        upstream,
        ...(upstreamRemote ? { upstreamRemote } : {}),
        ahead: Number.isFinite(ahead) ? ahead : 0,
        behind: Number.isFinite(behind) ? behind : 0,
        remotes: list,
        ...(redirected
          ? {
              redirected: true as const,
              configPush: await this.configPush(cwd, branch, upstreamRemote, list, false)
            }
          : {})
      }
    }
    const state: PushState = { branch, ahead: 0, behind: 0, remotes: list }
    const [only] = list
    if (only && list.length === 1 && (await this.pushConfigured(cwd, branch, only))) {
      state.redirected = true
      state.configPush = await this.configPush(cwd, branch, only, list, true)
    }
    if (only && list.length === 1) {
      const ref = await this.exec(cwd, [
        'rev-parse',
        '--verify',
        '--quiet',
        `refs/remotes/${only}/${branch}`
      ])
      state.remoteBranch = ref.code === 0
    }
    return state
  }

  /**
   * La configuration redirige-t-elle la poussée (revue B, 1) : `branch.<b>.pushRemote` ou
   * `remote.pushDefault` vers un autre distant que `remote` (le même ne redirige rien, seconde
   * revue B, R2), `remote.<r>.push` présent, ou une adresse de poussée autre que celle du distant
   * (`pushurl`, `pushInsteadOf`, revue v5, R2) ? Dans le doute (lecture en erreur), oui.
   */
  private async pushConfigured(cwd: string, branch: string, remote: string): Promise<boolean> {
    for (const key of [`branch.${branch}.pushRemote`, 'remote.pushDefault']) {
      const found = await this.exec(cwd, ['config', '--get-all', key])
      // 1 : clé absente ; tout autre code compte comme une redirection.
      if (found.code === 1) continue
      if (
        found.code !== 0 ||
        text(found.stdout)
          .split('\n')
          .some((r) => r !== remote)
      )
        return true
    }
    // `pushurl` ou `pushInsteadOf` : la poussée part vers un autre dépôt que celui que la vue nomme
    // (revue v5, R2) ; `receivepack` : elle lancerait un programme du dépôt (revue finale B).
    if (await pushRedirection((args) => this.exec(cwd, args), remote)) return true
    return (await this.exec(cwd, ['config', '--get-all', `remote.${remote}.push`])).code !== 1
  }

  /**
   * La commande à copier d'une poussée que la configuration règle (revue adversariale de la 316) :
   * le distant qu'elle désigne (`pushRemote`, `remote.pushDefault`, sinon `home`), et ses
   * `remote.<r>.push` repris s'ils sont sûrs (`safePushRefspecs` : Gerrit), sinon la branche sous
   * son nom ; toujours écrite en entier, jamais `git push` nu, qui suivrait un `+` écrit par un
   * agent. Configuration douteuse : `unsafe`, et la branche seule vers `home`.
   */
  private async configPush(
    cwd: string,
    branch: string,
    home: string,
    remotes: string[],
    publish: boolean
  ): Promise<NonNullable<PushState['configPush']>> {
    const own = `refs/heads/${branch}`
    const plain = (remote: string) =>
      [
        'git push',
        ...(publish ? ['-u'] : []),
        '--',
        shellWord(remote),
        shellWord(`${own}:${own}`)
      ].join(' ')
    const first = async (key: string) => {
      const found = await this.exec(cwd, ['config', '--get-all', key])
      return found.code === 0 ? text(found.stdout).split('\n')[0] : undefined
    }
    const fallback = remotes.includes(home) ? home : undefined
    // `key` : la clé en cause, nommée à l'utilisateur (sixième revue, H2).
    const unsafe = (key: string) => ({
      command: fallback ? plain(fallback) : '',
      unsafe: true as const,
      key
    })
    const pushRemote = `branch.${branch}.pushRemote`
    const named = (await first(pushRemote)) ?? (await first('remote.pushDefault'))
    const target = named ?? home
    if (!remotes.includes(target)) {
      return unsafe((await first(pushRemote)) !== undefined ? pushRemote : 'remote.pushDefault')
    }
    // Un programme lancé à chaque poussée (revue finale B) : la clé est nommée, la branche seule
    // à copier. Une autre adresse (`pushurl`) reste une redirection ordinaire.
    for (const program of [`remote.${target}.receivepack`, `remote.${target}.vcs`]) {
      if ((await this.exec(cwd, ['config', '--get-all', program])).code !== 1)
        return unsafe(program)
    }
    // Recette 1.4 (3) : une autre adresse de poussée (`pushurl`, `pushInsteadOf`) — toute commande
    // `git push` la suivrait encore : la clé est nommée, aucune commande proposée.
    const elsewhere = await pushRedirection((args) => this.exec(cwd, args), target)
    if (elsewhere) return { command: '', unsafe: true as const, key: elsewhere }
    const pushKey = `remote.${target}.push`
    const found = await this.exec(cwd, ['config', '--get-all', pushKey])
    if (found.code === 1) return { command: plain(target) }
    if (found.code !== 0) return unsafe(pushKey)
    const refspecs = safePushRefspecs(text(found.stdout).split('\n').filter(Boolean), branch)
    if (!refspecs) return unsafe(pushKey)
    return {
      command: ['git push', '--', shellWord(target), ...refspecs.map(shellWord)].join(' ')
    }
  }

  /** Où `git push` pousserait (`@{push}`) ; rien s'il ne sait pas le dire. */
  private async pushTarget(cwd: string): Promise<string> {
    const args = ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{push}']
    const found = await this.exec(cwd, args)
    return found.code === 0 ? text(found.stdout) : ''
  }

  /** Racine du dépôt de `cwd` (là où un tour compte, E1) ; `undefined` hors d'un dépôt. */
  async top(cwd: string): Promise<string | undefined> {
    const found = await this.exec(cwd, ['rev-parse', '--show-toplevel'])
    return found.code === 0 ? nativeGitPath(text(found.stdout)) || undefined : undefined
  }

  /** Ce que lance une poussée : jamais d'invite, sortie en anglais, rien d'autre de changé. */
  private pushEnv(): NodeJS.ProcessEnv {
    return {
      ...(this.options.env ?? process.env),
      LANGUAGE: 'C',
      LC_ALL: 'C',
      GIT_TERMINAL_PROMPT: '0'
    }
  }

  private queued<T>(cwd: string, action: () => Promise<T>): Promise<T> {
    return this.options.queue ? this.options.queue(cwd, action) : action()
  }

  private async pushRun(cwd: string, push: string[], id?: string): Promise<RunResult> {
    // `push` vient de `pushCurrentBranch` : les `push.pushOption` de la configuration y sont déjà
    // vidés (revue v5, R3 ; revue finale B, R1), exigé par la barrière.
    const args = push
    const result = await this.run(this.git, args, {
      cwd,
      timeoutMs: PUSH_TIMEOUT_MS,
      env: this.pushEnv()
    })
    // L'adresse figée peut porter un jeton (`https://user:jeton@…`) : masqué au journal.
    this.options.log?.(id, shown(`git ${args.join(' ')} (${cwd}) → ${result.code}`))
    return result
  }

  private outcome(result: RunResult, upstream: string, published: boolean): PushOutcome {
    if (result.code === 0 && !result.timedOut) return { ok: true, upstream, published }
    const output = shown([text(result.stdout), result.stderr.trim()].filter(Boolean).join('\n'))
    return { ok: false, refusal: pushRefusal(output, result.timedOut === true), output }
  }

  private changed(detail: string): PushOutcome {
    return { ok: false, refusal: 'changed', output: '', detail }
  }

  /**
   * « Pousser » : la branche extraite vers sa branche suivie, revérifiée au moment même (toujours
   * suivie, des commits en avance). `refs/heads/<b>:refs/heads/<b>` : exactement la branche suivie, quel
   * que soit `push.default`.
   */
  push(cwd: string, id?: string, check?: () => void): Promise<PushOutcome> {
    return this.queued(cwd, async () => {
      check?.()
      const state = await this.state(cwd)
      const action = pushAction(state)
      // Jamais un distant hors de `git remote` (`.` ferait avancer une branche locale).
      if (
        action.kind !== 'push' ||
        !state?.branch ||
        !state.upstreamRemote ||
        !state.remotes.includes(state.upstreamRemote)
      ) {
        // A1/A2 (seconde revue A) : une vue périmée a montré « Pousser » là où il faut la commande
        // à la main ; le refus le dit au lieu de « plus rien à pousser ».
        return this.changed(
          t(state?.redirected ? 'changes.push.error.redirected' : 'changes.push.error.nothing')
        )
      }
      // La destination vérifiée par `state` (branche suivie du même nom), écrite telle quelle et
      // sans `+` : rien n'est relu de la configuration après la vérification (revue de la 316).
      // Fiche 316 : la barrière construit la poussée, refspec explicite sans `+`.
      // Revue finale B 2 (F1) : l'adresse vérifiée, figée pour la poussée (git 2.46 et plus).
      const url = await frozenUrl((a) => this.exec(cwd, a), state.upstreamRemote)
      const args = pushCurrentBranch(state.upstreamRemote, state.branch, false, url)
      return this.outcome(await this.pushRun(cwd, args, id), action.upstream, false)
    })
  }

  /**
   * « Publier la branche » : `git push -u <distant> <branche>`, revérifié au moment même (pas de
   * branche suivie, un seul distant, le même que celui que la vue a montré). Une branche principale
   * n'est publiée qu'avec `confirmed` (S2).
   */
  publish(
    cwd: string,
    request: { remote: string; branch: string; confirmed?: boolean },
    id?: string,
    check?: () => void
  ): Promise<PushOutcome> {
    return this.queued(cwd, async () => {
      check?.()
      const action = pushAction(await this.state(cwd))
      if (
        action.kind !== 'publish' ||
        action.remote !== request.remote ||
        action.branch !== request.branch
      ) {
        return this.changed(t('changes.push.error.changed'))
      }
      if (MAIN_BRANCHES.includes(action.branch) && request.confirmed !== true) {
        return this.changed(t('changes.push.error.confirm', { branch: action.branch }))
      }
      // Source et destination écrites (revue adversariale de la 316) : sans `:`, git prendrait la
      // destination et le `+` dans `remote.<r>.push`, qu'un agent peut écrire.
      const url = await frozenUrl((a) => this.exec(cwd, a), action.remote)
      const args = pushCurrentBranch(action.remote, action.branch, true, url)
      return this.outcome(
        await this.pushRun(cwd, args, id),
        `${action.remote}/${action.branch}`,
        true
      )
    })
  }
}
