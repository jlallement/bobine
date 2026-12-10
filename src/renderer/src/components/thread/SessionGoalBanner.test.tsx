import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { t } from 'i18next'
import type { SessionGoal } from '@shared/agent'
import { SessionGoalBanner } from './SessionGoalBanner'

const objective = 'Corriger les trois essais d’import CSV qui échouent sous Windows'
const active: SessionGoal = { objective, status: 'active', rounds: 3, maxRounds: 50 }
const status = () => screen.getByTestId('session-goal-status').textContent

describe('bandeau d’objectif de session (fiche 351)', () => {
  it('en cours : icône et mot, objectif, tour n/max ; région nommée, rien annoncé au montage', () => {
    render(<SessionGoalBanner goal={active} />)
    const region = screen.getByRole('region', { name: t('sessionGoal.region') })
    expect(region.dataset['status']).toBe('active')
    expect(region.textContent).toContain(t('sessionGoal.active'))
    expect(screen.getByTestId('session-goal-text').textContent).toBe(objective)
    expect(region.textContent).toContain(t('sessionGoal.turn', { n: 3, max: 50 }))
    expect(status()).toBe('')
  })

  it('pas de tour au tour zéro, ni sans objectif suivi ; atteint ou effacé : pas de bandeau', () => {
    const { rerender } = render(
      <SessionGoalBanner goal={{ objective, status: 'active', rounds: 0 }} />
    )
    expect(screen.getByTestId('session-goal').textContent).not.toContain(
      t('sessionGoal.turn', { n: 0, max: 50 })
    )
    rerender(<SessionGoalBanner goal={{ objective, status: 'achieved' }} />)
    expect(screen.queryByTestId('session-goal')).toBeNull()
    rerender(<SessionGoalBanner goal={undefined} />)
    expect(screen.queryByTestId('session-goal')).toBeNull()
  })

  it('« Détails » déplie (aria-expanded, aria-controls) : objectif entier, tours, ligne masquée', () => {
    render(<SessionGoalBanner goal={active} />)
    const button = screen.getByRole('button', { name: t('sessionGoal.details') })
    const detail = screen.getByTestId('session-goal-detail')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-controls')).toBe(detail.id)
    expect(detail.hidden).toBe(true)
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toContain(t('sessionGoal.hideDetails'))
    expect(detail.hidden).toBe(false)
    expect(detail.textContent).toContain(objective)
    expect(detail.textContent).toContain(t('sessionGoal.turnsValue', { n: 3, max: 50 }))
    expect(screen.getByTestId('session-goal-text').getAttribute('aria-hidden')).toBe('true')
  })

  it('en pause : icône et mot, la raison de l’agent (en anglais) à la place de l’objectif', () => {
    render(
      <SessionGoalBanner goal={{ objective, status: 'paused', reason: 'Paused by the user' }} />
    )
    const region = screen.getByTestId('session-goal')
    expect(region.dataset['status']).toBe('paused')
    expect(region.textContent).toContain(t('sessionGoal.paused'))
    const text = screen.getByTestId('session-goal-text')
    expect(text.textContent).toBe('Paused by the user')
    expect(text.querySelector('[lang="en"]')).not.toBeNull()
    expect(text.title).toBe(t('sessionGoal.objectiveTip', { objective }))
  })

  it('annonce les changements d’état, jamais un tour de plus', () => {
    const { rerender } = render(<SessionGoalBanner goal={undefined} />)
    rerender(<SessionGoalBanner goal={{ ...active, rounds: 0 }} />)
    expect(status()).toBe(t('sessionGoal.announceActive'))
    rerender(
      <SessionGoalBanner goal={{ ...active, status: 'paused', reason: 'Paused by the user' }} />
    )
    expect(status()).toBe(t('sessionGoal.announcePaused', { reason: 'Paused by the user' }))
    rerender(<SessionGoalBanner goal={{ ...active, rounds: 4 }} />)
    expect(status()).toBe(t('sessionGoal.announceActive'))
    rerender(<SessionGoalBanner goal={{ objective, status: 'achieved' }} />)
    expect(status()).toBe(t('sessionGoal.announceAchieved'))
    rerender(<SessionGoalBanner goal={{ objective, status: 'cleared' }} />)
    expect(status()).toBe(t('sessionGoal.announceCleared'))
  })

  it('un tour de plus ne réannonce pas', () => {
    const { rerender } = render(<SessionGoalBanner goal={undefined} />)
    rerender(<SessionGoalBanner goal={active} />)
    const first = status()
    rerender(<SessionGoalBanner goal={{ ...active, rounds: 4 }} />)
    expect(status()).toBe(first)
    expect(screen.getByTestId('session-goal').textContent).toContain(
      t('sessionGoal.turn', { n: 4, max: 50 })
    )
  })
})
