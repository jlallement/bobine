import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  OFFICE_COMMAND_WITH_NODE,
  OFFICE_COMMAND_WITHOUT_NODE,
  type OfficeSkillsStatus
} from '@shared/office-skills'
import { ALL_FEATURES } from '@shared/platform'
import { requestOfficeSkillsSettings } from '../../open-settings'
import { OfficeSkillsCard } from './OfficeSkillsRow'

/** Réglages › Conversations › Discussion : la ligne « Skills Office » (fiche 296). */

const api = window.api
const base: OfficeSkillsStatus = {
  supported: true,
  enabled: true,
  node: true,
  libreOffice: true,
  toolsDir: '~/Library/Application Support/Bobine/office-tools',
  toolsDirExists: true
}
let status: ReturnType<typeof vi.fn>
let open: ReturnType<typeof vi.fn>
let writeText: ReturnType<typeof vi.fn>

function mock(next: Partial<OfficeSkillsStatus>, features = ALL_FEATURES) {
  status = vi.fn(async () => ({ ...base, ...next }))
  open = vi.fn(async () => true)
  Object.assign(window, {
    api: { ...api, app: { ...api.app, features }, officeSkills: { status, open } }
  })
}

beforeEach(() => {
  writeText = vi.fn(async () => undefined)
  Object.assign(navigator, { clipboard: { writeText } })
})
afterEach(() => {
  Object.assign(window, { api })
})

const card = (enabled: boolean, onPreferences = vi.fn()) =>
  render(<OfficeSkillsCard preferences={{ officeSkills: enabled }} onPreferences={onPreferences} />)

/** Texte tel qu'on le lit : les espaces insécables de la typographie française comptent comme des espaces. */
const flat = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ')
const text = (element: Element | null) => flat(element?.textContent)
const announced = () => text(document.querySelector('[role="status"]'))

