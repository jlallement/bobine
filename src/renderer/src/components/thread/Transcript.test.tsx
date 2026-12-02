import * as Tooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { fireEvent, render as testingRender, screen } from '@testing-library/react'
import { t } from 'i18next'
import { describe, expect, it, vi } from 'vitest'
import type { ConversationSummary } from '@shared/agent'
import { childProposalSchema } from '@shared/children'
import type { TranscriptItem } from '@shared/transcript'
import { Transcript } from './Transcript'

function render(ui: ReactNode) {
  return testingRender(ui, { wrapper: Tooltip.Provider })
}

// Rendus de cartes d'outils comptés (fiche 047) : la vraie carte, appelée à travers un compteur.
const renders = vi.hoisted(() => ({ tools: 0, markdown: [] as string[] }))
// Rendus des réponses comptés (fiche 261) : le pied recalculé ne refait pas le rendu d'une réponse.
vi.mock('./Markdown', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./Markdown')>()
  return {
    ...actual,
    Markdown: (props: Parameters<typeof actual.Markdown>[0]) => {
      renders.markdown.push(props.text)
      return createElement(actual.Markdown, props)
    }
  }
})
vi.mock('./ToolCall', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ToolCall')>()
  return {
    ...actual,
    ToolCall: (props: Parameters<typeof actual.ToolCall>[0]) => {
      renders.tools++
      return createElement(actual.ToolCall, props)
    }
  }
})

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>
const tool = (id: number, extra: Partial<ToolItem> = {}): ToolItem => ({
  kind: 'tool',
  id,
  toolCallId: `t${id}`,
  title: `Running Browser Type (bobine) ${id}`,
  toolKind: 'other',
  status: 'completed',
  content: [{ type: 'content', content: { type: 'text', text: `résultat ${id}` } }],
  locations: [],
  appTool: { label: `Saisit « ${id} »`, group: 'browser' },
  ...extra
})

const noop = () => {}
const view = (items: TranscriptItem[]) => (
  // Fonctions recréées à chaque rendu, comme dans l'app.
  <Transcript
    items={items}
    onRespondPermission={() => noop()}
    onRespondElicitation={() => noop()}
  />
)

