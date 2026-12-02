/**
 * Fiche 316 (ADR-0083) : Bobine ne supprime ni ne réécrit jamais rien sur un dépôt distant. Essai
 * statique sur tout `src/` (hors essais) : aucune commande `git push` lancée par l'app ne porte
 * `--delete`, `-d`, `--force`, `-f`, `--force-with-lease`, `--mirror` ou `--prune`, ni une refspec
 * en `:` (suppression ou cible imposée) ou en `+` (forcée) ; et `gh pr merge` n'emporte jamais la
 * branche (`--delete-branch`). Il échoue si quelqu'un en réintroduit une. Revue B (P4-1) : seule la
 * barrière (`git/command-guard.ts`, ADR-0084) construit la liste d'arguments d'un `push` ; les formes
 * détournées (option courte groupée, `--del`, alias passé par `-c`, `gh api -X DELETE`,
 * `--remove-source-branch` de `glab`, `pr merge -d`) sont cherchées partout. Ce que l'analyse ne peut
 * pas voir (une commande assemblée en morceaux) est refusé à l'exécution par la barrière.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Le seul fichier qui construit un `push` et qui nomme les formes interdites : pour les refuser. */
const GUARD = join('main', 'git', 'command-guard.ts')

const SRC = join(__dirname, '..', '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sources(path)
    return /\.(ts|tsx|mts)$/.test(name) && !/\.test\.|\.fixture\.|\.harness\.|\.d\.ts$/.test(name)
      ? [path]
      : []
  })
}

