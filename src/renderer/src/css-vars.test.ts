import { describe, expect, it, vi } from 'vitest'
import { setIfChanged } from './css-vars'

describe('setIfChanged (fiche 347)', () => {
  it('même valeur : le style en ligne n’est pas réécrit', () => {
    const pane = document.createElement('div')
    const write = vi.spyOn(pane.style, 'setProperty')
    setIfChanged(pane, '--thread-dock-height', '120px')
    setIfChanged(pane, '--thread-dock-height', '120px')
    expect(write).toHaveBeenCalledTimes(1)
    setIfChanged(pane, '--thread-dock-height', '140px')
    expect(write).toHaveBeenCalledTimes(2)
    expect(pane.style.getPropertyValue('--thread-dock-height')).toBe('140px')
  })
})
