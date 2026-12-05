/**
 * Cycle complet d'un worktree (fiche 110, ADR-0022) : ce que le renderer montre et demande, et les
 * textes proposés (message de commit, PR, consigne de résolution) calculés sans l'agent.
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
  /**
   * Commits de la branche pas encore poussés sur sa branche suivie (fiche 176 : « Pousser vers la
   * PR ») ; absent si la branche n'est suivie nulle part.
   */
  unpushed?: number
  /** La base contient tout le travail de la branche (après « Fusionner », ou une PR fusionnée). */
  merged: boolean
  /**
   * Fusion en cours, arrêtée sur des conflits ; `undecided` (fiche 301) : conflits sans marqueurs
   * (binaire, modifié/supprimé) dont l'utilisateur choisit le côté.
   */
  merging?: { files: string[]; undecided?: string[] }
  /**
   * Fiche 301 : la branche de base n'existe plus (renommée, supprimée) ; ni « fusionnée », ni
   * fusion possible.
   */
  baseMissing?: true
  /**
   * Fiche 316 : parti d'une HEAD détachée (`baseBranch` vide) ; ni fusion ni PR, compté depuis le
   * commit de départ.
   */
  detachedStart?: true
  /**
   * Fiche 316 : l'agent a changé (ou renommé) la branche extraite dans le worktree ; `branch` est
   * celle vraiment extraite, `from` celle que Bobine a créée (et que « Nettoyer » supprime).
   */
  moved?: { from: string; gone?: true }
  /** Fiche 316 : la tête du worktree n'est sur aucune branche ; ni fusion ni PR. */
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
  /**
   * Fiche 289 : conflit résolu par l'agent (« Laisser l'agent résoudre », ou la fusion d'une carte),
   * commité dans la branche, à relire avant de fusionner ; lu dans le fil de la mère, d'où il survit
   * au redémarrage (conversation fille seulement).
   */
  review?: { files: string[] }
  /** Fiche 289 : son agent travaille (tour en cours) ; la fusion attend la fin de son tour. */
  turn?: true
  /** « Ouvrir une PR » possible, ou pourquoi pas. */
  pr: PrAvailability
  /**
   * Aucun dépôt distant (fiche 189) : ni bouton ni raison. À part de `pr`, dont la raison reste
   * celle d'avant (`gh` vérifié d'abord) pour GitHub.
   */
  noRemote?: true
}

/**
 * « Ouvrir une PR / MR » possible, ou pourquoi pas (fiche 189, ADR-0041). `noun` : mot de la forge
 * pour une demande de fusion, `mr` (GitLab) ; absent, `pr` (GitHub, comme avant). `host` : hôte du
 * dépôt distant, pour les messages. `open` : demande déjà ouverte de la branche, pour une forge
 * sans suivi (GitLab) ; GitHub la donne par le suivi de la fiche 176.
 */
export type PrAvailability = (
  | { ok: true; remote: string; open?: { url: string; title?: string } }
  | { ok: false; reason: PrBlocker }
) & { noun?: 'mr'; host?: string }

/**
 * `no-gh` : `gh` absent (GitHub) ; `no-tool` : l'outil de la forge absent (`glab`) ;
 * `unknown-forge` : ni GitHub ni GitLab ; `unreachable`, `certificate` : l'outil est connecté à
 * l'hôte, mais il ne répond pas ou son certificat est refusé.
 */
export type PrBlocker =
  | 'no-gh'
  | 'not-logged'
  | 'no-remote'
  | 'no-tool'
  | 'unknown-forge'
  | 'unreachable'
  | 'certificate'
  /** Vérification de la forge encore en cours (hôte lent) : la vue git n'attend pas (fiche 189). */
  | 'checking'
  /** API introuvable (404) : GitLab sous un sous-chemin non déclaré à glab (fiche 189). */
  | 'not-found'

/** Clé de `worktreeCycle.pr.*` d'une raison (avec le contexte `mr` pour GitLab). */
export function prBlockerKey(reason: PrBlocker): PrBlockerKey {
  return PR_BLOCKER_KEYS[reason]
}

const PR_BLOCKER_KEYS = {
  'no-gh': 'noGh',
  'not-logged': 'notLogged',
  'no-remote': 'noRemote',
  'no-tool': 'noTool',
  'unknown-forge': 'unknownForge',
  unreachable: 'unreachable',
  certificate: 'certificate',
  checking: 'checking',
  'not-found': 'notFound'
} as const satisfies Record<PrBlocker, string>

export type PrBlockerKey = (typeof PR_BLOCKER_KEYS)[PrBlocker]