describe('Transcript (fiche 047)', () => {
  it('outils consécutifs regroupés, libellés lisibles, dernière capture visible', () => {
    const image = { mimeType: 'image/png', data: 'iVBORw0KGgo=' }
    render(
      view([
        { kind: 'user', id: 1, text: 'Teste la page' },
        tool(2),
        tool(3, { images: [image] }),
        tool(4, { status: 'failed' }),
        { kind: 'agent', id: 5, text: 'Fini.' }
      ])
    )
    expect(screen.getByTestId('tool-group-summary').textContent).toBe(
      '3 actions dans le navigateur'
    )
    expect(screen.getByTestId('tool-group').textContent).toContain('1 échec')
    // Cartes dans le groupe, libellé lisible, titre de l'agent en infobulle.
    const label = screen.getByText('Saisit « 2 »')
    expect(label.getAttribute('title')).toBe('Running Browser Type (bobine) 2')
    // Une seule capture affichée, au niveau du groupe.
    expect(screen.getAllByTestId('tool-images')).toHaveLength(1)
  })

  it('arrêt après une commande en échec : l’en-tête dit l’échec et l’interruption (fiche 245, D13)', () => {
    // Recette du 2026-11-17 : `shell` en échec (arguments invalides) 28 s avant Arrêter, puis le
    // `patch` en cours, interrompu par l'arrêt.
    const { appTool: _ignored, ...base } = tool(1)
    render(
      view([
        { kind: 'user', id: 1, text: 'Ajoute une page « À propos »' },
        {
          ...base,
          id: 2,
          toolCallId: 'shell',
          title: 'shell',
          toolKind: 'execute',
          status: 'failed'
        },
        { ...base, id: 3, toolCallId: 'read', title: 'read', toolKind: 'read' },
        {
          ...base,
          id: 4,
          toolCallId: 'patch',
          title: 'patch',
          toolKind: 'edit',
          status: 'cancelled'
        }
      ])
    )
    const states = screen.getByTestId('tool-group-states').textContent?.replace(/\s+/g, ' ')
    expect(states).toContain('1 échec')
    expect(states).toContain('1 interrompu')
  })

  it('outil de l’agent : ce qu’il a fait et sur quoi, chemin relatif au dossier (fiche 107)', () => {
    const agentTool = (id: number, extra: Partial<ToolItem>): ToolItem => {
      const { appTool: _ignored, ...base } = tool(id)
      return { ...base, ...extra }
    }
    render(
      <Transcript
        items={[
          agentTool(1, {
            title: 'read',
            toolKind: 'read',
            locations: [{ path: '/depot/livres/src/books.js' }]
          }),
          agentTool(2, {
            title: 'grep',
            toolKind: 'search',
            input: { pattern: 'TODO', path: '/depot/livres/src' }
          }),
          agentTool(3, { title: 'Reading the project', toolKind: 'read' })
        ]}
        onRespondPermission={() => noop()}
        onRespondElicitation={() => noop()}
        workspace="/depot/livres"
      />
    )
    // Libellé d'un fichier en morceaux (fiche 203) : texte, dossier, nom ; lu en entier.
    const read = screen
      .getAllByTestId('tool-label')
      .find((e) => e.textContent === 'Lecture de src/books.js')
    expect(read?.getAttribute('title')).toBe('/depot/livres/src/books.js\nread')
    expect(read?.querySelector('.tool-file-dir')?.textContent).toBe('src/')
    expect(read?.querySelector('.tool-file-name')?.textContent).toBe('books.js')
    expect(screen.getByText('Recherche « TODO »').getAttribute('title')).toBe(
      'TODO\n/depot/livres/src\ngrep'
    )
    // Sans cible : le titre de l'agent.
    expect(screen.getByText('Reading the project').getAttribute('title')).toBeNull()
  })

  it('un morceau de réponse ne refait pas le rendu des outils déjà affichés', () => {
    const tools = Array.from({ length: 60 }, (_, i) =>
      i % 3 === 2 ? ({ kind: 'agent', id: 1000 + i, text: `Étape ${i}` } as const) : tool(i + 1)
    )
    const first: TranscriptItem[] = [...tools, { kind: 'agent', id: 2000, text: 'Je ' }]
    const { rerender } = render(view(first))
    expect(renders.tools).toBeGreaterThan(30)
    renders.tools = 0
    // Le réducteur remplace seulement l'élément qui change : les autres gardent leur identité.
    rerender(view([...tools, { kind: 'agent', id: 2000, text: 'Je réfléchis' }]))
    expect(renders.tools).toBe(0)
    // Un outil qui change : seule sa carte refait son rendu, même dans un groupe narré de 40
    // commandes (« Étape N » y entre, fiche 313).
    expect(screen.getAllByTestId('tool-group')).toHaveLength(1)
    const changed = tools.map((item) =>
      item.id === 1 ? tool(1, { status: 'failed' as const }) : item
    )
    rerender(view([...changed, { kind: 'agent', id: 2000, text: 'Je réfléchis' }]))
    expect(renders.tools).toBe(1)
  })
})

