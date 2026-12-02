/**
 * Première image d'une image animée, figée en PNG (le navigateur ne sait pas mettre un GIF en
 * pause) ; `null` si elle ne se décode pas ou si la page n'a pas de canevas (jsdom).
 */
export function firstFrame(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const context = canvas.getContext('2d')
        if (!context || !canvas.width || !canvas.height) return resolve(null)
        context.drawImage(img, 0, 0)
        resolve(canvas.toDataURL('image/png'))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}
