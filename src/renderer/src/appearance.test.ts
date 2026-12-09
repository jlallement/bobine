import { afterEach, describe, expect, it, vi } from 'vitest'

/** Familles d'une pile CSS, sans guillemets. */
const families = (css: string) => css.split(',').map((f) => f.trim().replace(/^"|"$/g, ''))

/**
 * `document.fonts` donné par l'essai : jsdom n'en a pas. Posé sur le `document` de l'essai, pas à
 * la place du `document` (non reconfigurable dans le pool `vmThreads`, fiche 322), et retiré après.
 */
const stubFonts = (fonts: { load: (font: string, text: string) => Promise<unknown> }) =>
  Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })

describe('police du terminal (fiche 201)', () => {
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(document, 'fonts')
    vi.resetModules()
  })

  it('Nerd Font livrée juste avant monospace, après les polices de lettres', async () => {
    const { terminalFontCss, TERMINAL_SYMBOLS_FAMILY } = await import('./appearance')
    const list = families(terminalFontCss(undefined))
    expect(list.at(-1)).toBe('monospace')
    expect(list.at(-2)).toBe(TERMINAL_SYMBOLS_FAMILY)
    expect(list.indexOf('Menlo')).toBeLessThan(list.indexOf(TERMINAL_SYMBOLS_FAMILY))
    expect(list.indexOf('SF Mono')).toBeLessThan(list.indexOf(TERMINAL_SYMBOLS_FAMILY))
    expect(list.filter((f) => f === TERMINAL_SYMBOLS_FAMILY)).toHaveLength(1)
  })

  it('la police choisie reste la première', async () => {
    const { terminalFontCss, TERMINAL_SYMBOLS_FAMILY } = await import('./appearance')
    const list = families(terminalFontCss('Fira Code'))
    expect(list[0]).toBe('Fira Code')
    expect(list).toContain(TERMINAL_SYMBOLS_FAMILY)
  })

  it('charge la police des icônes une seule fois, avec une icône', async () => {
    const load = vi.fn(() => Promise.resolve([]))
    stubFonts({ load })
    const { loadTerminalSymbols, terminalSymbolsSettled } = await import('./appearance')
    expect(terminalSymbolsSettled()).toBe(false)
    await Promise.all([loadTerminalSymbols(), loadTerminalSymbols()])
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith('12px "Bobine Nerd Font"', '')
    expect(terminalSymbolsSettled()).toBe(true)
  })

  it('police illisible : ne rejette pas, le terminal s’ouvre quand même', async () => {
    stubFonts({ load: () => Promise.reject(new Error('corrompue')) })
    const { loadTerminalSymbols, terminalSymbolsSettled } = await import('./appearance')
    await expect(loadTerminalSymbols()).resolves.toBeUndefined()
    expect(terminalSymbolsSettled()).toBe(true)
  })

  it('chargement qui traîne : rend la main au bout du délai', async () => {
    vi.useFakeTimers()
    stubFonts({ load: () => new Promise(() => undefined) })
    const { loadTerminalSymbols, terminalSymbolsSettled } = await import('./appearance')
    const done = loadTerminalSymbols(100)
    await vi.advanceTimersByTimeAsync(100)
    await expect(done).resolves.toBeUndefined()
    expect(terminalSymbolsSettled()).toBe(true)
  })
})

describe('polices livrées hors macOS (fiche 145)', () => {
  it('polices du système proposées en plus : sans serif et chasse fixe', async () => {
    const { codeFontCss, conversationFontCss, SYSTEM_MONO, SYSTEM_SANS } =
      await import('./appearance')
    expect(conversationFontCss('sans')).toBe('var(--font-ui)')
    expect(conversationFontCss(SYSTEM_SANS)).toBe('var(--font-system-ui)')
    expect(codeFontCss('system')).toBe('var(--font-mono)')
    expect(codeFontCss(SYSTEM_MONO)).toBe('var(--font-system-mono)')
    expect(codeFontCss('Fira Code')).toBe("'Fira Code', var(--font-mono)")
  })
})

/**
 * Apparence posée sur la page (fiches 027, 136, 145) : remplace les vérifications de composant
 * des e2e `settings` (n° 12, 13, 14), `polices` (n° 3, 6, 7) et `fun` (n° 2). Les couleurs que
 * le CSS donne à chaque `data-palette` et le style calculé restent aux captures.
 */
