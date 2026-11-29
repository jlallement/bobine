import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Question } from '@shared/questions'
import type { TranscriptItem } from '@shared/transcript'
import { focusAwaitingCard, focusIsFree, takeFreeFocus } from './card-focus'
import { PlanApproval } from './PlanApproval'
import { QuestionCard } from './QuestionCard'

/**
 * Fiche 304 : une carte qui attend l'utilisateur (plan, questions) ne prend plus le focus de la
 * saisie à son apparition (chasse 1.3, accessibilité 21:24, bloquant) ; quand l'utilisateur y va
 * (clic, Maj+Tab depuis la saisie), le clavier y marche comme avant.
 */

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>

const plan = (): ToolItem => ({
  kind: 'tool',
  id: 1,
  toolCallId: 'exit-plan',
  title: 'ExitPlanMode',
  toolKind: 'switch_mode',
  status: 'pending',
  content: [{ type: 'content', content: { type: 'text', text: '## Plan' } }],
  locations: [],
  permission: {
    requestId: 'r1',
    state: 'pending',
    options: [
      { optionId: 'yes', name: 'Oui, et accepter les modifications', kind: 'allow_always' },
      { optionId: 'no', name: 'Non, continuer à planifier', kind: 'reject_once' }
    ]
  }
})

const couleur: Question = {
  key: 'c',
  text: 'Couleur ?',
  multi: false,
  required: true,
  options: [
    { value: 'rouge', label: 'Rouge' },
    { value: 'bleu', label: 'Bleu' }
  ]
}
const taille: Question = {
  key: 't',
  text: 'Taille ?',
  multi: false,
  required: true,
  options: [
    { value: 'petit', label: 'Petit' },
    { value: 'grand', label: 'Grand' }
  ]
}

/** Saisie de l'utilisateur, focalisée, comme la zone de saisie pendant qu'on écrit. */
function typing(): HTMLTextAreaElement {
  const input = document.createElement('textarea')
  document.body.append(input)
  input.focus()
  return input
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('plan à valider : le focus', () => {
  it('caractérisation : focus libre (sur la page) → la carte le prend, « 2 » répond', () => {
    const onRespond = vi.fn()
    render(<PlanApproval item={plan()} onRespond={onRespond} />)
    const card = screen.getByTestId('plan-approval')
    expect(document.activeElement).toBe(card)
    fireEvent.keyDown(card, { key: '2' })
    expect(onRespond).toHaveBeenCalledWith('r1', 'no')
  })

  it('bug : on écrit dans la saisie → la carte ne prend pas le focus, Entrée ne répond pas', () => {
    const input = typing()
    const onRespond = vi.fn()
    render(<PlanApproval item={plan()} onRespond={onRespond} />)
    expect(document.activeElement).toBe(input)
    fireEvent.keyDown(document.activeElement as Element, { key: 'Enter' })
    fireEvent.keyDown(document.activeElement as Element, { key: '1' })
    expect(onRespond).not.toHaveBeenCalled()
  })

  it('l’utilisateur y va ensuite (clic) : les chiffres et les flèches marchent', () => {
    typing()
    const onRespond = vi.fn()
    render(<PlanApproval item={plan()} onRespond={onRespond} />)
    const card = screen.getByTestId('plan-approval')
    card.focus()
    fireEvent.keyDown(card, { key: '1' })
    expect(onRespond).toHaveBeenCalledWith('r1', 'yes')
  })

  it('aucune option en surbrillance d’office : Entrée seule ne choisit rien, ↓ puis Entrée choisit', () => {
    const onRespond = vi.fn()
    render(<PlanApproval item={plan()} onRespond={onRespond} />)
    const card = screen.getByTestId('plan-approval')
    const choices = screen.getAllByTestId('plan-choice')
    expect(choices.filter((c) => c.className.includes('focused'))).toEqual([])
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onRespond).not.toHaveBeenCalled()
    fireEvent.keyDown(card, { key: 'ArrowDown' })
    expect(choices[0]?.className).toContain('focused')
    fireEvent.keyDown(card, { key: 'ArrowDown' })
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onRespond).toHaveBeenCalledWith('r1', 'no')
  })

  it('↑ depuis « aucune » mène à la dernière option', () => {
    const onRespond = vi.fn()
    render(<PlanApproval item={plan()} onRespond={onRespond} />)
    const card = screen.getByTestId('plan-approval')
    fireEvent.keyDown(card, { key: 'ArrowUp' })
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onRespond).toHaveBeenCalledWith('r1', 'no')
  })

  it('la carte qui attend porte la marque `data-awaiting`, plus après la réponse', () => {
    const { rerender } = render(<PlanApproval item={plan()} onRespond={vi.fn()} />)
    expect(screen.getByTestId('plan-approval').hasAttribute('data-awaiting')).toBe(true)
    const asked = plan()
    const answered: ToolItem = {
      ...asked,
      permission: {
        requestId: 'r1',
        options: asked.permission?.options ?? [],
        state: { optionId: 'yes', name: 'Oui', kind: 'allow_always' }
      }
    }
    rerender(<PlanApproval item={answered} onRespond={vi.fn()} />)
    expect(document.querySelector('[data-awaiting]')).toBeNull()
  })
})

