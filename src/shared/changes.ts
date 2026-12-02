/**
 * Récapitulatif des modifications (fiche 021).
 *
 * - Vue « Conversation » : les diffs ACP des appels d'outil terminés, regroupés par fichier.
 * - Vue « Git » : l'état réel du dossier par rapport au dernier commit (calculé par le main).
 */
import { withSubagentWork, type TranscriptItem } from './transcript'
import { diffStats } from './diff'
import { isDriveAbsolute, windowsWithin } from './windows-paths.ts'

/** Un diff à afficher : `oldText` nul = fichier créé. */
export interface TextChange {
  oldText: string | null
  newText: string
}

export interface ConversationFileChange {
  /** Chemin tel que l'agent l'a donné (absolu en général). */
  path: string
  /**
   * Modifications successives fusionnées quand elles s'enchaînent (le nouveau texte de l'une est
   * l'ancien de la suivante) ; sinon une entrée par modification (extraits).
   */
  diffs: TextChange[]
  created: boolean
  added: number
  removed: number
  /**
   * L'agent a écrit le fichier sans en envoyer le contenu (`diff`) : un outil `edit` abouti qui ne
   * porte que ses `locations` (contrat observé d'OpenCode : `write` sur un fichier existant, fiche
   * 272). Le fichier compte comme modifié, sans diff ni totaux connus (`added`/`removed` à 0).
   */
  unknown?: true
  /**
   * Tout remis par « Annuler » (chasse 1.4, F8) : plus rien de l'agent dans le fichier. Gardé
   * seulement sur demande (`keepRestored`, le panneau, qui le montre « remis ») ; sinon absent.
   */
  restored?: true
}

/**
 * Totaux +/− déjà calculés, par ancien puis nouveau texte : le fil change à chaque morceau de texte
 * reçu, les diffs eux ne changent qu'à la fin d'un outil. Les moins récents sortent en premier
 * (fiche 192) : vider tout le cache au-delà de 300 entrées refaisait, à chaque morceau, tous les
 * diffs d'un fil de plus de 300 modifications. Les textes sont ceux du fil (rien n'est copié), mais
 * le cache les retient après la fermeture du fil : il est borné en entrées et en caractères.
 * Un total tranché par le délai de dernier recours (`exact` faux) n'y entre jamais : il dépend de
 * la charge, et le badge, l'onglet et le bilan doivent dire le même nombre.
 */
interface CachedStats {
  byNew: Map<string, { added: number; removed: number }>
  /** Caractères retenus : l'ancien texte et les nouveaux. */
  chars: number
}
const statsCache = new Map<string, CachedStats>()
const CACHE_ENTRIES = 2000
const CACHE_CHARS = 32 * 1024 * 1024
let cachedChars = 0

/** Vide le cache (tests). */
export function clearStatsCache(): void {
  statsCache.clear()
  cachedChars = 0
}

function statsOf(change: TextChange): { added: number; removed: number } {
  // Fichier créé : tout en ajout, compté sans calcul de diff (et sans cache qui grossirait).
  if (!change.oldText) return diffStats(change.oldText, change.newText)
  const key = change.oldText
  const entry = statsCache.get(key)
  const cached = entry?.byNew.get(change.newText)
  if (entry) {
    // Remis en dernier : le plus récemment servi sort le dernier.
    statsCache.delete(key)
    statsCache.set(key, entry)
  }
  if (cached) return cached
  const { added, removed, exact } = diffStats(change.oldText, change.newText)
  const stats = { added, removed }
  if (!exact) return stats
  const target = entry ?? { byNew: new Map(), chars: key.length }
  if (!entry) {
    statsCache.set(key, target)
    cachedChars += key.length
  }
  target.byNew.set(change.newText, stats)
  target.chars += change.newText.length
  cachedChars += change.newText.length
  while (statsCache.size > CACHE_ENTRIES || (cachedChars > CACHE_CHARS && statsCache.size > 1)) {
    const [oldest, dropped] = statsCache.entries().next().value ?? []
    if (oldest === undefined || !dropped) break
    statsCache.delete(oldest)
    cachedChars -= dropped.chars
  }
  return stats
}

