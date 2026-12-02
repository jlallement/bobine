import { describe, expect, it, vi } from 'vitest'
import {
  ANIMATED_IMAGES_NOTIFICATION,
  animatedImagesPaused,
  watchAnimatedImages
} from './animated-images'

const settings = (paused: boolean) => ({
  shouldRenderRichAnimation: true,
  scrollAnimationsEnabledBySystem: true,
  prefersReducedMotion: false,
  prefersAnimatedImagesStartPaused: paused
})

describe('images animées du système (fiche 321)', () => {
  it('lit prefersAnimatedImagesStartPaused ; faux si l’API échoue', () => {
    expect(animatedImagesPaused({ getAnimationSettings: () => settings(true) })).toBe(true)
    expect(animatedImagesPaused({ getAnimationSettings: () => settings(false) })).toBe(false)
    expect(
      animatedImagesPaused({
        getAnimationSettings: () => {
          throw new Error('absent')
        }
      })
    ).toBe(false)
  })

  it('macOS : suit la notification, et ne signale qu’un vrai changement', () => {
    let paused = false
    let notify = (): void => {}
    const subscribe = vi.fn((event: string, callback: () => void) => {
      expect(event).toBe(ANIMATED_IMAGES_NOTIFICATION)
      notify = callback
      return 1
    })
    const onChange = vi.fn()
    watchAnimatedImages(
      { getAnimationSettings: () => settings(paused), subscribeLocalNotification: subscribe },
      'darwin',
      onChange
    )
    notify()
    expect(onChange).not.toHaveBeenCalled()
    paused = true
    notify()
    expect(onChange).toHaveBeenLastCalledWith(true)
    notify()
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('Windows et Linux : rien à suivre', () => {
    const subscribe = vi.fn(() => 1)
    for (const platform of ['win32', 'linux'] as const) {
      watchAnimatedImages(
        { getAnimationSettings: () => settings(false), subscribeLocalNotification: subscribe },
        platform,
        vi.fn()
      )
    }
    expect(subscribe).not.toHaveBeenCalled()
  })
})
