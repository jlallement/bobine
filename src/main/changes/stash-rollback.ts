/**
 * Retour d'une mise de côté en conflit (fiche 316, chasse 1.4 dev, F2 bloquant) : `git stash apply`
 * a laissé des fichiers non fusionnés et des marqueurs dans le dossier principal. Le dossier
 * revient **exactement** à son état d'après la fusion, pour les seuls chemins que touche l'entrée
 * mise de côté ; l'entrée reste intacte dans `git stash` (son contenu ne se perd pas), et rien
 * d'autre ne bouge (un autre fichier non commité, hors de l'entrée, reste tel quel).
 *
 * Avant d'appliquer, chaque chemin de l'entrée est relevé sur le disque (contenu, droits, lien
 * symbolique, absence) ; après un échec, l'index de ces chemins revient à `HEAD` et le disque à ce
 * relevé. L'état de git (`status`) et le contenu des autres fichiers non commités sont comparés
 * avant et après : s'ils diffèrent, c'est dit (`dirty`).
 */
import { createHash } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import type { GitIn } from './conflict-sides'

const LITERAL = '--literal-pathspecs'
const z = (buffer: Buffer) => buffer.toString('utf8').split('\0').filter(Boolean)

/** Un chemin tel qu'il était sur le disque avant d'appliquer. */
type Saved =
  | { kind: 'absent'; dirs: string[] }
  | { kind: 'file'; content: Buffer; mode: number }
  | { kind: 'link'; target: string }

/** Ce qu'il faut pour revenir en arrière, relevé avant `git stash apply`. */
export interface StashSnapshot {
  root: string
  paths: string[]
  saved: Map<string, Saved>
  status: string
  others: Map<string, string>
}

/** Les chemins que touche l'entrée : modifications suivies, index, fichiers non suivis. */
async function stashPaths(git: GitIn, hash: string): Promise<string[]> {
  const found = new Set<string>()
  for (const args of [
    ['diff', '--no-renames', '--name-only', '-z', `${hash}^1`, hash],
    ['diff', '--no-renames', '--name-only', '-z', `${hash}^1`, `${hash}^2`]
  ]) {
    const listed = await git.run(args)
    if (listed.code !== 0) throw new Error('stash illisible')
    for (const path of z(listed.stdout)) found.add(path)
  }
  const untracked = await git.run(['rev-parse', '-q', '--verify', `${hash}^3`])
  if (untracked.code === 0) {
    const listed = await git.run(['ls-tree', '-r', '-z', '--name-only', `${hash}^3`])
    if (listed.code !== 0) throw new Error('stash illisible')
    for (const path of z(listed.stdout)) found.add(path)
  }
  return [...found]
}

/** `status` complet (non suivis compris, un par un), et le contenu des fichiers qu'il nomme. */
async function folderState(git: GitIn, root: string, skip: ReadonlySet<string>) {
  const status = await git.run(['status', '--porcelain=v1', '-z', '--untracked-files=all'])
  if (status.code !== 0) throw new Error('status illisible')
  const others = new Map<string, string>()
  for (const entry of z(status.stdout)) {
    const path = entry.slice(3)
    if (skip.has(path)) continue
    others.set(path, fingerprint(join(root, path)))
  }
  return { status: status.stdout.toString('utf8'), others }
}

function fingerprint(path: string): string {
  try {
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) return `link:${readlinkSync(path)}`
    if (!stat.isFile()) return `other:${stat.mode}`
    return `file:${stat.mode}:${createHash('sha256').update(readFileSync(path)).digest('hex')}`
  } catch {
    return 'absent'
  }
}

function save(root: string, path: string): Saved {
  const full = join(root, path)
  try {
    const stat = lstatSync(full)
    if (stat.isSymbolicLink()) return { kind: 'link', target: readlinkSync(full) }
    return { kind: 'file', content: readFileSync(full), mode: stat.mode & 0o7777 }
  } catch {
    // Les dossiers à créer pour lui : retirés s'ils restent vides.
    const dirs: string[] = []
    for (let dir = dirname(path); dir !== '.' && !existsSync(join(root, dir)); dir = dirname(dir)) {
      dirs.push(dir)
    }
    return { kind: 'absent', dirs }
  }
}

/** Relevé avant `git stash apply` ; `undefined` si l'entrée est illisible (rien ne sera défait). */
export async function snapshotBeforeApply(
  git: GitIn,
  root: string,
  hash: string
): Promise<StashSnapshot | undefined> {
  try {
    const paths = await stashPaths(git, hash)
    const saved = new Map(paths.map((path) => [path, save(root, path)] as const))
    const { status, others } = await folderState(git, root, new Set(paths))
    return { root, paths, saved, status, others }
  } catch {
    return undefined
  }
}

function put(root: string, path: string, saved: Saved): void {
  const full = join(root, path)
  rmSync(full, { force: true })
  if (saved.kind === 'absent') {
    for (const dir of saved.dirs) {
      const at = join(root, dir)
      if (existsSync(at) && readdirSync(at).length === 0) rmdirSync(at)
    }
    return
  }
  mkdirSync(dirname(full), { recursive: true })
  if (saved.kind === 'link') symlinkSync(saved.target, full)
  else {
    writeFileSync(full, saved.content)
    chmodSync(full, saved.mode)
  }
}

/**
 * Défait un `git stash apply` en échec : l'index des chemins de l'entrée revient à `HEAD`, le
 * disque au relevé. Rend `true` si le dossier est exactement comme avant (état de git et autres
 * fichiers non commités identiques).
 */
export async function rollbackApply(git: GitIn, snapshot: StashSnapshot): Promise<boolean> {
  const { root, paths, saved } = snapshot
  if (paths.length > 0) {
    // Index : non fusionnés et ajoutés reviennent à `HEAD` (les chemins absents de `HEAD` en sortent).
    const reset = await git.run([LITERAL, 'reset', '-q', 'HEAD', '--', ...paths])
    if (reset.code !== 0) return false
    for (const path of paths) {
      const was = saved.get(path)
      if (was) put(root, path, was)
    }
  }
  const after = await folderState(git, root, new Set(paths)).catch(() => undefined)
  if (!after || after.status !== snapshot.status) return false
  if (after.others.size !== snapshot.others.size) return false
  return [...snapshot.others].every(([path, print]) => after.others.get(path) === print)
}