describe('conversations filles dans le fil de la mère (fiche 097)', () => {
  const summary = (id: string, status: ConversationSummary['status']): ConversationSummary => ({
    id,
    title: `Fille ${id}`,
    profileId: 'mock',
    profileLabel: 'Agent factice',
    workspace: `/depot/.worktrees/${id}`,
    updatedAt: '2026-10-20T18:00:00.000Z',
    status,
    draft: false,
    branch: `bobine/${id}`,
    startedFrom: { id: 'm', title: 'Carnet' }
  })
  const started = (id: number, childId: string): TranscriptItem => ({
    kind: 'child-started',
    id,
    childId,
    title: `Fille ${childId}`,
    branch: `bobine/${childId}`,
    prompt: 'Fais',
    at: 1
  })
  const report = (id: number, childId: string): TranscriptItem => ({
    kind: 'child-report',
    id,
    childId,
    title: `Fille ${childId}`,
    outcome: 'done',
    branch: `bobine/${childId}`,
    files: [{ path: 'a.ts', added: 62, removed: 4 }],
    fileCount: 3,
    added: 62,
    removed: 4,
    excerpt: '12 tests passent.',
    at: 2
  })

  it('carte « Sous-tâches » au dernier lancement, comptes rendus, envoi au prochain message', () => {
    const onOpen = vi.fn()
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Organise' },
      started(2, 'b'),
      report(3, 'b'),
      { kind: 'user', id: 4, text: 'Ensuite' },
      started(5, 'a'),
      report(6, 'a')
    ]
    render(
      <Transcript
        items={items}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        subtasks={{
          // Dans l'ordre de la liste (activité) ; la carte suit celui des lancements.
          children: [summary('a', 'busy'), summary('b', 'ready')],
          attention: { b: 'done' },
          onOpen
        }}
      />
    )
    expect(screen.getAllByTestId('child-started')).toHaveLength(2)
    expect(screen.getAllByTestId('subtasks')).toHaveLength(1)
    const rows = screen.getAllByTestId('subtask-row')
    expect(rows.map((r) => [r.dataset.id, r.dataset.state])).toEqual([
      ['b', 'unread'],
      ['a', 'running']
    ])
    expect(screen.getByTestId('subtasks').textContent).toContain('1 en cours, 1 a répondu')
    expect(rows[0]?.textContent).toContain('3 fichiers +62 −4')
    expect(rows[0]?.textContent).toContain('bobine/b')
    fireEvent.click(screen.getAllByTestId('subtask-open')[1] ?? document.body)
    expect(onOpen).toHaveBeenCalledWith('a')
    // Seul le compte rendu d'après le dernier message attend de partir à l'agent.
    const reports = screen.getAllByTestId('child-report')
    // Replié (fiche 171) : titre et première phrase ; branche et fichiers au dépli. Fille sans
    // rôle qui a fini : « Enregistrer comme rôle… » (fiche 223).
    expect(reports[0]?.textContent).toBe(
      '«\u00a0Fille b\u00a0» a répondu12 tests passent.Afficher le détailEnregistrer comme rôle…'
    )
    fireEvent.click(reports[0]?.querySelector('[data-testid=child-report-toggle]') ?? document.body)
    expect(reports[0]?.textContent).toBe(
      '«\u00a0Fille b\u00a0» a réponduMasquer le détail12 tests passent.bobine/b3 fichiers +62 −4Enregistrer comme rôle…'
    )
    expect(reports.map((r) => !!r.querySelector('[data-testid=child-report-pending]'))).toEqual([
      false,
      true
    ])
  })

  it('étape 2 : lancée par l’agent, compte rendu qui attend son réveil, provenance des messages', () => {
    const onOpenConversation = vi.fn()
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Découpe' },
      { ...started(2, 'a'), by: 'agent' } as TranscriptItem,
      report(3, 'a'),
      {
        kind: 'user',
        id: 4,
        text: 'Virgule aussi ?',
        from: { kind: 'child', id: 'a', title: 'Fille a' }
      },
      report(5, 'a'),
      { kind: 'user', id: 6, text: 'All the child conversations…', from: { kind: 'wake' } },
      { kind: 'agent', id: 7, text: 'Tout est fini.' }
    ]
    render(
      <Transcript
        items={items}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation }}
      />
    )
    const launch = screen.getByTestId('child-started')
    expect(launch.querySelector('summary')?.textContent).toBe(
      'L’agent a lancé le travail «\u00a0Fille a\u00a0»'
    )
    expect(launch.hasAttribute('open')).toBe(false)
    expect(launch.querySelector('[data-testid=child-instruction-text]')?.textContent).toBe('Fais')
    // Un message d'une autre conversation : sa provenance, sans « Modifier » ni « Réessayer ».
    const origin = screen.getByTestId('message-origin')
    expect(origin.textContent).toBe('Du travail «\u00a0Fille a\u00a0»')
    fireEvent.click(origin.querySelector('button') ?? document.body)
    expect(onOpenConversation).toHaveBeenCalledWith('a')
    expect(screen.queryAllByTestId('message-edit')).toHaveLength(1)
    // Le réveil groupé : une ligne de l'app, traduite, pas une bulle.
    expect(screen.getByTestId('wake-message').textContent).toContain('Tous les travaux ont répondu')
    expect(screen.queryByText('All the child conversations…')).toBeNull()
  })

  it('consigne de conflit d’une fusion : sa provenance, sans « Modifier » (fiche 264)', () => {
    const onOpenConversation = vi.fn()
    render(
      <Transcript
        items={[
          {
            kind: 'user',
            id: 1,
            text: 'Resolve the merge conflict…',
            from: { kind: 'merge', id: 'mere', title: 'Carnet' }
          }
        ]}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation }}
      />
    )
    const origin = screen.getByTestId('message-origin')
    expect(origin.dataset['origin']).toBe('merge')
    expect(origin.textContent).toBe('Consigne de la fusion lancée depuis «\u00a0Carnet\u00a0»')
    fireEvent.click(origin.querySelector('button') ?? document.body)
    expect(onOpenConversation).toHaveBeenCalledWith('mere')
    expect(screen.queryByTestId('message-edit')).toBeNull()
  })

  it('consigne de conflit : repliée sous une ligne traduite, jamais une bulle dépliée en anglais (fiche 301)', () => {
    render(
      <Transcript
        items={[
          {
            kind: 'user',
            id: 1,
            text: 'Merging the base branch `main` into `bobine/x` left conflicts…',
            from: { kind: 'merge', id: 'c1', title: 'Essai' }
          },
          { kind: 'user', id: 2, text: 'Mon propre message' }
        ]}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation: noop }}
      />
    )
    const folded = screen.getByTestId('merge-instruction') as HTMLDetailsElement
    expect(folded.open).toBe(false)
    expect(folded.querySelector('summary')?.textContent).toBe(
      'Voir la consigne envoyée à l’agent (en anglais)'
    )
    expect(folded.textContent).toContain('Merging the base branch')
    // Le message de l'utilisateur, lui, reste une bulle ordinaire, modifiable.
    expect(screen.getAllByTestId('user-message')).toHaveLength(2)
    expect(screen.queryAllByTestId('message-edit')).toHaveLength(1)
  })

  it('compte rendu : la fin de la réponse rendue en Markdown, comme le fil', () => {
    render(
      view([
        { kind: 'user', id: 1, text: 'Découpe' },
        started(2, 'a'),
        {
          ...report(3, 'a'),
          excerpt: '- **Import** fait dans `src/import.ts`\n- 37 tests'
        } as TranscriptItem
      ])
    )
    fireEvent.click(screen.getByTestId('child-report-toggle'))
    const excerpt = screen.getByTestId('child-report-excerpt')
    expect(excerpt.querySelectorAll('li')).toHaveLength(2)
    expect(excerpt.querySelector('strong')?.textContent).toBe('Import')
    expect(excerpt.querySelector('code')?.textContent).toBe('src/import.ts')
    expect(excerpt.textContent).not.toContain('**')
  })

  it('compte rendu d’une fille lancée par l’agent : partira à son réveil', () => {
    render(
      view([
        { kind: 'user', id: 1, text: 'Découpe' },
        { ...started(2, 'a'), by: 'agent' } as TranscriptItem,
        report(3, 'a')
      ])
    )
    expect(screen.getByTestId('child-report-pending').textContent).toBe(
      'Sera transmise à l’agent quand ses travaux auront tous répondu.'
    )
  })
})

