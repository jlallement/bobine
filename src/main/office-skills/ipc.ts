/**
 * Canaux IPC des skills Office (fiche 296), branchés par `ipc.ts`. Le renderer ne donne aucun
 * chemin : `officeSkills:open` prend une cible d'une liste fermée, vérifiée ici.
 */
import type { IpcHandlers } from '@shared/ipc'
import { OFFICE_OPEN_TARGETS, PYTHON_ORG_URL, type OfficeOpenTarget } from '@shared/office-skills'
import type { OfficeSkills } from './service'

type OfficeChannel = Extract<keyof IpcHandlers, `officeSkills:${string}`>

/** Ce que les liens demandent au système (injecté : testable sans Electron). */
export interface OfficeSkillsIpcDeps {
  skills: Pick<OfficeSkills, 'status' | 'licenseFile' | 'existingToolsDir'> &
    Partial<Pick<OfficeSkills, 'noticesFile'>>
  /** Ouvre un fichier avec son app ; rend un message d'erreur, vide s'il s'est ouvert. */
  openPath: (path: string) => Promise<string>
  /** Montre un dossier dans le Finder. */
  reveal: (path: string) => void
  /** Ouvre une adresse dans le navigateur de l'utilisateur. */
  openExternal: (url: string) => void
}

const targetOf = (value: unknown): OfficeOpenTarget => {
  if (!OFFICE_OPEN_TARGETS.includes(value as OfficeOpenTarget)) {
    throw new Error('Paramètre invalide : target')
  }
  return value as OfficeOpenTarget
}

export function officeSkillsHandlers(
  deps: OfficeSkillsIpcDeps | undefined
): Pick<IpcHandlers, OfficeChannel> {
  const available = () => {
    if (!deps) throw new Error('Skills Office indisponibles')
    return deps
  }
  return {
    'officeSkills:status': async () => available().skills.status(),
    'officeSkills:open': async (target) => {
      const d = available()
      switch (targetOf(target)) {
        case 'tools': {
          // Seulement s'il existe : Bobine ne le crée jamais (elle n'installe rien).
          const dir = d.skills.existingToolsDir()
          if (!dir) return false
          d.reveal(dir)
          return true
        }
        case 'licenses': {
          // Les avis livrés (skills et mentions de leurs schémas), sinon le texte Apache 2.0.
          for (const file of [d.skills.noticesFile?.(), d.skills.licenseFile()]) {
            if (file && (await d.openPath(file)) === '') return true
          }
          return false
        }
        case 'python':
          d.openExternal(PYTHON_ORG_URL)
          return true
      }
    }
  }
}
