/**
 * « Licences » de la ligne des skills Office (fiche 296, chasse 1.3) : ouvre les avis de licence
 * livrés avec l'app (`THIRD-PARTY-NOTICES.md`), qui disent aussi les mentions d'Ecma, de Microsoft
 * et du W3C des schémas XSD livrés avec les skills ; à défaut, le texte Apache 2.0 des skills.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { officeSkillsHandlers, type OfficeSkillsIpcDeps } from './ipc'
import { OfficeSkills, type OfficeSkillsDeps } from './service'

function skills(notices?: string): OfficeSkills {
  const deps: OfficeSkillsDeps = {
    bundle: '/livres',
    toolsDir: '/outils',
    home: '/maison',
    supported: true,
    enabled: () => true,
    path: () => undefined,
    globalSkillDirs: () => [],
    run: async () => '',
    ...(notices !== undefined ? { notices } : {})
  }
  return new OfficeSkills(deps)
}

function handlers(service: OfficeSkills, failing: readonly string[] = []) {
  const openPath = vi.fn(async (path: string) => (failing.includes(path) ? 'pas d’app' : ''))
  const deps: OfficeSkillsIpcDeps = {
    skills: service,
    openPath,
    reveal: vi.fn(),
    openExternal: vi.fn()
  }
  return { open: officeSkillsHandlers(deps)['officeSkills:open'], openPath }
}

describe('« Licences » des skills Office (chasse 1.3)', () => {
  it('avis livrés présents : ouverts, eux seuls', async () => {
    const notices = join(mkdtempSync(join(tmpdir(), 'avis-')), 'THIRD-PARTY-NOTICES.md')
    writeFileSync(notices, '# Third-party notices\n')
    const { open, openPath } = handlers(skills(notices))
    expect(await open('licenses')).toBe(true)
    expect(openPath.mock.calls).toEqual([[notices]])
  })

  it('avis absents (ou pas déclarés) : le texte Apache 2.0 des skills, comme avant', async () => {
    for (const service of [skills(join(tmpdir(), 'jamais-la.md')), skills()]) {
      const { open, openPath } = handlers(service)
      expect(await open('licenses')).toBe(true)
      expect(openPath.mock.calls).toEqual([[join('/livres', 'xlsx', 'LICENSE.txt')]])
    }
  })

  it('avis qui ne s’ouvrent pas (aucune app) : le texte Apache 2.0 ensuite ; rien ne s’ouvre : faux', async () => {
    const notices = join(mkdtempSync(join(tmpdir(), 'avis-')), 'THIRD-PARTY-NOTICES.md')
    writeFileSync(notices, 'x')
    const apache = join('/livres', 'xlsx', 'LICENSE.txt')
    const first = handlers(skills(notices), [notices])
    expect(await first.open('licenses')).toBe(true)
    expect(first.openPath.mock.calls).toEqual([[notices], [apache]])
    const none = handlers(skills(notices), [notices, apache])
    expect(await none.open('licenses')).toBe(false)
  })

  it('les avis livrés disent la licence des skills et les mentions Ecma, Microsoft et W3C des schémas', () => {
    const text = readFileSync(join(process.cwd(), 'THIRD-PARTY-NOTICES.md'), 'utf8')
    const section = text.slice(text.indexOf('## Office skills'), text.indexOf('## MesloLGS'))
    expect(section).toContain('Apache')
    expect(section).toContain('Ecma International')
    expect(section).toContain('Microsoft')
    expect(section).toContain('W3C')
    // Les textes eux-mêmes, en fin de fichier.
    expect(text).toContain('© 2015 Ecma International')
    expect(text).toContain('W3C software and document short notice')
  })

  it('l’app packagée livre ce fichier là où « Licences » le cherche', () => {
    const builder = readFileSync(join(process.cwd(), 'electron-builder.yml'), 'utf8')
    expect(builder).toContain(
      'from: THIRD-PARTY-NOTICES.md\n    to: licenses/THIRD-PARTY-NOTICES.md'
    )
    const app = readFileSync(join(process.cwd(), 'src', 'main', 'office-skills', 'app.ts'), 'utf8')
    expect(app).toContain("join(process.resourcesPath, 'licenses', 'THIRD-PARTY-NOTICES.md')")
  })
})
