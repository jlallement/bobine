import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  mp4Outline,
  mvhdDurationMs,
  outlineMs,
  playable,
  recordingFileName,
  recordingsDir
} from './recording-file'
import { fakeMp4, mvhd } from './recording-file.testing'

const dir = mkdtempSync(join(tmpdir(), 'bobine-342-mp4-'))
const file = (name: string, content: Buffer) => {
  const path = join(dir, name)
  writeFileSync(path, content)
  return path
}

describe('fichier d’un enregistrement (fiche 342)', () => {
  it('nom daté, sans caractère refusé par le Finder, et suffixe quand il est pris', () => {
    const at = new Date(2026, 11, 9, 7, 5, 3)
    expect(recordingFileName('iPhone 17 Pro', at)).toBe(
      'Bobine iPhone 17 Pro 2026-12-09 07.05.03.mp4'
    )
    expect(recordingFileName('iPad: A/B\n"x"', at, ' 2')).toBe(
      'Bobine iPad A B x 2026-12-09 07.05.03 2.mp4'
    )
    expect(recordingFileName('  ', at)).toBe('Bobine Simulator 2026-12-09 07.05.03.mp4')
  })

  // Chemins de chaque système, essayés partout (pas seulement sur le système de l'essai) : le
  // dossier choisi est le seul où le bac à sable de l'aide écrit.
  it('dossier (POSIX) : <Vidéos>/Bobine, ou BOBINE_RECORDINGS_DIR absolu d’au moins deux niveaux', () => {
    const dir = (override: string | undefined, packaged = false) =>
      recordingsDir('/Users/u/Movies', { BOBINE_RECORDINGS_DIR: override }, packaged, posix)
    expect(dir(undefined)).toBe('/Users/u/Movies/Bobine')
    expect(dir('/tmp/v')).toBe('/tmp/v')
    for (const wide of ['/', '/Users', '/tmp/..', '//', 'relatif', '/tmp/v/..'])
      expect(dir(wide)).toBe('/Users/u/Movies/Bobine')
    // Jamais dans l'app installée.
    expect(dir('/tmp/v', true)).toBe('/Users/u/Movies/Bobine')
  })

  it('dossier (Windows) : ni racine de lecteur, ni dossier de premier niveau, ni racine de partage', () => {
    const videos = 'C:\\Users\\u\\Videos'
    const dir = (override: string) =>
      recordingsDir(videos, { BOBINE_RECORDINGS_DIR: override }, false, win32)
    expect(dir('C:\\tmp\\v')).toBe('C:\\tmp\\v')
    expect(dir('\\\\serveur\\partage\\a\\b')).toBe('\\\\serveur\\partage\\a\\b')
    for (const wide of [
      'C:\\',
      'C:\\Users',
      'C:\\tmp\\..',
      '\\\\serveur\\partage',
      '\\\\serveur\\partage\\a',
      'relatif'
    ])
      expect(dir(wide)).toBe('C:\\Users\\u\\Videos\\Bobine')
  })

  it('durée de mvhd, versions 0 et 1', () => {
    expect(mvhdDurationMs(mvhd(5000))).toBe(5000)
    expect(mvhdDurationMs(mvhd(12_500, 1))).toBe(12_500)
    expect(mvhdDurationMs(Buffer.alloc(4))).toBe(0)
  })

  it('fini : lisible, durée de l’en-tête', async () => {
    const outline = await mp4Outline(file('fini.mp4', fakeMp4({ finishedMs: 10_000 })))
    expect(outline).toEqual({ header: true, fragments: 0, whole: true, headerMs: 10_000 })
    expect(playable(outline)).toBe(true)
    expect(outlineMs(outline)).toBe(10_000)
  })

  it('interrompu net entre deux fragments : lisible, ≈ 1 s + 1 s par fragment', async () => {
    const outline = await mp4Outline(file('coupe.mp4', fakeMp4({ fragments: 3 })))
    expect(outline).toMatchObject({ header: true, fragments: 3, whole: true })
    expect(playable(outline)).toBe(true)
    expect(outlineMs(outline)).toBe(4000)
  })

  it('interrompu au milieu d’un fragment : le fragment coupé ne compte pas', async () => {
    const outline = await mp4Outline(file('milieu.mp4', fakeMp4({ fragments: 2, cut: true })))
    expect(outline).toMatchObject({ header: true, fragments: 2, whole: false })
    expect(playable(outline)).toBe(true)
  })

  it('sans en-tête, ou vide : illisible', async () => {
    expect(playable(await mp4Outline(file('sans.mp4', fakeMp4('no-header'))))).toBe(false)
    expect(playable(await mp4Outline(file('vide.mp4', fakeMp4('empty'))))).toBe(false)
    // En-tête coupé lui-même (moins d'une seconde écrite).
    const partial = fakeMp4({ fragments: 0 })
    expect(
      playable(await mp4Outline(file('court.mp4', partial.subarray(0, partial.length - 4))))
    ).toBe(false)
  })
})
