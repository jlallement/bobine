/**
 * Carte de groupe et fusion dans la carte (fiche 264, écrans C et D de la fiche 260) : rendue dans
 * le fil de la mère par `Transcript`, comme l'utilisateur la voit. Proposés → en cours → finis →
 * fusion (progression, résultat, conflit) ; travail qui écrit seul et sa fusion ; doublons retirés ;
 * anciennes conversations comme avant.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConversationSummary } from '@shared/agent'
import { childProposalSchema } from '@shared/children'
import type { RoleBadge } from '@shared/roles'
import type { TranscriptItem } from '@shared/transcript'
import type { SubtasksInfo } from './Subtasks'
import { Transcript } from './Transcript'

const render = (ui: ReactNode) => testingRender(ui, { wrapper: Tooltip.Provider })
/** Espaces insécables de la typographie française ramenées à des espaces. */
const plain = (text: unknown) => String(text).replace(/[  ]/g, ' ')

const front: RoleBadge = {
  name: 'front',
  label: 'Développeur front',
  icon: 'layout',
  color: 'blue'
}
const T0 = Date.now() - 600_000

const proposal = (id: number, title: string, key: string, state = 'accept'): TranscriptItem =>
  ({
    kind: 'elicitation',
    id,
    requestId: `r${id}`,
    state,
    ...(state === 'accept' ? { content: { decision: 'start' } } : {}),
    prompt: {
      mode: 'form',
      message: title,
      schema: childProposalSchema(),
      child: { title, prompt: `Fais ${title}`, key }
    }
  }) as TranscriptItem

const started = (
  id: number,
  childId: string,
  card: string,
  extra: Partial<Extract<TranscriptItem, { kind: 'child-started' }>> = {}
): TranscriptItem => ({
  kind: 'child-started',
  id,
  childId,
  title: `Travail ${childId}`,
  prompt: `Consigne ${childId}`,
  by: 'agent',
  card,
  at: T0,
  ...extra
})

const report = (
  id: number,
  childId: string,
  extra: Partial<Extract<TranscriptItem, { kind: 'child-report' }>> = {}
): TranscriptItem => ({
  kind: 'child-report',
  id,
  childId,
  title: `Travail ${childId}`,
  outcome: 'done',
  files: [],
  fileCount: 2,
  added: 64,
  removed: 0,
  excerpt: 'Tests ajoutés.',
  reply: `Réponse entière de ${childId}.`,
  // Modèle gratuit (fiche 266) : un coût nul y vaut « gratuit ».
  usage: { cost: { amount: 0, currency: 'USD' }, free: true },
  at: T0 + 60_000,
  ...extra
})

const child = (id: string, extra: Partial<ConversationSummary> = {}): ConversationSummary => ({
  id,
  title: `Travail ${id}`,
  profileId: 'mock',
  profileLabel: 'Agent factice',
  workspace: `/tmp/${id}`,
  updatedAt: '2026-11-20T10:00:00.000Z',
  status: 'ready',
  draft: false,
  startedFrom: { id: 'mere', title: 'Mère' },
  branch: `bobine/${id}`,
  ...extra
})

const withoutBranch = ({ branch: _branch, ...rest }: ConversationSummary): ConversationSummary =>
  rest

/** Travail lancé par l'utilisateur : pas de `by`. */
const withoutBy = (item: TranscriptItem): TranscriptItem => {
  if (item.kind !== 'child-started') return item
  const { by: _by, ...rest } = item
  return rest
}

/** Gestes des cartes sur les branches (fiche 329) : ouvrir la vue Git, demander la fusion. */
const childActions = () => ({ openGit: vi.fn(), askMerge: vi.fn(async () => undefined) })

const info = (
  children: ConversationSummary[],
  extra: Partial<SubtasksInfo> = {}
): SubtasksInfo => ({
  children,
  attention: {},
  onOpen: vi.fn(),
  motherId: 'mere',
  agentLabel: 'OpenCode',
  onAsk: vi.fn(),
  onWarn: vi.fn(),
  ...extra
})

