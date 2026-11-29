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

describe('ligne des skills Office : la phrase dit ce qui manque vraiment (chasse 1.3)', () => {
  const textOf = async () => (await screen.findByRole('note')).textContent?.replace(/\s+/g, ' ')

  it('activés, outils manquants : « installez leurs outils », pas « activez »', async () => {
    mock('missing')
    render(<OfficeTip names={['Budget.xlsx']} preferences={{ ...off, officeSkills: true }} />)
    const text = await textOf()
    expect(text).toContain(
      'Pour des documents Office plus propres, installez les outils des skills Office.'
    )
    expect(text).not.toContain('activez')
  })

  it('activés, Python introuvable : aussi « installez leurs outils »', async () => {
    mock('missing')
    status.mockResolvedValueOnce({
      supported: true,
      enabled: true,
      node: false,
      libreOffice: false,
      toolsDir: '~',
      toolsDirExists: false,
      tools: { state: 'noPython' }
    })
    render(<OfficeTip names={['Note.docx']} preferences={{ ...off, officeSkills: true }} />)
    expect(await textOf()).toContain('installez les outils des skills Office')
  })

  it('désactivés : « activez les skills Office » (inchangé), sans vérifier les outils', async () => {
    render(<OfficeTip names={['Note.docx']} preferences={off} />)
    expect(await textOf()).toContain('activez les skills Office')
    expect(status).not.toHaveBeenCalled()
  })

  it('activés, vérification en échec : rien de montré (rien d’affirmé à tort)', async () => {
    mock('missing')
    status.mockRejectedValueOnce(new Error('délai'))
    const { container } = render(
      <OfficeTip names={['Note.docx']} preferences={{ ...off, officeSkills: true }} />
    )
    await act(async () => {})
    expect(container.textContent).toBe('')
    expect(setPreferences).not.toHaveBeenCalled()
  })

  it('en anglais aussi, deux phrases distinctes', async () => {
    const en = (await import('@shared/i18n/locales/en.json')).default as {
      discussion: { officeTip: Record<string, string> }
    }
    expect(en.discussion.officeTip['text']).toBe(
      'For cleaner Office documents, turn on Office skills.'
    )
    expect(en.discussion.officeTip['textTools']).toBe(
      'For cleaner Office documents, install the Office skills’ tools.'
    )
  })
})
