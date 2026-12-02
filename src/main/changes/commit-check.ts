/**
 * Avant un commit de la vue Git (chasse dev 1.4, F2) : un conflit laissé dans le dossier (fusion,
 * rebase, `stash apply`, agent) ne part jamais dans un commit sans qu'on le voie. Les fichiers non
 * fusionnés du dépôt refusent le commit ; les marqueurs dans les fichiers cochés demandent une
 * confirmation (un fichier peut en contenir pour de bon : docs, essais). Ne lit que les cochés,
 * jamais un lien, au plus `MAX_SCAN_BYTES` chacun.
 */
import { lstat, readFile } from 'node:fs/promises'
import { relative } from 'node:path'
import { isUnmerged, markerLines, type CommitCheck } from '@shared/commit-check'
import type { Run } from '../simulator/run'
import { insideWorkspace, parseStatus } from './git'

/** Au-delà, un fichier n'est pas lu pour ses marqueurs (un conflit tient dans un fichier de code). */
export const MAX_SCAN_BYTES = 2 * 1024 * 1024

export async function commitCheck(
  run: Run,
  git: string,
  workspace: string,
  paths: readonly string[]
): Promise<CommitCheck> {
  const top = await run(git, ['rev-parse', '--show-toplevel'], {
    cwd: workspace,
    timeoutMs: 10_000
  })
  if (top.code !== 0) return { unmerged: [], markers: [] }
  const root = top.stdout.toString().trim()
  // Tout le dépôt : un commit avec un fichier non fusionné ailleurs reste refusé.
  const status = await run(git, ['status', '--porcelain=v1', '-z', '--untracked-files=no'], {
    cwd: workspace,
    timeoutMs: 30_000
  })
  const unmerged = parseStatus(status.stdout.toString())
    .filter((e) => isUnmerged(e.x, e.y))
    .map((e) => relative(workspace, `${root}/${e.path}`).split('\\').join('/'))
  const markers: CommitCheck['markers'] = []
  for (const path of paths) {
    let file: string
    try {
      file = insideWorkspace(workspace, path)
    } catch {
      continue
    }
    const info = await lstat(file).catch(() => null)
    if (!info?.isFile() || info.size > MAX_SCAN_BYTES) continue
    const buffer = await readFile(file).catch(() => null)
    // Binaire : pas de marqueurs à chercher.
    if (!buffer || buffer.subarray(0, 8000).includes(0)) continue
    const lines = markerLines(buffer.toString('utf8'))
    if (lines.length > 0) markers.push({ path, lines })
  }
  return { unmerged, markers }
}
