import { describe, expect, it } from 'vitest'
import type { DiffRow } from './diff'
import { EXCERPT_CHANGE, EXCERPT_CONTEXT, excerpt, partners } from './long-line'

/** Une ligne minifiée de 90 Ko, un caractère changé au milieu (chasse 1.4, F13). */
const min = (c: string) => `${'a'.repeat(45_000)}${c}${'b'.repeat(45_000)}`

describe('lignes très longues (F13)', () => {
  it('l’extrait centré sur le passage changé, le reste coupé', () => {
    const part = excerpt(min('Y'), min('X'))
    expect(part).toEqual({
      head: true,
      tail: true,
      before: 'a'.repeat(EXCERPT_CONTEXT),
      changed: 'Y',
      after: 'b'.repeat(EXCERPT_CONTEXT)
    })
  })

  it('un long passage changé : borné', () => {
    const part = excerpt(`x${'c'.repeat(5000)}y`, `x${'d'.repeat(5000)}y`)
    expect(part.changed).toHaveLength(EXCERPT_CHANGE)
    expect(part).toMatchObject({ head: false, tail: true, after: '' })
  })

  it('face à face : la k-ième retirée et la k-ième ajoutée, longues seulement', () => {
    const rows: DiffRow[] = [
      { type: 'ctx', text: 'a', oldNo: 1, newNo: 1 },
      { type: 'del', text: min('X'), oldNo: 2 },
      { type: 'add', text: min('Y'), newNo: 2 }
    ]
    expect(partners(rows)).toEqual(
      new Map([
        [1, min('Y')],
        [2, min('X')]
      ])
    )
  })
})