const view = (items: TranscriptItem[], subtasks?: SubtasksInfo, onRespond = vi.fn()) =>
  render(
    <Transcript
      items={items}
      onRespondPermission={vi.fn()}
      onRespondElicitation={onRespond}
      {...(subtasks ? { subtasks } : {})}
    />
  )

const originalAgent = window.api.agent
const originalConversations = window.api.conversations
beforeEach(() => {
  window.api.agent = {
    onEvent: () => () => {},
    cancel: vi.fn()
  } as unknown as Window['api']['agent']
  window.api.conversations = {
    view: vi.fn().mockResolvedValue({ snapshot: { controls: [] } }),
    childFolder: vi.fn().mockResolvedValue({ place: 'worktree', root: '/d', head: 'h' }),
    startChild: vi.fn()
  } as unknown as Window['api']['conversations']
})
afterEach(() => {
  window.api.agent = originalAgent
  window.api.conversations = originalConversations
  vi.restoreAllMocks()
})

/** Trois propositions d'un tour ; la deuxième et la troisième lancées, en cours et finie. */
const working = (): TranscriptItem[] => [
  { kind: 'user', id: 1, text: 'Découpe' },
  { kind: 'agent', id: 2, text: 'Je peux découper la suite en trois travaux :' },
  proposal(3, 'Doc', 'k-doc', 'decline'),
  proposal(4, 'API', 'k-api'),
  proposal(5, 'Page', 'k-page'),
  started(6, 'a', 'k-api'),
  started(7, 'b', 'k-page', { role: front }),
  report(8, 'b')
]

describe('carte de groupe : proposés (fiche 264, écran D, état 1)', () => {
  const pending = (): TranscriptItem[] => [
    { kind: 'user', id: 1, text: 'Découpe' },
    proposal(2, 'API', 'k-api', 'pending'),
    proposal(3, 'Page', 'k-page', 'pending'),
    proposal(4, 'Doc', 'k-doc', 'decline')
  ]

  it('une carte, ses lignes, « par OpenCode », où partent les travaux, « Tout lancer »', async () => {
    view(pending(), info([]))
    await act(async () => {})
    const group = screen.getByTestId('work-group')
    expect(group.dataset['stage']).toBe('proposed')
    expect(group.dataset['pending']).toBe('2')
    expect(within(group).getByTestId('work-group-title').textContent).toBe('3 travaux proposés')
    expect(plain(group.querySelector('.work-group-head')?.textContent)).toContain('· par OpenCode')
    expect(within(group).getByTestId('work-group-counts').textContent).toBe('· 1 refusé')
    expect(
      within(group)
        .getAllByTestId('proposal-row')
        .map((r) => r.dataset['outcome'])
    ).toEqual(['pending', 'pending', 'refuse'])
    expect(within(group).getByTestId('work-group-where').textContent).toContain(
      'Chaque travail part du dernier commit'
    )
    expect(screen.queryByTestId('subtasks')).toBeNull()
  })

  it('« Tout lancer » lance chaque ligne encore proposée, pas la refusée', async () => {
    const onRespond = vi.fn()
    view(pending(), info([]), onRespond)
    await act(async () => {})
    fireEvent.click(screen.getByTestId('work-group-start-all'))
    expect(onRespond.mock.calls.map(([id, answer]) => [id, answer.content.decision])).toEqual([
      ['r2', 'start'],
      ['r3', 'start']
    ])
  })
  it('« Tout lancer » dans l’ordre des lignes, même après une ligne dépliée (seconde chasse rc.4)', async () => {
    const onRespond = vi.fn()
    view(pending(), info([]), onRespond)
    await act(async () => {})
    // La ligne r2 dépliée se rend seule, et se réinscrit après r3.
    const rows = screen.getAllByTestId('proposal-row')
    const r2 = rows.find((row) => row.dataset.request === 'r2')
    fireEvent.click(within(r2 as HTMLElement).getByTestId('proposal-title'))
    await act(async () => {})
    fireEvent.click(screen.getByTestId('work-group-start-all'))
    expect(onRespond.mock.calls.map(([id]) => id)).toEqual(['r2', 'r3'])
  })
})

