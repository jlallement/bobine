import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import styles from '../../styles.css?raw'
import { ChipPlaceholder } from './chip-slots'

/** Puces de mode et de modèle pendant le démarrage (chasse 1.4, n° 16). */
describe('place des puces pendant le démarrage', () => {
  it('le dernier texte connu, grisé ; sinon « Démarrage… » ; jamais une pastille vide', () => {
    const { rerender } = render(
      <ChipPlaceholder width={90} text="Factice rapide" fallback="Démarrage…" />
    )
    expect(screen.getByTestId('chip-placeholder').textContent).toBe('Factice rapide')
    rerender(<ChipPlaceholder width={90} fallback="Démarrage…" />)
    expect(screen.getByTestId('chip-placeholder').textContent).toBe('Démarrage…')
    rerender(<ChipPlaceholder width={60} />)
    expect(screen.getByTestId('chip-placeholder').textContent).toBe('')
    // Plus de fond : la place sans texte reste vide, sans rectangle gris.
    const rule = /\n\.chip-placeholder \{([^}]*)\}/.exec(styles)?.[1] ?? ''
    expect(rule).not.toMatch(/background/)
  })
})
