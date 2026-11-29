/**
 * « Réduire les animations » (fiche 306) : chaque mouvement des petits détails (bobine qui se pose,
 * pastilles de raccourci, coche de copie, éclair de la fusion) est coupé quand le système le
 * demande. jsdom ne joue pas les animations mais lit la cascade : chaque sélecteur animé a sa
 * règle `animation: none` (ou `display: none`) sous `prefers-reduced-motion: reduce`.
 */
import { describe, expect, it } from 'vitest'
import motion from './motion.css?raw'
import badges from './shortcut-badges.css?raw'
import fold from './work-group-fold.css?raw'

interface Rule {
  selector: string
  style: CSSStyleDeclaration
  media?: string
}

function rulesOf(css: string): Rule[] {
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
  const out: Rule[] = []
  for (const rule of style.sheet?.cssRules ?? []) {
    if (rule instanceof CSSStyleRule) out.push({ selector: rule.selectorText, style: rule.style })
    else if (rule instanceof CSSMediaRule) {
      for (const inner of rule.cssRules) {
        if (inner instanceof CSSStyleRule) {
          out.push({
            selector: inner.selectorText,
            style: inner.style,
            media: rule.media.mediaText
          })
        }
      }
    }
  }
  style.remove()
  return out
}

/** Le sélecteur animé (hors `@media`) a sa règle d'arrêt sous « réduire les animations ». */
function stopped(rules: Rule[], selector: string): boolean {
  return rules.some(
    (r) =>
      r.media?.includes('prefers-reduced-motion: reduce') &&
      r.selector.split(',').some((s) => selector.startsWith(s.trim())) &&
      (r.style.getPropertyValue('animation') === 'none' ||
        r.style.getPropertyValue('display') === 'none')
  )
}

describe('petits détails : « Réduire les animations » (fiche 306)', () => {
  it.each([
    [motion, '.working-settle .spool-mark'],
    [motion, '.copy-check'],
    [badges, '.shortcut-badge'],
    [fold, '.work-group.merged-in .subtasks-merge-result']
  ])('%#  %s', (css, selector) => {
    const rules = rulesOf(css)
    expect(
      rules.some(
        (r) => !r.media && r.selector === selector && r.style.getPropertyValue('animation')
      ),
      `${selector} animé`
    ).toBe(true)
    expect(stopped(rules, selector), `${selector} arrêté`).toBe(true)
  })

  it('la couche des pastilles ne prend jamais le pointeur', () => {
    const layer = rulesOf(badges).find((r) => r.selector === '.shortcut-badges')
    expect(layer?.style.getPropertyValue('pointer-events')).toBe('none')
  })

  it('la bobine qui se pose garde la place de l’indicateur (mêmes marges)', () => {
    const settle = rulesOf(motion).find((r) => r.selector === '.working-settle' && !r.media)
    expect(settle?.style.getPropertyValue('margin')).toBe('6px 0px 28px')
  })

  it('les lignes repliées sont vraiment cachées (le `display` de la liste ne l’emporte pas)', () => {
    const hidden = rulesOf(fold).find((r) => r.selector === '.work-group-rows[hidden]')
    expect(hidden?.style.getPropertyValue('display')).toBe('none')
  })
})

// e2e browser (GitHub, 2026-11-29) : la bobine posée en absolu sous un conteneur sans hauteur
// dépassait du bas du fil (dernier enfant de la colonne) ; le fil n'était plus « en bas » le temps
// du geste. Elle occupe la place de l'indicateur, qu'elle remplace : rien ne dépasse.
describe('la bobine qui se pose ne dépasse pas du fil', () => {
  it('aucune position absolue, aucune hauteur nulle : la place de l’indicateur', () => {
    const rules = rulesOf(motion).filter((r) => !r.media && r.selector.includes('working-settle'))
    for (const r of rules) {
      expect(r.style.getPropertyValue('position'), r.selector).not.toBe('absolute')
      expect(r.style.getPropertyValue('height'), r.selector).not.toBe('0px')
    }
  })
})