/** Fichiers modifiés par l'agent dans la conversation, dans l'ordre de leur première modification. */
export function conversationChanges(
  items: readonly TranscriptItem[],
  options: { keepRestored?: boolean } = {}
): ConversationFileChange[] {
  const byPath = new Map<string, TextChange[]>()
  // Les modifications d'un sous-agent rangées sous sa carte comptent aussi (fiche 078).
  // Fichiers dont les modifications s'annulent (remis par « Annuler ») : ils sortent de la liste.
  const touched = new Set<string>()
  const add = (path: string, oldText: string | null, newText: string) => {
    if (oldText === newText) return
    const diffs = byPath.get(path) ?? []
    byPath.set(path, diffs)
    touched.add(path)
    const last = diffs.at(-1)
    if (last && oldText !== null && last.newText === oldText) last.newText = newText
    else diffs.push({ oldText, newText })
  }
  for (const item of withSubagentWork(items)) {
    // Un fichier remis par « Annuler » (chasse 1.4, F8) : les comptes partent du disque.
    if (item.kind === 'notice' && item.restored) {
      if (byPath.has(item.restored.path))
        add(item.restored.path, item.restored.oldText, item.restored.newText)
      continue
    }
    // Seuls les outils aboutis ont modifié quelque chose (pas refusés, en attente ou annulés).
    if (item.kind !== 'tool' || item.status !== 'completed') continue
    // Écriture sans contenu (fiche 272) : un outil `edit` abouti sans `diff`, avec ses fichiers dans
    // `locations`. Règle générique, sans regarder le titre ni l'agent.
    if (item.toolKind === 'edit' && !item.content.some((c) => c.type === 'diff')) {
      for (const location of item.locations) {
        if (location.path && !byPath.has(location.path)) byPath.set(location.path, [])
      }
      continue
    }
    for (const content of item.content) {
      if (content.type !== 'diff') continue
      add(content.path, content.oldText ?? null, content.newText)
    }
  }
  return [...byPath].flatMap(([path, all]): ConversationFileChange[] => {
    const diffs = all.filter((d) => d.oldText !== d.newText)
    // Tout remis : absent, ou gardé « remis » à sa place pour le panneau (F8).
    if (diffs.length === 0 && touched.has(path)) {
      return options.keepRestored
        ? [
            {
              path,
              diffs: [],
              created: all[0]?.oldText === null,
              added: 0,
              removed: 0,
              restored: true
            }
          ]
        : []
    }
    let added = 0
    let removed = 0
    for (const change of diffs) {
      const stats = statsOf(change)
      added += stats.added
      removed += stats.removed
    }
    // Règle générique : seul un ancien texte nul est une création (convention de l'app, comme la
    // carte d'outil, `createsFile`). Un `oldText: ""` d'un fichier constaté absent est déjà remis à
    // `null` par le main (fiche 203) ; celui qui reste est un fichier vide existant réécrit.
    if (diffs.length === 0) return [{ path, diffs, created: false, added, removed, unknown: true }]
    return [{ path, diffs, created: diffs[0]?.oldText === null, added, removed }]
  })
}

/**
 * Résultat d'« Annuler cette modification » (fiche 043) : fichier remis en état, déjà dans son état
 * d'avant, modifié depuis par quelqu'un d'autre, hors du dossier, ou écriture impossible.
 */
export type RevertOutcome = 'restored' | 'unchanged' | 'conflict' | 'outside' | 'failed'

/** Totaux pour le raccourci de l'en-tête (« 3 fichiers +12 −4 »). */
export function changesSummary(
  files: readonly { added: number | null; removed: number | null; unknown?: boolean }[]
) {
  return {
    files: files.length,
    added: files.reduce((n, f) => n + (f.added ?? 0), 0),
    removed: files.reduce((n, f) => n + (f.removed ?? 0), 0),
    /** Fichiers écrits sans diff connu (fiche 272) : pas de totaux pour eux. */
    unknown: files.filter((f) => f.unknown).length,
    /** Fichiers binaires (`added` nul) : pas de lignes, jamais « +0 −0 ». */
    binary: files.filter((f) => f.added === null).length
  }
}

