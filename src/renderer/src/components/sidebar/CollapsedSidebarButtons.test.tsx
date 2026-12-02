import * as Tooltip from '@radix-ui/react-tooltip'
import { render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CollapsedSidebarButtons, useFocusOnReopen } from './CollapsedSidebarButtons'

/** Barre latérale repliée (fiche 321) : le focus ne se perd pas sur la page. */
describe('barre latérale repliée : focus', () => {
  const show = () =>
    render(
      <Tooltip.Provider>
        <CollapsedSidebarButtons onShowSidebar={vi.fn()} onNew={vi.fn()} />
      </Tooltip.Provider>
    )

  it('repliée depuis elle-même : le focus va à « Afficher la barre latérale »', () => {
    const aside = document.createElement('aside')
    aside.className = 'sidebar'
    const hide = document.createElement('button')
    aside.append(hide)
    document.body.append(aside)
    hide.focus()
    show()
    const button = screen.getByRole('button', { name: 'Afficher la barre latérale' })
    expect(document.activeElement).toBe(button)
    aside.remove()
  })

  it('focus perdu sur la page : même chose', () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    show()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Afficher la barre latérale' })
    )
  })

  it('repliée au raccourci depuis la saisie : le focus y reste', () => {
    const input = document.createElement('textarea')
    document.body.append(input)
    input.focus()
    show()
    expect(document.activeElement).toBe(input)
    input.remove()
  })

  it('rouverte, focus perdu : « Masquer la barre latérale » le reprend ; rien au premier rendu', () => {
    const button = document.createElement('button')
    document.body.append(button)
    ;(document.activeElement as HTMLElement | null)?.blur()
    const { result, rerender } = renderHook(({ open }) => useFocusOnReopen(open), {
      initialProps: { open: true }
    })
    result.current.current = button
    expect(document.activeElement).toBe(document.body)
    rerender({ open: false })
    expect(document.activeElement).toBe(document.body)
    rerender({ open: true })
    expect(document.activeElement).toBe(button)
    button.remove()
  })
})
