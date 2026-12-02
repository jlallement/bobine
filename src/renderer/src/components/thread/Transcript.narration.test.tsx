import * as Tooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import { render as testingRender, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { Transcript } from './Transcript'

/** Fil regroupé pendant un tour (fiche 313) : rendu des règles 1 à 6. */
function render(ui: ReactNode) {
  return testingRender(ui, { wrapper: Tooltip.Provider })
}

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>
const command = (id: number, extra: Partial<ToolItem> = {}): ToolItem => ({
  kind: 'tool',
  id,
  toolCallId: `t${id}`,
  title: `rg -n useThread src/module-${id}`,
  toolKind: 'execute',
  status: 'completed',
  content: [],
  locations: [],
  ...extra
})
const say = (id: number, text: string): TranscriptItem => ({ kind: 'agent', id, text })
const noop = () => {}
const view = (items: TranscriptItem[], extra: { streaming?: boolean; findQuery?: string } = {}) => (
  <Transcript items={items} onRespondPermission={noop} onRespondElicitation={noop} {...extra} />
)

/** Un tour : intro, puis « Je regarde le module N. » et sa commande, `n` fois ; une en échec. */
function narrated(n: number, failed = 0): TranscriptItem[] {
  const items: TranscriptItem[] = [
    { kind: 'user', id: 1, text: 'Trouve les appels.' },
    say(2, 'Je fais le tour des modules.')
  ]
  for (let i = 1; i <= n; i++) {
    items.push(say(100 + i, `Je regarde le module ${i}.`))
    items.push(command(200 + i, i === failed ? { status: 'failed' } : {}))
  }
  return items
}

describe('fil regroupé pendant un tour (fiche 313)', () => {
  it('règles 1, 2, 4 : une ligne, la dernière phrase lisible, l’échec dit', () => {
    const items = [...narrated(5, 3), say(9, '## Bilan\n\nCinq modules vus.')]
    render(view(items))
    const group = screen.getByTestId('tool-group')
    expect(screen.getAllByTestId('tool-group')).toHaveLength(1)
    expect(screen.getByTestId('tool-group-summary').textContent).toBe(
      '5 commandes · Je regarde le module 5.'
    )
    expect(group.textContent).toContain('1 échec')
    // Au dépliage, chaque phrase à sa place, celles d'avant le premier outil comprises (F22).
    expect(
      within(group)
        .getAllByTestId('tool-group-narration')
        .map((n) => n.textContent)
    ).toEqual([
      'Je fais le tour des modules.',
      'Je regarde le module 1.',
      'Je regarde le module 2.',
      'Je regarde le module 3.',
      'Je regarde le module 4.',
      'Je regarde le module 5.'
    ])
    // Règle 3 : la réponse du tour reste dans le fil.
    expect(
      screen.getByRole('heading', { name: 'Bilan' }).closest('[data-testid=tool-group]')
    ).toBeNull()
  })

  it('règle 1 : la phrase qui s’écrit reste dehors, et entre une fois suivie d’une commande', () => {
    const items = narrated(3)
    const writing = say(150, 'Je regarde le module 4.')
    const { rerender } = render(view([...items, writing], { streaming: true }))
    expect(
      screen.getByText('Je regarde le module 4.').closest('[data-testid=tool-group]')
    ).toBeNull()
    expect(screen.getByTestId('tool-group-summary').textContent).toBe(
      '3 commandes · Je regarde le module 3.'
    )
    rerender(
      view([...items, writing, command(250, { status: 'in_progress' })], { streaming: true })
    )
    expect(screen.getByTestId('tool-group-summary').textContent).toBe(
      '4 commandes · Je regarde le module 4.'
    )
  })

  it('règle 2 : sans phrase, rien d’autre sur la ligne (F23) ; réflexions repliées au dépliage', () => {
    render(
      view(
        [
          { kind: 'user', id: 1, text: 'Va.' },
          command(2),
          { kind: 'thought', id: 3, text: 'Il faut vérifier le module 4.' },
          command(4, { status: 'in_progress' })
        ],
        { streaming: true }
      )
    )
    // L'outil en cours est nommé par l'indicateur sous le fil, pas une seconde fois ici (F23).
    expect(screen.getByTestId('tool-group-summary').textContent).toBe('2 commandes')
    const thought = screen.getByTestId('tool-group-thought')
    expect(thought.tagName).toBe('DETAILS')
    expect((thought as HTMLDetailsElement).open).toBe(false)
  })

  it('règle 3 : une question, un texte long ou la phrase d’avant une carte restent dehors', () => {
    const pending = command(30, {
      permission: { requestId: 'r', options: [], state: 'pending' }
    })
    render(
      view(
        [
          ...narrated(2),
          say(10, 'Faut-il aussi parcourir les tests ?'),
          command(11),
          command(12),
          say(13, 'Le module 9 garde un cache périmé : je le supprime.'),
          pending
        ],
        { streaming: true }
      )
    )
    for (const text of [
      'Faut-il aussi parcourir les tests ?',
      'Le module 9 garde un cache périmé : je le supprime.'
    ])
      expect(screen.getByText(text).closest('[data-testid=tool-group]')).toBeNull()
    expect(screen.getAllByTestId('tool-group')).toHaveLength(2)
  })

  it('règle 5 : la commande autorisée par une carte reste seule, avec sa réponse', () => {
    const allowed = command(20, {
      title: 'rm -rf src/module-9/.cache',
      permission: {
        requestId: 'r',
        options: [],
        state: { optionId: 'allow', kind: 'allow_once', name: 'Autoriser une fois' }
      }
    })
    render(
      view([
        ...narrated(3),
        allowed,
        say(21, 'Je regarde le module 10.'),
        command(22),
        say(23, 'Fini.')
      ])
    )
    const answer = screen.getByTestId('permission-answer')
    expect(answer.textContent).toContain('Autoriser une fois')
    expect(answer.closest('[data-testid=tool-group]')).toBeNull()
  })

  it('règle 6 : la recherche ouvre le groupe quand une phrase repliée correspond', () => {
    const items = [...narrated(4), say(9, 'Fini.')]
    // Recherche d'un texte hors du groupe (la réponse) : il reste replié.
    const { rerender } = render(view(items, { findQuery: 'Fini' }))
    const details = screen.getByTestId('tool-group').querySelector('details') as HTMLDetailsElement
    expect(details.open).toBe(false)
    // Insensible à la casse et aux accents, comme la barre de recherche (fiche 086).
    rerender(view(items, { findQuery: 'MÔDULE 2' }))
    expect(details.open).toBe(true)
  })

  it('revue, point 1 : tour arrêté au milieu des commandes — groupe entier', () => {
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Va.', at: 1000 },
      command(2),
      { kind: 'agent', id: 3, text: 'Je regarde le module 3.', at: 9000 },
      command(4),
      { kind: 'agent', id: 5, text: 'Je regarde le module 5.', at: 9000 },
      command(6, { status: 'cancelled' }),
      { kind: 'notice', id: 7, level: 'info', message: { key: 'transcript.notice.cancelled' } }
    ]
    render(
      <Transcript
        items={items}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation: noop }}
      />
    )
    expect(screen.getAllByTestId('tool-group')).toHaveLength(1)
    expect(screen.getByTestId('tool-group').dataset['count']).toBe('3')
    expect(
      screen.getByText('Je regarde le module 5.').closest('[data-testid=tool-group]')
    ).not.toBeNull()
  })

  it('revue, point 4, et F23 : la commande en cours n’est dite qu’une fois', () => {
    const base = narrated(2)
    // Juste après sa phrase : la phrase.
    const { rerender } = render(
      view(
        [...base, say(150, 'Je regarde le module 3.'), command(250, { status: 'in_progress' })],
        {
          streaming: true
        }
      )
    )
    expect(screen.getByTestId('tool-group-summary').textContent).toBe(
      '3 commandes · Je regarde le module 3.'
    )
    // D'autres commandes depuis : la commande en cours.
    rerender(
      view(
        [
          ...base,
          say(150, 'Je regarde le module 3.'),
          command(250),
          command(251, { status: 'in_progress' })
        ],
        { streaming: true }
      )
    )
    // Chasse UX, F23 : la commande en cours n'est dite qu'une fois, par l'indicateur sous le fil
    // (`WorkingIndicator`) ; la ligne du groupe en cours n'en dit rien, sans « — ».
    const line = screen.getByTestId('tool-group-summary').textContent ?? ''
    expect(line).toBe('4 commandes')
    // Un groupe plus ancien qui a encore une commande en cours la nomme, avec le même séparateur.
    rerender(
      view(
        [
          { kind: 'user', id: 1, text: 'Va.' },
          command(249),
          command(250, { status: 'in_progress' }),
          say(151, 'Le module 4 est plus long, je regarde à part :\n\n- a\n- b'),
          command(252),
          command(253)
        ],
        { streaming: true }
      )
    )
    const [older] = screen.getAllByTestId('tool-group-summary')
    expect(older?.textContent).toBe('2 commandes · rg -n useThread src/module-250')
  })

  it('revue, points 5 et 6 : rien de vide sur la ligne ni au dépliage ; la phrase en infobulle', () => {
    render(
      view([
        ...narrated(1),
        say(150, '\u200b'),
        command(250),
        { kind: 'thought', id: 151, text: '  ' },
        command(251),
        say(152, 'Je regarde le module 2.'),
        command(252),
        say(153, 'Fini.')
      ])
    )
    const said = screen.getByTestId('tool-group-said')
    expect(said.textContent).toBe(' · Je regarde le module 2.')
    expect(said.getAttribute('title')).toBe('Je regarde le module 2.')
    expect(screen.getAllByTestId('tool-group-narration').map((n) => n.textContent)).toEqual([
      'Je fais le tour des modules.',
      'Je regarde le module 1.',
      'Je regarde le module 2.'
    ])
    expect(screen.queryAllByTestId('tool-group-thought')).toHaveLength(0)
  })

  it('seconde revue, B : la réponse datée garde sa durée et sa copie, hors du groupe', () => {
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Va.', at: 1000 },
      command(2),
      command(3),
      { kind: 'agent', id: 4, text: 'C’est fait, tout est vert.', at: 9000 },
      command(5, { late: true }),
      command(6, { late: true })
    ]
    // Fil en lecture seule (côte à côte) : pas de pied, la durée au survol.
    render(view(items))
    const reply = screen.getByText('C’est fait, tout est vert.')
    expect(reply.closest('[data-testid=tool-group]')).toBeNull()
    const group = reply.closest('.msg-agent-group') as HTMLElement
    expect(within(group).getByTestId('copy-reply')).toBeTruthy()
    expect(group.textContent).toContain('8 s')
  })

  it('seconde revue, D : outils en parallèle — la ligne ne revient pas à la phrase', () => {
    const head = narrated(1)
    const said = say(150, 'Je lance les trois recherches.')
    const line = () => screen.getByTestId('tool-group-summary').textContent ?? ''
    const run = { status: 'in_progress' as const }
    // Deux appels partis ensemble (OpenCode) : la phrase reste.
    const { rerender } = render(
      view([...head, said, command(251, run), command(252, run)], { streaming: true })
    )
    expect(line()).toContain('Je lance les trois recherches.')
    // Le second finit d'abord : toujours la phrase.
    rerender(view([...head, said, command(251, run), command(252)], { streaming: true }))
    expect(line()).toContain('Je lance les trois recherches.')
    // Le premier finit, un troisième part : la phrase s'efface, une fois pour toutes (la commande
    // en cours est dite par l'indicateur sous le fil, F23).
    rerender(
      view([...head, said, command(251), command(252), command(253, run)], { streaming: true })
    )
    expect(line()).toBe('4 commandes')
    rerender(
      view([...head, said, command(251), command(252), command(253, run), command(254, run)], {
        streaming: true
      })
    )
    expect(line()).not.toContain('Je lance les trois recherches.')
  })

  it('troisième passe, 4 : fini sur des commandes — groupe entier, bilan après le groupe', () => {
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Va.', at: 1000 },
      command(2),
      { kind: 'agent', id: 3, text: 'Je regarde le module 3.', at: 9000 },
      command(4),
      { kind: 'agent', id: 5, text: 'Je regarde le module 5.', at: 9000 },
      command(6)
    ]
    const { container } = render(
      <Transcript
        items={items}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation: noop }}
      />
    )
    expect(screen.getAllByTestId('tool-group')).toHaveLength(1)
    expect(screen.getByTestId('tool-group').dataset['count']).toBe('3')
    expect(container.querySelectorAll('.msg-agent')).toHaveLength(0)
    const foot = screen.getByTestId('turn-summary')
    expect(foot.closest('[data-testid=tool-group]')).toBeNull()
    expect(
      screen.getByTestId('tool-group').compareDocumentPosition(foot) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('troisième passe, 3 : en parallèle, une phrase dépassée ne revient pas sur la ligne', () => {
    const head = narrated(1)
    const said = say(150, 'Je lis les deux fichiers.')
    const line = () => screen.getByTestId('tool-group-summary').textContent ?? ''
    const run = { status: 'in_progress' as const }
    const { rerender } = render(
      view([...head, said, command(251, run), command(252, run)], { streaming: true })
    )
    expect(line()).toContain('Je lis les deux fichiers.')
    rerender(view([...head, said, command(251), command(252, run)], { streaming: true }))
    expect(line()).not.toContain('Je lis les deux fichiers.')
    // Plus rien ne tourne, le tour continue : la ligne garde son seul compte.
    rerender(view([...head, said, command(251), command(252)], { streaming: true }))
    expect(line()).toBe('3 commandes')
    // Contre-revue, 1 : le tour fini, la dernière phrase revient sur la ligne (règle 2) ; un seul
    // changement, à la fin du tour.
    rerender(view([...head, said, command(251), command(252)]))
    expect(line()).toBe('3 commandes · Je lis les deux fichiers.')
  })

  it('contre-revue, 1 : un groupe plus ancien garde sa dernière phrase pendant le tour', () => {
    const items: TranscriptItem[] = [
      ...narrated(1),
      say(150, 'Je passe aux modules suivants (2–4).'),
      command(252),
      command(253),
      command(254),
      say(
        155,
        'Voici un constat d’étape, qui dépasse largement les cent caractères permis pour une narration de groupe.'
      ),
      command(256),
      command(257, { status: 'in_progress' })
    ]
    render(view(items, { streaming: true }))
    const lines = screen.getAllByTestId('tool-group-summary').map((l) => l.textContent)
    expect(lines[0]).toBe('4 commandes · Je passe aux modules suivants (2–4).')
  })
})
