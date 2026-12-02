import { fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { onModelMenuRequest } from '../../model-menu-request'
import { TurnControlsContext, type TurnControls } from '../../turn-controls'
import { Transcript } from './Transcript'

/**
 * Bouton d'un avis de modèle (chasse de la 1.4, revue UI de la 314-fix) : il ouvre le sélecteur
 * de modèle de la saisie, dit « Choisir un modèle » quand aucun n'est en cours, et disparaît une
 * fois le modèle choisi (l'avis clos par « Modèle choisi : … »).
 */
const notice = (extra: Partial<Extract<TranscriptItem, { kind: 'notice' }>>): TranscriptItem => ({
  kind: 'notice',
  id: 4,
  level: 'warning',
  message: {
    key: 'agentHost.notice.modelNotOfferedNone',
    params: { wanted: 'Qwen3 32B', agent: 'Agent factice' }
  },
  action: 'choose-model',
  ...extra
})

function turn(modelChoice?: TurnControls['modelChoice']): TurnControls {
  return {
    busy: false,
    cancel: () => {},
    stalledAfterMs: 1,
    answerCostCap: () => {},
    answerTurnLimit: () => {},
    ...(modelChoice ? { modelChoice } : {})
  }
}

const view = (item: TranscriptItem, controls: TurnControls) =>
  render(
    <TurnControlsContext.Provider value={controls}>
      <Transcript items={[item]} onRespondPermission={vi.fn()} onRespondElicitation={vi.fn()} />
    </TurnControlsContext.Provider>
  )

let off: (() => void) | undefined
afterEach(() => off?.())

describe('bouton d’un avis de modèle', () => {
  it('ouvre le sélecteur de modèle de la saisie, pas une liste à lui', () => {
    const asked = vi.fn()
    off = onModelMenuRequest(asked)
    view(notice({}), turn({ toChoose: false }))
    fireEvent.click(screen.getByTestId('notice-choose-model'))
    expect(asked).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('model-menu-content')).toBeNull()
  })

  it('un modèle en cours : « Choisir un autre modèle »', () => {
    view(notice({}), turn({ toChoose: false }))
    expect(screen.getByTestId('notice-choose-model').textContent).toBe(
      i18next.t('transcript.notice.chooseModel')
    )
  })

  it('aucun modèle en cours (modèle à choisir) : « Choisir un modèle »', () => {
    view(notice({}), turn({ toChoose: true }))
    expect(screen.getByTestId('notice-choose-model').textContent).toBe(
      i18next.t('transcript.notice.chooseModelNone')
    )
  })

  it('modèle choisi : l’avis reste, sans bouton, clos par une ligne « Modèle choisi : … »', () => {
    const { action: _action, ...closed } = notice({
      resolved: { key: 'transcript.notice.modelChosen', params: { name: 'Qwen3 32B' } }
    }) as Extract<TranscriptItem, { kind: 'notice' }>
    view(closed, turn({ toChoose: false }))
    expect(screen.queryByTestId('notice-choose-model')).toBeNull()
    expect(screen.getByTestId('notice-resolved').textContent).toBe(
      i18next.t('transcript.notice.modelChosen', { name: 'Qwen3 32B' })
    )
  })

  it('sans agent pour le changer (fil relu, pas de contrôles) : le texte, sans bouton', () => {
    view(notice({}), turn())
    expect(screen.queryByTestId('notice-choose-model')).toBeNull()
  })
})