describe('apparence appliquée à la page (fiches 027, 136, 145)', () => {
  const html = document.documentElement
  const dark = (on: boolean) =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: on, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    )
  const apply = async (change: Partial<import('@shared/preferences').Preferences>) => {
    const { DEFAULT_PREFERENCES } = await import('@shared/preferences')
    const { applyAppearance } = await import('./appearance')
    applyAppearance({ preferences: { ...DEFAULT_PREFERENCES, ...change } })
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
    html.removeAttribute('style')
    delete html.dataset['palette']
    delete html.dataset['accent']
  })

  it('Nuit noire en sombre : `data-palette` posé ; l’accent retiré « Comme le Mac » devient l’orange', async () => {
    dark(true)
    await apply({ theme: 'dark', darkTheme: 'black', accent: 'system' as never })
    expect(html.dataset['palette']).toBe('black')
    expect(html.dataset['accent']).toBe('orange')
  })

  it('Aurore en clair, Fjord en clair : la palette suit le thème du mode affiché', async () => {
    dark(false)
    await apply({ theme: 'light', lightTheme: 'aurora' })
    expect(html.dataset['palette']).toBe('aurora')
    await apply({ theme: 'light', lightTheme: 'fjord' })
    expect(html.dataset['palette']).toBe('fjord')
    await apply({ theme: 'light', lightTheme: 'light' })
    expect(html.dataset['palette']).toBe('')
  })

  it('police et taille du fil : Serif en 14 px', async () => {
    dark(false)
    await apply({ conversationFont: 'serif', conversationFontSize: 14 })
    expect(html.style.getPropertyValue('--conv-font')).toBe('var(--font-serif)')
    expect(html.style.getPropertyValue('--conv-size')).toBe('14px')
  })

  it('ligatures du code : coupées par défaut, activées sur demande', async () => {
    dark(false)
    await apply({})
    expect(html.style.getPropertyValue('--code-ligatures')).toBe('none')
    await apply({ codeLigatures: true })
    expect(html.style.getPropertyValue('--code-ligatures')).toBe('normal')
  })

  it('Aurore nuit gardée après le réglage des ligatures (sombre)', async () => {
    dark(true)
    await apply({ theme: 'dark', darkTheme: 'auroraNight' })
    expect(html.dataset['palette']).toBe('auroraNight')
    await apply({ theme: 'dark', darkTheme: 'auroraNight', codeLigatures: true })
    expect(html.dataset['palette']).toBe('auroraNight')
    expect(html.style.getPropertyValue('--code-ligatures')).toBe('normal')
  })
})

// Fiche 347 : les réglages changent à chaque tour (modèle retenu, envois) ; l'apparence n'est
// reposée que si elle change, sans quoi la classe posée sur `html` restyle tout le document.
describe('apparence inchangée (fiche 347)', () => {
  afterEach(() => {
    vi.resetModules()
    document.documentElement.removeAttribute('style')
    document.documentElement.classList.remove('appearance-switching')
  })

  it('un réglage sans rapport ne repose rien ; un vrai changement, si', async () => {
    const { applyAppearance, SWITCHING_CLASS } = await import('./appearance')
    const { DEFAULT_PREFERENCES } = await import('@shared/preferences')
    const html = document.documentElement
    applyAppearance({ preferences: { ...DEFAULT_PREFERENCES } })
    html.classList.remove(SWITCHING_CLASS)
    const set = vi.spyOn(html.style, 'setProperty')
    const add = vi.spyOn(html.classList, 'add')
    applyAppearance({
      preferences: { ...DEFAULT_PREFERENCES, dockBounce: !DEFAULT_PREFERENCES.dockBounce }
    })
    expect(set).not.toHaveBeenCalled()
    expect(add).not.toHaveBeenCalled()
    expect(html.classList.contains(SWITCHING_CLASS)).toBe(false)
    applyAppearance({ preferences: { ...DEFAULT_PREFERENCES, codeFontSize: 15 } })
    expect(html.style.getPropertyValue('--code-size')).toBe('15px')
    expect(add).toHaveBeenCalledWith(SWITCHING_CLASS)
  })

  it('le mode présentation repose la taille du texte, même réglages', async () => {
    const { applyAppearance, setPresenting } = await import('./appearance')
    const { DEFAULT_PREFERENCES } = await import('@shared/preferences')
    applyAppearance({ preferences: { ...DEFAULT_PREFERENCES, conversationFontSize: 15 } })
    setPresenting(true)
    expect(document.documentElement.style.getPropertyValue('--conv-size')).not.toBe('15px')
    setPresenting(false)
    expect(document.documentElement.style.getPropertyValue('--conv-size')).toBe('15px')
  })
})

// Remplace `e2e/suites/touches.mjs` n° 5 : la largeur du fil choisie devient `--column-width`.
describe('largeur du fil (fiche 027)', () => {
  it('étroite, normale, large : 640, 740, 960 px', async () => {
    const { applyAppearance } = await import('./appearance')
    const { DEFAULT_PREFERENCES } = await import('@shared/preferences')
    const width = () => document.documentElement.style.getPropertyValue('--column-width')
    for (const [threadWidth, px] of [
      ['wide', '960px'],
      ['narrow', '640px'],
      ['normal', '740px']
    ] as const) {
      applyAppearance({ preferences: { ...DEFAULT_PREFERENCES, threadWidth } })
      expect(width()).toBe(px)
    }
  })
})
