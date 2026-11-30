/**
 * Copier → coche (fiche 306) : le même retour partout, 1,5 s, réarmé à chaque copie ; un échec
 * dit ; rien après le démontage ; presse-papiers absent : un échec, pas une exception.
 */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { t } from 'i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CopyButton } from './CopyButton'
import { COPY_FEEDBACK_MS, useCopyFeedback } from './useCopyFeedback'

let writeText: ReturnType<typeof vi.fn>
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
beforeEach(() => {
  writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else delete (navigator as { clipboard?: unknown }).clipboard
})

const button = () => screen.getByTestId('copy')
const click = async () => {
  await act(async () => {
    fireEvent.click(button())
  })
}

describe('CopyButton : copier → coche', () => {
  it('copie : le texte, puis la coche (nommée « Copié ») ; l’icône copier revient après 1,5 s', async () => {
    render(<CopyButton text={() => 'npm test'} testId="copy" />)
    expect(button().querySelector('.copy-check')).toBeNull()
    expect(button().getAttribute('aria-label')).toBe(t('copy.action'))
    await click()
    expect(writeText).toHaveBeenCalledWith('npm test')
    expect(button().querySelector('.copy-check')).not.toBeNull()
    expect(button().classList.contains('copied')).toBe(true)
    expect(button().getAttribute('aria-label')).toBe(t('copy.done'))
    expect(button().getAttribute('data-copied')).toBe(t('copy.done'))
    act(() => void vi.advanceTimersByTime(COPY_FEEDBACK_MS - 10))
    expect(button().querySelector('.copy-check')).not.toBeNull()
    act(() => void vi.advanceTimersByTime(10))
    expect(button().querySelector('.copy-check')).toBeNull()
    expect(button().getAttribute('aria-label')).toBe(t('copy.action'))
    expect(button().hasAttribute('data-copied')).toBe(false)
  })

  it('deux copies de suite : le délai repart de la seconde', async () => {
    render(<CopyButton text={() => 'a'} testId="copy" />)
    await click()
    act(() => void vi.advanceTimersByTime(1000))
    await click()
    act(() => void vi.advanceTimersByTime(1000))
    expect(button().classList.contains('copied')).toBe(true)
    act(() => void vi.advanceTimersByTime(COPY_FEEDBACK_MS))
    expect(button().classList.contains('copied')).toBe(false)
    expect(writeText).toHaveBeenCalledTimes(2)
  })

  it('refus du presse-papiers : « Échec de la copie », pas de coche', async () => {
    writeText.mockRejectedValueOnce(new Error('refusé'))
    render(<CopyButton text={() => 'a'} testId="copy" />)
    await click()
    expect(button().querySelector('.copy-check')).toBeNull()
    expect(button().classList.contains('copy-failed')).toBe(true)
    expect(button().getAttribute('aria-label')).toBe(t('copy.failed'))
  })

  it('presse-papiers absent : un échec dit, pas d’exception', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    render(<CopyButton text={() => 'a'} testId="copy" />)
    await click()
    expect(button().getAttribute('aria-label')).toBe(t('copy.failed'))
  })

  it('démonté avant la fin de la copie : rien ne casse', async () => {
    let resolve: () => void = () => {}
    writeText.mockImplementationOnce(() => new Promise<void>((r) => (resolve = r)))
    const { unmount } = render(<CopyButton text={() => 'a'} testId="copy" />)
    fireEvent.click(button())
    unmount()
    await act(async () => resolve())
    act(() => void vi.advanceTimersByTime(COPY_FEEDBACK_MS))
  })

  it('le nom reste au clavier : un bouton, focalisable, activable par Entrée (clic)', async () => {
    render(<CopyButton text={() => 'a'} label="Copier la commande" testId="copy" />)
    expect(button().tagName).toBe('BUTTON')
    expect(button().getAttribute('type')).toBe('button')
    expect(button().getAttribute('title')).toBe('Copier la commande')
  })
})

describe('useCopyFeedback : la copie dit si elle a réussi (fiche 307)', () => {
  it('réussie : vrai ; refusée ou presse-papiers absent : faux, sans exception', async () => {
    const { result } = renderHook(() => useCopyFeedback())
    await act(async () => expect(await result.current.copy('a')).toBe(true))
    expect(result.current.state).toBe('done')
    writeText.mockRejectedValueOnce(new Error('refusé'))
    await act(async () => expect(await result.current.copy('b')).toBe(false))
    expect(result.current.state).toBe('failed')
    writeText.mockImplementationOnce(() => {
      throw new Error('absent')
    })
    await act(async () => expect(await result.current.copy('c')).toBe(false))
  })
})
