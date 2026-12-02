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
    view(notice({}), turn({ toChoose: false, ready: true, busy: false }))
    fireEvent.click(screen.getByTestId('notice-choose-model'))
    expect(asked).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('model-menu-content')).toBeNull()
  })

  it('un modèle en cours : « Choisir un autre modèle »', () => {
    view(notice({}), turn({ toChoose: false, ready: true, busy: false }))
    expect(screen.getByTestId('notice-choose-model').textContent).toBe(
      i18next.t('transcript.notice.chooseModel')
    )
  })

  it('aucun modèle en cours (modèle à choisir) : « Choisir un modèle »', () => {
    view(notice({}), turn({ toChoose: true, ready: true, busy: false }))
    expect(screen.getByTestId('notice-choose-model').textContent).toBe(
      i18next.t('transcript.notice.chooseModelNone')
    )
  })

  it('modèle choisi : une trace neutre, seulement la phrase au passé (revue UI v2)', () => {
    const resolved = {
      key: 'transcript.notice.closed.notOffered',
      params: { wanted: 'Qwen3 32B', name: 'Factice précis' }
    } as const
    const { action: _action, ...closed } = notice({ resolved }) as Extract<
      TranscriptItem,
      { kind: 'notice' }
    >
    view(closed, turn({ toChoose: false, ready: true, busy: false }))
    expect(screen.queryByTestId('notice-choose-model')).toBeNull()
    const trace = screen.getByTestId('notice-closed')
    expect(trace.textContent).toBe(i18next.t(resolved.key, resolved.params))
    // Neutre : ni teinte d'alerte ni triangle.
    expect(trace.classList.contains('notice-warning')).toBe(false)
    expect(trace.querySelector('svg')).toBeNull()
  })

  it('« repris par les prochaines conversations » : seulement sur l’avis qui porte le bouton', () => {
    const carry = i18next.t('transcript.notice.carriesOver')
    const { unmount } = view(notice({}), turn({ toChoose: false, ready: true, busy: false }))
    expect(document.querySelector('.notice')?.textContent).toContain(carry)
    unmount()
    const { action: _action, ...replaced } = notice({}) as Extract<
      TranscriptItem,
      { kind: 'notice' }
    >
    view(replaced, turn({ toChoose: false, ready: true, busy: false }))
    expect(document.querySelector('.notice')?.textContent).not.toContain(carry)
  })

  it('agent pas prêt : bouton grisé, qui dit pourquoi (liste avant relecture, I6)', () => {
    const asked = vi.fn()
    off = onModelMenuRequest(asked)
    view(notice({}), turn({ toChoose: false, ready: false, busy: true }))
    const button = screen.getByTestId('notice-choose-model') as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-description')).toBe(
      i18next.t('transcript.notice.chooseModelWaitTurn')
    )
    fireEvent.click(button)
    expect(asked).not.toHaveBeenCalled()
    // La raison se lit aussi à l'écran, sous le bouton (revue UI v4).
    expect(screen.getByTestId('notice-choose-model-wait').textContent).toBe(
      i18next.t('transcript.notice.chooseModelWaitTurn')
    )
  })

  it('agent qui démarre (pas de tour) : la raison dit qu’il n’est pas prêt', () => {
    view(notice({}), turn({ toChoose: false, ready: false, busy: false }))
    expect(screen.getByTestId('notice-choose-model-wait').textContent).toBe(
      i18next.t('transcript.notice.chooseModelWait')
    )
  })

  it('agent prêt : aucune ligne d’attente', () => {
    view(notice({}), turn({ toChoose: false, ready: true, busy: false }))
    expect(screen.queryByTestId('notice-choose-model-wait')).toBeNull()
  })

  it('sans agent pour le changer (fil relu, pas de contrôles) : le texte, sans bouton', () => {
    view(notice({}), turn())
    expect(screen.queryByTestId('notice-choose-model')).toBeNull()
  })
})