describe('carte de groupe : en cours et finis (fiche 264, écran D, états 2 et 3)', () => {
  // Fiche 304 : plus de coût en tête de la carte de groupe (avant : total partiel « ≈ 0,05 $US
  // + coût inconnu », « coût inconnu » pour un coût nul, « gratuit », fiche 266).
  it('fiche 304 : aucun coût en tête du groupe, partiel, nul ou gratuit ; titre et comptes restent', async () => {
    const partial = working().map((item) =>
      item.kind === 'child-report' ? { ...item, usage: { total: 1200 } } : item
    )
    const zero = working().map((item) =>
      item.kind === 'child-report'
        ? { ...item, usage: { cost: { amount: 0, currency: 'USD' } } }
        : item
    )
    for (const items of [
      [
        ...partial,
        report(9, 'a', { usage: { cost: { amount: 0.05, currency: 'USD' }, free: false } })
      ],
      zero,
      working()
    ]) {
      view(items, info([child('a', { status: 'busy' }), child('b', { role: front })]))
      await act(async () => {})
      const group = screen.getByTestId('work-group')
      expect(within(group).queryByTestId('work-group-cost')).toBeNull()
      expect(within(group).getByTestId('work-group-title').textContent).toBe('3 travaux')
      expect(group.textContent).not.toMatch(/\$US|coût inconnu|gratuit|jetons/)
      cleanup()
    }
  })

  it('« 3 travaux · 1 en cours, 1 a répondu », à la place des propositions ; rien de séparé', async () => {
    const subtasks = info([child('a', { status: 'busy' }), child('b', { role: front })])
    view(working(), subtasks)
    await act(async () => {})
    const group = screen.getByTestId('work-group')
    expect(group.dataset['stage']).toBe('working')
    expect(within(group).getByTestId('work-group-title').textContent).toBe('3 travaux')
    expect(within(group).getByTestId('work-group-counts').textContent).toBe(
      '· 1 en cours, 1 a répondu, 1 refusé'
    )
    // Fiche 304 : plus de coût en tête (avant : « gratuit »).
    expect(within(group).queryByTestId('work-group-cost')).toBeNull()
    // Plus de « Sous-tâches », de lancement « L'agent a lancé… » ni de compte rendu séparé.
    expect(screen.queryByTestId('subtasks')).toBeNull()
    expect(screen.queryByTestId('child-started')).toBeNull()
    expect(screen.queryByTestId('child-report')).toBeNull()
    // La carte est juste après la réponse de l'agent qui l'a proposée.
    expect(screen.getByTestId('thread').lastElementChild?.contains(group)).toBe(true)
    const rows = within(group).getAllByTestId('work-row')
    expect(
      rows.map((r) => [r.dataset['childId'], r.dataset['state'], r.dataset['workAnchor']])
    ).toEqual([
      ['a', 'running', '6'],
      ['b', 'replied', '7']
    ])
    // Le titre seul en gras ; le rôle dans la méta, en texte gris séparé par « · » (revue UX).
    expect(within(rows[1] as HTMLElement).getByTestId('work-row-name').textContent).toBe(
      'Travail b'
    )
    expect(plain(within(rows[1] as HTMLElement).getByTestId('work-row-meta').textContent)).toBe(
      'Développeur front · bobine/b · 2 fichiers +64 −0'
    )
    // Sans rôle : l'agent qui le fait.
    expect(plain(within(rows[0] as HTMLElement).getByTestId('work-row-meta').textContent)).toMatch(
      /^Travaille… · \d+:\d\d$/
    )
  })

  it('une ligne se déplie sur la carte-réponse du travail : réponse entière, transmission, Ouvrir', async () => {
    const subtasks = info([child('a', { status: 'busy' }), child('b', { role: front })])
    view(working(), subtasks)
    await act(async () => {})
    const row = screen.getAllByTestId('work-row')[1] as HTMLElement
    expect(within(row).queryByTestId('work-card')).toBeNull()
    fireEvent.click(within(row).getByTestId('work-row-toggle'))
    const card = within(row).getByTestId('work-card')
    expect(within(card).getByTestId('work-body').textContent).toBe('Réponse entière de b.')
    // Sa consigne, repliée (fiche 150) : sans bulle, c'est ici qu'elle se relit.
    expect(within(card).getByTestId('work-brief-text').textContent).toBe('Consigne b')
    // Lancé par l'agent : sa réponse lui part à son réveil ; le pied du groupe le dit, une fois.
    expect(within(card).queryByTestId('work-relay')).toBeNull()
    expect(plain(screen.getByTestId('work-group-relay').textContent)).toContain(
      'quand ses travaux auront tous répondu'
    )
    expect(within(card).queryByTestId('work-apply')).toBeNull()
    fireEvent.click(within(card).getByTestId('work-open'))
    expect(subtasks.onOpen).toHaveBeenCalledWith('b')
  })
})

