/**
 * « Abandonner » une fusion (fiche 316, audit 1.3.0 n° 6, revue C B1) : sans résolution commencée,
 * il part au clic ; sinon le main ne touche à rien, et la confirmation **remplace** la rangée
 * d'actions (les autres actions ne sont plus là pendant la question).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AbortableActions } from './MergeAbort'

const run = (action: () => Promise<unknown>) => action()
const row = (abort: (confirmed: boolean) => Promise<unknown>) =>
  render(
    <AbortableActions
      className="rangee"
      label="Abandonner"
      testId="a"
      busy={false}
      abort={abort}
      run={run}
      before={<button data-testid="reessayer">Réessayer</button>}
    />
  )

describe('« Abandonner » la fusion (fiche 316)', () => {
  it('caractérisation : rien de résolu, abandonnée au clic', async () => {
    const abort = vi.fn(async () => undefined)
    row(abort)
    fireEvent.click(screen.getByTestId('a'))
    await waitFor(() => expect(abort).toHaveBeenCalledWith(false))
    expect(screen.queryByTestId('a-ask')).toBeNull()
  })

  it('résolution commencée : la question remplace la rangée ; « Continuer la résolution » ne touche à rien', async () => {
    const abort = vi.fn(async (confirmed: boolean) =>
      confirmed ? undefined : { needsConfirm: true as const }
    )
    row(abort)
    fireEvent.click(screen.getByTestId('a'))
    await waitFor(() => expect(screen.getByTestId('a-ask')).toBeTruthy())
    // Les autres actions ne sont plus là pendant la question (revue C, B1).
    expect(screen.queryByTestId('reessayer')).toBeNull()
    expect(screen.getByTestId('a-keep').textContent).toBe('Continuer la résolution')
    expect(document.activeElement).toBe(screen.getByTestId('a-keep'))
    fireEvent.click(screen.getByTestId('a-keep'))
    expect(screen.queryByTestId('a-ask')).toBeNull()
    expect(screen.getByTestId('reessayer')).toBeTruthy()
    expect(abort).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('a'))
    await waitFor(() => expect(screen.getByTestId('a-confirm')).toBeTruthy())
    fireEvent.click(screen.getByTestId('a-confirm'))
    await waitFor(() => expect(abort).toHaveBeenLastCalledWith(true))
  })
})