export interface CommitOutcome {
  hash: string
  short: string
  /**
   * Fichiers entrés dans le commit sans avoir été cochés (crochet `pre-commit` qui en ajoute, revue
   * A) : dits à l'utilisateur, qui peut « Défaire ».
   */
  extra?: string[]
  /**
   * Le commit fait n'est plus `HEAD` (un crochet `post-commit` ou un agent a committé derrière) :
   * « Défaire » n'est pas proposé, il viserait le commit d'un autre (contre-revue v3, 4).
   */
  undoable?: false
}

/** Un commit demandé : le message et les fichiers cochés (relatifs au dossier où committer). */
export interface CommitRequest {
  message: string
  files: string[]
}

export type MergeOutcome =
  | { status: 'merged'; kind: 'fast-forward' | 'merge'; base: string; stash?: StashOutcome }
  /** Rien à fusionner : la base a déjà tout. */
  | { status: 'nothing'; base: string }
  | {
      status: 'conflicts'
      files: string[]
      /**
       * Fiche 301 : parmi `files`, les conflits sans marqueurs (binaire, modifié d'un côté et
       * supprimé de l'autre) encore indécis : l'utilisateur choisit le côté à garder.
       */
      undecided?: string[]
      stash?: StashOutcome
    }
  /**
   * Fiche 289 : le conflit avait été confié à l'agent ; sa résolution est commitée dans la branche,
   * rien n'est entré dans la base : à relire avant de fusionner.
   */
  | { status: 'resolved'; files: string[]; base: string }
  /** Modifications non commitées dans le worktree : committer d'abord. */
  | { status: 'dirty'; count: number }
  /**
   * Modifications non commitées dans le dossier principal, où la base est extraite (fiche 123) :
   * la fusion n'est pas partie ; à committer d'abord ou à mettre de côté.
   */
  | ({ status: 'main-dirty' } & MainDirty)

/**
 * Conclusion, dans la branche seulement, d'une fusion dont le conflit a été confié à l'agent
 * (fiche 289, `merge-conclude.ts`) : la base n'a jamais bougé.
 */
export type ConcludeOutcome =
  /** Résolution commitée dans la branche (ou par l'agent) ; les fichiers qu'elle touche. */
  | { status: 'resolved'; files: string[] }
  /** Il reste des marqueurs dans ces fichiers (en conflit, indexés ou commités). */
  | { status: 'conflicts'; files: string[]; undecided?: string[] }
  /** Plus de fusion en cours, et la base n'est pas dans la branche : fusion abandonnée. */
  | { status: 'not-merging' }
  /** La tête d'avant le tour n'est plus dans la branche : l'agent a défait son travail. */
  | { status: 'undone'; head: string }
  /** La branche est entrée dans la base pendant le tour, hors de cette fusion. */
  | { status: 'entered-base' }

/** Issue d'une fusion, ou de « Laisser l'agent résoudre » (même forme depuis la fiche 289). */
export type ResolveOutcome = MergeOutcome

/** Dossier principal non commité, où la base est extraite : ce que la carte « fusion refusée » dit. */
export interface MainDirty {
  /** Dossier principal du dépôt. */
  root: string
  /** Branche de base, extraite là. */
  base: string
  /** Fichiers modifiés ou nouveaux, relatifs au dossier principal. */
  files: CommitFile[]
  /**
   * Fiche 316 (G2 de la revue A) : fichiers non suivis que la fusion n'écrit pas ; « Mettre de
   * côté » les laisse en place, et « Committer d'abord » ne demande pas de les cocher.
   */
  untouched?: string[]
  /** Titre d'où proposer le message de « Committer d'abord » (la mère) ; neutre sans. */
  title?: string
}

/**
 * Modifications du dossier principal mises de côté le temps d'une fusion (`git stash -u`), puis
 * remises : revenues, ou restées dans `git stash` (`ref` : hash court de l'entrée).
 */
export type StashOutcome =
  | { restored: true; count: number }
  | {
      restored: false
      count: number
      ref: string
      conflicts: string[]
      /** La commande qui les reprend (`git stash apply <hash>`), à copier (chasse 1.4 dev, F2). */
      command?: string
      /** Le dossier n'a pas pu revenir exactement à son état d'après la fusion : à vérifier. */
      dirty?: true
    }

