/**
 * Changement d'allure en fondu enchaîné (fiche 311, 13) : seulement au geste qui change le thème,
 * l'accent ou la densité ; jamais au premier affichage, ni quand on réduit les animations, ni sans
 * l'API. Le changement clair ↔ sombre attend macOS, au plus un court instant.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Preferences } from '@shared/preferences'
import motion from './motion.css?raw'

type Listener = () => void

function media(reduced: boolean, dark: boolean) {
  const listeners = new Set<Listener>()
  const query = {
    get matches() {
      return dark
    },
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l)
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => (q.includes('reduced-motion') ? { ...query, matches: reduced } : query))
  )
  return {
    setDark(value: boolean) {
      dark = value
      listeners.forEach((l) => l())
    },
    listeners
  }
}

let transition: ReturnType<typeof vi.fn>
/** Rappels des transitions pas encore jouées (le moteur les appelle plus tard, après la capture). */
let deferred: (() => unknown)[] | null = null
beforeEach(() => {
  vi.resetModules()
  deferred = null
  transition = vi.fn((update: () => unknown) => {
    if (deferred) {
      deferred.push(update)
      return {}
    }
    const done = Promise.resolve(update())
    return { finished: done, updateCallbackDone: done, ready: done, skipTransition: () => {} }
  })
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: transition
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete (document as { startViewTransition?: unknown }).startViewTransition
  document.documentElement.removeAttribute('data-accent')
  document.documentElement.removeAttribute('data-density')
})

async function load() {
  const { DEFAULT_PREFERENCES } = await import('@shared/preferences')
  const module = await import('./appearance')
  const prefs = (change: Partial<Preferences> = {}): Preferences => ({
    ...DEFAULT_PREFERENCES,
    ...change
  })
  return { ...module, prefs }
}

describe('changement d’allure en fondu (fiche 311, 13)', () => {
  it('premier affichage : sans fondu ; puis un accent choisi : fondu, appliqué dedans', async () => {
    media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    expect(transition).not.toHaveBeenCalled()
    applyAppearance({ preferences: prefs({ accent: 'blue' }) })
    expect(transition).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset['accent']).toBe('blue')
  })

  it('même allure (taille du texte, police, largeur) : pas de fondu', async () => {
    media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    applyAppearance({ preferences: prefs({ conversationFontSize: 17, threadWidth: 'wide' }) })
    expect(transition).not.toHaveBeenCalled()
    expect(document.documentElement.style.getPropertyValue('--conv-size')).toBe('17px')
  })

  it('densité et thème du mode : fondu', async () => {
    media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    applyAppearance({ preferences: prefs({ density: 'compact' }) })
    applyAppearance({ preferences: prefs({ density: 'compact', lightTheme: 'aurora' }) })
    expect(transition).toHaveBeenCalledTimes(2)
    expect(document.documentElement.dataset['density']).toBe('compact')
  })

  it('« Réduire les animations » : appliqué tout de suite, sans fondu', async () => {
    media(true, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    applyAppearance({ preferences: prefs({ accent: 'green' }) })
    expect(transition).not.toHaveBeenCalled()
    expect(document.documentElement.dataset['accent']).toBe('green')
  })

  it('sans l’API (autre moteur) : appliqué tout de suite', async () => {
    media(false, false)
    delete (document as { startViewTransition?: unknown }).startViewTransition
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    applyAppearance({ preferences: prefs({ accent: 'pink' }) })
    expect(document.documentElement.dataset['accent']).toBe('pink')
  })

  it('clair → sombre : le fondu attend que macOS passe en sombre', async () => {
    const mq = media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs({ theme: 'light' }) })
    applyAppearance({ preferences: prefs({ theme: 'dark' }) })
    const update = transition.mock.results[0]?.value as { updateCallbackDone: Promise<void> }
    let settled = false
    void update.updateCallbackDone.then(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)
    mq.setDark(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(settled).toBe(true)
  })

  it('macOS ne change rien (mode « Système » déjà juste) : l’attente a une fin', async () => {
    vi.useFakeTimers()
    media(false, false)
    const { applyAppearance, prefs, MODE_SWITCH_WAIT_MS } = await load()
    applyAppearance({ preferences: prefs({ theme: 'light' }) })
    applyAppearance({ preferences: prefs({ theme: 'system' }) })
    const update = transition.mock.results[0]?.value as { updateCallbackDone: Promise<void> }
    let settled = false
    void update.updateCallbackDone.then(() => (settled = true))
    await vi.advanceTimersByTimeAsync(MODE_SWITCH_WAIT_MS)
    expect(settled).toBe(true)
  })

  it('mode déjà le bon (sombre demandé, macOS déjà sombre) : pas d’attente', async () => {
    media(false, true)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs({ theme: 'system' }) })
    applyAppearance({ preferences: prefs({ theme: 'dark' }) })
    const update = transition.mock.results[0]?.value as { updateCallbackDone: Promise<void> }
    let settled = false
    void update.updateCallbackDone.then(() => (settled = true))
    await Promise.resolve()
    await Promise.resolve()
    expect(settled).toBe(true)
  })
})

