import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LineTotals } from './LineTotals'

const text = (ui: React.ReactElement) => render(ui).container.textContent ?? ''

describe('totaux des modifications (fiche 272)', () => {
  it('fichiers binaires : « binaire », jamais « +0 −0 »', () => {
    expect(text(<LineTotals files={1} added={0} removed={0} binary={1} />)).toBe('binaire')
    expect(text(<LineTotals files={2} added={3} removed={1} binary={1} spaced />)).toBe(
      '+3 −1 · 1 binaire'
    )
  })

  it('sans diff connu, seul : rien de plus (fiche 335 : le nombre de fichiers suffit)', () => {
    expect(text(<LineTotals files={1} added={0} removed={0} unknown={1} />)).toBe('')
    expect(text(<LineTotals files={2} added={0} removed={0} unknown={1} binary={1} />)).toBe(
      '1 binaire'
    )
  })

  it('sans diff connu, à côté de totaux : « · 1 non compté »', () => {
    expect(text(<LineTotals files={2} added={3} removed={1} unknown={1} spaced />)).toBe(
      '+3 −1 · 1 non compté'
    )
    expect(text(<LineTotals files={3} added={3} removed={1} unknown={2} spaced />)).toBe(
      '+3 −1 · 2 non comptés'
    )
  })
})
