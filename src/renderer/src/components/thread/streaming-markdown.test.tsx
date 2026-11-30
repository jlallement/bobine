/**
 * Mise en forme ouverte pendant l'écriture d'une réponse (seconde revue UI de la fiche 311).
 */
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Markdown } from './Markdown'
import { closeOpenInline } from './streaming-markdown'

describe('closeOpenInline', () => {
  it.each([
    ['Voici **en', 'Voici **en**'],
    ['Voici **en cours', 'Voici **en cours**'],
    ['Voici ** ', 'Voici  '],
    ['Voici **', 'Voici '],
    ['un `cod', 'un `cod`'],
    ['un `', 'un '],
    ['~~barr', '~~barr~~'],
    ['**gras ~~barré', '**gras ~~barré~~**'],
    ['a `x ** y', 'a `x ** y`'],
    ['**a** et **b', '**a** et **b**'],
    ['__init__ et __nom', '__init__ et __nom__']
  ])('%j → %j', (input, output) => {
    expect(closeOpenInline(input)).toBe(output)
  })

  it.each([
    'Rien à fermer.',
    '**fermé** et `code`',
    '',
    'Liste :\n\n* un\n* deux',
    '```ts\nconst a = 1 ** 2',
    '```ts\nconst a = 1\n```\n\nPuis **',
    '    code en retrait **'
  ])('inchangé : %j', (input) => {
    if (input.endsWith('Puis **')) expect(closeOpenInline(input)).toBe(input.slice(0, -2))
    else expect(closeOpenInline(input)).toBe(input)
  })

  it('seul le dernier paragraphe est touché', () => {
    expect(closeOpenInline('Un **a\n\nDeux **b')).toBe('Un **a\n\nDeux **b**')
  })
})

describe('Markdown en cours d’écriture', () => {
  it('pas d’astérisques affichées pour un gras pas encore fermé', () => {
    const { container } = render(<Markdown text="Voici **en" streaming />)
    expect(container.textContent).not.toContain('**')
    expect(container.querySelector('strong')?.textContent).toBe('en')
  })

  it('réponse finie : le texte tel quel (rien d’ajouté)', () => {
    const { container } = render(<Markdown text="Voici **en" />)
    expect(container.textContent).toContain('**en')
  })
})
