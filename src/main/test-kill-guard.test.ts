import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { ours } from './test-kill-guard'

/** Faux processus lancé : en cours, ou sorti. */
const child = (exited = false) =>
  Object.assign(new EventEmitter(), {
    exitCode: exited ? 0 : null,
    signalCode: null
  }) as unknown as ChildProcess

const me = process.pid

describe('garde-fou des signaux dans les essais (fiche 138)', () => {
  it('processus lancé et vivant, ou son groupe : permis sans `ps`', () => {
    const guard = {
      spawned: new Map([[4242, child()]]),
      allowed: new Set<number>(),
      violations: []
    }
    const ps = () => {
      throw new Error('ps ne doit pas être lu')
    }
    expect(ours(4242, guard, ps)).toBe(true)
    expect(ours(-4242, guard, ps)).toBe(true)
  })

  it('processus lancé mais sorti : son pid seul est refusé (il a pu être repris)', () => {
    const guard = {
      spawned: new Map([[4242, child(true)]]),
      allowed: new Set<number>(),
      violations: []
    }
    expect(ours(4242, guard, () => [{ pid: 4242, ppid: 1, pgid: 4242 }])).toBe(false)
  })

  it('descendant du worker : permis ; étranger (pnpm, vitest…) : refusé', () => {
    const guard = { spawned: new Map(), allowed: new Set<number>(), violations: [] }
    const rows = () => [
      { pid: 500, ppid: me, pgid: 500 },
      { pid: 501, ppid: 500, pgid: 500 },
      { pid: 900, ppid: 1, pgid: 900 }
    ]
    expect(ours(501, guard, rows)).toBe(true)
    expect(ours(-500, guard, rows)).toBe(true)
    expect(ours(900, guard, rows)).toBe(false)
    expect(ours(-900, guard, rows)).toBe(false)
  })

  it('jamais le worker lui-même ni son groupe par 0 ; un pid permis par l’essai passe', () => {
    const guard = { spawned: new Map(), allowed: new Set([900]), violations: [] }
    expect(ours(0, guard, () => [])).toBe(false)
    expect(ours(me, guard, () => [])).toBe(false)
    expect(ours(900, guard, () => [])).toBe(true)
  })
})
