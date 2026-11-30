/**
 * La coche du plan se trace (fiche 311, 7) : seulement au passage à « faite » vu à l'écran.
 */
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PlanEntry } from '../../../../shared/acp-sdk.mts'
import motion from '../../motion.css?raw'
import { animatedRule, keyframes, stoppedWhenReduced } from '../../motion-test-utils'
import { PlanList } from './PlanList'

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
    expect(keyframes(motion, 'plan-tick')).toContain('stroke-dashoffset: 9')
  })

  it.each(['.plan-list li', '.plan-progress-bar > div'])(
    '%s : transition coupée quand on réduit les animations',
    (selector) => expect(stoppedWhenReduced(motion, selector, 'transition')).toBe(true)
  )
})
