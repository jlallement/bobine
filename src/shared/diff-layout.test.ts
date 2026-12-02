import { describe, expect, it } from 'vitest'
import { computeDiff } from './diff'
import { compactLayout, copiedText, indentOf } from './diff-layout'
import { MAX_PAIRS } from './intraline'

describe('mise en page compacte (fiche 312, 2b)', () => {
  it('un bloc de même taille alterne par paires ; la copie rend l’ordre de git (revue UX, 8)', () => {
    const diff = computeDiff('a\nb\nc\n', 'A\nB\nc\n')
    const layout = compactLayout(diff.rows)
    expect(layout.rows.map((r) => `${r.row.type}:${'text' in r.row ? r.row.text : ''}`)).toEqual([
      'del:a',
      'add:A',
      'del:b',
      'add:B',
      'ctx:c'
    ])
    expect(layout.rows[0]?.partner).toBe(1)
    expect(copiedText(layout.rows.slice(0, 4))).toBe('-a\n-b\n+A\n+B')
  })

  it('des blocs de tailles différentes : l’ordre de git, sans paires', () => {
    const layout = compactLayout(computeDiff('a\nb\n', 'X\n').rows)
    expect(layout.rows.map((r) => r.row.type)).toEqual(['del', 'del', 'add'])
    expect(layout.rows.every((r) => r.partner === undefined)).toBe(true)
  })

  it('seules les fins de ligne changent : dit (revue UX, 8)', () => {
    const old = Array.from({ length: 50 }, (_, i) => `ligne ${i}\r`).join('\n') + '\n'
    const neu = Array.from({ length: 50 }, (_, i) => `ligne ${i}`).join('\n') + '\n'
    expect(compactLayout(computeDiff(old, neu).rows).layoutOnly).toBe('crlf')
  })

  it('indentation : espaces et tabulations', () => {
    expect(indentOf('    x')).toBe(4)
    expect(indentOf('\t\tx')).toBe(8)
    expect(indentOf('x')).toBe(0)
  })

  it('au-delà de MAX_PAIRS paires : les suivantes ne sont pas surlignées, et c’est dit', () => {
    const n = MAX_PAIRS + 10
    const old = Array.from({ length: n }, (_, i) => `a ${i}`).join('\n') + '\n'
    const neu = Array.from({ length: n }, (_, i) => `b ${i}`).join('\n') + '\n'
    const layout = compactLayout(computeDiff(old, neu).rows)
    expect(layout.tooMany).toBe(true)
    expect(layout.pairs).toBe(MAX_PAIRS)
    expect(layout.rows[2 * MAX_PAIRS - 1]?.highlight).toBe(true)
    expect(layout.rows[2 * MAX_PAIRS]?.highlight).toBe(false)
  })
})
