import * as Tooltip from '@radix-ui/react-tooltip'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChangesToggle } from './ChangesToggle'

/**
 * Raccourci des modifications (fiche 321) : un nom qui dit l'action et les totaux, pas seulement
 * « 2 +6 −1 » (le texte visible n'avait que des chiffres) ; l'état ouvert par `aria-expanded`.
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

  it('fermé : le nom et les totaux, replié', () => {
    show(false, 2)
    const name = 'Modifications de l’agent\u00a0: 2 fichiers, +6 −1'
    expect(screen.getByRole('button', { name, expanded: false })).not.toBeNull()
  })

  it('ouvert, un fichier : même nom (au singulier), déplié', () => {
    show(true, 1)
    const name = 'Modifications de l’agent\u00a0: 1 fichier, +6 −1'
    expect(screen.getByRole('button', { name, expanded: true })).not.toBeNull()
  })
})
