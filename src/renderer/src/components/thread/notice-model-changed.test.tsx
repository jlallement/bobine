import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Transcript } from './Transcript'

/** Spec v5 de la fiche 323, point 7 : « Modèle changé … » est annoncé poliment. */
describe('ligne « Modèle changé » du fil', () => {
  it('annoncée (`role="status"`), et seulement elle', () => {
    render(
      <Transcript
        items={[
          {
            kind: 'notice',
            id: 1,
            level: 'info',
            message: { key: 'agentHost.modelChangedResent', params: { model: 'Factice précis' } }
          },
          {
            kind: 'notice',
            id: 2,
            level: 'info',
            message: { key: 'agentHost.modelChanged', params: { model: 'Factice précis' } }
          }
        ]}
        onRespondPermission={vi.fn()}
        onRespondElicitation={vi.fn()}
      />
    )
    const lines = screen.getAllByTestId('notice-model-changed')
    expect(lines.map((l) => l.getAttribute('role'))).toEqual(['status', 'status'])
    expect(lines[0]?.textContent).toBe('Modèle changé\u00a0: Factice précis. Message renvoyé.')
  })
})
