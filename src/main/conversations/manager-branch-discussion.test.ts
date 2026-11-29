/**
 * « Repartir d'un message » dans une Discussion (fiches 023, 224) : chaque branche a son propre
 * dossier, avec une copie des documents. « Remettre les fichiers » remet la **copie** de la branche
 * dans son état d'alors, jamais les documents de la discussion d'origine (chasse 1.3).
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from '../agent/profiles'
import { ConversationManager } from './manager'
import { tempDir } from '../test-platform'

function launch() {
  const root = tempDir('discussion-')
  const profile: AgentProfile = {
    id: 'texte',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '0', '--store', join(root, 's')],
    env: {}
  }
  const project = mkdtempSync(join(tmpdir(), 'projet-'))
  const manager = new ConversationManager({
    profiles: [profile],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: project,
    neutralFolder: join(root, 'workspace'),
    pathEnv: () => process.env['PATH'],
    emit: () => {},
    emitList: () => {},
    agentHome: mkdtempSync(join(tmpdir(), 'maison-vide-'))
  })
  return { manager, project }
}

/** Discussion où l'agent a modifié `README.md` et créé `src/app.js` au 2ᵉ message. */
async function discussionWithChanges(manager: ConversationManager) {
  const a = await manager.create({ space: 'discussion' })
  const id = a.summary.id
  const folder = a.summary.workspace
  const readme = join(folder, 'README.md')
  writeFileSync(readme, '# Projet\nVersion 1\n## Utilisation\n')
  await manager.prompt(id, 'Bonjour')
  await manager.prompt(id, '/scenario modifications')
  const after = readFileSync(readme, 'utf8')
  expect(after).toContain('Version 2')
  expect(existsSync(join(folder, 'src', 'app.js'))).toBe(true)
  const second = manager.view(id).transcript.items.filter((i) => i.kind === 'user')[1]
  if (!second) throw new Error('second message absent')
  return { id, folder, readme, after, second: second.id }
}

const branchItem = (manager: ConversationManager, id: string) =>
  manager.view(id).transcript.items.find((i) => i.kind === 'branch')

describe('repartir d’un message dans une Discussion (chasse 1.3)', () => {
  it('« Remettre les fichiers » : la copie de la branche remise, les documents de l’originale intacts', async () => {
    const { manager } = launch()
    const d = await discussionWithChanges(manager)
    const preview = await manager.branchPreview(d.id, d.second)
    expect(preview.files.map((f) => [basename(f.path), f.status])).toEqual([
      ['README.md', 'restore'],
      ['app.js', 'restore']
    ])
    const b = await manager.branch(d.id, d.second, 'Autre piste', { restoreFiles: true })
    expect(b.summary.workspace).not.toBe(d.folder)
    // La branche : sa copie remise dans son état d'alors.
    expect(readFileSync(join(b.summary.workspace, 'README.md'), 'utf8')).toBe(
      '# Projet\nVersion 1\n## Utilisation\n'
    )
    // L'originale : rien n'a bougé, ni le document modifié, ni celui créé par l'agent.
    expect(readFileSync(d.readme, 'utf8')).toBe(d.after)
    expect(existsSync(join(d.folder, 'src', 'app.js'))).toBe(true)
    // `src/app.js` n'est pas un document copié (sous-dossier) : absent de la branche, rien à faire.
    expect(existsSync(join(b.summary.workspace, 'src', 'app.js'))).toBe(false)
    expect(branchItem(manager, b.summary.id)).toMatchObject({ restored: 1, skipped: 0 })
    expect(b.summary.branchedFrom).toMatchObject({ id: d.id })
    manager.stopAll()
  }, 30_000)

  it('sans « Remettre les fichiers » : la branche a la copie telle quelle, l’originale intacte', async () => {
    const { manager } = launch()
    const d = await discussionWithChanges(manager)
    const b = await manager.branch(d.id, d.second, 'Autre piste', { restoreFiles: false })
    expect(readFileSync(join(b.summary.workspace, 'README.md'), 'utf8')).toBe(d.after)
    expect(readFileSync(d.readme, 'utf8')).toBe(d.after)
    expect(branchItem(manager, b.summary.id)).toMatchObject({ restored: 0, skipped: 0 })
    manager.stopAll()
  }, 30_000)

  it('deux branches de suite depuis le même message : chacune sa copie remise, l’originale intacte', async () => {
    const { manager } = launch()
    const d = await discussionWithChanges(manager)
    const b1 = await manager.branch(d.id, d.second, 'Piste 1', { restoreFiles: true })
    const b2 = await manager.branch(d.id, d.second, 'Piste 2', { restoreFiles: true })
    expect(b1.summary.workspace).not.toBe(b2.summary.workspace)
    for (const b of [b1, b2]) {
      expect(readFileSync(join(b.summary.workspace, 'README.md'), 'utf8')).toContain('Version 1')
    }
    expect(readFileSync(d.readme, 'utf8')).toBe(d.after)
    manager.stopAll()
  }, 30_000)

  it('document modifié depuis dans l’originale : la branche ne le remet pas (conflit), l’originale garde sa version', async () => {
    const { manager } = launch()
    const d = await discussionWithChanges(manager)
    writeFileSync(d.readme, 'Réécrit à la main\n')
    const b = await manager.branch(d.id, d.second, 'Autre piste', { restoreFiles: true })
    expect(readFileSync(join(b.summary.workspace, 'README.md'), 'utf8')).toBe('Réécrit à la main\n')
    expect(readFileSync(d.readme, 'utf8')).toBe('Réécrit à la main\n')
    expect(branchItem(manager, b.summary.id)).toMatchObject({ restored: 0, skipped: 1 })
    manager.stopAll()
  }, 30_000)

  it('message vide : refusé, aucune branche ni dossier créés', async () => {
    const { manager } = launch()
    const d = await discussionWithChanges(manager)
    const before = manager.state().conversations.length
    await expect(manager.branch(d.id, d.second, '   ', { restoreFiles: true })).rejects.toThrow()
    await expect(manager.branch(d.id, 999_999, 'x', { restoreFiles: true })).rejects.toThrow()
    expect(manager.state().conversations.length).toBe(before)
    expect(readFileSync(d.readme, 'utf8')).toBe(d.after)
    manager.stopAll()
  }, 30_000)
})
