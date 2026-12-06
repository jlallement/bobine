/**
 * Message de commit rédigé par l'agent (fiche 246, ADR-0056) : « Rédaction par… » et « Arrêter »
 * pendant la rédaction, le message reçu modifiable, le repli et sa raison, « Rédiger à nouveau ».
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommitDraftResult } from '@shared/commit-draft'
import type { CommitFile } from '@shared/worktree-cycle'
import { CommitForm } from './CommitForm'
import { rememberAgentLabels } from './useCommitDraft'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')
const FILES: CommitFile[] = [
  { path: 'public/app.js', status: 'modified' },
  { path: 'public/filters.js', status: 'untracked' }
]

function deferred() {
  let resolve: (r: CommitDraftResult) => void = () => {}
  const promise = new Promise<CommitDraftResult>((r) => (resolve = r))
  return { promise, resolve }
}

describe('message de commit rédigé par l’agent (fiche 246)', () => {
  const commit = window.api.commit
  afterEach(() => {
    window.api.commit = commit
  })

  function setup(files: CommitFile[] = FILES) {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
    const answers: ReturnType<typeof deferred>[] = []
    const draft = vi.fn(() => {
      const answer = deferred()
      answers.push(answer)
      return answer.promise
    })
    const stop = vi.fn(async () => undefined)
    window.api.commit = { draft, stop } as unknown as Window['api']['commit']
    const onCommit = vi.fn()
    const view = render(
      <CommitForm
        conversationId="c1"
        files={files}
        busy={false}
        testid="t"
        onCommit={onCommit}
        onCancel={vi.fn()}
      />
    )
    const field = () => screen.getByTestId('t-message') as HTMLTextAreaElement
    const confirm = () => screen.getByTestId('t-confirm') as HTMLButtonElement
    // La rédaction ne part qu'au clic (décision du 2026-12-06).
    fireEvent.click(screen.getByTestId('t-draft-write'))
    return { draft, stop, answers, onCommit, field, confirm, view }
  }

  it('ouverture et cases changées : l’agent n’est jamais appelé sans clic ; « ✦ Rédiger » le lance (décision du 2026-12-06)', async () => {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
    const draft = vi.fn(() => deferred().promise)
    window.api.commit = {
      draft,
      stop: vi.fn(async () => undefined)
    } as unknown as Window['api']['commit']
    const form = (files: CommitFile[]) => (
      <CommitForm
        conversationId="c1"
        files={files}
        busy={false}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    const view = render(form(FILES))
    view.rerender(form(FILES.slice(0, 1)))
    view.rerender(form(FILES))
    await new Promise((r) => setTimeout(r, 50))
    expect(draft).not.toHaveBeenCalled()
    const field = screen.getByTestId('t-message') as HTMLTextAreaElement
    expect(field.value).toBe('feat(public): add filters.js, update app.js')
    fireEvent.click(screen.getByTestId('t-draft-write'))
    expect(draft).toHaveBeenCalledTimes(1)
    expect(draft).toHaveBeenCalledWith('c1', { files: FILES })
  })

  it('focus : « ✦ Rédiger » et « Arrêter » le passent au champ du message, jamais perdu (2026-12-06)', () => {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
    window.api.commit = {
      draft: vi.fn(() => deferred().promise),
      stop: vi.fn(async () => undefined)
    } as unknown as Window['api']['commit']
    render(
      <CommitForm
        conversationId="c1"
        files={FILES}
        busy={false}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    const field = screen.getByTestId('t-message')
    const write = screen.getByTestId('t-draft-write')
    write.focus()
    fireEvent.click(write)
    expect(document.activeElement).toBe(field)
    const stop = screen.getByTestId('t-draft-stop')
    stop.focus()
    fireEvent.click(stop)
    expect(document.activeElement).toBe(field)
  })

  it('rédaction en cours : « Rédaction par OpenCode… » ; la proposition de Bobine tout de suite, modifiable, « Committer » actif ; « Arrêter »', () => {
    const { draft, stop, field, confirm } = setup()
    expect(draft).toHaveBeenCalledWith('c1', { files: FILES })
    expect(plain(screen.getByTestId('t-draft').textContent)).toMatch(
      /^Rédaction par OpenCode… < 1 sArrêter$/
    )
    // Fiche 312 : rien n'attend l'agent ; le sujet seul, au format par défaut.
    expect(field().disabled).toBe(false)
    expect(field().value).toBe('feat(public): add filters.js, update app.js')
    expect(confirm().disabled).toBe(false)
    fireEvent.click(screen.getByTestId('t-draft-stop'))
    expect(stop).toHaveBeenCalledWith('c1')
  })

  it('message reçu : dans le champ, modifiable ; « Rédigé par… » ; committé tel que retouché', async () => {
    const { answers, field, confirm, onCommit } = setup()
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: add a reading status filter',
        agentLabel: 'OpenCode',
        ms: 4200,
        withMemory: true
      })
    )
    expect(field().disabled).toBe(false)
    expect(field().value).toBe('feat: add a reading status filter')
    expect(plain(screen.getByTestId('t-draft').textContent)).toBe(
      'Rédigé par OpenCode en 4 s, d’après 2 fichiers et la mémoire du projetRédiger à nouveau'
    )
    fireEvent.change(field(), { target: { value: 'feat: add the status filter' } })
    fireEvent.click(confirm())
    expect(onCommit).toHaveBeenCalledWith('feat: add the status filter')
  })

  it('cases changées après la réponse : le message retouché reste, « Rédiger à nouveau » le remplace', async () => {
    const { draft, answers, field, view } = setup()
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: two files',
        agentLabel: 'OpenCode',
        ms: 1000,
        withMemory: false
      })
    )
    fireEvent.change(field(), { target: { value: 'feat: mine' } })
    view.rerender(
      <CommitForm
        conversationId="c1"
        files={FILES.slice(0, 1)}
        busy={false}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    // Pas de relance automatique : chaque rédaction coûte.
    expect(draft).toHaveBeenCalledTimes(1)
    expect(field().value).toBe('feat: mine')
    expect(plain(screen.getByTestId('t-draft').textContent)).toBe(
      'Les fichiers cochés ont changé depuis la rédaction.Rédiger à nouveau'
    )
    fireEvent.click(screen.getByTestId('t-draft-again'))
    expect(draft).toHaveBeenCalledTimes(2)
    expect(draft).toHaveBeenLastCalledWith('c1', {
      files: FILES.slice(0, 1)
    })
    await act(async () =>
      answers[1]?.resolve({
        source: 'agent',
        message: 'feat: one file',
        agentLabel: 'OpenCode',
        ms: 1000,
        withMemory: false
      })
    )
    expect(field().value).toBe('feat: one file')
  })

  it('délai dépassé : repli en anglais déduit des fichiers, la raison, « Réessayer »', async () => {
    const { draft, answers, field, confirm } = setup()
    await act(async () =>
      answers[0]?.resolve({
        source: 'fallback',
        reason: 'timeout',
        agentLabel: 'OpenCode',
        message: 'ignored: the form recomputes it from the checked files'
      })
    )
    expect(field().value).toBe('feat(public): add filters.js, update app.js')
    expect(confirm().disabled).toBe(false)
    const line = screen.getByTestId('t-draft')
    expect(line.dataset.reason).toBe('timeout')
    expect(plain(line.textContent)).toBe(
      'OpenCode n’a pas répondu en 45 s : message déduit des fichiers.Réessayer'
    )
    fireEvent.click(screen.getByTestId('t-draft-again'))
    expect(draft).toHaveBeenCalledTimes(2)
  })

  it('refus, erreur, connexion à refaire : la raison est dite', async () => {
    for (const [result, text] of [
      [
        { source: 'fallback', reason: 'refused', agentLabel: 'IBM Bob', message: '' },
        'IBM Bob a refusé de rédiger le message : message déduit des fichiers.'
      ],
      [
        {
          source: 'fallback',
          reason: 'failed',
          agentLabel: 'IBM Bob',
          message: '',
          detail: 'model overloaded'
        },
        'IBM Bob n’a pas pu rédiger le message (model overloaded) : message déduit des fichiers.'
      ],
      [
        { source: 'fallback', reason: 'needs-action', agentLabel: 'IBM Bob', message: '' },
        'IBM Bob demande une action (connexion, licence ou confiance) : ouvrez la conversation, puis réessayez. Message déduit des fichiers.'
      ]
    ] as const) {
      const { answers, view } = setup()
      await act(async () => answers[0]?.resolve(result as CommitDraftResult))
      expect(plain(screen.getByTestId('t-draft').textContent)).toBe(`${text}Réessayer`)
      view.unmount()
    }
  })

  it('réglage coupé : le repli, sans ligne d’explication', async () => {
    const { answers, field } = setup()
    await act(async () =>
      answers[0]?.resolve({ source: 'fallback', reason: 'disabled', message: '' })
    )
    await waitFor(() => expect(field().value).toBe('feat(public): add filters.js, update app.js'))
    expect(screen.queryByTestId('t-draft')).toBeNull()
  })

  it('texte de la machine sélectionné dans le champ qui a le focus : la frappe le remplace sans s’y coller (fiche 325)', async () => {
    const { answers, field } = setup()
    const selected = () => [field().selectionStart, field().selectionEnd, field().value.length]
    // La proposition de Bobine, à l'ouverture (focus d'office).
    expect(document.activeElement).toBe(field())
    expect(selected()).toEqual([0, field().value.length, field().value.length])
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: add marques module',
        agentLabel: 'OpenCode',
        ms: 2000,
        withMemory: false
      })
    )
    // La réponse de l'agent, arrivée pendant que le champ a le focus.
    expect(field().value).toBe('feat: add marques module')
    expect(selected()).toEqual([0, 24, 24])
    // Retouché : plus rien ne bouge (curseur laissé où l'utilisateur l'a mis).
    fireEvent.change(field(), { target: { value: 'feat: add marques module, x' } })
    field().setSelectionRange(3, 3)
    fireEvent.change(field(), { target: { value: 'feat: add marques module, xy' } })
    expect(field().selectionEnd - field().selectionStart).toBe(0)
  })

  it('brouillon arrivé sans focus : un clic dans le champ le sélectionne encore, une fois (revue A, m1)', async () => {
    const { answers, field } = setup()
    field().blur()
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: add marques module',
        agentLabel: 'OpenCode',
        ms: 2000,
        withMemory: false
      })
    )
    field().setSelectionRange(24, 24)
    // Le clic : souris enfoncée, focus, puis curseur posé au point du clic, puis souris relâchée.
    fireEvent.mouseDown(field())
    fireEvent.focus(field())
    field().setSelectionRange(10, 10)
    fireEvent.mouseUp(field())
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 24])
    // Un second clic pose le curseur : il n'est plus repris.
    field().setSelectionRange(10, 10)
    fireEvent.mouseUp(field())
    expect([field().selectionStart, field().selectionEnd]).toEqual([10, 10])
  })

  it('« Rédigé par » seulement sous le message de l’agent : retouché, la ligne part ; rendu (⌘Z), elle revient (revue B, B1)', async () => {
    const { answers, field } = setup()
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: add marques module',
        agentLabel: 'OpenCode',
        ms: 2000,
        withMemory: false
      })
    )
    expect(plain(screen.getByTestId('t-draft').textContent)).toMatch(/^Rédigé par OpenCode/)
    fireEvent.change(field(), { target: { value: 'feat: mon message' } })
    expect(screen.queryByTestId('t-draft')).toBeNull()
    fireEvent.change(field(), { target: { value: 'feat: add marques module' } })
    expect(plain(screen.getByTestId('t-draft').textContent)).toMatch(/^Rédigé par OpenCode/)
  })

  it('retouché pendant la rédaction : la réponse de l’agent attend, « Utiliser sa proposition » la reprend', async () => {
    const { answers, field } = setup()
    fireEvent.change(field(), { target: { value: 'feat: mine' } })
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: add a status filter',
        agentLabel: 'OpenCode',
        ms: 2000,
        withMemory: false
      })
    )
    expect(field().value).toBe('feat: mine')
    expect(plain(screen.getByTestId('t-draft').textContent)).toBe(
      'OpenCode a proposé un message ; le vôtre est gardé.Utiliser sa proposition'
    )
    fireEvent.click(screen.getByTestId('t-draft-use'))
    expect(field().value).toBe('feat: add a status filter')
    expect(plain(screen.getByTestId('t-draft').textContent)).toMatch(/^Rédigé par OpenCode/)
  })

  it('cases changées avant la réponse, sans retouche : la proposition de Bobine suit les cases', async () => {
    const { answers, field, view } = setup()
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: two files',
        agentLabel: 'OpenCode',
        ms: 1000,
        withMemory: false
      })
    )
    expect(field().value).toBe('feat: two files')
    view.rerender(
      <CommitForm
        conversationId="c1"
        files={FILES.slice(0, 1)}
        busy={false}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    expect(field().value).toBe('chore(public): update app.js')
  })

  it('texte tapé avant le clic : il reste tant qu’on ne clique pas ; « ✦ Rédiger » demande la rédaction, sa réponse le remplace', async () => {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
    const answers: ReturnType<typeof deferred>[] = []
    const draft = vi.fn(() => {
      const answer = deferred()
      answers.push(answer)
      return answer.promise
    })
    window.api.commit = {
      draft,
      stop: vi.fn(async () => undefined)
    } as unknown as Window['api']['commit']
    render(
      <CommitForm
        conversationId="c1"
        files={FILES}
        busy={false}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    const field = screen.getByTestId('t-message') as HTMLTextAreaElement
    fireEvent.change(field, { target: { value: 'fix: mon message' } })
    await new Promise((r) => setTimeout(r, 50))
    expect(draft).not.toHaveBeenCalled()
    expect(field.value).toBe('fix: mon message')
    fireEvent.click(screen.getByTestId('t-draft-write'))
    expect(draft).toHaveBeenCalledTimes(1)
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: autre chose',
        agentLabel: 'OpenCode',
        ms: 1000,
        withMemory: false
      })
    )
    expect(field.value).toBe('feat: autre chose')
  })

  it('texte tapé, « ✦ Rédiger », puis repli (Arrêter, délai, refus) : le texte de l’utilisateur revient (relecture du lot D)', async () => {
    for (const reason of ['stopped', 'timeout', 'refused'] as const) {
      rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
      const answers: ReturnType<typeof deferred>[] = []
      window.api.commit = {
        draft: vi.fn(() => {
          const answer = deferred()
          answers.push(answer)
          return answer.promise
        }),
        stop: vi.fn(async () => undefined)
      } as unknown as Window['api']['commit']
      const view = render(
        <CommitForm
          conversationId="c1"
          files={FILES}
          busy={false}
          testid="t"
          onCommit={vi.fn()}
          onCancel={vi.fn()}
        />
      )
      const field = screen.getByTestId('t-message') as HTMLTextAreaElement
      fireEvent.change(field, { target: { value: 'fix: mon message' } })
      fireEvent.click(screen.getByTestId('t-draft-write'))
      await act(async () =>
        answers[0]?.resolve({ source: 'fallback', reason, agentLabel: 'OpenCode', message: '' })
      )
      expect(field.value, reason).toBe('fix: mon message')
      expect(screen.getByTestId('t-draft').dataset.reason).toBe(reason)
      view.unmount()
    }
  })

  it('« ✦ Rédiger » grisé pendant un commit, commit refusé d’avance, rien de coché ; la raison en infobulle (relecture du lot D)', () => {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
    window.api.commit = {
      draft: vi.fn(),
      stop: vi.fn(async () => undefined)
    } as unknown as Window['api']['commit']
    const form = (props: { files?: CommitFile[]; busy?: boolean; blocked?: string }) => (
      <CommitForm
        conversationId="c1"
        files={props.files ?? FILES}
        busy={props.busy ?? false}
        blocked={props.blocked}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    const view = render(form({ busy: true }))
    const write = () => screen.getByTestId('t-draft-write') as HTMLButtonElement
    expect(write().disabled).toBe(true)
    view.rerender(form({ blocked: 'Un tour est en cours ici.' }))
    expect(write().disabled).toBe(true)
    expect(write().title).toBe('Un tour est en cours ici.')
    view.rerender(form({ files: [] }))
    expect(write().disabled).toBe(true)
    expect(write().title).toBe('Cochez au moins un fichier à committer.')
    view.rerender(form({}))
    expect(write().disabled).toBe(false)
    expect(write().title).toBe('')
  })

  it('focus posé par l’app (« ✦ Rédiger ») : le premier clic dans le champ pose le curseur, sans tout sélectionner (relecture du lot D)', async () => {
    const { answers, field } = setup()
    // `setup` a cliqué « ✦ Rédiger » : le focus est dans le champ, posé par l'app.
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'feat: add marques module',
        agentLabel: 'OpenCode',
        ms: 2000,
        withMemory: false
      })
    )
    expect(document.activeElement).toBe(field())
    // Le clic de l'utilisateur dans le champ déjà focalisé : le curseur reste où il l'a posé.
    fireEvent.mouseDown(field())
    field().setSelectionRange(10, 10)
    fireEvent.mouseUp(field())
    expect([field().selectionStart, field().selectionEnd]).toEqual([10, 10])
  })

  it('réglage « Rédigé par l’agent » coupé : ni « ✦ Rédiger », ni rédaction', async () => {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode' }])
    const draft = vi.fn(() => deferred().promise)
    window.api.commit = {
      draft,
      stop: vi.fn(async () => undefined)
    } as unknown as Window['api']['commit']
    const settings = window.api.settings
    window.api.settings = {
      get: async () => ({
        preferences: {
          commitConventional: true,
          commitGitmoji: false,
          commitDraftEnabled: false
        }
      }),
      onChanged: () => () => undefined
    } as unknown as Window['api']['settings']
    try {
      render(
        <CommitForm
          conversationId="c1"
          files={FILES}
          busy={false}
          testid="t"
          onCommit={vi.fn()}
          onCancel={vi.fn()}
        />
      )
      await waitFor(() => expect(screen.queryByTestId('t-draft-write')).toBeNull())
      expect(draft).not.toHaveBeenCalled()
    } finally {
      window.api.settings = settings
    }
  })

  it('sans agent connecté : « ✦ Rédiger » grisé, la raison en infobulle', () => {
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode', status: 'needs-action' }])
    window.api.commit = {
      draft: vi.fn(),
      stop: vi.fn(async () => undefined)
    } as unknown as Window['api']['commit']
    render(
      <CommitForm
        conversationId="c1"
        files={FILES}
        busy={false}
        testid="t"
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    const write = screen.getByTestId('t-draft-write') as HTMLButtonElement
    expect(write.disabled).toBe(true)
    expect(write.title).toBe('OpenCode n’est pas connecté.')
    rememberAgentLabels([{ id: 'c1', profileLabel: 'OpenCode', status: 'ready' }])
  })

  it('formulaire fermé pendant la rédaction : l’agent est arrêté', () => {
    const { stop, view } = setup()
    view.unmount()
    expect(stop).toHaveBeenCalledWith('c1')
  })
})
