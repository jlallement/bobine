import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GitStatus } from '@shared/git'
import { GIT_REFRESH_EVENT, useGitStatus } from './useGitStatus'

describe('puce de branche relue après un commit de Bobine (fiche 246, D4)', () => {
  const api = window.api
  afterEach(() => {
    // Démontés avant de rendre l'API d'origine : leurs effets de fin appellent encore celle de
    // l'essai (QUA-1/2, fiche 250).
    cleanup()
    window.api = api
  })

  it('« Committer puis fusionner » ailleurs : le point « non commité » disparaît sans tour de l’agent', async () => {
    let status = { branch: 'main', dirty: true } as unknown as GitStatus
    const read = vi.fn(async () => status)
    let changed: ((change: { conversationIds: string[] }) => void) | undefined
    window.api = {
      ...api,
      git: { status: read },
      changes: {
        onGitChanged: (listener: typeof changed) => {
          changed = listener
          return () => (changed = undefined)
        }
      }
    } as unknown as Window['api']
    const { result } = renderHook(() => useGitStatus('c', false))
    await waitFor(() => expect(result.current).toEqual(status))
    status = { branch: 'main', dirty: false } as unknown as GitStatus
    act(() => changed?.({ conversationIds: ['autre'] }))
    expect(read).toHaveBeenCalledTimes(1)
    act(() => changed?.({ conversationIds: ['c'] }))
    await waitFor(() => expect(result.current).toEqual({ branch: 'main', dirty: false }))
  })

  it('« Actualiser » de Modifications relit la puce : HEAD détachée au terminal (chasse dev 1.4, F6)', async () => {
    let status = { branch: 'main', ahead: 0, behind: 0, dirty: 0 } as unknown as GitStatus
    const read = vi.fn(async () => status)
    window.api = { ...api, git: { status: read }, changes: {} } as unknown as Window['api']
    const { result } = renderHook(() => useGitStatus('c', false))
    await waitFor(() => expect(result.current).toEqual(status))
    status = { detached: true, ahead: 0, behind: 0, dirty: 1 } as unknown as GitStatus
    act(() => {
      window.dispatchEvent(new Event(GIT_REFRESH_EVENT))
    })
    await waitFor(() => expect(result.current).toMatchObject({ detached: true }))
  })
})
