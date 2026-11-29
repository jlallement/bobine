/**
 * La bobine se pose à la fin d'un tour (fiche 306) : seulement à une vraie fin de tour vue dans la
 * conversation ouverte, décorative, à la place de l'indicateur, retirée à la fin de son animation (ou
 * peu après) ; rien avec « Réduire les animations ».
 */
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentSnapshot } from '@shared/agent'
import type { TranscriptItem } from '@shared/transcript'
import { SETTLE_MS } from './SpoolSettle'
import { TurnFooter } from './TurnFooter'

const noop = () => {}
const items: TranscriptItem[] = [
  { kind: 'user', id: 1, text: 'Vérifie', at: 0 },
  { kind: 'agent', id: 2, text: 'Fait.', at: 10_000 }
]
const footer = (
  status: AgentSnapshot['status'],
  conversationId = 'c1',
  extra: { background?: boolean; items?: TranscriptItem[] } = {}
) => (
  <TurnFooter
    snapshot={{ status } as AgentSnapshot}
    conversationId={conversationId}
    items={extra.items ?? items}
    workspace={undefined}
    onRetry={noop}
    onStop={noop}
    {...(extra.background ? { background: true } : {})}
  />
)

let reduce = false
beforeEach(() => {
  reduce = false
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  vi.useRealTimers()
  delete (window as { matchMedia?: unknown }).matchMedia
})

/**
 * Fin d'animation au nom donné, sur la bobine (l'évènement remonte au conteneur). Sans
 * `AnimationEvent` (jsdom), React écoute `webkitAnimationEnd` ; Chromium, `animationend`.
 */
function animationEnd(name: string) {
  const spool = screen.getByTestId('working-settle').querySelector('svg') as Element
  const event = new Event('webkitAnimationEnd', { bubbles: true })
  Object.defineProperty(event, 'animationName', { value: name })
  spool.dispatchEvent(event)
}

describe('la bobine se pose (fiche 306)', () => {
  it('fin du tour : la bobine se pose, décorative, à la place de l’indicateur, au mouvement « settle »', () => {
    const { rerender } = render(footer('busy'))
    expect(screen.getByTestId('working')).toBeTruthy()
    expect(screen.queryByTestId('working-settle')).toBeNull()
    rerender(footer('ready'))
    const settle = screen.getByTestId('working-settle')
    expect(screen.queryByTestId('working')).toBeNull()
    expect(settle.getAttribute('aria-hidden')).toBe('true')
    expect(settle.getAttribute('role')).toBeNull()
    expect(settle.querySelector('[data-motion]')?.getAttribute('data-motion')).toBe('settle')
    expect(settle.querySelector('svg')?.classList.contains('spool-settle')).toBe(true)
    // Rien de focalisable : elle ne prend jamais le focus.
    expect(settle.querySelector('button, a, [tabindex]')).toBeNull()
  })

  it('retirée à la fin de son animation ; la fin d’une autre animation ne la retire pas', () => {
    const { rerender } = render(footer('busy'))
    rerender(footer('ready'))
    animationEnd('spool-settle-thread')
    expect(screen.getByTestId('working-settle')).toBeTruthy()
    act(() => animationEnd('spool-settle'))
    expect(screen.queryByTestId('working-settle')).toBeNull()
  })

  it('animation qui ne se joue pas (fenêtre cachée) : retirée peu après quand même', () => {
    vi.useFakeTimers()
    const { rerender } = render(footer('busy'))
    rerender(footer('ready'))
    act(() => void vi.advanceTimersByTime(SETTLE_MS))
    expect(screen.getByTestId('working-settle')).toBeTruthy()
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.queryByTestId('working-settle')).toBeNull()
  })

  it('« Réduire les animations » : rien, la fin du tour est immédiate', () => {
    reduce = true
    const { rerender } = render(footer('busy'))
    rerender(footer('ready'))
    expect(screen.queryByTestId('working-settle')).toBeNull()
    expect(screen.queryByTestId('working')).toBeNull()
  })

  it('pas une fin de tour : ni à l’ouverture, ni en changeant de conversation', () => {
    const { rerender } = render(footer('ready'))
    expect(screen.queryByTestId('working-settle')).toBeNull()
    rerender(footer('ready'))
    expect(screen.queryByTestId('working-settle')).toBeNull()
    rerender(footer('busy', 'c1'))
    // Une autre conversation, prête : ce n'est pas la fin du tour de la première.
    rerender(footer('ready', 'c2'))
    expect(screen.queryByTestId('working-settle')).toBeNull()
  })

  it('un nouveau tour pendant le geste : il s’efface, l’indicateur revient ; deux fins de suite : deux gestes', () => {
    const { rerender } = render(footer('busy'))
    rerender(footer('ready'))
    const first = screen.getByTestId('working-settle')
    rerender(footer('busy'))
    expect(screen.queryByTestId('working-settle')).toBeNull()
    expect(screen.getByTestId('working')).toBeTruthy()
    rerender(footer('ready'))
    const second = screen.getByTestId('working-settle')
    expect(second).not.toBe(first)
  })

  it('pas une fin calme : erreur, agent arrêté, action demandée — rien', () => {
    for (const status of ['error', 'exited', 'needs-action'] as const) {
      const { rerender, unmount } = render(footer('busy'))
      rerender(footer(status))
      expect(screen.queryByTestId('working-settle')).toBeNull()
      unmount()
    }
  })

  it('travail après le tour encore dit par l’indicateur : il reste, pas de geste par-dessus', () => {
    const lone: TranscriptItem[] = [{ kind: 'user', id: 1, text: 'Vérifie', at: 0 }]
    const { rerender } = render(footer('busy', 'c1', { items: lone }))
    rerender(footer('ready', 'c1', { items: lone, background: true }))
    expect(screen.getByTestId('working')).toBeTruthy()
    expect(screen.queryByTestId('working-settle')).toBeNull()
  })
})
