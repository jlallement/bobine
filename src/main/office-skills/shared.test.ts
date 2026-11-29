import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  OFFICE_COMMAND_WITH_NODE,
  OFFICE_COMMAND_WITHOUT_NODE,
  OFFICE_SKILLS,
  OFFICE_SKILLS_SOURCE,
  isOfficeDocument,
  officeCommand,
  skillMarkOf,
  withSkill
} from '@shared/office-skills'

const root = join(__dirname, '..', '..', '..')

describe('commande à copier (fiche 296)', () => {
  it('octet pour octet celle de la fiche ; sans Node, la même arrêtée avant `&& npm install`', () => {
    const spec = readFileSync(join(root, 'docs', 'features', '296-skills-office.md'), 'utf8')
    const fenced = /Avec Node :\n\n```sh\n(.+)\n```/.exec(spec)?.[1]
    expect(fenced).toBeDefined()
    expect(OFFICE_COMMAND_WITH_NODE).toBe(fenced)
    expect(OFFICE_COMMAND_WITHOUT_NODE).toBe(fenced?.slice(0, fenced.indexOf(' && npm install')))
    expect(officeCommand(true)).toBe(OFFICE_COMMAND_WITH_NODE)
    expect(officeCommand(false)).toBe(OFFICE_COMMAND_WITHOUT_NODE)
  })

  it('constante : ni `sudo`, ni compilation, ni scripts d’installation, rien hors du dossier fixe', () => {
    for (const command of [OFFICE_COMMAND_WITH_NODE, OFFICE_COMMAND_WITHOUT_NODE]) {
      expect(command).not.toMatch(/\bsudo\b|curl|wget|\|\s*sh\b/)
      expect(command).toContain('--only-binary :all:')
      expect(command.split('"').filter((_, i) => i % 2 === 1)).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^\$HOME\/Library\/Application Support\/Bobine\/office-tools\//)
        ])
      )
    }
    expect(OFFICE_COMMAND_WITH_NODE).toContain('--ignore-scripts')
  })
})

describe('documents Office et marque du skill (fiche 296)', () => {
  it('extensions sans casse ; rien d’autre', () => {
    expect(['Note.docx', 'B.XLSX', 'deck.pptx', 'r.pdf'].every(isOfficeDocument)).toBe(true)
    expect(['notes.doc', 'a.csv', 'pdf', 'x.pdf.txt'].some(isOfficeDocument)).toBe(false)
  })

  it('la marque : un nom court seulement, sinon ignorée ; gardée d’une mise à jour à l’autre', () => {
    expect(skillMarkOf({ _meta: { 'bobine/skill': 'xlsx' } })).toBe('xlsx')
    for (const bad of ['', 'a b', '../x', '<img>', 'x'.repeat(65), 3]) {
      expect(skillMarkOf({ _meta: { 'bobine/skill': bad } })).toBeUndefined()
    }
    expect(withSkill({}, 'pdf')).toEqual({ skill: 'pdf' })
    expect(withSkill({ _meta: null })).toEqual({})
  })
})

/** Identifiant git d'un fichier (`git hash-object`) : comparé au commit publié. */
const gitBlob = (content: Buffer) =>
  createHash('sha1')
    .update(Buffer.concat([Buffer.from(`blob ${content.length}\0`), content]))
    .digest('hex')

function files(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name: string) => {
    const path = join(dir, name)
    if (lstatSync(path).isDirectory()) return files(path, base)
    return [relative(base, path).split(sep).join('/')]
  })
}

describe('skills livrés (fiche 296, ADR-0079)', () => {
  const vendor = join(root, 'vendor', 'office-skills')
  const manifest = JSON.parse(readFileSync(join(root, 'vendor', 'office-skills.json'), 'utf8')) as {
    repository: string
    commit: string
    date: string
    excluded: string[]
    files: Record<string, string>
  }

  it('source, commit et date : ceux de l’app', () => {
    expect(manifest.repository).toBe(OFFICE_SKILLS_SOURCE.repository)
    expect(manifest.commit).toBe(OFFICE_SKILLS_SOURCE.commit)
    expect(manifest.date).toBe(OFFICE_SKILLS_SOURCE.date)
  })

  it('chaque fichier livré est celui du commit (identifiant git) ou un schéma décrit à part, rien d’autre', () => {
    // Schémas Ecma et points d'entrée de Bobine (R12) : vérifiés par `schemas.test.ts`.
    const schemas = JSON.parse(
      readFileSync(join(root, 'vendor', 'office-schemas.json'), 'utf8')
    ) as {
      skills: string[]
      ecma: { files: Record<string, string> }
      bobine: Record<string, string>
    }
    const added = schemas.skills.flatMap((skill) =>
      [...Object.keys(schemas.ecma.files), ...Object.keys(schemas.bobine)].map(
        (name) => `${skill}/scripts/office/schemas/${name}`
      )
    )
    const shipped = files(vendor).sort()
    expect(shipped).toEqual([...Object.keys(manifest.files), ...added].sort())
    for (const name of shipped.filter((n) => !added.includes(n))) {
      expect([name, gitBlob(readFileSync(join(vendor, name)))]).toEqual([
        name,
        manifest.files[name]
      ])
    }
  })

  it('les quatre skills, chacun avec son texte de licence Apache 2.0', () => {
    expect(readdirSync(vendor).sort()).toEqual([...OFFICE_SKILLS].sort())
    for (const skill of OFFICE_SKILLS) {
      expect(readFileSync(join(vendor, skill, 'LICENSE.txt'), 'utf8')).toContain(
        'Apache License\n                           Version 2.0, January 2004'
      )
      expect(existsSync(join(vendor, skill, 'SKILL.md'))).toBe(true)
    }
  })

  it('schémas XSD du commit : seuls ceux de Microsoft et `xml.xsd` (W3C) sont repris (R12)', () => {
    expect(manifest.excluded).toEqual([
      '*/scripts/office/schemas/ISO-IEC29500-4_2016/ (except xml.xsd)',
      '*/scripts/office/schemas/ecma/',
      '*/scripts/office/schemas/mce/'
    ])
    const fromCommit = Object.keys(manifest.files).filter((n) => n.includes('/schemas/'))
    for (const skill of ['docx', 'xlsx', 'pptx']) {
      const mine = fromCommit.filter((n) => n.startsWith(`${skill}/`))
      expect(mine.map((n) => n.replace(`${skill}/scripts/office/schemas/`, '')).sort()).toEqual([
        'ISO-IEC29500-4_2016/xml.xsd',
        'microsoft/wml-2010.xsd',
        'microsoft/wml-2012.xsd',
        'microsoft/wml-2018.xsd',
        'microsoft/wml-cex-2018.xsd',
        'microsoft/wml-cid-2016.xsd',
        'microsoft/wml-sdtdatahash-2020.xsd',
        'microsoft/wml-symex-2015.xsd'
      ])
    }
    expect(fromCommit.some((n) => n.startsWith('pdf/'))).toBe(false)
  })
})
