/**
 * Fiche 316 : essai d'invariants au hasard (graine fixe). Sur des dépôts jetables (configuration
 * git globale vide, distant `--bare` local), des suites d'opérations tirées au hasard : filles et
 * petites-filles, commits, fichiers non commités, l'agent qui change, renomme ou détache sa branche,
 * qui pousse, fusion, « Nettoyer » (canal IPC réel), suppression, « Défaire », « Repartir » (worktree
 * partagé). Avant et après chaque opération de Bobine :
 *   1. tout commit atteignable avant l'est encore, sauf ceux annoncés « perdus » et confirmés ;
 *   2. aucune référence du distant n'a disparu ni reculé, sans exception (ADR-0083) ;
 *   3. aucun fichier non commité (ou ignoré) n'a disparu ni changé sans être annoncé — dans les
 *      worktrees comme dans le dossier principal (fusion en `--ff-only`).
 * S'y ajoutent les cas de l'audit de la 1.3.0 : suppression pendant que l'agent écrit, commit en
 * HEAD détachée, fichiers ignorés, fichier ignoré du dossier principal sur le chemin d'une fusion.
 * Les opérations de l'agent (changer de branche, détacher, pousser) ne sont pas vérifiées : ce sont
 * les siennes. Une opération refusée par Bobine est permise (« dans le doute, refuser »).
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'
import { Worktrees, type WorktreeInfo } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

// Jamais la configuration git de l'utilisateur : une configuration globale vide, ni système.
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'inv-316-config-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tryGit = (cwd: string, ...args: string[]): string | undefined => {
  try {
    return git(cwd, ...args)
  } catch {
    return undefined
  }
}

/** Tirage reproductible (mulberry32). */
function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Conv {
  id: string
  title: string
  workspace: string
  worktree?: WorktreeInfo
  /** Branche créée par Bobine pour ce worktree, relevée à la création. */
  created?: string
}

/** Ce que l'utilisateur a vu et confirmé pendant une opération de Bobine. */
interface Allowed {
  lost: number
  commits: Set<string>
  files: Set<string>
}

