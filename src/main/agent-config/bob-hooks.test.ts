import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { native } from '../test-platform'
import {
  bobHooks,
  hooksOf,
  platformEnforced,
  policyFileEnforced,
  type EnforcedRead
} from './bob-hooks'

function homes() {
  const home = mkdtempSync(join(tmpdir(), 'bob-hooks-home-'))
  const workspace = mkdtempSync(join(tmpdir(), 'bob-hooks-dossier-'))
  mkdirSync(join(home, '.bob', 'settings'), { recursive: true })
  mkdirSync(join(workspace, '.bob'), { recursive: true })
  return { home, workspace }
}

const none = (): Promise<EnforcedRead> => Promise.resolve({ state: 'absent' })

describe('hooksOf : format documenté par IBM (fiche 354)', () => {
  it('groupes, filtre, délai ; `*` ou filtre absent = tout', () => {
    expect(
      hooksOf(
        {
          PreToolUse: [
            {
              matcher: '^write_file$',
              hooks: [{ type: 'command', command: 'sh check.sh', timeout: 5 }]
            },
            { matcher: '*', hooks: [{ type: 'http', url: 'https://h.test/x' }] }
          ],
          SessionEnd: [{ hooks: [{ type: 'command', command: 'echo fin' }] }]
        },
        'global'
      )
    ).toEqual([
      {
        event: 'PreToolUse',
        scope: 'global',
        kind: 'command',
        target: 'sh check.sh',
        matcher: '^write_file$',
        timeoutSec: 5
      },
      { event: 'PreToolUse', scope: 'global', kind: 'http', target: 'https://h.test/x' },
      { event: 'SessionEnd', scope: 'global', kind: 'command', target: 'echo fin' }
    ])
  })

  it('type que Bob ne lance pas, commande vide, délai non positif : entrée ignorée ou délai omis', () => {
    expect(
      hooksOf(
        {
          Stop: [
            {
              hooks: [
                { type: 'prompt', command: 'x' },
                { type: 'command', command: '  ' },
                { type: 'command', command: 'ok', timeout: 0 }
              ]
            }
          ]
        },
        'folder'
      )
    ).toEqual([{ event: 'Stop', scope: 'folder', kind: 'command', target: 'ok' }])
  })

  it('forme inattendue (pas d’objet, groupes pas en liste) : undefined', () => {
    expect(hooksOf([], 'global')).toBeUndefined()
    expect(hooksOf({ Stop: {} }, 'global')).toBeUndefined()
    expect(hooksOf({ Stop: [{ matcher: 'x' }] }, 'global')).toBeUndefined()
  })
})

describe('bobHooks : sources lues', () => {
  it('imposés, puis globaux, puis du dossier ; rien d’autre des réglages n’est rendu', async () => {
    const { home, workspace } = homes()
    writeFileSync(
      join(home, '.bob', 'settings', 'settings.json'),
      JSON.stringify({
        licenseConsent: true,
        hooks: { Stop: [{ hooks: [{ type: 'command', command: 'g' }] }] }
      })
    )
    writeFileSync(
      join(workspace, '.bob', 'settings.json'),
      JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'd' }] }] } })
    )
    const source = bobHooks(() =>
      Promise.resolve({
        state: 'read',
        where: 'politique',
        value: JSON.stringify({
          UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'e' }] }]
        })
      })
    )
    const read = await source.read({ home, workspace })
    expect(read.hooks.map((h) => [h.scope, h.event, h.target])).toEqual([
      ['enforced', 'UserPromptSubmit', 'e'],
      ['global', 'Stop', 'g'],
      ['folder', 'PreToolUse', 'd']
    ])
    expect(read.sources).toEqual([
      { scope: 'enforced', where: 'politique', state: 'read' },
      {
        scope: 'global',
        where: native('~/.bob/settings/settings.json'),
        path: join(home, '.bob', 'settings', 'settings.json'),
        state: 'read'
      },
      // Le titre dit « ce dossier » : chemin relatif, le complet en bulle d'aide.
      {
        scope: 'folder',
        where: join('.bob', 'settings.json'),
        path: join(workspace, '.bob', 'settings.json'),
        state: 'read'
      }
    ])
    expect(source.editCommand).toBe('/hooks')
    expect(JSON.stringify(read)).not.toContain('licenseConsent')
  })

  it('fichiers absents, JSON mal formé (virgule de trop, que Bob ne lit pas), pas de dossier', async () => {
    const { home } = homes()
    writeFileSync(join(home, '.bob', 'settings', 'settings.json'), '{ "hooks": {}, }')
    const read = await bobHooks(none).read({ home })
    expect(read.hooks).toEqual([])
    expect(read.sources.map((s) => [s.scope, s.state])).toEqual([
      ['enforced', 'absent'],
      ['global', 'invalid'],
      ['folder', 'no-folder']
    ])
  })

  it('politique illisible ou en échec : dite illisible, les autres hooks restent', async () => {
    const { home, workspace } = homes()
    writeFileSync(
      join(home, '.bob', 'settings', 'settings.json'),
      JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'g' }] }] } })
    )
    const read = await bobHooks(() => Promise.reject(new Error('plutil'))).read({ home, workspace })
    expect(read.sources[0]).toEqual({ scope: 'enforced', state: 'unreadable' })
    expect(read.sources[2]?.state).toBe('absent')
    expect(read.hooks).toHaveLength(1)
  })

  it('EnforcedHooks vide ou mal formé : absent ou mal formé (ignoré par Bob)', async () => {
    const { home } = homes()
    const empty = await bobHooks(() =>
      Promise.resolve({ state: 'read', where: 'p', value: ' ' })
    ).read({ home })
    expect(empty.sources[0]?.state).toBe('absent')
    const bad = await bobHooks(() =>
      Promise.resolve({ state: 'read', where: 'p', value: '{' })
    ).read({ home })
    expect(bad.sources[0]?.state).toBe('invalid')
  })
})

describe('politique de l’organisation', () => {
  it('fichier JSON (Linux) : la chaîne EnforcedHooks, absente, ou illisible', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bob-policy-'))
    const file = join(dir, 'policy.json')
    expect(await policyFileEnforced(file)).toEqual({ state: 'absent' })
    writeFileSync(file, JSON.stringify({ Autre: 1 }))
    expect(await policyFileEnforced(file)).toEqual({ state: 'absent', where: file })
    writeFileSync(file, JSON.stringify({ EnforcedHooks: '{"Stop":[]}' }))
    expect(await policyFileEnforced(file)).toEqual({
      state: 'read',
      where: file,
      value: '{"Stop":[]}'
    })
    writeFileSync(file, 'pas du json')
    expect(await policyFileEnforced(file)).toEqual({ state: 'unreadable', where: file })
  })

  it('un lecteur par système', () => {
    expect(platformEnforced('darwin')).not.toBe(platformEnforced('win32'))
    expect(typeof platformEnforced('linux')).toBe('function')
  })
})
