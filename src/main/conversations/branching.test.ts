import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { conversationChanges } from '@shared/changes'
import { emptyTranscript, reduceTranscript, type TranscriptState } from '@shared/transcript'
import {
  branchFields,
  branchTitle,
  changesIn,
  prepareBranch,
  previewBranch,
  revertChange
} from './branching'
import { lastTurn, turnMark } from '@shared/turns'
import { t } from 'i18next'

const end: AgentEvent = { type: 'turn-end', stopReason: 'end_turn' }
const reply = (text: string): AgentEvent => ({
  type: 'update',
  update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
})
const edit = (id: string, path: string, oldText: string | null, newText: string): AgentEvent => ({
  type: 'update',
  update: {
    sessionUpdate: 'tool_call',
    toolCallId: id,
    title: `Écrire ${path}`,
    kind: 'edit',
    status: 'completed',
    content: [{ type: 'diff', path, oldText, newText }]
  }
})
const command: AgentEvent = {
  type: 'update',
  update: {
    sessionUpdate: 'tool_call',
    toolCallId: 'x1',
    title: 'npm test',
    kind: 'execute',
    status: 'completed'
  }
}
const build = (...events: AgentEvent[]): TranscriptState =>
  events.reduce(reduceTranscript, emptyTranscript)

/** Un dossier où l'agent a modifié `a.txt` et créé `b.txt` après le deuxième message. */
function scene() {
  const root = mkdtempSync(join(tmpdir(), 'branche-'))
  const a = join(root, 'a.txt')
  const b = join(root, 'b.txt')
  writeFileSync(a, 'après')
  writeFileSync(b, 'nouveau')
  const transcript = build(
    { type: 'user-message', text: 'Bonjour' },
    reply('Bonjour !'),
    end,
    {
      type: 'user-message',
      text: 'Modifie',
      at: 1_700_000_000_000,
      attachments: [{ kind: 'file', name: 'notes.md', path: join(root, 'notes.md') }]
    },
    edit('e1', a, 'avant', 'après'),
    edit('e2', b, null, 'nouveau'),
    command,
    end
  )
  const second = transcript.items.filter((i) => i.kind === 'user')[1]?.id ?? -1
  return { root, a, b, transcript, second }
}