describe('revues UX et QA (fiche 264)', () => {
  it('ligne dépliée, réponse pas encore transmise : l’avis une seule fois, au pied du groupe', async () => {
    // Lancés par l'utilisateur (sans `by`) : la réponse part avec son prochain message.
    const byUser = working().map(withoutBy)
    view(byUser, info([child('a', { status: 'busy' }), child('b', { role: front })]))
    await act(async () => {})
    const group = screen.getByTestId('work-group')
    const row = screen.getAllByTestId('work-row')[1] as HTMLElement
    fireEvent.click(within(row).getByTestId('work-row-toggle'))
    expect(within(row).getByTestId('work-card')).toBeTruthy()
    expect(within(row).queryByTestId('work-relay')).toBeNull()
    const relay = within(group).getByTestId('work-group-relay')
    expect(relay.dataset['sent']).toBe('false')
    expect(plain(relay.textContent)).toBe(
      'Réponses pas encore transmises à OpenCode — elles le seront avec votre prochain message'
    )
    expect(plain(group.textContent).match(/pas encore transmise/gi)).toHaveLength(1)
  })

  it('sans pied (une ligne encore à lancer) : la ligne dépliée garde sa transmission', async () => {
    view(
      [
        { kind: 'user', id: 1, text: 'Découpe' },
        proposal(2, 'API', 'k-api'),
        proposal(3, 'Page', 'k-page', 'pending'),
        withoutBy(started(4, 'a', 'k-api')),
        report(5, 'a')
      ],
      info([child('a')])
    )
    await act(async () => {})
    expect(screen.queryByTestId('work-group-relay')).toBeNull()
    const row = screen.getByTestId('work-row')
    fireEvent.click(within(row).getByTestId('work-row-toggle'))
    expect(plain(within(row).getByTestId('work-relay').textContent)).toBe(
      'Pas encore transmise à OpenCode — elle le sera avec votre prochain message'
    )
  })

  it('réveil posé avant la dernière réponse : il la porte, « Réponses transmises » (revue UX, fiche 266)', async () => {
    const actions = childActions()
    const byAgent = working().map((item) =>
      item.kind === 'child-started' ? { ...item, by: 'agent' as const } : item
    )
    view(
      [
        ...byAgent.filter((item) => item.kind !== 'child-report'),
        {
          kind: 'user',
          id: 8,
          text: 'All tasks replied…',
          from: { kind: 'wake' },
          at: T0 + 70_000
        },
        report(9, 'a'),
        report(10, 'b')
      ],
      info([child('a'), child('b', { role: front })], { actions })
    )
    const relay = within(screen.getByTestId('work-group-merge')).getByTestId('work-group-relay')
    expect(plain(relay.textContent)).toBe('Réponses transmises à OpenCode')
  })

  it('fiche 329 : « Demander à l’agent de fusionner » les travaux finis qui ont une branche', async () => {
    const actions = childActions()
    view(
      [...working(), report(9, 'a')],
      info([child('a'), child('b', { role: front }), child('c')], { actions })
    )
    const foot = await screen.findByTestId('work-group-merge')
    const ask = within(foot).getByTestId('ask-merge')
    expect(plain(ask.textContent)).toBe('Demander à l’agent de fusionner')
    fireEvent.click(ask)
    await waitFor(() => expect(ask.dataset['state']).toBe('sent'))
    expect(actions.askMerge).toHaveBeenCalledWith(['a', 'b'])
    expect(plain(ask.textContent)).toBe('Consigne envoyée à l’agent')
    // Bobine ne fusionne plus : aucun autre bouton de fusion dans la carte.
    expect(screen.queryByTestId('subtasks-merge-start')).toBeNull()
  })

  it('fiche 329 : sans travail fini avec une branche, pas de « Demander à l’agent de fusionner »', async () => {
    view(
      working(),
      info([child('a', { status: 'busy' }), withoutBranch(child('b', { role: front }))], {
        actions: childActions()
      })
    )
    await act(async () => {})
    expect(screen.queryByTestId('ask-merge')).toBeNull()
  })

  it('fiche 329 : refus du main (pas de worktree) : dit, le bouton redevient utilisable', async () => {
    const actions = childActions()
    actions.askMerge.mockRejectedValueOnce(new Error('pas de worktree'))
    const subtasks = info([child('a'), child('b', { role: front })], { actions })
    view([...working(), report(9, 'a')], subtasks)
    const ask = await screen.findByTestId('ask-merge')
    fireEvent.click(ask)
    await waitFor(() => expect(subtasks.onWarn).toHaveBeenCalled())
    expect((ask as HTMLButtonElement).disabled).toBe(false)
  })

  it('ligne et carte retiennent le fil sous le pointeur : la ligne dépliée ne remonte pas (fiche 266)', async () => {
    view(working(), info([child('a', { status: 'busy' }), child('b', { role: front })]))
    await act(async () => {})
    const rows = screen.getAllByTestId('work-row')
    expect(rows.every((r) => r.closest('[data-scroll-hold]') === r)).toBe(true)
    fireEvent.click(within(rows[1] as HTMLElement).getByTestId('work-row-toggle'))
    expect(within(rows[1] as HTMLElement).getByTestId('work-card').dataset['scrollHold']).toBe('')
  })

  it('après le réveil de l’agent : « Réponses transmises » (revue UX, fiche 266)', async () => {
    const actions = childActions()
    view(
      [
        ...working(),
        report(9, 'a'),
        {
          kind: 'user',
          id: 10,
          text: 'All tasks replied…',
          from: { kind: 'wake' },
          at: T0 + 70_000
        },
        { kind: 'agent', id: 11, text: 'Je reprends.' }
      ],
      info([child('a'), child('b', { role: front })], { actions })
    )
    const relay = within(screen.getByTestId('work-group-merge')).getByTestId('work-group-relay')
    expect(plain(relay.textContent)).toBe('Réponses transmises à OpenCode')
  })

  it('tous en lecture seule : pas de « Voir les modifications » (fiche 272, recette)', async () => {
    const reader = { ...front, name: 'reader', label: 'Relecteur', readOnly: true as const }
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Découpe' },
      proposal(2, 'API', 'k-api'),
      proposal(3, 'Page', 'k-page'),
      started(4, 'a', 'k-api', { role: reader }),
      started(5, 'b', 'k-page', { role: reader }),
      report(6, 'a'),
      report(7, 'b')
    ]
    const actions = childActions()
    view(
      items,
      info([child('a', { role: reader }), child('b', { role: reader })], {
        actions,
        onShowChanges: vi.fn()
      })
    )
    await act(async () => {})
    expect(screen.queryByTestId('work-group-changes')).toBeNull()
  })

  it('lancement refusé (appel caché derrière la carte) : « pas lancé », la raison en infobulle', async () => {
    const accepted = proposal(2, 'API', 'k-api') as Extract<TranscriptItem, { kind: 'elicitation' }>
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Découpe' },
      {
        kind: 'tool',
        id: 3,
        toolCallId: 'c1',
        title: 'start_child',
        status: 'failed',
        content: [{ type: 'content', content: { type: 'text', text: 'Could not start: git lock' } }]
      } as unknown as TranscriptItem,
      { ...accepted, prompt: { ...accepted.prompt, toolCallId: 'c1' } } as TranscriptItem
    ]
    view(items, info([]))
    await act(async () => {})
    const state = screen.getByTestId('proposal-state')
    expect(state.textContent).toBe('pas lancé')
    expect(state.getAttribute('title')).toBe('Could not start: git lock')
  })
})

