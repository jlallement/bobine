import { describe, expect, it } from 'vitest'
import { isComposing } from './ime'

/**
 * Fiche 304 : Échap pendant une composition IME n'arrête plus le tour et n'efface plus le texte
 * saisi (chasse 1.3, accessibilité 21:16). Le balayage garde la règle pour les prochains champs.
 */

describe('isComposing', () => {
  it('évènement natif ou de React, `isComposing` ou code 229', () => {
    expect(isComposing({ isComposing: true })).toBe(true)
    expect(isComposing({ keyCode: 229 })).toBe(true)
    expect(isComposing({ nativeEvent: { isComposing: true } })).toBe(true)
    expect(isComposing({ nativeEvent: { keyCode: 229 } })).toBe(true)
    expect(isComposing({ isComposing: false, keyCode: 27 })).toBe(false)
    expect(isComposing({ nativeEvent: { isComposing: false, keyCode: 27 } })).toBe(false)
    expect(isComposing({})).toBe(false)
  })
})

/** Sources du renderer (hors essais). */
const sources = import.meta.glob(
  ['./**/*.ts', './**/*.tsx', '!./**/*.test.ts', '!./**/*.test.tsx'],
  {
    query: '?raw',
    import: 'default',
    eager: true
  }
) as Record<string, string>

/**
 * Échap pris ailleurs, avec sa raison : la composition y est déjà écartée en amont, ou l'écran est
 * hors de ce lot.
 */
const ALLOWED: Record<string, string> = {
  // `composerKeyAction` écarte toute composition en tête ; `menuAction` n'est appelé qu'après.
  './composer-keys.ts': 'garde en tête de composerKeyAction',
  // Échap n'y agit que pendant une vérification, sans champ de texte ; accueil hors du lot 304.
  './components/onboarding/Onboarding.tsx': 'pas de saisie pendant une vérification'
}

describe('Échap et composition IME (balayage)', () => {
  it('chaque Échap pris par le renderer écarte la composition', () => {
    const missing: string[] = []
    for (const [file, text] of Object.entries(sources)) {
      if (ALLOWED[file]) continue
      const lines = text.split('\n')
      lines.forEach((line, i) => {
        if (!/[!=]==\s*'Escape'/.test(line)) return
        // La garde sur la même ligne, la suivante (prettier coupe les longues conditions) ou l'une
        // des trois précédentes (`if (isComposing(e)) return` en tête du gestionnaire).
        const around = lines.slice(Math.max(0, i - 3), i + 2).join('\n')
        if (!/isComposing/.test(around)) missing.push(`${file}:${i + 1}`)
      })
    }
    expect(missing).toEqual([])
  })

  it('le balayage voit bien les sources (pas de liste vide qui passerait toujours)', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100)
    expect(Object.keys(sources)).toContain('./components/thread/Transcript.tsx')
  })
})
