import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { describe, expect, it, vi } from 'vitest'
import type { SessionControl } from '@shared/agent'
import { applyModelStrict, StrictModelError } from './strict-model'

function host(current: string, options = ['a', 'b'], apply?: (value: string) => string | Error) {
  const control: SessionControl = {
    id: 'model',
    name: 'Model',
    category: 'model',
    type: 'select',
    currentValue: current,
    options: options.map((value) => ({ value, name: value.toUpperCase() }))
  }
  const setControl = vi.fn(async (_id: string, _controlId: string, value: unknown) => {
    const result = apply ? apply(String(value)) : String(value)
    if (result instanceof Error) throw result
    control.currentValue = result
  })
  return {
    setControl,
    host: {
      view: () => ({ snapshot: { controls: [control] } }) as never,
      setControl: setControl as never
    }
  }
}

const reasonOf = async (promise: Promise<void>) => {
  try {
    await promise
    return 'applied'
  } catch (error) {
    return error instanceof StrictModelError ? error.reason : 'other'
  }
}

describe('modèle strict (fiche 285, décision C4)', () => {
  it('déjà en place : aucun réglage ; sinon un seul, relu après les mises à jour', async () => {
    const same = host('a')
    expect(
      await reasonOf(applyModelStrict(same.host, 'c', { controlId: 'model', value: 'a' }, 0))
    ).toBe('applied')
    expect(same.setControl).not.toHaveBeenCalled()
    const other = host('a')
    expect(
      await reasonOf(applyModelStrict(other.host, 'c', { controlId: 'model', value: 'b' }, 0))
    ).toBe('applied')
    expect(other.setControl).toHaveBeenCalledTimes(1)
    expect(other.setControl).toHaveBeenCalledWith('c', 'model', 'b', { remember: false })
  })

  it('absent du catalogue, refusé, ou retombé : jamais de repli', async () => {
    const model = (value: string) => ({ controlId: 'model', value })
    expect(await reasonOf(applyModelStrict(host('a').host, 'c', model('z'), 0))).toBe(
      'model-not-found'
    )
    const refused = host('a', ['a', 'b'], () => new Error('Invalid params: model not found: b'))
    const error = await applyModelStrict(refused.host, 'c', model('b'), 0).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(StrictModelError)
    expect(error).toMatchObject({
      reason: 'model-not-applied',
      detail: expect.stringMatching(/not found/)
    })
    const fallback = host('a', ['a', 'b'], () => 'a')
    expect(await reasonOf(applyModelStrict(fallback.host, 'c', model('b'), 0))).toBe(
      'model-not-applied'
    )
    // Un `controlId` qui désigne un autre réglage (un mode) ne règle jamais rien.
    const mode = host('a')
    const modeView = mode.host.view() as { snapshot: { controls: SessionControl[] } }
    for (const c of modeView.snapshot.controls) c.category = 'mode'
    expect(await reasonOf(applyModelStrict(mode.host, 'c', model('b'), 0))).toBe(
      'model-not-applied'
    )
    expect(mode.setControl).not.toHaveBeenCalled()
    const noSetting = {
      view: () => ({ snapshot: { controls: [] } }) as never,
      setControl: vi.fn() as never
    }
    expect(await reasonOf(applyModelStrict(noSetting, 'c', model('b'), 0))).toBe(
      'model-not-applied'
    )
  })
})

describe('modèle strict, main occupé à la fin de l’attente (fiche 345)', () => {
  const SETTLE_MS = 50

  /**
   * Agent dans un vrai processus, comme en vrai : à « set », il répond la valeur demandée, puis
   * 5 ms plus tard une mise à jour rend l'ancienne (O5, `--modele-retombe`), et pose un témoin une
   * fois la mise à jour écrite dans le tuyau.
   */
  function fallbackAgent() {
    const marker = join(mkdtempSync(join(tmpdir(), 'strict-')), 'update-ecrite')
    const child = spawn(
      process.execPath,
      [
        '-e',
        `require('node:readline').createInterface({ input: process.stdin }).on('line', () => {
          process.stdout.write('response\\n')
          setTimeout(() => {
            process.stdout.write('update\\n', () => require('node:fs').writeFileSync(process.argv[1], ''))
          }, 5)
        })`,
        marker
      ],
      { stdio: ['pipe', 'pipe', 'inherit'] }
    )
    const control: SessionControl = {
      id: 'model',
      name: 'Model',
      category: 'model',
      type: 'select',
      currentValue: 'a',
      options: [
        { value: 'a', name: 'A' },
        { value: 'b', name: 'B' }
      ]
    }
    let answered: (() => void) | undefined
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (line === 'response') {
        control.currentValue = 'b'
        answered?.()
        // Le main, occupé ailleurs juste après la réponse (machine chargée) : il ne rend la main
        // qu'une fois la mise à jour dans le tuyau et l'attente du modèle strict échue.
        const end = Date.now() + SETTLE_MS + 10
        setImmediate(() => {
          // eslint-disable-next-line no-empty -- attente active voulue : elle tient la boucle
          while (!existsSync(marker) || Date.now() < end) {}
        })
      } else if (line === 'update') control.currentValue = 'a'
    })
    const host = {
      view: () => ({ snapshot: { controls: [control] } }) as never,
      setControl: (async () =>
        new Promise<void>((resolve) => {
          answered = resolve
          child.stdin.write('set\n')
        })) as never
    }
    return { host, stop: () => child.kill() }
  }

  it('une mise à jour déjà arrivée quand l’attente finit est lue avant de juger', async () => {
    const agent = fallbackAgent()
    try {
      expect(
        await reasonOf(
          applyModelStrict(agent.host, 'c', { controlId: 'model', value: 'b' }, SETTLE_MS)
        )
      ).toBe('model-not-applied')
    } finally {
      agent.stop()
    }
  })
})
