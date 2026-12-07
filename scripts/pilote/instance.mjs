/**
 * Instance de Bobine pilotée : lancement, arrêt, et le petit fichier d'état qui évite de répéter
 * port et dossiers à chaque commande.
 *
 * Dossier du pilote : `BOBINE_PILOTE_DIR`, sinon `.pilote/` à la racine du dépôt (ignoré par git).
 * Il contient `instance.json` (l'instance courante) et `sessions/<date>/` : le journal de la
 * session (`journal.md`, `journal.jsonl`), ses captures et la sortie de Bobine (`bobine.log`).
 */
import { execFileSync, spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { dirname, join, posix, resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isolatedShellEnv, prepareIsolatedShell } from '../../e2e/shell-isolation.mjs'
import { connect, sleep } from './cdp.mjs'

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const piloteDir = () => resolve(process.env.BOBINE_PILOTE_DIR ?? join(root, '.pilote'))
const instanceFile = () => join(piloteDir(), 'instance.json')

/** Instance enregistrée, ou une erreur qui dit quoi faire. */
export function readInstance({ required = true } = {}) {
  try {
    return JSON.parse(readFileSync(instanceFile(), 'utf8'))
  } catch {
    if (!required) return undefined
    throw new Error('aucune Bobine pilotée : pnpm pilote lancer')
  }
}

export function writeInstance(instance) {
  mkdirSync(piloteDir(), { recursive: true })
  writeFileSync(instanceFile(), `${JSON.stringify(instance, null, 2)}\n`)
}

/** Le processus existe encore (signal 0 : rien n'est envoyé). */
export function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

const canListen = (port) =>
  new Promise((done) => {
    const server = createServer()
    server.once('error', () => done(false))
    server.listen(port, '127.0.0.1', () => server.close(() => done(true)))
  })

/**
 * Le processus de ce pid est bien la Bobine lancée par le pilote (sa ligne de commande porte notre
 * port de débogage) : un pid réutilisé par un autre programme n'est jamais tué. `readCommandLine`
 * lit la ligne de commande d'un pid (par défaut : `ps`, ou PowerShell sous Windows).
 */
export function ours(instance, readCommandLine = commandLineOf) {
  try {
    const command = readCommandLine(Number(instance.pid))
    return command.includes(`--remote-debugging-port=${instance.port}`)
  } catch {
    return false
  }
}

/**
 * Ligne de commande d'un processus : `ps` sous Unix ; sous Windows (sans `ps`), celle que garde
 * `Win32_Process` (fiche 229).
 */
function commandLineOf(pid) {
  if (process.platform !== 'win32') {
    return execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
  }
  if (!Number.isInteger(pid) || pid <= 0) return ''
  const query = `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', query], {
    encoding: 'utf8',
    windowsHide: true
  })
}

/** Port libre dans 9300–9399 (les essais e2e prennent 9555 et plus). */
async function freePort() {
  const start = 9300 + Math.floor(Math.random() * 100)
  for (let i = 0; i < 100; i++) {
    const port = 9300 + ((start - 9300 + i) % 100)
    if (await canListen(port)) return port
  }
  throw new Error('aucun port libre entre 9300 et 9399')
}

/** Horodatage de dossier : `2026-11-08-1432`. */
const stamp = (date = new Date()) => {
  const p = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
}

/** Exécutable de l'app packagée sous Linux (`linux.executableName` d'electron-builder.yml). */
const LINUX_EXECUTABLE = 'bobine'

/**
 * Exécutable et arguments de tête pour l'app demandée : une `.app` (son exécutable de
 * `Contents/MacOS`) ; sous Linux (fiche 145), l'exécutable installé (`/opt/Bobine/bobine`), ou le
 * dossier qui le contient (`/opt/Bobine`, `dist/linux-arm64-unpacked`) ; sinon un dossier de
 * sources buildées (`out/`) lancé par l'Electron du dépôt.
 */
export function appCommand(app) {
  const target = resolve(app ?? root)
  if (target.endsWith('.app')) {
    const macos = join(target, 'Contents', 'MacOS')
    const binary = existsSync(macos) ? readdirSync(macos)[0] : undefined
    if (!binary) throw new Error(`app introuvable : ${target}`)
    return { command: join(macos, binary), args: [], packaged: true }
  }
  if (existsSync(target) && statSync(target).isFile()) {
    return { command: target, args: [], packaged: true }
  }
  // Dossier de l'app packagée sous Linux : son exécutable (`executableName`) à côté de resources/.
  const linux = join(target, LINUX_EXECUTABLE)
  if (existsSync(join(target, 'resources', 'app.asar')) && existsSync(linux)) {
    return { command: linux, args: [], packaged: true }
  }
  if (!existsSync(join(target, 'out', 'main', 'index.js'))) {
    throw new Error(`pas de build dans ${target} : pnpm build`)
  }
  const electron = createRequire(join(root, 'package.json'))('electron')
  return { command: electron, args: [target], packaged: false }
}

/** Arguments de lancement de Bobine (pur, testé). */
export function launchArgs({ base, port, options }) {
  const args = [...base]
  if (options.profil) args.push(`--user-data-dir=${resolve(options.profil)}`)
  else args.push('--profil-temporaire')
  // Agents toujours sur un dossier personnel jetable (fiche 305), avec ou sans `--profil` : le
  // vrai seulement avec `--agents-reels`. `--agents-neufs` est le défaut (gardé pour les recettes).
  if (!options['agents-reels']) args.push('--agents-neufs')
  args.push(`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1')
  // Boutons cliquables par leur nom avec computer use (arbre d'accessibilité toujours construit).
  args.push('--force-renderer-accessibility')
  // Jamais le vrai trousseau sans le demander : sa boîte de dialogue bloquerait le main process.
  if (!options['vrai-trousseau']) args.push('--use-mock-keychain')
  // Pas d'alerte « rouvrir les fenêtres ? » après un arrêt brutal (comme les essais e2e).
  args.push('-ApplePersistenceIgnoreState', 'YES')
  if (options.dossier) args.push('--', resolve(options.dossier))
  return args
}

/**
 * Environnement de Bobine : celui du pilote, plus la langue et l'agent factice demandés. Avec
 * `--dossier` sur le profil temporaire, le premier « Choisir… » (étape « Où travailler ? » de
 * l'accueil) rend ce dossier sans la fenêtre de macOS (`BOBINE_PRESET_FOLDER`, une seule fois).
 */
export function launchEnv(env, options, shell) {
  const out = { ...env }
  // Terminal de la session pilotée (chasse 1.4, I1) : shell isolé comme celui des e2e, jamais le
  // `.zshrc` ni l'historique réels de l'utilisateur (`pilotShell`).
  if (shell) Object.assign(out, isolatedShellEnv(shell, env.SHELL))
  // Jamais GitHub sans le vouloir (fiche 274) : vérification des versions coupée, sauf
  // `--verif-versions` (essai de l'avis de nouvelle version en recette).
  if (options['verif-versions']) delete out.BOBINE_UPDATE_CHECK
  else out.BOBINE_UPDATE_CHECK = 'off'
  if (options.dossier && !options.profil) out.BOBINE_PRESET_FOLDER = resolve(options.dossier)
  if (options.lang) {
    out.BOBINE_LANG = options.lang
    out.MOCK_AGENT_LANG = options.lang
  }
  if (options['agent-factice']) {
    out.BOBINE_AGENT_PROFILE = 'mock'
    out.MOCK_AGENT_SCENARIO = options['agent-factice']
  }
  return out
}

/**
 * Dossier du shell isolé (`e2e/shell-isolation.mjs`) dans le journal de la session, ou rien avec
 * `--shell-reel`. Le shell de connexion garde le PATH du pilote : les agents réels y sont trouvés
 * comme dans le terminal de l'utilisateur, sans lire ses fichiers de démarrage.
 */
export function pilotShell(journal, options, env = process.env) {
  if (options['shell-reel']) return undefined
  return prepareIsolatedShell(join(journal, 'shell'), { path: env.PATH })
}

/** Commandes des agents réels que Bobine cherche dans le PATH (profils `bob`, `opencode`). */
const AGENT_COMMANDS = ['bob', 'opencode']

/**
 * Sans `--shell-reel`, le shell isolé garde le PATH du terminal qui lance le pilote, tel quel : le
 * pilote ne l'étend jamais en douce. Lancé d'un sous-shell minimal (sans `/opt/homebrew/bin`),
 * Bobine ne trouverait donc pas un agent installé (recette rc.2, P4) : la note le dit, et quoi
 * faire. Rien avec l'agent factice ou `--shell-reel`, ni quand tout est trouvé.
 */
export function pathNote(
  options,
  env = process.env,
  exists = existsSync,
  platform = process.platform
) {
  if (options['shell-reel'] || options['agent-factice']) return undefined
  const found = (cmd) =>
    pathDirs(env, platform).some((dir) =>
      commandFiles(cmd, env, platform).some((file) => exists(pathFor(platform).join(dir, file)))
    )
  const missing = AGENT_COMMANDS.filter((cmd) => !found(cmd))
  if (!missing.length) return undefined
  return (
    `Note : ${missing.join(', ')} introuvable${missing.length > 1 ? 's' : ''} dans le PATH de ce terminal, ` +
    `que le pilote ne modifie pas : Bobine ne ${missing.length > 1 ? 'les' : 'le'} trouvera pas. Relancez avec --shell-reel ` +
    '(votre shell de connexion et son PATH), ou depuis votre terminal habituel'
  )
}

/** Règles de chemin du système visé : `;` et `\\` sous Windows, `:` et `/` ailleurs. */
const pathFor = (platform) => (platform === 'win32' ? win32 : posix)

/** Dossiers du PATH, découpés selon le système (`C:\\…` contient un `:`, d'où `path.delimiter`). */
function pathDirs(env, platform) {
  return (env.PATH ?? '').split(pathFor(platform).delimiter).filter(Boolean)
}

/**
 * Noms de fichier sous lesquels une commande est trouvée : tel quel, plus, sous Windows, chaque
 * extension de PATHEXT (`bob.cmd`, `opencode.exe`…), comme le fait le shell.
 */
function commandFiles(cmd, env, platform) {
  if (platform !== 'win32') return [cmd]
  const exts = (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
  return [cmd, ...exts.map((ext) => cmd + ext.toLowerCase())]
}

/** Début de la ligne de Bobine qui donne le HOME des agents isolés (`AGENTS_HOME_LOG` de l'app). */
const AGENTS_HOME_LOG = 'Agents isolés : dossier personnel '

/** Dossier personnel des agents isolés, lu dans la sortie de Bobine (le dernier lancement). */
export function agentsHomeFromLog(text) {
  let home
  for (const line of text.split('\n')) {
    const at = line.indexOf(AGENTS_HOME_LOG)
    if (at >= 0) home = line.slice(at + AGENTS_HOME_LOG.length).trimEnd()
  }
  return home || undefined
}

/**
 * Ligne « Agents : … » écrite au lancement (fiche 305), et si le lancement peut rester : avec
 * `--profil`, des agents demandés isolés sans la ligne de Bobine (app d'avant la fiche 305, qui
 * ignore `--agents-neufs` avec un dossier de données imposé) recevraient le vrai dossier personnel.
 * Sur le profil temporaire, l'isolation existe depuis la fiche 148 : seul le chemin manque.
 */
export function agentsHomeReport({ options, log, home }) {
  if (options['agents-reels']) {
    return {
      ok: true,
      text: `Agents : VRAI dossier personnel ${home} (--agents-reels : connexions et fichiers réels des agents)`
    }
  }
  const isolated = agentsHomeFromLog(log)
  if (isolated) return { ok: true, text: `Agents : dossier personnel jetable ${isolated}` }
  if (!options.profil) {
    return {
      ok: true,
      text: 'Agents : dossier personnel jetable, dans le profil temporaire (chemin non annoncé par cette version de Bobine)'
    }
  }
  return {
    ok: false,
    text:
      'Bobine n’a pas isolé les agents avec --profil (version d’avant la fiche 305 ?) : arrêtée. ' +
      'Sans --profil, ou --agents-reels pour leur donner le vrai dossier personnel'
  }
}

/** Prête : un point d'état d'agent posé, ou l'accueil (premier lancement) affiché. */
const READY = `!!document.querySelector('.agent-avatar .status-dot, [data-testid=onboarding], [data-testid=welcome]')`

/** Lance Bobine, attend sa fenêtre, enregistre l'instance. Renvoie l'instance. */
export async function launch(options) {
  const previous = readInstance({ required: false })
  if (previous && !previous.arretee && alive(previous.pid) && ours(previous)) {
    throw new Error(`une Bobine pilotée tourne déjà (pid ${previous.pid}) : pnpm pilote arreter`)
  }
  const port = options.port ? Number(options.port) : await freePort()
  const journal = resolve(options.journal ?? join(piloteDir(), 'sessions', stamp()))
  mkdirSync(join(journal, 'captures'), { recursive: true })
  const { command, args: base, packaged } = appCommand(options.app)
  const logFile = join(journal, 'bobine.log')
  // Sortie de ce lancement seulement (`--journal` peut reprendre un dossier déjà écrit).
  const logStart = fileSize(logFile)
  const log = openSync(logFile, 'a')
  const child = spawn(command, launchArgs({ base, port, options }), {
    env: launchEnv(process.env, options, pilotShell(journal, options)),
    detached: true,
    stdio: ['ignore', log, log]
  })
  child.unref()
  const instance = {
    pid: child.pid,
    port,
    app: options.app ? resolve(options.app) : root,
    packaged,
    profil: options.profil ? resolve(options.profil) : 'temporaire',
    journal,
    lang: options.lang ?? null,
    demarree: new Date().toISOString()
  }
  writeInstance(instance)
  try {
    await waitWindow(instance)
  } catch (error) {
    // Fenêtre jamais prête : on n'abandonne pas une Bobine à moitié lancée.
    killGroup(instance.pid)
    writeInstance({ ...instance, arretee: new Date().toISOString() })
    throw error
  }
  const agents = agentsHomeReport({
    options,
    log: readFileSync(logFile).subarray(logStart).toString('utf8'),
    home: homedir()
  })
  if (!agents.ok) {
    killGroup(instance.pid)
    writeInstance({ ...instance, arretee: new Date().toISOString() })
    throw new Error(agents.text)
  }
  const ready = { ...instance, agents: agents.text }
  writeInstance(ready)
  return ready
}

/**
 * SIGKILL au groupe de processus de Bobine (le pilote l'a lancée `detached` : ce groupe est le
 * sien, avec ce qu'elle a lancé dedans), à Bobine seule si le groupe n'existe plus. Jamais les
 * deux : Bobine tuée avec son groupe rend son numéro, qu'un autre processus a pu reprendre.
 */
function killGroup(pid) {
  for (const target of [-pid, pid]) {
    try {
      process.kill(target, 'SIGKILL')
      return
    } catch {
      // Pas (ou plus) de groupe : Bobine seule ; déjà partie : rien.
    }
  }
}

async function waitWindow(instance, ms = 60_000) {
  const start = Date.now()
  while (Date.now() - start < ms) {
    if (!alive(instance.pid)) {
      throw new Error(`Bobine s'est arrêtée au lancement (voir ${instance.journal}/bobine.log)`)
    }
    try {
      const page = await connect(instance.port)
      const ready = await page.ev(READY).finally(() => page.close())
      if (ready) return
    } catch {
      // Port pas encore ouvert, page encore en chargement : on réessaie.
    }
    await sleep(500)
  }
  throw new Error(`fenêtre de Bobine absente au bout de ${ms / 1000} s (port ${instance.port})`)
}

/**
 * Arrête l'instance pilotée, et elle seule : SIGTERM (Bobine quitte proprement, ses agents avec),
 * SIGKILL au bout de 10 s.
 */
export async function stop() {
  const instance = readInstance()
  if (instance.arretee || !alive(instance.pid) || !ours(instance)) {
    writeInstance({ ...instance, arretee: instance.arretee ?? new Date().toISOString() })
    return { instance, already: true }
  }
  process.kill(instance.pid, 'SIGTERM')
  for (let i = 0; i < 100 && alive(instance.pid); i++) await sleep(100)
  if (alive(instance.pid)) killGroup(instance.pid)
  writeInstance({ ...instance, arretee: new Date().toISOString() })
  return { instance, already: false }
}

/** Taille d'un fichier, 0 s'il n'existe pas. */
export const fileSize = (path) => (existsSync(path) ? statSync(path).size : 0)
