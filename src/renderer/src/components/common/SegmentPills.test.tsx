/**
 * Pastille qui glisse sous le choix des sélecteurs segmentés (fiche 311, 11).
 */
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import styles from '../../styles.css?raw'
import motion from '../../motion.css?raw'
import { rulesOf, stoppedWhenReduced } from '../../motion-test-utils'
import { placePill, SegmentPills, touchedSegments } from './SegmentPills'

/** jsdom ne fait pas de mise en page : boîtes affichées posées à la main (`scale` : transformée). */
function layout(button: HTMLElement, left: number, width: number, top = 2, height = 22, scale = 1) {
  button.getBoundingClientRect = () =>
    ({
      left: left * scale,
      top: top * scale,
      width: width * scale,
      height: height * scale
    }) as DOMRect
}

function segmented(active = 0, scale = 1) {
  const seg = document.createElement('div')
  seg.className = 'segmented'
  seg.style.width = '200px'
  seg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 200 * scale, height: 26 * scale }) as DOMRect
  ;['Semaine', 'Mois', 'Année'].forEach((label, i) => {
    const b = document.createElement('button')
    b.textContent = label
    if (i === active) b.className = 'active'
    layout(b, 2 + i * 60, 58, 2, 22, scale)
    seg.append(b)
  })
  document.body.append(seg)
  return seg
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('placePill (fiche 311, 11)', () => {
  it('pose la place et la taille du choix actif ; première pose sans glissement', () => {
    const seg = segmented(1)
    const frames: (() => void)[] = []
    placePill(seg, (cb) => frames.push(cb))
    expect(seg.style.getPropertyValue('--seg-x')).toBe('62px')
    expect(seg.style.getPropertyValue('--seg-w')).toBe('58px')
    expect(seg.style.getPropertyValue('--seg-y')).toBe('2px')
    expect(seg.style.getPropertyValue('--seg-h')).toBe('22px')
    expect(seg.dataset['pill']).toBe('placed')
    frames.forEach((f) => f())
    expect(seg.dataset['pill']).toBe('ready')
  })

  it('le choix change : la pastille suit, l’état « ready » reste (elle glisse)', () => {
    const seg = segmented(0)
    placePill(seg, (cb) => cb())
    seg.children[0]?.classList.remove('active')
    seg.children[2]?.classList.add('active')
    placePill(seg, (cb) => cb())
    expect(seg.style.getPropertyValue('--seg-x')).toBe('122px')
    expect(seg.dataset['pill']).toBe('ready')
  })

  it('sans choix actif, ou caché : pas de pastille (le bouton garde son fond)', () => {
    const seg = segmented(0)
    placePill(seg, (cb) => cb())
    seg.children[0]?.classList.remove('active')
    placePill(seg, (cb) => cb())
    expect(seg.dataset['pill']).toBeUndefined()
    const hidden = segmented(1)
    layout(hidden.children[1] as HTMLElement, 0, 0)
    placePill(hidden, (cb) => cb())
    expect(hidden.dataset['pill']).toBeUndefined()
  })

  it('choix sur une autre ligne (sélecteur qui passe à la ligne) : la hauteur suit', () => {
    const seg = segmented(2)
    layout(seg.children[2] as HTMLElement, 2, 58, 28)
    placePill(seg, (cb) => cb())
    expect(seg.style.getPropertyValue('--seg-y')).toBe('28px')
  })
})

