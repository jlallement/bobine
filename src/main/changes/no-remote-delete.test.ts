/**
 * Fiche 316 (ADR-0083) : Bobine ne supprime ni ne réécrit jamais rien sur un dépôt distant. Essai
 * statique sur tout `src/` (hors essais) : aucune commande `git push` lancée par l'app ne porte
 * `--delete`, `-d`, `--force`, `-f`, `--force-with-lease`, `--mirror` ou `--prune`, ni une refspec
 * en `:` (suppression ou cible imposée) ou en `+` (forcée) ; et `gh pr merge` n'emporte jamais la
 * branche (`--delete-branch`). Il échoue si quelqu'un en réintroduit une.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sources(path)
    return /\.(ts|tsx|mts)$/.test(name) && !/\.test\.|\.fixture\.|\.d\.ts$/.test(name) ? [path] : []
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
      for (const array of pushArrays(readFileSync(file, 'utf8'))) {
        if (FORBIDDEN.some((rule) => rule.test(array))) {
          bad.push(`${relative(SRC, file)} : ${array.replace(/\s+/g, ' ')}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('aucune option de suppression ou de forçage distant ailleurs dans le code', () => {
    const bad = files.filter((file) =>
      /--force-with-lease|--mirror|--delete-branch|push.{0,40}--delete/s.test(
        readFileSync(file, 'utf8')
      )
    )
    expect(bad.map((f) => relative(SRC, f))).toEqual([])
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
