import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { methods } from '../shared/acp-sdk.mts'
import { agentText, initialize, playTurn, withMockAgent } from './testing.mts'
import { scenarios } from './scenarios.mts'
import { TurnCancelled } from './scenario.mts'
import { heldTurnsFile, waitWhileLocked, whenUnlocked } from './verrou-fin-de-tour.mts'

const CWD = '/tmp/projet'
const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** Un chemin de verrou dans un dossier jetable, posé ou non. */
function lockPath(present: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), 'mock-verrou-'))
  dirs.push(dir)
  const lock = join(dir, 'verrou')
  if (present) writeFileSync(lock, '')
  return lock
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Le tour de l'agent est retenu par le verrou : il s'est inscrit dans le fichier des tours retenus
 * (une ligne, son identifiant de session). L'évènement attendu, plutôt qu'une durée (fiche 250).
 */
async function held(lock: string): Promise<string> {
  let content = ''
  await vi.waitFor(
    () => {
      content = existsSync(heldTurnsFile(lock)) ? readFileSync(heldTurnsFile(lock), 'utf8') : ''
      expect(content).toMatch(/\n$/)
    },
    { timeout: 10_000, interval: 20 }
  )
  return content
}

describe('verrou de fin de tour (fiche 223)', () => {
  it('sans fichier : passe tout de suite, sans s’inscrire comme retenu', async () => {
    const lock = lockPath(false)
    await expect(
      waitWhileLocked(lock, 'ses_1', new AbortController().signal)
    ).resolves.toBeUndefined()
    expect(existsSync(heldTurnsFile(lock))).toBe(false)
  })

  it('fichier posé : attend sa disparition', async () => {
    const lock = lockPath(true)
    let released = false
    const waiting = waitWhileLocked(lock, 'ses_1', new AbortController().signal, 5).then(() => {
      released = true
    })
    expect(readFileSync(heldTurnsFile(lock), 'utf8')).toBe('ses_1\n')
    await sleep(60)
    expect(released).toBe(false)
    rmSync(lock)
    await waiting
    expect(released).toBe(true)
  })

  it('annulation pendant l’attente : TurnCancelled', async () => {
    const abort = new AbortController()
    const waiting = waitWhileLocked(lockPath(true), 'ses_1', abort.signal, 5)
    abort.abort()
    await expect(waiting).rejects.toBeInstanceOf(TurnCancelled)
  })

  it('agent : le scénario est joué, mais le tour ne finit qu’une fois le verrou enlevé', async () => {
    const lock = lockPath(true)
    let firstUpdateAt = 0
    let removedAt = 0
    let heldBeforeRemoval = ''
    const turn = await withMockAgent(
      { scenario: 'streaming-texte', args: ['--verrou-fin-de-tour', lock] },
      async (ctx) => {
        await initialize(ctx)
        return ctx.buildSession(CWD).withSession((session) =>
          playTurn(session, 'Bonjour', () => {
            if (firstUpdateAt) return
            firstUpdateAt = Date.now()
            // Le texte part pendant que le verrou tient ; on l'enlève une fois le tour retenu.
            void held(lock).then((content) => {
              heldBeforeRemoval = content
              removedAt = Date.now()
              rmSync(lock)
            })
          })
        )
      }
    )
    const endedAt = Date.now()
    expect(turn.stopReason).toBe('end_turn')
    expect(removedAt).toBeGreaterThan(0)
    expect(endedAt).toBeGreaterThanOrEqual(removedAt)
    expect(existsSync(lock)).toBe(false)
    // Le tour s'est inscrit comme retenu, une ligne : son identifiant de session.
    expect(heldBeforeRemoval).toMatch(/^\S+\n$/)
    expect(agentText(turn.updates)).toBe(
      (scenarios['streaming-texte']?.steps[0] as { text: string }).text
    )
  })

  it('agent : session/cancel libère un tour verrouillé (stopReason cancelled)', async () => {
    const lock = lockPath(true)
    const turn = await withMockAgent(
      { scenario: 'streaming-texte', args: ['--verrou-fin-de-tour', lock] },
      async (ctx) => {
        await initialize(ctx)
        return ctx.buildSession(CWD).withSession((session) => {
          let sent = false
          return playTurn(session, 'Bonjour', () => {
            if (sent) return
            sent = true
            // Annulé pendant que le verrou retient le tour (pas pendant le texte).
            void held(lock).then(
              () => void ctx.notify(methods.agent.session.cancel, { sessionId: session.sessionId })
            )
          })
        })
      }
    )
    expect(turn.stopReason).toBe('cancelled')
    expect(existsSync(lock)).toBe(true)
  })
})

describe('verrou des coûts tardifs (`--cout-bob-verrou`, fiche 322)', () => {
  it('sans verrou : écrit tout de suite', () => {
    const write = vi.fn()
    whenUnlocked(lockPath(false), write)
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('verrou posé : rien avant son retrait, puis tout, dans l’ordre d’arrivée', async () => {
    const lock = lockPath(true)
    const written: number[] = []
    whenUnlocked(lock, () => written.push(1), 5)
    whenUnlocked(lock, () => written.push(2), 5)
    // Une dizaine de relectures du verrou (toutes les 5 ms) : toujours rien d'écrit.
    await sleep(50)
    expect(written).toEqual([])
    rmSync(lock)
    await vi.waitFor(() => expect(written).toEqual([1, 2]))
  })
})
