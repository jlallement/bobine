/**
 * Haut des pages (fiche 311, 1) : Mon activité et Tâches planifiées (même `.activity`) commencent
 * 32 px sous la barre de titre, comme le fil, à toutes les largeurs. Avant : 4 px, et la première
 * ligne (« À l'heure dite… ») commençait dans la bande du fondu du haut (28 px). jsdom ne fait pas
 * de mise en page : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import board from './usage-board.css?raw'
import styles from './styles.css?raw'

interface Rule {
  selector: string
  style: CSSStyleDeclaration
  condition?: string
}

function rulesOf(css: string): Rule[] {
  const sheet = document.createElement('style')
  sheet.textContent = css
  document.head.appendChild(sheet)
  const out: Rule[] = []
  const walk = (rules: CSSRuleList, condition?: string): void => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule)
        out.push({ selector: rule.selectorText, style: rule.style, condition })
      else if ('cssRules' in rule && rule.cssRules) {
        const text = (rule as CSSRule).cssText
        walk(rule.cssRules as CSSRuleList, text.slice(0, text.indexOf('{')).trim())
      }
    }
  }
  walk(sheet.sheet?.cssRules ?? ({} as CSSRuleList))
  sheet.remove()
  return out
}

const fadeHeight = (): number => Number(/--thread-fade:\s*(\d+)px/.exec(styles)?.[1])
const threadTop = (): string => /\n\.thread \{[^}]*?padding: (\d+px)/.exec(styles)?.[1] ?? ''

describe('haut des pages (fiche 311, 1)', () => {
  const pages = rulesOf(board).filter((r) => r.selector === '.activity')

  it('trois règles : la page, puis ses deux largeurs étroites', () => {
    expect(pages).toHaveLength(3)
    expect(pages.filter((r) => r.condition?.startsWith('@container'))).toHaveLength(2)
  })

  it.each([0, 1, 2])('règle %i : 32 px en haut, comme le fil', (i) => {
    expect(pages[i]?.style.paddingTop).toBe('32px')
    expect(threadTop()).toBe('32px')
  })

  it('le haut de la page dépasse le fondu sous la barre : la première ligne n’y commence pas', () => {
    for (const page of pages) expect(parseInt(page.style.paddingTop)).toBeGreaterThan(fadeHeight())
  })

  it('côtés et bas inchangés (largeur normale, puis étroites)', () => {
    expect(pages.map((p) => [p.style.paddingRight, p.style.paddingBottom])).toEqual([
      ['32px', '48px'],
      ['20px', '40px'],
      ['14px', '32px']
    ])
  })
})
