import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AgentCommand } from '@shared/agent'
import { ComposerMenus, openMenu } from './ComposerMenus'
import { composerInputAria, optionId } from './menu-aria'

/** Menus « / » et « @ » suivis par le lecteur d'écran (fiche 321). */

const commands: AgentCommand[] = [
  { name: 'revue', description: 'Relire le diff' },
  { name: 'tests', description: 'Lancer les tests' }
]
const closed = { open: false, matches: [], entries: [], active: 0, setActive: vi.fn() }

function show(open: 'commands' | 'mentions', count = commands.length) {
  render(
    <ComposerMenus
      id="m"
      commands={
        open === 'commands'
          ? { open: true, matches: commands.slice(0, count), active: 1, setActive: vi.fn() }
          : closed
      }
      mentions={
        open === 'mentions'
          ? {
              open: true,
              entries: [{ kind: 'file', file: { path: '/p/a.ts', relative: 'src/a.ts' } }] as never,
              active: 0,
              setActive: vi.fn()
            }
          : closed
      }
      agentLabel="Agent factice"
      workspaceName="demo"
      onPickCommand={vi.fn()}
      onPickEntry={vi.fn()}
    />
  )
}

describe('menus de la saisie (fiche 321)', () => {
  /** Rôles des enfants d'une liste : seulement des options, ou des groupes d'options nommés. */
  const listChildren = (list: HTMLElement) =>
    [...list.children].map((child) => {
      const role = child.getAttribute('role')
      if (role !== 'group') return role
      const label = document.getElementById(child.getAttribute('aria-labelledby') ?? '')
      const inner = [...child.children]
        .filter((c) => c !== label)
        .map((c) => c.getAttribute('role'))
      return `group(${label?.textContent ?? '?'}: ${[...new Set(inner)].join(',')})`
    })

  it('« / » : le titre et le pied hors de la liste, qui ne contient que des options', () => {
    show('commands')
    const list = screen.getByRole('listbox')
    expect(listChildren(list)).toEqual(['option', 'option'])
    expect(list.contains(screen.getByText('Commandes', { selector: '.menu-label' }))).toBe(false)
  })

  it('« @ » : des groupes nommés par leur titre, rien d’autre dans la liste', () => {
    show('mentions')
    const list = screen.getByRole('listbox')
    expect(listChildren(list)).toEqual(['group(Fichiers · demo: option)'])
    expect(screen.getByRole('group', { name: 'Fichiers · demo' })).not.toBeNull()
    expect(list.contains(screen.getByText(/↑↓ choisir/))).toBe(false)
  })

  it('« / » : liste nommée, options identifiées, nombre annoncé poliment', () => {
    show('commands')
    const list = screen.getByRole('listbox', { name: 'Commandes' })
    expect(list.id).toBe('m-commands')
    const options = screen.getAllByRole('option')
    expect(options.map((o) => o.id)).toEqual([optionId('m-commands', 0), optionId('m-commands', 1)])
    expect(options[1]?.getAttribute('aria-selected')).toBe('true')
    const live = screen.getByRole('status')
    expect(live.getAttribute('aria-live')).toBe('polite')
    expect(live.textContent).toBe('2 commandes')
  })

  it('« / » sans résultat : « aucune » annoncé', () => {
    show('commands', 0)
    expect(screen.getByRole('status').textContent).toBe('Aucune commande ne correspond.')
  })

  it('« @ » : liste nommée, option identifiée, nombre annoncé', () => {
    show('mentions')
    const list = screen.getByRole('listbox', { name: 'Rôles, contexte et fichiers' })
    expect(list.id).toBe('m-mentions')
    expect(screen.getByRole('option', { name: /a\.ts/ }).id).toBe(optionId('m-mentions', 0))
    expect(screen.getByRole('status').textContent).toBe('1 proposition')
  })

  it('saisie : nom stable, liste commandée et option surlignée désignées, rien menu fermé', () => {
    const open = openMenu(
      'm',
      { open: true, matches: commands, active: 1, setActive: vi.fn() },
      closed
    )
    expect(composerInputAria(open, 'aide')).toEqual({
      'aria-label': 'Message à l’agent',
      'aria-describedby': 'aide',
      'aria-autocomplete': 'list',
      'aria-controls': 'm-commands',
      'aria-activedescendant': 'm-commands-option-1'
    })
    const none = composerInputAria(openMenu('m', closed, closed), undefined)
    expect(none['aria-controls']).toBeUndefined()
    expect(none['aria-activedescendant']).toBeUndefined()
    // Liste vide : la saisie commande la liste, mais ne désigne aucune option.
    const empty = openMenu('m', { open: true, matches: [], active: 0, setActive: vi.fn() }, closed)
    expect(composerInputAria(empty, undefined)['aria-activedescendant']).toBeUndefined()
  })
})
