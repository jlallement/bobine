import { act, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { describe, expect, it, vi } from 'vitest'
import type { SessionControl } from '@shared/agent'
import type { TranscriptItem } from '@shared/transcript'
import { TurnControlsContext, type TurnControls } from '../../turn-controls'
import { Transcript } from './Transcript'

/**
 * Avis d'un modèle plus proposé ou absent de la liste (chasse de la 1.4) : il dit le geste qui
 * existe, choisir un autre modèle dans la liste des modèles, et son bouton ouvre cette liste.
 */
const notOffered: TranscriptItem = {
  kind: 'notice',
  id: 4,
  level: 'warning',
  message: {
    key: 'agentHost.notice.modelNotOfferedNone',
    params: { wanted: 'Qwen3 32B', agent: 'Agent factice' }
  },
  action: 'choose-model'
}

const control: SessionControl = {
  id: 'model',
  name: 'Modèle',
  category: 'model',
  type: 'select',
  currentValue: 'mock/rapide',
  options: [
    { value: 'mock/rapide', name: 'Rapide' },
    { value: 'mock/precis', name: 'Précis' }
  ]
}

function turn(onPick?: (value: string) => void): TurnControls {
  return {
    busy: false,
    cancel: () => {},
    stalledAfterMs: 1,
    answerCostCap: () => {},
    answerTurnLimit: () => {},
    ...(onPick ? { modelPick: { control, onPick } } : {})
  }
}

const view = (controls: TurnControls) =>
  render(
    <TurnControlsContext.Provider value={controls}>
      <Transcript
        items={[notOffered]}
        onRespondPermission={vi.fn()}
        onRespondElicitation={vi.fn()}
      />
    </TurnControlsContext.Provider>
  )

describe('avis du modèle : « Choisir un autre modèle » ouvre la liste (chasse de la 1.4)', () => {
  it('le texte ne renvoie pas à un réglage qui n’existe pas', () => {
    view(turn())
    const text = document.querySelector('.notice')?.textContent ?? ''
    expect(text).toContain('Qwen3 32B')
    expect(text).not.toContain('Réglages')
    expect(text).toContain('choisissez un autre modèle dans la liste des modèles')
  })

  it('le bouton ouvre la liste ; un choix change le modèle de la conversation', async () => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    const onPick = vi.fn()
    view(turn(onPick))
    const button = screen.getByTestId('notice-choose-model')
    expect(button.textContent).toBe(i18next.t('transcript.notice.chooseModel'))
    fireEvent.click(button)
    await act(async () => fireEvent.click(screen.getByTestId('control-model-mock/precis')))
    expect(onPick).toHaveBeenCalledWith('mock/precis')
  })

  it('sans agent pour le changer (fil relu, pas de contrôles) : le texte, sans bouton', () => {
    view(turn())
    expect(screen.queryByTestId('notice-choose-model')).toBeNull()
  })
})
