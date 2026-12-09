import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { messageTime } from '../../time'
import { MessageTime } from './MessageTime'

// Heure mémoïsée (fiche 347) : à minuit, un message d'hier prend sa date, sans autre rendu.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

it('passé minuit, le message d’hier affiche sa date à côté de l’heure', () => {
  vi.setSystemTime(new Date(2026, 11, 9, 23, 55))
  const at = new Date(2026, 11, 9, 23, 50).getTime()
  const { container } = render(<MessageTime at={at} />)
  const shown = () => container.querySelector('time')?.textContent
  const today = shown()
  expect(today).toBe(messageTime(at, new Date(2026, 11, 9, 23, 55)))
  // Minuit passe (00:01) : le jour change, l'heure seule ne suffit plus.
  act(() => vi.advanceTimersByTime(6 * 60_000))
  expect(shown()).toBe(messageTime(at, new Date(2026, 11, 10, 0, 1)))
  expect(shown()).not.toBe(today)
  expect(shown()).toContain(today)
})

it('une fenêtre revenue au premier plan après une veille relit le jour', () => {
  vi.setSystemTime(new Date(2026, 11, 9, 23, 55))
  const at = new Date(2026, 11, 9, 23, 50).getTime()
  const { container } = render(<MessageTime at={at} />)
  const today = container.querySelector('time')?.textContent
  // La minuterie n'a pas sonné (veille), mais l'horloge a passé minuit.
  vi.setSystemTime(new Date(2026, 11, 10, 7, 0))
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
  expect(container.querySelector('time')?.textContent).not.toBe(today)
})
