import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { turnDuration } from '../../time'
import { describe, expect, it, vi } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { Transcript } from './Transcript'
import { SubagentWorkContext } from '../../subagent-work'

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>
const subagent = (id: number, extra: Partial<ToolItem> = {}): ToolItem => ({
  kind: 'tool',
  id,
  toolCallId: `s${id}`,
  title: `Running subagent: tâche ${id}`,
  toolKind: 'other',
  status: 'completed',
  content: [],
  locations: [],
  subagent: { type: 'explore', task: `Tâche ${id}` },
  ...extra
})

const view = (items: TranscriptItem[], onRespond = vi.fn()) =>
  render(
    <Transcript items={items} onRespondPermission={onRespond} onRespondElicitation={vi.fn()} />
  )

describe('Carte « Sous-agents » (fiche 117)', () => {
  it('coût nul en monnaie : « coût inconnu », jamais « ≈ 0,00 $US » (fiche 266)', () => {
    const run = { startedAt: 1000, endedAt: 9000, cost: { amount: 0, currency: 'USD' } }
    view([
      { kind: 'user', id: 1, text: 'Explore' },
      subagent(2, { subagentRun: run }),
      subagent(3, { subagentRun: run })
    ])
    expect(screen.getByTestId('subagents-cost').textContent).toBe('coût inconnu')
    expect(screen.getAllByTestId('subagent-meta')[0]?.textContent).toContain('coût inconnu')
  })

  it('sous-agents consécutifs : une carte, une ligne chacun, comptes et coût total', () => {
    view([
      { kind: 'user', id: 1, text: 'Explore' },
      subagent(2, {
        status: 'in_progress',
        subagentRun: {
          startedAt: Date.now() - 12_000,
          cost: { amount: 0.0021, currency: 'bobcoins' }
        }
      }),
      subagent(3, {
        content: [
          {
            type: 'content',
            content: { type: 'text', text: '<task_result>\nTrois **fichiers**.\n</task_result>' }
          }
        ],
        subagentRun: {
          startedAt: 1000,
          endedAt: 9000,
          cost: { amount: 0.002, currency: 'bobcoins' }
        }
      })
    ])
    const card = screen.getByTestId('subagents')
    expect(screen.getAllByTestId('subagents')).toHaveLength(1)
    expect(card.textContent).toContain('Sous-agents')
    expect(screen.getByTestId('subagents-counts').textContent).toBe('· 1 en cours, 1 fini')
    expect(screen.getByTestId('subagents-cost').textContent).toBe('0,0041 Bobcoins')
    const rows = within(card).getAllByTestId('subagent')
    expect(rows.map((r) => r.dataset.status)).toEqual(['in_progress', 'completed'])
    expect(rows[0]?.textContent).toMatch(/explore\s*Tâche 2/)
    expect(within(rows[0] as HTMLElement).getByTestId('subagent-meta').textContent).toMatch(
      /^1[23] s0,0021 Bobcoins$/
    )
    expect(within(rows[1] as HTMLElement).getByTestId('subagent-meta').textContent).toBe(
      '8 s0,002 Bobcoins'
    )
    // « Réponse » déplie la consigne et la réponse mise en forme, sans les balises.
    const second = rows[1] as HTMLDetailsElement
    fireEvent.click(within(second).getByTestId('subagent-toggle'))
    expect(second.open).toBe(true)
    const answer = within(second).getByTestId('subagent-answer')
    expect(answer.innerHTML).toContain('<strong>fichiers</strong>')
    expect(answer.innerHTML).not.toContain('task_result')
  })

  it('un sous-agent seul a la même carte ; un texte ou un outil sépare deux cartes', () => {
    view([
      subagent(1),
      { kind: 'agent', id: 2, text: 'Puis…' },
      subagent(3),
      { ...subagent(4), subagent: undefined, title: 'Outil', toolKind: 'read' } as ToolItem,
      subagent(5)
    ])
    const cards = screen.getAllByTestId('subagents')
    expect(cards).toHaveLength(3)
    expect(cards[0]?.textContent).toContain('Sous-agent')
    expect(cards[0]?.textContent).not.toContain('Sous-agents')
    expect(cards.map((c) => c.dataset.count)).toEqual(['1', '1', '1'])
  })

  it('autorisation en attente : sous la carte, avec la consigne ; coûts d’unités différentes : pas de total', () => {
    const onRespond = vi.fn()
    view(
      [
        subagent(1, {
          status: 'pending',
          permission: {
            requestId: 'r1',
            options: [{ optionId: 'allow', name: 'Allow once', kind: 'allow_once' }],
            state: 'pending'
          }
        }),
        subagent(2, { subagentRun: { cost: { amount: 1, currency: 'USD' } } }),
        subagent(3, { subagentRun: { cost: { amount: 1, currency: 'bobcoins' } } })
      ],
      onRespond
    )
    expect(screen.getByTestId('subagents-counts').textContent).toBe('· 1 attend un accord, 2 finis')
    expect(screen.queryByTestId('subagents-cost')).toBeNull()
    const waiting = screen.getAllByTestId('subagent')[0] as HTMLElement
    expect(waiting.dataset.status).toBe('waiting')
    expect(within(waiting).queryByTestId('subagent-toggle')).toBeNull()
    const permission = screen.getByTestId('permission')
    expect(permission.textContent).toContain('Lancer ce sous-agent\u00a0?')
    expect(permission.textContent).toContain('Tâche 1')
    expect(screen.getByTestId('subagents').contains(permission)).toBe(false)
    fireEvent.click(within(permission).getByText('Autoriser une fois'))
    expect(onRespond).toHaveBeenCalledWith('r1', 'allow')
  })

  // Remplace `e2e/suites/subagents.mjs` n° 11 : le travail reçu en direct, rien à rejouer.
  it('OpenCode 2 : son travail reçu en direct sous la carte, sans « Voir son travail »', () => {
    view([
      { kind: 'user', id: 1, text: 'Explore' },
      subagent(2, {
        subagentRun: { startedAt: 1000, endedAt: 4000, sessionId: 'ses-enfant' },
        work: [
          {
            kind: 'tool',
            id: 21,
            toolCallId: 'w1',
            title: 'Lire src/app.ts',
            toolKind: 'read',
            status: 'completed',
            content: [],
            locations: [{ path: '/projet/src/app.ts' }]
          },
          { kind: 'agent', id: 22, text: 'Trois fichiers lus.' }
        ]
      })
    ])
    const row = screen.getByTestId('subagent') as HTMLDetailsElement
    fireEvent.click(within(row).getByTestId('subagent-toggle'))
    const work = within(row).getByTestId('subagent-work')
    expect(work.textContent).toContain('Trois fichiers lus.')
    expect(within(work).getAllByTestId('tool')).toHaveLength(1)
    expect(within(row).queryByTestId('subagent-work-show')).toBeNull()
  })

  it('arrière-plan fini sans réponse lisible (fiche 303) : dit tel quel ; avec réponse ou en cours : rien', () => {
    const background = (id: number, run: Record<string, unknown>) =>
      subagent(id, {
        subagentRun: { startedAt: 1000, sessionId: `ses_${id}`, background: true, ...run }
      })
    view([
      { kind: 'user', id: 1, text: 'Explore' },
      background(2, { endedAt: 9000 }),
      background(3, { endedAt: 9000, answer: 'Rapport.' }),
      background(4, {})
    ])
    const rows = within(screen.getByTestId('subagents')).getAllByTestId('subagent')
    const note = (row: HTMLElement | undefined) => {
      fireEvent.click(within(row as HTMLElement).getByTestId('subagent-toggle'))
      return within(row as HTMLElement).queryByTestId('subagent-no-answer')?.textContent
    }
    expect(note(rows[0])).toContain('Fini sans rapport lisible')
    expect(note(rows[1])).toBeUndefined()
    expect(note(rows[2])).toBeUndefined()
  })
})

