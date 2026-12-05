/**
 * Refus de fusion « dossier principal non commité » (fiches 123, 325) : « pourrait les écraser » ne
 * vaut que pour les fichiers qui bloquent ; les non suivis que la fusion ne touche pas sont à part.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { MainDirty } from '@shared/worktree-cycle'
import { MainDirtyCard } from './MainDirtyCard'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')

function setup(dirty: MainDirty) {
  render(
    <MainDirtyCard
      conversationId="c1"
      dirty={dirty}
      busy={false}
      onCommit={vi.fn()}
      onStash={vi.fn()}
    />
  )
  const texts = (id: string) => screen.queryAllByTestId(id).map((el) => plain(el.textContent))
  return { texts }
}

describe('refus de fusion : les fichiers qui bloquent, et ceux qui restent en place (fiche 325)', () => {
  it('recette f1 : 4 modifications, 2 bloquent, 2 non suivis hors de la fusion restent en place', () => {
    const { texts } = setup({
      root: '/r',
      base: 'main',
      files: [
        { path: 'docs/roadmap.md', status: 'renamed', from: 'docs/feuille-de-route.md' },
        { path: 'carnet.json', status: 'untracked' },
        { path: 'docs/aide.md', status: 'untracked' },
        { path: 'docs/brouillon.md', status: 'untracked' }
      ],
      untouched: ['carnet.json', 'docs/brouillon.md']
    })
    expect(texts('main-dirty-title')).toEqual([
      'Fusion refusée : le dossier principal a 4 modifications non commitées.'
    ])
    expect(texts('main-dirty-file')).toEqual([
      'docs/feuille-de-route.md → docs/roadmap.md',
      'docs/aide.md'
    ])
    // Revue B (M1) : une seule phrase, sans liste en double.
    expect(texts('main-dirty-why')).toEqual([
      'La fusion dans main pourrait les écraser. Committez-les d’abord, ou mettez-les de côté : elles reviendront après la fusion. Restent en place, hors de la fusion : carnet.json et docs/brouillon.md.'
    ])
    expect(screen.getAllByRole('list')).toHaveLength(1)
  })

  it('un seul fichier bloque : la phrase est au singulier, le non suivi à part aussi', () => {
    const { texts } = setup({
      root: '/r',
      base: 'main',
      files: [
        { path: 'notes.txt', status: 'modified' },
        { path: 'carnet.json', status: 'untracked' }
      ],
      untouched: ['carnet.json']
    })
    expect(texts('main-dirty-why')[0]).toMatch(/^La fusion dans main pourrait l’écraser\./)
    expect(texts('main-dirty-untouched')).toEqual([
      ' Reste en place, hors de la fusion : carnet.json.'
    ])
  })

  it('sans `untouched` (refus pour des fichiers suivis) : tous listés, comme avant', () => {
    const { texts } = setup({
      root: '/r',
      base: 'main',
      files: [
        { path: 'a.txt', status: 'modified' },
        { path: 'b.txt', status: 'untracked' }
      ]
    })
    expect(texts('main-dirty-file')).toEqual(['a.txt', 'b.txt'])
    expect(texts('main-dirty-untouched')).toEqual([])
  })

  it('plus de trois non suivis hors de la fusion : trois noms, puis « et N autres »', () => {
    const { texts } = setup({
      root: '/r',
      base: 'main',
      files: [
        { path: 'a.txt', status: 'modified' },
        ...['b', 'c', 'd', 'e', 'f'].map((n) => ({
          path: `${n}.txt`,
          status: 'untracked' as const
        }))
      ],
      untouched: ['b.txt', 'c.txt', 'd.txt', 'e.txt', 'f.txt']
    })
    expect(texts('main-dirty-untouched')).toEqual([
      ' Restent en place, hors de la fusion : b.txt, c.txt, d.txt et 2 autres.'
    ])
  })
})
