import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ApiKeyInfo } from '@shared/agent'
import type { UserCommand } from '@shared/user-commands'
import { ApiKeyRow } from './ApiKeys'
import { CommandsSettings } from './CommandsSettings'

/**
 * Champs en erreur annoncés (fiche 321, Ac1) : `aria-invalid`, et le message lié au champ
 * (`aria-describedby`) dans une alerte. Trouvés comme un lecteur d'écran : par leur nom.
 */

const KEY: ApiKeyInfo = {
  env: 'MOCK_AGENT_API_KEY',
  label: 'Clé de l’agent factice',
  help: 'Dans la console de l’agent.',
  stored: false,
  fromEnvironment: false
}

/** Le message qui décrit un champ, par son `aria-describedby`. */
const describedBy = (field: HTMLElement) =>
  document.getElementById(field.getAttribute('aria-describedby') ?? '')

describe('champs en erreur (fiche 321, Ac1)', () => {
  it('clé d’API : nommée, puis refusée → invalide, liée à l’alerte', async () => {
    const save = vi.fn(async () => {
      throw new Error('Clé refusée par l’agent.')
    })
    render(<ApiKeyRow info={KEY} onSave={save} onRemove={vi.fn()} />)
    fireEvent.click(screen.getByTestId('api-key-edit'))
    const field = screen.getByLabelText(/Clé d’API de\s+Clé de l’agent factice/)
    expect(field.getAttribute('aria-invalid')).toBeNull()
    expect(field.getAttribute('aria-describedby')).toBeNull()
    fireEvent.change(field, { target: { value: 'cle' } })
    fireEvent.submit(field)
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'))
    expect(describedBy(field)).toBe(alert)
    expect(alert.textContent).toContain('Clé refusée')
  })

  it('commande au nom déjà pris : invalide, message en alerte ; corrigé → plus rien', () => {
    const salut: UserCommand = {
      name: 'salut',
      description: '',
      prompt: 'Bonjour',
      scope: 'global'
    }
    render(
      <CommandsSettings
        commands={[salut]}
        projectCommands={[]}
        workspace="/projets/demo"
        onChange={vi.fn()}
      />
    )
    fireEvent.click(screen.getByTestId('command-add'))
    const name = screen.getByTestId('command-name')
    fireEvent.change(name, { target: { value: 'salut' } })
    expect(name.getAttribute('aria-invalid')).toBe('true')
    const alert = screen.getByRole('alert')
    expect(describedBy(name)).toBe(alert)
    expect(alert.textContent).toContain('/salut')
    // Nom au mauvais format : l'autre message, lié à son tour.
    fireEvent.change(name, { target: { value: 'Pas bon' } })
    expect(describedBy(name)?.textContent).toBe(screen.getByRole('alert').textContent)
    fireEvent.change(name, { target: { value: 'bonjour' } })
    expect(name.getAttribute('aria-invalid')).toBeNull()
    expect(name.getAttribute('aria-describedby')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
