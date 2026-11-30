/**
 * Zone de saisie posée sur des pixels entiers de l'écran (revue UI de la fiche 311).
 */
import { render } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import { pixelSnap, usePixelSnap } from './usePixelSnap'

describe('pixelSnap', () => {
  it('écran ×2 : 319,61 → 319,5 ; hauteur 88,25 complétée à 88,5', () => {
    expect(pixelSnap({ top: 319.61, height: 88.25 }, { dy: 0, pad: 0 }, 2)).toEqual({
      dy: -0.11,
      pad: 0.25
    })
  })

  it('écran ×1 : 319,61 → 320 ; hauteur 88,5 → 89', () => {
    expect(pixelSnap({ top: 319.61, height: 88.5 }, { dy: 0, pad: 0 }, 1)).toEqual({
      dy: 0.39,
      pad: 0.5
    })
  })

  it('déjà sur des pixels : rien', () => {
    expect(pixelSnap({ top: 320, height: 88 }, { dy: 0, pad: 0 }, 2)).toEqual({ dy: 0, pad: 0 })
  })

  it('appliqué de nouveau : stable (calculé sur la place sans correction)', () => {
    const first = pixelSnap({ top: 319.61, height: 88.5 }, { dy: 0, pad: 0 }, 1)
    const box = { top: 319.61 + first.dy, height: 88.5 + first.pad }
    expect(pixelSnap(box, first, 1)).toEqual(first)
  })

  it('rapport d’écran absent ou nul : traité comme ×1', () => {
    expect(pixelSnap({ top: 10.4, height: 20 }, { dy: 0, pad: 0 }, 0)).toEqual({ dy: -0.4, pad: 0 })
  })
})

describe('usePixelSnap', () => {
  it('pose `--snap-y` et `--snap-pad` sur la zone', () => {
    function Frame() {
      const ref = useRef<HTMLDivElement>(null)
      usePixelSnap(ref)
      return <div ref={ref} data-testid="frame" />
    }
    const original = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      return { top: 100.3, height: 40.5, left: 0, width: 10 } as DOMRect
    }
    try {
      const view = render(<Frame />)
      const el = view.getByTestId('frame')
      expect(el.style.getPropertyValue('--snap-y')).toMatch(/^-?\d+(\.\d+)?px$/)
      expect(el.style.getPropertyValue('--snap-pad')).toMatch(/^\d+(\.\d+)?px$/)
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original
    }
  })
})

describe('écran d’une autre densité, même taille (seconde revue UI)', () => {
  it('recalculé quand la densité change, et la requête réarmée sur la nouvelle', async () => {
    const queries: { media: string; listeners: Set<() => void> }[] = []
    const originalMatch = window.matchMedia
    const originalRaf = window.requestAnimationFrame
    window.matchMedia = ((media: string) => {
      const listeners = new Set<() => void>()
      queries.push({ media, listeners })
      return {
        media,
        matches: true,
        addEventListener: (_: string, l: () => void) => listeners.add(l),
        removeEventListener: (_: string, l: () => void) => listeners.delete(l)
      }
    }) as unknown as typeof window.matchMedia
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0)
      return 1
    }) as typeof window.requestAnimationFrame
    let dpr = 2
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => dpr })
    const original = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      return { top: 319.5, height: 88.5, left: 0, width: 10 } as DOMRect
    }
    try {
      function Frame() {
        const ref = useRef<HTMLDivElement>(null)
        usePixelSnap(ref)
        return <div ref={ref} data-testid="frame" />
      }
      const view = render(<Frame />)
      const el = view.getByTestId('frame')
      // ×2 : 319,5 et 88,5 tombent sur des pixels d'écran, rien à corriger.
      expect(el.style.getPropertyValue('--snap-y') || '0px').toBe('0px')
      expect(queries.at(-1)?.media).toBe('(resolution: 2dppx)')
      // La fenêtre passe sur un écran ×1 : la requête change, le calage est refait.
      dpr = 1
      queries.at(-1)?.listeners.forEach((l) => l())
      expect(el.style.getPropertyValue('--snap-y')).toBe('0.5px')
      expect(el.style.getPropertyValue('--snap-pad')).toBe('0.5px')
      expect(queries.at(-1)?.media).toBe('(resolution: 1dppx)')
      expect(queries.at(-2)?.listeners.size).toBe(0)
      view.unmount()
      expect(queries.at(-1)?.listeners.size).toBe(0)
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original
      window.matchMedia = originalMatch
      window.requestAnimationFrame = originalRaf
      delete (window as { devicePixelRatio?: number }).devicePixelRatio
    }
  })
})

describe('CSS', () => {
  it('décalage par `translate` (rien ne bouge dans la mise en page), complément en marge du bas', () => {
    const flat = styles.replace(/\s+/g, ' ')
    const at = flat.indexOf(' .composer {')
    const block = flat.slice(at, flat.indexOf('}', at))
    expect(block).toContain('translate: 0 var(--snap-y, 0px);')
    expect(block).toContain('padding: 12px 10px calc(8px + var(--snap-pad, 0px)) 16px;')
  })
})