describe('propositions de conversations filles (fiche 112)', () => {
  const proposal = (id: number, title: string, toolCallId?: string): TranscriptItem => ({
    kind: 'elicitation',
    id,
    requestId: `r${id}`,
    state: 'pending',
    prompt: {
      mode: 'form',
      message: title,
      schema: childProposalSchema(),
      child: { title, prompt: 'Fais' },
      ...(toolCallId ? { toolCallId } : {})
    }
  })
  const startChild = (id: number, toolCallId: string): ToolItem =>
    tool(id, {
      toolCallId,
      title: 'start_child',
      appTool: { label: 'start_child', group: 'children' }
    })

  it('une carte par tour, à la place de la première proposition ; les appels start_child cachés', () => {
    const items: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Découpe' },
      startChild(2, 'c1'),
      proposal(3, 'Import CSV', 'c1'),
      { kind: 'agent', id: 4, text: 'Et aussi :' },
      startChild(5, 'c2'),
      proposal(6, 'Page d’aide', 'c2'),
      { kind: 'user', id: 7, text: 'Encore une' },
      proposal(8, 'Export')
    ]
    const before = renders.tools
    render(view(items))
    const cards = screen.getAllByTestId('work-group')
    expect(cards).toHaveLength(2)
    expect(cards[0]?.querySelectorAll('[data-testid=proposal-row]')).toHaveLength(2)
    expect(cards[0]?.textContent).toContain('2 travaux proposés')
    expect(cards[1]?.querySelectorAll('[data-testid=proposal-row]')).toHaveLength(1)
    // Les appels `start_child` reliés sont derrière la carte, pas affichés.
    expect(renders.tools).toBe(before)
    expect(screen.queryAllByTestId('questions')).toHaveLength(0)
    // L'agent qui parle entre deux propositions reste visible, entre les deux cartes.
    expect(screen.getByText('Et aussi :')).toBeTruthy()
  })
})

