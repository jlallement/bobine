/**
 * Garde statique de git light (fiche 329, ADR-0085) : ce qui a été retiré ne revient pas sans qu'on
 * le voie. Échoue si un module retiré réapparaît, si une clé de traduction d'un geste retiré revient,
 * ou si le code de l'app (hors essais) lance `push`, `fetch`, `stash`, `merge`, `gh` ou `glab`. La
 * barrière à l'exécution (`git/command-guard.ts`) refuse les mêmes commandes au lancement ; cette
 * garde-ci les refuse dans le code.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const SRC = join(ROOT, 'src')

/** Tous les fichiers sous `dir`, chemins relatifs à la racine du dépôt. */
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : files(path)
    return [relative(ROOT, path)]
  })
}

const ALL = files(SRC)
const isTest = (path: string) =>
  /\.(test|spec)\.tsx?$|\.harness\.ts$|__fixtures__|fixtures\//.test(path)

/** Modules retirés par les incréments 1 à 6 (noms de fichiers, où qu'ils soient sous `src/`). */
const REMOVED_MODULES = [
  'CommitChooser.tsx',
  'ConfirmBlock.tsx',
  'MainDirtyCard.tsx',
  'MergeAbort.tsx',
  'PrCard.tsx',
  'PushRow.tsx',
  'SubtasksMerge.tsx',
  'SubtasksMergeResult.tsx',
  'WorkGroupFold.tsx',
  'WorkMerge.tsx',
  'WorktreeCleanupAsk.tsx',
  'WorktreeConflicts.tsx',
  'child-merge-record.ts',
  'children-merge-ipc.ts',
  'children-merge.ts',
  'commit-chooser.css',
  'commit-then-merge.ts',
  'confirm-block.css',
  'conflict-sides.ts',
  'folder-push.ts',
  'forge-budget.ts',
  'forge-github.ts',
  'forge-gitlab.ts',
  'forge-resolver.ts',
  'forge.ts',
  'git-push.ts',
  'main-stash.ts',
  'merge-conclude.ts',
  'merge-guards.ts',
  'merge-plan-store.ts',
  'pr-card.css',
  'pr-heads.ts',
  'pr-tracking.ts',
  'pr-watch-focus.ts',
  'pr-watch.ts',
  'push-redirect.ts',
  'stash-rollback.ts',
  'usePrTrack.ts',
  'usePush.ts',
  'work-group-fold.css',
  'worktree-aside-ipc.ts',
  'worktree-invariants.harness.ts',
  'worktree-invariants-push.harness.ts',
  'worktree-purge.ts'
]

/** Groupes de traduction des gestes retirés : aucune clé ne doit commencer ainsi. */
const REMOVED_KEY_PREFIXES = [
  'appTools.recommend_merge',
  'changes.push.',
  'childrenMerge.',
  'launchLine.commit',
  'prTrack.',
  'sessionTab.pr',
  'workCard.dirty',
  'workCard.from',
  'workGroup.fold.',
  'workGroup.merge.',
  'workGroup.verdict.',
  'workMerge.',
  'worktreeCycle.mainDirty.',
  'worktreeCycle.merge.',
  'worktreeCycle.mr.',
  'worktreeCycle.pr.',
  'worktrees.leftAside',
  'worktrees.locked',
  'worktrees.orphanHeld'
]

/** Clés de « Nettoyer » encore lues par la boîte de suppression (fichiers régénérables, partagé). */
const CLEANUP_KEPT = new Set(['worktreeCycle.cleanup.regenerable', 'worktreeCycle.cleanup.shared'])

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, prefix ? `${prefix}.${key}` : key)
  )
}

/** Mots qui, dans les arguments d'une commande lancée par l'app, sont interdits. */
const FORBIDDEN_GIT = new Set(['push', 'fetch', 'stash', 'merge'])
/** Tableaux de chaînes qui ne sont pas des commandes (genres d'outils ACP). */
const NOT_COMMANDS = ['src/main/agent/app-tools-bridge.ts', 'src/shared/tool-groups.ts']

describe('git light : rien de retiré ne revient (fiche 329)', () => {
  it('aucun module retiré n’existe sous `src/`', () => {
    const names = new Set(ALL.map((path) => path.split('/').at(-1) ?? ''))
    expect(REMOVED_MODULES.filter((name) => names.has(name))).toEqual([])
  })

  it('aucune clé de traduction d’un geste retiré, en français ni en anglais', () => {
    for (const lang of ['fr', 'en']) {
      const all = keys(
        JSON.parse(readFileSync(join(SRC, 'shared/i18n/locales', `${lang}.json`), 'utf8'))
      )
      const back = all.filter(
        (key) =>
          REMOVED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix)) ||
          (key.startsWith('worktreeCycle.cleanup.') && !CLEANUP_KEPT.has(key))
      )
      expect(back, lang).toEqual([])
    }
  })

  it('le code de l’app ne lance ni push, fetch, stash, merge, ni gh, ni glab', () => {
    const found: string[] = []
    const app = ALL.filter(
      (path) =>
        /^src\/(main|preload|shared)\/.*\.tsx?$/.test(path) &&
        !isTest(path) &&
        !path.endsWith('git/command-guard.ts') &&
        !NOT_COMMANDS.includes(path)
    )
    for (const path of app) {
      // Sans les commentaires : seul le code compte.
      const text = readFileSync(join(ROOT, path), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      // Un tableau de chaînes (sur une ou plusieurs lignes) qui contient un mot interdit.
      for (const array of text.matchAll(/\[[^[\]]*\]/g)) {
        const words = [...array[0].matchAll(/'([^'\n]*)'/g)].map((m) => m[1] ?? '')
        const bad = words.find((word) => FORBIDDEN_GIT.has(word))
        if (bad) found.push(`${path} : '${bad}'`)
      }
      // gh ou glab nommés comme programme.
      for (const tool of text.matchAll(/['"`](gh|glab)['"`\s]/g)) {
        found.push(`${path} : ${tool[1] ?? ''}`)
      }
    }
    expect(found).toEqual([])
  })

  it('la garde voit vraiment ce qu’elle cherche (essai de la garde)', () => {
    const array = `run('git', [\n  ...LITERAL,\n  'merge',\n  '--no-ff'\n])`
    const words = [...(array.match(/\[[^[\]]*\]/)?.[0] ?? '').matchAll(/'([^'\n]*)'/g)].map(
      (m) => m[1]
    )
    expect(words).toContain('merge')
    expect("spawn('gh', ['pr'])".match(/['"`](gh|glab)['"`\s]/)?.[1]).toBe('gh')
  })
})
