/** Pose de la vue native (relevé Electron 45.4.1, revue du troisième passage de la fiche 295). */
import { describe, expect, it } from 'vitest'
import type { BrowserBounds } from '@shared/browser'
import { emulationKey, poseView } from './view-pose'

function view(initial: BrowserBounds) {
  let bounds = { ...initial }
  const calls: BrowserBounds[] = []
  return {
    calls,
    getBounds: () => ({ ...bounds }),
    setBounds: (b: BrowserBounds) => {
      calls.push({ ...b })
      bounds = { ...b }
    }
  }
}

const B = { x: 10, y: 20, width: 319, height: 691 }
const IPHONE_14 = { width: 390, height: 844, mobile: true, scale: 691 / 844 }
const SMALLER = { width: 375, height: 812, mobile: true, scale: 691 / 812 }

describe('pose de la vue native', () => {
  it('taille neuve, mêmes bornes : un aller-retour d’un pixel, puis les bornes', () => {
    const v = view(B)
    poseView(v, B, SMALLER, emulationKey(IPHONE_14))
    expect(v.calls).toEqual([{ ...B, width: 320 }, B])
  })

  it('bornes différentes : une seule pose', () => {
    const v = view({ ...B, width: 300 })
    poseView(v, B, SMALLER, emulationKey(IPHONE_14))
    expect(v.calls).toEqual([B])
  })

  it('même taille (repos, thème seul, zone redemandée) : une seule pose, jamais d’aller-retour', () => {
    const v = view(B)
    const key = poseView(v, B, IPHONE_14, emulationKey(IPHONE_14))
    poseView(v, B, IPHONE_14, key)
    expect(v.calls).toEqual([B, B])
  })

  it('première pose d’une vue : pas d’aller-retour', () => {
    const v = view(B)
    expect(poseView(v, B, IPHONE_14, undefined)).toBe(emulationKey(IPHONE_14))
    expect(v.calls).toEqual([B])
  })

  it('largeur du panneau rendue sur les mêmes bornes : aller-retour aussi', () => {
    const v = view(B)
    expect(poseView(v, B, undefined, emulationKey(IPHONE_14))).toBe('none')
    expect(v.calls).toEqual([{ ...B, width: 320 }, B])
  })

  it('même taille, autre réduction, mêmes bornes : aller-retour (la réduction compte)', () => {
    const v = view(B)
    poseView(v, B, { ...IPHONE_14, scale: 0.8 }, emulationKey(IPHONE_14))
    expect(v.calls).toEqual([{ ...B, width: 320 }, B])
  })
})