describe('avis avec lien (fiche 198)', () => {
  it('« Diagnostic » à la suite du texte ouvre la section des Réglages', () => {
    const opened = vi.fn()
    const listener = (event: Event) => opened((event as CustomEvent<string>).detail)
    window.addEventListener('bobine:open-settings', listener)
    render(
      view([
        {
          kind: 'notice',
          id: 1,
          level: 'info',
          message: {
            key: 'agentHost.version.newer',
            params: { named: 'Agent X 2.3.0', newest: '2.2.5' }
          },
          link: 'diagnostics'
        }
      ])
    )
    fireEvent.click(screen.getByTestId('notice-link'))
    window.removeEventListener('bobine:open-settings', listener)
    expect(opened).toHaveBeenCalledWith('diagnostics')
    expect(screen.getByTestId('notice-link').textContent).toBe('Diagnostic')
  })

  it('fiche 316 (revue C, H4) : worktree gardé à la suppression — le texte propre et « Ouvrir la corbeille »', () => {
    const opened = vi.fn()
    const listener = (event: Event) => opened((event as CustomEvent<string>).detail)
    window.addEventListener('bobine:open-settings', listener)
    render(
      view([
        {
          kind: 'notice',
          id: 1,
          level: 'warning',
          message: {
            key: 'conversations.notice.worktreeKept',
            params: { title: 'Prépare la doc' }
          },
          link: 'data'
        }
      ])
    )
    const text = (document.body.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')
    expect(text).toContain('« Prépare la doc » est à la corbeille')
    expect(text).toContain('Réglages › Données › Corbeille › Restaurer')
    expect(text).not.toContain('Rien n’a été supprimé')
    expect(screen.getByTestId('notice-link').textContent).toBe('Ouvrir la corbeille')
    fireEvent.click(screen.getByTestId('notice-link'))
    window.removeEventListener('bobine:open-settings', listener)
    expect(opened).toHaveBeenCalledWith('data')
  })
})

describe('« Réessayer » un message en branche (fiches 023, 210)', () => {
  const items: TranscriptItem[] = [
    { kind: 'user', id: 1, text: 'Premier' },
    { kind: 'agent', id: 2, text: 'Réponse' },
    { kind: 'user', id: 3, text: 'Ajoute un test' }
  ]
  const show = (refused: boolean) =>
    render(
      <Transcript
        items={items}
        onRespondPermission={() => {}}
        onRespondElicitation={() => {}}
        messageActions={{ busy: false, refused, onEdit: () => {}, onOpenConversation: () => {} }}
      />
    )

  it('prêt : l’icône sous le dernier message, nommée « Réessayer dans une conversation à part » (revue C v3 D9)', () => {
    show(false)
    const retry = screen.getAllByTestId('message-retry')
    expect(retry).toHaveLength(1)
    expect(retry[0]?.getAttribute('aria-label')).toBe('Réessayer dans une conversation à part')
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('message refusé, carte en attente : pas d’icône (la carte le renvoie en place)', () => {
    show(true)
    expect(screen.queryByTestId('message-retry')).toBeNull()
    expect(screen.getAllByTestId('message-edit')).toHaveLength(2)
  })
})

describe('bilan de chaque tour dans le pied de sa réponse (fiches 255, 261)', () => {
  const noop = () => {}
  const items: TranscriptItem[] = [
    { kind: 'user', id: 1, text: 'Implémente', at: 0 },
    { kind: 'agent', id: 2, text: 'Fait.', at: 90_000 },
    { kind: 'user', id: 3, text: 'Et le README ?', at: 90_100 },
    { kind: 'agent', id: 4, text: 'Aussi.', at: 94_100 },
    // Carte arrivée après le tour (D34) : le bilan ne la suit pas.
    { kind: 'notice', id: 5, level: 'info', text: 'Code reviewer a été arrêté.' }
  ]
  const show = (actions: { busy: boolean; background?: boolean }, shownItems = items) =>
    render(
      <Transcript
        items={shownItems}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ ...actions, onEdit: noop, onOpenConversation: noop }}
      />
    )
  /** Le groupe de la réponse qui contient ce texte. */
  const group = (text: string) => screen.getByText(text).closest('.msg-agent-group')
  /** Ce que le fil montre, dans l'ordre : réponses, pieds, avis. */
  const order = () => {
    const text = screen.getByTestId('thread').textContent ?? ''
    const marks = ['Fait.', '1 min 30 s', 'Aussi.', '4 s', 'Travaille encore…', 'Code reviewer']
    return marks
      .map((mark) => ({ mark, at: text.indexOf(mark) }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => a.at - b.at)
      .map(({ mark }) => mark)
  }

  it('tour du plan (fiche 272, recette) : la carte du plan, puis son pied « heure · durée »', () => {
    const plan = `## Plan\n\n${'Étape détaillée du plan. '.repeat(12)}`
    render(
      <Transcript
        items={[
          {
            kind: 'user',
            id: 1,
            text: 'Prépare un plan',
            at: 0,
            mode: { id: 'plan', name: 'Plan' }
          },
          { kind: 'agent', id: 2, text: plan, at: 22_000 }
        ]}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation: noop }}
      />
    )
    expect(screen.getByTestId('plan-document')).toBeTruthy()
    expect(screen.getByTestId('turn-summary').textContent).toContain('22 s')
  })

  it('message en file (D5) : chacun son pied, dans le groupe de sa réponse, avant les cartes d’après', () => {
    show({ busy: false })
    expect(order()).toEqual(['Fait.', '1 min 30 s', 'Aussi.', '4 s', 'Code reviewer'])
    for (const reply of ['Fait.', 'Aussi.']) {
      const foot = group(reply)?.querySelectorAll('[data-testid=turn-summary]')
      expect(foot).toHaveLength(1)
    }
    // Un seul pied : la durée n'est plus deux fois, ni « Terminé ».
    expect(screen.getAllByTestId('turn-duration')).toHaveLength(2)
    expect(screen.getByTestId('thread').textContent).not.toContain('Terminé')
    // La carte d'après est hors du groupe de la réponse : elle s'affiche dessous.
    expect(group('Aussi.')?.textContent).not.toContain('Code reviewer')
  })

  it('l’agent travaille encore après le tour (D1) : « Travaille encore… » dans le pied, pas de bilan', () => {
    show({ busy: false, background: true })
    expect(order()).toEqual(['Fait.', '1 min 30 s', 'Aussi.', 'Travaille encore…', 'Code reviewer'])
    expect(group('Aussi.')?.querySelector('[data-testid=turn-working]')).toBeTruthy()
    expect(group('Aussi.')?.querySelector('[data-testid=turn-summary]')).toBeNull()
    expect(screen.getAllByTestId('turn-summary')).toHaveLength(1)
  })

  it('le pied ne bouge plus : ce qui arrive après le tour se met dessous, le pied reste sous sa réponse', () => {
    const later: TranscriptItem[] = [
      ...items,
      { kind: 'notice', id: 6, level: 'info', text: 'Autre carte arrivée ensuite.' }
    ]
    show({ busy: false }, later)
    const foot = group('Aussi.')?.querySelector('[data-testid=turn-summary]')
    const card = screen.getByText('Autre carte arrivée ensuite.')
    expect(foot).toBeTruthy()
    expect(foot?.compareDocumentPosition(card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('tour arrêté : comme avant, l’heure et la durée au survol, sans bilan', () => {
    const stopped: TranscriptItem[] = [
      { kind: 'user', id: 1, text: 'Implémente', at: 0 },
      { kind: 'agent', id: 2, text: 'Je commence.', at: 5_000 },
      { kind: 'notice', id: 3, level: 'info', message: { key: 'transcript.notice.cancelled' } }
    ]
    show({ busy: false }, stopped)
    expect(screen.queryByTestId('turn-summary')).toBeNull()
    expect(screen.queryByTestId('turn-working')).toBeNull()
    const row = group('Je commence.')?.querySelector('.msg-agent-actions')
    expect(row?.classList.contains('reply-foot')).toBe(false)
    expect(row?.querySelector('[data-testid=turn-duration]')?.textContent).toBe('5 s')
  })

  it('un morceau de réponse de plus : la réponse au pied inchangé ne refait pas son rendu', () => {
    const streaming: TranscriptItem[] = [...items.slice(0, 3), { kind: 'agent', id: 4, text: 'Au' }]
    const actions = { busy: true, onEdit: noop, onOpenConversation: noop }
    const view = render(
      <Transcript
        items={streaming}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={actions}
      />
    )
    renders.markdown = []
    view.rerender(
      <Transcript
        items={[...streaming.slice(0, 3), { kind: 'agent', id: 4, text: 'Aussi' }]}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={actions}
      />
    )
    expect(renders.markdown).toEqual(['Aussi'])
    expect(group('Fait.')?.querySelector('[data-testid=turn-summary]')).toBeTruthy()
    // Tour en cours (fiche 260, règle 5) : aucun pied sous sa réponse, l'indicateur du bas suffit.
    expect(group('Aussi')?.querySelector('.reply-foot')).toBeNull()
  })

  it('fil en lecture seule (côte à côte) : aucun pied, comme avant', () => {
    render(<Transcript items={items} onRespondPermission={noop} onRespondElicitation={noop} />)
    expect(screen.queryByTestId('turn-summary')).toBeNull()
    expect(screen.queryByTestId('turn-working')).toBeNull()
    expect(screen.getAllByTestId('turn-duration')).toHaveLength(2)
  })
})

/**
 * Remplaçants des vérifications de composant des e2e `branch` (n° 2), `limite-etapes` (n° 7),
 * `usage` (n° 12), `activity` (n° 4, 6), `attachments` (n° 6), `mentions` (n° 6), `questions`
 * (n° 2), `permissions` (n° 6), `touches` (n° 3) et `long-thread` (n° 2). Ce qui va vraiment à
 * l'agent (contexte, rejeu) reste au main et aux journées types.
 */
describe('Transcript — remplaçants des e2e', () => {
  const noop = () => {}
  const show = (items: TranscriptItem[], onEdit: (id: number, text: string) => void = noop) =>
    render(
      <Transcript
        items={items}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit, onOpenConversation: noop }}
      />
    )

  it('« Modifier » : le message devient modifiable sur place, Entrée renvoie le texte modifié (branch n° 2)', () => {
    const onEdit = vi.fn()
    show(
      [
        { kind: 'user', id: 1, text: 'Écris le README' },
        { kind: 'agent', id: 2, text: 'Fait.' }
      ],
      onEdit
    )
    fireEvent.click(screen.getByTestId('message-edit'))
    const input = screen.getByTestId('message-edit-input') as HTMLTextAreaElement
    expect(input.value).toBe('Écris le README')
    expect(document.activeElement).toBe(input)
    expect(screen.getByTestId('message-editor').closest('[data-testid=thread]')).toBeTruthy()
    fireEvent.change(input, { target: { value: 'Écris le README en anglais' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onEdit).toHaveBeenCalledWith(1, 'Écris le README en anglais')
    expect(screen.queryByTestId('message-editor')).toBeNull()
  })

  it('session neuve après la limite d’étapes : repère « Nouvelle session » avec la raison (limite-etapes n° 7)', () => {
    show([
      { kind: 'user', id: 1, text: 'Continue' },
      {
        kind: 'handover',
        id: 2,
        from: { profileId: 'bob', label: 'IBM Bob' },
        to: { profileId: 'bob', label: 'IBM Bob' },
        reason: 'turn-limit'
      }
    ])
    const divider = screen.getByTestId('handover-divider')
    expect(divider.getAttribute('data-reason')).toBe('turn-limit')
    expect(divider.textContent).toContain(t('handover.thread.renewTitle', { agent: 'IBM Bob' }))
    expect(divider.textContent).toContain(
      t('handover.thread.renewDetailTurnLimit', { agent: 'IBM Bob' })
    )
  })

  it('tour arrêté par la limite d’étapes : la carte, pas de bilan « Terminé » sous la réponse (limite-etapes n° 2)', () => {
    show([
      { kind: 'user', id: 1, text: 'Refactore tout', at: 1000 },
      { kind: 'agent', id: 2, text: 'J’avance…', at: 5000 },
      { kind: 'turn-limit', id: 3, refused: false, reopen: false }
    ])
    expect(screen.getByTestId('turn-limit-card')).toBeTruthy()
    expect(screen.queryByTestId('turn-summary')).toBeNull()
  })

  it('compaction finie : « Conversation résumée » dans le fil, le résumé replié (usage n° 12)', () => {
    show([
      { kind: 'user', id: 1, text: '/compact', compaction: true },
      {
        kind: 'compaction',
        id: 2,
        compactionId: 'k1',
        status: 'completed',
        summary: 'On a corrigé le parseur.'
      }
    ])
    const card = screen.getByTestId('compaction') as HTMLDetailsElement
    expect(card.textContent).toContain(t('transcript.compaction.done'))
    expect(card.open).toBe(false)
    expect(card.textContent).toContain('On a corrigé le parseur.')
  })

  it('patch annoncé sans cible : jamais « patch » dans le fil, et pas de chronomètre par carte (activity n° 4, 6)', () => {
    show([
      { kind: 'user', id: 1, text: 'Modifie les notes' },
      {
        kind: 'tool',
        id: 2,
        toolCallId: 'p',
        title: 'patch',
        toolKind: 'edit',
        status: 'pending',
        content: [],
        locations: []
      }
    ])
    const thread = screen.getByTestId('thread')
    expect(thread.textContent).not.toContain('patch')
    expect(thread.textContent).toContain(t('toolCall.label.preparing.edit'))
    expect(thread.querySelector('[data-testid=tool]')).toBeTruthy()
    expect(thread.querySelector('[data-testid=tool] .working-time')).toBeNull()
    expect(thread.querySelector('.working-time')).toBeNull()
  })

  it('message envoyé avec pièces jointes : fichier, mention de contexte et image montrés (attachments n° 6, mentions n° 6)', () => {
    show([
      {
        kind: 'user',
        id: 1,
        text: 'Regarde',
        attachments: [
          { kind: 'file', name: 'app.ts', path: '/projet/app.ts' },
          { kind: 'context', source: 'git-changes', name: 'Modifications git' },
          { kind: 'context', source: 'terminal', name: 'Terminal' },
          { kind: 'image', name: 'capture.png', mimeType: 'image/png', data: 'AA==' }
        ]
      }
    ])
    const box = screen.getByTestId('msg-attachments')
    const files = [...box.querySelectorAll('.attachment.file')]
    expect(files.map((f) => f.textContent)).toEqual(['app.ts', 'Modifications git', 'Terminal'])
    expect(files.map((f) => f.getAttribute('title'))).toEqual([
      '/projet/app.ts',
      '@git-changes',
      '@terminal'
    ])
    expect(box.querySelector('img')?.getAttribute('alt')).toBe('capture.png')
    expect(screen.getByTestId('user-message').textContent).toContain('Regarde')
  })

  it('texte collé envoyé : sa puce dans le message, son aperçu à l’ouverture (attachments n° 16)', () => {
    const pasted = Array.from({ length: 41 }, (_, i) => `ligne ${i}`).join('\n')
    show([
      {
        kind: 'user',
        id: 1,
        text: 'Regarde ce journal',
        attachments: [{ kind: 'text', name: 'Texte collé', text: pasted }]
      }
    ])
    const chip = screen.getByTestId('msg-attachments').querySelector('.attachment-text')
    expect(chip?.textContent).toContain('41 lignes')
    expect(chip?.getAttribute('title')).toBe(pasted.slice(0, 200))
    if (chip) fireEvent.click(chip)
    expect(document.body.textContent).toContain('ligne 40')
  })

  it('question posée par un outil : la carte de questions à la place de l’appel d’outil (questions n° 2)', () => {
    show([
      { kind: 'user', id: 1, text: 'Pose-moi une question' },
      {
        kind: 'tool',
        id: 2,
        toolCallId: 'ask',
        title: 'AskUserQuestion',
        toolKind: 'other',
        status: 'pending',
        content: [],
        locations: []
      },
      {
        kind: 'elicitation',
        id: 3,
        requestId: 'r1',
        state: 'pending',
        prompt: {
          mode: 'form',
          message: 'Une question',
          toolCallId: 'ask',
          schema: {
            type: 'object',
            properties: {
              couleur: { type: 'string', title: 'Quelle couleur ?', enum: ['rouge', 'bleu'] }
            },
            required: ['couleur']
          }
        }
      }
    ])
    expect(screen.getByTestId('thread').textContent).not.toContain('AskUserQuestion')
    expect(screen.queryAllByTestId('tool')).toHaveLength(0)
    expect(screen.getByTestId('questions')).toBeTruthy()
  })

  it('autorisation retirée par l’agent : plus de carte, ni « annulée » ni échec sur l’outil (permissions n° 6)', () => {
    show([
      { kind: 'user', id: 1, text: 'Écris' },
      {
        kind: 'tool',
        id: 2,
        toolCallId: 'w',
        title: 'Écrire hello.txt',
        toolKind: 'edit',
        status: 'in_progress',
        content: [],
        locations: [{ path: '/projet/hello.txt' }]
      }
    ])
    const thread = screen.getByTestId('thread')
    expect(screen.queryByTestId('permission')).toBeNull()
    const card = thread.querySelector('[data-testid=tool]')
    expect(card).toBeTruthy()
    expect(card?.getAttribute('data-status')).toBe('in_progress')
    expect(thread.textContent).not.toMatch(/annulée|échec/i)
  })

  it('heure du message et de la réponse, en `<time>` avec la date complète en infobulle (touches n° 3)', () => {
    const at = new Date(2026, 10, 24, 9, 5).getTime()
    show([
      { kind: 'user', id: 1, text: 'Bonjour', at },
      { kind: 'agent', id: 2, text: 'Salut', at: at + 60_000 }
    ])
    const times = [...screen.getByTestId('thread').querySelectorAll('time.msg-time')]
    expect(times).toHaveLength(2)
    expect(times[0]?.getAttribute('dateTime')).toBe(new Date(at).toISOString())
    expect(times[0]?.getAttribute('title')).toBeTruthy()
    expect(times[1]?.getAttribute('dateTime')).toBe(new Date(at + 60_000).toISOString())
  })

  it('fil de 300 appels d’outils : regroupés en une ligne repliée, pas 300 cartes ouvertes (long-thread n° 2)', () => {
    const tools = Array.from({ length: 300 }, (_, i) => tool(i + 2))
    show([
      { kind: 'user', id: 1, text: 'Teste tout' },
      ...tools,
      { kind: 'agent', id: 9999, text: 'Fini.' }
    ])
    expect(screen.getByTestId('tool-group-summary').textContent).toBe(
      '300 actions dans le navigateur'
    )
    expect(screen.getAllByTestId('tool-group')).toHaveLength(1)
  })
})
