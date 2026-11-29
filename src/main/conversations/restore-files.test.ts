import { execFileSync } from 'node:child_process'
import {
  closeSync,
  constants,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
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

/** Fichiers non ordinaires et liens physiques (chasse 1.3, fiche 296 : remise des fichiers). */
describe.skipIf(process.platform === 'win32')('fichiers non ordinaires, liens physiques', () => {
  const room = () => mkdtempSync(join(tmpdir(), 'restore-'))
  /** Débloque un `open` resté en attente d'écrivain sur le tube (sinon l'essai ne finit pas). */
  const unblock = (fifo: string) => {
    try {
      closeSync(openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK))
    } catch {
      // Aucun lecteur en attente : rien n'est resté bloqué.
    }
  }

  it('tube nommé à la place du fichier : ni bloqué, ni lu, ni écrit (« pas touché »)', async () => {
    const root = room()
    const fifo = join(root, 'notes.md')
    execFileSync('mkfifo', [fifo])
    const change = full(fifo, 'avant', 'après')
    // Borne d'un blocage (le défaut attendait sans fin), pas une attente : le résultat arrive tout
    // de suite quand rien ne bloque.
    const blocked = () =>
      // eslint-disable-next-line no-restricted-syntax -- borne d'un blocage, jamais attendue si tout va bien
      new Promise<string>((done) => setTimeout(() => done('bloqué'), 1500).unref())
    const outcome = await Promise.race([
      planRestore(root, [change]).then((p) => p[0]?.status ?? 'vide'),
      blocked()
    ])
    unblock(fifo)
    expect(outcome).toBe('outside')
    const applied = await Promise.race([applyRestore(root, [change]), blocked()])
    unblock(fifo)
    expect(applied).toEqual({ restored: [], skipped: [fifo] })
    expect(lstatSync(fifo).isFIFO()).toBe(true)
  })

  it('tube nommé « créé » par l’agent : jamais supprimé', async () => {
    const root = room()
    const fifo = join(root, 'cree.md')
    execFileSync('mkfifo', [fifo])
    const change = full(fifo, null, 'nouveau')
    expect((await planRestore(root, [change]))[0]?.status).toBe('outside')
    await applyRestore(root, [change])
    expect(lstatSync(fifo).isFIFO()).toBe(true)
  })

  it('dossier à la place du fichier : inchangé (comme avant), jamais touché', async () => {
    const root = room()
    mkdirSync(join(root, 'f.txt'))
    const created = full(join(root, 'f.txt'), null, 'nouveau')
    const edited = full(join(root, 'f.txt'), 'avant', 'après')
    expect((await planRestore(root, [created, edited])).map((p) => p.status)).toEqual([
      'unchanged',
      'conflict'
    ])
    await applyRestore(root, [created, edited])
    expect(lstatSync(join(root, 'f.txt')).isDirectory()).toBe(true)
  })

  it('lien physique vers un fichier hors du dossier : jamais réécrit ni supprimé', async () => {
    const outsideDir = mkdtempSync(join(tmpdir(), 'restore-dehors-'))
    const outside = join(outsideDir, 'perso.txt')
    writeFileSync(outside, 'après')
    const root = room()
    const inner = join(root, 'doc.txt')
    linkSync(outside, inner)
    const changes = [full(inner, 'avant', 'après')]
    expect((await planRestore(root, changes))[0]?.status).toBe('outside')
    expect(await applyRestore(root, changes)).toEqual({ restored: [], skipped: [inner] })
    expect(readFileSync(outside, 'utf8')).toBe('après')
    // « Créé » par l'agent : pas supprimé non plus (l'autre nom resterait, mais le dossier change).
    const created = [full(inner, null, 'après')]
    await applyRestore(root, created)
    expect(existsSync(inner)).toBe(true)
  })

  it('lien physique entre deux fichiers du dossier : pas touché non plus (l’autre changerait)', async () => {
    const root = room()
    writeFileSync(join(root, 'a.txt'), 'après')
    linkSync(join(root, 'a.txt'), join(root, 'b.txt'))
    const change = full(join(root, 'a.txt'), 'avant', 'après')
    expect((await planRestore(root, [change]))[0]?.status).toBe('outside')
    await applyRestore(root, [change])
    expect(readFileSync(join(root, 'b.txt'), 'utf8')).toBe('après')
  })

  it('lien physique retiré (nlink revenu à 1) : remise normale', async () => {
    const root = room()
    writeFileSync(join(root, 'a.txt'), 'après')
    linkSync(join(root, 'a.txt'), join(root, 'b.txt'))
    rmSync(join(root, 'b.txt'))
    const change = full(join(root, 'a.txt'), 'avant', 'après')
    expect(await applyRestore(root, [change])).toEqual({
      restored: [join(root, 'a.txt')],
      skipped: []
    })
    expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('avant')
  })

  it('fichier ordinaire voisin d’un tube : remis normalement, le tube laissé', async () => {
    const root = room()
    writeFileSync(join(root, 'ok.txt'), 'après')
    execFileSync('mkfifo', [join(root, 'tube')])
    const changes = [
      full(join(root, 'ok.txt'), 'avant', 'après'),
      full(join(root, 'tube'), 'x', 'y')
    ]
    expect((await planRestore(root, changes)).map((p) => p.status)).toEqual(['restore', 'outside'])
    const { restored, skipped } = await applyRestore(root, changes)
    expect(restored).toEqual([join(root, 'ok.txt')])
    expect(skipped).toEqual([join(root, 'tube')])
    expect(readFileSync(join(root, 'ok.txt'), 'utf8')).toBe('avant')
  })
})
