/**
 * Pose et retrait des skills Office dans le dossier d'une discussion (fiche 296, ADR-0079) :
 * `<dossier>/.agents/skills/<skill>/`, copie exacte de celle livrée avec l'app, remise à chaque
 * lancement de l'agent (un fichier changé par l'agent est remis), retirée quand les skills sont
 * désactivés.
 *
 * Sûreté (les dossiers d'une discussion sont tenus par Bobine, mais l'agent y écrit) :
 * - `.agents` et `.agents/skills` doivent être de vrais dossiers : un lien symbolique n'est jamais
 *   suivi (rien n'est posé, le journal le dit), et le vrai chemin de `.agents/skills` doit être
 *   dans le vrai chemin du dossier de la discussion ;
 * - un skill est « à Bobine » seulement s'il porte sa marque (`.bobine-office-skill`, fichier vide
 *   dont seule l'existence compte). Un dossier du même nom sans marque n'est **ni lu, ni modifié,
 *   ni retiré** : il est rendu dans `kept` (état « même nom ») ;
 * - la copie se fait dans un dossier neuf (`mkdir` qui échoue s'il existe), fichier par fichier
 *   sans écraser (`COPYFILE_EXCL`), puis remplace l'ancienne par un renommage ;
 * - jamais d'exception : une erreur est écrite au journal, l'agent démarre quand même.
 */
import { randomBytes } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  constants,
  copyFileSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  type Stats
} from 'node:fs'
import { join, relative, sep } from 'node:path'
import { OFFICE_SKILLS, type OfficeSkill } from '@shared/office-skills'
import { log } from '../log'

/** Marque d'un skill posé par Bobine : seule son existence compte, elle n'est jamais lue. */
export const PLACED_MARK = '.bobine-office-skill'

/** Préfixe des dossiers de travail (copie en cours, ancienne copie) dans `.agents/skills`. */
const WORK_PREFIX = '.bobine-'

/**
 * Nom exact d'un dossier de travail de Bobine : seuls ceux-là sont repris après un arrêt brutal ;
 * un `.bobine-…` de l'utilisateur n'est jamais touché.
 */
const WORK_NAME = /^\.bobine-(new|old)-(docx|xlsx|pptx|pdf)-\d+-[0-9a-f]{8}$/

/**
 * Marque d'un dossier (`.agents`, `.agents/skills`) que Bobine a créé : seul un dossier marqué, et
 * vide de tout le reste, est retiré avec les skills. Un dossier de l'utilisateur ne l'est jamais.
 */
export const CREATED_MARK = '.bobine-office-created'

/** Ce que la pose a fait. */
export interface PlaceOutcome {
  /** Skills posés ou remis (copie changée ou absente). */
  placed: OfficeSkill[]
  /** Skills déjà conformes. */
  unchanged: OfficeSkill[]
  /** Un dossier du même nom, sans la marque de Bobine : laissé tel quel, jamais lu. */
  kept: OfficeSkill[]
  /** Rien n'a pu être posé, et pourquoi (journal). */
  refused?: string
}

const lstatOrUndefined = (path: string): Stats | undefined => {
  try {
    return lstatSync(path)
  } catch {
    return undefined
  }
}

const isRealDir = (stat: Stats | undefined): boolean => !!stat?.isDirectory()

/**
 * `<dossier>/.agents/skills`, créé au besoin, s'il est sûr d'y écrire ; sinon la raison. `create`
 * faux (retrait) : jamais créé.
 */
function skillsDir(folder: string, create: boolean): { dir: string } | { refused: string } {
  const root = lstatOrUndefined(folder)
  if (!isRealDir(root)) return { refused: 'dossier de la discussion absent ou pas un dossier' }
  let dir = folder
  for (const part of ['.agents', 'skills']) {
    dir = join(dir, part)
    const stat = lstatOrUndefined(dir)
    if (!stat) {
      if (!create) return { refused: `${part} absent` }
      mkdirSync(dir)
      closeSync(openSync(join(dir, CREATED_MARK), 'wx'))
      continue
    }
    // Un lien symbolique (ou un fichier) à la place du dossier : jamais suivi.
    if (stat.isSymbolicLink() || !stat.isDirectory())
      return { refused: `${part} n'est pas un dossier` }
  }
  const expected = join(realpathSync(folder), '.agents', 'skills')
  if (realpathSync(dir) !== expected) return { refused: '.agents/skills hors du dossier' }
  return { dir }
}

