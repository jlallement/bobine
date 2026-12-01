import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { ConversationSpace } from '@shared/agent'
import { SpaceSwitcher } from './SpaceSwitcher'

function Harness() {
  const [space, setSpace] = useState<ConversationSpace>('code')
  return <SpaceSwitcher space={space} onChoose={setSpace} />
}

/** Onglets Code | Discussion (revue de la fiche 321) : motif d'onglets au clavier. */
describe('SpaceSwitcher : motif d’onglets', () => {
  const tab = (name: RegExp) => screen.getByRole('tab', { name })

  it('un seul arrêt de Tab : l’onglet choisi', () => {
    render(<Harness />)
    expect(tab(/Code/).tabIndex).toBe(0)
    expect(tab(/Discussion/).tabIndex).toBe(-1)
  })

  it('flèches, Début, Fin : l’autre onglet, choisi et focalisé', () => {
    render(<Harness />)
    tab(/Code/).focus()
    fireEvent.keyDown(tab(/Code/), { key: 'ArrowRight' })
    expect(tab(/Discussion/).getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tab(/Discussion/))
    expect(tab(/Discussion/).tabIndex).toBe(0)
    expect(tab(/Code/).tabIndex).toBe(-1)
    fireEvent.keyDown(tab(/Discussion/), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tab(/Code/))
    fireEvent.keyDown(tab(/Code/), { key: 'End' })
    expect(document.activeElement).toBe(tab(/Discussion/))
    fireEvent.keyDown(tab(/Discussion/), { key: 'Home' })
    expect(tab(/Code/).getAttribute('aria-selected')).toBe('true')
    // Une autre touche ne change rien.
    fireEvent.keyDown(tab(/Code/), { key: 'a' })
    expect(tab(/Code/).getAttribute('aria-selected')).toBe('true')
  })
})