/** Littéraux de tableau qui contiennent l'argument `'push'` (commandes git de l'app). */
function pushArrays(text: string): string[] {
  const found: string[] = []
  const word = /['"`]push['"`]/g
  for (let match = word.exec(text); match; match = word.exec(text)) {
    let start = match.index
    let depth = 0
    while (start > 0) {
      const c = text[start]
      if (c === ']') depth++
      if (c === '[') {
        if (depth === 0) break
        depth--
      }
      start--
    }
    let end = match.index
    depth = 0
    while (end < text.length) {
      const c = text[end]
      if (c === '[') depth++
      if (c === ']') {
        if (depth === 0) break
        depth--
      }
      end++
    }
    if (text[start] === '[') found.push(text.slice(start, end + 1))
  }
  return found
}

/**
 * Formes interdites cherchées dans tout le texte (hors barrière) : suppression ou forçage distant,
 * quelle que soit la façon dont la commande est écrite.
 */
const ANYWHERE: [string, RegExp][] = [
  ['--force-with-lease', /--force-with-lease/],
  ['--mirror', /['"`]--mirror/],
  ['--delete-branch', /delete-branch/],
  ['--remove-source-branch', /remove-source-branch/],
  ['push --del (abrégé de --delete)', /['"`]push['"`][^\]]*['"`]--del(e(t(e)?)?)?(=|['"`])/],
  [
    'option courte groupée avec f ou d',
    /['"`]-[a-z]*[fd][a-z]*['"`]\s*,\s*[^\]]*\b(origin|remote)\b/
  ],
  ['alias passé par -c', /['"`]-c\s*alias\.|['"`]-c['"`]\s*,\s*['"`]alias\./],
  ['send-pack', /['"`](send-pack|http-push)['"`]/],
  [
    'gh api qui écrit',
    /['"`]api['"`][^\]]*(['"`](-X|--method)['"`]\s*,\s*['"`](DELETE|PATCH|PUT|POST)['"`]|-X(DELETE|PATCH|PUT|POST)|--method=(DELETE|PATCH|PUT|POST))/i
  ],
  ['pr merge -d', /['"`]merge['"`][^\]]*['"`]-d['"`]/]
]

const FORBIDDEN = [
  /['"`]--delete['"`]/,
  /['"`]-d['"`]/,
  /['"`]--force['"`]/,
  /['"`]-f['"`]/,
  /--force-with-lease/,
  /--mirror/,
  /--prune/,
  // Refspec : `:<ref>` (suppression), `<src>:<dst>` (cible imposée), `+<ref>` (forcée).
  /['"`][^'"`\s]*:[^'"`\s]*['"`]/,
  /['"`]\+/
]

describe('rien d’effacé ni de réécrit sur un distant (fiche 316)', () => {
  const files = sources(SRC)

  it('les sources de l’app sont lues (l’essai ne passe pas à vide)', () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => f.endsWith(join('changes', 'worktree-cycle.ts')))).toBe(true)
  })

  it('aucun `git push` qui supprime, force ou réécrit', () => {
    const bad: string[] = []
    for (const file of files) {
      // La barrière construit la seule poussée, à refspec explicite `src:dst` (revue A v4) ; sa
      // forme exacte est vérifiée par `assertGit` et par `command-guard-v4.test.ts`.
      if (relative(SRC, file) === GUARD) continue
      for (const array of pushArrays(readFileSync(file, 'utf8'))) {
        if (FORBIDDEN.some((rule) => rule.test(array))) {
          bad.push(`${relative(SRC, file)} : ${array.replace(/\s+/g, ' ')}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('aucune option de suppression ou de forçage distant ailleurs dans le code', () => {
    const bad: string[] = []
    for (const file of files) {
      if (relative(SRC, file) === GUARD) continue
      const text = readFileSync(file, 'utf8')
      for (const [name, rule] of ANYWHERE) {
        if (rule.test(text)) bad.push(`${relative(SRC, file)} : ${name}`)
      }
      if (/push.{0,40}--delete/s.test(text)) bad.push(`${relative(SRC, file)} : push --delete`)
    }
    expect(bad).toEqual([])
  })

  it('seule la barrière construit la liste d’arguments d’un `git push` (même dans une variable)', () => {
    const bad: string[] = []
    for (const file of files) {
      // Le renderer ne lance aucun processus (règle d'architecture) : un tableau qui y nomme
      // `'push'` n'est pas une commande git (`CommitDock.tsx`, fiche 312).
      if (relative(SRC, file) === GUARD || relative(SRC, file).startsWith('renderer')) continue
      for (const array of pushArrays(readFileSync(file, 'utf8'))) {
        // `git stash push` n'est pas un push distant.
        if (/['"`]stash['"`]\s*,\s*['"`]push['"`]/.test(array)) continue
        bad.push(`${relative(SRC, file)} : ${array.replace(/\s+/g, ' ')}`)
      }
    }
    expect(bad).toEqual([])
    expect(files.some((f) => relative(SRC, f) === GUARD)).toBe(true)
  })

  it('les formes détournées sont vues (témoins)', () => {
    const seen = (code: string) => ANYWHERE.some(([, rule]) => rule.test(code))
    for (const code of [
      "run(git, ['push', '--del', remote, ref])",
      "const args = ['push', '-uf', 'origin', branch]",
      "run(git, ['-c', 'alias.p=push --force', 'p'])",
      'run(git, [`-calias.p=push -f`, "p"])',
      "run(git, ['send-pack', remote, ref])",
      "run(gh, ['api', '-X', 'DELETE', 'repos/o/r/git/refs/heads/x'])",
      "run(gh, ['api', '--method=DELETE', path])",
      "run(gh, ['api', '-XDELETE', path])",
      "run(gh, ['pr', 'merge', '1', '--squash', '-d'])",
      "run(gh, ['pr', 'merge', '1', '--delete-branch=true'])",
      "run(glab, ['mr', 'create', '--remove-source-branch'])"
    ]) {
      expect(seen(code), code).toBe(true)
    }
    for (const code of [
      "run(git, ['stash', 'push', '--include-untracked', '-m', m])",
      "run(gh, ['api', '-X', 'GET', 'repos/o/r'])",
      "run(gh, ['pr', 'merge', '1', '--squash', '--match-head-commit', head])",
      "run(git, ['-c', 'user.name=t', 'commit', '-m', 'x'])",
      "run(git, ['branch', '-D', branch])"
    ]) {
      expect(seen(code), code).toBe(false)
    }
    // Une liste de `push` bâtie dans une variable est vue elle aussi.
    expect(pushArrays("const args = ['push', '-u', remote, branch]\nrun(git, args)")).toHaveLength(
      1
    )
  })

  it('la règle voit bien une commande interdite (témoin)', () => {
    const witness =
      "run(git, ['push', `--force-with-lease=${ref}:${head}`, remote, '--delete', ref])"
    const [array] = pushArrays(witness)
    expect(array && FORBIDDEN.some((rule) => rule.test(array))).toBe(true)
    expect(pushArrays("run(git, ['push', '-u', remote, branch])")).toHaveLength(1)
    expect(FORBIDDEN.some((rule) => rule.test("['push', '-u', remote, branch]"))).toBe(false)
  })
})
