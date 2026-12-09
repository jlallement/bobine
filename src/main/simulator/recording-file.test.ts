import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

  it('dossier : <Vidéos>/Bobine, ou BOBINE_RECORDINGS_DIR s’il est absolu', () => {
    expect(recordingsDir('/Users/u/Movies', {})).toBe('/Users/u/Movies/Bobine')
    expect(recordingsDir('/Users/u/Movies', { BOBINE_RECORDINGS_DIR: '/tmp/v' })).toBe('/tmp/v')
    // Bac à sable élargi à ce dossier : jamais la racine, un dossier de premier niveau, ni dans
    // l'app installée.
    for (const wide of ['/', '/Users', '/tmp/..', '//'])
      expect(recordingsDir('/Users/u/Movies', { BOBINE_RECORDINGS_DIR: wide })).toBe(
        '/Users/u/Movies/Bobine'
      )
    expect(recordingsDir('/Users/u/Movies', { BOBINE_RECORDINGS_DIR: '/tmp/v' }, true)).toBe(
      '/Users/u/Movies/Bobine'
    )
    expect(recordingsDir('/Users/u/Movies', { BOBINE_RECORDINGS_DIR: 'relatif' })).toBe(
      '/Users/u/Movies/Bobine'
    )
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
