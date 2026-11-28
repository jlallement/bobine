import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALL_FEATURES } from '@shared/platform'
import { onSettingsRequest } from '../../open-settings'
import { OfficeTip } from './OfficeTip'

/** Ligne « une fois » sous la saisie d'une Discussion (fiche 296). */

const api = window.api
let setPreferences: ReturnType<typeof vi.fn>
let status: ReturnType<typeof vi.fn>

function mock(tools: 'ready' | 'missing', features = ALL_FEATURES) {
  setPreferences = vi.fn(async () => ({}))
  status = vi.fn(async () => ({
    supported: true,
    enabled: true,
    node: true,
    libreOffice: true,
    toolsDir: '~',
    toolsDirExists: true,
    tools:
      tools === 'ready'
        ? { state: 'ready', pythonVersion: '3.13' }
        : { state: 'missing', missing: ['lxml'] }
  }))
  Object.assign(window, {
    api: {
      ...api,
      app: { ...api.app, features },
      settings: { ...api.settings, setPreferences },
      officeSkills: { status, open: vi.fn() }
    }
  })
}

beforeEach(() => mock('missing'))
afterEach(() => {
  Object.assign(window, { api })
})

const off = { officeSkills: false, officeTipSeen: false }

describe('ligne des skills Office sous la saisie (fiche 296)', () => {
  it('document Office joint, skills désactivés : montrée, et retenue comme vue ; jamais de focus pris', async () => {
    const before = document.activeElement
    render(<OfficeTip names={['Note.docx']} preferences={off} />)
    const note = await screen.findByRole('note')
    expect(note.textContent?.replace(/\s+/g, ' ')).toContain(
      'Pour des documents Office plus propres, activez les skills Office.'
    )
    expect(setPreferences).toHaveBeenCalledWith({ officeTipSeen: true })
    expect(document.activeElement).toBe(before)
    expect(status).not.toHaveBeenCalled()
  })

  it('déjà vue, ou pas de document Office : rien', async () => {
    const { container, rerender } = render(
      <OfficeTip names={['Note.docx']} preferences={{ ...off, officeTipSeen: true }} />
    )
    rerender(<OfficeTip names={['notes.txt']} preferences={off} />)
    await act(async () => {})
    expect(container.textContent).toBe('')
    expect(setPreferences).not.toHaveBeenCalled()
  })

  it('activés : seulement si leurs outils manquent', async () => {
    mock('ready')
    const { container } = render(
      <OfficeTip names={['Budget.xlsx']} preferences={{ ...off, officeSkills: true }} />
    )
    await act(async () => {})
    expect(status).toHaveBeenCalledTimes(1)
    expect(container.textContent).toBe('')
    mock('missing')
    render(<OfficeTip names={['Budget.xlsx']} preferences={{ ...off, officeSkills: true }} />)
    expect(await screen.findByRole('note')).toBeTruthy()
  })

  it('« Plus tard » la ferme ; « Réglages… » ouvre Réglages › Conversations', async () => {
    const opened: string[] = []
    const stop = onSettingsRequest((section) => opened.push(String(section)))
    const { rerender } = render(<OfficeTip names={['r.pdf']} preferences={off} />)
    fireEvent.click(await screen.findByTestId('office-tip-later'))
    expect(screen.queryByRole('note')).toBeNull()
    // Préférence confirmée : vue ; plus jamais montrée.
    rerender(<OfficeTip names={['r.pdf']} preferences={{ ...off, officeTipSeen: true }} />)
    await act(async () => {})
    expect(screen.queryByRole('note')).toBeNull()
    render(<OfficeTip names={['deck.pptx']} preferences={off} />)
    fireEvent.click(await screen.findByTestId('office-tip-settings'))
    expect(opened).toEqual(['conversation'])
    stop()
  })

  it('Linux, Windows : jamais', async () => {
    mock('missing', { ...ALL_FEATURES, officeSkills: false })
    const { container } = render(<OfficeTip names={['Note.docx']} preferences={off} />)
    await act(async () => {})
    expect(container.textContent).toBe('')
  })
})

describe('ligne des skills Office : une seule fois (fiche 296)', () => {
  it('le document envoyé ou retiré : elle s’en va, et ne revient pas avec un autre document', async () => {
    mock('missing')
    const { rerender } = render(<OfficeTip names={['Note.docx']} preferences={off} />)
    expect(await screen.findByRole('note')).toBeTruthy()
    rerender(<OfficeTip names={[]} preferences={off} />)
    await act(async () => {})
    rerender(<OfficeTip names={['Autre.xlsx']} preferences={off} />)
    await act(async () => {})
    expect(screen.queryByRole('note')).toBeNull()
  })
})