/* ----- Vue « Git » ----- */

export type GitFileStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked'

export interface GitFileChange {
  /** Chemin relatif au dossier de la conversation. */
  path: string
  status: GitFileStatus
  /** Ancien chemin (renommage). */
  from?: string
  /** Lignes ajoutées / retirées ; `null` pour un fichier binaire. */
  added: number | null
  removed: number | null
  /** Non fusionné (`UU`, `AA`, `DU`…) : « En conflit », le commit est refusé. */
  conflict?: true
}

export interface GitChanges {
  /** Racine du dépôt. */
  root: string
  /** Branche courante (absente : HEAD détachée ou dépôt sans commit). */
  branch?: string
  /** Commit extrait (absent : dépôt sans commit) ; rattache les gestes de la vue Git (fiche 312, R1). */
  head?: string
  files: GitFileChange[]
  /** Nombre réel de fichiers quand la liste s'arrête à 500 (fiche 312, E4) ; absent sinon. */
  total?: number
}

/** Contenus d'un fichier avant (dernier commit) et après (disque), pour le diff. */
/** Lignes de diff (ajoutées + retirées) montrées d'office pour un gros fichier (chasse 1.4, F11). */
export const MAX_DIFF_LINES = 5000

export interface GitFileDiff {
  oldText: string | null
  newText: string | null
  binary?: boolean
  /** Gros fichier au diff long (chasse 1.4, F11) : pas montré d'office ; sa taille, son diff. */
  tooLarge?: boolean
  /** Taille du fichier (octets, le plus gros des deux côtés), quand il est trop gros. */
  size?: number
  /** Lignes du diff (ajoutées + retirées), quand git les a comptées. */
  diffLines?: number
  /** « Afficher quand même » possible (sous `FORCE_DIFF_BYTES`). */
  forcible?: true
  /**
   * Diff d'une portée relue (`until`, fiche 267) : le fichier sur le disque n'est plus la version
   * relue (corrigé depuis, par exemple).
   */
  changedSince?: true
  /**
   * La plage relue n'existe plus dans le dépôt (historique réécrit) : le diff est celui du fichier
   * contre `HEAD` (revue QA de la fiche 267).
   */
  rangeMissing?: true
}

/** Dossier et nom, pour l'affichage d'une ligne de la liste. */
export function splitPath(path: string): { dir: string; name: string } {
  const i = path.lastIndexOf('/')
  return i < 0 ? { dir: '', name: path } : { dir: path.slice(0, i + 1), name: path.slice(i + 1) }
}

/** Chemin montré relatif au dossier de travail quand il y est. */
export function relativeTo(workspace: string | undefined, path: string): string {
  if (!workspace) return path
  // Dossier Windows (fiche 229) : sans casse, `\` ou `/` ; le reste garde son orthographe.
  if (isDriveAbsolute(workspace)) {
    const base = workspace.replace(/[\\/]+$/, '')
    return isDriveAbsolute(path) && windowsWithin(path, base) && path.length > base.length
      ? path.slice(base.length + 1)
      : path
  }
  const root = workspace.endsWith('/') ? workspace : `${workspace}/`
  return path.startsWith(root) ? path.slice(root.length) : path
}

/**
 * Arguments de `changes:gitFile` : la conversation, le fichier, son ancien chemin (renommé), un
 * point de comparaison autre que `HEAD` (`since`, relecture d'une branche ou d'un commit, fiche 265)
 * et la fin d'une portée relue (`until`, fiche 267) : la version de ce commit plutôt que le disque.
 */
export type GitFileArgs = [
  id: string,
  path: string,
  from?: string | null,
  since?: string,
  until?: string,
  /** « Afficher quand même » un gros fichier (chasse 1.4, F11). */
  options?: { force?: boolean }
]
