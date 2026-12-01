import { describe, expect, it } from 'vitest'
import {
  isBlankText,
  isNarration,
  isShortSentence,
  NARRATION_MAX,
  plainSentence
} from './narration'

describe('narration courte (fiche 313, règle 1)', () => {
  it('une phrase d’une ligne, d’au plus 200 caractères', () => {
    expect(isShortSentence('Je regarde le module 22.')).toBe(true)
    expect(isShortSentence('  Now let me run the existing tests.  ')).toBe(true)
    expect(isShortSentence('a'.repeat(NARRATION_MAX))).toBe(true)
    expect(isShortSentence('a'.repeat(NARRATION_MAX + 1))).toBe(false)
    expect(isShortSentence('')).toBe(false)
    expect(isShortSentence('   ')).toBe(false)
  })

  it('jamais sur plusieurs lignes', () => {
    expect(isShortSentence('Première ligne.\nDeuxième.')).toBe(false)
    expect(isShortSentence('Première ligne.\r\nDeuxième.')).toBe(false)
    expect(isShortSentence('Première Deuxième')).toBe(false)
  })

  it('ni liste, ni titre, ni bloc de code, ni citation, ni tableau', () => {
    for (const text of [
      '- un point',
      '* un point',
      '+ un point',
      '1. premier',
      '2) second',
      '# Bilan',
      '### Étape 2',
      '```ts',
      '~~~',
      '> cité',
      '| a | b |',
      '---',
      '![capture](a.png)',
      '<details>'
    ])
      expect(isShortSentence(text), text).toBe(false)
  })

  it('le code en ligne et le gras restent une phrase', () => {
    expect(isShortSentence('Je cherche les appels à `useThread` dans `src/`.')).toBe(true)
    expect(isShortSentence('Le module **23** n’existe pas.')).toBe(true)
    expect(isShortSentence('-1 n’est pas une liste, 2026 non plus.')).toBe(true)
  })

  it('jamais une question, même dans une autre écriture ; un `?` dans du code ne compte pas', () => {
    expect(isShortSentence('Faut-il aussi parcourir les modules de test ?')).toBe(false)
    expect(isShortSentence('Should I continue?')).toBe(false)
    expect(isShortSentence('Is it OK? I will check.')).toBe(false)
    expect(isShortSentence('続けますか？')).toBe(false)
    expect(isShortSentence('هل أتابع؟')).toBe(false)
    expect(isShortSentence('Je vérifie `a?.b` dans le module.')).toBe(true)
  })

  it('une réflexion est toujours de la narration ; une réflexion vide non', () => {
    const long = 'Let me look at the files first? '.repeat(30) + '\n- a list'
    expect(isNarration({ kind: 'thought', id: 1, text: long })).toBe(true)
    expect(isNarration({ kind: 'thought', id: 1, text: '  ' })).toBe(false)
    expect(isNarration({ kind: 'agent', id: 2, text: 'Je regarde.' })).toBe(true)
    expect(isNarration({ kind: 'agent', id: 2, text: 'Je regarde ?' })).toBe(false)
    expect(isNarration({ kind: 'user', id: 3, text: 'Je regarde.' } as never)).toBe(false)
  })
})

describe('revue de la fiche 313', () => {
  it('seconde revue, A : une annonce d’une ligne (« Let me … : ») reste de la narration', () => {
    // Phrases réelles de Bob 2.0.6 avant un appel d'outil : elles annoncent cet outil.
    expect(isShortSentence('Let me check the test tooling:')).toBe(true)
    expect(isShortSentence('Now let me run the existing tests to see what passes:')).toBe(true)
    // « Voici le plan : » suivi de la liste : plusieurs lignes, dehors.
    expect(isShortSentence('Voici le plan :\n- lire\n- corriger')).toBe(false)
  })

  it('point 5 : un texte vide ou invisible n’est pas une phrase', () => {
    for (const text of ['', '   ', '\n\t', '\u200b', '\u200b \u2060\ufeff'])
      expect(isBlankText(text), JSON.stringify(text)).toBe(true)
    expect(isBlankText('a')).toBe(false)
    expect(isShortSentence('\u200b')).toBe(false)
    expect(isNarration({ kind: 'thought', id: 1, text: '\u200b' })).toBe(false)
  })

  it('point 8 : la longueur est vue avant de recopier le texte (`trim`)', () => {
    expect(isShortSentence(`${' '.repeat(NARRATION_MAX * 2)}Je regarde.`)).toBe(false)
    expect(isShortSentence(`  ${'a'.repeat(NARRATION_MAX)}  `)).toBe(true)
  })
})

describe('seuil tranché (fiche 313) : au plus 100 caractères, une seule phrase', () => {
  it('100 caractères entrent, 101 non', () => {
    expect(NARRATION_MAX).toBe(100)
    expect(isShortSentence(`${'a'.repeat(99)}.`)).toBe(true)
    expect(isShortSentence(`${'a'.repeat(100)}.`)).toBe(false)
  })

  it('une seule phrase : pas de fin de phrase au milieu', () => {
    expect(isShortSentence('Je regarde le module 12.')).toBe(true)
    expect(isShortSentence('Je regarde le module 12…')).toBe(true)
    expect(isShortSentence('Le fichier `a.b.ts` est lu (version 1.5).')).toBe(true)
    expect(isShortSentence('29/29. Commit :')).toBe(false)
    expect(isShortSentence('All 27 tests pass. Now I have a clear picture.')).toBe(false)
    expect(isShortSentence('Le test échoue ! Je corrige.')).toBe(false)
    expect(isShortSentence('Je regarde… puis je corrige.')).toBe(false)
  })

  it('un constat de 150 caractères (scénario fil-e) reste dans le fil', () => {
    expect(
      isShortSentence(
        'Le module 11 importe `useThread` depuis l’ancien chemin puis le réexporte sous un autre nom, ce qui explique les appels en double relevés dans le profil.'
      )
    ).toBe(false)
  })
})

describe('phrase sans mise en forme (ligne du groupe, recherche)', () => {
  it('retire code, gras, italique, barré et liens ; garde le texte', () => {
    expect(plainSentence(' Je cherche `useThread` dans **src**. ')).toBe(
      'Je cherche useThread dans src.'
    )
    expect(plainSentence('Voir [le test](test/server.test.js) et ~~rien~~ *ici*.')).toBe(
      'Voir le test et rien ici.'
    )
    expect(plainSentence('a_b_c et 2 * 3 * 4')).toBe('a_b_c et 2 * 3 * 4')
  })
})