describe('anciennes conversations : comme avant (fiche 264)', () => {
  it('lancements sans clé : « Sous-tâches », lancement, compte rendu, à leur place', async () => {
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Découpe' },
      started(2, 'a', '', { card: undefined }),
      report(3, 'a'),
      {
        kind: 'children-merge',
        id: 4,
        runId: 'run',
        base: 'main',
        rows: [{ childId: 'a', title: 'Travail a', state: 'merged' }]
      }
    ]
    view(items, info([child('a')], { actions: childActions() }))
    expect(screen.getByTestId('child-started')).toBeTruthy()
    expect(screen.getByTestId('child-report')).toBeTruthy()
    expect(screen.getByTestId('subtasks')).toBeTruthy()
    expect(screen.queryByTestId('work-group')).toBeNull()
    expect(screen.queryByTestId('work-card')).toBeNull()
    // Fiche 329 : l'ancienne fusion, une ligne inerte à sa place, sans bouton.
    const legacy = screen.getByTestId('legacy-merge')
    expect(plain(legacy.textContent)).toBe(
      'Fusion faite par une ancienne version de Bobine : 1 branche dans main.'
    )
    expect(legacy.querySelector('button')).toBeNull()
  })
})

describe('travail fini dont la réponse attend, activité de la ligne (maquette rc4)', () => {
  /** « API » lancée (fille `a`), « Page » encore proposée. */
  const oneLeft = (): TranscriptItem[] => [
    { kind: 'user', id: 1, text: 'Découpe' },
    proposal(2, 'API', 'k-api'),
    proposal(3, 'Page', 'k-page', 'pending'),
    started(4, 'a', 'k-api')
  ]

  it('réponse remise à la fin de celle de l’agent : « a répondu », compté même avec une proposition', async () => {
    view(oneLeft(), info([child('a')], { motherBusy: true }))
    await act(async () => {})
    const group = screen.getByTestId('work-group')
    expect(within(group).getByTestId('work-group-title').textContent).toBe('2 travaux proposés')
    expect(within(group).getByTestId('work-group-counts').textContent).toBe('· 1 a répondu')
    const state = within(group).getByTestId('work-row-state')
    expect(state.dataset['state']).toBe('pending')
    expect(state.textContent).toBe('a répondu')
    expect(plain(state.getAttribute('title'))).toBe(
      'Sa réponse s’affichera à la fin de la réponse d’OpenCode.'
    )
    // Dépliée : la précision, dans la ligne.
    fireEvent.click(within(group).getByTestId('work-row-toggle'))
    expect(plain(within(group).getByTestId('work-no-answer').textContent)).toBe(
      'Sa réponse s’affichera à la fin de la réponse d’OpenCode.'
    )
  })

  it('en anglais : « replied », « 1 replied »', async () => {
    const i18next = (await import('i18next')).default
    await i18next.changeLanguage('en')
    try {
      view(oneLeft(), info([child('a')], { motherBusy: true }))
      await act(async () => {})
      expect(screen.getByTestId('work-group-counts').textContent).toBe('· 1 replied')
      expect(screen.getByTestId('work-row-state').textContent).toBe('replied')
    } finally {
      await i18next.changeLanguage('fr')
    }
  })

  it('activité : chemin relatif au dossier du travail, chemin complet en infobulle', async () => {
    let emit: ((e: unknown) => void) | undefined
    window.api.agent = {
      onEvent: (listener: (e: unknown) => void) => {
        emit = listener
        return () => {}
      },
      cancel: vi.fn()
    } as unknown as Window['api']['agent']
    view(oneLeft(), info([child('a', { status: 'busy', workspace: '/private/tmp/wt/a' })]))
    await act(async () => {})
    act(() =>
      emit?.({
        conversationId: 'a',
        event: {
          type: 'update',
          update: {
            sessionUpdate: 'tool_call',
            toolCallId: 't1',
            title: 'edit',
            kind: 'edit',
            status: 'in_progress',
            locations: [{ path: '/private/tmp/wt/a/README.md' }]
          }
        }
      })
    )
    const activity = await screen.findByTestId('work-row-activity')
    expect(activity.textContent).toBe('Modification de README.md')
    expect(activity.getAttribute('title')).toBe('/private/tmp/wt/a/README.md')
  })
})

