/**
 * Lecture de la cascade pour les essais de mouvement (fiche 311) : jsdom ne joue pas les
 * animations, on vérifie que chaque sélecteur animé l'est, et qu'il est arrêté sous
 * `prefers-reduced-motion: reduce` (« Réduire les animations » du système).
 */

interface Rule {
  selector: string
  style: CSSStyleDeclaration
  media?: string
}

export function rulesOf(css: string): Rule[] {
  const sheet = document.createElement('style')
  sheet.textContent = css
  document.head.appendChild(sheet)
  const out: Rule[] = []
  for (const rule of sheet.sheet?.cssRules ?? []) {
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
  sheet.remove()
  return out
}

/** Valeur `animation` de la règle (hors `@media`) dont le sélecteur est exactement `selector`. */
export function animatedRule(css: string, selector: string): string {
  const norm = (s: string) => s.replace(/\s+/g, ' ').replace(/"/g, "'").trim()
  const rule = rulesOf(css).find(
    (r) => !r.media && r.selector.split(',').some((s) => norm(s) === norm(selector))
  )
  return rule?.style.getPropertyValue('animation') ?? ''
}

/** Le sélecteur a sa règle `animation: none` (ou `transition: none`) sous « réduire les animations ». */
export function stoppedWhenReduced(
  css: string,
  selector: string,
  property: 'animation' | 'transition' = 'animation'
): boolean {
  const norm = (s: string) => s.replace(/\s+/g, ' ').replace(/"/g, "'").trim()
  return rulesOf(css).some(
    (r) =>
      r.media?.includes('prefers-reduced-motion: reduce') &&
      r.selector.split(',').some((s) => norm(s) === norm(selector)) &&
      r.style.getPropertyValue(property) === 'none'
  )
}

/** Texte du bloc `from` (ou du premier bloc) des images clés `name`, espaces réduits. */
export function keyframes(css: string, name: string): string {
  const at = css.indexOf(`@keyframes ${name} {`)
  if (at < 0) return ''
  const end = css.indexOf('\n}', at)
  return css.slice(at, end).replace(/\s+/g, ' ')
}
