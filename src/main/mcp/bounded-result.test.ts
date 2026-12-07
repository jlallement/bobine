import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { initLog, setVerbosity } from '../log'
import { boundedResult, cutMiddle, cutNotice, RESULT_MAX_CHARS } from './bounded-result'
import { AppToolServer } from './tool-server'
import type { AppTool } from './tools'

/** `count` lignes numérotées de `width` caractères (fin de ligne comprise). */
const lines = (count: number, width = 80) =>
  Array.from({ length: count }, (_, i) => `${`ligne ${i}`.padEnd(width - 1, '.')}\n`).join('')

/** `String.prototype.isWellFormed` (ES2024, Node 20+) : pas de moitié de paire de substitution. */
const wellFormed = (text: string): boolean =>
  (text as string & { isWellFormed(): boolean }).isWellFormed()

/** Ce que la coupe dit avoir retiré : lignes et caractères. */
function notice(text: string): { lines: number; chars: number } | undefined {
  const match = /Bobine cut this output here: (?:(\d+) more line\(s\), )?(\d+) character\(s\)/.exec(
    text
  )
  return match ? { lines: Number(match[1] ?? 0), chars: Number(match[2]) } : undefined
}

describe('sorties des outils de l’app bornées pour l’agent (fiche 334)', () => {
  it('sous la limite : le résultat tel quel, le même objet', () => {
    const result = { content: [{ type: 'text' as const, text: lines(100) }] }
    expect(boundedResult(result)).toBe(result)
  })

  it('au-delà : le début et la fin, des lignes entières, et ce qui manque dit exactement', () => {
    const text = lines(20_000)
    const out = cutMiddle(text, RESULT_MAX_CHARS)
    expect(out.length).toBeLessThan(RESULT_MAX_CHARS + 300)
    expect(out.startsWith('ligne 0.')).toBe(true)
    expect(out.endsWith(`ligne 19999${'.'.repeat(79 - 'ligne 19999'.length)}\n`)).toBe(true)
    const said = notice(out)
    expect(said).toBeDefined()
    // Rien de perdu en silence : ce qui reste plus ce qui est dit manquer, c'est tout.
    const [head = '', tail = ''] = out.split(/^\[… Bobine cut this output here[^\n]*\n/m)
    expect(head.length + (said?.chars ?? 0) + tail.length).toBe(text.length)
    expect(head.split('\n').length - 1 + (said?.lines ?? 0) + tail.split('\n').length - 1).toBe(
      20_000
    )
  })

  it('une ligne géante (JSON minifié) : coupée au caractère, sans perdre le début', () => {
    const text = `{"a":"${'x'.repeat(1_000_000)}"}`
    const out = cutMiddle(text, RESULT_MAX_CHARS)
    expect(out.length).toBeLessThan(RESULT_MAX_CHARS + 300)
    expect(out.startsWith('{"a":"xxx')).toBe(true)
    expect(out.endsWith('xxx"}')).toBe(true)
    // Coupée dans la même ligne : aucune ligne en moins, et l'avis ne le prétend pas.
    expect(notice(out)).toEqual({ lines: 0, chars: text.length - RESULT_MAX_CHARS })
    expect(out).not.toContain('more line')
  })

  it('plusieurs parties : le budget partagé, la plus courte entière, les images intactes', () => {
    const image = { type: 'image' as const, data: 'A'.repeat(500_000), mimeType: 'image/png' }
    const result = {
      content: [
        { type: 'text' as const, text: lines(300) },
        image,
        { type: 'text' as const, text: lines(5000) }
      ],
      isError: true
    }
    const out = boundedResult(result)
    expect(out.isError).toBe(true)
    expect(out.content[0]).toBe(result.content[0])
    expect(out.content[1]).toBe(image)
    const last = out.content[2]
    expect(last?.type === 'text' && notice(last.text)).toBeTruthy()
    const texts = out.content.flatMap((c) => (c.type === 'text' ? [c.text] : []))
    expect(texts.join('').length).toBeLessThan(RESULT_MAX_CHARS + 300)
  })

  it('jamais au milieu d’un emoji : le texte rendu reste bien formé', () => {
    for (const budget of [51, 52, 53, 100, 101]) {
      const out = cutMiddle('😀'.repeat(1000), budget)
      expect(wellFormed(out), `budget ${budget}`).toBe(true)
      expect(notice(out)?.lines, `budget ${budget}`).toBe(0)
    }
    const lines = `${'😀'.repeat(40)}\n`.repeat(50)
    expect(wellFormed(cutMiddle(lines, 333))).toBe(true)
  })

  it('une petite partie après une longue (l’erreur finale d’un outil) reste entière', () => {
    const out = boundedResult(
      {
        content: [
          { type: 'text' as const, text: 'x'.repeat(200) },
          { type: 'text' as const, text: 'Error: boom' }
        ]
      },
      100
    )
    expect(out.content[1]).toEqual({ type: 'text', text: 'Error: boom' })
  })

  it('un avis plus long que ce qu’il cache : le texte tel quel', () => {
    const text = 'y'.repeat(120)
    expect(cutMiddle(text, 100)).toBe(text)
    expect(cutMiddle('court', 0)).toBe('court')
  })

  it('la ligne de la coupe est en anglais (pour l’agent) et dit quoi faire', () => {
    expect(cutNotice(0, 7)).toBe(
      '[… Bobine cut this output here: 7 character(s) not shown. Ask for less (fewer lines, a smaller max_chars, a narrower search) to see them.]'
    )
    expect(cutNotice(3, 120)).toBe(
      '[… Bobine cut this output here: 3 more line(s), 120 character(s) not shown. Ask for less (fewer lines, a smaller max_chars, a narrower search) to see them.]'
    )
  })
})

describe('serveur MCP : ce que reçoit l’agent (fiche 334)', () => {
  const servers: AppToolServer[] = []
  afterEach(() => servers.splice(0).forEach((s) => s.stop()))

  it('un outil qui rend 1,6 Mo de texte : l’agent en reçoit moins de 130 Kio, la coupe dite', async () => {
    const server = new AppToolServer()
    servers.push(server)
    await server.start()
    const big = lines(20_000)
    const flood: AppTool = {
      definition: { name: 'flood', description: 'Sortie longue', inputSchema: { type: 'object' } },
      autoAllow: true,
      call: async () => ({ content: [{ type: 'text', text: big }] })
    }
    const endpoint = server.register([flood])
    if (!endpoint) throw new Error('point d’accès attendu')
    const response = await fetch(endpoint.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'flood', arguments: {} }
      })
    })
    const body = await response.text()
    const reply = JSON.parse(body) as { result: { content: { type: string; text: string }[] } }
    const text = reply.result.content[0]?.text ?? ''
    // Mesure (fiche 334) : 1 600 000 caractères avant, la limite après.
    expect(big.length).toBe(1_600_000)
    expect(body.length).toBeLessThan(130 * 1024)
    expect(notice(text)?.lines).toBeGreaterThan(18_000)
  })

  it('une erreur géante est bornée aussi ; le journal dit la taille d’origine', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mcp-coupe-'))
    initLog(dir)
    const server = new AppToolServer()
    servers.push(server)
    await server.start()
    const huge = lines(5_000)
    const tools: AppTool[] = [
      {
        definition: { name: 'boom', description: 'Échoue', inputSchema: { type: 'object' } },
        autoAllow: true,
        call: async () => {
          throw new Error(huge)
        }
      },
      {
        definition: {
          name: 'flood',
          description: 'Sortie longue',
          inputSchema: { type: 'object' }
        },
        autoAllow: true,
        call: async () => ({ content: [{ type: 'text', text: huge }] })
      }
    ]
    const endpoint = server.register(tools)
    if (!endpoint) throw new Error('point d’accès attendu')
    const call = async (name: string) => {
      const response = await fetch(endpoint.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name } })
      })
      return (await response.json()) as {
        result: { content: { type: string; text: string }[]; isError?: boolean }
      }
    }
    try {
      setVerbosity('detailed')
      const failed = await call('boom')
      expect(failed.result.isError).toBe(true)
      const text = failed.result.content[0]?.text ?? ''
      expect(text.length).toBeLessThan(RESULT_MAX_CHARS + 300)
      expect(notice(text)?.lines).toBeGreaterThan(3_000)
      await call('flood')
    } finally {
      setVerbosity('normal')
    }
    const log = readFileSync(join(dir, 'agents.log'), 'utf8')
    expect(log).toMatch(
      /MCP ← boom en .*erreur « .*» \(coupé pour l'agent : 400000 caractères à l'origine\)$/m
    )
    expect(log).toMatch(/MCP ← flood en .*\(coupé pour l'agent : 400000 caractères à l'origine\)$/m)
  })
})
