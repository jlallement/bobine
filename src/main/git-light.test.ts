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
  'folder-push-ipc.ts',
  'git-text.ts',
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
  'undo-commit.ts',
  'usePrTrack.ts',
  'usePush.ts',
  'work-group-fold.css',
  'worktree-aside-ipc.ts',
  'worktree-invariants.harness.ts',
  'worktree-invariants-push.harness.ts',
  'worktree-invariants-paths.ts',
  'worktree-purge.ts'
]

/** Groupes de traduction des gestes retirés : aucune clé ne doit commencer ainsi. */
const REMOVED_KEY_PREFIXES = [
  'appTools.recommend_merge',
  'changes.dock.turnPush',
  'changes.push.',
  'childrenMerge.',
  'launchLine.commit',
  'prTrack.',
  'repoQueue.waitingPush',
  'sessionTab.pr',
  'workCard.dirty',
  'workCard.from',
  'workGroup.count.merged',
  'workGroup.fold.',
  'workGroup.merge.',
  'workGroup.verdict.',
  'workMerge.',
  'worktreeCycle.commit.undo',
  'worktreeCycle.mainDirty.',
  'worktreeCycle.merge.',
  'worktreeCycle.mr.',
  'worktreeCycle.pr.',
  'worktrees.leftAside',
  'worktrees.locked',
  'worktrees.orphanHeld',
  // Orphelins en lecture seule : plus aucune action de Bobine dessus.
  ...[
    'clean',
    'detail_',
    'erasing',
    'homeFree',
    'homeTaken',
    'ignoredNamed_',
    'keep',
    'purge',
    'restore',
    'resume',
    'reveal',
    'setAside'
  ].map((action) => `settings.data.orphans.${action}`)
]

/** Essais, scripts et CI retirés (fichiers sous `e2e/`, `scripts/`, `.github/`). */
const REMOVED_OUTSIDE_SRC = [
  'commit-choisi.mjs',
  'fake-gh.mjs',
  'fake-glab.mjs',
  'filles-fusion-redemarrage.mjs',
  'filles-fusion.mjs',
  'filles-retouches.mjs',
  'gitlab.mjs',
  'pr-ci-sans-ci.mjs',
  'pr-ci.mjs',
  'pr-repo.mjs',
  'screens-commit-choisi.mjs',
  'screens-filles-worktree.mjs'
]
/** Noms qui ne doivent plus être cités par les essais, les scripts ni la CI. */
const REMOVED_NAMES = [
  'fake-gh',
  'fake-glab',
  'pr-repo',
  'worktree-invariants',
  'filles-fusion',
  'filles-retouches',
  'pr-ci',
  ...REMOVED_MODULES.filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'))
]
const OUTSIDE = ['e2e', 'scripts', '.github'].flatMap((dir) =>
  // Sans les captures ni les caches locaux ignorés par git (`e2e/.durations.json`).
  files(join(ROOT, dir)).filter(
    (path) => !path.startsWith('e2e/captures/') && !path.startsWith('e2e/.')
  )
)

/** Clés de « Nettoyer » encore lues par la boîte de suppression (fichiers régénérables, partagé). */
const CLEANUP_KEPT = new Set(['worktreeCycle.cleanup.regenerable', 'worktreeCycle.cleanup.shared'])

/** Les chaînes littérales d'un texte, entre apostrophes, guillemets ou accents graves. */
function wordsOf(text: string): string[] {
  return [...text.matchAll(/(['"`])([^'"`\n]*)\1/g)].map((m) => m[2] ?? '')
}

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
      // Un tableau de chaînes (sur une ou plusieurs lignes) qui contient un mot interdit, entre
      // apostrophes, guillemets ou accents graves.
      for (const array of text.matchAll(/\[[^[\]]*\]/g)) {
        const words = wordsOf(array[0])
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

  it('aucun essai, script ni job de CI retiré ne revient, ni n’est cité', () => {
    const names = new Set(OUTSIDE.map((path) => path.split('/').at(-1) ?? ''))
    expect(REMOVED_OUTSIDE_SRC.filter((name) => names.has(name))).toEqual([])
    const cited = OUTSIDE.filter((path) =>
      /\.(m?[jt]s|ya?ml|json|sh)$|\/[^./]+$/.test(path)
    ).flatMap((path) => {
      const text = readFileSync(join(ROOT, path), 'utf8')
      return REMOVED_NAMES.filter((name) => text.includes(name)).map((name) => `${path} : ${name}`)
    })
    expect(cited).toEqual([])
    const ci = readFileSync(join(ROOT, '.github/workflows/e2e.yml'), 'utf8')
    expect(ci).not.toMatch(/^\s+invariants:/m)
  })

  it('la garde voit vraiment ce qu’elle cherche (essai de la garde)', () => {
    const array = `run('git', [\n  ...LITERAL,\n  'merge',\n  '--no-ff'\n])`
    expect(wordsOf(array.match(/\[[^[\]]*\]/)?.[0] ?? '')).toContain('merge')
    expect(wordsOf('["push", `fetch`]')).toEqual(['push', 'fetch'])
    expect("spawn('gh', ['pr'])".match(/['"`](gh|glab)['"`\s]/)?.[1]).toBe('gh')
  })
})
