/**
 * Effacement des worktrees mis de côté (fiche 316, revue finale C 2, G1 ; revue A du plan) : un
 * dossier `.worktrees/.bobine-purge-*` renommé par `Worktrees.moveAside`, après les vérifications,
 * puis effacé en arrière-plan. Une fermeture de l'app peut l'interrompre : il est repris au
 * démarrage (dépôts connus de Bobine seulement, jamais un balayage du disque) et par le
 * nettoyage d'un orphelin, et montré dans Réglages › Données tant qu'il reste.
 *
 * Avant chaque effacement, tout est revérifié :
 * - le nom commence par `PURGE_PREFIX` et le dossier parent réel est `realpath(dépôt)/.worktrees` ;
 * - c'est un vrai dossier, pas un lien (`lstat`) ;
 * - git ne l'enregistre pas comme worktree, ni comme parent d'un worktree enregistré (un worktree
 *   verrouillé dont le renommage retour aurait échoué ne part jamais).
 */
import { lstat, readdir, readFile, realpath, rename } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { asideOrigin, PURGE_PREFIX } from '@shared/worktree-cycle'
import type { RunResult } from '../simulator/run'
import { insidePath, nativeGitPath, samePath } from '../git/git-platform'
import { WORKTREES_DIR } from './worktree-folders'

// Préfixe et nom d'origine partagés avec Réglages › Données (fiche 316).
export { PURGE_PREFIX }

type Git = (cwd: string, args: string[]) => Promise<RunResult>

const real = (path: string) => realpath(path).catch(() => undefined)

/** Les dossiers mis de côté qui restent dans `repo/.worktrees`. */
export async function leftovers(repo: string): Promise<string[]> {
  const dir = join(repo, WORKTREES_DIR)
  const names = await readdir(dir).catch(() => [] as string[])
  return names.filter((n) => n.startsWith(PURGE_PREFIX)).map((n) => join(dir, n))
}

/** Un effacement interrompu, vu de Réglages › Données. */
export interface LeftoverPurge {
  path: string
  block?: PurgeBlock
  /** J2 : la place où git attend ce worktree (bloqué `registered`), et si elle est prise. */
  home?: string
  homeTaken?: boolean
  /** L'effacement tourne (ou attend la file) : rien à reprendre. */
  erasing?: boolean
}

/** Pourquoi un dossier mis de côté n'est pas effacé (montré dans Réglages › Données). */
export type PurgeBlock = 'name' | 'link' | 'outside' | 'registered' | 'unreadable'

/**
 * `aside` peut-il être effacé sans rien emporter d'autre ? `undefined` si oui, sinon la raison.
 * Revue A et C de l'incrément 3 (I1, H1) : un worktree que git enregistre encore — son fichier
 * `.git` pointe vers un `…/worktrees/<id>` qui existe (verrouillé, renommage retour raté) — ou un
 * dépôt entier (`.git` dossier) n'est jamais effacé.
 */
export async function purgeBlock(
  git: Git,
  repo: string,
  aside: string
): Promise<PurgeBlock | undefined> {
  if (!basename(aside).startsWith(PURGE_PREFIX)) return 'name'
  const stat = await lstat(aside).catch(() => undefined)
  if (!stat?.isDirectory() || stat.isSymbolicLink()) return 'link'
  const [parent, home] = await Promise.all([real(dirname(aside)), real(repo)])
  if (!parent || !home || parent !== join(home, WORKTREES_DIR)) return 'outside'
  const known = await stillKnownToGit(aside)
  if (known === true) return 'registered'
  // Revue A de 3 bis (I6) : sans `.git` (effacé par l'agent, ou effacement interrompu), le nom dit
  // d'où il vient (`.bobine-purge-<nom>-<tirage>`) ; git enregistre-t-il encore `<nom>` ? Un nom
  // qui ne se relie à rien : dans le doute, rien n'est effacé.
  const origin = known === 'missing' ? originName(aside) : undefined
  if (known === 'missing' && !origin) return 'unreadable'
  const listed = await git(repo, ['worktree', 'list', '--porcelain'])
  const target = await real(aside)
  if (listed.code !== 0 || !target) return 'unreadable'
  const was = origin ? join(parent, origin) : undefined
  const registered = listed.stdout
    .toString('utf8')
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))
  // CI Windows : git écrit `C:/…`, l'app `C:\…` ; comparés sans casse ni séparateur (`samePath`),
  // jamais en chaînes brutes (un enregistrement manqué ici laisserait effacer).
  for (const listedPath of registered) {
    const path = nativeGitPath(listedPath)
    const at = (await real(path)) ?? path
    const hit = (other: string | undefined) =>
      !!other && (samePath(at, other) || samePath(path, other))
    if (hit(target) || insidePath(at, target) || hit(was)) return 'registered'
  }
  return undefined
}

/** Le `<nom>` d'origine de `.bobine-purge-<nom>-<tirage>` (`moveAside`) ; `undefined` sinon. */
function originName(aside: string): string | undefined {
  return asideOrigin(basename(aside))
}

/**
 * Le `.git` du dossier : un dépôt (dossier), ou un `gitdir:` vers un enregistrement encore là ;
 * `'missing'` : pas de `.git` du tout (le nom est alors relu, I6).
 */
