import { afterEach, describe, expect, it, vi } from 'vitest'
import { highContrastTokens } from '@shared/theme-contrast'
import { themeTokens } from '@shared/themes'
import { currentTokens, subscribeTheme, themeKey } from './theme'

/** Requêtes de la page simulées : `prefers-color-scheme: dark`, `prefers-contrast: more`. */
function media(matches: Record<string, boolean>) {
  const listeners = new Map<string, Set<() => void>>()
  window.matchMedia = vi.fn((query: string) => ({
    matches: matches[query] ?? false,
    media: query,
    addEventListener: (_: string, l: () => void) => {
      listeners.set(query, (listeners.get(query) ?? new Set()).add(l))
    },
    removeEventListener: (_: string, l: () => void) => listeners.get(query)?.delete(l)
  })) as never
  return (query: string) => listeners.get(query)?.forEach((l) => l())
}

/** Terminal et Mermaid (fiche 321) : contraste élevé du système suivi, comme le CSS. */
describe('thème lu par le terminal et Mermaid', () => {
  const original = window.matchMedia
  afterEach(() => {
    window.matchMedia = original
  })

  it('contraste ordinaire : les jetons du thème', () => {
    media({})
    expect(currentTokens()).toEqual(themeTokens('light', 'orange'))
  })

  it('contraste élevé : les jetons renforcés, en clair et en sombre', () => {
    media({ '(prefers-contrast: more)': true })
    expect(currentTokens()).toEqual(highContrastTokens(themeTokens('light', 'orange')))
    media({ '(prefers-contrast: more)': true, '(prefers-color-scheme: dark)': true })
    expect(currentTokens()).toEqual(highContrastTokens(themeTokens('dark', 'orange')))
  })

  it('le réglage qui change prévient les abonnés et change la clé', () => {
    const fire = media({})
    const before = themeKey()
    const changed = vi.fn()
    const off = subscribeTheme(changed)
    fire('(prefers-contrast: more)')
    expect(changed).toHaveBeenCalledTimes(1)
    media({ '(prefers-contrast: more)': true })
    expect(themeKey()).not.toBe(before)
    off()
  })
})
