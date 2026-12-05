import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { app, shell } from 'electron'

/** Programme lancé détaché, sans descripteurs ni attente : il vit sa vie hors de Bobine. */
export function launchDetached(program: string, env: NodeJS.ProcessEnv = process.env): void {
  const child = spawn(program, [], {
    detached: true,
    stdio: 'ignore',
    env: launchEnv(env),
    ...(process.platform === 'win32' ? { windowsHide: true } : {})
  })
  child.on('error', () => {})
  child.unref()
}

/**
 * Environnement d'un programme lancé (Android Studio) : celui de Bobine, jamais en mode Node
 * (`ELECTRON_RUN_AS_NODE`, comme `helperEnv` de `reset.ts`). Les autres variables suivent (revue
 * 324-4, M1 : sans gravité pour une JVM).
 */
export function launchEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const clean = { ...env }
  delete clean['ELECTRON_RUN_AS_NODE']
  return clean
}

/**
 * Ouvrir un fichier ou le montrer dans le Finder (fiches 021, 052). En essai seulement (app non
 * installée), `BOBINE_OPEN_LOG` note ces demandes dans un fichier au lieu d'ouvrir une vraie app sur
 * l'écran de l'utilisateur ; dans l'app installée, la variable est ignorée (même garde que
 * `pageOpener`, fiche 293 ; revue 324-4, M1).
 */
export function fileOpeners(
  ctx: { isPackaged: boolean; env: NodeJS.ProcessEnv } = {
    isPackaged: app.isPackaged,
    env: process.env
  }
): {
  openPath: (path: string) => Promise<string>
  reveal: (path: string) => void
  openExternal: (url: string) => Promise<void>
  /** Lance un programme (Android Studio sous Linux et Windows, fiche 324). */
  launch: (program: string) => void
} {
  const logTo = ctx.isPackaged ? undefined : ctx.env['BOBINE_OPEN_LOG']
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
    launch: (program) => launchDetached(program)
  }
}