/** Le skill de ce nom est-il à Bobine (marque présente, dossier réel) ? */
function placedByBobine(target: string): boolean | undefined {
  const stat = lstatOrUndefined(target)
  if (!stat) return undefined
  if (stat.isSymbolicLink() || !stat.isDirectory()) return false
  return lstatOrUndefined(join(target, PLACED_MARK))?.isFile() ?? false
}

/**
 * Ce que Bobine a posé dans le dossier d'une discussion et repose à chaque lancement de l'agent :
 * `rel`, chemin sous `folder`, est un skill marqué de `.agents/skills`, un dossier de travail d'une
 * pose, ou `.agents` / `.agents/skills` créés par Bobine qui ne contiennent rien d'autre. Ce que
 * l'utilisateur ou l'agent y a mis n'en est jamais (sauvegarde du profil, chasse 1.3).
 */
export function reposedByBobine(folder: string, rel: readonly string[]): boolean {
  const [agents, skills, name, ...deeper] = rel
  if (agents !== '.agents' || deeper.length > 0) return false
  if (skills !== undefined && skills !== 'skills') return false
  const dir = join(folder, ...rel)
  if (!isRealDir(lstatOrUndefined(dir))) return false
  if (name !== undefined) return WORK_NAME.test(name) || placedByBobine(dir) === true
  if (!lstatOrUndefined(join(dir, CREATED_MARK))?.isFile()) return false
  return readdirSync(dir).every(
    (entry) => entry === CREATED_MARK || reposedByBobine(folder, [...rel, entry])
  )
}

/** Fichiers d'un dossier (chemins relatifs, séparateur `/`), en refusant tout lien symbolique. */
function filesOf(dir: string, base = dir): Map<string, Stats> | undefined {
  const files = new Map<string, Stats>()
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) return undefined
    if (stat.isDirectory()) {
      const inner = filesOf(path, base)
      if (!inner) return undefined
      for (const [key, value] of inner) files.set(key, value)
    } else if (stat.isFile()) {
      files.set(relative(base, path).split(sep).join('/'), stat)
    } else {
      return undefined
    }
  }
  return files
}

const executable = (stat: Stats): boolean => (stat.mode & 0o111) !== 0

/** La copie posée est-elle exactement celle livrée (mêmes fichiers, contenus, droits d'exécution) ? */
function sameAsBundle(source: string, target: string): boolean {
  const wanted = filesOf(source)
  const placed = filesOf(target)
  if (!wanted || !placed) return false
  placed.delete(PLACED_MARK)
  if (placed.size !== wanted.size) return false
  for (const [name, stat] of wanted) {
    const other = placed.get(name)
    if (!other || other.size !== stat.size || executable(other) !== executable(stat)) return false
    if (!readFileSync(join(source, name)).equals(readFileSync(join(target, name)))) return false
  }
  return true
}

/** Copie d'un dossier livré dans `target`, qui ne doit pas exister ; rien n'est écrasé. */
function copyTree(source: string, target: string): void {
  mkdirSync(target)
  for (const name of readdirSync(source)) {
    const from = join(source, name)
    const to = join(target, name)
    const stat = statSync(from)
    if (stat.isDirectory()) copyTree(from, to)
    else if (stat.isFile()) {
      copyFileSync(from, to, constants.COPYFILE_EXCL)
      chmodSync(to, executable(stat) ? 0o755 : 0o644)
    }
  }
}

const workName = (what: string, skill: string): string =>
  `${WORK_PREFIX}${what}-${skill}-${process.pid}-${randomBytes(4).toString('hex')}`

