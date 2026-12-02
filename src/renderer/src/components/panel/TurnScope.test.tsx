/**
 * Diff du tour (fiche 320) : « Toute la conversation | Ce tour », la même borne que le pied du
 * tour, la ligne des commandes, les états vides, l'annulation qui porte sur le choix affiché et le
 * « remis » propre à chaque choix (N2), « depuis … ».
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GitChanges } from '@shared/changes'
import type { TranscriptItem } from '@shared/transcript'
import { turnTimes } from '@shared/turn-duration'
import { lastTurn, commandsIn } from '@shared/turns'
import { conversationChanges } from '@shared/changes'
import { replyFeet } from '../thread/TurnSummary'
import { ChangesTab } from './ChangesTab'
import { turnTime } from './TurnScope'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')

// Aujourd'hui à 20:02, quel que soit le jour où l'essai tourne (le 1er décembre en dur devenait
// « hier » le lendemain).
const TODAY = new Date()
const AT = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate(), 20, 2).getTime()
let next = 1
const user = (text: string, extra: Partial<Extract<TranscriptItem, { kind: 'user' }>> = {}) =>
  ({ kind: 'user', id: next++, text, at: AT, ...extra }) as TranscriptItem
const reply = (at = AT + 60_000) =>
  ({ kind: 'agent', id: next++, text: 'Fait.', at }) as unknown as TranscriptItem
const edit = (path: string, oldText: string | null, newText: string) =>
  ({
    kind: 'tool',
    id: next++,
    toolCallId: `t${next}`,
    title: 'Edit',
    toolKind: 'edit',
    status: 'completed',
    content: [{ type: 'diff', path, oldText, newText }],
    locations: []
  }) as TranscriptItem
const command = (status: 'completed' | 'pending' = 'completed') =>
  ({
    kind: 'tool',
    id: next++,
    toolCallId: `c${next}`,
    title: 'npm test',
    toolKind: 'execute',
    status,
    content: [],
    locations: []
  }) as TranscriptItem

/** Deux tours : config.json au premier ; README.md (encore) et app.js créé au second. */
const TWO_TURNS = (): TranscriptItem[] => [
  user('Premier'),
  edit('/depot/config.json', '{}\n', '{ "a": 1 }\n'),
  edit('/depot/README.md', 'v0\n', 'v0\nv1\n'),
  reply(),
  user('Second'),
  edit('/depot/README.md', 'v0\nv1\n', 'v0\nv1\nv2\n'),
  edit('/depot/src/app.js', null, 'a\nb\n'),
  command(),
  command(),
  reply()
]

const api = window.api
afterEach(() => {
  window.api = api
})

function show(
  items: TranscriptItem[],
  options: { git?: GitChanges | null; agentStatus?: 'busy' } = {}
) {
  const revert = vi.fn(async () => 'restored' as const)
  window.api = {
    ...api,
    changes: {
      git: async () => options.git ?? null,
      gitFile: vi.fn(),
      revert
    },
    worktree: { ...api.worktree, info: async () => null },
    settings: { get: async () => ({ preferences: {} }), onChanged: () => () => {} }
  } as unknown as Window['api']
  // Vue gardée par conversation (fiche 185) : une conversation neuve par essai.
  const conversationId = `c${next++}`
  const view = (list: TranscriptItem[]) => (
    <Tooltip.Provider>
      <ChangesTab
        conversationId={conversationId}
        workspace="/depot"
        items={list}
        {...(options.agentStatus ? { agentStatus: options.agentStatus } : {})}
      />
    </Tooltip.Provider>
  )
  const utils = render(view(items))
  return { revert, rerender: (list: TranscriptItem[]) => utils.rerender(view(list)) }
}

const names = () =>
  screen.getAllByTestId('changes-file').map((f) => f.querySelector('.changes-name')?.textContent)
const file = (name: string) =>
  screen
    .getAllByTestId('changes-file')
    .find((f) => f.querySelector('.changes-name')?.textContent === name) as HTMLElement

describe('lastTurn, commandsIn (fiche 320)', () => {
  it('le dernier tour : après le dernier message envoyé ; aucun sans message', () => {
    const items = TWO_TURNS()
    const turn = lastTurn(items)
    expect(turn?.start).toBe(5)
    expect(turn?.items).toHaveLength(5)
    expect(turn?.sentAt).toBe(AT)
    expect(lastTurn([edit('/a', null, 'x')])).toBeUndefined()
    expect(commandsIn(turn?.items ?? [])).toBe(2)
    // Une commande annoncée, pas encore partie, ne compte pas.
    expect(commandsIn([command('pending')])).toBe(0)
  })

  it('le résumé de « Ce tour » égale le pied du dernier tour dans le fil', () => {
    const items = TWO_TURNS()
    const feet = replyFeet(items, turnTimes(items), undefined, { busy: false, background: false })
    const lastReply = items.findLast((i) => i.kind === 'agent')
    const foot = lastReply && feet.get(lastReply.id)
    const changes = conversationChanges(lastTurn(items)?.items ?? [])
    expect(foot?.kind).toBe('done')
    if (foot?.kind !== 'done') return
    expect(foot.facts.files).toBe(changes.length)
    expect(foot.facts.added).toBe(changes.reduce((n, c) => n + c.added, 0))
    expect(foot.facts.removed).toBe(changes.reduce((n, c) => n + c.removed, 0))
  })
})

