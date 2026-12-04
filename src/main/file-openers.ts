import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { shell } from 'electron'

/** Programme lancé détaché, sans descripteurs ni attente : il vit sa vie hors de Bobine. */
function launchDetached(program: string): void {
  const child = spawn(program, [], {
    detached: true,
    stdio: 'ignore',
    ...(process.platform === 'win32' ? { windowsHide: true } : {})
  })
  child.on('error', () => {})
  child.unref()
}

/**
 * Ouvrir un fichier ou le montrer dans le Finder (fiches 021, 052). En essai, `BOBINE_OPEN_LOG` note
 * ces demandes dans un fichier au lieu d'ouvrir une vraie app sur l'écran de l'utilisateur.
 */
export function fileOpeners(): {
  openPath: (path: string) => Promise<string>
  reveal: (path: string) => void
  openExternal: (url: string) => Promise<void>
  /** Lance un programme (Android Studio sous Linux et Windows, fiche 324). */
  launch: (program: string) => void
} {
  const logTo = process.env['BOBINE_OPEN_LOG']
  if (logTo) {
    return {
      openPath: async (path) => {
        appendFileSync(logTo, `open ${path}\n`)
        return ''
      },
      reveal: (path) => appendFileSync(logTo, `reveal ${path}\n`),
      openExternal: async (url) => appendFileSync(logTo, `external ${url}\n`),
      launch: (program) => appendFileSync(logTo, `launch ${program}\n`)
    }
  }
  return {
    openPath: (path) => shell.openPath(path),
    reveal: (path) => shell.showItemInFolder(path),
    openExternal: (url) => shell.openExternal(url),
    launch: launchDetached
  }
}
