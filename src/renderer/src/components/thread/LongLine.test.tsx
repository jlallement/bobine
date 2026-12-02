/** Code minifié dans un diff (chasse 1.4, F13) : l'extrait du passage changé, surligné. */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DiffView } from './DiffView'

const min = (c: string) => `${'a'.repeat(45_000)}${c}${'b'.repeat(45_000)}\n`

describe('ligne minifiée (F13)', () => {
  it('extrait surligné, puis « Afficher la ligne entière »', () => {
    const { container } = render(
      <DiffView path="/p/app.min.js" oldText={min('X')} newText={min('Y')} />
    )
    const lines = screen.getAllByTestId('diff-long-line')
    expect(lines).toHaveLength(2)
    expect([...container.querySelectorAll('mark.diff-changed')].map((m) => m.textContent)).toEqual([
      'X',
      'Y'
    ])
    expect(lines[1]?.textContent?.length).toBeLessThan(300)
    fireEvent.click(screen.getAllByTestId('diff-whole-line')[1] as HTMLElement)
    // Le bouton parti, le focus est sur la ligne entière (liste avant relecture, I5).
    expect(document.activeElement).toBe(screen.getByTestId('diff-long-whole'))
    expect(container.querySelector('tr.diff-add td.diff-code')?.textContent).toContain(
      min('Y').trim()
    )
  })
})