describe('Réglages › Conversations : skills Office (fiche 296)', () => {
  it('désactivés, jamais utilisés : la phrase d’aide, aucune vérification annoncée', async () => {
    mock({ enabled: false, toolsDirExists: false })
    card(false)
    expect(text(await screen.findByTestId('office-skills-off'))).toContain(
      'Word, Excel, PowerPoint et PDF · posés dans chaque discussion'
    )
    const toggle = screen.getByRole('switch', { name: 'Activer les skills Office' })
    expect((toggle as HTMLInputElement).checked).toBe(false)
    expect(announced()).toBe('')
  })

  it('l’interrupteur envoie la préférence ; l’état suit la préférence confirmée', async () => {
    mock({ enabled: false, toolsDirExists: false })
    const onPreferences = vi.fn()
    const { rerender } = card(false, onPreferences)
    await screen.findByTestId('office-skills-off')
    fireEvent.click(screen.getByRole('switch', { name: 'Activer les skills Office' }))
    expect(onPreferences).toHaveBeenCalledWith({ officeSkills: true })
    mock({ tools: { state: 'ready', pythonVersion: '3.13' } })
    rerender(
      <OfficeSkillsCard preferences={{ officeSkills: true }} onPreferences={onPreferences} />
    )
    expect(text(await screen.findByTestId('office-skills-ready'))).toContain(
      'Prêts · Python 3.13 et bibliothèques trouvés'
    )
    // Après un geste : annoncé une fois.
    await waitFor(() => expect(announced()).toBe('Prêts · Python 3.13 et bibliothèques trouvés'))
  })

  it('désactivés après usage : les outils restent, dits avec leur dossier ; « Afficher dans le Finder »', async () => {
    mock({ enabled: false })
    card(false)
    const line = await screen.findByTestId('office-skills-turned-off')
    expect(text(line)).toContain('Plus posés dans les discussions · les outils restent dans')
    expect(line.querySelector('code')?.textContent).toBe(base.toolsDir)
    fireEvent.click(screen.getByTestId('office-skills-reveal'))
    expect(open).toHaveBeenCalledWith('tools')
  })

  it('outils manquants : quatre noms puis « … », la commande en entier ; « Copier » la copie telle quelle', async () => {
    mock({
      tools: {
        state: 'missing',
        missing: ['openpyxl', 'pandas', 'lxml', 'pypdf', 'pillow']
      }
    })
    card(true)
    const line = await screen.findByTestId('office-skills-missing')
    expect(text(line)).toContain('Outils manquants : openpyxl, pandas, lxml, pypdf…')
    expect(flat(line.getAttribute('title'))).toBe('openpyxl, pandas, lxml, pypdf, pillow')
    const command = screen.getByLabelText('Commande à coller dans Terminal')
    expect(command.textContent).toBe(OFFICE_COMMAND_WITH_NODE)
    expect(command.tabIndex).toBe(0)
    expect(text(screen.getByTestId('office-skills-python-note'))).toBe(
      'La commande utilise le python3 que trouve le Terminal.'
    )
    expect(announced()).toBe('')
    await act(async () => {
      fireEvent.click(screen.getByTestId('office-skills-copy'))
    })
    expect(writeText).toHaveBeenCalledWith(OFFICE_COMMAND_WITH_NODE)
    expect(text(screen.getByTestId('office-skills-copied'))).toContain(
      'Commande copiée : collez-la dans Terminal, puis vérifiez.'
    )
    expect(announced()).toBe('Commande copiée : collez-la dans Terminal, puis vérifiez.')
    // La commande reste affichée.
    expect(screen.getByTestId('office-skills-command').textContent).toBe(OFFICE_COMMAND_WITH_NODE)
  })

  it('sans Node : la commande sans sa partie `npm`', async () => {
    mock({ node: false, tools: { state: 'missing', missing: ['openpyxl'] } })
    card(true)
    expect((await screen.findByTestId('office-skills-command')).textContent).toBe(
      OFFICE_COMMAND_WITHOUT_NODE
    )
  })

  it('copie refusée par le système : dit, la commande reste à sélectionner', async () => {
    mock({ tools: { state: 'missing', missing: ['openpyxl'] } })
    writeText.mockRejectedValueOnce(new Error('refusé'))
    card(true)
    await screen.findByTestId('office-skills-missing')
    await act(async () => {
      fireEvent.click(screen.getByTestId('office-skills-copy'))
    })
    expect(announced()).toBe('Copie impossible : sélectionnez la commande et copiez-la.')
    expect(screen.getByTestId('office-skills-command')).toBeTruthy()
  })

  // Fiche 307 (T5 de la recette de la 1.3.0-beta.2) : le bouton ne changeait pas du tout.
  it('« Copier » devient une coche « Copié », comme les autres boutons Copier, puis revient', async () => {
    mock({ tools: { state: 'missing', missing: ['openpyxl'] } })
    card(true)
    await screen.findByTestId('office-skills-missing')
    const button = () => screen.getByTestId('office-skills-copy')
    expect(button().querySelector('.copy-check')).toBeNull()
    expect(text(button())).toBe('Copier')
    await act(async () => {
      fireEvent.click(button())
    })
    expect(button().querySelector('.copy-check')).not.toBeNull()
    expect(text(button())).toBe('Copié')
    await waitFor(() => expect(text(button())).toBe('Copier'), { timeout: 3000 })
    expect(button().querySelector('.copy-check')).toBeNull()
    // La ligne qui dit quoi faire ensuite reste, elle.
    expect(screen.getByTestId('office-skills-copied')).toBeTruthy()
  })

  it('copie refusée : le bouton dit « Copie impossible », sans coche', async () => {
    mock({ tools: { state: 'missing', missing: ['openpyxl'] } })
    writeText.mockRejectedValueOnce(new Error('refusé'))
    card(true)
    await screen.findByTestId('office-skills-missing')
    await act(async () => {
      fireEvent.click(screen.getByTestId('office-skills-copy'))
    })
    expect(screen.getByTestId('office-skills-copy').querySelector('.copy-check')).toBeNull()
    expect(text(screen.getByTestId('office-skills-copy'))).toBe('Copie impossible')
    expect(screen.queryByTestId('office-skills-copied')).toBeNull()
  })

  it('deux clics de suite : une copie chacun, la ligne « copiée » une seule fois', async () => {
    mock({ tools: { state: 'missing', missing: ['openpyxl'] } })
    card(true)
    await screen.findByTestId('office-skills-missing')
    await act(async () => {
      fireEvent.click(screen.getByTestId('office-skills-copy'))
      fireEvent.click(screen.getByTestId('office-skills-copy'))
    })
    expect(writeText).toHaveBeenCalledTimes(2)
    expect(screen.getAllByTestId('office-skills-copied')).toHaveLength(1)
    expect(text(screen.getByTestId('office-skills-copy'))).toBe('Copié')
  })

  it('« Vérifier » relance la vérification et annonce le résultat une fois', async () => {
    mock({ tools: { state: 'missing', missing: ['openpyxl'] } })
    card(true)
    await screen.findByTestId('office-skills-missing')
    expect(status).toHaveBeenCalledTimes(1)
    status.mockResolvedValueOnce({ ...base, tools: { state: 'ready', pythonVersion: '3.12' } })
    await act(async () => {
      fireEvent.click(screen.getByTestId('office-skills-check'))
    })
    expect(status).toHaveBeenCalledTimes(2)
    expect(await screen.findByTestId('office-skills-ready')).toBeTruthy()
    expect(screen.queryByTestId('office-skills-command')).toBeNull()
    expect(announced()).toBe('Prêts · Python 3.12 et bibliothèques trouvés')
  })

  it('Python introuvable : pas de commande ; « python.org » ouvre la page dans le navigateur', async () => {
    mock({ tools: { state: 'noPython' } })
    card(true)
    expect(text(await screen.findByTestId('office-skills-no-python'))).toContain(
      'Le python3 du Terminal est absent ou plus ancien que 3.10'
    )
    expect(screen.queryByTestId('office-skills-command')).toBeNull()
    fireEvent.click(screen.getByTestId('office-skills-python-org'))
    expect(open).toHaveBeenCalledWith('python')
  })

  it('prêts sans Node ni LibreOffice : deux lignes facultatives, « Pourquoi ? » s’ouvre ; « Licences »', async () => {
    mock({ node: false, libreOffice: false, tools: { state: 'ready', pythonVersion: '3.13' } })
    card(true)
    const ready = await screen.findByTestId('office-skills-ready')
    expect(flat(ready.getAttribute('title'))).toBe(
      'Skills du 16 novembre 2026 (e4bb5d9) · outils dans ~/Library/Application Support/Bobine/office-tools'
    )
    expect(text(screen.getByTestId('office-skills-no-node'))).toContain(
      'Sans Node : Word et PowerPoint neufs faits sans leur bibliothèque'
    )
    const why = screen.getByTestId('office-skills-no-libreoffice-why')
    expect(why.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(why)
    expect(why.getAttribute('aria-expanded')).toBe('true')
    expect(text(screen.getByTestId('office-skills-no-libreoffice-text'))).toContain(
      'Bobine ne l’installe pas'
    )
    fireEvent.click(screen.getByTestId('office-skills-licenses'))
    expect(open).toHaveBeenCalledWith('licenses')
  })

  it('prêts avec Node et LibreOffice : une seule ligne', async () => {
    mock({ tools: { state: 'ready', pythonVersion: '3.13' } })
    card(true)
    await screen.findByTestId('office-skills-ready')
    expect(document.querySelectorAll('.office-state')).toHaveLength(1)
  })

  it('un skill du même nom ailleurs : signalé, dossier en code', async () => {
    mock({
      tools: { state: 'ready', pythonVersion: '3.13' },
      sameName: { name: 'xlsx', place: '~/.agents/skills' }
    })
    card(true)
    const line = await screen.findByTestId('office-skills-same-name')
    expect(text(line)).toContain(
      'Un skill « xlsx » existe déjà dans ~/.agents/skills : l’agent pourrait prendre le vôtre'
    )
    expect(line.querySelector('code')?.textContent).toBe('~/.agents/skills')
  })

  it('Linux, Windows : pas d’interrupteur, « Pas encore disponible », rien vérifié', async () => {
    mock({}, { ...ALL_FEATURES, officeSkills: false })
    card(true)
    expect(text(screen.getByTestId('office-skills-unsupported'))).toContain(
      'Pas encore disponible sur Linux et Windows'
    )
    expect(screen.queryByRole('switch')).toBeNull()
    expect(status).not.toHaveBeenCalled()
  })

  it('« Réglages… » de la saisie d’une Discussion amène la ligne à l’écran', async () => {
    mock({ tools: { state: 'ready', pythonVersion: '3.13' } })
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    card(true)
    await screen.findByTestId('office-skills-ready')
    act(() => requestOfficeSkillsSettings())
    expect(scroll).toHaveBeenCalledWith({ block: 'center' })
  })
})
