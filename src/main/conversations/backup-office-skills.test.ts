/**
 * Sauvegarde du profil et skills Office (fiche 296, chasse 1.3) : les skills que Bobine pose dans
 * chaque discussion sont une copie de ce qu'elle livre, reposée à chaque lancement de l'agent ; ils
 * ne vont pas dans la sauvegarde. Ce que l'utilisateur ou l'agent a mis là y va, comme avant.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OFFICE_SKILLS } from '@shared/office-skills'
import { CREATED_MARK, PLACED_MARK, placeOfficeSkills } from '../office-skills/place'
import { backupProfile } from './backup'

/** Fichiers d'un dossier, chemins relatifs triés. */
const files = (dir: string, base = dir): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name), base) : [join(dir, e.name).slice(base.length + 1)]
    )
    .sort()

/** Skills livrés factices (un `SKILL.md` et un script chacun). */
function bundle(): string {
  const dir = mkdtempSync(join(tmpdir(), 'livres-'))
  for (const skill of OFFICE_SKILLS) {
    mkdirSync(join(dir, skill, 'scripts'), { recursive: true })
    writeFileSync(join(dir, skill, 'SKILL.md'), `# ${skill}\n`)
    writeFileSync(join(dir, skill, 'scripts', 'outil.py'), 'print(1)\n')
  }
  return dir
}

function discussion(userData: string, id = 'abc'): string {
  const folder = join(userData, 'discussions', id)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'Budget.xlsx'), 'x')
  return folder
}

const save = async (userData: string) => {
  const out = await backupProfile(userData, mkdtempSync(join(tmpdir(), 'sauv-')), '1.3.0')
  return (id = 'abc') => files(join(out, 'discussions', id))
}

describe('sauvegarde du profil : skills Office posés par Bobine (chasse 1.3)', () => {
  it('skills posés par Bobine : pas sauvegardés ; le document, si', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    expect(placeOfficeSkills(folder, bundle()).placed).toHaveLength(4)
    expect((await save(userData))()).toEqual(['Budget.xlsx'])
  })

  it('skills livrés réels (vendor) : pas un seul de leurs fichiers', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    placeOfficeSkills(folder, join(process.cwd(), 'vendor', 'office-skills'))
    expect((await save(userData))()).toEqual(['Budget.xlsx'])
  })

  it('un skill de l’utilisateur à côté : gardé, avec ses dossiers (et rien de Bobine)', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    placeOfficeSkills(folder, bundle())
    mkdirSync(join(folder, '.agents', 'skills', 'perso'))
    writeFileSync(join(folder, '.agents', 'skills', 'perso', 'SKILL.md'), '# perso\n')
    expect((await save(userData))()).toEqual([
      '.agents/.bobine-office-created',
      '.agents/skills/.bobine-office-created',
      '.agents/skills/perso/SKILL.md',
      'Budget.xlsx'
    ])
  })

  it('un dossier « docx » de l’utilisateur (sans la marque de Bobine) : gardé', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    mkdirSync(join(folder, '.agents', 'skills', 'docx'), { recursive: true })
    writeFileSync(join(folder, '.agents', 'skills', 'docx', 'SKILL.md'), '# le mien\n')
    const outcome = placeOfficeSkills(folder, bundle())
    expect(outcome.kept).toEqual(['docx'])
    expect((await save(userData))()).toEqual(['.agents/skills/docx/SKILL.md', 'Budget.xlsx'])
  })

  it('« .agents » créé par l’utilisateur : gardé (vide de Bobine), ses autres fichiers aussi', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    mkdirSync(join(folder, '.agents'))
    writeFileSync(join(folder, '.agents', 'notes.md'), 'à moi')
    placeOfficeSkills(folder, bundle())
    expect((await save(userData))()).toEqual(['.agents/notes.md', 'Budget.xlsx'])
  })

  it('dossiers de travail d’une pose interrompue : pas sauvegardés ; un « .bobine-… » de l’utilisateur, si', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    placeOfficeSkills(folder, bundle())
    const skills = join(folder, '.agents', 'skills')
    mkdirSync(join(skills, '.bobine-new-xlsx-123-0123abcd'))
    writeFileSync(join(skills, '.bobine-new-xlsx-123-0123abcd', 'SKILL.md'), 'à moitié')
    mkdirSync(join(skills, '.bobine-a-moi'))
    writeFileSync(join(skills, '.bobine-a-moi', 'x'), 'x')
    expect((await save(userData))()).toEqual([
      '.agents/.bobine-office-created',
      '.agents/skills/.bobine-a-moi/x',
      '.agents/skills/.bobine-office-created',
      'Budget.xlsx'
    ])
  })

  it('marque de Bobine hors de « .agents/skills/<skill> » : rien de spécial, tout sauvegardé', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    mkdirSync(join(folder, 'docs', 'xlsx'), { recursive: true })
    writeFileSync(join(folder, 'docs', 'xlsx', PLACED_MARK), '')
    writeFileSync(join(folder, 'docs', 'xlsx', 'a.txt'), 'a')
    mkdirSync(join(folder, 'autre'))
    writeFileSync(join(folder, 'autre', CREATED_MARK), '')
    expect((await save(userData))()).toEqual([
      'Budget.xlsx',
      'autre/.bobine-office-created',
      'docs/xlsx/.bobine-office-skill',
      'docs/xlsx/a.txt'
    ])
  })

  it('plusieurs discussions, skills posés ou non : chacune garde ses documents seulement', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const shipped = bundle()
    placeOfficeSkills(discussion(userData, 'd1'), shipped)
    discussion(userData, 'd2')
    placeOfficeSkills(discussion(userData, 'd3'), shipped)
    const saved = await save(userData)
    for (const id of ['d1', 'd2', 'd3']) expect(saved(id)).toEqual(['Budget.xlsx'])
  })

  it('retirés ensuite (skills désactivés) : rien à exclure, la sauvegarde est la même', async () => {
    const userData = mkdtempSync(join(tmpdir(), 'profil-'))
    const folder = discussion(userData)
    expect(existsSync(join(folder, '.agents'))).toBe(false)
    expect((await save(userData))()).toEqual(['Budget.xlsx'])
  })
})
