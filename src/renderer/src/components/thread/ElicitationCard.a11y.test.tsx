import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ElicitationSchema } from '../../../../shared/acp-sdk.mts'
import type { TranscriptItem } from '@shared/transcript'
import { ElicitationCard } from './ElicitationCard'

type Item = Extract<TranscriptItem, { kind: 'elicitation' }>

const schema: ElicitationSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Nom', minLength: 3 },
    color: { type: 'string', title: 'Couleur', enum: ['rouge', 'bleu'] }
  },
  required: ['name', 'color']
}

const item: Item = {
  kind: 'elicitation',
  id: 1,
  requestId: 'r1',
  prompt: { mode: 'form', message: 'Vos informations', schema },
  state: 'pending'
}

/** Formulaire demandé par l'agent (fiche 321, Ac1) : erreurs dites au lecteur d'écran. */
describe('ElicitationCard : champs en erreur', () => {
  it('envoi refusé : chaque champ invalide, lié à son message en alerte', () => {
    render(<ElicitationCard item={item} onRespond={vi.fn()} />)
    const name = screen.getByLabelText(/Nom/)
    const color = screen.getByRole('combobox', { name: /Couleur/ })
    expect(name.getAttribute('aria-invalid')).toBeNull()
    fireEvent.click(screen.getByTestId('elicitation-submit'))
    const alerts = screen.getAllByRole('alert')
    expect(alerts).toHaveLength(2)
    for (const field of [name, color]) {
      expect(field.getAttribute('aria-invalid')).toBe('true')
      const message = document.getElementById(field.getAttribute('aria-describedby') ?? '')
      expect(alerts).toContain(message)
      expect(message?.textContent).toBe('Champ requis')
    }
    // Champ corrigé : plus invalide, plus de message lié ; l'autre le reste.
    fireEvent.change(name, { target: { value: 'Léa' } })
    expect(name.getAttribute('aria-invalid')).toBeNull()
    expect(name.getAttribute('aria-describedby')).toBeNull()
    expect(color.getAttribute('aria-invalid')).toBe('true')
  })
})
