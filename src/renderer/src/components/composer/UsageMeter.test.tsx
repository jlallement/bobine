import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen } from '@testing-library/react'
import { t } from 'i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { endTurn, withAsideCost, type ConversationUsage } from '@shared/usage'
import { UsageMeter } from './UsageMeter'

beforeAll(() => {
  // Le positionnement des menus (Radix) suit la taille de leur contenu ; jsdom ne la mesure pas.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')

function meter(usage: ConversationUsage) {
  return (
    <Tooltip.Provider>
      <UsageMeter usage={usage} agentLabel="Agent factice" />
    </Tooltip.Provider>
  )
}

describe('détail de la consommation : le seul endroit où le coût se voit (fiche 113)', () => {
  it('coût cumulé, moyenne par échange et une ligne par échange, le plus récent en haut', () => {
    render(
      meter({
        context: { used: 2550, size: 200_000 },
        cost: { amount: 0.025, currency: 'USD' },
        tokens: {
          input: 2050,
          output: 500,
          cachedRead: 0,
          cachedWrite: 0,
          thought: 0,
          total: 2550,
          turns: 2
        },
        turns: [
          { at: 1, input: 1000, output: 200, total: 1200, costStart: 0, costEnd: 0.01 },
          { at: 2, input: 1050, output: 300, total: 1350, costStart: 0.01, costEnd: 0.025 }
        ]
      })
    )
    fireEvent.click(screen.getByTestId('usage-meter'))
    // Coût en dollars annoncé par l'agent : une estimation (fiche 245, D8).
    expect(plain(screen.getByTestId('usage-cost').textContent)).toBe('≈ 0,025 $US')
    expect(plain(screen.getByTestId('usage-average').textContent)).toContain(
      '≈ 0,0125 $US · 1 275 jetons'
    )
    const turns = screen.getAllByTestId('usage-turn').map((li) => plain(li.textContent))
    expect(turns).toHaveLength(2)
    expect(turns[0]).toContain('≈ 0,015 $US')
    expect(turns[0]).toContain('1,1k → 300')
    expect(turns[1]).toContain('≈ 0,01 $US')
  })

  it('agent qui ne donne que son coût (comme Bob) : la puce montre le coût, lignes sans jetons', () => {
    render(
      meter({
        cost: { amount: 0.025, currency: 'bobcoins' },
        turns: [
          { at: 1, costStart: 0, costEnd: 0.0125 },
          { at: 2, costStart: 0.0125, costEnd: 0.025 }
        ]
      })
    )
    expect(plain(screen.getByTestId('usage-meter').textContent)).toBe('0,025 Bobcoins')
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(plain(screen.getByTestId('usage-average').textContent)).toContain('0,0125 Bobcoins')
    const rows = screen.getAllByTestId('usage-turn')
    expect(rows).toHaveLength(2)
    expect(rows.every((li) => li.classList.contains('cost-only'))).toBe(true)
    expect(rows[0]?.querySelector('.cost-turn-tokens')).toBeNull()
  })

  it('après un changement de session : total de la conversation, cette session et l’autre agent à part (fiche 164)', () => {
    render(
      meter({
        cost: { amount: 0.25, currency: 'bobcoins' },
        earlier: { bobcoins: 2, USD: 0.4 }
      })
    )
    expect(plain(screen.getByTestId('usage-meter').textContent)).toBe('2,25 Bobcoins')
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(plain(screen.getByTestId('usage-cost').textContent)).toBe('2,25 Bobcoins')
    expect(plain(screen.getByTestId('usage-session-cost').textContent)).toContain('0,25 Bobcoins')
    expect(plain(screen.getByTestId('usage-other-cost').textContent)).toContain('0,40 $US')
  })

  it('sans échange rapporté : ni moyenne ni liste', () => {
    render(meter({ context: { used: 10, size: 100 } }))
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(screen.queryByTestId('usage-average')).toBeNull()
    expect(screen.queryByTestId('usage-turns')).toBeNull()
  })

  it('tour réel d’OpenCode : jetons traités = entrée + sortie, cache et réflexion à part, coût estimé (fiche 245)', () => {
    // Tour de la mère de la recette du 2026-11-17 (scénario factice `jetons-opencode`).
    const usage = endTurn(
      { context: { used: 19_711, size: 1_050_000 }, cost: { amount: 0.007455, currency: 'USD' } },
      {
        inputTokens: 28_149,
        outputTokens: 6_906,
        cachedReadTokens: 96_384,
        thoughtTokens: 447,
        totalTokens: 131_886
      }
    )
    render(meter(usage))
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(plain(screen.getByTestId('usage-tokens').textContent)).toBe('35 055')
    const apart = plain(screen.getByTestId('usage-apart').textContent)
    expect(apart).toContain('96 384')
    expect(apart).toContain('447')
    expect(plain(screen.getByTestId('usage-details').textContent)).not.toContain('131 886')
    expect(plain(screen.getByTestId('usage-cost').textContent)).toBe('≈ 0,0075 $US')
    expect(screen.getByTestId('usage-cost-hint').textContent).toContain('Agent factice')
    expect(plain(screen.getByTestId('usage-average').textContent)).toContain('35 055 jetons')
  })

  it('coût nul d’un modèle payant : « coût inconnu », dit pourquoi (fiche 266, D12)', () => {
    const usage: ConversationUsage = {
      cost: { amount: 0, currency: 'USD' },
      turns: [
        { model: { id: 'openai/gpt-6.1-sol', name: 'GPT-6.1 Sol' }, costStart: 0, costEnd: 0 }
      ]
    }
    render(meter(usage))
    expect(screen.getByTestId('usage-meter').textContent).toBe('coût inconnu')
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(screen.getByTestId('usage-cost').textContent).toBe('coût inconnu')
    expect(screen.getByTestId('usage-cost-hint').textContent).toContain('ne se dit pas gratuit')
  })

  it('avant tout tour, le coût nul se lit d’après le modèle choisi (revue QA, fiche 266)', () => {
    const zero: ConversationUsage = { cost: { amount: 0, currency: 'USD' } }
    const { unmount } = render(
      <Tooltip.Provider>
        <UsageMeter
          usage={zero}
          agentLabel="OpenCode"
          model={{ value: 'opencode/x-free', name: 'X Free' }}
        />
      </Tooltip.Provider>
    )
    expect(screen.getByTestId('usage-meter').textContent).toBe('gratuit')
    unmount()
    render(
      <Tooltip.Provider>
        <UsageMeter
          usage={zero}
          agentLabel="OpenCode"
          model={{ value: 'openai/gpt', name: 'GPT' }}
        />
      </Tooltip.Provider>
    )
    expect(screen.getByTestId('usage-meter').textContent).toBe('coût inconnu')
  })

  it('« gratuit » : l’aide dit le coût nul annoncé, sans parler de facturation (fiche 292)', () => {
    const usage: ConversationUsage = {
      cost: { amount: 0, currency: 'USD' },
      turns: [
        {
          model: { id: 'opencode/deepseek-v4.1-flash-free', name: 'DeepSeek V4.1 Flash Free' },
          costStart: 0,
          costEnd: 0
        }
      ]
    }
    render(meter(usage))
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(screen.getByTestId('usage-cost').textContent).toBe('gratuit')
    expect(plain(screen.getByTestId('usage-cost-hint').textContent)).toBe(
      'Agent factice annonce un coût nul : modèle gratuit.'
    )
  })

  it('bobcoins de Bob : ni « ≈ » ni explication d’estimation (fiche 245)', () => {
    render(meter({ cost: { amount: 0.0632, currency: 'bobcoins' } }))
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(screen.getByTestId('usage-cost').textContent).not.toContain('≈')
    expect(screen.queryByTestId('usage-cost-hint')).toBeNull()
  })

  it('total estimé après une compaction (fiche 257) : « ≈ » sur la puce et le détail, expliqué', () => {
    render(meter({ context: { used: 9_871, size: 628_000, estimated: true } }))
    const chip = screen.getByTestId('usage-meter')
    expect(plain(chip.textContent)).toBe('≈ 2 %')
    expect(chip.hasAttribute('data-estimated')).toBe(true)
    fireEvent.click(chip)
    expect(plain(screen.getByTestId('usage-context-value').textContent)).toMatch(/^≈ .+\(≈ 2 %\)$/)
    expect(screen.getByTestId('usage-context-estimated').textContent).toContain('Agent factice')
  })

  it('chiffre de l’agent : ni « ≈ » ni explication', () => {
    render(meter({ context: { used: 11_965, size: 628_000 } }))
    const chip = screen.getByTestId('usage-meter')
    expect(plain(chip.textContent)).toBe('2 %')
    fireEvent.click(chip)
    expect(screen.getByTestId('usage-context-value').textContent).not.toContain('≈')
    expect(screen.queryByTestId('usage-context-estimated')).toBeNull()
  })
})

/**
 * Remplaçants des vérifications de composant de `e2e/suites/usage.mjs` (n° 1, 6, 11, 12) et
 * `cout-connexion.mjs` (n° 3).
 */
describe('puce de consommation — remplaçants des e2e', () => {
  it('rien d’affiché avant le premier échange (usage n° 1)', () => {
    const { container } = render(meter({}))
    expect(screen.queryByTestId('usage-meter')).toBeNull()
    expect(container.textContent).toBe('')
  })

  it('« Toute la consommation… » referme le détail et mène au tableau (usage n° 6)', () => {
    const onOpenUsage = vi.fn()
    render(
      <Tooltip.Provider>
        <UsageMeter
          usage={{ context: { used: 10, size: 100 } }}
          agentLabel="Agent factice"
          onOpenUsage={onOpenUsage}
        />
      </Tooltip.Provider>
    )
    fireEvent.click(screen.getByTestId('usage-meter'))
    const all = screen.getByTestId('usage-open-board')
    expect(all.textContent).toBe(t('usage.board.openAll'))
    fireEvent.click(all)
    expect(onOpenUsage).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('usage-details')).toBeNull()
  })

  it('contexte presque plein : la jauge en alerte ; libéré par une compaction, plus d’alerte (usage n° 11, 12)', () => {
    const view = render(meter({ context: { used: 95_000, size: 100_000 } }))
    expect(screen.getByTestId('usage-meter').classList.contains('full')).toBe(true)
    view.rerender(meter({ context: { used: 12_000, size: 100_000 } }))
    const chip = screen.getByTestId('usage-meter')
    expect(chip.classList.contains('full')).toBe(false)
    expect(chip.classList.contains('warn')).toBe(false)
  })

  it('coût nul d’un modèle payant : ni moyenne ni ligne d’échange à « ≈ 0,00 $US » (cout-connexion n° 3)', () => {
    const model = { id: 'openai/gpt-6.1-sol', name: 'GPT-6.1 Sol' }
    render(
      meter({
        cost: { amount: 0, currency: 'USD' },
        tokens: {
          input: 2000,
          output: 400,
          cachedRead: 0,
          cachedWrite: 0,
          thought: 0,
          total: 2400,
          turns: 2
        },
        turns: [
          { at: 1, model, input: 1000, output: 200, total: 1200, costStart: 0, costEnd: 0 },
          { at: 2, model, input: 1000, output: 200, total: 1200, costStart: 0, costEnd: 0 }
        ]
      })
    )
    fireEvent.click(screen.getByTestId('usage-meter'))
    const details = plain(screen.getByTestId('usage-details').textContent)
    expect(details).not.toContain('0,00')
    expect(details).not.toContain('≈ 0')
    for (const turn of screen.getAllByTestId('usage-turn')) {
      expect(plain(turn.textContent)).not.toMatch(/\$US/)
    }
    const average = screen.queryByTestId('usage-average')
    if (average) expect(plain(average.textContent)).not.toMatch(/\$US/)
  })
})

describe('coût d’une rédaction à côté (chasse 1.4, F20)', () => {
  it('conversation neuve : le coût dit d’où il vient', () => {
    const usage = withAsideCost(undefined, { amount: 0.0125, currency: 'USD' })
    render(meter(usage))
    fireEvent.click(screen.getByTestId('usage-meter'))
    expect(plain(screen.getByTestId('usage-aside-cost').textContent)).toBe(
      'dont messages de commit et apartés≈ 0,0125 $US'
    )
  })
})
