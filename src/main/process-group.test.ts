import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  groupAlive,
  LEFTOVERS_WINDOW_MS,
  noteExit,
  settleStoppedGroups,
  STOP_GRACE_MS,
  stopGroup,
  stoppingGroups,
  terminateGroup
} from './process-group'

/** Faux processus enfant : pid, état de sortie et `kill`. */
function fakeChild(pid: number | undefined): ChildProcess {
  return Object.assign(new EventEmitter(), {
    pid,
    exitCode: null,
    signalCode: null,
    kill: vi.fn(() => true)
  }) as unknown as ChildProcess
}

/** Sortie notée comme par `startProcess` (`noteExit`), puis émise. */
function exited(
  child: ChildProcess,
  end: { exitCode?: number; signalCode?: NodeJS.Signals }
): ChildProcess {
  noteExit(child)
  Object.assign(child, end)
  child.emit('exit', end.exitCode ?? null, end.signalCode ?? null)
  return child
}

describe('arrêt d’un groupe de processus', () => {
  let kill: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    kill = vi.spyOn(process, 'kill').mockImplementation(() => true)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('SIGTERM au groupe, puis SIGKILL au groupe au bout de 3 s', () => {
    const child = fakeChild(4242)
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    expect(kill.mock.calls).toEqual([[-4242, 'SIGTERM']])
    vi.advanceTimersByTime(STOP_GRACE_MS - 1)
    expect(kill).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    expect(kill.mock.calls).toEqual([
      [-4242, 'SIGTERM'],
      [-4242, 'SIGKILL']
    ])
  })

  it('SIGKILL au groupe même si le chef est sorti entre-temps (ses descendants restent)', () => {
    const child = fakeChild(4242)
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    Object.assign(child, { signalCode: 'SIGTERM' })
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill).toHaveBeenLastCalledWith(-4242, 'SIGKILL')
  })

  it('chef sorti à l’instant, groupe encore peuplé (fiche 195) : SIGTERM puis SIGKILL au groupe seul', () => {
    const child = exited(fakeChild(4242), { signalCode: 'SIGKILL' })
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill.mock.calls).toEqual([
      [-4242, 'SIGTERM'],
      [-4242, 'SIGKILL']
    ])
    expect(child.kill).not.toHaveBeenCalled()
  })

  it('chef sorti depuis longtemps : aucun signal (son numéro de groupe a pu être repris)', () => {
    const child = exited(fakeChild(4242), { exitCode: 1 })
    vi.advanceTimersByTime(LEFTOVERS_WINDOW_MS + 1)
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill).not.toHaveBeenCalled()
    expect(child.kill).not.toHaveBeenCalled()
  })

  it('chef sorti, heure de sortie inconnue (pas lancé par `startProcess`) : aucun signal', () => {
    const child = Object.assign(fakeChild(4242), { exitCode: 0 })
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill).not.toHaveBeenCalled()
    expect(child.kill).not.toHaveBeenCalled()
  })

  it('chef sorti à l’instant, groupe vide : rien, et jamais le pid seul', () => {
    kill.mockImplementation((pid: number) => {
      if (pid < 0) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
      return true
    })
    const child = exited(fakeChild(4242), { exitCode: 0 })
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill.mock.calls.every(([pid]: unknown[]) => (pid as number) < 0)).toBe(true)
    expect(kill.mock.calls.filter((call: unknown[]) => call[1] === 'SIGKILL')).toEqual([])
    expect(child.kill).not.toHaveBeenCalled()
  })

  it('sans pid, ou plus personne dans le groupe : `child.kill()`', () => {
    const noPid = fakeChild(undefined)
    stopGroup(noPid, STOP_GRACE_MS, 'darwin')
    expect(noPid.kill).toHaveBeenCalled()

    kill.mockImplementation(() => {
      throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
    })
    const gone = fakeChild(4242)
    stopGroup(gone, STOP_GRACE_MS, 'darwin')
    expect(gone.kill).toHaveBeenCalled()
    vi.advanceTimersByTime(STOP_GRACE_MS)
    // Pas de SIGKILL programmé pour un groupe qui n'existait déjà plus.
    expect(kill.mock.calls.filter((call: unknown[]) => call[1] === 'SIGKILL')).toEqual([])
  })

  it('groupe refusé (pas un chef de groupe) : sondage du processus seul, sans signal destructif', () => {
    kill.mockImplementation((pid: number) => {
      if (pid < 0) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
      return true
    })
    expect(groupAlive(77)).toBe(true)
    expect(kill.mock.calls).toEqual([
      [-77, 0],
      [77, 0]
    ])
  })

  it('groupe vidé avant le SIGKILL : rien au pid seul (il a pu être réattribué)', () => {
    let groupGone = false
    kill.mockImplementation((pid: number) => {
      if (pid < 0 && groupGone) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
      return true
    })
    expect(terminateGroup(4242)).toBe(true)
    groupGone = true
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill.mock.calls).toEqual([
      [-4242, 'SIGTERM'],
      [-4242, 'SIGKILL']
    ])
  })

  it('processus seul (pas un groupe) : arrêt par son handle, jamais de SIGKILL à son pid', () => {
    kill.mockImplementation((pid: number) => {
      if (pid < 0) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
      return true
    })
    const child = fakeChild(4242)
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    expect(child.kill).toHaveBeenCalledWith('SIGTERM')
    // Sorti pendant le délai : son pid a pu être réattribué à un autre processus.
    Object.assign(child, { signalCode: 'SIGTERM' })
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(kill.mock.calls.filter((call: unknown[]) => call[0] === 4242)).toEqual([])
    expect(child.kill).toHaveBeenCalledTimes(1)
  })

  it('processus seul qui ignore SIGTERM : SIGKILL par son handle au bout du délai', () => {
    kill.mockImplementation((pid: number) => {
      if (pid < 0) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
      return true
    })
    const child = fakeChild(4242)
    stopGroup(child, STOP_GRACE_MS, 'darwin')
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(child.kill).toHaveBeenLastCalledWith('SIGKILL')
    expect(kill.mock.calls.filter((call: unknown[]) => call[0] === 4242)).toEqual([])
  })

  it('terminateGroup : rend `false` et ne programme rien si le groupe a disparu', () => {
    kill.mockImplementation(() => {
      throw new Error('kill ESRCH')
    })
    expect(terminateGroup(9)).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

// Jamais atteint pendant l'essai : le SIGKILL du minuteur ne doit pas viser un vrai processus après coup.
const NEVER = 2_147_483_647

describe('en quittant : SIGKILL des groupes arrêtés (fiche 195)', () => {
  afterEach(() => vi.restoreAllMocks())

  /** Faux `process.kill` : groupes vivants jusqu'à leur SIGKILL (ou leur départ). */
  function fakeKill(alive: Set<number>) {
    return vi.spyOn(process, 'kill').mockImplementation((pid, signal) => {
      const group = Math.abs(pid)
      if (!alive.has(group)) throw new Error('ESRCH')
      if (signal === 'SIGKILL') alive.delete(group)
      return true
    })
  }

  it('groupe qui ignore SIGTERM : SIGKILL au bout de l’attente, avant la sortie du main', async () => {
    const kill = fakeKill(new Set([5151]))
    expect(terminateGroup(5151, NEVER)).toBe(true)
    expect(stoppingGroups()).toEqual([5151])
    expect(await settleStoppedGroups(30, 5)).toBe(1)
    expect(kill).toHaveBeenCalledWith(-5151, 'SIGKILL')
    expect(stoppingGroups()).toEqual([])
  })

  it('processus seul (pas un groupe) : jamais attendu ni tué au pid en quittant', async () => {
    const kill = vi.spyOn(process, 'kill').mockImplementation((pid) => {
      if (pid < 0) throw new Error('ESRCH')
      return true
    })
    // Pas un groupe : rien envoyé ni programmé (l'arrêt d'un processus seul passe par son handle).
    expect(terminateGroup(7171, NEVER)).toBe(false)
    expect(stoppingGroups()).toEqual([])
    expect(await settleStoppedGroups(30, 5)).toBe(0)
    expect(kill).not.toHaveBeenCalledWith(7171, 'SIGTERM')
    expect(kill).not.toHaveBeenCalledWith(7171, 'SIGKILL')
    expect(kill).not.toHaveBeenCalledWith(-7171, 'SIGKILL')
  })

  it('groupe sorti de lui-même : rien à attendre, aucun SIGKILL', async () => {
    const alive = new Set([6161])
    const kill = fakeKill(alive)
    terminateGroup(6161, NEVER)
    alive.delete(6161)
    // Horloge figée (chasse 1.4) : « rien à attendre » se prouve sans temps écoulé. La promesse se
    // règle sans que l'horloge avance ; une attente, même d'un pas, la laisserait pendante.
    vi.useFakeTimers()
    try {
      let settled: number | undefined
      void settleStoppedGroups(1000, 5).then((n) => (settled = n))
      await vi.advanceTimersByTimeAsync(0)
      expect(settled).toBe(0)
    } finally {
      vi.useRealTimers()
    }
    expect(kill).not.toHaveBeenCalledWith(-6161, 'SIGKILL')
  })
})

describe('arrêt sous Windows sans objets de tâche (fiche 229, lot 7a)', () => {
  let kill: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    kill = vi.spyOn(process, 'kill').mockImplementation(() => true)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('par le handle du processus, jamais par son numéro (réattribué sous Windows)', () => {
    const child = fakeChild(4242)
    stopGroup(child, STOP_GRACE_MS, 'win32')
    expect(child.kill).toHaveBeenCalledWith('SIGTERM')
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(child.kill).toHaveBeenLastCalledWith('SIGKILL')
    expect(kill).not.toHaveBeenCalled()
  })

  it('sorti avant la fin du délai : plus rien ; déjà sorti : rien du tout', () => {
    const child = fakeChild(4242)
    stopGroup(child, STOP_GRACE_MS, 'win32')
    Object.assign(child, { exitCode: 1 })
    vi.advanceTimersByTime(STOP_GRACE_MS)
    expect(child.kill).toHaveBeenCalledTimes(1)
    const gone = Object.assign(fakeChild(4243), { exitCode: 0 })
    stopGroup(gone, STOP_GRACE_MS, 'win32')
    expect(gone.kill).not.toHaveBeenCalled()
    expect(kill).not.toHaveBeenCalled()
  })
})
