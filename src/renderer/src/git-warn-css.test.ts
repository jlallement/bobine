/**
 * Boutons des avis du pupitre (fiche 312, revue de l'utilisateur) : deux vrais boutons de même
 * taille. jsdom ne fait pas de mise en page : la cascade est relue (les hauteurs mesurées sont
 * dans la preuve, sur le build).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// `?raw` rend vide pour cette feuille dans la configuration d'essai : lue sur le disque.
const gitView = readFileSync(join(__dirname, 'git-view.css'), 'utf8')

const body = (selector: string): string => {
  const at = gitView.indexOf(`\n${selector} {`)
  if (at < 0) throw new Error(`règle absente : ${selector}`)
  return gitView.slice(at, gitView.indexOf('}', at))
}

describe('boutons d’un avis', () => {
  it('« Committer quand même » ne change que la couleur du contour : même taille que « Annuler »', () => {
    const risky = body('.btn.small.git-risky')
    const props = [...risky.matchAll(/^\s*([a-z-]+):/gm)].map((m) => m[1])
    expect(props).toEqual(['border-color'])
  })

  it('aucune règle des avis ne retouche la taille d’un bouton', () => {
    for (const m of gitView.matchAll(
      /\n([^\n{}]*git-(?:warn|caution|stop|risky)[^\n{}]*) \{([^}]*)\}/g
    )) {
      if (!/\.btn\b/.test(m[1] ?? '')) continue
      expect(m[2]).not.toMatch(/padding|height|font-size|line-height/)
    }
  })

  it('les boutons sont à droite, sous la phrase', () => {
    const actions = body('.git-warn-actions')
    expect(actions).toContain('justify-content: flex-end')
    expect(actions).toContain('flex-basis: 100%')
  })
})
