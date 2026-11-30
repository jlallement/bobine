/**
 * Scénario `ecriture-litterale` (fiche 311, cinquième revue UI) : il ne prouve quelque chose que si
 * son texte final, rendu comme dans l'app (react-markdown + GFM), garde droits les astérisques
 * littéraux à nu (`2**10`, `3 * 4`) et ne met en forme que la vraie emphase. Les motifs de fichiers
 * de la première phrase sont en code : à nu, CommonMark pourrait les apparier.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { describe, expect, it } from 'vitest'
import { scenarios } from './scenarios.mts'

function finalText(): string {
  const step = scenarios['ecriture-litterale']?.steps[0]
  if (step?.kind !== 'text') throw new Error('ecriture-litterale : un seul pas de texte attendu')
  return step.text
}

const html = (markdown: string) =>
  renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, markdown))

describe('scénario ecriture-litterale', () => {
  it('motifs de la première phrase en code, astérisques littéraux à nu sur une autre ligne', () => {
    const text = finalText()
    expect(text).toContain('`*.ts`')
    expect(text).toContain('`**/*.test.ts`')
    expect(text).toContain('`/usr/*/bin`')
    const bare = text.split('\n').find((line) => line.includes('2**10'))
    expect(bare).toBeDefined()
    expect(bare).not.toContain('`')
    expect(bare).toContain('3 * 4')
  })

  it('rendu final : les astérisques à nu restent droits, seule la vraie emphase est mise en forme', () => {
    const out = html(finalText())
    expect(out).toContain('2**10 = 1 024 et 3 * 4 = 12')
    expect(out).toContain('<code>**/*.test.ts</code>')
    expect([...out.matchAll(/<em>(.*?)<\/em>/g)].map((m) => m[1])).toEqual([
      'vraie emphase qui s’écrit lentement',
      'souligné en italique'
    ])
    expect([...out.matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1])).toEqual([
      'gras qui arrive mot à mot'
    ])
  })
})