describe('questions de l’agent : le focus', () => {
  const show = (questions: Question[]) => {
    const onSubmit = vi.fn()
    render(<QuestionCard message="Q" questions={questions} onSubmit={onSubmit} onSkip={vi.fn()} />)
    return onSubmit
  }

  it('caractérisation : focus libre → la carte le prend, « 2 » répond', () => {
    const onSubmit = show([couleur])
    expect(document.activeElement).toBe(screen.getByTestId('questions'))
    fireEvent.keyDown(screen.getByTestId('questions'), { key: '2' })
    expect(onSubmit).toHaveBeenCalledWith({ c: 'bleu' })
  })

  it('bug : on écrit dans la saisie → le chiffre tapé ne répond pas à la question', () => {
    const input = typing()
    const onSubmit = show([couleur])
    expect(document.activeElement).toBe(input)
    fireEvent.keyDown(document.activeElement as Element, { key: '2' })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('question suivante : le focus reste dans la carte (il y était)', () => {
    const onSubmit = show([couleur, taille])
    const card = screen.getByTestId('questions')
    fireEvent.keyDown(card, { key: '1' })
    expect(screen.getByTestId('question-text').textContent).toContain('Taille')
    expect(document.activeElement).toBe(card)
    fireEvent.keyDown(card, { key: '2' })
    expect(onSubmit).toHaveBeenCalledWith({ c: 'rouge', t: 'grand' })
  })

  it('question suivante pendant qu’on écrit ailleurs : le focus n’est pas repris', () => {
    const onSubmit = show([couleur, taille])
    const card = screen.getByTestId('questions')
    fireEvent.click(screen.getAllByTestId('choice')[0] as HTMLElement)
    const input = typing()
    // Changement de question à la souris (onglet), pendant qu'on écrit dans la saisie.
    fireEvent.keyDown(card, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(input)
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('card-focus', () => {
  it('focusIsFree : page, dans la carte → libre ; ailleurs → pris ; carte absente → non', () => {
    const card = document.createElement('div')
    card.tabIndex = -1
    const inner = document.createElement('button')
    card.append(inner)
    document.body.append(card)
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(focusIsFree(card)).toBe(true)
    inner.focus()
    expect(focusIsFree(card)).toBe(true)
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    expect(focusIsFree(card)).toBe(false)
    expect(takeFreeFocus(card)).toBe(false)
    expect(document.activeElement).toBe(other)
    expect(focusIsFree(null)).toBe(false)
    expect(takeFreeFocus(null)).toBe(false)
  })

  /** Une vue : le fil qui défile, puis la saisie, comme dans `App` et `BesidePane`. */
  const view = (cards: string) => {
    const root = document.createElement('div')
    root.innerHTML = `<div class="scroll"><div class="column">${cards}</div></div>
      <div class="column"><form><textarea data-testid="composer-input"></textarea></form></div>`
    document.body.append(root)
    return root.querySelector('textarea') as HTMLTextAreaElement
  }

  it('Maj+Tab : la dernière carte qui attend, focalisable → la carte elle-même', () => {
    const input = view(
      `<div id="a" tabindex="-1" data-awaiting></div><div id="b" tabindex="-1" data-awaiting></div>`
    )
    expect(focusAwaitingCard(input)).toBe(true)
    expect(document.activeElement?.id).toBe('b')
  })

  it('carte sans tabindex (autorisation) → son premier bouton actif', () => {
    const input = view(
      `<div data-awaiting><button disabled>x</button><button id="ok">Autoriser</button></div>`
    )
    expect(focusAwaitingCard(input)).toBe(true)
    expect(document.activeElement?.id).toBe('ok')
  })

  it('carte d’autorisation : le premier bouton de réponse, pas un bouton du détail', () => {
    const input = view(
      `<div data-awaiting><button>Copier</button><div class="pc-actions"><button id="once">Une fois</button></div></div>`
    )
    expect(focusAwaitingCard(input)).toBe(true)
    expect(document.activeElement?.id).toBe('once')
  })

  it('aucune carte qui attend, ou carte sans bouton → rien, le focus ne bouge pas', () => {
    const input = view(`<div tabindex="-1"></div>`)
    input.focus()
    expect(focusAwaitingCard(input)).toBe(false)
    expect(document.activeElement).toBe(input)
    document.body.innerHTML = ''
    const second = view(`<div data-awaiting><button disabled>x</button></div>`)
    second.focus()
    expect(focusAwaitingCard(second)).toBe(false)
    expect(document.activeElement).toBe(second)
  })

  it('une carte d’une autre vue (côte à côte) n’est pas prise', () => {
    view(`<div id="autre" tabindex="-1" data-awaiting></div>`)
    const input = view('')
    input.focus()
    expect(focusAwaitingCard(input)).toBe(false)
    expect(document.activeElement).toBe(input)
  })
})
