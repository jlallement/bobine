import { describe, expect, it } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { identityKey, shownOutcome, type StoredOutcome } from './worktree-outcome'

type Info = Pick<WorktreeCycleView, 'path' | 'branch'>
const ready: Info = { path: '/w', branch: 'b' }
const at = (info: Info, conversation = 'c1') => identityKey(conversation, info)

describe('une seule issue dans la barre du worktree (fiche 189, verdict UX et relecture)', () => {
  const posed = (reset = 0): StoredOutcome<string> => ({
    identity: at(ready),
    reset,
    value: { kind: 'error', text: 'x' }
  })

  it('gardée tant que le worktree et « Actualiser » sont les mêmes', () => {
    expect(shownOutcome(posed(), at(ready), 0)).toEqual({ kind: 'error', text: 'x' })
    // Même état, autre objet (relecture de la vue) : même clé.
    expect(at({ ...ready })).toEqual(at(ready))
    expect(shownOutcome(null, at(ready), 0)).toBeNull()
  })

  it('effacée par « Actualiser » et par un autre worktree', () => {
    expect(shownOutcome(posed(), at(ready), 1)).toBeNull()
    expect(shownOutcome(posed(), at(ready, 'c2'), 0)).toBeNull()
    expect(shownOutcome(posed(), at({ ...ready, path: '/autre' }), 0)).toBeNull()
    expect(shownOutcome(posed(), at({ ...ready, branch: 'autre' }), 0)).toBeNull()
  })
})
