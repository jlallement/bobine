/**
 * « Abandonner » une fusion (fiche 316, audit 1.3.0 n° 6) : sans résolution commencée, il part au
 * clic ; sinon le main ne touche à rien et la confirmation s'affiche sur place.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MergeAbortButton } from './MergeAbort'

const run = (action: () => Promise<unknown>) => action()

describe('« Abandonner » la fusion (fiche 316)', () => {
  it('caractérisation : rien de résolu, abandonnée au clic', async () => {
    const abort = vi.fn(async () => undefined)
    const onAborted = vi.fn()
    render(
      <MergeAbortButton
        label="Abandonner"
        testId="a"
        disabled={false}
        abort={abort}
        run={run}
        onAborted={onAborted}
      />
    )
    fireEvent.click(screen.getByTestId('a'))
    await waitFor(() => expect(onAborted).toHaveBeenCalled())
    expect(abort).toHaveBeenCalledWith(false)
  })

  it('résolution commencée : confirmation sur place, « Garder » ne touche à rien', async () => {
    const abort = vi.fn(async (confirmed: boolean) =>
      confirmed ? undefined : { needsConfirm: true as const }
    )
    const onAborted = vi.fn()
    render(
      <MergeAbortButton
        label="Abandonner"
        testId="a"
        disabled={false}
        abort={abort}
        run={run}
        onAborted={onAborted}
      />
    )
    fireEvent.click(screen.getByTestId('a'))
    await waitFor(() => expect(screen.getByTestId('a-ask')).toBeTruthy())
    expect(onAborted).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('a-keep'))
    expect(screen.queryByTestId('a-ask')).toBeNull()
    expect(abort).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('a'))
    await waitFor(() => expect(screen.getByTestId('a-confirm')).toBeTruthy())
    fireEvent.click(screen.getByTestId('a-confirm'))
    await waitFor(() => expect(onAborted).toHaveBeenCalled())
    expect(abort).toHaveBeenLastCalledWith(true)
  })
})
