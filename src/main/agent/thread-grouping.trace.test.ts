import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { groupTools, type ThreadEntry } from '@shared/tool-groups'
import type { TranscriptItem } from '@shared/transcript'
import { parseTrace } from './acp-trace'
import { resolveProfiles } from './profiles'
import { replayTrace } from './trace-replay'

const TRACES = join(__dirname, '__traces__')
const DIRS = [
  'bob-2.0.6-reconstituee',
  'bob-2.0.9',
  'opencode-2.0.32-reconstituee',
  'opencode-2.3.0'
]

function profileOf(agent: string) {
  const profile = resolveProfiles({
    appPath: resolve(__dirname, '../../..'),
    execPath: process.execPath,
    isPackaged: false,
    env: {}
  }).find((p) => p.id === agent)
  if (!profile) throw new Error(`Profil inconnu : ${agent}`)
  return profile
}

const files = DIRS.flatMap((dir) =>
  readdirSync(join(TRACES, dir))
    .filter((f) => f.endsWith('.ndjson'))
    .sort()
    .map((f) => `${dir}/${f}`)
)
const itemsOf = (file: string): TranscriptItem[] => {
  const trace = parseTrace(readFileSync(join(TRACES, ...file.split('/')), 'utf8'))
  return replayTrace(trace, profileOf(trace.header.agent)).transcript.items
}
const letter = (item: TranscriptItem) =>
  item.kind === 'tool'
    ? item.permission
      ? 'P'
      : 'T'
    : item.kind === 'agent'
      ? 'M'
      : item.kind === 'thought'
        ? 'R'
        : item.kind === 'user'
          ? '>'
          : '·'
const shape = (entries: ThreadEntry[]) =>
  entries
    .map((e) =>
      e.kind === 'tools'
        ? `[${e.members.map(letter).join('')}]`
        : e.kind === 'subagents'
          ? `{${e.items.length}}`
          : letter(e.item)
    )
    .join('')

/** Les éléments d'une entrée, dans l'ordre du fil. */
const flat = (entries: ThreadEntry[]): TranscriptItem[] =>
  entries.flatMap((e) => (e.kind === 'item' ? [e.item] : e.kind === 'tools' ? e.members : e.items))

/**
 * Règle de la fiche 313 rejouée sur les traces RÉELLES du dépôt (Bob 2.0.6 et OpenCode 2.0.32
 * reconstituées de journaux, OpenCode 2.3.0 enregistrées par la sonde) : lettres `>` message de
 * l'utilisateur, `T` outil, `P` outil passé par une carte d'autorisation, `M` texte de l'agent,
 * `R` réflexion, `·` autre ; `[…]` un groupe, `{n}` une carte « Sous-agents ».
 */
describe('fil regroupé sur les traces réelles (fiche 313)', () => {
  it('il y a des traces de Bob 2.0.6 et 2.0.9, d’OpenCode 2.0.32 et 2.3', () => {
    for (const dir of DIRS) expect(files.some((f) => f.startsWith(`${dir}/`))).toBe(true)
  })

  it.each(files)(
    '%s : rien de perdu ni de déplacé ; ce qui attend ou répond reste dehors',
    (file) => {
      const items = itemsOf(file)
      const entries = groupTools(items)
      expect(flat(entries)).toEqual(items)
      for (const entry of entries) {
        if (entry.kind !== 'tools') continue
        // Un groupe finit par un outil (il peut s'ouvrir sur la phrase qui l'annonce, chasse UX,
        // F22), sans carte d'autorisation ni réponse de tour.
        expect(entry.members.at(-1)?.kind).toBe('tool')
        expect(entry.items.every((tool) => !tool.permission)).toBe(true)
        for (const member of entry.members) {
          if (member.kind !== 'agent') continue
          expect(member.text.trim().length).toBeLessThanOrEqual(200)
          expect(member.text.trim()).not.toMatch(/\n|\?/)
        }
      }
      // La réponse de chaque tour (dernier texte avant le message suivant) n'est jamais repliée.
      const grouped = new Set<TranscriptItem>(
        entries.flatMap((e) => (e.kind === 'tools' ? e.members : []))
      )
      const replies = items.filter(
        (item, i) =>
          item.kind === 'agent' &&
          items.slice(i + 1).find((next) => next.kind === 'agent' || next.kind === 'user')?.kind !==
            'agent'
      )
      for (const reply of replies) expect(grouped.has(reply)).toBe(false)
    }
  )

  it('formes relevées : les phrases courtes et les réflexions entre deux outils entrent', () => {
    const shapeOf = (file: string) => shape(groupTools(itemsOf(file)))
    // Bob 2.0.6 : la phrase avant une carte d'autorisation reste au-dessus d'elle.
    expect(shapeOf('bob-2.0.6-reconstituee/taches-autorisations-annulation.ndjson')).toBe(
      '>P·[TT]MPMPP·>P·PPMPTM'
    )
    // OpenCode 2.0.32 : la phrase de 106 caractères, en deux phrases, entre deux commandes reste
    // dehors (seuil tranché : 100 caractères, une seule phrase).
    expect(
      shapeOf('opencode-2.0.32-reconstituee/execute-sous-agent-arriere-plan-patch.ndjson')
    ).toBe('>TM>{1}[TT]M[TT]M')
    // OpenCode 2.3 : réflexions entre deux outils et avant le premier, dans le groupe (F22).
    expect(shapeOf('opencode-2.3.0/creation-autorisee-d-office.ndjson')).toBe('>[RTRTT]M')
    expect(shapeOf('opencode-2.3.0/modifications-rejouees.ndjson')).toBe('>[TTRT]M')
    // Autorisations demandées : chaque outil reste seul, visible avec sa réponse.
    expect(shapeOf('opencode-2.3.0/creation-autorisation-demandee.ndjson')).toBe('>RPPPM')
  })
})