describe('branche et annulation (fiche 089, logique des fiches 023 et 021)', () => {
  it('aperçu : fichiers à remettre et commandes lancées depuis le message', async () => {
    const { root, a, b, transcript, second } = scene()
    const preview = await previewBranch(transcript.items, second, root)
    expect(preview).toEqual({
      files: [
        { path: a, status: 'restore', created: false },
        { path: b, status: 'restore', created: true }
      ],
      commands: 1
    })
    await expect(previewBranch(transcript.items, 999, root)).rejects.toThrow()
  })

  it('aperçu : fichiers à remettre commités depuis le message marqués (fiche 286)', async () => {
    const { root, a, b, transcript, second } = scene()
    const calls: { paths: readonly string[]; since: number | undefined }[] = []
    const preview = await previewBranch(
      transcript.items,
      second,
      root,
      async (ws, paths, since) => {
        expect(ws).toBe(root)
        calls.push({ paths, since })
        return new Set([a])
      }
    )
    expect(preview.files).toEqual([
      { path: a, status: 'restore', created: false, committedSince: true },
      { path: b, status: 'restore', created: true }
    ])
    // Seuls les fichiers à remettre sont demandés, avec l'heure du message de départ.
    expect(calls).toEqual([{ paths: [a, b], since: 1_700_000_000_000 }])
  })

  it('recette 1.4 de la 316 : un fichier écrit après la dernière réponse est marqué « changé depuis »', async () => {
    const { root, a, b } = scene()
    const answered = build(
      { type: 'user-message', text: 'Bonjour' },
      reply('Bonjour !'),
      end,
      { type: 'user-message', text: 'Modifie', at: 1_700_000_000_000 },
      edit('e1', a, 'avant', 'après'),
      edit('e2', b, null, 'nouveau'),
      end
    )
    const point = answered.items.filter((i) => i.kind === 'user')[1]?.id ?? -1
    const items = [
      ...answered.items,
      { kind: 'agent' as const, id: 9_999, text: 'Fait.', at: Date.now() - 60_000 }
    ]
    // L'autre conversation du worktree écrit `a` après cette réponse.
    utimesSync(a, new Date(), new Date())
    utimesSync(b, new Date(Date.now() - 120_000), new Date(Date.now() - 120_000))
    const preview = await previewBranch(items, point, root, undefined, 'Autre')
    expect(preview.sharedWith).toBe('Autre')
    expect(preview.files.find((f) => f.path === a)?.changedSince).toBe(true)
    expect(preview.files.find((f) => f.path === b)?.changedSince).toBeUndefined()
  })

  it('aperçu : un calcul « commité depuis » en échec tient tout pour commité, sans erreur', async () => {
    const { root, a, b, transcript, second } = scene()
    const preview = await previewBranch(transcript.items, second, root, () =>
      Promise.reject(new Error('git'))
    )
    expect(preview.files.map((f) => [f.path, f.committedSince])).toEqual([
      [a, true],
      [b, true]
    ])
  })

  it('branche préparée : fil repris et marqué, pièces jointes, contexte, titre ; fichiers remis', async () => {
    const { root, a, b, transcript, second } = scene()
    const source = { id: 'c1', title: 'Migration', workspace: root, transcript }
    const prepared = await prepareBranch(source, second, '  Modifie autrement  ', {
      restoreFiles: true
    })
    expect(prepared.text).toBe('Modifie autrement')
    expect(prepared.attachments).toEqual([{ kind: 'file', path: join(root, 'notes.md') }])
    expect(prepared.transcript.items.map((i) => i.kind)).toEqual(['user', 'agent', 'branch'])
    expect(prepared.transcript.items.at(-1)).toMatchObject({
      kind: 'branch',
      fromId: 'c1',
      fromTitle: 'Migration',
      restored: 2,
      skipped: 0
    })
    expect(prepared.transcript.nextId).toBe(transcript.nextId + 1)
    expect(prepared.context).toContain('User: Bonjour')
    expect(prepared.title).toBe('Migration · branche')
    expect(readFileSync(a, 'utf8')).toBe('avant')
    expect(existsSync(b)).toBe(false)
  })

  it('branche sans remettre les fichiers ; message vide refusé', async () => {
    const { root, a, transcript, second } = scene()
    const first = transcript.items[0]?.id ?? -1
    const source = { id: 'c1', title: 'Migration', workspace: root, transcript }
    const prepared = await prepareBranch(source, second, 'Encore')
    expect(prepared.transcript.items.at(-1)).toMatchObject({ restored: 0, skipped: 0 })
    expect(prepared.transcript.items.at(-1)).not.toHaveProperty('first')
    expect(readFileSync(a, 'utf8')).toBe('après')
    // Branche du premier message : rien au-dessus, la bannière le dit (chasse 1.4, n° 10).
    const fromFirst = await prepareBranch(source, first, 'Autrement')
    expect(fromFirst.transcript.items).toMatchObject([{ kind: 'branch', first: true }])
    await expect(prepareBranch(source, first, '   ')).rejects.toThrow()
    await expect(prepareBranch(source, 999, 'x')).rejects.toThrow()
  })

  it('titre : la marque ne s’accumule pas de branche en branche', () => {
    expect(branchTitle('Migration · branche')).toBe('Migration · branche')
    expect(branchTitle('Migration · branche 2')).toBe('Migration · branche')
  })

  it('annuler : fichier remis, créé supprimé, modifié depuis laissé ; avis dans chaque cas', async () => {
    const { root, a, b, transcript } = scene()
    expect(await revertChange(transcript.items, a, root)).toEqual({
      outcome: 'restored',
      notice: {
        level: 'info',
        restored: { path: a, oldText: expect.any(String), newText: 'avant' },
        message: { key: 'conversations.notice.reverted', params: { file: 'a.txt' } }
      }
    })
    expect(readFileSync(a, 'utf8')).toBe('avant')
    writeFileSync(b, 'modifié à la main')
    const conflict = await revertChange(transcript.items, b, root)
    expect(conflict.outcome).toBe('conflict')
    expect(conflict.notice.level).toBe('warning')
    expect(readFileSync(b, 'utf8')).toBe('modifié à la main')
    const again = await revertChange(transcript.items, a, root)
    expect(again).toMatchObject({ outcome: 'unchanged', notice: { level: 'info' } })
    await expect(revertChange(transcript.items, join(root, 'autre.txt'), root)).rejects.toThrow()
  })

  it('fiche 320, zéro perte : « Annuler » sous « Ce tour » garde le travail du tour précédent', async () => {
    const root = mkdtempSync(join(tmpdir(), 'branche-'))
    const f = join(root, 'f.txt')
    const g = join(root, 'g.txt')
    writeFileSync(f, 'v0\nv1\nv2\n')
    writeFileSync(g, 'créé ce tour')
    const transcript = build(
      { type: 'user-message', text: 'Premier tour' },
      edit('t1', f, 'v0\n', 'v0\nv1\n'),
      end,
      { type: 'user-message', text: 'Second tour' },
      edit('t2', f, 'v0\nv1\n', 'v0\nv1\nv2\n'),
      edit('t3', g, null, 'créé ce tour'),
      end
    )
    const turnRevert = await revertChange(
      transcript.items,
      f,
      root,
      'turn',
      turnMark(lastTurn(transcript.items))
    )
    expect(turnRevert).toEqual({
      outcome: 'restored',
      notice: {
        level: 'info',
        // La remise inscrite dans le fil (chasse 1.4, F8) : fichier entier, avant et après.
        restored: { path: f, oldText: 'v0\nv1\nv2\n', newText: 'v0\nv1\n' },
        message: { key: 'conversations.notice.revertedTurn', params: { file: 'f.txt' } }
      }
    })
    // Le travail du premier tour reste.
    expect(readFileSync(f, 'utf8')).toBe('v0\nv1\n')
    // Créé pendant ce tour : supprimé, et dit comme tel.
    expect(
      await revertChange(transcript.items, g, root, 'turn', turnMark(lastTurn(transcript.items)))
    ).toMatchObject({
      outcome: 'restored',
      notice: { message: { key: 'conversations.notice.revertedCreatedTurn' } }
    })
    expect(existsSync(g)).toBe(false)
    // Sans la remise inscrite dans le fil, le fichier n'est plus celui que le fil a laissé : dans
    // le doute, rien n'est touché (jamais de perte).
    expect((await revertChange(transcript.items, f, root)).outcome).toBe('conflict')
    expect(readFileSync(f, 'utf8')).toBe('v0\nv1\n')
    // Avec elle, comme le main l'inscrit (chasse 1.4, F8) : « Toute la conversation » part du
    // disque, et l'annulation complète remet l'état d'avant la conversation.
    const after = reduceTranscript(transcript, { type: 'notice', ...turnRevert.notice })
    expect(conversationChanges(after.items).find((c) => c.path === f)?.diffs).toEqual([
      { oldText: 'v0\n', newText: 'v0\nv1\n' }
    ])
    // Modifié par l'utilisateur entre-temps : toujours refusé, rien d'écrit.
    writeFileSync(f, 'v0\nv1\nà moi\n')
    expect((await revertChange(after.items, f, root)).outcome).toBe('conflict')
    expect(readFileSync(f, 'utf8')).toBe('v0\nv1\nà moi\n')
    writeFileSync(f, 'v0\nv1\n')
    expect((await revertChange(after.items, f, root)).outcome).toBe('restored')
    expect(readFileSync(f, 'utf8')).toBe('v0\n')
  })

  it('fiche 320 (revue B, 9) : la borne affichée diffère de celle du main : refus, rien d’écrit', async () => {
    const root = mkdtempSync(join(tmpdir(), 'branche-'))
    const f = join(root, 'f.txt')
    writeFileSync(f, 'v2')
    const transcript = build(
      { type: 'user-message', text: 'Premier tour' },
      edit('t1', f, 'v0', 'v1'),
      end,
      { type: 'user-message', text: 'Second tour' },
      edit('t2', f, 'v1', 'v2'),
      end
    )
    await expect(revertChange(transcript.items, f, root, 'turn', { rank: 0 })).rejects.toThrow(
      t('conversations.error.turnChanged')
    )
    await expect(revertChange(transcript.items, f, root, 'turn')).rejects.toThrow()
    expect(readFileSync(f, 'utf8')).toBe('v2')
  })

  // Revue A, 3a : les avis `local` n'existent que dans le fil du renderer ; l'index du tour y est
  // plus grand que dans le main, le rang est le même.
  const local = (message: string) =>
    ({ type: 'notice', level: 'info', message, local: true }) as AgentEvent

  it('fiche 320 (revue A, R7) : un avis local plus haut dans le fil du renderer : annulé quand même', async () => {
    const root = mkdtempSync(join(tmpdir(), 'branche-'))
    const f = join(root, 'f.txt')
    writeFileSync(f, 'b')
    const second = { type: 'user-message', text: 't2', at: 2000 } as const
    const renderer = build(
      { type: 'user-message', text: 't1', at: 1000 },
      local('Fichier introuvable'),
      end,
      second,
      edit('2', f, 'a', 'b'),
      end
    )
    const main = build(
      { type: 'user-message', text: 't1', at: 1000 },
      end,
      second,
      edit('2', f, 'a', 'b'),
      end
    )
    expect(lastTurn(renderer.items)?.start).not.toBe(lastTurn(main.items)?.start)
    const shown = turnMark(lastTurn(renderer.items))
    expect(shown).toEqual({ rank: 1, at: 2000 })
    expect((await revertChange(main.items, f, root, 'turn', shown)).outcome).toBe('restored')
    expect(readFileSync(f, 'utf8')).toBe('a')
  })

  it('fiche 320 (revue A, R8) : un renderer resté sur le tour d’avant ne désigne jamais le suivant', async () => {
    const root = mkdtempSync(join(tmpdir(), 'branche-'))
    const f = join(root, 'f.txt')
    writeFileSync(f, 'c')
    // Renderer : deux avis locaux au tour 0, puis le tour 1 (a→b), fini, affiché.
    const renderer = build(
      { type: 'user-message', text: 't0' },
      local('x'),
      local('y'),
      end,
      { type: 'user-message', text: 't1' },
      edit('1', f, 'a', 'b'),
      end
    )
    // Main : le tour 1, puis le tour 2 (b→c) ; les index des deux débuts coïncident.
    const main = build(
      { type: 'user-message', text: 't0' },
      end,
      { type: 'user-message', text: 't1' },
      edit('1', f, 'a', 'b'),
      end,
      { type: 'user-message', text: 't2' },
      edit('2', f, 'b', 'c'),
      end
    )
    expect(lastTurn(renderer.items)?.start).toBe(lastTurn(main.items)?.start)
    await expect(
      revertChange(main.items, f, root, 'turn', turnMark(lastTurn(renderer.items)))
    ).rejects.toThrow(t('conversations.error.turnChanged'))
    expect(readFileSync(f, 'utf8')).toBe('c')
  })

  it('fiche 320 (revue A, 3a) : même rang, autre heure de message : refus, rien d’écrit', async () => {
    const root = mkdtempSync(join(tmpdir(), 'branche-'))
    const f = join(root, 'f.txt')
    writeFileSync(f, 'b')
    const main = build({ type: 'user-message', text: 't1', at: 1000 }, edit('1', f, 'a', 'b'), end)
    for (const shown of [{ rank: 0, at: 999 }, { rank: 0 }]) {
      await expect(revertChange(main.items, f, root, 'turn', shown)).rejects.toThrow(
        t('conversations.error.turnChanged')
      )
    }
    expect(readFileSync(f, 'utf8')).toBe('b')
  })

  it('fiche 320 : un fichier que ce tour n’a pas modifié n’est pas annulable sous « Ce tour »', async () => {
    const root = mkdtempSync(join(tmpdir(), 'branche-'))
    const f = join(root, 'f.txt')
    writeFileSync(f, 'v1')
    const transcript = build(
      { type: 'user-message', text: 'Premier tour' },
      edit('t1', f, 'v0', 'v1'),
      end,
      { type: 'user-message', text: 'Second tour' },
      reply('Rien à faire.'),
      end
    )
    await expect(
      revertChange(transcript.items, f, root, 'turn', turnMark(lastTurn(transcript.items)))
    ).rejects.toThrow()
    expect(readFileSync(f, 'utf8')).toBe('v1')
  })

  // Fiche 299 : le dossier `d` est un lien vers l'extérieur ; l'annulation ne touche pas dehors.
  it.skipIf(process.platform === 'win32')(
    'annuler par un dossier lien symbolique : non touché, « hors du dossier »',
    async () => {
      const root = mkdtempSync(join(tmpdir(), 'branche-'))
      const outside = mkdtempSync(join(tmpdir(), 'branche-dehors-'))
      symlinkSync(outside, join(root, 'd'))
      writeFileSync(join(outside, 'f.txt'), 'après')
      const f = join(root, 'd', 'f.txt')
      const transcript = build(
        { type: 'user-message', text: 'Modifie' },
        edit('e1', f, 'avant', 'après'),
        end
      )
      const result = await revertChange(transcript.items, f, root)
      expect(result).toMatchObject({
        outcome: 'outside',
        notice: {
          level: 'warning',
          message: {
            key: 'conversations.notice.untouched',
            params: { why: { key: 'conversations.notice.why.outside' } }
          }
        }
      })
      expect(readFileSync(join(outside, 'f.txt'), 'utf8')).toBe('après')
    }
  )
})

