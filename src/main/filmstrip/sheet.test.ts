import { describe, expect, it } from 'vitest'
import { GAP } from './grid'
import type { Bitmap } from './select'
import { contactSheet, sheetText, thumbSize, type ImageCodec } from './sheet'

/** Faux JPEG : un octet, le gris de l'image ; le faux codec en fait une image unie. */
const fakeJpeg = (gray: number) => Buffer.from([gray])
const codec: ImageCodec & { last?: Bitmap } = {
  bitmap: (jpeg, width, height) => {
    const gray = jpeg[0] ?? 0
    const data = new Uint8Array(width * height * 4).fill(gray)
    for (let i = 3; i < data.length; i += 4) data[i] = 255
    return { width, height, data }
  },
  jpeg(bitmap) {
    codec.last = bitmap
    return Buffer.from('jpeg')
  }
}

describe('planche contact : du film à la planche (fiche 075)', () => {
  it('garde les écrans différents, au plus N, dans l’ordre, avec leur moment', () => {
    const grays = [10, 10, 10, 60, 60, 120, 120, 180, 240, 240]
    const frames = grays.map((gray, i) => ({ at: i * 100, jpeg: fakeJpeg(gray) }))
    const sheet = contactSheet(frames, { maxFrames: 4, size: { width: 390, height: 844 } }, codec)
    expect(sheet).not.toBeNull()
    if (!sheet) return
    expect(sheet.received).toBe(10)
    expect(sheet.distinct).toBe(5)
    expect(sheet.times).toEqual([0, 300, 500, 800])
    expect(sheet.image.mimeType).toBe('image/jpeg')
    // Première case : le premier écran (gris 10), numéroté.
    const first = codec.last
    const x = GAP + 60
    const y = GAP + 200
    expect(first?.data[(y * (first?.width ?? 0) + x) * 4]).toBe(10)
  })

  it('texte pour l’agent : moments, ordre de lecture, échelle des coordonnées', () => {
    const frames = [0, 50, 400].map((at, i) => ({ at, jpeg: fakeJpeg(i * 80) }))
    const sheet = contactSheet(frames, { maxFrames: 8, size: { width: 1280, height: 800 } }, codec)
    if (!sheet) throw new Error('planche attendue')
    const text = sheetText(sheet, 1500, 'browser_click')
    expect(text).toContain('3 frames, numbered in reading order')
    expect(text).toContain('1 → 0 ms, 2 → 50 ms, 3 → 400 ms')
    expect(text).toContain(`divide by ${sheet.scale} for the coordinates of browser_click`)
  })

  it('écran immobile : une seule image, et l’agent le sait', () => {
    const frames = [0, 100, 200].map((at) => ({ at, jpeg: fakeJpeg(30) }))
    const sheet = contactSheet(frames, { maxFrames: 8, size: { width: 400, height: 300 } }, codec)
    if (!sheet) throw new Error('planche attendue')
    expect(sheet.times).toEqual([0])
    expect(sheetText(sheet, 1000, 'ios_tap')).toContain('did not change during the 1000 ms')
  })

  it('rien à montrer sans image', () => {
    expect(contactSheet([], { maxFrames: 8, size: { width: 400, height: 300 } }, codec)).toBeNull()
  })

  // Recette de la rc.2 (fiche 331) : jeu sur Canvas, fond sombre, petit point lumineux qui bouge,
  // sur un grand écran comme sur un téléphone.
  it.each([800, 375])(
    'petit élément qui bouge sur un fond sombre (%i px) : plusieurs cases',
    (width) => {
      const size = { width, height: 600 }
      const frames = [0, 100, 200, 300, 400, 500].map((at, i) => ({
        at,
        jpeg: sceneJpeg(size, DARK, [{ x: 40 + i * 37, y: 300, w: 8, h: 8, color: YELLOW }])
      }))
      const sheet = contactSheet(frames, { maxFrames: 4, size }, sceneCodec)
      if (!sheet) throw new Error('planche attendue')
      expect(sheet.distinct).toBe(6)
      expect(sheet.times).toHaveLength(4)
      // La même scène, immobile : une seule case.
      const still = frames.map((f) => ({ at: f.at, jpeg: frames[0]?.jpeg ?? f.jpeg }))
      expect(contactSheet(still, { maxFrames: 4, size }, sceneCodec)?.times).toEqual([0])
    }
  )

  // Relecture du lot B : un curseur de saisie qui clignote n'est pas une animation, sur un
  // téléphone non plus (navigateur en 375 px, simulateur iOS en 390 pt).
  it.each([
    { name: 'trait noir de 1 px', width: 375, w: 1, color: [0, 0, 0] },
    { name: 'curseur iOS bleu de 2 pt', width: 390, w: 2, color: [0, 122, 255] }
  ])('page immobile, $name qui clignote ($width) : une seule case', ({ width, w, color }) => {
    const size = { width, height: 700 }
    // Toutes les positions du curseur par rapport aux points de vignette.
    for (let x = 40; x < 48; x++) {
      const caret = [{ x, y: 83, w, h: 18, color }]
      const frames = [0, 500, 1000, 1500].map((at, i) => ({
        at,
        jpeg: sceneJpeg(size, WHITE, i % 2 === 0 ? caret : [])
      }))
      const sheet = contactSheet(frames, { maxFrames: 4, size }, sceneCodec)
      expect(sheet?.times, `curseur en x = ${x}`).toEqual([0])
    }
  })

  it('vignettes : 8 unités par point, 128 points au plus par côté', () => {
    expect(thumbSize({ width: 800, height: 600 })).toEqual({ width: 100, height: 75 })
    expect(thumbSize({ width: 375, height: 812 })).toEqual({ width: 47, height: 102 })
    expect(thumbSize({ width: 2560, height: 1440 })).toEqual({ width: 128, height: 72 })
  })
})

type Rgb = readonly number[]
const DARK: Rgb = [11, 13, 26]
const WHITE: Rgb = [255, 255, 255]
const YELLOW: Rgb = [255, 224, 102]
interface Rect {
  x: number
  y: number
  w: number
  h: number
  color: Rgb
}
/** Fausse image d'une scène : fond uni, rectangles par-dessus. */
const sceneJpeg = (size: { width: number; height: number }, background: Rgb, rects: Rect[]) =>
  Buffer.from(JSON.stringify({ size, background, rects }))
/** Réduction comme le fait un vrai codec : chaque point est la moyenne de la zone qu'il couvre. */
const sceneCodec: ImageCodec = {
  bitmap: (jpeg, width, height) => {
    const scene = JSON.parse(jpeg.toString()) as {
      size: { width: number; height: number }
      background: Rgb
      rects: Rect[]
    }
    const cellW = scene.size.width / width
    const cellH = scene.size.height / height
    const overlap = (from: number, size: number, start: number, length: number) =>
      Math.max(0, Math.min(from + size, start + length) - Math.max(from, start))
    const data = new Uint8Array(width * height * 4)
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const at = (row * width + col) * 4
        for (let c = 0; c < 3; c++) {
          let value = scene.background[c] ?? 0
          for (const r of scene.rects) {
            const cover =
              (overlap(col * cellW, cellW, r.x, r.w) * overlap(row * cellH, cellH, r.y, r.h)) /
              (cellW * cellH)
            value += ((r.color[c] ?? 0) - value) * cover
          }
          data[at + c] = Math.round(value)
        }
        data[at + 3] = 255
      }
    }
    return { width, height, data }
  },
  jpeg: () => Buffer.from('jpeg')
}
