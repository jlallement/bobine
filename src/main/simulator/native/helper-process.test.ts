import { spawn } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import { groupAlive } from '../../process-group'
import { HelperProcess } from './helper-process'

// Une vraie aide simulée par node : elle dit hello, répond aux `ping`, ignore SIGTERM et lance un
// petit-enfant ; l'arrêt doit emporter tout le groupe (SIGTERM puis SIGKILL), jamais le pid seul.
const SCRIPT = `
process.on('SIGTERM', () => {})
require('node:child_process').spawn(process.execPath, ['-e', 'process.on("SIGTERM",()=>{});setInterval(()=>{},1000)'], { stdio: 'ignore' })
console.log(JSON.stringify({ type: 'hello', protocol: 3, helper: '0.1.0', coreSimulator: '1174.21', hid: 'dtuhid', frames: true, screen: { width: 402, height: 874, scale: 3 } }))
require('node:readline').createInterface({ input: process.stdin }).on('line', (l) => {
  const m = JSON.parse(l)
  if (m.op === 'ping') console.log(JSON.stringify({ id: m.id, ok: true }))
})
setInterval(() => {}, 1000)
`

describe.skipIf(process.platform === 'win32')('aide native : vrai processus', () => {
  it('lancée dans son groupe, répond, puis arrêtée avec tout son groupe même si elle ignore SIGTERM', async () => {
    let exited: ((value: [string, boolean]) => void) | undefined
    const exit = new Promise<[string, boolean]>((resolve) => (exited = resolve))
    const helper = new HelperProcess({
      udid: 'REEL',
      spawn: () => {
        const command = [process.execPath, '-e', SCRIPT]
        const child = spawn(command[0] as string, command.slice(1), {
          stdio: ['pipe', 'pipe', 'pipe'],
          detached: true
        })
        return { child, command }
      },
      onExit: (reason, expected) => exited?.([reason, expected])
    })
    const hello = await helper.start()
    expect(hello.screen).toEqual({ width: 402, height: 874, scale: 3 })
    await expect(helper.request('ping', {}, 5000)).resolves.toMatchObject({ ok: true })
    const pid = (helper as unknown as { child: { pid: number } }).child.pid
    expect(groupAlive(pid)).toBe(true)
    helper.stop()
    const [, expected] = await exit
    expect(expected).toBe(true)
    // Le petit-enfant (même groupe) part avec le SIGKILL du groupe, 3 s après le SIGTERM.
    await vi.waitFor(() => expect(groupAlive(pid)).toBe(false), { timeout: 6000, interval: 100 })
  }, 10_000)
})

describe('aide native : arrêtée avant son lancement', () => {
  it('stop() puis start() : rien n’est lancé, start rejette (revue 337, M1)', async () => {
    const spawnHelper = vi.fn()
    const helper = new HelperProcess({ udid: 'OUBLIE', spawn: spawnHelper })
    helper.stop()
    await expect(helper.start()).rejects.toThrow(/stopped before it started/)
    expect(spawnHelper).not.toHaveBeenCalled()
  })
})