async function stillKnownToGit(aside: string): Promise<boolean | 'missing'> {
  const dotGit = join(aside, '.git')
  const stat = await lstat(dotGit).catch(() => undefined)
  if (!stat) return 'missing'
  if (!stat.isFile()) return true
  const content = await readFile(dotGit, 'utf8').catch(() => undefined)
  const found = content ? /^gitdir:\s*(.+)$/m.exec(content) : null
  if (!found?.[1]) return true
  const gitdir = resolve(aside, found[1].trim())
  return (await lstat(gitdir).catch(() => undefined)) !== undefined
}

/** Effacements en cours, par dossier (revue C de 3 bis, J1) : un dossier ne s'efface qu'une fois. */
const erasing = new Map<string, Promise<boolean>>()

/** Lance une action dans la file du dépôt ; sans file (essais), tout de suite. */
export type InQueue = <T>(action: () => Promise<T>) => Promise<T>
const now: InQueue = (action) => action()

/**
 * Efface `aside` s'il est sûr (`purgeBlock`) ; rend `true` s'il n'est plus là. Un refus ou un échec
 * le laisse en place : il reste visible, et repris plus tard.
 *
 * Revue C de l'incrément 3 bis (J1) : seules la vérification et la réservation passent par la file
 * du dépôt (`queue`) ; l'effacement lui-même (un `node_modules`, jusqu'à quelques minutes) se fait
 * hors de la file, sans retenir fusions ni poussées. Un dossier vérifié est réservé : une autre
 * purge du même dossier attend la première au lieu de recommencer. Une fois vérifié (ni enregistré
 * par git, ni lien, ni ailleurs), rien ne le réenregistre : `moveAside` ne renomme que vers un nom
 * neuf.
 */
export async function purge(
  git: Git,
  repo: string,
  aside: string,
  removeDir: (path: string) => Promise<void>,
  queue: InQueue = now
): Promise<boolean> {
  const key = resolve(aside)
  // Enveloppé dans un objet : la file attendrait sinon la promesse de l'effacement.
  const claimed = await queue(async () => {
    const running = erasing.get(key)
    if (running) return { erase: running }
    if (await purgeBlock(git, repo, aside)) return undefined
    const erase = removeDir(aside)
      .catch(() => {})
      .then(async () => !(await lstat(aside).catch(() => undefined)))
      .finally(() => erasing.delete(key))
    erasing.set(key, erase)
    return { erase }
  })
  return claimed ? claimed.erase : false
}

/** Le dossier est-il en train d'être effacé (Réglages › Données ne le montre pas) ? */
export function beingErased(aside: string): boolean {
  return erasing.has(resolve(aside))
}

/** Reprend les effacements interrompus de `repo` ; rend ceux qui restent. */
export async function purgeLeftovers(
  git: Git,
  repo: string,
  removeDir: (path: string) => Promise<void>,
  queue: InQueue = now
): Promise<string[]> {
  const left: string[] = []
  for (const aside of await leftovers(repo)) {
    if (!(await purge(git, repo, aside, removeDir, queue))) left.push(aside)
  }
  return left
}

/**
 * La place d'un worktree mis de côté que git enregistre encore (revue C de 3 bis, J2) : le chemin
 * que git attend (`<gitdir>/gitdir`, « <place>/.git »), s'il est dans le vrai `repo/.worktrees` et
 * que `git worktree list` le nomme. `taken` : quelque chose y est déjà (fichier, dossier, lien).
 */
export async function homeOf(
  git: Git,
  repo: string,
  aside: string
): Promise<{ home: string; taken: boolean } | undefined> {
  if ((await purgeBlock(git, repo, aside)) !== 'registered') return undefined
  const content = await readFile(join(aside, '.git'), 'utf8').catch(() => undefined)
  const gitdir = content ? /^gitdir:\s*(.+)$/m.exec(content)?.[1]?.trim() : undefined
  if (!gitdir) return undefined
  const back = await readFile(join(resolve(aside, gitdir), 'gitdir'), 'utf8').catch(() => '')
  const dotGit = back.trim()
  if (!dotGit || basename(dotGit) !== '.git') return undefined
  const home = nativeGitPath(dirname(dotGit))
  const [parent, top] = await Promise.all([real(dirname(home)), real(repo)])
  if (!parent || !top || parent !== join(top, WORKTREES_DIR)) return undefined
  if (!basename(home) || basename(home).startsWith(PURGE_PREFIX)) return undefined
  const listed = await git(repo, ['worktree', 'list', '--porcelain'])
  if (listed.code !== 0) return undefined
  const named = listed.stdout
    .toString('utf8')
    .split('\n')
    .some((line) => line.startsWith('worktree ') && samePath(nativeGitPath(line.slice(9)), home))
  if (!named) return undefined
  return { home, taken: (await lstat(home).catch(() => undefined)) !== undefined }
}

/**
 * « Remettre à sa place » (J2) : renomme le dossier mis de côté vers la place que git attend, si
 * elle est libre ; tout est revérifié dans la file du dépôt. Rien n'est jamais effacé.
 */
export async function restoreAside(
  git: Git,
  repo: string,
  aside: string,
  queue: InQueue = now
): Promise<'restored' | 'taken' | 'refused'> {
  return queue(async () => {
    if (erasing.has(resolve(aside))) return 'refused'
    const found = await homeOf(git, repo, aside)
    if (!found) return 'refused'
    if (found.taken) return 'taken'
    try {
      await rename(aside, found.home)
    } catch {
      return 'refused'
    }
    return 'restored'
  })
}
