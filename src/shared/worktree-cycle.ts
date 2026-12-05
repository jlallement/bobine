/**
 * Cycle d'un worktree (fiche 110) : ce que le renderer montre et demande, et le message de commit
 * proposé, calculé sans l'agent. Fiche 329 (ADR-0085) : Bobine ne fusionne plus.
 */
import type { ConversationsState } from './agent'

/** État d'un worktree pour la barre de la vue « Git » de l'onglet Modifications. */
/**
 * Le reste de ce qu'une suppression emporterait (fiche 316) : commits abandonnés que seul le journal
 * du worktree retient, commits d'une PR fusionnée que plus rien ne garde ici, commits des
 * sous-modules, dossiers régénérables (`node_modules/`…) effacés aussi.
 */
export interface LossDetail {
  abandoned: number
  prOnly: number
  /** Par sous-module : commits, et fichiers modifiés ou ignorés (revue A v3 P2). */
  submodules: { path: string; count: number; files: number }[]
  /** Dépôts git imbriqués non déclarés et leurs commits (revue A v3 P3). */
  repos: { path: string; commits: number }[]
  regenerable: string[]
}

export interface WorktreeCycleView {
  /** Titre de la conversation (message de commit et PR proposés). */
  title: string
  branch: string
  path: string
  root: string
  /** Commit de départ : hash court, branche de base, date (ISO) et sujet quand ils sont connus. */
  base: string
  baseShort: string
  baseBranch: string
  baseDate?: string
  baseSubject?: string
  /** Modifications non commitées du dossier d'origine à la création : pas dans le worktree. */
  dirtyAtStart?: number
  /**
   * Les mêmes, relues à chaque vue (fiche 325), comptées comme le refus de fusion ; absent si
   * illisible. C'est ce que dit le bandeau : l'instantané `dirtyAtStart` reste pour le fil.
   */
  originDirty?: number
  /** Fichiers modifiés ou nouveaux, pas encore commités. */
  dirty: number
  /** Commits de la branche que la base n'a pas, et l'inverse. */
  /** Tête du worktree relue (revue finale C de la 316, F2 : « Défaire » seulement sur elle). */
  head?: string
  ahead: number
  behind: number
  /** Sujets des commits de la branche que la base n'a pas (les plus récents d'abord). */
  commits: string[]
  /** La base contient tout le travail de la branche (fusionnée par l'agent ou à la main). */
  merged: boolean
  /**
   * Fiche 301 : la branche de base n'existe plus (renommée, supprimée) ; ni « fusionnée », ni
   * fusion à demander.
   */
  baseMissing?: true
  /**
   * Fiche 316 : parti d'une HEAD détachée (`baseBranch` vide) ; pas de fusion à demander, compté
   * depuis le commit de départ.
   */
  detachedStart?: true
  /**
   * Fiche 316 : l'agent a changé (ou renommé) la branche extraite dans le worktree ; `branch` est
   * celle vraiment extraite, `from` celle que Bobine a créée (et que « Nettoyer » supprime).
   */
  moved?: { from: string; gone?: true }
  /** Fiche 316 : la tête du worktree n'est sur aucune branche ; pas de fusion à demander. */
  headDetached?: true
  /** Commits faits sur cette tête détachée, sur aucune branche (revue C, H3). */
  detachedCommits?: number
  /** Revue C, F4 : le tour en cours est celui d'une autre conversation du worktree : son titre. */
  turnBy?: string
  /** Revue C, M6 : les conversations qui partent de ce worktree ; « Nettoyer » attend. */
  dependents?: string[]
  /** Fiche 316 : une autre conversation travaille dans ce worktree (« Repartir ») : son titre. */
  sharedWith?: string
  /** Fichiers ou dossiers ignorés que « Nettoyer » effacerait (`.env.local`…, fiche 316). */
  ignored?: number
  /** Leurs noms, cités tels quels (revue C, M1). */
  ignoredNames?: string[]
  /**
   * Empreinte de ce que « Nettoyer » emporterait (revue B, P1-1) : renvoyée avec la confirmation,
   * exigée identique au moment de supprimer.
   */
  lossPrint?: string
  /** L'empreinte par partie (`lossParts`) : une relecture qui ne fait que retirer se confirme. */
  lossParts?: Record<string, string>
  /** Le reste de ce qui serait perdu (fiche 316). */
  lossDetail?: LossDetail
  /** Commits de la branche que « Nettoyer » perdrait : gardés par aucune autre référence (fiche 301). */
  lost?: number
  /** Fiche 289 : son agent travaille (tour en cours) ; commit et fusion attendent la fin du tour. */
  turn?: true
}

