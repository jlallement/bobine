import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { OFFICE_SKILLS } from '@shared/office-skills'
import { CREATED_MARK, PLACED_MARK, placeOfficeSkills, removeOfficeSkills } from './place'
import { POSIX_MODES } from '../test-platform'

const made: string[] = []
const temp = (prefix: string): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  made.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of made.splice(0)) {
    // Un fichier rendu illisible par un essai : lisible à nouveau pour être effacé.
    try {
      chmodSync(join(dir, '.agents', 'skills', 'xlsx', 'SKILL.md'), 0o644)
    } catch {
      // Absent.
    }
    rmSync(dir, { recursive: true, force: true })
  }
})

/** Faux skills livrés : un `SKILL.md`, un script exécutable, un sous-dossier. */
function bundle(): string {
  const dir = temp('skills-livres-')
  for (const skill of OFFICE_SKILLS) {
    mkdirSync(join(dir, skill, 'scripts', 'office'), { recursive: true })
    writeFileSync(join(dir, skill, 'SKILL.md'), `---\nname: ${skill}\n---\n# ${skill}\n`)
    writeFileSync(join(dir, skill, 'LICENSE.txt'), 'Apache License 2.0\n')
    writeFileSync(join(dir, skill, 'scripts', 'office', 'validate.py'), 'print("ok")\n')
    chmodSync(join(dir, skill, 'scripts', 'office', 'validate.py'), 0o755)
  }
  return dir
}

const skillsOf = (folder: string) => join(folder, '.agents', 'skills')
const read = (path: string) => readFileSync(path, 'utf8')

