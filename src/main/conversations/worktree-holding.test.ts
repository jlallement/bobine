/**
 * Suppression du worktree d'une conversation supprimée (fiche 329, revue M2) : ce que git garde est
 * dit dans l'avis, jamais annoncé comme supprimé.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Conversation } from './conversation'
import { removeDeletedWorktree } from './worktree-holding'

const worktree = { root: '/depot', path: '/depot/.worktrees/w', branch: 'bobine/w', base: 'abc' }
const conversation = {
  record: { id: 'c1', title: 'Essai', worktree },
  draft: false
} as unknown as Conversation

const removing = (remove: () => Promise<{ branchKept?: string }>) =>
  removeDeletedWorktree(conversation, {
    all: [conversation],
    worktrees: { remove: vi.fn(remove) },
    options: { removeWorktree: true }
  })

describe('removeDeletedWorktree : ce que git garde est dit (revue M2)', () => {
  it('branche que git dit non fusionnée : avis « branche gardée », avec son nom', async () => {
    expect(await removing(async () => ({ branchKept: 'bobine/w' }))).toEqual({
      key: 'conversations.notice.branchKept',
      params: { title: 'Essai', branch: 'bobine/w' }
    })
  })

  it('dossier et branche supprimés : aucun avis', async () => {
    expect(await removing(async () => ({}))).toBeUndefined()
  })

  it('refus de git (dossier modifié) : avis « worktree gardé », avec la phrase de l’app', async () => {
    const message = await removing(async () => {
      throw new Error('git ne supprime pas un dossier modifié')
    })
    expect(message).toEqual({
      key: 'conversations.notice.worktreeKept',
      params: { title: 'Essai', reason: 'git ne supprime pas un dossier modifié' }
    })
  })
})
