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

describe('italique simple (troisième revue UI)', () => {
  it.each([
    ['et de se demander : *par où commencer ?', 'et de se demander : *par où commencer ?*'],
    ['un _mot', 'un _mot_'],
    ['un *', 'un '],
    ['un _', 'un '],
    ['*début', '*début*'],
    ['(*entre', '(*entre*'],
    ['**gras** et *ital', '**gras** et *ital*'],
    ['*ital et **gras', '*ital et **gras***'],
    ['**gras *ital', '**gras *ital***'],
    ['`a*b` et *x', '`a*b` et *x*']
  ])('%j → %j', (input, output) => {
    expect(closeOpenInline(input)).toBe(output)
  })

  it.each([
    '* une puce',
    'Liste :\n* un\n* deux',
    '- une puce',
    'snake_case et autre_nom',
    'un __init__ propre',
    '2*3*4 = 24',
    'a * b * c',
    '*déjà fermé* et _aussi_',
    '`*code`',
    'fin de phrase *',
    'mot_'
  ])('inchangé : %j', (input) => {
    const out = closeOpenInline(input)
    if (input === 'fin de phrase *') expect(out).toBe('fin de phrase ')
    else expect(out).toBe(input)
  })

  it('rendu : pas d’astérisque à nu dans une phrase en cours, l’italique est déjà là', () => {
    const { container } = render(
      <Markdown text="et de se demander : *par où commencer ?" streaming />
    )
    expect(container.textContent).not.toContain('*')
    expect(container.querySelector('em')?.textContent).toBe('par où commencer ?')
  })
})

describe('astérisques et soulignés littéraux (quatrième revue UI)', () => {
  it.each([
    'glob *.ts',
    'chemin /usr/*/bin',
    'motif **/*.test.ts',
    '| a | *b |',
    '| a | **b',
    'puissance 2**10',
    'a*b*c',
    'a**b**c',
    'note *1',
    'prix * 2',
    'https://exemple.fr/a_b_c',
    'voir file_name.ts',
    'un `**` dans du code',
    'un `*` et `_`',
    'C:\\dossier\\*.log',
    '*/fin de commentaire'
  ])('inchangé : %j', (input) => {
    expect(closeOpenInline(input)).toBe(input)
  })

  it.each([
    ['vrai *italique en cours', 'vrai *italique en cours*'],
    ['vrai **gras en cours', 'vrai **gras en cours**'],
    ['glob *.ts et *vrai', 'glob *.ts et *vrai*'],
    ['2**10 puis **gras', '2**10 puis **gras**'],
    ['ligne\n| a | *b |\n\nPuis *ita', 'ligne\n| a | *b |\n\nPuis *ita*']
  ])('%j → %j', (input, output) => {
    expect(closeOpenInline(input)).toBe(output)
  })

  it('rendu : un motif de fichiers reste droit pendant l’écriture', () => {
    const { container } = render(<Markdown text="Lance glob *.ts" streaming />)
    expect(container.querySelector('em')).toBeNull()
    expect(container.textContent).toContain('*.ts')
  })
})

describe('échappements et marqueurs triples (cinquième revue UI)', () => {
  it.each([
    '\\*pas italique',
    '\\**pas gras',
    '\\_pas italique',
    '\\__pas gras',
    '\\~~pas barré',
    '\\`pas du code',
    'texte \\*échappé et \\**double',
    '***a** b*',
    '***a***',
    '*a\\_*'
  ])('inchangé : %j', (input) => {
    expect(closeOpenInline(input)).toBe(input)
  })

  it.each([
    // L'antislash est lui-même échappé : le `*` qui suit est un vrai ouvrant.
    ['\\\\*vrai', '\\\\*vrai*'],
    ['\\\\**vrai', '\\\\**vrai**'],
    ['***gras-ita', '***gras-ita***'],
    ['___gras-ita', '___gras-ita___'],
    ['un ***gras-ita en cours', 'un ***gras-ita en cours***'],
    ['***', ''],
    ['Voici ***', 'Voici '],
    ['___', ''],
    ['**gras *ita', '**gras *ita***'],
    ['\\* puis *vrai', '\\* puis *vrai*']
  ])('%j → %j', (input, output) => {
    expect(closeOpenInline(input)).toBe(output)
  })

  it('rendu : un astérisque échappé reste droit, un triple ouvre gras et italique', () => {
    const escaped = render(<Markdown text={'Voici \\*pas italique'} streaming />).container
    expect(escaped.querySelector('em')).toBeNull()
    expect(escaped.textContent).toContain('*pas italique')
    const triple = render(<Markdown text="Voici ***gras-ita" streaming />).container
    expect(triple.querySelector('strong em, em strong')?.textContent).toBe('gras-ita')
    expect(triple.textContent).not.toContain('*')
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
