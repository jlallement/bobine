import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generate } from './themes-css.mts'
import { PALETTES } from '../src/shared/themes.ts'

describe('variables CSS des jetons de thème (fiche 134)', () => {
  it('le fichier du dépôt suit src/shared/themes.ts (sinon : pnpm themes-css)', async () => {
    const file = join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'themes.generated.css')
    expect(readFileSync(file, 'utf8')).toBe(await generate())
  })

  // Contraste élevé du système (fiche 321).
  const generated = readFileSync(
    join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'themes.generated.css'),
    'utf8'
  )

  it('CSS généré : un bloc prefers-contrast: more par palette, chaque accent compris', () => {
    const blocks = generated.match(
      /@media \(prefers-color-scheme: \w+\) and \(prefers-contrast: more\) \{/g
    )
    expect(blocks).toHaveLength(PALETTES.length)
    expect(generated).toContain(":root[data-palette='fjordNight'][data-accent='graphite'] {")
    // Blocs de Clair et Sombre avant ceux des variantes (ordre de la cascade).
    const light = generated.indexOf(
      '@media (prefers-color-scheme: light) and (prefers-contrast: more) {'
    )
    const black = generated.indexOf(":root[data-palette='black'] {\n    --text-2")
    expect(light).toBeGreaterThan(0)
    expect(black).toBeGreaterThan(light)
  })
})
