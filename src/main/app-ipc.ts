/**
 * Canaux de l'app elle-même (sortis d'`ipc.ts`, fiche 116) : infos, erreurs de l'interface,
 * journal, relance, installation (fiche 073) et fenêtre À propos (fiche 116).
 */
import { previewOf } from './platform'
import type { AppMenu } from './app-menu'
import type { InstalledFonts, IpcHandlers } from '@shared/ipc'
import type { Language } from '@shared/i18n/language'
import { t } from 'i18next'
import { buildInfo, type BuildInfo } from './build-info'
import type { CommandLineStatus, LaunchPrefill } from '@shared/command-line'
import type { FreshStartIpc } from './fresh-start-app'
import { log } from './log'
import type { AppAlerts } from './app-alerts'
import { isAppAlertKind } from '@shared/app-alerts'
import { isHelpTopic, type HelpTarget, type HelpTopic } from '@shared/help-topics'
import type { SelfInstaller } from './self-install'
import type { UpdateChecker } from './update-check'

export interface AppIpcDeps {
  appName: string
  appVersion: string
  electronVersion: string
  platform: string
  /** Date et commit du build (fiche 116) ; lus de `build-info` par défaut. */
  build?: BuildInfo
  /** Langue des fenêtres de macOS pour ce lancement, si l'app la règle (fiche 074). */
  nativeLanguage?: Language
  /** Ouvre le journal de l'app (injecté : Electron). */
  showLog?: () => void
  /** Quitte puis relance l'app (injecté : Electron). */
  relaunch?: () => void
  /** Avis de l'app (fiche 194) et rapport du plantage précédent, montré dans le Finder. */
  alerts?: Pick<AppAlerts, 'list' | 'dismiss'> & { showReport: () => void }
  /** Installation par l'app elle-même (fiche 073). */
  installer?: Pick<SelfInstaller, 'offer' | 'install' | 'dismiss'>
  /** Recommencer à neuf : profil temporaire, réinitialisation (fiche 148). */
  freshStart?: FreshStartIpc
  /** Commande `bobine` du terminal (fiche 158). */
  commandLine?: {
    status: () => CommandLineStatus
    install: () => CommandLineStatus
    uninstall: () => CommandLineStatus
  }
  /** Message de `bobine <dossier> "message"` à remettre à l'interface (fiche 158). */
  takeLaunch?: () => LaunchPrefill | null
  /** Polices installées (fiche 136) ; listes vides par défaut (essais, hors macOS). */
  fonts?: () => Promise<InstalledFonts>
  /** Menu ☰ de Bobine hors macOS (fiche 145, `app-menu.ts`). */
  menu?: Pick<AppMenu, 'model' | 'invoke'>
  /** Mode présentation (fiche 159) : lecture et changement. */
  presentation?: { active: () => boolean; set: (active: boolean) => void }
  /** Images animées en pause, réglage du système (fiche 321). */
  animatedImagesPaused?: () => boolean
  /** Espace affiché (fiche 224) : le menu le suit (fiche 271). */
  space?: (space: 'code' | 'discussion') => void
  /** Fenêtre À propos (fiche 116, injectée : fenêtres, agents). */
  about?: {
    technicalInfo: () => string
    close: () => void
    showChangelog: () => void
  }
  /** Avis de nouvelle version (fiche 274). */
  updates?: Pick<UpdateChecker, 'view' | 'checkNow' | 'dismiss' | 'open'>
  /** Fenêtre d'aide (fiche 186, injectée : fenêtres). */
  help?: {
    open: (topic: HelpTopic | null) => void
    target: () => { target: HelpTarget; search: boolean }
    showChangelog: () => void
  }
}

type AppChannels = Extract<
  keyof IpcHandlers,
  `app:${string}` | `about:${string}` | `help:${string}`
>

