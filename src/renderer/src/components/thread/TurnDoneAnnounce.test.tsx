import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TurnDoneAnnounce } from './TurnDoneAnnounce'

/** Fin de tour annoncée (fiche 321, Ac2) : région polie, hors de la vue. */
describe('TurnDoneAnnounce', () => {
  const region = () => screen.getByRole('status')

  it('toujours montée, vide tant qu’aucun tour ne s’est fini sous les yeux', () => {
    render(<TurnDoneAnnounce conversationId="c1" status="ready" />)
    expect(region().getAttribute('aria-live')).toBe('polite')
    expect(region().className).toContain('sr-only')
    expect(region().textContent).toBe('')
  })

  it('occupé puis prêt : « Réponse terminée » ; un nouveau tour la vide', () => {
    const { rerender } = render(<TurnDoneAnnounce conversationId="c1" status="busy" />)
    expect(region().textContent).toBe('')
    rerender(<TurnDoneAnnounce conversationId="c1" status="ready" />)
    expect(region().textContent).toBe('Réponse terminée')
    rerender(<TurnDoneAnnounce conversationId="c1" status="busy" />)
    expect(region().textContent).toBe('')
    rerender(<TurnDoneAnnounce conversationId="c1" status="ready" />)
    expect(region().textContent).toBe('Réponse terminée')
  })

  it('changer de conversation n’est pas une fin de tour', () => {
    const { rerender } = render(<TurnDoneAnnounce conversationId="c1" status="busy" />)
    rerender(<TurnDoneAnnounce conversationId="c2" status="ready" />)
    expect(region().textContent).toBe('')
    // Annonce faite, puis autre conversation : la phrase ne reste pas.
    rerender(<TurnDoneAnnounce conversationId="c2" status="busy" />)
    rerender(<TurnDoneAnnounce conversationId="c2" status="ready" />)
    expect(region().textContent).toBe('Réponse terminée')
    rerender(<TurnDoneAnnounce conversationId="c1" status="ready" />)
    expect(region().textContent).toBe('')
  })

  it('erreur ou action demandée : pas une fin calme, rien d’annoncé', () => {
    for (const status of ['error', 'exited', 'needs-action']) {
      const { rerender, unmount } = render(<TurnDoneAnnounce conversationId="c1" status="busy" />)
      rerender(<TurnDoneAnnounce conversationId="c1" status={status} />)
      expect(region().textContent, status).toBe('')
      unmount()
    }
  })

  it('« Réduire les animations » ne coupe pas l’annonce (contrairement à la bobine)', () => {
    const original = window.matchMedia
    window.matchMedia = vi.fn(
      (query: string) => ({ matches: true, media: query }) as MediaQueryList
    )
    const { rerender } = render(<TurnDoneAnnounce conversationId="c1" status="busy" />)
    rerender(<TurnDoneAnnounce conversationId="c1" status="ready" />)
    expect(region().textContent).toBe('Réponse terminée')
    window.matchMedia = original
  })
})
