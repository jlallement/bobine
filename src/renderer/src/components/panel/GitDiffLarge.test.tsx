/** Gros fichier de la vue Git (chasse 1.4, F11) : la taille, le diff, la limite, et un recours. */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { GitDiff } from './ChangesList'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')

describe('gros fichier (F11)', () => {
  it('diff long : sa taille, ses lignes, la limite ; « Afficher quand même »', () => {
    const onWhole = vi.fn()
    render(
      <GitDiff
        path="big.js"
        diff={{
          oldText: null,
          newText: null,
          tooLarge: true,
          size: 600 * 1024,
          diffLines: 24_000,
          forcible: true
        }}
        onWhole={onWhole}
      />
    )
    expect(plain(screen.getByTestId('changes-too-large').textContent)).toMatch(
      /^Gros changement \(600 ko, 24 000 lignes\) : pas affiché d’office, pour garder la vue rapide\./
    )
    fireEvent.click(screen.getByTestId('changes-show-whole'))
    expect(onWhole).toHaveBeenCalled()
  })

  it('au-delà de la limite dure : dit, sans bouton', () => {
    render(
      <GitDiff
        path="big.bin"
        diff={{ oldText: null, newText: null, tooLarge: true, size: 20 * 1024 * 1024 }}
        onWhole={vi.fn()}
      />
    )
    expect(plain(screen.getByTestId('changes-too-large').textContent)).toMatch(
      /trop gros pour être affiché ici \(16 Mo au plus\)/
    )
    expect(screen.queryByTestId('changes-show-whole')).toBeNull()
  })
})