describe('pastille au sous-pixel (revue UI de la fiche 311)', () => {
  it('tailles fractionnaires gardées (68,94 × 20,5), pas arrondies au pixel', () => {
    const seg = segmented(0)
    layout(seg.children[0] as HTMLElement, 2, 68.94, 2, 20.5)
    placePill(seg, (cb) => cb())
    expect(seg.style.getPropertyValue('--seg-w')).toBe('68.94px')
    expect(seg.style.getPropertyValue('--seg-h')).toBe('20.5px')
    expect(seg.style.getPropertyValue('--seg-y')).toBe('2px')
  })

  it('sélecteur dans une fenêtre qui s’ouvre (échelle 0,98) : mesures de mise en page', () => {
    const seg = segmented(1, 0.98)
    placePill(seg, (cb) => cb())
    expect(seg.style.getPropertyValue('--seg-x')).toBe('62px')
    expect(seg.style.getPropertyValue('--seg-w')).toBe('58px')
  })

  it('rayon concentrique : celui du sélecteur moins sa marge intérieure (2 px)', () => {
    const flat = styles.replace(/\s+/g, ' ')
    const at = flat.indexOf(' .segmented[data-pill]::before {')
    expect(flat.slice(at, flat.indexOf('}', at))).toContain(
      'border-radius: calc(var(--radius-sm) - 2px);'
    )
    expect(flat).toMatch(
      / \.segmented \{ display: inline-flex; padding: 2px; border-radius: var\(--radius-sm\);/
    )
  })
})

describe('touchedSegments', () => {
  it('seulement les sélecteurs concernés : classe changée dedans, sélecteur ajouté', () => {
    const seg = segmented(0)
    const other = document.createElement('p')
    document.body.append(other)
    const added = document.createElement('section')
    const inner = document.createElement('div')
    inner.className = 'segmented'
    added.append(inner)
    const records = [
      { type: 'attributes', target: seg.children[1], addedNodes: [] },
      { type: 'attributes', target: other, addedNodes: [] },
      { type: 'childList', target: document.body, addedNodes: [added] },
      { type: 'childList', target: document.body, addedNodes: [document.createTextNode('x')] }
    ] as unknown as MutationRecord[]
    expect([...touchedSegments(records)]).toEqual([seg, inner])
  })
})

describe('SegmentPills monté une fois', () => {
  it('place les sélecteurs présents, puis suit un changement de choix ; rien après démontage', async () => {
    const seg = segmented(0)
    const view = render(<SegmentPills />)
    await act(() => new Promise((r) => requestAnimationFrame(() => r(undefined))))
    expect(seg.style.getPropertyValue('--seg-x')).toBe('2px')
    seg.children[0]?.classList.remove('active')
    seg.children[1]?.classList.add('active')
    await act(async () => {
      await Promise.resolve()
      await new Promise((r) => requestAnimationFrame(() => r(undefined)))
    })
    expect(seg.style.getPropertyValue('--seg-x')).toBe('62px')
    view.unmount()
    seg.children[1]?.classList.remove('active')
    seg.children[2]?.classList.add('active')
    await act(async () => {
      await Promise.resolve()
      await new Promise((r) => requestAnimationFrame(() => r(undefined)))
    })
    expect(seg.style.getPropertyValue('--seg-x')).toBe('62px')
  })
})

describe('CSS (fiche 311, 11)', () => {
  const rules = rulesOf(styles)
  it('la pastille est derrière les boutons et ne prend jamais le pointeur', () => {
    const pill = rules.find((r) => r.selector === '.segmented[data-pill]::before')?.style
    expect(pill?.zIndex).toBe('-1')
    expect(pill?.pointerEvents).toBe('none')
  })

  it('seule la pastille posée glisse ; le bouton actif perd alors son fond', () => {
    expect(
      rules.find(
        (r) =>
          r.selector === ".segmented[data-pill='ready']::before" ||
          r.selector === '.segmented[data-pill="ready"]::before'
      )
    ).toBeDefined()
    expect(styles).toMatch(
      /\n\.segmented\[data-pill\] button\.active \{\s*background: transparent;\s*box-shadow: none;/
    )
  })

  it('sans pastille, le style d’avant du bouton actif est intact', () => {
    const before = rules.find((r) => r.selector === '.segmented button.active')?.style
    expect(before?.background).toBe('var(--surface)')
  })

  it.each([".segmented[data-pill='ready']::before", '.switch span::after', '.switch span'])(
    '%s : rien ne glisse quand on réduit les animations',
    (selector) => expect(stoppedWhenReduced(motion, selector, 'transition')).toBe(true)
  )
})