describe('modifications reportées sur la copie d’une branche de discussion (chasse 1.3)', () => {
  const edits = [{ oldText: 'a', newText: 'b' }]
  const from = mkdtempSync(join(tmpdir(), 'origine-'))
  const to = mkdtempSync(join(tmpdir(), 'copie-'))

  it.each([
    ['fichier du dossier', join(from, 'README.md'), join(to, 'README.md')],
    ['sous-dossier', join(from, 'src', 'app.js'), join(to, 'src', 'app.js')],
    ['chemin relatif', 'notes.md', join(to, 'notes.md')],
    [
      'nom avec espaces et accents',
      join(from, 'Note de réunion.md'),
      join(to, 'Note de réunion.md')
    ],
    ['« .. » qui revient dedans', join(from, 'src', '..', 'a.md'), join(to, 'a.md')],
    ['hors du dossier : tel quel', join(tmpdir(), 'ailleurs.md'), join(tmpdir(), 'ailleurs.md')],
    ['« .. » qui sort : tel quel', join(from, '..', 'voisin.md'), join(from, '..', 'voisin.md')],
    ['le dossier lui-même : tel quel', from, from],
    ['préfixe trompeur : tel quel', `${from}-bis/x.md`, `${from}-bis/x.md`]
  ])('%s', (_, path, expected) => {
    expect(changesIn([{ path, edits }], from, to)).toEqual([{ path: expected, edits }])
  })

  it.skipIf(process.platform === 'win32')(
    'dossier atteint par un lien (vrai chemin dans les diffs) : reporté aussi',
    () => {
      const alias = join(mkdtempSync(join(tmpdir(), 'alias-')), 'lien')
      symlinkSync(from, alias)
      const real = join(realpathSync(from), 'doc.md')
      expect(changesIn([{ path: real, edits }], alias, to)[0]?.path).toBe(join(to, 'doc.md'))
    }
  )

  it('liste vide : vide ; dossier d’origine absent : chemins textuels seulement', () => {
    expect(changesIn([], from, to)).toEqual([])
    const gone = join(tmpdir(), 'jamais-cree-xyz')
    expect(changesIn([{ path: join(gone, 'a.md'), edits }], gone, to)[0]?.path).toBe(
      join(to, 'a.md')
    )
  })
})

describe('ce qu’une branche reprend de l’originale (fiche 023)', () => {
  it('origine, réglages copiés (pas partagés), worktree et espace', () => {
    const controls = { mode: 'plan' } as never
    const fields = branchFields({
      id: 'a',
      title: 'T',
      controls,
      worktree: { path: '/w' } as never,
      space: 'discussion'
    })
    expect(fields).toEqual({
      branchedFrom: { id: 'a', title: 'T' },
      controls,
      worktree: { path: '/w' },
      space: 'discussion'
    })
    expect(fields.controls).not.toBe(controls)
    expect(branchFields({ id: 'b', title: 'U' })).toEqual({ branchedFrom: { id: 'b', title: 'U' } })
  })
})
