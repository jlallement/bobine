import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DocumentPreview } from '@shared/documents'
import { DocumentsPanel } from './DocumentsPanel'

const api = window.api as unknown as Record<string, unknown>

afterEach(() => {
  cleanup()
  delete api.documents
})

describe('aperçu d’un document de la discussion (recette rc.2, D10)', () => {
  it('un .md rendu en Markdown, sans HTML brut ; un .txt reste en texte', async () => {
    const previews: Record<string, DocumentPreview> = {
      'Synthèse.md': {
        kind: 'text',
        text: '# Synthèse\n\n**L’Ouest** domine.\n\n<img src=x onerror="alert(1)">\n',
        truncated: false
      },
      'notes.txt': { kind: 'text', text: '# pas un titre', truncated: false }
    }
    api.documents = {
      list: vi.fn(async () => [
        { name: 'Synthèse.md', size: 40, modifiedAt: 2 },
        { name: 'notes.txt', size: 14, modifiedAt: 1 }
      ]),
      preview: vi.fn(async (_id: string, name: string) => previews[name]),
      open: vi.fn(),
      saveCopy: vi.fn(),
      reveal: vi.fn()
    }
    render(
      <Tooltip.Provider>
        <DocumentsPanel conversationId="d1" items={[]} />
      </Tooltip.Provider>
    )
    const rendered = await screen.findByTestId('documents-markdown')
    expect(rendered.querySelector('h1')?.textContent).toBe('Synthèse')
    expect(rendered.querySelector('strong')?.textContent).toBe('L’Ouest')
    // Même sécurité que les messages : le HTML du document n'est jamais injecté.
    expect(rendered.querySelector('img')).toBeNull()
    expect(screen.getByTestId('documents-preview').querySelector(':scope > pre')).toBeNull()

    fireEvent.click(screen.getAllByTestId('documents-row')[1] as HTMLElement)
    const pre = await screen.findByText('# pas un titre')
    expect(pre.tagName).toBe('PRE')
    expect(screen.queryByTestId('documents-markdown')).toBeNull()
  })

  it('un lien relatif du .md ouvre le document par l’app (revue du lot C)', async () => {
    api.documents = {
      list: vi.fn(async () => [{ name: 'Synthèse.md', size: 40, modifiedAt: 2 }]),
      preview: vi.fn(async () => ({
        kind: 'text',
        text: 'Voir [les notes](notes.txt).',
        truncated: false
      })),
      open: vi.fn(),
      saveCopy: vi.fn(),
      reveal: vi.fn()
    }
    const openLink = vi.fn()
    render(
      <Tooltip.Provider>
        <DocumentsPanel conversationId="d1" items={[]} openLink={openLink} />
      </Tooltip.Provider>
    )
    const link = await screen.findByText('les notes')
    fireEvent.click(link)
    expect(openLink).toHaveBeenCalledWith('notes.txt', expect.objectContaining({ reveal: false }))
  })
})
