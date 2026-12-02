import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { TurnControlsContext, type TurnControls } from '../../turn-controls'
import { Transcript } from './Transcript'
import styles from '../../styles.css?raw'

const noop = () => {}
const error = (id: number): TranscriptItem => ({
  kind: 'notice',
  id,
  level: 'error',
  message: { key: 'transcript.notice.error', params: { message: 'Internal error: boum' } },
  action: 'retry-last'
})

function show(items: TranscriptItem[], busy = false, model?: TurnControls['model']) {
  const retryLast = vi.fn()
  const controls: TurnControls = {
    busy,
    cancel: noop,
    stalledAfterMs: 1,
    answerCostCap: noop,
    answerTurnLimit: noop,
    retryLast,
    ...(model ? { model } : {})
  }
  render(
    <TurnControlsContext.Provider value={controls}>
      <Transcript items={items} onRespondPermission={noop} onRespondElicitation={noop} />
    </TurnControlsContext.Provider>,
    { wrapper: Tooltip.Provider }
  )
  return retryLast
}

/** Erreur de l'agent (chasse 1.4, n° 12) : expliquée, avec « Réessayer ». */
describe('erreur de l’agent dans le fil', () => {
  it('« Réessayer » renvoie le dernier message tel quel', () => {
    const retryLast = show([{ kind: 'user', id: 1, text: 'Lis le README' }, error(2)])
    fireEvent.click(screen.getByTestId('notice-retry'))
    expect(retryLast).toHaveBeenCalledWith('Lis le README')
  })

  it('une erreur d’un tour d’avant : pas de bouton', () => {
    show([{ kind: 'user', id: 1, text: 'A' }, error(2), { kind: 'user', id: 3, text: 'B' }])
    expect(screen.queryByTestId('notice-retry')).toBeNull()
  })

  it('pendant une réponse : pas de bouton', () => {
    show([{ kind: 'user', id: 1, text: 'A' }, error(2)], true)
    expect(screen.queryByTestId('notice-retry')).toBeNull()
  })

  it('message avec pièce jointe : pas de bouton (elle ne se renvoie pas d’ici)', () => {
    const attachments = [{ kind: 'file' as const, name: 'a.png', path: '/a.png' }]
    show([{ kind: 'user', id: 1, text: 'A', attachments } as TranscriptItem, error(2)])
    expect(screen.queryByTestId('notice-retry')).toBeNull()
  })
})

describe('budget ou quota épuisé (chasse 1.4, revue UI)', () => {
  it('« Choisir un autre modèle » et « Réessayer », comme les cartes de modèle', () => {
    const quota: TranscriptItem = {
      kind: 'notice',
      id: 2,
      level: 'error',
      message: { key: 'transcript.notice.errorQuota', params: { message: 'Budget Exceeded' } },
      action: 'model-retry'
    }
    const control = {
      id: 'model',
      name: 'Modèle',
      category: 'model',
      type: 'select',
      currentValue: 'a',
      options: [
        { value: 'a', name: 'A' },
        { value: 'b', name: 'B' }
      ]
    } as unknown as NonNullable<TurnControls['model']>['control']
    const retry = show([{ kind: 'user', id: 1, text: 'Résume' }, quota], false, {
      control,
      pick: vi.fn()
    })
    expect(screen.getByTestId('notice-choose-model')).toBeTruthy()
    fireEvent.click(screen.getByTestId('notice-retry'))
    expect(retry).toHaveBeenCalledWith('Résume')
    // Faute de place, les actions passent sous le texte (capture 640 px de la revue).
    expect(screen.getByTestId('notice-retry').closest('.notice-actions')).toBeTruthy()
    expect(styles).toMatch(/\.notice:has\(\.notice-action\) > \.notice-text \{\s*flex: 1 1 280px;/)
  })

  // Anneau de focus arrondi comme le reste de l'app (revue UI v2) : le lien-bouton, sans fond,
  // garde l'anneau commun (`--focus-ring`) aux coins de `--radius-sm`.
  it('« Réessayer » a l’anneau de focus arrondi des autres boutons', () => {
    expect(styles).toMatch(/\.link-button \{[^}]*border-radius: var\(--radius-sm\);/)
    expect(styles).toMatch(/:focus-visible \{\s*outline: 2px solid var\(--focus-ring\);/)
  })
})
