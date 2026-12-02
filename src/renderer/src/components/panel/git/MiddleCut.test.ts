import { describe, expect, it } from 'vitest'
import { fontOf } from './MiddleCut'

describe('fontOf (seconde revue C, A)', () => {
  const longhands = {
    fontStyle: 'normal',
    fontWeight: '500',
    fontSize: '11px',
    fontFamily: '"SF Mono", monospace'
  }
  it('raccourci vide (ligatures réglées) : la police recomposée, jamais celle du canevas par défaut', () => {
    expect(fontOf({ font: '', ...longhands })).toBe('normal 500 11px "SF Mono", monospace')
  })
  it('raccourci présent : tel quel', () => {
    expect(fontOf({ font: '12px Inter', ...longhands })).toBe('12px Inter')
  })
})
