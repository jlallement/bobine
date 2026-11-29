import { describe, expect, it } from 'vitest'
import fr from '@shared/i18n/locales/fr.json'
import en from '@shared/i18n/locales/en.json'

/**
 * Fiche 304 : pas de coûts répandus partout (décision du tech lead). Les textes qui en portaient
 * hors du détail de la saisie, de Mon activité et des plafonds n'en portent plus.
 */
describe('textes sans coût ni jetons (fiche 304)', () => {
  const cost = /jeton|token|Bobcoin|bobcoin|\$|≈/

  it('message de commit rédigé par l’agent : l’aide ne chiffre plus rien, ni agent particulier', () => {
    expect(fr.settings.general.commitDraft.hint).not.toMatch(cost)
    expect(en.settings.general.commitDraft.hint).not.toMatch(cost)
    expect(fr.settings.general.commitDraft.hint).not.toContain('IBM Bob')
  })

  it('aparté : « Joindre l’échange récent » sans son poids', () => {
    expect(fr.aside.withContext).toBe('Joindre l’échange récent')
    expect(en.aside.withContext).toBe('Include the recent exchange')
  })

  it('accueil, étape Essai, et menu de la session : les textes de coût et de jetons ne sont plus là', () => {
    for (const locale of [fr, en]) {
      const trial = locale.onboarding.trial as Record<string, string>
      expect(trial['cost']).toBeUndefined()
      expect(trial['cost2']).toBeUndefined()
      expect(trial['tokens']).toBeUndefined()
      const mcp = locale.sessionSettings.mcp as Record<string, string>
      expect(mcp['appToolsTokens']).toBeUndefined()
    }
  })

  it('ce qui reste : le détail de la saisie et les plafonds parlent toujours de coût', () => {
    expect(JSON.stringify(fr.usage)).toMatch(/coût/i)
    expect(JSON.stringify(fr)).toMatch(/[Pp]lafond/)
  })
})