// Skills Office : macOS seulement (R15) ; droits et liens symboliques POSIX.
describe.skipIf(!POSIX_MODES)('pose des skills Office dans une discussion (fiche 296)', () => {
  it('dossier neuf : les quatre skills, copies exactes, droits d’exécution gardés, marqués', () => {
    const source = bundle()
    const folder = temp('discussion-')
    const outcome = placeOfficeSkills(folder, source)
    expect(outcome).toEqual({ placed: [...OFFICE_SKILLS], unchanged: [], kept: [] })
    for (const skill of OFFICE_SKILLS) {
      const target = join(skillsOf(folder), skill)
      expect(read(join(target, 'SKILL.md'))).toBe(read(join(source, skill, 'SKILL.md')))
      expect(lstatSync(join(target, 'scripts', 'office', 'validate.py')).mode & 0o111).not.toBe(0)
      expect(lstatSync(join(target, 'SKILL.md')).mode & 0o111).toBe(0)
      expect(lstatSync(join(target, PLACED_MARK)).isFile()).toBe(true)
    }
    // Aucun dossier de travail laissé.
    expect(readdirSync(skillsOf(folder)).sort()).toEqual([CREATED_MARK, ...OFFICE_SKILLS].sort())
  })

  it('deuxième lancement : rien à refaire ; un fichier changé ou ajouté par l’agent est remis', () => {
    const source = bundle()
    const folder = temp('discussion-')
    placeOfficeSkills(folder, source)
    expect(placeOfficeSkills(folder, source)).toEqual({
      placed: [],
      unchanged: [...OFFICE_SKILLS],
      kept: []
    })
    writeFileSync(join(skillsOf(folder), 'xlsx', 'SKILL.md'), 'modifié par l’agent\n')
    writeFileSync(join(skillsOf(folder), 'docx', 'ajout.py'), 'print(1)\n')
    chmodSync(join(skillsOf(folder), 'pdf', 'scripts', 'office', 'validate.py'), 0o644)
    const again = placeOfficeSkills(folder, source)
    expect(again.placed.sort()).toEqual(['docx', 'pdf', 'xlsx'])
    expect(read(join(skillsOf(folder), 'xlsx', 'SKILL.md'))).toBe(
      read(join(source, 'xlsx', 'SKILL.md'))
    )
    expect(existsSync(join(skillsOf(folder), 'docx', 'ajout.py'))).toBe(false)
    expect(
      lstatSync(join(skillsOf(folder), 'pdf', 'scripts', 'office', 'validate.py')).mode & 0o111
    ).not.toBe(0)
  })

  it('un lien symbolique posé dans un skill de Bobine (vers un fichier extérieur) : remplacé, l’extérieur intact', () => {
    const source = bundle()
    const folder = temp('discussion-')
    const outside = join(temp('dehors-'), 'secret.txt')
    writeFileSync(outside, 'ne pas toucher\n')
    placeOfficeSkills(folder, source)
    const skill = join(skillsOf(folder), 'xlsx', 'SKILL.md')
    rmSync(skill)
    symlinkSync(outside, skill)
    expect(placeOfficeSkills(folder, source).placed).toEqual(['xlsx'])
    expect(lstatSync(skill).isSymbolicLink()).toBe(false)
    expect(read(outside)).toBe('ne pas toucher\n')
  })

  // Fichier illisible : sans effet pour root (conteneur), qui lirait tout.
  it.skipIf(process.getuid?.() === 0)(
    'un skill du même nom sans la marque de Bobine : ni lu, ni modifié, ni retiré',
    () => {
      const source = bundle()
      const folder = temp('discussion-')
      const mine = join(skillsOf(folder), 'xlsx')
      mkdirSync(mine, { recursive: true })
      writeFileSync(join(mine, 'SKILL.md'), 'le mien\n')
      // Illisible : une lecture lèverait (et la pose le dirait refusée).
      chmodSync(join(mine, 'SKILL.md'), 0o000)
      const outcome = placeOfficeSkills(folder, source)
      expect(outcome.kept).toEqual(['xlsx'])
      expect(outcome.refused).toBeUndefined()
      expect(outcome.placed.sort()).toEqual(['docx', 'pdf', 'pptx'])
      expect(readdirSync(mine)).toEqual(['SKILL.md'])
      expect(removeOfficeSkills(folder).sort()).toEqual(['docx', 'pdf', 'pptx'])
      expect(readdirSync(mine)).toEqual(['SKILL.md'])
      chmodSync(join(mine, 'SKILL.md'), 0o644)
      expect(read(join(mine, 'SKILL.md'))).toBe('le mien\n')
    }
  )

  it('`.agents` lien symbolique (vers un dossier extérieur) : jamais suivi, rien n’y est écrit', () => {
    const source = bundle()
    const folder = temp('discussion-')
    const outside = temp('dehors-')
    symlinkSync(outside, join(folder, '.agents'))
    const outcome = placeOfficeSkills(folder, source)
    expect(outcome.refused).toBe(".agents n'est pas un dossier")
    expect(outcome.placed).toEqual([])
    expect(readdirSync(outside)).toEqual([])
    expect(removeOfficeSkills(folder)).toEqual([])
    expect(readdirSync(outside)).toEqual([])
  })

  it('`.agents/skills` lien symbolique, ou un fichier : rien posé ni retiré à travers', () => {
    const source = bundle()
    const folder = temp('discussion-')
    const outside = temp('dehors-')
    mkdirSync(join(folder, '.agents'))
    symlinkSync(outside, skillsOf(folder))
    expect(placeOfficeSkills(folder, source).refused).toBe("skills n'est pas un dossier")
    expect(readdirSync(outside)).toEqual([])
    const other = temp('discussion-')
    writeFileSync(join(other, '.agents'), 'fichier')
    expect(placeOfficeSkills(other, source).refused).toBe(".agents n'est pas un dossier")
  })

  it('un skill de Bobine remplacé par un lien symbolique : ni suivi, ni retiré (pas marqué)', () => {
    const source = bundle()
    const folder = temp('discussion-')
    const outside = temp('dehors-')
    writeFileSync(join(outside, PLACED_MARK), '')
    placeOfficeSkills(folder, source)
    rmSync(join(skillsOf(folder), 'pptx'), { recursive: true })
    symlinkSync(outside, join(skillsOf(folder), 'pptx'))
    expect(placeOfficeSkills(folder, source).kept).toEqual(['pptx'])
    removeOfficeSkills(folder)
    expect(readdirSync(outside)).toEqual([PLACED_MARK])
  })

  it('dossier de la discussion absent : refusé, jamais créé', () => {
    const folder = join(temp('parent-'), 'disparu')
    expect(placeOfficeSkills(folder, bundle()).refused).toBe(
      'dossier de la discussion absent ou pas un dossier'
    )
    expect(existsSync(folder)).toBe(false)
  })

  it('copie à moitié faite laissée par un arrêt brutal : retirée à la pose suivante', () => {
    const source = bundle()
    const folder = temp('discussion-')
    placeOfficeSkills(folder, source)
    const leftover = join(skillsOf(folder), '.bobine-new-xlsx-1-abcd1234')
    mkdirSync(leftover)
    writeFileSync(join(leftover, 'SKILL.md'), 'à moitié')
    placeOfficeSkills(folder, source)
    expect(existsSync(leftover)).toBe(false)
  })

  it('skills livrés introuvables : rien de posé à moitié, refusé, jamais d’exception', () => {
    const folder = temp('discussion-')
    const outcome = placeOfficeSkills(folder, join(temp('vide-'), 'absent'))
    expect(outcome.refused).toBe('erreur')
    expect(readdirSync(skillsOf(folder))).toEqual([CREATED_MARK])
  })
})