/** Pose (ou remet) un skill dans `dir` ; l'ancienne copie de Bobine est remplacée d'un coup. */
function install(bundle: string, dir: string, skill: OfficeSkill, replace: boolean): void {
  const fresh = join(dir, workName('new', skill))
  try {
    copyTree(join(bundle, skill), fresh)
    closeSync(openSync(join(fresh, PLACED_MARK), 'wx'))
  } catch (error) {
    rmSync(fresh, { recursive: true, force: true })
    throw error
  }
  const target = join(dir, skill)
  if (!replace) {
    renameSync(fresh, target)
    return
  }
  const old = join(dir, workName('old', skill))
  renameSync(target, old)
  try {
    renameSync(fresh, target)
  } catch (error) {
    renameSync(old, target)
    rmSync(fresh, { recursive: true, force: true })
    throw error
  }
  rmSync(old, { recursive: true, force: true })
}

/** Dossiers de travail laissés par un arrêt brutal (copie à moitié faite) : retirés. */
function sweepWork(dir: string): void {
  for (const name of readdirSync(dir)) {
    if (!WORK_NAME.test(name)) continue
    const path = join(dir, name)
    if (isRealDir(lstatOrUndefined(path))) rmSync(path, { recursive: true, force: true })
  }
}

/**
 * Pose les quatre skills livrés (`bundle`, un dossier par skill) dans le dossier de la discussion.
 * Ne lève jamais : une erreur donne `refused`.
 */
export function placeOfficeSkills(folder: string, bundle: string): PlaceOutcome {
  const outcome: PlaceOutcome = { placed: [], unchanged: [], kept: [] }
  try {
    const found = skillsDir(folder, true)
    if ('refused' in found) {
      log.warn(`Skills Office non posés : ${found.refused}`)
      return { ...outcome, refused: found.refused }
    }
    sweepWork(found.dir)
    for (const skill of OFFICE_SKILLS) {
      const target = join(found.dir, skill)
      const ours = placedByBobine(target)
      if (ours === false) outcome.kept.push(skill)
      else if (ours && sameAsBundle(join(bundle, skill), target)) outcome.unchanged.push(skill)
      else {
        install(bundle, found.dir, skill, ours === true)
        outcome.placed.push(skill)
      }
    }
    if (outcome.kept.length) {
      log.info(`Skills Office du même nom laissés dans la discussion : ${outcome.kept.join(', ')}`)
    }
    return outcome
  } catch (error) {
    log.warn('Skills Office non posés :', error)
    return { ...outcome, refused: 'erreur' }
  }
}

/** Dossier créé par Bobine (marqué) et vide de tout le reste : retiré ; sinon laissé. */
function removeIfOursAndEmpty(dir: string): void {
  const mark = join(dir, CREATED_MARK)
  if (!lstatOrUndefined(mark)?.isFile()) return
  const rest = readdirSync(dir).filter((name) => name !== CREATED_MARK)
  if (rest.length > 0) return
  rmSync(mark, { force: true })
  try {
    rmdirSync(dir)
  } catch {
    // Quelque chose y est arrivé entre-temps : laissé.
  }
}

/**
 * Retire les skills posés par Bobine (marqués) ; un dossier du même nom sans marque reste. Puis
 * `.agents/skills` et `.agents`, seulement si Bobine les a créés et qu'ils sont vides. Rien n'a
 * jamais été posé : rien n'est écrit ni supprimé. Ne lève jamais.
 */
export function removeOfficeSkills(folder: string): OfficeSkill[] {
  const removed: OfficeSkill[] = []
  try {
    const found = skillsDir(folder, false)
    if ('refused' in found) return removed
    // Dossiers de travail repris seulement là où Bobine a posé quelque chose (dossier créé par
    // elle, ou un skill marqué) : jamais activés, rien n'est touché.
    const ours =
      !!lstatOrUndefined(join(found.dir, CREATED_MARK))?.isFile() ||
      OFFICE_SKILLS.some((skill) => placedByBobine(join(found.dir, skill)) === true)
    if (ours) sweepWork(found.dir)
    for (const skill of OFFICE_SKILLS) {
      const target = join(found.dir, skill)
      if (placedByBobine(target) !== true) continue
      rmSync(target, { recursive: true, force: true })
      removed.push(skill)
    }
    for (const dir of [found.dir, join(folder, '.agents')]) removeIfOursAndEmpty(dir)
  } catch (error) {
    log.warn('Skills Office non retirés :', error)
  }
  return removed
}
