import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentBlocker, ProfileSummary } from '@shared/agent'
import type { MemoryEntryView } from '@shared/memory'
import type { ProvidersView } from '@shared/providers'
import { accessibleDescription, isInvalid } from '../a11y-test-utils'
import { BlockerPanel } from './composer/BlockerPanel'
import { TaskForm } from './scheduled/TaskForm'
import { CustomAgentForm } from './settings/CustomAgentForm'
import { MemoryEntryRow } from './settings/MemoryEntryRow'
import { ProvidersSection } from './settings/ProvidersSettings'

/**
 * Champs en erreur (fiche 321, Ac1, revue) : pour chaque formulaire, le champ trouvé par son nom
 * est invalide et décrit par son message, puis redevient valide quand l'erreur part.
 */

const original = window.api
afterEach(() => {
  window.api = original
})

describe('champs en erreur, suite (revue de la fiche 321)', () => {
  it('fournisseur de modèles : clé refusée → invalide, décrite par l’erreur', async () => {
    const view: ProvidersView = {
      profileId: 'opencode',
      label: 'OpenCode',
      file: '~/opencode.json',
      only: false,
      providers: [
        {
          id: 'llmaas',
          name: 'LLMaaS interne',
          baseURL: 'https://llm.interne.test/v1',
          models: [],
          enabled: true,
          key: { kind: 'env', env: 'LLMAAS_API_KEY' },
          keyStored: false,
          keyFromEnvironment: false
        }
      ]
    }
    window.api = {
      ...original,
      providers: {
        list: vi.fn(async () => [view]),
        setKey: vi.fn(async () => {
          throw new Error('Clé refusée par le trousseau.')
        })
      }
    } as unknown as Window['api']
    render(<ProvidersSection installed={['opencode']} />)
    await act(async () => {})
    fireEvent.click(screen.getByTestId('provider-key'))
    const field = screen.getByLabelText(/Clé d’API de\s+LLMaaS interne/)
    expect(isInvalid(field)).toBe(false)
    fireEvent.change(field, { target: { value: 'sk-x' } })
    fireEvent.submit(screen.getByTestId('provider-key-form'))
    await waitFor(() => expect(isInvalid(field)).toBe(true))
    expect(accessibleDescription(field)).toContain('Clé refusée par le trousseau.')
  })

  it('tâche planifiée : date passée → invalide, décrite ; date future → valide', () => {
    const profiles = [{ id: 'mock', label: 'Agent factice', available: true }] as ProfileSummary[]
    render(<TaskForm profiles={profiles} onSave={vi.fn()} onCancel={vi.fn()} />)
    fireEvent.change(screen.getByTestId('scheduled-kind'), { target: { value: 'once' } })
    const at = screen.getByTestId('scheduled-at')
    fireEvent.change(at, { target: { value: '2020-01-01T09:00' } })
    expect(isInvalid(at)).toBe(true)
    expect(accessibleDescription(at)).toBe(screen.getByTestId('scheduled-at-error').textContent)
    fireEvent.change(at, { target: { value: '2999-01-01T09:00' } })
    expect(isInvalid(at)).toBe(false)
    expect(accessibleDescription(at)).toBe('')
  })

  it('agent personnalisé : champ quitté vide → invalide, décrit par le problème', () => {
    render(<CustomAgentForm onSave={vi.fn(async () => {})} onCancel={vi.fn()} />)
    const command = screen.getByTestId('custom-agent-commandLine')
    fireEvent.blur(command)
    expect(isInvalid(command)).toBe(true)
    const problem = screen
      .getAllByTestId('custom-agent-problem')
      .find((p) => p.id === command.getAttribute('aria-describedby'))
    expect(problem).toBeDefined()
    expect(accessibleDescription(command)).toBe(problem?.textContent)
    fireEvent.change(command, { target: { value: 'mon-agent acp' } })
    expect(isInvalid(command)).toBe(false)
  })

  it('mémoire : description puis texte refusés → le champ en faute, décrit par l’erreur', async () => {
    const entry: MemoryEntryView = {
      name: 'pose',
      description: 'Une préférence',
      type: 'user',
      body: 'Texte.',
      updated: '2026-11-07T00:00:00Z',
      by: 'OpenCode',
      version: 'v1',
      approved: true
    }
    const save = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: { code: 'description' } })
      .mockResolvedValueOnce({ ok: false, error: { code: 'body' } })
    Object.assign(window, { api: { memory: { save, move: vi.fn(), remove: vi.fn() } } })
    render(
      <MemoryEntryRow
        entry={entry}
        place={{ scope: 'user' }}
        open
        onToggle={() => {}}
        moveTo={{ scope: 'project', projectId: 'p-00000000' }}
        onChanged={vi.fn()}
      />
    )
    fireEvent.click(screen.getByTestId('memory-edit'))
    const description = screen.getByLabelText('Description')
    const body = screen.getByTestId('memory-editor-body')
    fireEvent.click(screen.getByTestId('memory-editor-save'))
    await waitFor(() => expect(isInvalid(description)).toBe(true))
    expect(isInvalid(body)).toBe(false)
    expect(accessibleDescription(description)).toBe(
      screen.getByTestId('memory-editor-error').textContent
    )
    fireEvent.click(screen.getByTestId('memory-editor-save'))
    await waitFor(() => expect(isInvalid(body)).toBe(true))
    expect(isInvalid(description)).toBe(false)
    expect(accessibleDescription(body)).toBe(screen.getByTestId('memory-editor-error').textContent)
  })

  it('clé demandée par la saisie : refusée → invalide, décrite par l’erreur', async () => {
    const blocker: AgentBlocker = {
      kind: 'auth',
      methods: [],
      apiKey: { env: 'CLE', label: 'Clé d’API', stored: false, fromEnvironment: false },
      authenticating: false
    }
    const noop = () => {}
    render(
      <BlockerPanel
        blocker={blocker}
        agentLabel="Un agent"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={noop}
        onUseApiKey={async () => {
          throw new Error('Clé invalide.')
        }}
        onRunStep={noop}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
      />
    )
    fireEvent.click(screen.getByTestId('auth-api-key'))
    const field = screen.getByLabelText('Clé d’API')
    fireEvent.change(field, { target: { value: 'cle-123' } })
    fireEvent.click(screen.getByTestId('api-key-save'))
    await waitFor(() => expect(isInvalid(field)).toBe(true))
    expect(accessibleDescription(field)).toContain('Clé invalide.')
  })
})