export interface CommitOutcome {
  hash: string
  short: string
  /**
   * Fichiers entrés dans le commit sans avoir été cochés (crochet `pre-commit` qui en ajoute, revue
   * A) : dits à l'utilisateur.
   */
  extra?: string[]
}

/** Worktree de Bobine sans conversation (supprimée sans cocher « Supprimer aussi le worktree »). */
export interface OrphanWorktree {
  root: string
  path: string
  branch: string
  dirty: number
  /** Commits que seule cette branche (ou la tête du worktree, fiche 316) garde, perdus avec elle. */
  ahead: number
  /** Fichiers ou dossiers ignorés effacés avec lui (fiche 316). */
  ignored: number
  /** Leurs noms, cités tels quels (revue C, M1). */
  ignoredNames?: string[]
  /** Empreinte de ce qui est montré : renvoyée avec « Nettoyer », exigée identique (revue B). */
  print: string
  /** Compte illisible : montré, mais la suppression est refusée (revue B, P3-3). */
  unreadable?: true
  /**
   * Effacement interrompu (revue finale C 2, G1) : un worktree déjà nettoyé, mis de côté
   * (`.worktrees/.bobine-purge-*`), dont l'effacement n'a pas fini ; « Reprendre » le finit.
   */
  purge?: true
  /**
   * Effacement interrompu que Bobine refuse de reprendre (revues A et C de l'incrément 3) : un lien,
   * un dossier hors de `.worktrees`, ou un worktree que git enregistre encore (verrouillé).
   */
  purgeBlocked?: 'name' | 'link' | 'outside' | 'registered' | 'unreadable'
  /**
   * Revue C de 3 bis (J2) : la place où git attend ce worktree verrouillé ; libre, « Remettre à sa
   * place » l'y renomme ; prise (`purgeHomeTaken`), seul « Ouvrir le dossier » est proposé.
   */
  purgeHome?: string
  purgeHomeTaken?: true
  /** Revue C (G5) : l'effacement tourne (gros dossier, après la file) ; montré « en cours ». */
  purgeErasing?: true
}

/**
 * Ce qui désigne un orphelin à nettoyer (« Nettoyer », Réglages › Données), avec les comptes que
 * l'utilisateur a vus (fiche 316) : au moment de supprimer, plus que cela est refusé.
 */
/** Geste sur un worktree mis de côté (Réglages › Données, fiche 316). */
export type AsideAction = 'restore' | 'reveal'

export type OrphanRef = Pick<OrphanWorktree, 'root' | 'path' | 'branch'> &
  Partial<Pick<OrphanWorktree, 'print' | 'purge'>>

/** Un fichier à committer, tel que la vue « Git » le liste. */
export interface CommitFile {
  path: string
  status: 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked'
  /**
   * Ancien chemin d'un renommage (fiche 325), pour l'affichage seulement : le commit le reprend de
   * git (`renamedFrom`), jamais de ce champ.
   */
  from?: string
}

const DOC_FILE = /(^|\/)(docs?|doc)\/|\.(md|mdx|markdown|txt|rst|adoc)$/i
const TEST_FILE = /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|rb)$/i
const FIX_TITLE = /\b(fix|fixe|bug|corrig|répar|repar|crash|erreur|error|plant)/i
const SUBJECT_MAX = 60
const BODY_FILES_MAX = 20

/** Fichiers de secrets connus, par leur nom entier (fiche 249, audit SEC-6). */
const SECRET_NAMES =
  /^(\.env.*|\.npmrc|\.netrc|_netrc|\.pypirc|credentials\.json|service-account.*\.json)$/i
/**
 * Clés SSH (`id_rsa`, `id_ed25519`, `id_ecdsa`…, sans extension pour la clé privée). Le `.pub`
 * reste signalé, comme `id_rsa*` avant : une étiquette de trop vaut mieux qu'une clé manquée.
 */
const SSH_PRIVATE_KEY = /^id_(rsa|dsa|ecdsa|ed25519)/i
/** Extensions de clés et de magasins de certificats. */
const SECRET_EXTENSIONS = /\.(pem|key|p12|pfx|jks|keystore)$/i

