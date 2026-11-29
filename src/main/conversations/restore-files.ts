/**
 * Remettre les fichiers dans leur état d'alors (fiche 023) : pour chaque fichier modifié par l'agent
 * depuis le point de départ d'une branche, ses modifications sont défaites à partir du contenu
 * actuel (`undoEdits` : diffs complets de Bob, extraits d'OpenCode). Si ce n'est pas possible sans
 * risque — quelqu'un l'a modifié depuis —, le fichier n'est pas touché. Rien hors du dossier de la
 * conversation, même par un lien symbolique ou physique (fiche 299, chasse 1.3) ; un tube ou un
 * périphérique n'est jamais lu ni écrit.
 */
import { constants } from 'node:fs'
import { lstat, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { undoEdits, type FileChange } from '@shared/branch'

export type RestoreStatus =
  /** Sera remis dans son état d'avant. */
  | 'restore'
  /** Déjà dans son état d'avant : rien à faire. */
  | 'unchanged'
  /** Modifié depuis par quelqu'un d'autre (ou supprimé) : pas touché. */
  | 'conflict'
  /** Hors du dossier de la conversation : pas touché. */
  | 'outside'

export interface RestorePlanItem {
  path: string
  status: RestoreStatus
  /** Le fichier avait été créé par l'agent : il sera supprimé. */
  created: boolean
  /** Contenu à remettre (`null` : supprimer le fichier). */
  target?: string | null
}

function inside(root: string, path: string): boolean {
  const rel = relative(resolve(root), resolve(root, path))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * Fiche 299 : la garde textuelle ne suffit pas. Le dossier parent, une fois ses liens symboliques
 * résolus, doit être dans le dossier de la conversation (résolu lui aussi), et le fichier ne doit
 * pas être lui-même un lien (symbolique ou physique), ni un fichier spécial. Un parent absent n'est pas « dehors » : rien ne peut y être écrit
 * (l'écriture échouera, le fichier sera « non touché »).
 */
async function insideForReal(root: string, path: string): Promise<boolean> {
  const realRoot = await realpath(root).catch(() => resolve(root))
  const parent = await realpath(dirname(path)).catch((e: NodeJS.ErrnoException) =>
    e.code === 'ENOENT' ? null : undefined
  )
  if (parent === undefined) return false
  if (parent !== null) {
    const rel = relative(realRoot, parent)
    if (rel.startsWith('..') || isAbsolute(rel)) return false
  }
  // Absent (ou illisible) : rien à suivre. Un dossier : la lecture échoue et il n'est pas touché,
  // comme avant. Sinon seul un fichier ordinaire à un seul nom passe : ni lien symbolique, ni tube
  // ou périphérique (la lecture attendrait sans fin), ni lien physique (l'écriture changerait
  // aussi l'autre nom, peut-être hors du dossier) — chasse 1.3.
  const stat = await lstat(path).catch(() => undefined)
  if (!stat || stat.isDirectory()) return true
  return stat.isFile() && stat.nlink === 1
}

/**
 * Écrit sans suivre de lien sur le fichier final (`O_NOFOLLOW`, POSIX ; absent sous Windows, où
 * la vérification `lstat` qui précède reste la garde).
 */
const WRITE_NOFOLLOW =
  constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | (constants.O_NOFOLLOW ?? 0)

export async function planRestore(
  root: string,
  changes: readonly FileChange[]
): Promise<RestorePlanItem[]> {
  return Promise.all(
    changes.map(async (change): Promise<RestorePlanItem> => {
      // Seul `null` est une création (fiche 203) : `oldText: ""` est un fichier vide existant.
      const created = change.edits[0]?.oldText === null
      const path = resolve(root, change.path)
      if (!inside(root, change.path) || !(await insideForReal(root, path))) {
        return { path, status: 'outside', created }
      }
      const current = await readFile(path, 'utf8').catch(() => null)
      const undone = undoEdits(current, change.edits)
      if (undone && 'deleted' in undone) return { path, status: 'restore', created, target: null }
      if (undone) {
        const status = undone.content === current ? 'unchanged' : 'restore'
        return { path, status, created, target: undone.content }
      }
      // Déjà dans son état d'avant : diff complet revenu au texte de départ, ou fichier créé par
      // l'agent puis supprimé.
      if (current !== null && current === change.edits[0]?.oldText) {
        return { path, status: 'unchanged', created }
      }
      // Fichier créé par l'agent puis déjà supprimé : il est dans son état d'avant.
      if (created && current === null) return { path, status: 'unchanged', created }
      return { path, status: 'conflict', created }
    })
  )
}

/** Remet en place les fichiers du plan marqués `restore` ; rend ceux qui l'ont été. */
export async function applyRestore(
  root: string,
  changes: readonly FileChange[]
): Promise<{ restored: string[]; skipped: string[] }> {
  const plan = await planRestore(root, changes)
  const restored: string[] = []
  const skipped: string[] = []
  for (const item of plan) {
    if (item.status === 'unchanged') continue
    if (item.status !== 'restore' || item.target === undefined) {
      skipped.push(item.path)
      continue
    }
    try {
      // Revérifié juste avant d'écrire : un dossier a pu devenir un lien depuis le plan.
      if (!(await insideForReal(root, item.path))) throw new Error('outside')
      if (item.target === null) await rm(item.path, { force: true })
      else await writeFile(item.path, item.target, { flag: WRITE_NOFOLLOW })
      restored.push(item.path)
    } catch {
      skipped.push(item.path)
    }
  }
  return { restored, skipped }
}
