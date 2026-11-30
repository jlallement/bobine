/**
 * Réglages et fenêtres de l'app (fiche 311, 3) : ouverture en douceur, coupée par « Réduire les
 * animations » (réglage d'accessibilité du système, `prefers-reduced-motion`). jsdom ne joue pas
 * les animations : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import motion from './motion.css?raw'
import styles from './styles.css?raw'
import { animatedRule, keyframes, stoppedWhenReduced } from './motion-test-utils'

describe('ouverture des fenêtres de l’app (fiche 311, 3)', () => {
  it.each([
    [".dialog-overlay[data-state='open']", 'dialog-overlay-in'],
    [".dialog[data-state='open']", 'dialog-in']
  ])('%s : animée à l’ouverture, arrêtée quand on réduit les animations', (selector, name) => {
    expect(animatedRule(motion, selector)).toContain(name)
    expect(stoppedWhenReduced(motion, selector)).toBe(true)
  })

  it('la fenêtre monte sans toucher à `transform` (son centrage)', () => {
    const from = keyframes(motion, 'dialog-in')
    expect(from).toContain('translate: 0 6px')
    expect(from).toContain('scale: 0.98')
    expect(from).not.toContain('transform')
    expect(styles).toMatch(/\n\.dialog \{[^}]*transform: translate\(-50%, -50%\)/)
  })

  it('seulement à l’ouverture : rien sur l’état fermé (Radix démonte tout de suite)', () => {
    expect(motion).not.toMatch(/data-state='closed'/)
  })

  it('courtes : 160 et 180 ms', () => {
    expect(animatedRule(motion, ".dialog-overlay[data-state='open']")).toContain(
      'var(--motion-base)'
    )
    expect(animatedRule(motion, ".dialog[data-state='open']")).toContain('180ms')
  })
})
