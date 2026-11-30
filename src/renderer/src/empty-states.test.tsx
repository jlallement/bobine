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

describe('états vides : même place et pas de mot seul (revue UI de la fiche 311)', () => {
  const flat = styles.replace(/\s+/g, ' ')
  const block = (selector: string) => {
    const at = flat.indexOf(` ${selector} {`)
    return at < 0 ? '' : flat.slice(at, flat.indexOf('}', at))
  }

  it('navigateur : posé par rapport au corps du panneau, à la place des onglets à marge', () => {
    // Onglet à marge (Tâches) : 16 px de marge du corps, puis --empty-top.
    expect(block('.side-panel-body')).toContain('padding: 16px;')
    expect(block('.side-panel-empty')).toContain('margin-top: var(--empty-top);')
    // Navigateur : la barre d'adresse ne décale plus rien.
    const browser = block('.browser-page > .side-panel-empty')
    expect(browser).toContain('position: absolute;')
    expect(browser).toContain('top: calc(16px + var(--empty-top));')
    expect(block('.side-panel-body.flush')).toContain('position: relative;')
    expect(block('.browser-page:has(> .side-panel-empty)')).toContain('position: static;')
  })

  it.each(['.side-panel-empty p', '.empty-state-text'])('%s : texte équilibré', (selector) => {
    expect(block(selector)).toContain('text-wrap: balance;')
  })

  it('aides des réglages : pas de mot seul en dernière ligne', () => {
    expect(block('.settings-row-hint')).toContain('text-wrap: pretty;')
  })
})
