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

describe('CSS', () => {
  it('décalage par `translate` (rien ne bouge dans la mise en page), complément en marge du bas', () => {
    const flat = styles.replace(/\s+/g, ' ')
    const at = flat.indexOf(' .composer {')
    const block = flat.slice(at, flat.indexOf('}', at))
    expect(block).toContain('translate: 0 var(--snap-y, 0px);')
    expect(block).toContain('padding: 12px 10px calc(8px + var(--snap-pad, 0px)) 16px;')
  })
})
