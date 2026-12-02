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
    if (studio) await openers.openPath(studio)
    return
  }
  const { apps, developer } = await xcodePresence({ run: runCommand, home: homedir() })
  const chosen = /^(.*\.app)\/Contents\/Developer$/.exec(developer)?.[1]
  const app = chosen ?? apps[0]
  if (app) await openers.openPath(app)
}
