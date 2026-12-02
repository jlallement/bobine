import { act, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { APPEARANCE_APPLIED } from './appearance-event'
import { useTextareaLayout } from './useTextareaLayout'
import styles from './styles.css?raw'

function Zone({ text, prompt = 'Répondre…' }: { text: string; prompt?: string }) {
  const { textarea } = useTextareaLayout(text)
  return <textarea ref={textarea} value={text} placeholder={prompt} readOnly data-testid="zone" />
}

/**
 * Lectures de la mise en page de la zone (`scrollHeight`, `offsetHeight`, `clientHeight`,
 * `getBoundingClientRect`) : chacune force la mise en page de tout le document si quelque chose a
 * changé, long fil compris.
 */
function countLayoutReads(el: HTMLElement): { reads: number } {
  const counter = { reads: 0 }
  for (const name of ['scrollHeight', 'offsetHeight', 'clientHeight'] as const) {
    Object.defineProperty(el, name, {
      configurable: true,
      get: () => {
        counter.reads++
        return 24
      }
    })
  }
  el.getBoundingClientRect = () => {
    counter.reads++
    return new DOMRect(0, 0, 400, 24)
  }
  return counter
}

/**
 * La règle (chasse 1.4, e2e `perf`) : la zone de saisie ne force jamais la mise en page du fil. Sa
 * hauteur vient du CSS seul (`field-sizing: content`) ; aucune hauteur posée en JavaScript
 * (`height: auto` puis `scrollHeight` refaisaient tout le fil à chaque fin de tour, 400 à 500 ms
 * sur 5 000 éléments), aucune lecture de sa mise en page quand le texte, l'invite ou l'apparence
 * changent.
 */
describe('hauteur de la zone de saisie : le CSS seul (chasse 1.4)', () => {
  it('texte qui change, invite qui change (fin de tour), apparence : ni hauteur posée ni lecture', async () => {
    const { getByTestId, rerender } = render(<Zone text="" />)
    const el = getByTestId('zone') as HTMLTextAreaElement
    const counter = countLayoutReads(el)
    rerender(<Zone text="Bonjour" />)
    rerender(<Zone text={'un\ndeux\ntrois'} />)
    await act(async () => {
      rerender(
        <Zone text="" prompt="Répondez dans la carte ci-dessus (⇧⇥), ou ajoutez une suite…" />
      )
      await Promise.resolve()
    })
    act(() => {
      window.dispatchEvent(new Event(APPEARANCE_APPLIED))
    })
    expect(el.style.height).toBe('')
    expect(counter.reads).toBe(0)
  })

  it('la règle CSS : la zone suit son contenu, jusqu’à 240 px', () => {
    const rule = /\.composer textarea \{([^}]*)\}/.exec(styles)?.[1] ?? ''
    expect(rule).toMatch(/field-sizing:\s*content;/)
    expect(rule).toMatch(/max-height:\s*240px;/)
    expect(rule).not.toMatch(/(^|[^-])height:/)
  })
})

describe('curseur et défilement après un nouveau texte (fiches 089, 227)', () => {
  function Placed({
    text,
    caret,
    scroll
  }: {
    text: string
    caret: number
    scroll?: 'top' | 'bottom'
  }) {
    const { textarea, placeCaret } = useTextareaLayout(text)
    placeCaret(caret, scroll)
    return <textarea ref={textarea} value={text} readOnly data-testid="zone" />
  }

  it('le curseur est posé à l’endroit demandé une fois le texte affiché', () => {
    const { getByTestId, rerender } = render(<Placed text="" caret={0} />)
    rerender(<Placed text="Bonjour tout le monde" caret={7} />)
    const el = getByTestId('zone') as HTMLTextAreaElement
    expect(el.selectionStart).toBe(7)
    expect(el.selectionEnd).toBe(7)
  })

  it('message repris de l’historique : le champ remonte en haut (↑) ou descend en bas (↓)', () => {
    const { getByTestId, rerender } = render(<Placed text="" caret={0} />)
    const el = getByTestId('zone') as HTMLTextAreaElement
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 300 })
    el.scrollTop = 50
    rerender(<Placed text={'a\nb\nc\nd'} caret={0} scroll="top" />)
    expect(el.scrollTop).toBe(0)
    rerender(<Placed text={'a\nb\nc\nd\ne'} caret={9} scroll="bottom" />)
    expect(el.scrollTop).toBe(300)
  })
})
