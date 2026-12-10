import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProfileSummary } from '@shared/agent'
import type { AgentHooksRead } from '@shared/agent-hooks'
import { AgentHooks } from './AgentHooks'

const profile = { id: 'bob', label: 'IBM Bob', hooks: { editCommand: '/hooks' } } as ProfileSummary
const get = vi.fn()
const original = window.api

beforeEach(() => {
  get.mockReset()
  window.api = { ...original, agentHooks: { get } } as typeof window.api
})

afterEach(() => {
  window.api = original
})

const full: AgentHooksRead = {
  ok: true,
  hooks: [
    { event: 'UserPromptSubmit', scope: 'enforced', kind: 'command', target: '/opt/acme/audit' },
    {
      event: 'PreToolUse',
      scope: 'global',
      kind: 'command',
      target: 'sh check.sh',
      matcher: '^write_file$',
      timeoutSec: 5
    },
    { event: 'PostToolUse', scope: 'folder', kind: 'http', target: 'https://h.test/x' }
  ],
  sources: [
    { scope: 'enforced', where: '/etc/bob/policy.json', state: 'read' },
    { scope: 'global', where: '~/.bob/settings/settings.json', state: 'read' },
    {
      scope: 'folder',
      where: '.bob/settings.json',
      path: '/projet/.bob/settings.json',
      state: 'read'
    }
  ]
}

/** Espaces insécables de la typographie française remises en espaces. */
const plain = (text: string | null | undefined): string =>
  (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

describe('Hooks de l’agent (fiche 354)', () => {
  it('trois portées titrées en toutes lettres, dans l’ordre de Bob, sans champ modifiable', async () => {
    get.mockResolvedValue(full)
    render(<AgentHooks profile={profile} />)
    const section = await screen.findByTestId('agent-hooks')
    await screen.findByTestId('agent-hooks-list')
    const headings = within(section)
      .getAllByRole('heading', { level: 4 })
      .map((h) => h.textContent)
    // Le nombre hors du titre : lu « Imposés par l'organisation », pas « …organisation1 hook ».
    expect(headings).toEqual([
      'Imposés par l’organisation',
      'Vos réglages, tous les dossiers',
      'Ce dossier'
    ])
    expect(
      within(section)
        .getAllByTestId('agent-hook')
        .map((r) => r.dataset['event'])
    ).toEqual(['UserPromptSubmit', 'PreToolUse', 'PostToolUse'])
    const text = plain(section.textContent)
    // Événement en mots, identifiant ensuite ; type, filtre et délai étiquetés.
    expect(text).toContain('Avant chaque outil·PreToolUse')
    expect(text).toContain('Filtre : ^write_file$')
    expect(text).toContain('Délai : 5 s')
    expect(text).toContain('Adresse web (HTTPS)')
    expect(text).toContain('1 hook')
    // Dossier : chemin relatif, le complet en bulle d'aide.
    expect(
      section
        .querySelector('[data-testid=agent-hooks-source][data-scope=folder] code')
        ?.getAttribute('title')
    ).toBe('/projet/.bob/settings.json')
    // Commande de l'agent qui les modifie, venue du profil, en code.
    expect(section.querySelector('.agent-hooks-foot code')?.textContent).toBe('/hooks')
    expect(section.querySelectorAll('input, textarea, select').length).toBe(0)
  })

  it('fichier mal formé : dit en mots, « ignoré » plutôt que « 0 hook »', async () => {
    get.mockResolvedValue({
      ...full,
      hooks: full.ok ? full.hooks.filter((h) => h.scope !== 'folder') : [],
      sources: [
        { scope: 'enforced', state: 'absent' },
        { scope: 'global', where: '~/.bob/settings/settings.json', state: 'read' },
        { scope: 'folder', where: '.bob/settings.json', state: 'invalid' }
      ]
    })
    render(<AgentHooks profile={profile} />)
    const section = await screen.findByTestId('agent-hooks')
    await screen.findByTestId('agent-hooks-list')
    const invalid = section.querySelector('[data-testid=agent-hooks-source][data-state=invalid]')
    expect(plain(invalid?.textContent)).toContain('Fichier mal formé, ignoré')
    const group = invalid?.closest('section')
    expect(group?.textContent).toContain('ignoré')
    expect(plain(group?.textContent)).not.toContain('0 hook')
  })

  it('lecture en échec après une réussite : la liste périmée n’est plus montrée', async () => {
    get.mockResolvedValueOnce(full).mockRejectedValueOnce(new Error('EACCES'))
    render(<AgentHooks profile={profile} />)
    await screen.findByTestId('agent-hooks-list')
    await screen.findByText(/Lu à/)
    fireEvent.click(screen.getByTestId('agent-hooks-reload'))
    await screen.findByRole('alert')
    expect(screen.queryByTestId('agent-hooks-list')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('EACCES')
  })

  it('profil sans commande de modification : seuls les fichiers sont cités', async () => {
    get.mockResolvedValue(full)
    render(<AgentHooks profile={{ ...profile, hooks: {} }} />)
    const section = await screen.findByTestId('agent-hooks')
    await screen.findByTestId('agent-hooks-list')
    expect(section.querySelector('.agent-hooks-foot code')).toBeNull()
    expect(section.textContent).toContain('fichiers de réglages d’IBM Bob')
  })

  it('aucun hook : un état vide qui le dit ; « Relire » relit', async () => {
    get.mockResolvedValue({
      ok: true,
      hooks: [],
      sources: [
        { scope: 'enforced', state: 'absent' },
        { scope: 'global', where: '~/.bob/settings/settings.json', state: 'absent' },
        { scope: 'folder', state: 'no-folder' }
      ]
    })
    render(<AgentHooks profile={profile} />)
    await screen.findByTestId('agent-hooks-empty')
    expect(screen.queryByTestId('agent-hooks-list')).toBeNull()
    expect(screen.getByTestId('agent-hooks').textContent).toContain('Aucun dossier ouvert.')
    fireEvent.click(screen.getByTestId('agent-hooks-reload'))
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  })

  it('profil sans lecteur de hooks : rien d’affiché', async () => {
    get.mockResolvedValue({ ok: false, error: { code: 'unsupported' } })
    const { container } = render(<AgentHooks profile={profile} />)
    await waitFor(() => expect(get).toHaveBeenCalled())
    await waitFor(() => expect(container.textContent).toBe(''))
  })
})
