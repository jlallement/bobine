import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyRestore, planRestore } from './restore-files'

const full = (path: string, oldText: string | null, newText: string) => ({
  path,
  edits: [{ oldText, newText }]
})

describe('remettre les fichiers dans leur état d’alors (fiche 023)', () => {
  it('diffs complets (Bob) : remis, créé → supprimé, modifié depuis → pas touché, hors dossier → refusé', async () => {
    const root = mkdtempSync(join(tmpdir(), 'restore-'))
    writeFileSync(join(root, 'a.txt'), 'après')
    writeFileSync(join(root, 'cree.txt'), 'nouveau')
    writeFileSync(join(root, 'touche.txt'), 'modifié à la main')
    writeFileSync(join(root, 'pareil.txt'), 'avant')
    const changes = [
      full(join(root, 'a.txt'), 'avant', 'après'),
      full(join(root, 'cree.txt'), null, 'nouveau'),
      full(join(root, 'touche.txt'), 'v1', 'v2'),
      full(join(root, 'pareil.txt'), 'avant', 'après'),
      full('/etc/hosts', 'x', 'y')
    ]
    const plan = await planRestore(root, changes)
    expect(plan.map((p) => p.status)).toEqual([
      'restore',
      'restore',
      'conflict',
      'unchanged',
      'outside'
    ])
    expect(plan[1]?.created).toBe(true)
    const { restored, skipped } = await applyRestore(root, changes)
    expect(restored).toEqual([join(root, 'a.txt'), join(root, 'cree.txt')])
    // `/etc/hosts` résolu depuis le dossier (sous Windows, à la racine de son lecteur).
    expect(skipped).toEqual([join(root, 'touche.txt'), resolve(root, '/etc/hosts')])
    expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('avant')
    expect(existsSync(join(root, 'cree.txt'))).toBe(false)
    expect(readFileSync(join(root, 'touche.txt'), 'utf8')).toBe('modifié à la main')
  })

  it('fichier vide existant réécrit (`oldText: ""`, fiche 203) : remis vide, jamais supprimé', async () => {
    const root = mkdtempSync(join(tmpdir(), 'restore-'))
    const file = join(root, 'vide.txt')
    writeFileSync(file, 'contenu\n')
    const change = full(file, '', 'contenu\n')
    const [item] = await planRestore(root, [change])
    expect(item).toMatchObject({ status: 'restore', created: false, target: '' })
    await applyRestore(root, [change])
    expect(readFileSync(file, 'utf8')).toBe('')
  })

  it('diffs par extrait (OpenCode) : défaits du dernier au premier', async () => {
    const root = mkdtempSync(join(tmpdir(), 'restore-'))
    const file = join(root, 'notes.txt')
    writeFileSync(file, 'Titre\nVersion 3\nfin\n')
    const change = {
      path: file,
      edits: [
        { oldText: 'Version 1', newText: 'Version 2' },
        { oldText: 'Version 2', newText: 'Version 3' }
      ]
    }
    expect((await planRestore(root, [change]))[0]?.status).toBe('restore')
    await applyRestore(root, [change])
    expect(readFileSync(file, 'utf8')).toBe('Titre\nVersion 1\nfin\n')
    // Extrait introuvable ou ambigu : pas touché.
    writeFileSync(file, 'Version 2 et Version 2\n')
    const ambiguous = { path: file, edits: [{ oldText: 'Version 1', newText: 'Version 2' }] }
    expect((await planRestore(root, [ambiguous]))[0]?.status).toBe('conflict')
  })

  it('chemins relatifs : résolus dans le dossier de la conversation', async () => {
    const root = mkdtempSync(join(tmpdir(), 'restore-'))
    writeFileSync(join(root, 'r.txt'), 'neuf')
    const plan = await planRestore(root, [
      full('r.txt', 'ancien', 'neuf'),
      full('../dehors.txt', 'a', 'b')
    ])
    expect(plan.map((p) => p.status)).toEqual(['restore', 'outside'])
  })
})

