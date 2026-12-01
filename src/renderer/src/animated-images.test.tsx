import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mayBeAnimated } from './animated-images'
import { ZoomableImage } from './components/thread/ImageZoom'

// jsdom n'a pas de canevas : la première image figée est simulée.
vi.mock('./first-frame', () => ({
  firstFrame: vi.fn(async () => 'data:image/png;base64,FIGEE')
}))

const GIF = { mimeType: 'image/gif', data: 'R0lGOD', name: 'anim.gif' }
const PNG = { mimeType: 'image/png', data: 'iVBOR', name: 'capture.png' }

/** Préférence du système simulée dans le preload, et ses changements. */
function system(paused: boolean) {
  let notify: (value: boolean) => void = () => {}
  const app = window.api.app as Record<string, unknown> | undefined
  window.api.app = {
    ...(app ?? {}),
    animatedImagesPaused: async () => paused,
    onAnimatedImages: (listener: (value: boolean) => void) => {
      notify = listener
      return () => {}
    }
  } as never
  return {
    change: (value: boolean) => act(() => notify(value)),
    restore: () => (window.api.app = app as never)
  }
}

const thumbnail = () => screen.getByTestId('image-zoom-open')

describe('images animées en pause (fiche 321, Ac4)', () => {
  let restore = () => {}
  afterEach(() => restore())

  it('formats qui peuvent être animés', () => {
    expect(['image/gif', 'image/webp', 'image/apng', 'IMAGE/GIF'].every(mayBeAnimated)).toBe(true)
    expect(['image/png', 'image/jpeg'].some(mayBeAnimated)).toBe(false)
  })

  it('système en pause : vignette figée, nom qui dit que l’animation joue en grand', async () => {
    restore = system(true).restore
    render(<ZoomableImage image={GIF} className="msg-image" alt="anim.gif" />)
    await waitFor(() => expect(thumbnail().getAttribute('data-still')).toBe('true'))
    expect(screen.getByRole('button', { name: 'Voir en grand et lire l’animation' })).toBe(
      thumbnail()
    )
    expect(screen.getByRole('img', { name: 'anim.gif' }).getAttribute('src')).toBe(
      'data:image/png;base64,FIGEE'
    )
  })

  it('système qui lit les animations : l’original, comme avant', async () => {
    restore = system(false).restore
    render(<ZoomableImage image={GIF} className="msg-image" alt="anim.gif" />)
    await act(async () => {})
    expect(thumbnail().hasAttribute('data-still')).toBe(false)
    expect(screen.getByRole('img').getAttribute('src')).toBe('data:image/gif;base64,R0lGOD')
    expect(screen.getByRole('button', { name: 'Voir en grand' })).toBe(thumbnail())
  })

  it('image fixe : jamais figée, même système en pause', async () => {
    restore = system(true).restore
    render(<ZoomableImage image={PNG} className="msg-image" alt="capture.png" />)
    await act(async () => {})
    expect(thumbnail().hasAttribute('data-still')).toBe(false)
  })

  it('réglage changé pendant que l’app est ouverte : suivi en direct', async () => {
    const sys = system(false)
    restore = sys.restore
    render(<ZoomableImage image={GIF} className="msg-image" alt="anim.gif" />)
    await act(async () => {})
    expect(thumbnail().hasAttribute('data-still')).toBe(false)
    sys.change(true)
    await waitFor(() => expect(thumbnail().getAttribute('data-still')).toBe('true'))
    sys.change(false)
    await waitFor(() => expect(thumbnail().hasAttribute('data-still')).toBe(false))
  })
})