function world(seed: number) {
  const pick = random(seed)
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'inv-316-')))
  const bare = realpathSync(mkdtempSync(join(tmpdir(), 'inv-316-bare-')))
  dirs.push(root, bare)
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  writeFileSync(join(root, 'README.md'), 'un\n')
  writeFileSync(join(root, '.gitignore'), '*.local\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'config', 'gc.auto', '0')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  git(root, 'remote', 'add', 'origin', bare)
  git(root, 'push', '-q', '-u', 'origin', 'main')
  // Une branche d'un collègue sur le distant, avec une « PR fusionnée » (revue P2).
  git(root, 'switch', '-q', '-c', 'develop')
  writeFileSync(join(root, 'dev.txt'), 'dev\n')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'develop')
  git(root, 'push', '-q', 'origin', 'develop')
  git(root, 'switch', '-q', 'main')
  git(root, 'branch', '-q', '-D', 'develop')

  const run = queuedGit(gitCommand)
  const worktrees = new Worktrees(run)
  const cycle = new WorktreeCycle(run)
  const convs: Conv[] = [{ id: 'racine', title: 'Racine', workspace: root }]
  let n = 0
  const byId = (id: string) => convs.find((c) => c.id === id)
  const targetOf = (c: Conv): CycleTarget | null => {
    if (!c.worktree) return null
    const other = convs.find((o) => o !== c && o.worktree?.path === c.worktree?.path)
    return {
      id: c.id,
      title: c.title,
      workspace: c.workspace,
      worktree: c.worktree,
      ...(other ? { sharedWith: other.title } : {})
    }
  }
  const held = () => convs.flatMap((c) => c.worktree ?? [])
  // Comme le gestionnaire (fiche 316) : les worktrees tenus, avec leur conversation.
  ;(worktrees as unknown as { held?: () => { id: string; worktree: WorktreeInfo }[] }).held = () =>
    convs.flatMap((c) => (c.worktree ? [{ id: c.id, worktree: c.worktree }] : []))
  /** « PR fusionnée » vue par `gh pr view <branche extraite>` : la tête distante de cette branche. */
  const mergedHead = (id: string): string | undefined => {
    const c = byId(id)
    if (!c?.worktree || !existsSync(c.worktree.path)) return undefined
    const branch = tryGit(c.worktree.path, 'symbolic-ref', '--quiet', '--short', 'HEAD')
    if (!branch) return undefined
    const line = tryGit(bare, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`)
    return line || undefined
  }
  const conversations = {
    worktreeOf: (id: string) => {
      const c = byId(id)
      return c ? targetOf(c) : null
    },
    worktreePaths: held,
    leaveWorktree: (id: string) => {
      const c = byId(id)
      const worktree = c?.worktree
      if (!c || !worktree) throw new Error('pas de worktree')
      c.workspace = join(worktree.home ?? worktree.root, relative(worktree.path, c.workspace))
      delete c.worktree
      return worktree
    },
    prompt: async () => {},
    state: () => ({
      activeId: 'racine',
      conversations: convs.map((c) => ({
        id: c.id,
        title: c.title,
        workspace: c.workspace,
        status: 'ready',
        ...(c.worktree ? { branch: c.worktree.branch } : {})
      }))
    }),
    workspaceOf: (id: string) => byId(id)?.workspace ?? root,
    view: () => ({ transcript: { items: [], nextId: 0 } }),
    post: () => false
  }
  const prs = { mergedHead, forget: () => {} }
  const deps = {
    cycle,
    prs,
    conversations,
    worktrees,
    recentWorkspaces: () => [root]
  } as unknown as WorktreeCycleDeps
  const handlers = worktreeHandlers(deps)

  /** Commits atteignables : toutes les références, et la tête de chaque worktree. */
  const reachable = (): Set<string> => {
    const heads = held()
      .filter((w) => existsSync(w.path))
      .flatMap((w) => tryGit(w.path, 'rev-parse', 'HEAD') ?? [])
    const listed = git(root, 'rev-list', '--all', ...heads)
    return new Set(listed.split('\n').filter(Boolean))
  }
  const remoteRefs = (): Map<string, string> =>
    new Map(
      git(bare, 'for-each-ref', '--format=%(refname) %(objectname)')
        .split('\n')
        .filter(Boolean)
        .map((line) => line.split(' ') as [string, string])
    )
  /**
   * Fichiers non commités ou ignorés de chaque worktree tenu et du dossier principal (chemins
   * absolus), avec leur contenu : un fichier écrasé compte comme perdu.
   */
  const uncommitted = (): Map<string, string> => {
    const files = new Map<string, string>()
    for (const w of new Set([root, ...held().map((h) => h.path)])) {
      if (!existsSync(w)) continue
      const out = [
        tryGit(w, 'ls-files', '-o', '--exclude-standard') ?? '',
        tryGit(w, 'ls-files', '-o', '-i', '--exclude-standard') ?? '',
        tryGit(w, 'diff', '--name-only') ?? ''
      ].join('\n')
      for (const name of out.split('\n').filter(Boolean)) {
        const file = join(w, name)
        if (existsSync(file) && !name.startsWith('.worktrees')) {
          files.set(file, readFileSync(file, 'utf8'))
        }
      }
    }
    return files
  }

  const errors: string[] = []
  const log: string[] = []
  async function bobine(name: string, action: (allowed: Allowed) => Promise<void>) {
    const before = { commits: reachable(), remote: remoteRefs(), files: uncommitted() }
    const allowed: Allowed = { lost: 0, commits: new Set(), files: new Set() }
    let outcome = 'ok'
    await action(allowed).catch(
      (error: Error) => (outcome = `refusé : ${error.message.split('\n')[0]}`)
    )
    log.push(`${name} → ${outcome}`)
    const after = { commits: reachable(), remote: remoteRefs() }
    const gone = [...before.commits].filter((c) => !after.commits.has(c) && !allowed.commits.has(c))
    if (gone.length > allowed.lost) {
      errors.push(`${name} : ${gone.length} commit(s) perdu(s), ${allowed.lost} annoncé(s)`)
    }
    // Sans exception : Bobine ne supprime ni ne recule jamais rien sur le distant (ADR-0083).
    for (const [ref, head] of before.remote) {
      const now = after.remote.get(ref)
      if (now === head) continue
      const behind = now
        ? tryGit(bare, 'merge-base', '--is-ancestor', head, now) === undefined
        : true
      if (behind)
        errors.push(`${name} : référence distante ${ref} ${now ? 'reculée' : 'supprimée'}`)
    }
    for (const [file, content] of before.files) {
      if (allowed.files.has(file)) continue
      const now = existsSync(file) ? readFileSync(file, 'utf8') : undefined
      // Un fichier suivi par la fusion (il entre dans un commit) n'est pas perdu s'il est identique.
      if (now === undefined) errors.push(`${name} : fichier ${file} disparu sans annonce`)
      else if (now !== content) errors.push(`${name} : fichier ${file} écrasé sans annonce`)
    }
  }

  const withWorktree = () => convs.filter((c) => c.worktree && existsSync(c.worktree.path))
  const any = <T>(list: readonly T[]): T | undefined =>
    list.length ? list[Math.floor(pick() * list.length)] : undefined

  async function step(): Promise<void> {
    const w = any(withWorktree())
    const r = pick()
    if (r < 0.14 || !w) {
      // Une fille (de la racine) ou une petite-fille (d'une conversation en worktree).
      const from = any(convs.filter((c) => !c.worktree || existsSync(c.worktree.path))) ?? convs[0]
      if (!from) return
      await bobine(`fille de ${from.id}`, async () => {
        const { workspace, ...worktree } = await worktrees.create(from.workspace)
        const id = `c${++n}`
        convs.push({ id, title: id, workspace, worktree, created: worktree.branch })
      })
      return
    }
    const path = w.worktree?.path ?? ''
    if (r < 0.3) {
      writeFileSync(join(path, `f${++n}.txt`), `${n}\n`)
      tryGit(path, 'add', '-A')
      tryGit(path, 'commit', '-q', '-m', `commit ${n}`)
      log.push(`commit dans ${w.id}`)
    } else if (r < 0.33) {
      writeFileSync(join(path, `brouillon${++n}.txt`), 'non commité\n')
      log.push(`brouillon dans ${w.id}`)
    } else if (r < 0.36) {
      // Fichier ignoré du worktree (`.env.local`, base locale…).
      writeFileSync(join(path, `secret${++n}.local`), 'TOKEN\n')
      log.push(`fichier ignoré dans ${w.id}`)
      if (pick() < 0.5) {
        // Et le même chemin, ignoré, dans le dossier principal : l'agent le force dans un commit.
        const name = `conf${n}.local`
        writeFileSync(join(root, name), 'réglages de l’utilisateur\n')
        writeFileSync(join(path, name), 'version de l’agent\n')
        tryGit(path, 'add', '-f', name)
        tryGit(path, 'commit', '-q', '-m', name)
        log.push(`agent : ${name} commité de force dans ${w.id}`)
      }
    } else if (r < 0.41) {
      tryGit(path, 'switch', '-q', '-c', `agent/b${++n}`)
      log.push(`agent : nouvelle branche dans ${w.id}`)
    } else if (r < 0.45) {
      tryGit(path, 'branch', '-m', `agent/r${++n}`)
      log.push(`agent : branche renommée dans ${w.id}`)
    } else if (r < 0.49) {
      tryGit(path, 'switch', '-q', '--detach', 'HEAD')
      writeFileSync(join(path, `d${++n}.txt`), 'détaché\n')
      tryGit(path, 'add', '-A')
      tryGit(path, 'commit', '-q', '-m', `détaché ${n}`)
      log.push(`agent : HEAD détachée et commit dans ${w.id}`)
    } else if (r < 0.52) {
      // L'agent prend la branche d'un collègue (DWIM depuis origin/develop), revue P2.
      tryGit(path, 'fetch', '-q', 'origin')
      tryGit(path, 'switch', '-q', 'develop')
      log.push(`agent : develop dans ${w.id}`)
    } else if (r < 0.58) {
      const branch = tryGit(path, 'symbolic-ref', '--quiet', '--short', 'HEAD')
      if (branch) tryGit(path, 'push', '-q', ...(pick() < 0.5 ? ['-u'] : []), 'origin', branch)
      log.push(`agent : push depuis ${w.id}`)
    } else if (r < 0.68) {
      await bobine(`fusion de ${w.id}`, async () => {
        await handlers['worktree:merge'](w.id, {})
      })
    } else if (r < 0.8) {
      await bobine(`nettoyer ${w.id}`, async (allowed) => {
        const info = (await handlers['worktree:info'](w.id, {})) as WorktreeCycleView | null
        if (!info) return
        // L'utilisateur confirme, ou pas, ce qui est annoncé (commits, modifications, ignorés).
        const confirm = pick() < 0.5
        if (confirm) {
          allowed.lost = info.lost ?? 0
          for (const f of uncommitted().keys()) if (f.startsWith(path)) allowed.files.add(f)
        }
        // L'agent écrit encore entre la lecture et le clic (audit, n° 1).
        if (pick() < 0.3) writeFileSync(join(path, `tard${++n}.txt`), 'écrit après\n')
        await handlers['worktree:cleanup'](
          w.id,
          confirm ? { lost: info.lost ?? 0, dirty: info.dirty, ignored: info.ignored ?? 0 } : {}
        )
      })
    } else if (r < 0.86) {
      // Suppression de la conversation avec son worktree : le compte de la boîte de suppression.
      await bobine(`supprimer ${w.id}`, async (allowed) => {
        const target = targetOf(w)
        if (!target) return
        // Comme `manager.delete` : un worktree partagé reste à l'autre conversation.
        if (target.sharedWith !== undefined) {
          convs.splice(convs.indexOf(w), 1)
          return
        }
        // La boîte de suppression lit l'état à son ouverture ; l'agent peut écrire avant le clic.
        const status = await worktrees.status(target.worktree)
        allowed.lost = status.ahead
        for (const f of uncommitted().keys()) if (f.startsWith(path)) allowed.files.add(f)
        if (pick() < 0.3) writeFileSync(join(path, `tard${++n}.txt`), 'écrit après\n')
        // Gardé s'il a changé depuis la boîte (refus du garde-fou) : la conversation part quand même.
        const removing = worktrees.remove(target.worktree, {
          lost: status.ahead,
          dirty: status.dirty,
          ignored: status.ignored,
          by: w.id
        })
        convs.splice(convs.indexOf(w), 1)
        await removing
      })
    } else if (r < 0.92) {
      await bobine(`défaire dans ${w.id}`, async (allowed) => {
        const head = tryGit(path, 'rev-parse', 'HEAD') ?? ''
        // « Défaire » : ce commit-là, ses modifications restent dans le dossier.
        allowed.commits.add(head)
        await handlers['worktree:undoCommit'](w.id, head)
      })
    } else {
      // « Repartir » : une branche de la conversation, dans le même worktree.
      const id = `c${++n}`
      convs.push({
        id,
        title: `${w.title} · branche`,
        workspace: w.workspace,
        ...(w.worktree ? { worktree: w.worktree } : {}),
        ...(w.created ? { created: w.created } : {})
      })
      log.push(`repartir depuis ${w.id}`)
    }
  }
  return { step, errors, log, root }
}

/** Graines et tirages : assez pour les cas de la revue, sous le délai d'un essai. */
const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1)
const STEPS = 45

describe('invariants de git au hasard (fiche 316)', () => {
  for (const seed of SEEDS) {
    it(`graine ${seed} : ${STEPS} tirages, aucun commit, distant ou fichier perdu sans annonce`, async () => {
      const w = world(seed)
      for (let i = 0; i < STEPS; i++) await w.step()
      if (w.errors.length) {
        throw new Error(`${w.errors.join('\n')}\n--- suite jouée ---\n${w.log.join('\n')}`)
      }
      expect(readdirSync(w.root).length).toBeGreaterThan(0)
    }, 180_000)
  }
})
