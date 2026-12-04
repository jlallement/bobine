/**
 * Puces grisées pendant un tour (fiche 325, revue A M-1) : chaque voie d'ouverture est essayée à
 * part, sur une puce neuve, avec la raison (rien ne s'ouvre) et sans (le menu s'ouvre : l'essai
 * n'est pas à vide). Retirer `onPointerDown`, `onClick` ou les touches de `blockedTrigger` fait
 * échouer au moins un cas.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AgentSettingsView, SessionControl } from '@shared/agent'
import { AgentMenu } from '../composer/AgentMenu'
import { ModeChip } from './Menus'
import { ModelChip } from './ModelMenu'

/** jsdom n'a pas `PointerEvent` : sans lui, `button` n'arrive pas et Radix ignore l'appui. */
beforeAll(() => {
  if (typeof window.PointerEvent === 'undefined') {
    class FakePointerEvent extends MouseEvent {
      pointerType: string
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init)
        this.pointerType = init.pointerType ?? 'mouse'
      }
    }
    Object.assign(window, { PointerEvent: FakePointerEvent })
  }
})
afterEach(cleanup)

const REASON = 'L’agent répond.'
const mode: SessionControl = {
  id: 'mode',
  name: 'Mode',
  category: 'mode',
  type: 'select',
  currentValue: 'code',
  options: [
    { value: 'code', name: 'Code' },
    { value: 'plan', name: 'Plan' }
  ]
}
const model: SessionControl = {
  id: 'model',
  name: 'Modèle',
  category: 'model',
  type: 'select',
  currentValue: 'a',
  options: [
    { value: 'a', name: 'A' },
    { value: 'b', name: 'B' }
  ]
}
const settings = {
  profiles: [{ id: 'mock', label: 'Agent factice', available: true }],
  profileId: 'mock'
} as unknown as AgentSettingsView

const chips: Record<string, { node: (reason?: string) => ReactElement; menu: string }> = {
  'mode-chip': {
    node: (reason) => (
      <ModeChip control={mode} disabled={!!reason} reason={reason} onSetControl={vi.fn()} />
    ),
    menu: 'mode-menu-content'
  },
  'model-chip': {
    node: (reason) => (
      <ModelChip control={model} disabled={!!reason} reason={reason} onSetControl={vi.fn()} />
    ),
    menu: 'model-menu-content'
  },
  'agent-menu': {
    node: (reason) => (
      <AgentMenu
        settings={settings}
        label="Agent factice"
        disabled={!!reason}
        reason={reason}
        onConfigure={vi.fn()}
      />
    ),
    menu: 'agent-menu-content'
  }
}

/** Les voies d'ouverture : Radix ouvre un menu déroulant à l'appui et au clavier, un popover au clic. */
const ways: Record<string, (el: HTMLElement) => void> = {
  pointeur: (el) => fireEvent.pointerDown(el, { button: 0, ctrlKey: false, pointerType: 'mouse' }),
  clic: (el) => fireEvent.click(el),
  Entrée: (el) => fireEvent.keyDown(el, { key: 'Enter' }),
  Espace: (el) => fireEvent.keyDown(el, { key: ' ' }),
  flèche: (el) => fireEvent.keyDown(el, { key: 'ArrowDown' })
}

async function opened(id: string, reason: string | undefined, way: string): Promise<boolean> {
  const chip = chips[id] as (typeof chips)[string]
  render(<Tooltip.Provider>{chip.node(reason)}</Tooltip.Provider>)
  const el = screen.getByTestId(id)
  await act(async () => ways[way]?.(el))
  const open = !!screen.queryByTestId(chip.menu) || el.getAttribute('aria-expanded') === 'true'
  cleanup()
  return open
}

describe('pastille grisée avec sa raison : aucune voie ne l’ouvre (fiche 325)', () => {
  for (const id of Object.keys(chips)) {
    for (const way of Object.keys(ways)) {
      it(`${id} · ${way}`, async () => {
        const without = await opened(id, undefined, way)
        // Une voie qui n'ouvre pas ce composant même sans raison ne prouve rien : elle est sautée.
        if (!without) return
        expect(await opened(id, REASON, way)).toBe(false)
      })
    }
  }

  it('chaque puce s’ouvre au moins par une voie sans raison (l’essai n’est pas à vide)', async () => {
    for (const id of Object.keys(chips)) {
      const any = []
      for (const way of Object.keys(ways)) any.push(await opened(id, undefined, way))
      expect(any.some(Boolean), id).toBe(true)
    }
  })

  it('la raison est dite : `aria-disabled`, description, `data-reason`, et la puce reste atteignable', () => {
    for (const id of Object.keys(chips)) {
      render(<Tooltip.Provider>{chips[id]?.node(REASON)}</Tooltip.Provider>)
      const el = screen.getByTestId(id) as HTMLButtonElement
      expect(el.disabled).toBe(false)
      expect(el.getAttribute('aria-disabled')).toBe('true')
      expect(el.getAttribute('aria-description')).toBe(REASON)
      expect(el.dataset.reason).toBe(REASON)
      el.focus()
      expect(document.activeElement).toBe(el)
      cleanup()
    }
  })
})
