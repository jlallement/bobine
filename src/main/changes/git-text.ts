/**
 * Lecture des sorties de git, sans processus (sortis de `worktree-cycle.ts`,
 * fiche 289, pour rester sous la borne de taille de la fiche 089).
 */
import { isAbsolute, relative, resolve, sep } from 'node:path'

export function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel) && !rel.includes(`..${sep}`)
}

/** Totaux de `git diff --numstat` (« 12\t3\tchemin », « -\t-\t… » pour un binaire). */
export function lineCounts(stdout: string): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const line of stdout.split('\n')) {
    const [a, r] = line.split('\t')
    added += Number(a) || 0
    removed += Number(r) || 0
  }
  return { added, removed }
}