/**
 * Nom qui ressemble à un fichier de secrets (fiches 244, 249) : `.env*`, `.npmrc`, `.netrc`,
 * `.pypirc`, `credentials.json`, `service-account*.json`, clés SSH privées, `*.pem`, `*.key`,
 * `*.p12`, `*.pfx`, `*.jks`, `*.keystore`. Seulement une étiquette « secret ? » dans la liste à
 * cocher : le fichier reste coché (décision Q2 de la fiche 244).
 */
export function looksSecret(path: string): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1)
  return SECRET_NAMES.test(name) || SSH_PRIVATE_KEY.test(name) || SECRET_EXTENSIONS.test(name)
}

/** Type Conventional Commits deviné : docs, test, fix, sinon feat. */
export function commitType(title: string, files: readonly CommitFile[]): string {
  if (files.length > 0 && files.every((f) => DOC_FILE.test(f.path))) return 'docs'
  if (files.length > 0 && files.every((f) => TEST_FILE.test(f.path))) return 'test'
  if (FIX_TITLE.test(title)) return 'fix'
  return 'feat'
}

/**
 * Mots qui n'achèvent pas une phrase : articles, prépositions, conjonctions (français, anglais).
 * Un sujet coupé ne finit pas sur eux (C14 : « …à confier chacun à une »).
 */
const DANGLING_WORDS = new Set(
  (
    'le la les l un une des du de d à au aux en et ou ni mais que qu dans sur sous par pour avec sans ' +
    'chez vers ce cet cette ces son sa ses leur leurs mon ma mes ton ta tes ' +
    'the a an of to in on at by for with and or but as from into'
  ).split(' ')
)

/** Dernier mot d'un sujet, sans l'apostrophe d'élision (« l’ » → « l »). */
const lastWord = (text: string) => /([\p{L}\p{N}]+)['’]?$/u.exec(text)?.[1]?.toLowerCase() ?? ''

/**
 * Sujet d'un commit tiré du titre : minuscule initiale, sans point final, coupé à une limite de mot
 * (jamais au milieu d'un mot, jamais sur un article ou une préposition) et terminé par « … » quand
 * il est coupé.
 */
export function commitSubject(title: string): string {
  let subject = title
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.…]+$/, '')
  // Titre encore automatique (« Nouvelle conversation ») ou vide : un sujet neutre.
  if (!subject) return 'update files'
  subject = subject.charAt(0).toLowerCase() + subject.slice(1)
  if (subject.length <= SUBJECT_MAX) return subject
  // Une place pour le « … » : la coupe tombe sur la limite d'un mot, pas dedans.
  const room = subject.slice(0, SUBJECT_MAX - 1)
  const atBoundary = subject.charAt(SUBJECT_MAX - 1) === ' '
  let cut = atBoundary ? room : room.slice(0, Math.max(room.lastIndexOf(' '), 0))
  // Pas de mot outil en bout de phrase, ni de ponctuation qui pendouille.
  for (;;) {
    const trimmed = cut.replace(/[\s,;:(–—-]+$/, '')
    const space = trimmed.lastIndexOf(' ')
    if (space <= 0 || !DANGLING_WORDS.has(lastWord(trimmed))) {
      cut = trimmed
      break
    }
    cut = trimmed.slice(0, space)
  }
  // Un seul mot sans espace (identifiant, texte sans espaces) : coupé tel quel, faute de mieux.
  if (!cut) cut = room.replace(/[\s,;:]+$/, '')
  return `${cut}…`
}

/**
 * Sujet qui ne promet que ce que le commit contient (0.11, D4) : le titre de la conversation s'il
 * tient en entier (court, il dit l'intention) ; sinon, coupé, il annoncerait plus ou autre chose
 * que les fichiers cochés : un résumé de ces fichiers.
 */
export function honestSubject(title: string, files: readonly CommitFile[]): string {
  const clean = title
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.…]+$/, '')
  if (files.length === 0 || (clean && clean.length <= SUBJECT_MAX)) return commitSubject(title)
  return filesSubject(files)
}

/** « update a.ts », « add a.ts and b.ts », « update 5 files in src/panel ». */
export function filesSubject(files: readonly CommitFile[]): string {
  const isNew = (f: CommitFile) => f.status === 'added' || f.status === 'untracked'
  const verb = files.every(isNew)
    ? 'add'
    : files.every((f) => f.status === 'deleted')
      ? 'remove'
      : 'update'
  const names = [...new Set(files.map((f) => f.path.split('/').pop() ?? f.path))]
  if (names.length <= 3) {
    const listed =
      names.length === 1
        ? names[0]
        : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    const subject = `${verb} ${listed}`
    if (subject.length <= SUBJECT_MAX) return subject
  }
  const counted = `${verb} ${files.length} files`
  const dir = commonDirectory(files.map((f) => f.path))
  const inDir = dir ? `${counted} in ${dir}` : counted
  return inDir.length <= SUBJECT_MAX ? inDir : counted
}

