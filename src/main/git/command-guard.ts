/**
 * Barrière à l'exécution (fiche 316, ADR-0083 et ADR-0084, revue A D7) : avant que l'app lance
 * `git`, `gh` ou `glab`, la commande est vérifiée. Rien ne peut supprimer, forcer ou réécrire une
 * référence d'un dépôt distant, quelle que soit la façon dont la commande a été construite.
 * - git : `push` seulement sous la forme `push -u <distant> <branche de Bobine>` (`pushBranch`),
 *   jamais `send-pack`, jamais d'alias passé par `-c alias.*` ;
 * - gh, glab : une liste blanche de sous-commandes et d'options ; `api` en lecture seule (GET).
 * Une commande refusée lève `CommandRefused` sans rien lancer.
 */
import { basename } from 'node:path'
import type { Run } from '../simulator/run'

export class CommandRefused extends Error {}

/** Branches que Bobine pousse : celles qu'elle crée (`bobine/…`, `bob/…` d'avant la fiche 096). */
const OWN_BRANCH = /^(bobine|bob)\/[A-Za-z0-9._/-]+$/
/** Nom d'un dépôt distant : jamais une option, une URL forcée ou un chemin `.`. */
const REMOTE = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/

/** La seule poussée que l'app lance : la branche de Bobine, avec suivi, sans force. */
export function pushBranch(remote: string, branch: string): string[] {
  const args = ['push', '-u', remote, branch]
  assertGit(args)
  return args
}

/** Options globales de git qui prennent une valeur (`git -C dir`, `git -c clé=valeur`). */
const VALUED = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path'])

function assertGit(args: readonly string[]): void {
  let i = 0
  for (; i < args.length; i++) {
    const arg = args[i] ?? ''
    if (arg === '-c' || arg.startsWith('-c')) {
      const value = arg === '-c' ? (args[i + 1] ?? '') : arg.slice(2)
      if (/^\s*alias\./i.test(value)) refuse('git -c alias.*')
    }
    if (arg.startsWith('--config-env')) refuse('git --config-env')
    if (VALUED.has(arg)) {
      i++
      continue
    }
    if (!arg.startsWith('-')) break
  }
  const command = args[i] ?? ''
  const rest = args.slice(i + 1)
  if (command === 'send-pack' || command === 'http-push' || command === 'receive-pack') {
    refuse(`git ${command}`)
  }
  if (command === 'push') {
    const [flag, remote = '', branch = '', ...more] = rest
    if (flag !== '-u' || more.length > 0 || !REMOTE.test(remote) || !OWN_BRANCH.test(branch)) {
      refuse(`git push ${rest.join(' ')}`)
    }
    if (branch.includes('..') || branch.includes(':') || branch.includes('+')) {
      refuse(`git push ${rest.join(' ')}`)
    }
  }
  if (command === 'remote' && ['remove', 'rm', 'prune', 'set-url'].includes(rest[0] ?? '')) {
    refuse(`git remote ${rest[0]}`)
  }
}

/** Sous-commandes de `gh` que l'app lance, et leurs options interdites. */
const GH: Record<string, { allowed: readonly string[]; forbidden?: RegExp }> = {
  auth: { allowed: ['status'] },
  pr: {
    allowed: ['create', 'view', 'list', 'merge', 'checks'],
    forbidden: /^(-d|--delete-branch|--admin|--auto)(=|$)/
  },
  run: { allowed: ['view', 'list'] },
  repo: { allowed: ['view'] }
}

/** Sous-commandes de `glab` que l'app lance, et leurs options interdites. */
const GLAB: Record<string, { allowed: readonly string[]; forbidden?: RegExp }> = {
  auth: { allowed: ['status'] },
  mr: {
    allowed: ['create', 'list', 'view'],
    forbidden: /^(-d|--remove-source-branch|--squash-before-merge|--auto-merge)(=|$)/
  }
}

function assertForge(tool: 'gh' | 'glab', args: readonly string[]): void {
  const [command = '', sub = '', ...rest] = args
  if (command === 'api') {
    // Lecture seule : aucun champ envoyé, et une méthode, si elle est donnée, GET.
    for (let i = 1; i < args.length; i++) {
      const arg = args[i] ?? ''
      if (/^(-f|-F|--field|--raw-field|--input)(=|$)|^-[fF]./.test(arg))
        refuse(`${tool} api ${arg}`)
      if (arg === '-X' || arg === '--method') {
        if (!/^GET$/i.test(args[i + 1] ?? '')) refuse(`${tool} api ${arg} ${args[i + 1] ?? ''}`)
        i++
      } else if (/^(-X|--method=)/.test(arg) && !/^(-X|--method=)GET$/i.test(arg)) {
        refuse(`${tool} api ${arg}`)
      }
    }
    return
  }
  const table = tool === 'gh' ? GH : GLAB
  const entry = table[command]
  if (!entry || !entry.allowed.includes(sub)) refuse(`${tool} ${command} ${sub}`)
  if (entry.forbidden && rest.some((arg) => entry.forbidden?.test(arg))) {
    refuse(`${tool} ${command} ${sub} ${rest.join(' ')}`)
  }
}

function refuse(what: string): never {
  throw new CommandRefused(
    `Commande refusée par Bobine (rien n'est jamais supprimé ni forcé sur un dépôt distant) : ${what}`
  )
}

/** Vérifie une commande avant de la lancer : git, gh et glab ; les autres passent. */
export function assertAllowed(file: string, args: readonly string[]): void {
  const name = basename(file)
    .toLowerCase()
    .replace(/\.(exe|cmd)$/, '')
  if (name === 'git') assertGit(args)
  else if (name === 'gh') assertForge('gh', args)
  else if (name === 'glab') assertForge('glab', args)
}

/** Le lanceur gardé : une commande refusée ne part jamais. */
export function guarded(run: Run): Run {
  return (file, args, options) => {
    assertAllowed(file, args)
    return run(file, args, options)
  }
}
