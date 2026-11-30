/**
 * Changement de page (fiche 311, 5) : la page qui arrive en fondu, une fois, coupé par « Réduire
 * les animations ». Le fil et l'accueil : opacité seule, aucun déplacement (suivi du bas et
 * mesures du sommaire, fiches 250, 270). jsdom ne joue pas les animations : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import motion from './motion.css?raw'
import { animatedRule, keyframes, stoppedWhenReduced } from './motion-test-utils'

describe('changement de page (fiche 311, 5)', () => {
  it.each([
    ['.main > .activity-scroll > .activity', 'page-in'],
    ['.main > .scroll .thread', 'page-fade-in'],
    ['.main > .welcome', 'page-fade-in']
  ])('%s : %s, arrêté quand on réduit les animations', (selector, name) => {
    const animation = animatedRule(motion, selector)
    expect(animation).toContain(name)
    expect(animation).toContain('140ms')
    expect(animation).not.toContain('infinite')
    expect(stoppedWhenReduced(motion, selector)).toBe(true)
  })

  it('Mon activité et Tâches planifiées montent de 4 px ; le fil et l’accueil ne bougent pas', () => {
    expect(keyframes(motion, 'page-in')).toContain('transform: translateY(4px)')
    const fade = keyframes(motion, 'page-fade-in')
    expect(fade).toContain('opacity: 0')
    expect(fade).not.toContain('transform')
  })

  it('pas de fondu de sortie (rien ne se superpose)', () => {
    expect(motion).not.toMatch(/page-out|fade-out-page/)
  })
})
