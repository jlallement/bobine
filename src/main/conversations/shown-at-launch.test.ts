import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { conversationToReopen, folderGone, launchReopen, shownToRemember } from './shown-at-launch'

describe('conversation affichée au lancement (fiche 243)', () => {
  const records = [
    { id: 'a', workspace: '' },
    { id: 'b', archived: true, workspace: '' },
    { id: 'c', workspace: '' }
  ]

  it('la dernière affichée, si elle est encore dans l’historique', () => {
    expect(conversationToReopen('c', records)).toBe('c')
    expect(conversationToReopen('c', records, { profileId: '', workspace: '' })).toBe('c')
  })

  it('rien de retenu, supprimée ou archivée : aucune (nouvelle conversation)', () => {
    expect(conversationToReopen(undefined, records)).toBeUndefined()
    expect(conversationToReopen('', records)).toBeUndefined()
    expect(conversationToReopen('disparue', records)).toBeUndefined()
    expect(conversationToReopen('b', records)).toBeUndefined()
  })

  it('agent ou dossier imposé : il gagne, aucune', () => {
    expect(conversationToReopen('c', records, { profileId: 'mock' })).toBeUndefined()
    expect(conversationToReopen('c', records, { workspace: '/projet' })).toBeUndefined()
  })

  it('un brouillon n’est jamais retenu', () => {
    expect(shownToRemember({ record: { id: 'a' }, draft: false })).toBe('a')
    expect(shownToRemember({ record: { id: 'brouillon' }, draft: true })).toBeUndefined()
    expect(shownToRemember(undefined)).toBeUndefined()
  })

  it('dossier disparu : aucune (fiche 319), l’accueil s’ouvre', () => {
    const here = [{ id: 'd', workspace: '/projet' }]
    expect(conversationToReopen('d', here, undefined, () => true)).toBeUndefined()
    expect(conversationToReopen('d', here, undefined, () => false)).toBe('d')
  })
})

describe('dossier disparu au lancement (fiche 319)', () => {
  it('la conversation écartée est nommée, pour l’avis du lancement', () => {
    const record = { id: 'd', title: 'Mon projet', workspace: '/disque/projet' }
    const here = [record]
    expect(launchReopen('d', here, undefined, () => true)).toEqual({
      folderGone: { title: 'Mon projet', workspace: '/disque/projet' }
    })
    expect(launchReopen('d', here, undefined, () => false)).toEqual({ reopen: 'd' })
    // Archivée ou imposé : rien à dire.
    expect(launchReopen('d', [{ ...record, archived: true }], undefined, () => true)).toEqual({})
    expect(launchReopen('d', here, { workspace: '/ailleurs' }, () => true)).toEqual({})
  })

  it('dossier présent, aucun dossier, ou discussion : pas disparu', () => {
    const folder = mkdtempSync(join(tmpdir(), 'bob-319-'))
    try {
      expect(folderGone({ workspace: folder })).toBe(false)
      expect(folderGone({ workspace: '' })).toBe(false)
      rmSync(folder, { recursive: true })
      expect(folderGone({ workspace: folder })).toBe(true)
      // Une discussion recrée son dossier à l'envoi (fiche 272).
      expect(folderGone({ workspace: folder, space: 'discussion' })).toBe(false)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})
