import { describe, expect, it, vi } from 'vitest'
import { PYTHON_ORG_URL } from '@shared/office-skills'
import { officeSkillsHandlers, type OfficeSkillsIpcDeps } from './ipc'

function deps(toolsDir?: string) {
  const d = {
    skills: {
      status: vi.fn(),
      licenseFile: () => '/livres/xlsx/LICENSE.txt',
      existingToolsDir: () => toolsDir
    },
    openPath: vi.fn(async () => ''),
    reveal: vi.fn(),
    openExternal: vi.fn()
  } satisfies OfficeSkillsIpcDeps
  return d
}

describe('canaux des skills Office (fiche 296)', () => {
  it('une cible hors de la liste fermée est refusée ; rien ouvert', async () => {
    const d = deps('/outils')
    const handlers = officeSkillsHandlers(d)
    for (const bad of ['/etc/passwd', 'https://exemple.org', 1, undefined, 'TOOLS']) {
      await expect(handlers['officeSkills:open'](bad as never)).rejects.toThrow(
        'Paramètre invalide : target'
      )
    }
    expect(d.openPath).not.toHaveBeenCalled()
    expect(d.reveal).not.toHaveBeenCalled()
    expect(d.openExternal).not.toHaveBeenCalled()
  })

  it('« Afficher dans le Finder » : seulement le dossier des outils, s’il existe', async () => {
    const absent = deps()
    expect(await officeSkillsHandlers(absent)['officeSkills:open']('tools')).toBe(false)
    expect(absent.reveal).not.toHaveBeenCalled()
    const present = deps('/outils')
    expect(await officeSkillsHandlers(present)['officeSkills:open']('tools')).toBe(true)
    expect(present.reveal).toHaveBeenCalledWith('/outils')
  })

  it('« Licences » : le texte livré ; « python.org » : la page constante', async () => {
    const d = deps()
    const handlers = officeSkillsHandlers(d)
    expect(await handlers['officeSkills:open']('licenses')).toBe(true)
    expect(d.openPath).toHaveBeenCalledWith('/livres/xlsx/LICENSE.txt')
    expect(await handlers['officeSkills:open']('python')).toBe(true)
    expect(d.openExternal).toHaveBeenCalledWith(PYTHON_ORG_URL)
    expect(PYTHON_ORG_URL).toBe('https://www.python.org/downloads/macos/')
  })

  it('sans service : les canaux refusent', async () => {
    const handlers = officeSkillsHandlers(undefined)
    await expect(handlers['officeSkills:status']()).rejects.toThrow('indisponibles')
  })
})
