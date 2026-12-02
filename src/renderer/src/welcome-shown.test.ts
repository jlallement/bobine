import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { welcomeNotices, welcomeShown } from './welcome-shown'

const notice = {
  kind: 'notice',
  id: 1,
  level: 'warning',
  text: 'Modèle à choisir'
} as TranscriptItem
const other = { ...notice, id: 2, text: 'Modèle plus proposé' } as TranscriptItem
const user = { kind: 'user', id: 3, text: 'Bonjour' } as TranscriptItem

/**
 * Page d'accueil d'une conversation (fiche 314, décision changée à la chasse de la 1.4) : tant
 * que la conversation n'a que des avis, l'accueil reste, avis au-dessus de la saisie ; dès le
 * premier message, le fil.
 */
describe('page d’accueil d’une conversation', () => {
  it('conversation vide : l’accueil', () => {
    expect(welcomeShown([])).toBe(true)
  })

  it('hors de l’accueil du premier lancement, un avis seul ne remplace plus l’accueil', () => {
    expect(welcomeShown([notice])).toBe(true)
  })

  it('plusieurs avis : toujours l’accueil', () => {
    expect(welcomeShown([notice, other])).toBe(true)
  })

  it('un message, même après des avis : le fil', () => {
    expect(welcomeShown([notice, user])).toBe(false)
    expect(welcomeShown([user])).toBe(false)
  })
})

describe('avis réglé à l’accueil (revue UI v2 de la 314-fix)', () => {
  it('un avis clos n’est plus montré à l’accueil ; l’accueil reste', () => {
    const closed = {
      ...notice,
      resolved: { key: 'transcript.notice.modelChosen', params: { name: 'A' } }
    } as TranscriptItem
    expect(welcomeShown([closed, other])).toBe(true)
    expect(welcomeNotices([closed, other]).map((n) => n.id)).toEqual([2])
  })
})
