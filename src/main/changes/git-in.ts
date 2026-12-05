/**
 * Git dans un dossier (`GitIn`) et les chemins `-z` qu'il rend, sortis de `conflict-sides.ts`
 * (fiche 329, git light) : les modules gardés s'en servent.
 */
import type { RunResult } from '../simulator/run'

/** Git dans un dossier : la commande, et la même qui lève sur un échec. */
export interface GitIn {
  cwd: string
  run: (args: string[], timeoutMs?: number) => Promise<RunResult>
  exec: (args: string[], timeoutMs?: number) => Promise<string>
}

/** Chemins d'une sortie `-z` de git : tels quels, accents et espaces compris. */
export const zList = (result: RunResult): string[] =>
  result.code === 0 ? result.stdout.toString('utf8').split('\0').filter(Boolean) : []

/** Fichiers encore en conflit (non fusionnés dans l'index). */
export async function unmergedFiles(git: Pick<GitIn, 'run'>): Promise<string[]> {
  return zList(await git.run(['diff', '--name-only', '-z', '--diff-filter=U']))
}