describe('suivi en échec (chasse 1.4, F1)', () => {
  it('« suivi perdu », la raison dite, et « Voir son travail » pour réessayer', async () => {
    const load = vi.fn(
      async () => [{ kind: 'agent', id: 1, text: 'Mission accomplie.' }] as TranscriptItem[]
    )
    render(
      <SubagentWorkContext.Provider value={load}>
        <Transcript
          items={[
            { kind: 'user', id: 1, text: 'Lance un sous-agent dans un worktree' },
            subagent(2, {
              status: 'cancelled',
              subagentRun: {
                startedAt: 1000,
                endedAt: 9000,
                sessionId: 'ses_2',
                background: true,
                followFailed: true,
                cwd: '/tmp/essai-a'
              }
            })
          ]}
          onRespondPermission={vi.fn()}
          onRespondElicitation={vi.fn()}
        />
      </SubagentWorkContext.Provider>
    )
    // Revue UI 323 (1) : neutre, « suivi perdu », jamais « en échec » ni une croix rouge.
    expect(screen.getByTestId('subagents-counts').textContent).toContain('1 suivi perdu')
    expect(screen.getByTestId('subagents-counts').textContent).not.toContain('échec')
    const row = screen.getByTestId('subagent')
    expect(row.dataset['status']).toBe('lost')
    expect(row.querySelector('.subagent-state')?.getAttribute('aria-label')).toBe('suivi perdu')
    expect(row.querySelector('.subagent-state.failed')).toBeNull()
    // Revue UI 323 (8) : pas de réponse, pas de « Réponse » : « Détails ».
    expect(within(row).getByTestId('subagent-toggle').textContent).toBe('Détails')
    fireEvent.click(within(row).getByTestId('subagent-toggle'))
    expect(within(row).getByTestId('subagent-follow-failed').textContent).toContain(
      'Suivi impossible'
    )
    expect(within(row).queryByTestId('subagent-no-answer')).toBeNull()
    fireEvent.click(within(row).getByTestId('subagent-work-show'))
    expect(load).toHaveBeenCalledWith('s2')
    expect((await within(row).findByTestId('subagent-work')).textContent).toContain(
      'Mission accomplie.'
    )
  })
})

describe('revue UI 323 v2 (3) : même formateur de durée que le pied du tour', () => {
  it('31,6 s : « 32 s » comme le pied (arrondi), et « 32s » en anglais', async () => {
    const run = { startedAt: 1_000, endedAt: 32_600, background: true, answer: 'Fait.' }
    const show = () =>
      render(
        <Transcript
          items={[{ kind: 'user', id: 1, text: 'x' }, subagent(2, { subagentRun: run })]}
          onRespondPermission={vi.fn()}
          onRespondElicitation={vi.fn()}
        />
      )
    show()
    expect(screen.getByTestId('subagent-meta').textContent).toBe(turnDuration(31_600))
    expect(screen.getByTestId('subagent-meta').textContent).toBe('32 s')
    cleanup()
    await i18next.changeLanguage('en')
    try {
      show()
      expect(screen.getByTestId('subagent-meta').textContent).toBe('32s')
    } finally {
      await i18next.changeLanguage('fr')
    }
  })
})
