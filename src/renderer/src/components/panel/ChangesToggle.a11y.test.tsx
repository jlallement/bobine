import * as Tooltip from '@radix-ui/react-tooltip'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChangesToggle } from './ChangesToggle'

/**
 * Raccourci des modifications (fiche 321) : un nom qui dit l'action et les totaux, pas seulement
 * « 2 +6 −1 » (le texte visible n'avait que des chiffres).
 */
describe('ChangesToggle : nom accessible', () => {
  const show = (open: boolean, files: number) =>
    render(
      <Tooltip.Provider>
        <ChangesToggle
          changes={{ files, added: 6, removed: 1, unknown: 0, binary: 0 }}
          open={open}
          onToggle={vi.fn()}
        />
      </Tooltip.Provider>
    )

  it('fermé : l’action et les totaux', () => {
    show(false, 2)
    expect(
      screen.getByRole('button', { name: 'Modifications de l’agent : 2 fichiers, +6 −1' })
    ).not.toBeNull()
  })

  it('ouvert, un fichier : « Masquer », au singulier', () => {
    show(true, 1)
    expect(
      screen.getByRole('button', { name: 'Masquer les modifications : 1 fichier, +6 −1' })
    ).not.toBeNull()
  })
})
