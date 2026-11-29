/** Pose de la vue native (relevés Electron 45.4.1, revues des troisième et quatrième passages). */
import { describe, expect, it } from 'vitest'
import type { BrowserBounds } from '@shared/browser'
import { poseView, reshape, type PoseMemory } from './view-pose'

function view() {
  const calls: BrowserBounds[] = []
  return { calls, setBounds: (b: BrowserBounds) => void calls.push({ ...b }) }
}

const B = { x: 10, y: 20, width: 319, height: 691 }
const posed = (taken: number): PoseMemory => ({ bounds: { ...B }, taken })

describe('pose de la vue native', () => {
  it('dimensions neuves prises par Chromium, mêmes bornes : aller-retour d’un pixel, puis les bornes', () => {
    const v = view()
    const memory = posed(3)
    poseView(v, B, 4, memory)
    expect(v.calls).toEqual([{ ...B, width: 320 }, B])
    expect(memory).toEqual({ bounds: B, taken: 4 })
  })

  it('bornes différentes : une seule pose, même avec des dimensions neuves (panneau tiré)', () => {
    const v = view()
    poseView(v, { ...B, width: 300 }, 4, posed(3))
    expect(v.calls).toEqual([{ ...B, width: 300 }])
  })

  it('rien de neuf (repos, thème seul, zone redemandée) : une seule pose', () => {
    const v = view()
    const memory = posed(4)
    poseView(v, B, 4, memory)
    poseView(v, B, 4, memory)
    expect(v.calls).toEqual([B, B])
  })

  it('première pose d’une vue : pas d’aller-retour', () => {
    const v = view()
    const memory: PoseMemory = {}
    poseView(v, B, 1, memory)
    expect(v.calls).toEqual([B])
    expect(memory).toEqual({ bounds: B, taken: 1 })
  })

  it('comparé aux bornes posées par nous, pas à ce que rend la vue (mise à l’échelle fractionnaire)', () => {
    // La vue rendrait des bornes arrondies autrement : sans importance, elle n'est pas lue.
    const v = view()
    poseView(v, B, 2, posed(1))
    expect(v.calls[0]).toEqual({ ...B, width: 320 })
  })

  it('nouveau document sous une taille émulée : aller-retour aux dernières bornes ; rien sans taille ni pose', () => {
    const v = view()
    reshape(v, posed(1), true)
    expect(v.calls).toEqual([{ ...B, width: 320 }, B])
    reshape(v, posed(1), false)
    reshape(v, {}, true)
    expect(v.calls).toHaveLength(2)
  })
})