/** Dossier commun à ces chemins (`src/panel`), ou rien. */
function commonDirectory(paths: readonly string[]): string {
  const dirs = paths.map((p) => p.split('/').slice(0, -1))
  const first = dirs[0] ?? []
  let length = first.length
  for (const dir of dirs) {
    let same = 0
    while (same < Math.min(length, dir.length) && dir[same] === first[same]) same++
    length = same
  }
  return first.slice(0, length).join('/')
}

/**
 * Message de commit proposé (fiche 110) : `type: sujet`, puis la liste des fichiers. Générique,
 * sans appel à l'agent ; l'utilisateur le retouche avant de committer.
 */
export function proposeCommitMessage(title: string, files: readonly CommitFile[]): string {
  const subject = `${commitType(title, files)}: ${honestSubject(title, files)}`
  if (files.length === 0) return subject
  const lines = files.slice(0, BODY_FILES_MAX).map((f) => `- ${f.path}${fileNote(f)}`)
  if (files.length > BODY_FILES_MAX) lines.push(`- … and ${files.length - BODY_FILES_MAX} more`)
  return `${subject}\n\n${lines.join('\n')}`
}

function fileNote(file: CommitFile): string {
  switch (file.status) {
    case 'added':
    case 'untracked':
      return ' (new)'
    case 'deleted':
      return ' (deleted)'
    case 'renamed':
      return ' (renamed)'
    default:
      return ''
  }
}

/** Hash court (7 caractères) d'un commit. */
export const shortHash = (hash: string): string => hash.slice(0, 7)

/**
 * Départ d'un worktree, posé en tête de son fil (fiche 110 ; une seule carte depuis la fiche 117) :
 * branche et commit de départ, et les modifications non commitées du dossier d'origine, qui n'y
 * sont pas.
 */
export interface WorktreeStart {
  /** Branche de départ ; absente : HEAD détachée. */
  branch?: string
  /** Commit de départ, complet. */
  commit: string
  /** Date du commit (ISO 8601). */
  date?: string
  /** Sujet du commit. */
  subject?: string
  /** Modifications non commitées du dossier d'origine au départ. */
  dirty?: number
}

/**
 * Pourquoi « Demander à l'agent de fusionner » n'est pas proposé (fiche 329) : un tour en cours,
 * pas de branche ou de base, à committer d'abord, ou rien à fusionner.
 */
export function mergeBlocker(
  info: Pick<
    WorktreeCycleView,
    'dirty' | 'ahead' | 'turn' | 'baseMissing' | 'detachedStart' | 'headDetached'
  >
): 'turn' | 'dirty' | 'nothing' | 'baseMissing' | 'detachedStart' | 'headDetached' | undefined {
  if (info.turn) return 'turn'
  // Fiche 316 : pas de branche où fusionner (départ détaché), ou tête du worktree détachée.
  if (info.detachedStart) return 'detachedStart'
  if (info.headDetached) return 'headDetached'
  if (info.baseMissing) return 'baseMissing'
  if (info.dirty > 0) return 'dirty'
  return info.ahead === 0 ? 'nothing' : undefined
}

/**
 * Issue de « Nettoyer » (`worktree:cleanup`) : la liste des conversations. ADR-0083 : rien n'est
 * jamais supprimé sur le distant. Les options (fiches 301, 316) : ce que l'utilisateur a vu et
 * confirmé (`lost`, `dirty`, `ignored`).
 */
export interface WorktreeCleanup {
  state: ConversationsState
}

/** Préfixe d'un worktree mis de côté pour être effacé (fiche 316, revue finale C, F1). */
export const PURGE_PREFIX = '.bobine-purge-'

/**
 * Le nom d'origine d'un worktree mis de côté (`.bobine-purge-<nom>-<tirage>` → `<nom>`) ;
 * `undefined` si le nom ne se relie à rien (revue A de 3 bis, I6).
 */
export function asideOrigin(name: string): string | undefined {
  if (!name.startsWith(PURGE_PREFIX)) return undefined
  const found = /^(.+)-[^-]+$/.exec(name.slice(PURGE_PREFIX.length))
  return found?.[1] && !found[1].startsWith('.') ? found[1] : undefined
}
