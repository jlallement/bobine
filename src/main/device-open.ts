/**
 * « Ouvrir Xcode », « Obtenir Xcode (App Store) », « Ouvrir Android Studio », « Obtenir Android
 * Studio » (fiche 324) : quatre cibles nommées, jamais une adresse venue du renderer. Bobine n'installe
 * rien : il ouvre une app ou une page. En essai, `BOBINE_OPEN_LOG` note la demande (`file-openers`).
 */
import { homedir } from 'node:os'
import type { DeviceOpenTarget } from '@shared/device-boot'
import { fileOpeners } from './file-openers'
import { androidStudioPath } from './android/android-boot'
import { runCommand } from './simulator/run'
import { xcodePresence } from './simulator/xcode-presence'
import { spawn } from 'node:child_process'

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

/** Page de Xcode dans l'App Store (l'installation reste à l'utilisateur). */
export const XCODE_APP_STORE = 'macappstore://apps.apple.com/app/id497799835'
export const ANDROID_STUDIO_PAGE = 'https://developer.android.com/studio'

export async function openDeviceTarget(
  target: DeviceOpenTarget,
  openers: Pick<ReturnType<typeof fileOpeners>, 'openPath' | 'openExternal'> = fileOpeners()
): Promise<void> {
  if (target === 'appStoreXcode') return openers.openExternal(XCODE_APP_STORE)
  if (target === 'androidStudioPage') return openers.openExternal(ANDROID_STUDIO_PAGE)
  if (target === 'androidStudio') {
    const studio = androidStudioPath()
    if (!studio) return
    // Linux, Windows : un script ou un programme se lance (ouvert par `xdg-open`, `studio.sh`
    // s'ouvrirait dans un éditeur, revue 324-1) ; macOS : l'app s'ouvre.
    if (studio.endsWith('.app') || process.env['BOBINE_OPEN_LOG']) await openers.openPath(studio)
    else launchDetached(studio)
    return
  }
  const { apps, developer } = await xcodePresence({ run: runCommand, home: homedir() })
  const chosen = /^(.*\.app)\/Contents\/Developer$/.exec(developer)?.[1]
  const app = chosen ?? apps[0]
  if (app) await openers.openPath(app)
}
