/**
 * Vue Git de Modifications (fiche 312, V1 « le pupitre ») : le rangement des fichiers par état ou
 * par dossier, la coupe d'un chemin au milieu, la petite barre de taille. Pur, sans React : le
 * renderer s'en sert, les essais aussi.
 */

/** Ce que la vue sait d'un fichier (statut de `git status`). */
export interface GitListed {
  path: string
  status: 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked'
  /** Non fusionné (chasse dev 1.4, F2) : section « En conflit », en tête. */
  conflict?: boolean | undefined
}

/**
 * Les sections du mode État, dans cet ordre ; une section vide n'est pas rendue. « Renommés » est à
 * part (fiche 327, inc. 2, maquette A).
 */
export type GitState = 'conflict' | 'modified' | 'renamed' | 'new' | 'deleted'
export const GIT_STATES: readonly GitState[] = ['conflict', 'modified', 'renamed', 'new', 'deleted']

/** La vue ne liste pas plus de fichiers (`MAX_FILES` du main) : au-delà, plus aucun « tout » (E4). */
export const MAX_LISTED = 500

/** Section d'un fichier : un non suivi est un nouveau ; un conflit passe avant tout. */
export function stateOf(file: Pick<GitListed, 'status' | 'conflict'>): GitState {
  if (file.conflict) return 'conflict'
  if (file.status === 'added' || file.status === 'untracked') return 'new'
  if (file.status === 'deleted') return 'deleted'
  if (file.status === 'renamed') return 'renamed'
  return 'modified'
}

/** Une section de la liste : un état, ou un dossier (`''` : la racine). */
export interface GitSection<F extends GitListed> {
  key: string
  kind: 'state' | 'folder'
  /** Section du mode État. */
  state?: GitState
  /** Dossier du mode Dossier, avec sa barre finale (`src/panel/`), `''` pour la racine. */
  dir?: string
  files: F[]
}

/** Dossier d'un chemin, avec sa barre finale ; `''` à la racine. */
export function dirOf(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash + 1)
}

/** Nom d'un chemin. */
export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/**
 * Ordre naturel (revue de l'inc. 2 de la fiche 327, M1) : `module2` avant `module10`, sans tenir
 * compte de la casse, comme le Finder et la maquette A.
 */
export const naturalCompare = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

const byPath = <F extends GitListed>(files: readonly F[]): F[] =>
  [...files].sort((a, b) => naturalCompare(a.path, b.path))

/** Mode État : En conflit, Modifiés, Renommés, Nouveaux, Supprimés ; une section vide n'est pas rendue. */
export function sectionsByState<F extends GitListed>(files: readonly F[]): GitSection<F>[] {
  const sorted = byPath(files)
  return GIT_STATES.map((state) => ({
    key: `state:${state}`,
    kind: 'state' as const,
    state,
    files: sorted.filter((f) => stateOf(f) === state)
  })).filter((s) => s.files.length > 0)
}

/** Mode Dossier : un titre plat par dossier, la racine d'abord, puis l'ordre alphabétique. */
export function sectionsByFolder<F extends GitListed>(files: readonly F[]): GitSection<F>[] {
  const groups = new Map<string, F[]>()
  for (const file of byPath(files)) {
    const dir = dirOf(file.path)
    const list = groups.get(dir)
    if (list) list.push(file)
    else groups.set(dir, [file])
  }
  return [...groups.keys()]
    .sort((a, b) => (a === '' ? -1 : b === '' ? 1 : naturalCompare(a, b)))
    .map((dir) => ({
      key: `dir:${dir}`,
      kind: 'folder' as const,
      dir,
      files: groups.get(dir) ?? []
    }))
}

/**
 * Chemin de dossier coupé **au milieu** (fiche 312, S1) : le premier dossier, « … », puis autant de
 * derniers dossiers que `fits` en accepte (`packages/…/src/`). `fits` dit si un texte tient dans la
 * largeur **mesurée** : un chemin qui tient reste entier, rien n'est coupé d'avance. Faute de mieux,
 * la forme la plus courte.
 */
