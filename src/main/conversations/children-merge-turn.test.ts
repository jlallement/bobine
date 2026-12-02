/**
 * Fiche 300 : aucune fusion des filles ne part pendant un tour qui écrit dans le dossier principal
 * du dépôt (la mère, une fille en lecture seule, un participant de tour de table…). Avant, seul
 * « Committer puis fusionner » le vérifiait (fiche 287) : avec « Mettre de côté », `git stash -u`
 * rangeait les fichiers que l'agent de la mère était en train d'écrire.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'
import type { ConversationSummary } from '@shared/agent'
import { turnInFolder } from '../changes/folder-turn'
import { cleanupDirs, git, last, setup, type Child } from './children-merge.fixture'

afterEach(cleanupDirs)

/** Une conversation dans le dossier principal du dépôt (hors worktree), à tel statut. */
const inRoot = (
  root: string,
  status: ConversationSummary['status'],
  patch: Partial<ConversationSummary> = {}
): ConversationSummary => ({
  id: 'mere',
  title: 'Mère',
  profileId: 'mock',
  profileLabel: 'Factice',
  workspace: root,
  updatedAt: '2026-11-29T10:00:00.000Z',
  status,
  draft: false,
  ...patch
})

const why = (title: string) => t('worktreeCycle.error.turnRunning', { title })

describe('fusion des filles pendant un tour dans le dossier principal (fiche 300)', () => {
  it('« Mettre de côté » pendant un tour de la mère : refusé, rien de rangé ni de fusionné', async () => {
    const env = await setup(['A'])
    const [a] = env.children as [Child]
    env.commit(a, 'a.txt', 'a\n')
    env.others.push(inRoot(env.root, 'busy'))
    // L'agent de la mère est en train d'écrire ce fichier (non suivi) et README.md.
    writeFileSync(join(env.root, 'niveaux.ts'), 'export const niveaux = [1]\n')
    writeFileSync(join(env.root, 'README.md'), '# Démo\n\nmère\n')
    const before = git(env.root, 'rev-parse', 'main')
    await expect(env.merger.start('mere', ['f1'], false, { stash: true })).rejects.toThrow(
      why('Mère')
    )
    // Les fichiers de l'agent sont restés sous ses pieds : pas de `git stash -u`.
    expect(readFileSync(join(env.root, 'niveaux.ts'), 'utf8')).toBe('export const niveaux = [1]\n')
    expect(readFileSync(join(env.root, 'README.md'), 'utf8')).toBe('# Démo\n\nmère\n')
    expect(git(env.root, 'stash', 'list')).toBe('')
    expect(git(env.root, 'rev-parse', 'main')).toBe(before)
    expect(env.merges).toHaveLength(0)
    expect(env.merger.running('mere')).toBe(false)
  })

  it('dossier principal propre pendant un tour de la mère : refusé aussi (la base y avancerait)', async () => {
    const env = await setup(['A'])
    const [a] = env.children as [Child]
    env.commit(a, 'a.txt', 'a\n')
    env.others.push(inRoot(env.root, 'busy'))
    const before = git(env.root, 'rev-parse', 'main')
    await expect(env.merger.start('mere', ['f1'], false)).rejects.toThrow(why('Mère'))
    expect(git(env.root, 'rev-parse', 'main')).toBe(before)
    expect(existsSync(join(env.root, 'a.txt'))).toBe(false)
    expect(env.merges).toHaveLength(0)
  })

  it('une fille en lecture seule ou un participant qui travaille dans le dossier principal : refusé', async () => {
    const env = await setup(['A'])
    const [a] = env.children as [Child]
    env.commit(a, 'a.txt', 'a\n')
    env.others.push(inRoot(env.root, 'ready'))
    env.others.push(
      // Une demande d'accord : le tour tourne encore (`busy`). `needs-action` est un blocage, hors
      // des tours (recette 1.4 de la 316).
      inRoot(join(env.root, 'docs'), 'busy', {
        id: 'lecture',
        title: 'Relecture',
        startedFrom: { id: 'mere', title: 'Mère' }
      })
    )
    await expect(env.merger.start('mere', ['f1'], false, { stash: true })).rejects.toThrow(
      why('Relecture')
    )
    expect(env.merges).toHaveLength(0)
  })

  it('le tour fini, le même geste passe : mis de côté, fusionné, remis', async () => {
    const env = await setup(['A'])
    const [a] = env.children as [Child]
    env.commit(a, 'a.txt', 'a\n')
    const mother = inRoot(env.root, 'busy')
    env.others.push(mother)
    writeFileSync(join(env.root, 'README.md'), 'à moi\n')
    await expect(env.merger.start('mere', ['f1'], false, { stash: true })).rejects.toThrow(
      why('Mère')
    )
    mother.status = 'ready'
    await env.merger.start('mere', ['f1'], false, { stash: true })
    await env.merger.settled('mere')
    expect(last(env.merges)).toMatchObject({ status: 'done', stash: { state: 'restored' } })
    expect(existsSync(join(env.root, 'a.txt'))).toBe(true)
    expect(readFileSync(join(env.root, 'README.md'), 'utf8')).toBe('à moi\n')
    expect(git(env.root, 'stash', 'list')).toBe('')
  })

  // Chasse 1.3 et e2e `filles-fusion` (redémarrage) : la session de la mère se recharge
  // (`starting`) ; un agent qui démarre n'écrit rien (fiche 289, rc.2), il ne bloque pas.
  it('après un redémarrage, la mère dont l’agent démarre ne bloque pas la fusion', async () => {
    const env = await setup(['A'])
    const [a] = env.children as [Child]
    env.commit(a, 'a.txt', 'a\n')
    env.others.push(inRoot(env.root, 'starting'))
    writeFileSync(join(env.root, 'README.md'), 'à moi\n')
    await env.merger.start('mere', ['f1'], false, { stash: true })
    await env.merger.settled('mere')
    expect(last(env.merges)).toMatchObject({ status: 'done', stash: { state: 'restored' } })
    expect(existsSync(join(env.root, 'a.txt'))).toBe(true)
  })

  it('une mère elle-même en worktree (fille d’une fille) : son tour bloque la fusion de ses filles', async () => {
    const env = await setup(['Mère en worktree'])
    const [m] = env.children as [Child]
    const nested = await env.worktrees.create(m.workspace)
    expect(nested.root).toBe(m.worktree.path)
    const conversations = [
      inRoot(m.workspace, 'busy', {
        id: 'm',
        title: 'Mère en worktree',
        branch: m.worktree.branch
      }),
      inRoot(nested.workspace, 'ready', { id: 'pf', title: 'Petite-fille', branch: nested.branch })
    ]
    expect(turnInFolder(conversations, nested.root)?.title).toBe('Mère en worktree')
    // Sa petite-fille, dans son propre worktree, n'écrit pas dans le dossier de la mère.
    expect(
      turnInFolder([{ ...conversations[1], status: 'busy' } as ConversationSummary], nested.root)
    ).toBe(undefined)
  })

  it('une conversation qui travaille ailleurs (autre dossier, autre worktree) ne bloque pas', async () => {
    const env = await setup(['A', 'B'])
    const [a, b] = env.children as [Child, Child]
    env.commit(a, 'a.txt', 'a\n')
    b.status = 'busy'
    env.others.push(inRoot(`${env.root}-voisin`, 'busy', { id: 'x', title: 'Ailleurs' }))
    await env.merger.start('mere', ['f1'], false)
    await env.merger.settled('mere')
    expect(last(env.merges).status).toBe('done')
  })
})
