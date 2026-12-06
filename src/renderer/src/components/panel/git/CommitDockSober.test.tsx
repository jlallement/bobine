/**
 * Fiche 327, incrément 3 (le pupitre, maquette A, scène 5) : un champ toujours actif, son étiquette
 * et la branche, un texte d'exemple ; « ✦ Rédiger », puis « ✦ Rédiger à nouveau » ; pendant la
 * rédaction, le texte de l'agent dans le champ, en lecture seule, avec « Arrêter » ; « Committer ⌘↩ »
 * sans nombre ; plus de jeton « type: » ; sans agent connecté, un vrai champ et « Rédiger » grisé.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GitChanges, GitFileChange } from '@shared/changes'
import type { CommitDraftResult } from '@shared/commit-draft'
import { rememberAgentLabels } from '../useCommitDraft'
import { GitView } from './GitView'
import { forgetMessages, forgetViewMemories } from './view-memory'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')
const f = (path: string, status: GitFileChange['status'] = 'modified'): GitFileChange => ({
  path,
  status,
  added: 1,
  removed: 1
})
const FILES = [f('README.md'), f('src/users.ts')]
const repo = (branch = 'main', files = FILES): GitChanges => ({ root: '/depot', branch, files })

function deferred() {
  let resolve: (r: CommitDraftResult) => void = () => {}
  const promise = new Promise<CommitDraftResult>((r) => (resolve = r))
  return { promise, resolve }
}

const api = window.api
afterEach(() => {
  window.api = api
  vi.useRealTimers()
})

function setup(options: { status?: string; git?: GitChanges } = {}) {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  rememberAgentLabels([
    {
      id: 'c1',
      profileLabel: 'Agent factice',
      status: (options.status ?? 'ready') as 'ready' | 'needs-action'
    }
  ])
  const answers: ReturnType<typeof deferred>[] = []
  const draft = vi.fn(() => {
    const answer = deferred()
    answers.push(answer)
    return answer.promise
  })
  const stop = vi.fn(async () => undefined)
  let emit: ((e: { conversationId: string; text: string }) => void) | undefined
  const commit = vi.fn(async () => ({ hash: 'a1b2c3d4e5', short: 'a1b2c3d' }))
  window.api = {
    ...api,
    changes: {
      commit,
      folderTurn: vi.fn(async () => null),
      commitCheck: vi.fn(async () => ({ unmerged: [], markers: [] }))
    },
    commit: {
      draft,
      stop,
      onDraftText: (cb: typeof emit) => {
        emit = cb
        return () => (emit = undefined)
      }
    }
  } as unknown as Window['api']
  const view = render(
    <Tooltip.Provider>
      <GitView
        conversationId="c1"
        git={options.git ?? repo()}
        open={new Set()}
        onToggle={vi.fn()}
        gitDiffs={{}}
        annotationsFor={() => undefined}
        onAct={vi.fn()}
        dock
        agentBusy={false}
        editor={null}
        onChanged={vi.fn()}
        empty={<p />}
      />
    </Tooltip.Provider>
  )
  const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
  const confirm = () => screen.getByTestId('changes-commit-confirm') as HTMLButtonElement
  const write = () => screen.getByTestId('changes-commit-write') as HTMLButtonElement
  const check = (path: string) =>
    fireEvent.click(
      screen
        .getAllByTestId('changes-file')
        .find((li) => li.dataset.path === path)
        ?.querySelector('input') as HTMLInputElement
    )
  const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(1500)))
  return {
    view,
    draft,
    stop,
    answers,
    commit,
    field,
    confirm,
    write,
    check,
    settle,
    stream: (text: string) => act(() => emit?.({ conversationId: 'c1', text })),
    streamFor: (conversationId: string, text: string) => act(() => emit?.({ conversationId, text }))
  }
}

describe('le champ, toujours un champ (fiche 327, inc. 3)', () => {
  it('rien de coché : le champ actif, son étiquette, la branche et un texte d’exemple', () => {
    const { field, confirm } = setup()
    expect(screen.getByLabelText('Message du commit')).toBe(field())
    expect(field().disabled).toBe(false)
    expect(field().readOnly).toBe(false)
    expect(field().placeholder).toBe(
      'Décrivez la modification, ex. fix: corrige le calcul de la TVA'
    )
    expect(screen.getByTestId('changes-commit-branch').textContent).toBe('main')
    // Plus de phrase à la place du champ, ni de jeton de format.
    expect(screen.queryByTestId('changes-commit-empty')).toBeNull()
    expect(screen.queryByTestId('changes-commit-format')).toBeNull()
    // Seul « Committer » se grise, avec sa raison.
    expect(confirm().disabled).toBe(true)
    expect(confirm().title).toBe('Cochez au moins un fichier à committer.')
  })

  it('la branche longue : coupée par la feuille, entière en infobulle', () => {
    const long = 'feature/pagination-des-utilisateurs-avec-filtres'
    setup({ git: repo(long) })
    const branch = screen.getByTestId('changes-commit-branch')
    expect(branch.textContent).toBe(long)
    expect(branch.getAttribute('title')).toBe(long)
  })

  it('« Committer ⌘↩ » sans nombre', () => {
    const { confirm, check } = setup()
    check('README.md')
    expect(plain(confirm().textContent)).toBe('Committer ⌘↩')
  })

  it('rien de coché, un message écrit à la main : il reste, et « Committer » attend une case', () => {
    const { field, confirm, check } = setup()
    fireEvent.change(field(), { target: { value: 'fix: corrige la TVA' } })
    expect(field().value).toBe('fix: corrige la TVA')
    expect(confirm().disabled).toBe(true)
    check('README.md')
    expect(field().value).toBe('fix: corrige la TVA')
    expect(confirm().disabled).toBe(false)
  })
})

describe('« ✦ Rédiger » : l’agent aide sans prendre la place (fiche 327, inc. 3)', () => {
  it('libellé « ✦ Rédiger », grisé tant que rien n’est coché', () => {
    const { write } = setup()
    expect(plain(write().textContent)).toBe('✦ Rédiger')
    expect(write().disabled).toBe(true)
  })

  it('cocher, décocher, recocher ne lance jamais l’agent : la proposition de Bobine ; seul le clic rédige (décision du 2026-12-06)', async () => {
    const { field, write, check, settle, draft } = setup()
    check('README.md')
    await settle()
    check('src/users.ts')
    await settle()
    check('src/users.ts')
    await settle()
    expect(draft).not.toHaveBeenCalled()
    expect(field().value).toBe('docs: update README.md')
    expect(plain(write().textContent)).toBe('✦ Rédiger')
    fireEvent.click(write())
    expect(draft).toHaveBeenCalledTimes(1)
    const [id, request] = draft.mock.calls[0] as unknown as [string, { files: { path: string }[] }]
    expect(id).toBe('c1')
    expect(request.files.map((x) => x.path)).toEqual(['README.md'])
  })

  it('pendant la rédaction : le texte de l’agent arrive dans le champ, en lecture seule, avec « Arrêter »', async () => {
    const { field, confirm, check, settle, stream, stop, draft, write } = setup()
    check('README.md')
    await settle()
    fireEvent.click(write())
    expect(draft).toHaveBeenCalledTimes(1)
    expect(field().readOnly).toBe(true)
    expect(field().getAttribute('aria-busy')).toBe('true')
    stream('feat(users): pagi')
    expect(field().value).toBe('feat(users): pagi')
    expect(confirm().disabled).toBe(true)
    expect(plain(screen.getByTestId('changes-commit-drafting').textContent)).toMatch(
      /^Agent factice rédige…/
    )
    fireEvent.click(screen.getByTestId('changes-commit-draft-stop'))
    expect(stop).toHaveBeenCalledWith('c1')
  })

  it('focus : « ✦ Rédiger » le passe au champ du message, et « Arrêter » l’y laisse ; jamais perdu (fiche 246, 2026-12-06)', async () => {
    const { field, write, check, settle } = setup()
    check('README.md')
    await settle()
    write().focus()
    fireEvent.click(write())
    expect(document.activeElement).toBe(field())
    const stopButton = screen.getByTestId('changes-commit-draft-stop')
    stopButton.focus()
    fireEvent.click(stopButton)
    expect(document.activeElement).toBe(field())
  })

  it('après la réponse : le message de l’agent, modifiable, « ✦ Rédiger à nouveau », et pas de « Rédigé par »', async () => {
    const { field, write, check, settle, answers, draft } = setup()
    check('README.md')
    await settle()
    fireEvent.click(write())
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'docs: explain the setup',
        reply: 'docs: explain the setup',
        agentLabel: 'Agent factice',
        ms: 900,
        withMemory: false
      })
    )
    expect(field().value).toBe('docs: explain the setup')
    expect(field().readOnly).toBe(false)
    expect(field().hasAttribute('aria-busy')).toBe(false)
    expect(plain(write().textContent)).toBe('✦ Rédiger à nouveau')
    expect(screen.queryByTestId('changes-commit-draft')).toBeNull()
    fireEvent.click(write())
    expect(draft).toHaveBeenCalledTimes(2)
  })

  it('une rédaction échouée : pas de long avis, la raison dans l’infobulle de « Rédiger à nouveau »', async () => {
    const { write, check, settle, answers, field } = setup()
    check('README.md')
    await settle()
    fireEvent.click(write())
    await act(async () =>
      answers[0]?.resolve({
        source: 'fallback',
        message: '',
        reason: 'needs-action',
        agentLabel: 'Agent factice'
      })
    )
    expect(screen.queryByTestId('changes-commit-draft')).toBeNull()
    expect(write().title).toMatch(/^Agent factice demande une action/)
    // La proposition de Bobine reste dans le champ.
    expect(field().value).toBe('docs: update README.md')
  })
})

describe('rédaction et retouche (fiche 327, inc. 3)', () => {
  it('le texte d’une autre conversation n’arrive pas dans ce champ', async () => {
    const { field, write, check, settle, stream, streamFor } = setup()
    check('README.md')
    await settle()
    fireEvent.click(write())
    stream('docs: le sien')
    streamFor('c2', 'feat: celui d’une autre')
    expect(field().value).toBe('docs: le sien')
  })

  it('retouché : rien ne part ; « ✦ Rédiger », demande explicite, met le texte de l’agent à sa place', async () => {
    const { field, write, check, settle, answers, draft } = setup()
    check('README.md')
    fireEvent.change(field(), { target: { value: 'docs: à ma façon' } })
    await settle()
    expect(draft).not.toHaveBeenCalled()
    expect(field().readOnly).toBe(false)
    expect(field().value).toBe('docs: à ma façon')
    fireEvent.click(write())
    expect(field().readOnly).toBe(true)
    await act(async () =>
      answers[0]?.resolve({
        source: 'agent',
        message: 'docs: explain the setup',
        reply: 'docs: explain the setup',
        agentLabel: 'Agent factice',
        ms: 900,
        withMemory: false
      })
    )
    expect(field().value).toBe('docs: explain the setup')
    expect(field().readOnly).toBe(false)
  })

  it('retouché, « ✦ Rédiger », puis repli (Arrêter, délai, refus) : le texte de l’utilisateur revient, jamais perdu (relecture du lot D)', async () => {
    for (const reason of ['stopped', 'timeout', 'refused'] as const) {
      // Chaque tour repart d'un pupitre neuf (mémoire de la vue, F21).
      forgetMessages()
      forgetViewMemories()
      const { field, write, check, settle, answers, view } = setup()
      check('README.md')
      fireEvent.change(field(), { target: { value: 'docs: à ma façon' } })
      await settle()
      fireEvent.click(write())
      await act(async () =>
        answers[0]?.resolve({
          source: 'fallback',
          message: '',
          reason,
          agentLabel: 'Agent factice'
        })
      )
      expect(field().value, reason).toBe('docs: à ma façon')
      // Retouché de nouveau, puis « Réessayer » réussi : la réponse de l'agent prend la place.
      fireEvent.click(write())
      await act(async () =>
        answers[1]?.resolve({
          source: 'agent',
          message: 'docs: explain the setup',
          reply: 'docs: explain the setup',
          agentLabel: 'Agent factice',
          ms: 900,
          withMemory: false
        })
      )
      expect(field().value, reason).toBe('docs: explain the setup')
      view.unmount()
    }
  })
})

describe('sans agent connecté (fiche 327, inc. 3)', () => {
  it('un vrai champ, actif ; « ✦ Rédiger » grisé avec la raison ; aucune rédaction ne part', async () => {
    const { field, write, confirm, check, settle, draft } = setup({ status: 'needs-action' })
    check('README.md')
    await settle()
    expect(draft).not.toHaveBeenCalled()
    expect(field().readOnly).toBe(false)
    expect(write().disabled).toBe(true)
    expect(write().title).toBe('Agent factice n’est pas connecté.')
    fireEvent.change(field(), { target: { value: 'docs: à la main' } })
    expect(confirm().disabled).toBe(false)
  })
})
