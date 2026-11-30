/**
 * La coche du plan se trace (fiche 311, 7) : seulement au passage à « faite » vu à l'écran.
 */
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PlanEntry } from '../../../../shared/acp-sdk.mts'
import motion from '../../motion.css?raw'
import { animatedRule, keyframes, stoppedWhenReduced } from '../../motion-test-utils'
import { PLAN_TICK, PlanList } from './PlanList'

const plan = (...statuses: PlanEntry['status'][]): PlanEntry[] =>
  statuses.map((status, i) => ({ content: `tâche ${i + 1}`, status, priority: 'medium' }))

const marks = (container: HTMLElement) =>
  [...container.querySelectorAll('li')].map((li) => li.classList.contains('just-done'))

describe('PlanList : coche qui se trace (fiche 311, 7)', () => {
  it('liste montée déjà faite (conversation rouverte) : rien ne bouge', () => {
    const { container } = render(<PlanList entries={plan('completed', 'completed')} />)
    expect(marks(container)).toEqual([false, false])
  })

  it('en cours puis faite : sa coche se trace ; les autres non', () => {
    const { container, rerender } = render(
      <PlanList entries={plan('completed', 'in_progress', 'pending')} live />
    )
    rerender(<PlanList entries={plan('completed', 'completed', 'in_progress')} live />)
    expect(marks(container)).toEqual([false, true, false])
    // Rendu suivant sans changement : la marque reste (l'animation ne rejoue pas).
    rerender(<PlanList entries={plan('completed', 'completed', 'in_progress')} live />)
    expect(marks(container)).toEqual([false, true, false])
  })

  it('à faire directement faite, et deux d’un coup', () => {
    const { container, rerender } = render(<PlanList entries={plan('pending', 'pending')} />)
    rerender(<PlanList entries={plan('completed', 'completed')} />)
    expect(marks(container)).toEqual([true, true])
  })

  it('revenue à faire : la marque part ; refaite : elle revient', () => {
    const { container, rerender } = render(<PlanList entries={plan('pending')} />)
    rerender(<PlanList entries={plan('completed')} />)
    rerender(<PlanList entries={plan('in_progress')} />)
    expect(marks(container)).toEqual([false])
    rerender(<PlanList entries={plan('completed')} />)
    expect(marks(container)).toEqual([true])
  })

  it('tâche ajoutée déjà faite, liste raccourcie : pas de marque inventée', () => {
    const { container, rerender } = render(<PlanList entries={plan('pending')} />)
    rerender(<PlanList entries={plan('pending', 'completed')} />)
    expect(marks(container)).toEqual([false, false])
    rerender(<PlanList entries={plan('completed')} />)
    expect(marks(container)).toEqual([true])
    rerender(<PlanList entries={[]} />)
    expect(container.querySelectorAll('li')).toHaveLength(0)
  })

  it('statut et tâche en cours inchangés pour les lecteurs d’écran', () => {
    const { container, rerender } = render(<PlanList entries={plan('in_progress')} />)
    rerender(<PlanList entries={plan('completed')} />)
    const li = container.querySelector('li')
    expect(li?.classList.contains('completed')).toBe(true)
    expect(li?.getAttribute('aria-current')).toBeNull()
  })
})

describe('coche du plan : CSS (fiche 311, 7)', () => {
  it('la coche se trace, une fois, arrêtée quand on réduit les animations', () => {
    const selector = '.plan-list li.just-done svg path'
    expect(animatedRule(motion, selector)).toContain('plan-tick')
    expect(stoppedWhenReduced(motion, selector)).toBe(true)
    expect(keyframes(motion, 'plan-tick')).toContain('stroke-dashoffset: 1')
  })

  it.each(['.plan-list li', '.plan-progress-bar > div'])(
    '%s : transition coupée quand on réduit les animations',
    (selector) => expect(stoppedWhenReduced(motion, selector, 'transition')).toBe(true)
  )
})

/** Longueur géométrique d'un tracé fait de `M` puis de segments (`l` relatif, `L` absolu). */
function polylineLength(d: string): number {
  const tokens = d.match(/[MLl]|-?\d*\.?\d+/g) ?? []
  let x = 0
  let y = 0
  let length = 0
  let command = 'M'
  for (let i = 0; i < tokens.length;) {
    const token = tokens[i] ?? ''
    if (/[MLl]/.test(token)) {
      command = token
      i += 1
      continue
    }
    const a = Number(tokens[i])
    const b = Number(tokens[i + 1])
    i += 2
    const [nx, ny] = command === 'l' ? [x + a, y + b] : [a, b]
    if (command !== 'M') length += Math.hypot(nx - x, ny - y)
    ;[x, y] = [nx, ny]
    if (command === 'M') command = 'L'
  }
  return length
}

describe('coche entière (revue UI de la fiche 311)', () => {
  it('le pointillé couvre toute la coche : longueur ramenée à 1, et 1 ≤ stroke-dasharray', () => {
    const { container } = render(<PlanList entries={plan('completed')} />)
    const tick = container.querySelector('li svg path')
    expect(tick?.getAttribute('d')).toBe(PLAN_TICK)
    const unit = Number(tick?.getAttribute('pathLength'))
    expect(unit).toBe(1)
    const dash = Number(
      /\.plan-list li\.just-done svg path \{\s*stroke-dasharray: ([\d.]+);/.exec(motion)?.[1]
    )
    expect(dash).toBeGreaterThanOrEqual(unit)
    expect(keyframes(motion, 'plan-tick')).toContain(`stroke-dashoffset: ${dash}`)
  })

  it('sans `pathLength`, le pointillé de 9 ne couvrait pas la coche (11,3) : la preuve', () => {
    expect(
      polylineLength('m16 9-5.5 5.5L8 12'.replace('m16 9-5.5 5.5', 'M16 9l-5.5 5.5'))
    ).toBeGreaterThan(9)
    expect(polylineLength(PLAN_TICK)).toBeCloseTo(11.31, 1)
  })

  it('la coche se trace de gauche à droite (le tracé part du point le plus à gauche)', () => {
    const xs = (PLAN_TICK.match(/-?\d*\.?\d+/g) ?? []).map(Number).filter((_, i) => i % 2 === 0)
    expect(xs[0]).toBe(Math.min(...xs))
  })
})
