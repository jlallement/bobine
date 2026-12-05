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

function host(conversations: { id: string; title?: string; startedFrom?: { id: string } }[]) {
  const prompt = vi.fn(async () => {})
  const worktrees: Record<string, CycleTarget> = {
    f1: target('f1', 'Tri', 'bobine/tri'),
    f2: target('f2', 'Tests', 'bobine/tests'),
    seule: target('seule', 'Seule', 'bobine/seule')
  }
  const fake = {
    state: () => ({ conversations }),
    worktreeOf: (id: string) => worktrees[id] ?? null,
    prompt
  } as unknown as AskMergeHost
  return { fake, prompt }
}

describe('askMerge (fiche 329)', () => {
  it('les filles : une seule consigne, à la mère, avec chaque branche et sa base', async () => {
    const { fake, prompt } = host([
      { id: 'mere', title: 'Mère' },
      { id: 'f1', startedFrom: { id: 'mere' } },
      { id: 'f2', startedFrom: { id: 'mere' } }
    ])
    await askMerge(fake, async () => 'main', ['f1', 'f2'])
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
    await askMerge(fake, async () => 'dev', ['seule'])
    expect(prompt).toHaveBeenCalledWith(
      'seule',
      expect.stringContaining("this conversation's branch `bobine/seule` into `dev`"),
      [],
      { from: { kind: 'merge', id: 'seule', title: 'Seule' } }
    )
  })

  it('aucune conversation avec un worktree : refus, rien n’est envoyé', async () => {
    const { fake, prompt } = host([{ id: 'x' }])
    await expect(askMerge(fake, async () => 'main', ['x'])).rejects.toThrow()
    expect(prompt).not.toHaveBeenCalled()
  })

  it('la consigne ne demande jamais de pousser ni de forcer', () => {
    const text = askMergeText([{ title: 'T', branch: 'b', base: 'main' }], '/d', true)
    expect(text).not.toMatch(/git push|--force|-D\b/)
  })
})
