/**
 * Xcode est-il là, et choisi ? (fiche 324, C16). `xcode-select -p` d'abord, et **jamais `xcrun`**
 * quand il ne désigne pas un Xcode : sans outils de développement, `/usr/bin/xcrun` ouvre la fenêtre
 * d'installation de macOS — en boucle si l'onglet relit son état.
 */
import { existsSync, readdirSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import type { Run } from './run'

export interface XcodePresence {
  /** Dossier choisi par `xcode-select -p` ('' : rien de choisi, ou commande en échec). */
  developer: string
  /** Applications Xcode trouvées sur le disque (`Xcode.app`, `Xcode-beta.app`…). */
  apps: string[]
}

export type XcodeState = 'ok' | 'no-xcode' | 'xcode-not-selected'

export interface XcodeSearch {
  run: Run
  home: string
  env?: NodeJS.ProcessEnv
  exists?: (path: string) => boolean
  list?: (dir: string) => string[]
  /** `false` : seulement `xcode-select -p` (relecture fréquente de l'état, fiche 324, C22). */
  searchApps?: boolean
}

const XCODE_ID = 'com.apple.dt.Xcode'

/**
 * Lit `xcode-select -p` et cherche les Xcode installés : `/Applications`, `~/Applications`, puis par
 * identifiant (`mdfind`). En essai, `BOBINE_XCODE_SELECT` remplace la commande et
 * `BOBINE_XCODE_SEARCH` (dossiers séparés comme le PATH) remplace les trois recherches.
 */
export async function xcodePresence(search: XcodeSearch): Promise<XcodePresence> {
  const env = search.env ?? process.env
  const list = search.list ?? listDir
  const selectCommand = env['BOBINE_XCODE_SELECT'] || 'xcode-select'
  const selected = await search.run(selectCommand, ['-p'], { timeoutMs: 10_000 })
  const developer = selected.code === 0 ? selected.stdout.toString('utf8').trim() : ''
  if (search.searchApps === false) return { developer, apps: [] }
  const forced = env['BOBINE_XCODE_SEARCH']
  const dirs =
    forced !== undefined
      ? forced.split(delimiter).filter(Boolean)
      : ['/Applications', join(search.home, 'Applications')]
  const apps = new Set<string>()
  for (const dir of dirs) {
    for (const name of list(dir)) {
      if (/^Xcode.*\.app$/.test(name)) apps.add(join(dir, name))
    }
  }
  if (forced === undefined) {
    const found = await search.run('mdfind', [`kMDItemCFBundleIdentifier == '${XCODE_ID}'`], {
      timeoutMs: 5000
    })
    if (found.code === 0) {
      // Seulement les dossiers d'applications et les volumes : `mdfind` indexe tout le disque,
      // téléchargements compris (revue 324-1).
      const places = ['/Applications/', join(search.home, 'Applications') + '/', '/Volumes/']
      for (const line of found.stdout.toString('utf8').split('\n')) {
        const path = line.trim()
        if (path.endsWith('.app') && places.some((p) => path.startsWith(p))) apps.add(path)
      }
    }
  }
  // Ordre de recherche gardé : `/Applications`, puis `~/Applications`, puis `mdfind`.
  return { developer, apps: [...apps] }
}

/** Xcode choisi (et présent sur le disque), présent mais pas choisi, ou absent. */
export function xcodeState(
  presence: XcodePresence,
  exists: (path: string) => boolean = existsSync
): XcodeState {
  const { developer } = presence
  if (developer && !developer.includes('/CommandLineTools') && exists(developer)) return 'ok'
  return presence.apps.length ? 'xcode-not-selected' : 'no-xcode'
}

/**
 * Commande qui choisit Xcode, chemin entre guillemets simples : rien n'y est interprété par le
 * shell (`$(…)`, accents graves), elle est lancée avec `sudo` (revue 324-1).
 */
export function selectXcodeCommand(app: string): string {
  return `sudo xcode-select -s '${app.replace(/'/g, "'\\''")}'`
}

function listDir(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}