// Fiche 299 : la garde ne compare pas que le texte des chemins. Un dossier (ou le fichier lui-même)
// qui est un lien symbolique vers l'extérieur ne fait jamais écrire ni supprimer dehors. Sous
// Windows, créer un lien symbolique demande des droits qu'on n'a pas toujours : ces essais sautent.
describe.skipIf(process.platform === 'win32')('liens symboliques (fiche 299)', () => {
  const scene = () => {
    const root = mkdtempSync(join(tmpdir(), 'restore-'))
    const outside = mkdtempSync(join(tmpdir(), 'restore-dehors-'))
    symlinkSync(outside, join(root, 'd'))
    return { root, outside }
  }

  it('dossier lien vers l’extérieur : le fichier remis n’est pas écrit dehors', async () => {
    const { root, outside } = scene()
    writeFileSync(join(outside, 'f.txt'), 'après')
    const change = full(join(root, 'd', 'f.txt'), 'avant', 'après')
    expect((await planRestore(root, [change]))[0]?.status).toBe('outside')
    const { restored, skipped } = await applyRestore(root, [change])
    expect(restored).toEqual([])
    expect(skipped).toEqual([join(root, 'd', 'f.txt')])
    expect(readFileSync(join(outside, 'f.txt'), 'utf8')).toBe('après')
  })

  it('dossier lien vers l’extérieur : le fichier « créé » n’est pas supprimé dehors', async () => {
    const { root, outside } = scene()
    writeFileSync(join(outside, 'nouveau.txt'), 'nouveau')
    const change = full(join(root, 'd', 'nouveau.txt'), null, 'nouveau')
    expect((await planRestore(root, [change]))[0]?.status).toBe('outside')
    await applyRestore(root, [change])
    expect(readFileSync(join(outside, 'nouveau.txt'), 'utf8')).toBe('nouveau')
  })

  it('lien à plusieurs niveaux (d/sous/f.txt) : refusé aussi', async () => {
    const { root, outside } = scene()
    mkdirSync(join(outside, 'sous'))
    writeFileSync(join(outside, 'sous', 'f.txt'), 'après')
    const change = full(join(root, 'd', 'sous', 'f.txt'), 'avant', 'après')
    await applyRestore(root, [change])
    expect(readFileSync(join(outside, 'sous', 'f.txt'), 'utf8')).toBe('après')
  })

  it('fichier lui-même lien symbolique (vers dehors ou dedans) : ni écrit ni supprimé', async () => {
    const { root, outside } = scene()
    writeFileSync(join(outside, 'cle.txt'), 'après')
    symlinkSync(join(outside, 'cle.txt'), join(root, 'lien.txt'))
    writeFileSync(join(root, 'vrai.txt'), 'après')
    symlinkSync(join(root, 'vrai.txt'), join(root, 'lien-dedans.txt'))
    writeFileSync(join(outside, 'cree.txt'), 'nouveau')
    symlinkSync(join(outside, 'cree.txt'), join(root, 'lien-cree.txt'))
    const changes = [
      full(join(root, 'lien.txt'), 'avant', 'après'),
      full(join(root, 'lien-dedans.txt'), 'avant', 'après'),
      full(join(root, 'lien-cree.txt'), null, 'nouveau')
    ]
    expect((await planRestore(root, changes)).map((p) => p.status)).toEqual([
      'outside',
      'outside',
      'outside'
    ])
    const { restored } = await applyRestore(root, changes)
    expect(restored).toEqual([])
    expect(readFileSync(join(outside, 'cle.txt'), 'utf8')).toBe('après')
    expect(readFileSync(join(root, 'vrai.txt'), 'utf8')).toBe('après')
    expect(existsSync(join(root, 'lien-cree.txt'))).toBe(true)
  })

  it('dossier de la conversation atteint par un lien : remise normale', async () => {
    const real = mkdtempSync(join(tmpdir(), 'restore-vrai-'))
    const alias = join(mkdtempSync(join(tmpdir(), 'restore-alias-')), 'projet')
    symlinkSync(real, alias)
    mkdirSync(join(real, 'src'))
    writeFileSync(join(real, 'src', 'a.txt'), 'après')
    const change = full(join(alias, 'src', 'a.txt'), 'avant', 'après')
    const { restored } = await applyRestore(alias, [change])
    expect(restored).toEqual([join(alias, 'src', 'a.txt')])
    expect(readFileSync(join(real, 'src', 'a.txt'), 'utf8')).toBe('avant')
  })
})
