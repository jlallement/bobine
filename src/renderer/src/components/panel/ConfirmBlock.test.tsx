/**
 * Le modèle unique de confirmation (fiche 316, revue C v3 D1) : nommé par sa question et décrit par
 * ses pertes pour un lecteur d'écran, Échap vaut le refus, et le focus revient au bouton d'origine.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmBlock } from './ConfirmBlock'

function Harness({ onAction = vi.fn() }: { onAction?: () => void }) {
  const [asking, setAsking] = useState(false)
  return asking ? (
    <ConfirmBlock
      testId="q"
      question="Supprimer le worktree ?"
      losses={[{ id: 'a', text: '2 fichiers non commités seraient perdus' }]}
      refuse="Garder"
      action="Nettoyer"
      onRefuse={() => setAsking(false)}
      onAction={onAction}
      returnFocus={() => document.querySelector<HTMLElement>('[data-testid="ouvrir"]')}
    />
  ) : (
    <button data-testid="ouvrir" onClick={() => setAsking(true)}>
      Nettoyer
    </button>
  )
}

describe('ConfirmBlock (revue C v3, D1)', () => {
  it('un groupe nommé par sa question, décrit par ses pertes', () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('ouvrir'))
    const group = screen.getByRole('group', { name: 'Supprimer le worktree ?' })
    const described = document.getElementById(group.getAttribute('aria-describedby') ?? '')
    // Revue C v4 V5 : chaque perte finit par une pause pour le lecteur d'écran.
    // Recette 1.4 finale : plus de « . » caché ; la pause vient de la liste.
    expect(described?.textContent).toBe('2 fichiers non commités seraient perdus')
    expect(document.activeElement).toBe(screen.getByTestId('q-keep'))
  })

  it('Échap vaut le refus, et le focus revient au bouton qui a ouvert la question', async () => {
    const onAction = vi.fn()
    render(<Harness onAction={onAction} />)
    screen.getByTestId('ouvrir').focus()
    fireEvent.click(screen.getByTestId('ouvrir'))
    fireEvent.keyDown(screen.getByTestId('q-keep'), { key: 'Escape' })
    expect(screen.queryByTestId('q')).toBeNull()
    expect(onAction).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('ouvrir')))
  })

  it('le refus aussi rend le focus ; l’action danger est la seconde, à droite', async () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('ouvrir'))
    const buttons = [...screen.getByTestId('q').querySelectorAll('button')]
    expect(buttons.map((b) => b.dataset['testid'])).toEqual(['q-keep', 'q-confirm'])
    expect(buttons[1]?.className).toContain('danger')
    fireEvent.click(screen.getByTestId('q-keep'))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('ouvrir')))
  })
})