/**
 * Remplaçants des vérifications de composant de `e2e/suites/filles.mjs` (n° 40, 42, 43) et
 * `filles-tech-lead.mjs` (n° 10). Le redémarrage réel (consigne relue du disque) reste e2e.
 */
describe('cartes de travaux — remplaçants des e2e', () => {
  it('consigne initiale et message de l’agent : repliés par défaut, sur la ligne du bon travail (filles n° 40, 42, 43)', async () => {
    const items: TranscriptItem[] = [
      ...working(),
      {
        kind: 'child-instruction',
        id: 9,
        childId: 'b',
        title: 'Page',
        prompt: 'Ajoute un test',
        at: T0
      },
      report(10, 'b', { at: T0 + 120_000 })
    ]
    view(items, info([child('a', { status: 'busy' }), child('b', { role: front })]))
    await act(async () => {})
    const [rowA, rowB] = screen.getAllByTestId('work-row') as HTMLElement[]
    if (!rowA || !rowB) throw new Error('lignes absentes')
    fireEvent.click(within(rowB).getByTestId('work-row-toggle'))
    const brief = within(rowB).getByTestId('work-brief') as HTMLDetailsElement
    const note = within(rowB).getByTestId('work-note') as HTMLDetailsElement
    expect(brief.open).toBe(false)
    expect(note.open).toBe(false)
    expect(within(rowB).getByTestId('work-note-text').textContent).toBe('Ajoute un test')
    // Pas sur l'autre travail.
    fireEvent.click(within(rowA).getByTestId('work-row-toggle'))
    expect(within(rowA).queryByTestId('work-note')).toBeNull()
  })
})

