/**
 * Revue adverse, troisième passage (fiche 295) : une taille tapée en Adaptatif garde l'autre champ
 * à la taille de la zone ; si la zone est hors des bornes (page zoomée à 500 %, très grand écran à
 * 25 %), le réglage envoyé est refusé par le main sans rien dire à l'utilisateur.
 */
import { describe, expect, it } from 'vitest'
import { isScreenSize } from '@shared/browser-devices'
import { customFrom } from './device-bar-model'

describe('taille tapée en Adaptatif, zone hors bornes', () => {
  it('l’autre champ (taille de la zone) reste dans les bornes, ou la saisie est dite invalide', () => {
    const responsive = { kind: 'responsive', colorScheme: null } as const
    // Zone de 691 px de haut, page zoomée à 500 % : 138 px CSS.
    const sent = customFrom(responsive, { width: 319, height: 138, auto: true }, { width: 390 })
    expect(sent === undefined || (sent.kind === 'custom' && isScreenSize(sent.height))).toBe(true)
  })
})
