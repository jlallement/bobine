import { describe, expect, it } from 'vitest'
import type { ConversationSummary } from '@shared/agent'
import { busyIn } from './folder-push-ipc'
import { inTurn, turnInFolder } from './folder-turn'

const conversation = (patch: Partial<ConversationSummary>): ConversationSummary => ({
  id: 'c',
  title: 'C',
  profileId: 'mock',
  profileLabel: 'Factice',
  workspace: '/repo',
  updatedAt: '2026-11-26T10:00:00.000Z',
  status: 'ready',
  draft: false,
  ...patch
})

describe('tour en cours dans un dossier (fiche 287)', () => {
  it('au travail, au démarrage ou en attente d’un accord ; pas finie, arrêtée ni en erreur (inTurn)', () => {
    expect(inTurn(conversation({ status: 'busy' }))).toBe(true)
    expect(inTurn(conversation({ status: 'starting' }))).toBe(true)
    // Recettes 1.4 (316, finale) : `needs-action` est un blocage (modèle refusé, quota, connexion
    // à faire) : aucun tour ne tourne, même si l'attention le dit « demande ».
    expect(inTurn(conversation({ status: 'needs-action' }))).toBe(false)
    expect(inTurn(conversation({ status: 'needs-action' }), { c: 'request' })).toBe(false)
    expect(inTurn(conversation({ status: 'ready' }), { c: 'request' })).toBe(true)
    expect(inTurn(conversation({ status: 'ready' }))).toBe(false)
    expect(inTurn(conversation({ status: 'stopped' }))).toBe(false)
    expect(inTurn(conversation({ status: 'error' }))).toBe(false)
  })

  it('chasse 1.4, F5 : un message refusé (quota, modèle indisponible) a fini le tour, rien n’écrit', () => {
    const refused = conversation({
      status: 'needs-action',
      modelRefused: { name: 'DeepSeek', quota: true }
    })
    expect(inTurn(refused)).toBe(false)
    expect(inTurn(refused, { c: 'request' })).toBe(false)
    expect(turnInFolder([refused], '/repo')).toBeUndefined()
    // Un accord demandé pendant un tour, lui, compte toujours.
    expect(inTurn(conversation({ status: 'busy' }), { c: 'request' })).toBe(true)
  })

  it('recette 1.4 finale : IBM Bob en attente de connexion n’écrit pas ; « Pousser » reste permis', () => {
    const waiting = conversation({
      id: 'bob',
      title: 'IBM Bob',
      status: 'needs-action',
      blocker: { kind: 'auth', message: 'Connexion requise' }
    } as Partial<ConversationSummary>)
    expect(turnInFolder([waiting], '/repo', { bob: 'request' })).toBeUndefined()
    expect(busyIn([waiting], '/repo', 'bob', { bob: 'request' })).toBeUndefined()
    // Un tour réellement en cours, lui, compte toujours.
    const working = conversation({ id: 'w', title: 'W', status: 'busy' })
    expect(busyIn([waiting, working], '/repo', 'bob', { bob: 'request' })?.id).toBe('w')
  })

  it('dans le dossier principal ou un sous-dossier ; ni worktree, ni archivée, ni ailleurs', () => {
    const list = [
      conversation({
        id: 'w',
        status: 'busy',
        workspace: '/repo/.worktrees/x',
        branch: 'bobine/x'
      }),
      conversation({ id: 'a', status: 'busy', archived: true }),
      conversation({ id: 'o', status: 'busy', workspace: '/repo-voisin' }),
      conversation({ id: 'r', status: 'ready' })
    ]
    expect(turnInFolder(list, '/repo')).toBeUndefined()
    const sub = conversation({ id: 's', title: 'Sous', status: 'busy', workspace: '/repo/app' })
    expect(turnInFolder([...list, sub], '/repo')?.title).toBe('Sous')
    expect(turnInFolder([conversation({ id: 'd', status: 'busy', workspace: '' })], '/repo')).toBe(
      undefined
    )
  })

  it('fiche 300 : un agent qui démarre n’écrit rien, il ne compte pas', () => {
    expect(turnInFolder([conversation({ status: 'starting' })], '/repo')).toBeUndefined()
    expect(turnInFolder([conversation({ status: 'busy' })], '/repo')?.id).toBe('c')
  })

  it('fiche 300 : une mère en worktree compte dans son worktree ; les worktrees sous .worktrees non', () => {
    const mother = conversation({
      id: 'm',
      status: 'busy',
      workspace: '/repo/.worktrees/m/app',
      branch: 'bobine/m'
    })
    expect(turnInFolder([mother], '/repo/.worktrees/m')?.id).toBe('m')
    expect(turnInFolder([mother], '/repo')).toBeUndefined()
    const nested = conversation({
      id: 'n',
      status: 'busy',
      workspace: '/repo/.worktrees/m/.worktrees/n',
      branch: 'bobine/n'
    })
    expect(turnInFolder([nested], '/repo/.worktrees/m')).toBeUndefined()
  })
})
