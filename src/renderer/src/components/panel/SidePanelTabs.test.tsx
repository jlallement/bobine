/**
 * Onglets du panneau au clavier (fiche 272, revue) : Entrée sur un onglet l'active, puis Tab et
 * Entrée sur son ✕ le ferment aussitôt (aucun délai après l'activation) ; le second clic d'un double
 * clic, lui, ne ferme jamais.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen } from '@testing-library/react'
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

function Panel({
  onCloseTab,
  loading
}: {
  onCloseTab: (tab: PanelTab) => void
  loading?: boolean
}) {
  const [tab, setTab] = useState<PanelTab>('tasks')
  return (
    <Tooltip.Provider>
      <SidePanel
        conversationId={null}
        tab={tab}
        tabs={['tasks', 'changes']}
        {...(loading ? { loading } : {})}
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

describe('onglets du panneau (fiche 272)', () => {
  it('clavier : Entrée sur l’onglet, Tab puis Entrée sur son ✕ : il se ferme', () => {
    const onCloseTab = vi.fn()
    render(<Panel onCloseTab={onCloseTab} />)
    // Entrée sur un bouton : un clic sans compte de clics (`detail` 0), comme dans Chromium.
    const tab = document.querySelector<HTMLElement>('.side-panel-tab[data-tab=changes] [role=tab]')
    tab?.focus()
    fireEvent.click(tab as HTMLElement, { detail: 0 })
    expect(document.querySelector('.side-panel-tab.active')?.getAttribute('data-tab')).toBe(
      'changes'
    )
    // Tab : l'élément suivant dans l'ordre de tabulation est son ✕.
    const focusable = [...document.querySelectorAll<HTMLElement>('button:not([disabled])')]
    const next = focusable[focusable.indexOf(tab as HTMLElement) + 1]
    expect(next?.getAttribute('data-testid')).toBe('panel-tab-close')
    next?.focus()
    fireEvent.click(next as HTMLElement, { detail: 0 })
    expect(onCloseTab).toHaveBeenCalledWith('changes')
  })

  it('souris : clic aussitôt après l’activation : ferme ; second clic d’un double clic : non', () => {
    const onCloseTab = vi.fn()
    render(<Panel onCloseTab={onCloseTab} />)
    fireEvent.click(screen.getAllByRole('tab')[1] as HTMLElement)
    const close = document.querySelector<HTMLElement>(
      '.side-panel-tab[data-tab=changes] [data-testid=panel-tab-close]'
    )
    fireEvent.click(close as HTMLElement, { detail: 2 })
    expect(onCloseTab).not.toHaveBeenCalled()
    fireEvent.click(close as HTMLElement, { detail: 1 })
    expect(onCloseTab).toHaveBeenCalledWith('changes')
  })

  it('fil pas encore arrivé (fiche 319) : la barre attend, cachée, sans basculer', () => {
    const { rerender } = render(<Panel onCloseTab={() => {}} loading />)
    const list = () => document.querySelector('.side-panel-tabs')
    expect(list()?.getAttribute('data-loading')).toBe('true')
    expect(list()?.getAttribute('aria-busy')).toBe('true')
    rerender(<Panel onCloseTab={() => {}} />)
    expect(list()?.hasAttribute('data-loading')).toBe(false)
  })
})

describe('onglet Modifications : il ouvre la vue Git (fiche 327, troisième revue, Y9)', () => {
  it('l’onglet Modifications porte `data-opens-changes` ; les autres, non', () => {
    render(<Panel onCloseTab={vi.fn()} />)
    const changes = document.querySelector('.side-panel-tab[data-tab=changes] [role=tab]')
    const tasks = document.querySelector('.side-panel-tab[data-tab=tasks] [role=tab]')
    // Le focus parti de cet onglet est rendu à la liste Git qui s'ouvre (`GitList`).
    expect(changes?.hasAttribute('data-opens-changes')).toBe(true)
    expect(tasks?.hasAttribute('data-opens-changes')).toBe(false)
  })
})
