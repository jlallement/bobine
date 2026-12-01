/**
 * Onglets du panneau (revue UI de la fiche 321) : motif d'onglets comme Code | Discussion. Un
 * seul arrêt de Tab, l'onglet choisi ; les flèches, Début et Fin déplacent le focus sans choisir ;
 * Entrée (le clic) choisit.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PanelTab } from '@shared/panel'
import { SidePanel } from './SidePanel'

vi.mock('./TerminalTab', () => ({ TerminalTab: () => null, INSERT_TEXT_EVENT: 'x' }))
vi.mock('./BrowserTab', () => ({ BrowserTab: () => null }))
// jsdom ne fait pas défiler : l'onglet actif amené à l'écran (`scrollTo`, `scrollIntoView`).
Element.prototype.scrollTo = () => {}
Element.prototype.scrollIntoView = () => {}
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
)

function Panel({ onCloseTab }: { onCloseTab: (tab: PanelTab) => void }) {
  const [tab, setTab] = useState<PanelTab>('tasks')
  return (
    <Tooltip.Provider>
      <SidePanel
        conversationId={null}
        tab={tab}
        tabs={['tasks', 'changes']}
        width={420}
        maxWidth={800}
        maximized={false}
        onMaximize={() => {}}
        onCloseTab={onCloseTab}
        items={[]}
        onTab={setTab}
        onClose={() => {}}
        onResize={() => {}}
        onResetWidth={() => {}}
      />
    </Tooltip.Provider>
  )
}

describe('onglets du panneau : motif d’onglets (fiche 321)', () => {
  const tabOf = (id: string) =>
    document.querySelector<HTMLElement>(`.side-panel-tab[data-tab=${id}] [role=tab]`) as HTMLElement
  const active = () => document.querySelector('.side-panel-tab.active')?.getAttribute('data-tab')

  it('un seul onglet dans l’ordre de Tab : le choisi', () => {
    render(<Panel onCloseTab={vi.fn()} />)
    expect(tabOf('tasks').tabIndex).toBe(0)
    expect(tabOf('changes').tabIndex).toBe(-1)
  })

  it('flèches, Début, Fin : le focus seul ; Entrée choisit, et l’arrêt de Tab suit', () => {
    render(<Panel onCloseTab={vi.fn()} />)
    tabOf('tasks').focus()
    fireEvent.keyDown(tabOf('tasks'), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabOf('changes'))
    expect(active()).toBe('tasks')
    fireEvent.keyDown(tabOf('changes'), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabOf('tasks'))
    fireEvent.keyDown(tabOf('tasks'), { key: 'End' })
    expect(document.activeElement).toBe(tabOf('changes'))
    fireEvent.keyDown(tabOf('changes'), { key: 'Home' })
    expect(document.activeElement).toBe(tabOf('tasks'))
    fireEvent.keyDown(tabOf('tasks'), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tabOf('changes'))
    fireEvent.click(tabOf('changes'), { detail: 0 })
    expect(active()).toBe('changes')
    expect(tabOf('changes').tabIndex).toBe(0)
    expect(tabOf('tasks').tabIndex).toBe(-1)
  })

  it('flèche depuis le ✕ d’un onglet : rien ne bouge (seuls les onglets sont parcourus)', () => {
    render(<Panel onCloseTab={vi.fn()} />)
    const close = document.querySelector<HTMLElement>(
      '[data-testid=panel-tab-close]'
    ) as HTMLElement
    close.focus()
    fireEvent.keyDown(close, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(close)
  })
})
