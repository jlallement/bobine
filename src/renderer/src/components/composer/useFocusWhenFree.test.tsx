import { render } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useFocusWhenFree } from './useFocusWhenFree'

function Input({ free }: { free: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useFocusWhenFree(ref, free)
  return <textarea ref={ref} aria-label="Message à l’agent" disabled={!free} />
}

/** Focus initial de l'accueil (revue de la fiche 321). */
describe('useFocusWhenFree', () => {
  it('saisie grisée au lancement, puis libre : elle prend le focus laissé sur la page', () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    const { rerender, getByLabelText } = render(<Input free={false} />)
    expect(document.activeElement).toBe(document.body)
    rerender(<Input free />)
    expect(document.activeElement).toBe(getByLabelText('Message à l’agent'))
  })

  it('focus déjà ailleurs : il y reste', () => {
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    render(<Input free />)
    expect(document.activeElement).toBe(other)
    other.remove()
  })
})
