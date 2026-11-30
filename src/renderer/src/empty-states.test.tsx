/**
 * États vides unifiés (fiche 311, 8) : Navigateur et Tâches du panneau ont un titre court et la
 * pastille ; Tâches planifiées (EmptyState) la même pastille ; tout en fondu, coupé quand on réduit
 * les animations.
 */
import { render, screen } from '@testing-library/react'
import { CalendarClock } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { t } from 'i18next'
import styles from './styles.css?raw'
import motion from './motion.css?raw'
import { animatedRule, rulesOf, stoppedWhenReduced } from './motion-test-utils'
import { EmptyState } from './components/common/EmptyState'
import { TasksTab } from './components/panel/SidePanel'

describe('états vides unifiés (fiche 311, 8)', () => {
  it('Tâches du panneau : titre court, puis la phrase d’avant ; pictogramme décoratif', () => {
    render(<TasksTab items={[]} />)
    const empty = screen.getByTestId('tasks-empty')
    expect(empty.querySelector('.side-panel-empty-title')?.textContent).toBe(
      t('sidePanel.noTasksTitle')
    )
    expect(empty.querySelector('p')?.textContent).toBe(t('sidePanel.noTasks'))
    expect(empty.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(empty.firstElementChild?.tagName.toLowerCase()).toBe('svg')
  })

  it('EmptyState garde son titre, sa phrase et son niveau', () => {
    render(<EmptyState level={3} icon={CalendarClock} accent title="Vide" text="Rien" testId="e" />)
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Vide')
    expect(screen.getByTestId('e').querySelector('.empty-state-icon.accent')).not.toBeNull()
  })

  it('même pastille pour le panneau et EmptyState : 18 px dans 40 px, teintée', () => {
    const tile = rulesOf(styles).find(
      (r) => r.selector === '.side-panel-empty > svg:first-child, .empty-state-icon'
    )
    expect(tile?.style.width).toBe('18px')
    expect(tile?.style.padding).toBe('11px')
    expect(tile?.style.background).toContain('color-mix')
  })

  it.each(['.side-panel-empty', '.empty-state'])(
    '%s : en fondu, coupé quand on réduit les animations',
    (selector) => {
      expect(animatedRule(motion, selector)).toContain('empty-in')
      expect(stoppedWhenReduced(motion, selector)).toBe(true)
    }
  )
})
