import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { breakable } from './CompactLine'

describe('coupure après la ponctuation (fiche 312, revue du build v3, 4)', () => {
  it('une coupure permise après « . », « , » et « ( », le texte inchangé', () => {
    const { container } = render(<pre>{breakable('getUser(account.id, { cache: true })')}</pre>)
    expect(container.textContent).toBe('getUser(account.id, { cache: true })')
    // Après « ( », « . », « , » et « { » suivis d'un caractère : pas avant un blanc.
    expect(container.querySelectorAll('wbr')).toHaveLength(2)
  })

  it('un texte court ou sans ponctuation reste d’un seul tenant', () => {
    expect(breakable('a.b')).toBe('a.b')
    expect(breakable('aucune ponctuation ici')).toBe('aucune ponctuation ici')
  })
})
