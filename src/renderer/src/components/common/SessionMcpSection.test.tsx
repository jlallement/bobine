import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SessionMcpSection } from './Menus'

/**
 * Menu « Réglages de la session › Serveurs MCP » (fiches 060, 099) : les outils de Bobine. Fiche
 * 304 : plus de poids en jetons dans le menu (avant : « 6 outils · ≈ 3 524 jetons · Afficher ») ;
 * le nombre d'outils et le lien restent. Le poids reste dans Réglages › Serveurs MCP › bobine.
 */
function show(appTools: { names: string[]; tokens: number; next?: number } | null) {
  render(
    <Dropdown.Root open modal={false}>
      <Dropdown.Trigger>menu</Dropdown.Trigger>
      <Dropdown.Content>
        <SessionMcpSection
          mcp={null}
          auth={null}
          appTools={appTools}
          onOpen={vi.fn()}
          onRestart={vi.fn()}
        />
      </Dropdown.Content>
    </Dropdown.Root>
  )
  return screen.getByTestId('session-app-tools')
}

describe('menu de la session : outils de Bobine (fiche 304)', () => {
  it('caractérisation : nombre d’outils et « Afficher », la liste en infobulle', () => {
    const row = show({ names: ['a', 'b', 'c'], tokens: 0 })
    expect(row.textContent).toContain('3 outils')
    expect(row.getAttribute('title')).toBe('a, b, c')
    expect(row.dataset['count']).toBe('3')
  })

  it('poids connu : pas de « ≈ … jetons » dans le menu', () => {
    const row = show({ names: ['a', 'b', 'c', 'd', 'e', 'f'], tokens: 3_524 })
    expect(row.textContent).toContain('6 outils')
    expect(row.textContent).not.toMatch(/jetons|3\s?524|≈/)
  })

  it('sans outils lus : ni compte ni jetons, le lien reste', () => {
    const row = show(null)
    expect(row.textContent).not.toMatch(/\d+ outils|jetons/)
    expect(row.dataset['count']).toBeUndefined()
  })
})
