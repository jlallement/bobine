import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { welcomeShown } from './welcome-shown'

const notice = {
  kind: 'notice',
  id: 1,
  level: 'warning',
  text: 'Modèle à choisir'
} as TranscriptItem
const user = { kind: 'user', id: 2, text: 'Bonjour' } as TranscriptItem

describe('page d’accueil d’une conversation (fiche 314)', () => {
  it('conversation vide : l’accueil', () => {
    expect(welcomeShown([], false)).toBe(true)
  })

  it('accueil du premier lancement : un avis de l’agent (modèle à choisir) ne le remplace pas', () => {
    expect(welcomeShown([notice], true)).toBe(true)
  })

  it('accueil fini : l’avis se voit dans le fil ; un message, toujours le fil', () => {
    expect(welcomeShown([notice], false)).toBe(false)
    expect(welcomeShown([notice, user], true)).toBe(false)
  })
})
