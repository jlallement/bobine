/**
 * Fondu sous la barre de titre (fiches 049, 270, 310) : piloté par la zone qui défile de la page
 * affichée (`.page-scroll`), jamais par celle d'une autre page. Sans ligne de temps (page sans zone
 * qui défile), Chromium gardait l'état laissé par la discussion : fondu plein, au repos, sur la
 * rangée d'outils de Mon activité (rc.1). jsdom ne joue pas les animations : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

/** Bloc d'une règle (sélecteur exact), espaces réduits ; `null` si absente. */
function block(selector: string): string | null {
  const at = styles.indexOf(`\n${selector} {`)
  if (at < 0) return null
  return styles.slice(at, styles.indexOf('}', at)).replace(/\s+/g, ' ')
}

describe('fondu du haut piloté par la page affichée (fiche 310)', () => {
  it('toute zone qui défile d’une page fournit la ligne de temps et la marge du fondu', () => {
    const page = block('.main > .page-scroll')
    expect(page).toContain('scroll-timeline: --thread block;')
    expect(page).toContain('scroll-padding-top: calc(var(--thread-fade) + 8px);')
  })

  it('fondus seulement quand la page affichée défile (pas d’état gardé de la discussion)', () => {
    const rule = block(
      ".main:not([data-page-fades='on']) > .main-header::after,\n.main:not([data-page-fades='on']) > .thread-dock::before"
    )
    expect(rule).toContain('animation: none;')
  })

  it('la ligne de temps n’est déclarée qu’une fois, sur `.page-scroll`', () => {
    const declarations = styles.match(/scroll-timeline: --thread/g) ?? []
    expect(declarations).toHaveLength(1)
  })

  it('le fondu reste lié à cette ligne de temps, au repos à 0 (début du défilement)', () => {
    const fade = block('.main-header::after')
    expect(fade).toContain('animation-timeline: --thread;')
    expect(fade).toContain('animation-range: 0 40px;')
    expect(block('.main-header::after,\n.thread-dock::before')).toContain('opacity: 0;')
  })

  it('sa couleur suit le haut du volet (lavis d’Aurore), le fond ailleurs (fiche 311, 2)', () => {
    expect(block('.main-header::after')).toContain(
      'background: linear-gradient(to bottom, var(--touch-fade, var(--bg)) 35%, transparent);'
    )
  })

  it('plein sur son premier tiers : pas de coupe nette des lettres sous la barre (revue UI)', () => {
    const stop = Number(
      /var\(--touch-fade, var\(--bg\)\) (\d+)%/.exec(block('.main-header::after') ?? '')?.[1]
    )
    expect(stop).toBeGreaterThanOrEqual(33)
  })
})