describe('« Toute la conversation | Ce tour » (fiche 320)', () => {
  it('par défaut « Toute la conversation », à gauche ; « Ce tour » : seulement le dernier tour', async () => {
    show(TWO_TURNS())
    await waitFor(() => expect(names()).toEqual(['config.json', 'README.md', 'app.js']))
    const tabs = screen
      .getAllByRole('tab')
      .filter((b) => b.dataset.testid?.startsWith('turn-scope'))
    expect(tabs.map((b) => b.textContent)).toEqual(['Toute la conversation', 'Ce tour'])
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByTestId('turn-since')).toBeNull()
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(names()).toEqual(['README.md', 'app.js'])
    expect(plain(screen.getByTestId('changes-summary').textContent)).toMatch(/2 fichiers.*\+3.*−0/)
    expect(plain(screen.getByTestId('turn-since').textContent)).toBe('depuis 20:02')
    expect(screen.getByTestId('turn-since').title).toMatch(/^Depuis votre dernier message · /)
    // La pastille des vues compte toute la conversation.
    expect(screen.getByTestId('changes-view-conversation').textContent).toContain('3')
  })

  it('les commandes : une ligne grise, singulier et pluriel ; sans git, sans lien', async () => {
    show(TWO_TURNS())
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(plain(screen.getByTestId('turn-commands').textContent)).toBe(
      'Ce que 2 commandes ont écrit n’apparaît pas ici.'
    )
    expect(screen.queryByTestId('turn-see-git')).toBeNull()
    // Sous « Toute la conversation », pas de ligne.
    fireEvent.click(screen.getByTestId('turn-scope-all'))
    expect(screen.queryByTestId('turn-commands')).toBeNull()
  })

  it('avec git : « Voir la vue Git » mène à la vue Git ; une seule commande au singulier', async () => {
    const items = TWO_TURNS().filter((_, i) => i !== 8)
    show(items, { git: { root: '/depot', branch: 'main', files: [] } })
    await waitFor(() => screen.getByTestId('changes-view-git'))
    fireEvent.click(screen.getByTestId('changes-view-conversation'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(plain(screen.getByTestId('turn-commands').textContent)).toBe(
      'Ce qu’une commande a écrit n’apparaît pas ici. Voir la vue Git'
    )
    fireEvent.click(screen.getByTestId('turn-see-git'))
    expect(screen.getByTestId('changes-view-git').getAttribute('aria-selected')).toBe('true')
  })

  it('tour en cours sans édition : l’attente, pas un bilan ; fini : le bilan ; « Voir toute la conversation »', async () => {
    const items = [...TWO_TURNS(), user('Troisième')]
    const { rerender } = show(items, { agentStatus: 'busy' })
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(plain(screen.getByTestId('turn-empty').textContent)).toContain(
      'L’agent n’a encore modifié aucun fichier dans ce tour.'
    )
    expect(screen.getByRole('img', { name: 'Tour en cours' })).toBeTruthy()
    rerender([...items, reply()])
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    await waitFor(() => screen.getByTestId('turn-empty'))
    fireEvent.click(screen.getByTestId('turn-see-all'))
    expect(names()).toEqual(['config.json', 'README.md', 'app.js'])
  })

  it('un nouveau message part (la file) : « Ce tour » passe au nouveau tour, vide au début', async () => {
    const items = TWO_TURNS()
    const { rerender } = show(items)
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(names()).toEqual(['README.md', 'app.js'])
    rerender([...items, user('Message de la file')])
    expect(screen.getByTestId('turn-empty')).toBeTruthy()
  })

  it('« Annuler » sous « Ce tour » : l’état d’avant ce tour ; « remis » seulement dans ce choix (N2)', async () => {
    const { revert } = show(TWO_TURNS())
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    fireEvent.click(within(file('README.md')).getByTestId('changes-revert'))
    expect(plain(screen.getByTestId('changes-revert-ask').textContent)).toContain(
      'Remettre README.md dans son état d’avant ce tour ? Les modifications des tours précédents restent.'
    )
    fireEvent.click(screen.getByTestId('changes-revert-confirm'))
    await waitFor(() =>
      expect(within(file('README.md')).getByTestId('changes-reverted')).toBeTruthy()
    )
    // La confirmation fermée : le focus reste sur la ligne du fichier (liste avant relecture, I5).
    expect(document.activeElement).toBe(file('README.md').querySelector('.changes-toggle'))
    // Le tour affiché part avec la demande, par son rang ; le main le compare au sien (revue B, 9 ;
    // revue A, 3a).
    expect(revert).toHaveBeenCalledWith(
      expect.any(String),
      '/depot/README.md',
      'turn',
      expect.objectContaining({ rank: 1 })
    )
    // Sous « Toute la conversation », README.md n'est pas « remis ».
    fireEvent.click(screen.getByTestId('turn-scope-all'))
    expect(file('README.md').dataset['reverted']).toBeUndefined()
    expect(within(file('README.md')).getByTestId('changes-revert')).toBeTruthy()
  })

  it('après « Annuler » sous « Ce tour », « Toute la conversation » part du disque (chasse 1.4, F8)', async () => {
    const restored = {
      kind: 'notice',
      id: next++,
      level: 'info',
      message: { key: 'conversations.notice.revertedTurn', params: { file: 'README.md' } },
      restored: { path: '/depot/README.md', oldText: 'v0\nv1\nv2\n', newText: 'v0\nv1\n' }
    } as TranscriptItem
    const items = [...TWO_TURNS(), restored]
    const readme = conversationChanges(items).find((c) => c.path === '/depot/README.md')
    expect(readme?.diffs).toEqual([{ oldText: 'v0\n', newText: 'v0\nv1\n' }])
    expect(readme).toMatchObject({ added: 1, removed: 0 })
    // Sous « Ce tour », README.md n'a plus rien de ce tour : il sort de la liste.
    expect(conversationChanges(lastTurn(items)?.items ?? []).map((c) => c.path)).toEqual([
      '/depot/src/app.js'
    ])
  })

  it('tout ce que le tour avait modifié est remis : la ligne « remis », et une phrase pour le compte (F8, F9)', async () => {
    const items = [
      ...TWO_TURNS().slice(0, 5),
      edit('/depot/README.md', 'v0\nv1\n', 'v0\nv1\nv2\n'),
      reply(),
      {
        kind: 'notice',
        id: next++,
        level: 'info',
        message: { key: 'conversations.notice.revertedTurn', params: { file: 'README.md' } },
        restored: { path: '/depot/README.md', oldText: 'v0\nv1\nv2\n', newText: 'v0\nv1\n' }
      } as TranscriptItem
    ]
    show(items)
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(file('README.md').dataset['reverted']).toBe('true')
    // Rien de l'agent n'y reste : « remis », sans « +0 −0 » (liste avant relecture, I8).
    expect(plain(file('README.md').querySelector('.changes-stats')?.textContent)).toBe('')
    expect(plain(screen.getByTestId('changes-summary').textContent)).toBe(
      'Tout est remis : plus aucune modification de l’agent dans les fichiers.'
    )
  })

  it('« remis » sous « Ce tour » est remis à zéro au tour suivant (revue B, 8)', async () => {
    const items = TWO_TURNS()
    const { rerender } = show(items)
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    fireEvent.click(within(file('README.md')).getByTestId('changes-revert'))
    fireEvent.click(screen.getByTestId('changes-revert-confirm'))
    await waitFor(() =>
      expect(within(file('README.md')).getByTestId('changes-reverted')).toBeTruthy()
    )
    rerender([
      ...items,
      user('Troisième'),
      edit('/depot/README.md', 'v0\nv1\n', 'v0\nv1\nv3\n'),
      reply()
    ])
    expect(file('README.md').dataset['reverted']).toBeUndefined()
    expect(within(file('README.md')).getByTestId('changes-revert')).toBeTruthy()
  })

  it('un fichier créé pendant ce tour : il sera supprimé, dit comme tel', async () => {
    show(TWO_TURNS())
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    fireEvent.click(within(file('app.js')).getByTestId('changes-revert'))
    expect(plain(screen.getByTestId('changes-revert-ask').textContent)).toContain(
      'Créé par l’agent pendant ce tour : il sera supprimé.'
    )
  })

  it('consigne de Bobine : son origine en infobulle ; sans heure, « depuis le dernier message »', async () => {
    const items = [
      ...TWO_TURNS(),
      user('Résous les conflits', {
        from: { kind: 'merge', id: 'c1', title: 'x' }
      }),
      edit('/depot/README.md', 'v0\nv1\nv2\n', 'v3\n')
    ]
    const { rerender } = show(items)
    await waitFor(() => screen.getByTestId('turn-scope-turn'))
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(screen.getByTestId('turn-since').title).toMatch(/^Depuis la dernière consigne de Bobine/)
    const noTime = [...TWO_TURNS(), { kind: 'user', id: next++, text: 'Rejoué' } as TranscriptItem]
    rerender(noTime)
    fireEvent.click(screen.getByTestId('turn-scope-turn'))
    expect(plain(screen.getByTestId('turn-since').textContent)).toBe('depuis le dernier message')
  })
})

describe('turnTime (fiche 320, N6)', () => {
  const now = new Date(2026, 11, 2, 9, 0)
  const yesterday = (time: string) => `hier, ${time}`
  it('aujourd’hui, hier, un autre jour', () => {
    expect(turnTime(new Date(2026, 11, 2, 8, 5).getTime(), yesterday, now)).toBe('08:05')
    expect(turnTime(new Date(2026, 11, 1, 20, 2).getTime(), yesterday, now)).toBe('hier, 20:02')
    expect(turnTime(new Date(2026, 10, 28, 20, 2).getTime(), yesterday, now)).toMatch(
      /28 nov.*20:02/
    )
  })
})