describe('un seul fondu par changement (revue UI de la fiche 311)', () => {
  it('réglage posé puis son écho par l’IPC : une seule transition, la dernière demande appliquée', async () => {
    media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    deferred = []
    applyAppearance({ preferences: prefs({ accent: 'blue' }) })
    applyAppearance({ preferences: prefs({ accent: 'blue', conversationFontSize: 16 }) })
    expect(transition).toHaveBeenCalledTimes(1)
    // Rien d'appliqué avant le rappel : l'image d'avant est encore l'ancienne allure.
    expect(document.documentElement.dataset['accent']).not.toBe('blue')
    deferred.splice(0).forEach((update) => update())
    expect(document.documentElement.dataset['accent']).toBe('blue')
    expect(document.documentElement.style.getPropertyValue('--conv-size')).toBe('16px')
  })

  it('autre allure demandée pendant le fondu : une transition de plus (pas d’allure perdue)', async () => {
    media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    deferred = []
    applyAppearance({ preferences: prefs({ accent: 'blue' }) })
    applyAppearance({ preferences: prefs({ accent: 'green' }) })
    expect(transition).toHaveBeenCalledTimes(2)
    deferred.splice(0).forEach((update) => update())
    expect(document.documentElement.dataset['accent']).toBe('green')
  })

  it('après le fondu, l’écho de la même allure ne relance rien', async () => {
    media(false, false)
    const { applyAppearance, prefs } = await load()
    applyAppearance({ preferences: prefs() })
    applyAppearance({ preferences: prefs({ density: 'compact' }) })
    applyAppearance({ preferences: prefs({ density: 'compact' }) })
    expect(transition).toHaveBeenCalledTimes(1)
  })
})

describe('transitions retenues pendant un changement d’allure (seconde revue UI)', () => {
  let frames: FrameRequestCallback[] = []
  const flushFrame = async () => {
    await Promise.resolve()
    await Promise.resolve()
    const batch = frames.splice(0)
    batch.forEach((f) => f(0))
  }
  beforeEach(() => {
    frames = []
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
      frames.push(f)
      return frames.length
    })
  })
  afterEach(() => document.documentElement.classList.remove('appearance-switching'))

  it('posée par l’application de l’allure, retirée après deux images', async () => {
    media(false, false)
    const { applyAppearance, prefs, SWITCHING_CLASS } = await load()
    const html = document.documentElement
    applyAppearance({ preferences: prefs() })
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(true)
    await flushFrame()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(true)
    await flushFrame()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(false)
  })

  it('clair → sombre : retenues jusqu’au passage de macOS, puis deux images', async () => {
    const mq = media(false, false)
    const { applyAppearance, prefs, SWITCHING_CLASS } = await load()
    const html = document.documentElement
    applyAppearance({ preferences: prefs({ theme: 'light' }) })
    await flushFrame()
    await flushFrame()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(false)
    applyAppearance({ preferences: prefs({ theme: 'dark' }) })
    await flushFrame()
    await flushFrame()
    await flushFrame()
    // macOS n'a pas encore changé : les couleurs n'ont pas bougé, la classe reste.
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(true)
    mq.setDark(true)
    for (let i = 0; i < 4; i++) await flushFrame()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(false)
  })

  it('macOS change seul de mode : retenues aussi', async () => {
    const mq = media(false, false)
    const { applyAppearance, prefs, SWITCHING_CLASS } = await load()
    const html = document.documentElement
    applyAppearance({ preferences: prefs() })
    for (let i = 0; i < 3; i++) await flushFrame()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(false)
    mq.setDark(true)
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(true)
    for (let i = 0; i < 3; i++) await flushFrame()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(false)
  })

  it('CSS : aucune transition, éléments et pseudo-éléments, tant que la classe est là', () => {
    expect(motion).toMatch(
      /html\.appearance-switching \*,\s*html\.appearance-switching \*::before,\s*html\.appearance-switching \*::after \{\s*transition: none !important;/
    )
  })
})

describe('fondu : CSS (fiche 311, 13)', () => {
  it('220 ms, l’image du fondu ne prend pas les clics, rien quand on réduit les animations', () => {
    expect(motion).toMatch(/::view-transition \{\s*pointer-events: none;/)
    expect(motion).toMatch(/::view-transition-new\(root\) \{\s*animation-duration: 220ms;/)
    expect(motion).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*::view-transition-old\(root\),\s*::view-transition-new\(root\) \{\s*animation: none;/
    )
  })
})
