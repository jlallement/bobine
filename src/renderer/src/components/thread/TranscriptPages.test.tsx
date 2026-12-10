import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { PAGE_SPAN, paginate, sameNode, TranscriptPage } from './TranscriptPages'

describe('pages du fil (fiche 349)', () => {
  it('regroupe les entrées consécutives par identifiant, sans clé en double', () => {
    const ids = [1, 2, PAGE_SPAN - 1, PAGE_SPAN, PAGE_SPAN + 5, 3 * PAGE_SPAN]
    const pages = paginate(ids, (id) => id)
    expect(pages.map((p) => [p.key, p.entries])).toEqual([
      ['0', [1, 2, PAGE_SPAN - 1]],
      ['1', [PAGE_SPAN, PAGE_SPAN + 5]],
      ['3', [3 * PAGE_SPAN]]
    ])
    // Une page qui revient plus loin (identifiants dans le désordre) a sa propre clé.
    expect(paginate([1, PAGE_SPAN, 2], (id) => id).map((p) => p.key)).toEqual(['0', '1', '0.1'])
  })

  it('une entrée reste dans sa page quand une entrée plus haute disparaît', () => {
    const before = paginate([10, 20, 63, 64, 70], (id) => id)
    const after = paginate([10, 63, 64, 70], (id) => id)
    expect(after.find((p) => p.entries.includes(64))?.key).toBe(
      before.find((p) => p.entries.includes(64))?.key
    )
  })

  it('compare les rendus : composant, clé, props par identité, pied par valeur, enfants', () => {
    const P = (_: Record<string, unknown>) => null
    const I = (_: { foot: unknown }) => null
    const f = () => null
    const item = { id: 1 }
    const foot = { kind: 'working', since: 5 } as const
    expect(sameNode(<P key="a" x={item} />, <P key="a" x={item} />)).toBe(true)
    expect(sameNode(<P key="a" x={item} />, <P key="b" x={item} />)).toBe(false)
    expect(sameNode(<P key="a" x={item} />, <P key="a" x={{ id: 1 }} />)).toBe(false)
    expect(sameNode(<P x={item} />, <P x={item} y={1} />)).toBe(false)
    expect(sameNode(<P onClick={f} />, <P onClick={() => null} />)).toBe(false)
    expect(sameNode(<I foot={foot} />, <I foot={{ kind: 'working', since: 5 }} />)).toBe(true)
    expect(sameNode(<I foot={foot} />, <I foot={{ kind: 'working', since: 6 }} />)).toBe(false)
    expect(sameNode([<b key="1">{item.id}</b>, null], [<b key="1">{1}</b>, null])).toBe(true)
    expect(sameNode([<b key="1" />], [<b key="1" />, <b key="2" />])).toBe(false)
    expect(sameNode(<b>un</b>, <b>deux</b>)).toBe(false)
  })

  it('une page inchangée ne refait pas son rendu ; une page touchée, si', () => {
    let renders = 0
    function Row({ value }: { value: { n: number } }) {
      renders++
      return <span>{value.n}</span>
    }
    const one = { n: 1 }
    const rows = (value: { n: number }) => [<Row key="r" value={value} />]
    const { rerender, container } = render(<TranscriptPage rows={rows(one)} />)
    expect(renders).toBe(1)
    rerender(<TranscriptPage rows={rows(one)} />)
    expect(renders).toBe(1)
    rerender(<TranscriptPage rows={rows({ n: 2 })} />)
    expect(renders).toBe(2)
    // Aucune enveloppe dans le DOM.
    expect(container.innerHTML).toBe('<span>2</span>')
  })
})