export function middleCut(dir: string, fits: (text: string) => boolean): string {
  if (!dir || fits(dir)) return dir
  const trailing = dir.endsWith('/')
  const parts = dir.split('/').filter(Boolean)
  const end = trailing ? '/' : ''
  // Un chemin de fichier (fiche 325, revue B : l'ancien nom d'un renommage) : coupé entre ses
  // dossiers d'abord, puis au milieu de son nom en dernier recours, plutôt que « … » seul. Un
  // dossier (« …/ » final) garde la règle d'avant.
  if (!trailing) {
    const name = parts[parts.length - 1] ?? ''
    if (parts.length > 1) {
      const byFolders = middleCut(`${dir}/`, (d) => fits(d.slice(0, -1))).slice(0, -1)
      if (fits(byFolders)) return byFolders
    }
    const prefix = parts.length > 1 ? '…/' : ''
    for (let keep = name.length - 1; keep >= 4; keep--) {
      const head = name.slice(0, Math.ceil(keep / 2))
      const candidate = `${prefix}${head}…${name.slice(name.length - Math.floor(keep / 2))}`
      if (fits(candidate)) return candidate
    }
    return parts.length > 1 ? `…/${name}` : dir
  }
  if (parts.length < 2) return dir
  const first = parts[0] ?? ''
  const candidates: string[] = []
  // Du plus long au plus court : premier/…/x/y/, premier/…/y/, puis …/y/.
  for (let keep = parts.length - 2; keep >= 1; keep--) {
    candidates.push(`${first}/…/${parts.slice(parts.length - keep).join('/')}${end}`)
  }
  candidates.push(`…/${parts[parts.length - 1] ?? ''}${end}`)
  return candidates.find(fits) ?? candidates[candidates.length - 1] ?? dir
}

/** Cases de la petite barre de taille : ajouts, puis retraits, sur 5 (échelle log, comme GitHub). */
export function sizeBar(
  added: number | null,
  removed: number | null
): { added: number; removed: number } {
  const a = added ?? 0
  const r = removed ?? 0
  const total = a + r
  if (added === null || total === 0) return { added: 0, removed: 0 }
  const cells = Math.min(5, Math.max(1, Math.round(Math.log2(total + 1))))
  const plus = Math.round((a / total) * cells)
  return { added: plus, removed: cells - plus }
}

/** Fichiers apparus depuis l'ouverture de la vue (E3) : absents de `seen`. */
export function appeared(files: readonly GitListed[], seen: ReadonlySet<string>): Set<string> {
  return new Set(files.filter((f) => !seen.has(f.path)).map((f) => f.path))
}

/**
 * Les cases cochées qui existent encore : un fichier parti (commité ailleurs) n'y reste pas. Un
 * fichier en conflit non plus : il ne se committe pas, aucun geste ne le coche (fiche 327, inc. 1).
 */
export function pruneChecked(
  checked: ReadonlySet<string>,
  files: readonly GitListed[]
): ReadonlySet<string> {
  const present = new Set(files.filter((f) => !f.conflict).map((f) => f.path))
  const kept = [...checked].filter((p) => present.has(p))
  return kept.length === checked.size ? checked : new Set(kept)
}

/** Ces chemins cochés (`on`) ou décochés, les autres inchangés. */
export function setChecked(
  checked: ReadonlySet<string>,
  paths: readonly string[],
  on: boolean
): ReadonlySet<string> {
  const next = new Set(checked)
  for (const path of paths) {
    if (on) next.add(path)
    else next.delete(path)
  }
  return next
}

/** Case d'une section : tout, rien, ou une partie de ses fichiers cochés. */
export function sectionCheck(
  section: GitSection<GitListed>,
  checked: ReadonlySet<string>
): 'all' | 'some' | 'none' {
  const count = section.files.filter((f) => checked.has(f.path)).length
  return count === 0 ? 'none' : count === section.files.length ? 'all' : 'some'
}

/**
 * Cocher toute une section (sa case) : jamais au-delà de la limite de la liste (E4) — rien ne part
 * sans avoir été vu. Rien n'est jamais replié (fiche 327, inc. 2) : tout ce qui est listé est affiché.
 */
export const bulkAllowed = (truncated: boolean): boolean => !truncated
