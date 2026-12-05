import { describe, expect, it, vi } from 'vitest'
import { askMerge, askMergeText, type AskMergeHost } from './ask-merge'
import type { CycleTarget } from './worktree-cycle'

const target = (id: string, title: string, branch: string): CycleTarget =>
  ({
    id,
    title,
    workspace: `/depot/.bobine/${id}`,
    worktree: { root: '/depot', path: `/depot/.bobine/${id}`, branch, base: 'abc' }
  }) as CycleTarget

/** Un worktree à fusionner : un commit d'avance, rien de non commité. */
const main = async () => ({ base: 'main', dirty: 0, ahead: 1 })

function host(
  conversations: { id: string; title?: string; startedFrom?: { id: string } }[],
  turn: () => Promise<void> = async () => {}
) {
  const prompt = vi.fn(turn)
  const post = vi.fn(() => true)
  const worktrees: Record<string, CycleTarget> = {
    f1: target('f1', 'Tri', 'bobine/tri'),
    f2: target('f2', 'Tests', 'bobine/tests'),
    seule: target('seule', 'Seule', 'bobine/seule')
  }
  const fake = {
    state: () => ({ conversations }),
    worktreeOf: (id: string) => worktrees[id] ?? null,
    prompt,
    post
  } as unknown as AskMergeHost
  return { fake, prompt, post }
}

describe('askMerge (fiche 329)', () => {
  it('les filles : une seule consigne, à la mère, avec chaque branche et sa base', async () => {
    const { fake, prompt } = host([
      { id: 'mere', title: 'Mère' },
      { id: 'f1', startedFrom: { id: 'mere' } },
      { id: 'f2', startedFrom: { id: 'mere' } }
    ])
    await askMerge(fake, main, ['f1', 'f2'])
    expect(prompt).toHaveBeenCalledTimes(1)
    const [to, text, , options] = prompt.mock.calls[0] as unknown as [
      string,
      string,
      unknown,
      { from: unknown }
    ]
    expect(to).toBe('mere')
    // Une consigne de Bobine, pas un message de l'utilisateur ; demandée depuis la mère.
    expect(options.from).toEqual({ kind: 'merge', id: 'mere', title: 'Mère' })
    expect(text).toContain('- `bobine/tri` into `main` ("Tri")')
    expect(text).toContain('- `bobine/tests` into `main` ("Tests")')
    expect(text).toContain('/depot')
    expect(text).toMatch(/Never push/)
  })

  it('sans mère (ou mère disparue) : la consigne va à la conversation elle-même', async () => {
    const { fake, prompt } = host([{ id: 'seule', startedFrom: { id: 'effacee' } }])
    await askMerge(fake, async () => ({ base: 'dev', dirty: 0, ahead: 1 }), ['seule'])
    expect(prompt).toHaveBeenCalledWith(
      'seule',
      expect.stringContaining("this conversation's branch `bobine/seule` into `dev`"),
      [],
      { from: { kind: 'merge', id: 'seule', title: 'Seule' } }
    )
  })

  it('aucune conversation avec un worktree : refus, rien n’est envoyé', async () => {
    const { fake, prompt } = host([{ id: 'x' }])
    await expect(askMerge(fake, main, ['x'])).rejects.toThrow()
    expect(prompt).not.toHaveBeenCalled()
  })

  it('la consigne ne demande jamais de pousser ni de forcer', () => {
    const text = askMergeText([{ title: 'T', branch: 'b', base: 'main' }], '/d', true)
    expect(text).not.toMatch(/git push|--force|-D\b/)
  })

  it('revue M1 : rend la main dès l’envoi, pas à la fin du tour ; un second envoi est refusé jusque-là', async () => {
    let finish: () => void = () => {}
    const { fake, prompt } = host(
      [
        { id: 'mere', title: 'Mère' },
        { id: 'f1', startedFrom: { id: 'mere' } }
      ],
      () => new Promise<void>((resolve) => (finish = resolve))
    )
    const pending = new Set<string>()
    // Le tour de la mère ne finit pas : l'appel rend quand même.
    await askMerge(fake, main, ['f1'], pending)
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(pending.has('/depot/.bobine/f1')).toBe(true)
    // Deuxième clic (ou retour à la conversation) pendant que la mère fusionne : rien ne part.
    await expect(askMerge(fake, main, ['f1', 'f2'], pending)).rejects.toThrow()
    expect(prompt).toHaveBeenCalledTimes(1)
    // Tour fini : une nouvelle demande est possible.
    finish()
    await vi.waitFor(() => expect(pending.size).toBe(0))
    await askMerge(fake, main, ['f1'], pending)
    expect(prompt).toHaveBeenCalledTimes(2)
  })

  it('revue M1 : un envoi qui échoue est dit dans le fil visé, et libère le worktree', async () => {
    const { fake, post } = host([{ id: 'seule' }], async () => {
      throw new Error('agent arrêté')
    })
    const pending = new Set<string>()
    await askMerge(fake, main, ['seule'], pending)
    await vi.waitFor(() => expect(pending.size).toBe(0))
    expect(post).toHaveBeenCalledWith(
      'seule',
      expect.objectContaining({
        type: 'notice',
        message: { key: 'askMerge.failed', params: { error: 'agent arrêté' } }
      })
    )
  })

  it('chasse rc.1 : un travail aux modifications non commitées refuse la consigne, en le nommant', async () => {
    const { fake, prompt } = host([
      { id: 'mere', title: 'Mère' },
      { id: 'f1', startedFrom: { id: 'mere' } },
      { id: 'f2', startedFrom: { id: 'mere' } }
    ])
    const state = async (target: CycleTarget) =>
      target.id === 'f1'
        ? { base: 'main', dirty: 1, ahead: 0 }
        : { base: 'main', dirty: 0, ahead: 2 }
    const pending = new Set<string>()
    await expect(askMerge(fake, state, ['f1', 'f2'], pending)).rejects.toThrow(/Tri/)
    expect(prompt).not.toHaveBeenCalled()
    expect(pending.size).toBe(0)
  })

  it('chasse rc.1 : un travail sans commit à fusionner n’entre pas dans la consigne ; aucun : refus', async () => {
    const { fake, prompt } = host([
      { id: 'mere', title: 'Mère' },
      { id: 'f1', startedFrom: { id: 'mere' } },
      { id: 'f2', startedFrom: { id: 'mere' } }
    ])
    const state = async (target: CycleTarget) =>
      target.id === 'f1'
        ? { base: 'main', dirty: 0, ahead: 0 }
        : { base: 'main', dirty: 0, ahead: 3 }
    await askMerge(fake, state, ['f1', 'f2'])
    const text = (prompt.mock.calls[0] as unknown as [string, string])[1]
    expect(text).toContain('`bobine/tests`')
    expect(text).not.toContain('`bobine/tri`')
    const none = async () => ({ base: 'main', dirty: 0, ahead: 0 })
    const pending = new Set<string>()
    await expect(askMerge(fake, none, ['f1', 'f2'], pending)).rejects.toThrow()
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(pending.size).toBe(0)
  })
})
