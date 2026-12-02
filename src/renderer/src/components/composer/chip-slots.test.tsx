import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import styles from '../../styles.css?raw'
import { ChipPlaceholder, StartingSettingsButton } from './chip-slots'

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

/** Grisé avec sa raison (relecture I6) : pendant le démarrage, la puce et les réglages disent pourquoi. */
describe('raison des réglages grisés au démarrage', () => {
  it('la place du mode ou du modèle dit pourquoi elle est grisée, au survol et au lecteur d’écran', async () => {
    render(
      <Tooltip.Provider>
        <ChipPlaceholder width={90} text="Code" reason="L’agent démarre" />
      </Tooltip.Provider>
    )
    const chip = screen.getByTestId('chip-placeholder')
    expect(chip.getAttribute('aria-disabled')).toBe('true')
    expect(chip.getAttribute('aria-description')).toBe('L’agent démarre')
    fireEvent.pointerMove(chip, { pointerType: 'mouse' })
    expect((await screen.findByRole('tooltip', {}, { timeout: 2000 })).textContent).toBe(
      'L’agent démarre'
    )
  })

  it('le bouton des réglages de la session aussi, sans ouvrir de menu', () => {
    render(
      <Tooltip.Provider>
        <StartingSettingsButton label="Réglages de la session" reason="L’agent démarre" />
      </Tooltip.Provider>
    )
    const button = screen.getByTestId('session-settings')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('aria-description')).toBe('L’agent démarre')
    expect(button.getAttribute('aria-label')).toBe('Réglages de la session')
    // Même aspect grisé que `disabled`, sans le fond du survol.
    expect(styles).toMatch(
      /\.icon-button:disabled,\s*\.icon-button\[aria-disabled='true'\] \{\s*opacity: 0\.4;/
    )
    expect(styles).toMatch(/\.icon-button:hover:not\(:disabled, \[aria-disabled='true'\]\)/)
  })
})