describe('carte de groupe : une seule action pleine (fiche 311, 12)', () => {
  const rows = (...states: string[]): TranscriptItem[] => [
    { kind: 'user', id: 1, text: 'Découpe' },
    ...states.map((state, i) => proposal(i + 2, `T${i}`, `k-${i}`, state))
  ]

  it('« Tout lancer » affiché : la carte le dit (les « Lancer » des lignes passent en contour)', async () => {
    view(rows('pending', 'pending'), info([]))
    await act(async () => {})
    const group = screen.getByTestId('work-group')
    expect(within(group).getByTestId('work-group-start-all')).toBeTruthy()
    expect(group.classList.contains('start-all')).toBe(true)
    // Mêmes boutons et libellés qu'avant : seule leur allure change.
    expect(within(group).getAllByTestId('proposal-start')).toHaveLength(2)
    expect(within(group).getAllByTestId('proposal-here')).toHaveLength(2)
  })

  it('une seule ligne à lancer : pas de « Tout lancer », son « Lancer » reste plein', async () => {
    view(rows('pending', 'decline'), info([]))
    await act(async () => {})
    const group = screen.getByTestId('work-group')
    expect(within(group).queryByTestId('work-group-start-all')).toBeNull()
    expect(group.classList.contains('start-all')).toBe(false)
  })
})