export function appHandlers(
  deps: AppIpcDeps
): Pick<IpcHandlers, Exclude<AppChannels, 'app:backupHistory'>> {
  const about = () => {
    if (!deps.about) throw new Error(t('ipc.unavailable.about'))
    return deps.about
  }
  const help = () => {
    if (!deps.help) throw new Error(t('ipc.unavailable.help'))
    return deps.help
  }
  const build = deps.build ?? buildInfo()
  const fresh = () => {
    if (!deps.freshStart) throw new Error(t('ipc.unavailable.freshStart'))
    return deps.freshStart
  }
  const updates = () => {
    if (!deps.updates) throw new Error(t('ipc.unavailable.updates'))
    return deps.updates
  }
  const version = (value: unknown): string => {
    if (typeof value !== 'string' || value.length > 64)
      throw new Error('Paramètre invalide : version')
    return value
  }
  const commandLine = () => {
    if (!deps.commandLine) throw new Error(t('ipc.unavailable.commandLine'))
    return deps.commandLine
  }
  return {
    'app:getInfo': () => ({
      name: deps.appName,
      version: deps.appVersion,
      electron: deps.electronVersion,
      platform: deps.platform,
      buildDate: build.date,
      commit: build.commit,
      ...(deps.nativeLanguage ? { nativeLanguage: deps.nativeLanguage } : {}),
      ...(deps.freshStart ? { freshStart: deps.freshStart.info } : {}),
      ...(previewOf(deps.platform) ? { preview: previewOf(deps.platform) } : {})
    }),
    'app:fonts': () => deps.fonts?.() ?? { families: [], monospace: [] },
    'app:menu': () => deps.menu?.model() ?? null,
    'app:menuInvoke': (id) => {
      deps.menu?.invoke(id)
      return undefined
    },
    'app:presentation': () => deps.presentation?.active() ?? false,
    'app:animatedImagesPaused': () => deps.animatedImagesPaused?.() ?? false,
    'app:setPresentation': (active) => {
      if (typeof active !== 'boolean') throw new Error('Paramètre invalide : active')
      deps.presentation?.set(active)
      return undefined
    },
    'app:setSpace': (space) => {
      if (space !== 'code' && space !== 'discussion') throw new Error('Paramètre invalide : space')
      deps.space?.(space)
      return undefined
    },
    'app:reportError': (report) => {
      const r = (typeof report === 'object' && report !== null ? report : {}) as Record<
        string,
        unknown
      >
      const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
      const source = text(r['source'], 40)
      const message = text(r['message'], 2000)
      const stack = text(r['stack'], 8000)
      log[uiErrorLevel(source, message, stack)](
        `Interface (${source || '?'}) : ${message || '(sans message)'}`,
        ...(stack ? [stack] : [])
      )
      return undefined
    },
    'app:showLog': () => {
      deps.showLog?.()
      return undefined
    },
    'app:alerts': () => deps.alerts?.list() ?? [],
    'app:dismissAlert': (kind) => {
      if (!isAppAlertKind(kind)) throw new Error('Paramètre invalide : kind')
      deps.alerts?.dismiss(kind)
      return undefined
    },
    'app:showCrashReport': () => {
      deps.alerts?.showReport()
      return undefined
    },
    'app:relaunch': () => {
      deps.relaunch?.()
      return undefined
    },
    'app:installOffer': () => deps.installer?.offer() ?? null,
    'app:install': async (scope) => {
      if (!deps.installer) throw new Error(t('ipc.unavailable.install'))
      await deps.installer.install(scope)
      return undefined
    },
    'app:dismissInstall': () => {
      deps.installer?.dismiss()
      return undefined
    },
    'app:resetPlan': () => fresh().plan(),
    'app:reset': (uninstall) => {
      if (typeof uninstall !== 'boolean') throw new Error('Paramètre invalide : uninstall')
      fresh().reset(uninstall)
      return undefined
    },
    'app:openTemporaryProfile': (freshAgents) => {
      if (typeof freshAgents !== 'boolean') throw new Error('Paramètre invalide : freshAgents')
      fresh().openTemporary(freshAgents)
      return undefined
    },
    'app:takeLaunch': () => deps.takeLaunch?.() ?? null,
    // Indisponible (sources) : `null`, la ligne des Réglages se masque sans erreur au journal.
    'app:commandStatus': () => deps.commandLine?.status() ?? null,
    'app:installCommand': () => commandLine().install(),
    'app:uninstallCommand': () => commandLine().uninstall(),
    'app:updateView': () => updates().view(),
    'app:updateCheck': () => updates().checkNow(),
    'app:updateDismiss': (value) => {
      updates().dismiss(version(value))
      return undefined
    },
    'app:updateOpen': (value) => {
      updates().open(version(value))
      return undefined
    },
    'about:technicalInfo': () => about().technicalInfo(),
    'about:close': () => {
      about().close()
      return undefined
    },
    'about:showChangelog': () => {
      about().showChangelog()
      return undefined
    },
    'help:open': (topic) => {
      // Sujet venu du renderer : seulement un de la liste (`HELP_TOPICS`).
      if (topic !== null && !isHelpTopic(topic)) throw new Error('Paramètre invalide : topic')
      help().open(topic)
      return undefined
    },
    'help:target': () => help().target(),
    'help:showChangelog': () => {
      help().showChangelog()
      return undefined
    }
  }
}

/**
 * Avertissement de Chromium quand un `ResizeObserver` n'a pas pu livrer toutes ses notifications
 * dans la même image (redimensionnement) : bénin, connu des navigateurs, sans objet `Error` ni pile.
 * Les deux formes connues, texte exact (fiche 259, D37).
 */
const RESIZE_OBSERVER_NOISE =
  /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)\.?$/

/**
 * Niveau d'une erreur de l'interface dans le journal : `debug` pour le seul bruit de
 * `ResizeObserver` (évènement `error` de la fenêtre, message exact, sans pile) ; tout le reste en
 * ERROR, pour ne masquer aucune vraie erreur.
 */
export function uiErrorLevel(source: string, message: string, stack: string): 'debug' | 'error' {
  return source === 'error' && !stack && RESIZE_OBSERVER_NOISE.test(message) ? 'debug' : 'error'
}