export interface PrOutcome {
  url: string
  /** La PR existait déjà pour cette branche : son lien est rendu. */
  existed: boolean
  /** `mr` sur GitLab (fiche 189) ; absent : `pr`. */
  noun?: 'mr'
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

/** Titre et corps proposés pour la PR : le titre de la conversation, les commits, les fichiers. */
export function proposePr(
  title: string,
  commits: readonly string[],
  files: readonly string[]
): { title: string; body: string } {
  const subject = title.replace(/\s+/g, ' ').trim() || 'Changes from Bobine'
  const sections: string[] = []
  if (commits.length > 0) {
    sections.push(['## Commits', ...commits.map((c) => `- ${c}`)].join('\n'))
  }
  if (files.length > 0) {
    const shown = files.slice(0, BODY_FILES_MAX).map((f) => `- ${f}`)
    if (files.length > BODY_FILES_MAX) shown.push(`- … and ${files.length - BODY_FILES_MAX} more`)
    sections.push(['## Files', ...shown].join('\n'))
  }
  return { title: subject, body: sections.join('\n\n') }
}

/**
 * Consigne envoyée à l'agent pour résoudre les conflits (ADR-0014 : ce qui va à l'agent n'est pas
 * traduit). Il ne committe pas : l'app termine la fusion quand les marqueurs ont disparu.
 */
export function conflictPrompt(base: string, branch: string, files: readonly string[]): string {
  return [
    `Merging the base branch \`${base}\` into \`${branch}\` left conflicts in these files:`,
    ...files.map((f) => `- ${f}`),
    '',
    'Resolve each conflict: keep the right content from both sides and remove every',
    '`<<<<<<<`, `=======` and `>>>>>>>` marker. Do not commit and do not run `git merge`:',
    'the app finishes the merge once the markers are gone.'
  ].join('\n')
}

/** Le texte contient encore un marqueur de conflit git en début de ligne. */
export function hasConflictMarkers(text: string): boolean {
  return /^(<{7}|={7}|>{7}|\|{7})( |$)/m.test(text)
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

/** Pourquoi « Ouvrir une PR » n'est pas possible : clé de `worktreeCycle.pr.*`, ou rien. */
export function prBlocker(
  info: Pick<
    WorktreeCycleView,
    'pr' | 'ahead' | 'detachedStart' | 'headDetached' | 'moved' | 'merging'
  >
):
  | PrBlockerKey
  | 'nothing'
  | 'detachedStart'
  | 'headDetached'
  | 'moved'
  | 'renamed'
  | 'merging'
  | undefined {
  // Revue finale C (F5) : une fusion arrêtée sur des conflits se termine ou s'abandonne d'abord.
  if (info.merging) return 'merging'
  if (!info.pr.ok) return prBlockerKey(info.pr.reason)
  // Fiche 316 : sans branche de base, tête détachée, ou branche prise par l'agent (peut-être celle
  // d'un collègue : revue P2), pas de PR (refusée aussi côté main).
  if (info.detachedStart) return 'detachedStart'
  if (info.headDetached) return 'headDetached'
  if (info.moved) return info.moved.gone ? 'renamed' : 'moved'
  return info.ahead === 0 ? 'nothing' : undefined
}

/** Pourquoi « Fusionner » n'est pas possible : à committer d'abord, ou rien à fusionner. */
export function mergeBlocker(
  info: Pick<
    WorktreeCycleView,
    'merging' | 'dirty' | 'ahead' | 'turn' | 'baseMissing' | 'detachedStart' | 'headDetached'
  >
):
  | 'turn'
  | 'dirty'
  | 'nothing'
  | 'baseMissing'
  | 'detachedStart'
  | 'headDetached'
  | 'merging'
  | undefined {
  if (info.turn) return 'turn'
  // Fiche 316 : pas de branche où fusionner (départ détaché), ou tête du worktree détachée.
  if (info.detachedStart) return 'detachedStart'
  if (info.headDetached) return 'headDetached'
  if (info.baseMissing) return 'baseMissing'
  // Revue finale C (F5) : la fusion arrêtée se reprend par « Réessayer », sous la barre.
  if (info.merging) return 'merging'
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

/** Côté gardé d'un conflit sans marqueurs : la branche (le travail) ou la base (fiche 301). */
export type ConflictSide = 'branch' | 'base'

/**
 * Nom court d'une demande de fusion pour son lien (fiche 189, verdict UX) : `groupe/projet!1`
 * (GitLab), `owner/repo#12` (GitHub) ; l'adresse telle quelle sinon.
 */
export function requestRef(url: string): string {
  const gitlab = /^https?:\/\/[^/]+\/(.+?)\/-\/merge_requests\/(\d+)\/?(?:[?#].*)?$/.exec(url)
  if (gitlab) return `${gitlab[1]}!${gitlab[2]}`
  const github = /^https?:\/\/[^/]+\/([^/]+\/[^/]+)\/pull\/(\d+)\/?(?:[?#].*)?$/.exec(url)
  if (github) return `${github[1]}#${github[2]}`
  return url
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