describe('carte de groupe : CSS (fiche 311, 12)', () => {
  it('« Lancer » en contour et « Faire ici » en texte seul, seulement avec « Tout lancer »', async () => {
    const { default: css } = await import('../../work-card.css?raw')
    // Règles relues dans la feuille (jsdom ne lit pas `var()` dans les raccourcis `background`).
    const flat = css.replace(/\s+/g, ' ')
    const block = (selector: string) => {
      const at = flat.indexOf(selector)
      return at < 0 ? '' : flat.slice(at, flat.indexOf('}', at))
    }
    const launch = block(
      ".work-group.start-all .proposal-actions .btn.primary:not(:disabled):not([aria-disabled='true']) {"
    )
    expect(launch).toContain('background: var(--surface);')
    expect(launch).toContain('background-image: none;')
    expect(launch).toContain('border-color: var(--border);')
    const hover = block(
      ".work-group.start-all .proposal-actions .btn.primary:hover:not(:disabled):not([aria-disabled='true']) {"
    )
    expect(hover).toContain('border-color: var(--border-strong);')
    expect(launch).toContain('transition:')
    const { default: motion } = await import('../../motion.css?raw')
    expect(motion).toMatch(
      /prefers-reduced-motion: reduce\) \{\s*\.work-group\.start-all \.proposal-actions \.btn\.primary:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{\s*transition: none;/
    )
    expect(
      block(".work-group.start-all .proposal-actions [data-testid='proposal-here'] {")
    ).toContain('border-color: transparent;')
    // Aucune autre règle ne change l'action principale des lignes hors de « Tout lancer ».
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('}')
      .map((rule: string) => (rule.split('{')[0] ?? '').replace(/\s+/g, ' ').trim())
    const primaries = selectors.filter(
      (sel: string) => sel.includes('proposal-actions') && sel.includes('.btn.primary')
    )
    expect(primaries.length).toBeGreaterThan(0)
    for (const sel of primaries) expect(sel).toContain('.start-all')
  })
})

describe('carte de groupe : titres alignés sans pictogramme de rôle (seconde revue UI de la fiche 311)', () => {
  it('un travail sans rôle garde la place de l’avatar, décorative', async () => {
    view(
      [
        { kind: 'user', id: 1, text: 'Découpe' },
        proposal(2, 'API', 'k-api', 'pending'),
        proposal(3, 'Page', 'k-page', 'pending')
      ],
      info([])
    )
    await act(async () => {})
    for (const title of screen.getAllByTestId('proposal-title')) {
      const space = title.querySelector('[data-testid=proposal-avatar-space]')
      expect(space).toBeTruthy()
      expect(space?.getAttribute('aria-hidden')).toBe('true')
      expect(title.firstElementChild?.nextElementSibling).toBe(space)
    }
  })

  it('la méta part de la verticale du titre : chevron 14 + 4 + avatar 22 + 4 = 44 px', async () => {
    const { default: roles } = await import('../../roles.css?raw')
    const { default: styles } = await import('../../styles.css?raw')
    const flat = (css: string) => css.replace(/\s+/g, ' ')
    const rule = (css: string, sel: string) => {
      const f = flat(css)
      const at = f.indexOf(` ${sel} {`)
      return at < 0 ? '' : f.slice(at, f.indexOf('}', at))
    }
    expect(rule(roles, '.proposal-avatar-space')).toContain('width: 22px;')
    expect(rule(roles, '.role-avatar.s22')).toContain('--role-size: 22px;')
    expect(rule(styles, '.proposal-title')).toContain('gap: 4px;')
    expect(rule(roles, '.proposal-role')).toContain('margin: 2px 0 0 44px;')
    expect(14 + 4 + 22 + 4).toBe(44)
  })
})
