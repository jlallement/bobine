/**
 * Skills Office (fiche 296) branchés à l'app : skills livrés (ressources de l'app packagée, ou
 * `vendor/office-skills` du dépôt en développement), dossier fixe des outils, réglage, canaux IPC.
 * Seul ce fichier connaît Electron.
 */
import { app, shell } from 'electron'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PlatformFeatures } from '@shared/platform'
import type { AgentProfile } from '../agent/profiles'
import type { SettingsStore } from '../settings-store'
import type { OfficeSkillsIpcDeps } from './ipc'
import { OfficeSkills, type OfficeSkillsDeps } from './service'
import { runPython } from './tools'

/**
 * Dossier fixe des outils : celui de la commande à copier (`$HOME/Library/Application
 * Support/Bobine/office-tools`), quel que soit le profil de Bobine. `home` : le dossier personnel,
 * ou celui imposé aux essais (`BOBINE_CONFIG_HOME`).
 */
export const officeToolsDir = (home: string): string =>
  join(home, 'Library', 'Application Support', 'Bobine', 'office-tools')

/**
 * `configHome` : dossier personnel imposé aux essais (`BOBINE_CONFIG_HOME`), sinon celui de
 * l'utilisateur ; imposé, `XDG_CONFIG_HOME` n'est pas lu (skills du même nom).
 */
export function appOfficeSkills(
  configHome: string | undefined,
  features: Pick<PlatformFeatures, 'officeSkills'>,
  settings: Pick<SettingsStore, 'preferences'>,
  profiles: readonly Pick<AgentProfile, 'globalSkillDirs'>[]
): { service: OfficeSkills; ipc: OfficeSkillsIpcDeps; toolsDir: string } {
  const home = configHome ?? homedir()
  const bundle = app.isPackaged
    ? join(process.resourcesPath, 'office-skills')
    : join(app.getAppPath(), 'vendor', 'office-skills')
  // Avis de licence livrés (`electron-builder.yml`) ; en développement, ceux du dépôt.
  const notices = app.isPackaged
    ? join(process.resourcesPath, 'licenses', 'THIRD-PARTY-NOTICES.md')
    : join(app.getAppPath(), 'THIRD-PARTY-NOTICES.md')
  const toolsDir = officeToolsDir(home)
  const service = new OfficeSkills({
    bundle,
    notices,
    toolsDir,
    home,
    supported: features.officeSkills,
    enabled: () => settings.preferences().officeSkills,
    path: () => process.env['PATH'],
    // Imposé aux essais : `XDG_CONFIG_HOME` de l'utilisateur jamais regardé.
    globalSkillDirs: () => {
      const xdg = configHome ? undefined : process.env['XDG_CONFIG_HOME']
      return [...new Set(profiles.flatMap((p) => p.globalSkillDirs?.(home, xdg) ?? []))]
    },
    run: runPython(tmpdir()),
    // Essais de bout en bout seulement : Python de la machine et LibreOffice imposés (`oui` /
    // `non`, chemin de `soffice`), jamais ceux de la machine d'essai. Ignorés dans l'app
    // packagée (comme `BOBINE_FAKE_MCP_AUTH`, fiche 293).
    ...imposedForTests(process.env, app.isPackaged)
  })
  return {
    service,
    toolsDir,
    ipc: {
      skills: service,
      openPath: (path) => shell.openPath(path),
      reveal: (path) => shell.showItemInFolder(path),
      openExternal: (url) => void shell.openExternal(url)
    }
  }
}

/** Ce que les essais imposent (`BOBINE_OFFICE_MACHINE_PYTHON`, `BOBINE_OFFICE_LIBREOFFICE`). */
export function imposedForTests(
  env: NodeJS.ProcessEnv,
  packaged: boolean
): Pick<OfficeSkillsDeps, 'hasMachinePython' | 'libreOfficeApp'> {
  if (packaged) return {}
  const machine = env['BOBINE_OFFICE_MACHINE_PYTHON']
  const soffice = env['BOBINE_OFFICE_LIBREOFFICE']
  return {
    ...(machine === 'oui' || machine === 'non'
      ? { hasMachinePython: () => machine === 'oui' }
      : {}),
    ...(soffice ? { libreOfficeApp: soffice } : {})
  }
}
