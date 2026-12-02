/**
 * Fiche 316, intégration de la fiche 312 (revue B v4, N7) : « Pousser » et « Publier la branche »
 * passent par la barrière. Leurs formes exactes passent ; toute variante qui forcerait, viserait
 * une autre branche ou laisserait git choisir la destination est refusée sans rien lancer.
 */
import { describe, expect, it } from 'vitest'
import { assertAllowed, CommandRefused } from './command-guard'

const ONLY = ['--porcelain', '--no-follow-tags', '--recurse-submodules=check']
const ok = (args: string[]) => expect(() => assertAllowed('git', args)).not.toThrow()
const refused = (args: string[]) => expect(() => assertAllowed('git', args)).toThrow(CommandRefused)

describe('« Pousser » et « Publier » (fiche 312) dans la liste blanche', () => {
  it('les formes que l’app lance passent, options de poussée vidées', () => {
    const own = 'refs/heads/main:refs/heads/main'
    ok(['-c', 'push.pushOption=', 'push', ...ONLY, '--', 'origin', own])
    ok(['-c', 'push.pushOption=', 'push', ...ONLY, '-u', '--', 'origin', own])
    ok(['push', ...ONLY, '-u', '--', 'origin', 'refs/heads/feat/été:refs/heads/feat/été'])
    // Un distant nommé `--force` reste un nom après `--` (revue R1).
    ok(['push', ...ONLY, '--', '--force', own])
    ok(['remote', 'get-url', '--', 'origin'])
    ok(['remote', 'get-url', '--push', '--', '--force'])
  })

  it('forçage, autre destination, refspec implicite ou option en plus : refusés', () => {
    const base = ['push', ...ONLY, '--', 'origin']
    refused([...base, '+refs/heads/main:refs/heads/main'])
    refused([...base, 'refs/heads/x:refs/heads/main'])
    refused([...base, 'refs/heads/main'])
    refused([...base, 'main'])
    refused([...base, ':refs/heads/main'])
    refused([...base, 'refs/heads/*:refs/heads/*'])
    refused([...base, 'refs/heads/a..b:refs/heads/a..b'])
    refused([...base, 'refs/heads/main:refs/heads/main', 'refs/heads/x:refs/heads/x'])
    refused(['push', ...ONLY, 'origin', 'refs/heads/main:refs/heads/main'])
    refused(['push', ...ONLY, '--force', '--', 'origin', 'refs/heads/main:refs/heads/main'])
    refused(['push', ...ONLY, '-f', '--', 'origin', 'refs/heads/main:refs/heads/main'])
    refused(['push', ...ONLY, '--', 'https://example.invalid/r.git', 'refs/heads/m:refs/heads/m'])
    refused(['push', '--porcelain', '--', 'origin', 'refs/heads/main:refs/heads/main'])
    refused(['push', ...ONLY, '--delete', '--', 'origin', 'refs/heads/main:refs/heads/main'])
    // L'option de poussée ne se remplit jamais, seulement se vide.
    refused(['-c', 'push.pushOption=merge_request.merge_when_pipeline_succeeds', ...base])
    refused(['remote', 'get-url', '--all', '--', 'origin'])
    refused(['remote', 'set-url', '--', 'origin', 'x'])
  })

  it('« Ouvrir une PR » reste limitée aux branches de Bobine', () => {
    ok(['push', '-u', 'origin', 'refs/heads/bobine/x:refs/heads/bobine/x'])
    refused(['push', '-u', 'origin', 'refs/heads/main:refs/heads/main'])
  })
})