describe.skipIf(!POSIX_MODES)('retrait des skills Office (fiche 296)', () => {
  it('retire les skills de Bobine, puis `.agents/skills` et `.agents` s’ils sont vides', () => {
    const source = bundle()
    const folder = temp('discussion-')
    writeFileSync(join(folder, 'Budget.xlsx'), 'document')
    placeOfficeSkills(folder, source)
    expect(removeOfficeSkills(folder).sort()).toEqual([...OFFICE_SKILLS].sort())
    expect(readdirSync(folder)).toEqual(['Budget.xlsx'])
  })

  it('garde `.agents` quand autre chose y est (un autre skill, un fichier)', () => {
    const source = bundle()
    const folder = temp('discussion-')
    placeOfficeSkills(folder, source)
    mkdirSync(join(skillsOf(folder), 'autre'))
    removeOfficeSkills(folder)
    expect(readdirSync(skillsOf(folder)).sort()).toEqual([CREATED_MARK, 'autre'])
  })

  it('sans `.agents` : rien à faire, rien créé', () => {
    const folder = temp('discussion-')
    expect(removeOfficeSkills(folder)).toEqual([])
    expect(readdirSync(folder)).toEqual([])
  })

  it('`.agents` de l’utilisateur : gardé ; seul `.agents/skills`, créé par Bobine, s’en va', () => {
    const source = bundle()
    const folder = temp('discussion-')
    mkdirSync(join(folder, '.agents'))
    placeOfficeSkills(folder, source)
    expect(readdirSync(join(folder, '.agents'))).toEqual(['skills'])
    removeOfficeSkills(folder)
    expect(readdirSync(join(folder, '.agents'))).toEqual([])
  })

  it('jamais activés : un `.agents/skills` de l’utilisateur n’est ni modifié ni retiré', () => {
    const folder = temp('discussion-')
    const own = join(skillsOf(folder), '.bobine-new-xlsx-1-abcd1234')
    mkdirSync(own, { recursive: true })
    // Même un nom de dossier de travail : sans `.agents/skills` créé par Bobine, il reste.
    expect(removeOfficeSkills(folder)).toEqual([])
    expect(existsSync(own)).toBe(true)
  })

  it('un `.bobine-…` de l’utilisateur à côté des skills de Bobine : jamais repris', () => {
    const source = bundle()
    const folder = temp('discussion-')
    placeOfficeSkills(folder, source)
    const own = join(skillsOf(folder), '.bobine-mes-notes')
    mkdirSync(own)
    placeOfficeSkills(folder, source)
    removeOfficeSkills(folder)
    expect(existsSync(own)).toBe(true)
  })
})
