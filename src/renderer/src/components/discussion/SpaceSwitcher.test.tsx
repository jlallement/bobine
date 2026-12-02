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

  it('flèches, Début, Fin : le focus seul se déplace ; Entrée ou Espace (le clic) choisit', () => {
    render(<Harness />)
    tab(/Code/).focus()
    fireEvent.keyDown(tab(/Code/), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tab(/Discussion/))
    // Rien de choisi : l'espace ne change pas, l'arrêt de Tab reste sur l'onglet choisi.
    expect(tab(/Code/).getAttribute('aria-selected')).toBe('true')
    expect(tab(/Discussion/).getAttribute('aria-selected')).toBe('false')
    fireEvent.keyDown(tab(/Discussion/), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tab(/Code/))
    fireEvent.keyDown(tab(/Code/), { key: 'End' })
    expect(document.activeElement).toBe(tab(/Discussion/))
    fireEvent.keyDown(tab(/Discussion/), { key: 'Home' })
    expect(document.activeElement).toBe(tab(/Code/))
    fireEvent.keyDown(tab(/Code/), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tab(/Discussion/))
    // Entrée ou Espace sur un bouton : son clic, qui choisit.
    fireEvent.click(tab(/Discussion/))
    expect(tab(/Discussion/).getAttribute('aria-selected')).toBe('true')
    expect(tab(/Discussion/).tabIndex).toBe(0)
    expect(tab(/Code/).tabIndex).toBe(-1)
  })

  it('choisir n’enlève pas le focus de l’onglet, même si l’espace ouvert prend le focus après', () => {
    // L'espace choisi monte une saisie à focus automatique (comme dans l'app) : seul le clic
    // (Entrée, Espace) y mène, jamais une flèche.
    function App() {
      const [space, setSpace] = useState<ConversationSpace>('code')
      return (
        <>
          <SpaceSwitcher space={space} onChoose={setSpace} />
          <textarea key={space} autoFocus aria-label={`Saisie ${space}`} />
        </>
      )
    }
    render(<App />)
    tab(/Code/).focus()
    fireEvent.keyDown(tab(/Code/), { key: 'ArrowRight' })
    expect(document.activeElement?.getAttribute('role')).toBe('tab')
    fireEvent.click(tab(/Discussion/))
    expect(document.activeElement).toBe(screen.getByLabelText('Saisie discussion'))
  })
})
