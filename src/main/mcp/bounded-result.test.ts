import { afterEach, describe, expect, it } from 'vitest'
import { boundedResult, cutMiddle, cutNotice, RESULT_MAX_CHARS } from './bounded-result'
import { AppToolServer } from './tool-server'
import type { AppTool } from './tools'

/** `count` lignes numérotées de `width` caractères (fin de ligne comprise). */
const lines = (count: number, width = 80) =>
  Array.from({ length: count }, (_, i) => `${`ligne ${i}`.padEnd(width - 1, '.')}\n`).join('')

/** Ce que la coupe dit avoir retiré : lignes et caractères. */
function notice(text: string): { lines: number; chars: number } | undefined {
  const match = /Bobine cut this output here: (\d+) more line\(s\), (\d+) character\(s\)/.exec(text)
  return match ? { lines: Number(match[1]), chars: Number(match[2]) } : undefined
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
    expect(notice(out)).toEqual({ lines: 1, chars: text.length - RESULT_MAX_CHARS })
  })

  it('plusieurs parties : le budget partagé dans l’ordre, les images intactes', () => {
    const image = { type: 'image' as const, data: 'A'.repeat(500_000), mimeType: 'image/png' }
    const result = {
      content: [
        { type: 'text' as const, text: lines(1000) },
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

  it('la ligne de la coupe est en anglais (pour l’agent) et dit quoi faire', () => {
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
})
