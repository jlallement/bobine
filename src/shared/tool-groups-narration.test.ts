import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from './transcript'
import { groupTools, type ThreadEntry, type ToolItem } from './tool-groups'

let next = 1
const tool = (extra: Partial<ToolItem> = {}): ToolItem => ({
  kind: 'tool',
  id: next++,
  toolCallId: `t${next}`,
  title: 'rg -n useThread',
  toolKind: 'execute',
  status: 'completed',
  content: [],
  locations: [],
  ...extra
})
const say = (text: string): TranscriptItem => ({ kind: 'agent', id: next++, text })
const think = (text = 'Il faut vérifier le module.'): TranscriptItem => ({
  kind: 'thought',
  id: next++,
  text
})
const user = (): TranscriptItem => ({ kind: 'user', id: next++, text: 'Trouve les appels.' })
const short = () => say(`Je regarde le module ${next}.`)

/** Forme du fil : `T` outil, `M` texte, `R` réflexion, `U` utilisateur, `[…]` un groupe. */
const letter = (item: TranscriptItem) =>
  item.kind === 'tool' ? 'T' : item.kind === 'agent' ? 'M' : item.kind === 'thought' ? 'R' : 'U'
const shape = (entries: ThreadEntry[]) =>
  entries
    .map((e) =>
      e.kind === 'tools'
        ? `[${e.members.map(letter).join('')}]`
        : e.kind === 'item'
          ? letter(e.item)
          : 'S'
    )
    .join('')
const group = (items: TranscriptItem[], live = false) => groupTools(items, undefined, { live })

describe('narration dans le groupe (fiche 313)', () => {
  it('règle 1 : phrases courtes et réflexions entre deux outils entrent dans le groupe', () => {
    const items = [
      user(),
      say('Je fais le tour.'),
      tool(),
      short(),
      tool(),
      think(),
      tool(),
      say('Fini.')
    ]
    expect(shape(group(items))).toBe('UM[TMTRT]M')
    const [, , entry] = group(items)
    expect(entry?.kind === 'tools' && entry.items.length).toBe(3)
    expect(entry?.kind === 'tools' && entry.key).toBe(items[2]?.id)
  })

  it('forme B de l’analyse : 40 commandes narrées, une seule ligne', () => {
    const items = [user(), say('Je fais le tour.')]
    for (let i = 0; i < 40; i++) items.push(short(), tool())
    items.push(say('## Bilan\n\nTout est vu.'))
    // La phrase d'avant la première commande reste dehors : aucun groupe n'est encore ouvert.
    expect(shape(group(items))).toBe(`UMM[T${'MT'.repeat(39)}]M`)
  })

  it('règle 1 : une phrase n’entre qu’une fois suivie d’un outil (pendant qu’elle s’écrit, seule)', () => {
    const items = [user(), tool(), short(), tool(), short()]
    expect(shape(group(items, true))).toBe('U[TMT]M')
    items.push(tool())
    expect(shape(group(items, true))).toBe('U[TMTMT]')
  })

  it('règle 3 : la réponse du tour ne rentre jamais, même courte et suivie d’un outil', () => {
    // Tour fini sur des outils après sa réponse (mise à jour de tâches, par exemple).
    const reply = say('Tout est à jour.')
    const items = [user(), tool(), tool(), reply, tool(), user(), tool(), short(), tool()]
    expect(shape(group(items))).toBe('U[TT]MTUTMT')
    // Tour fini (pas en cours) : sa dernière phrase est sa réponse, même suivie d'un outil.
    expect(shape(group([user(), tool(), short(), tool()]))).toBe('UTMT')
    expect(shape(group([user(), tool(), tool(), say('OK.'), tool()]))).toBe('U[TT]MT')
    // Tour en cours : cette phrase n'est pas encore sa réponse.
    expect(shape(group([user(), tool(), tool(), say('OK.'), tool()], true))).toBe('U[TTMT]')
  })

  it('règle 3 : texte long, liste, titre, code, question : dehors, et le groupe se ferme', () => {
    for (const text of [
      'a'.repeat(201),
      'Deux\nlignes',
      '- une liste',
      '## Titre',
      '```\ncode\n```',
      'Faut-il continuer ?'
    ]) {
      expect(
        shape(group([user(), tool(), tool(), say(text), tool(), tool(), say('Fin.')])),
        text
      ).toBe('U[TT]M[TT]M')
    }
  })

  it('règle 3 : ce qui attend l’utilisateur ferme le groupe, et la phrase d’avant reste dehors', () => {
    const pending = tool({ permission: { requestId: 'r', options: [], state: 'pending' } })
    const question: TranscriptItem = {
      kind: 'elicitation',
      id: next++,
      requestId: 'q',
      prompt: { mode: 'form', message: 'Lequel ?', schema: { type: 'object', properties: {} } },
      state: 'pending'
    }
    const plan: TranscriptItem = { kind: 'plan', id: next++, entries: [] }
    for (const card of [pending, question, plan]) {
      expect(shape(group([user(), tool(), short(), tool(), short(), card, tool()], true))).toBe(
        `U[TMT]M${letter(card) === 'T' ? 'T' : 'U'}T`
      )
    }
  })

  it('règle 3 : pas de groupe d’un seul outil ; une narration ne fait pas un groupe', () => {
    expect(shape(group([user(), short(), tool(), short(), say('Fin.')]))).toBe('UMTMM')
    expect(shape(group([user(), think(), think(), tool()], true))).toBe('URRT')
  })

  it('règle 5 : un outil passé par une carte ferme le groupe et reste seul', () => {
    const allowed = tool({
      permission: {
        requestId: 'r',
        options: [],
        state: { optionId: 'a', kind: 'allow_once', name: 'Autoriser une fois' }
      }
    })
    const items = [
      user(),
      tool(),
      short(),
      tool(),
      short(),
      allowed,
      short(),
      tool(),
      short(),
      tool()
    ]
    expect(shape(group(items, true))).toBe('U[TMT]MTM[TMT]')
  })

  it('standalone : une réponse qui porte un pied ne rentre pas (fiche 261)', () => {
    const foot = short()
    const items = [user(), tool(), foot, tool()]
    expect(shape(groupTools(items, (i) => i === foot, { live: true }))).toBe('UTMT')
  })

  it('les sous-agents gardent leur carte ; la narration autour reste à sa place', () => {
    const sub = tool({ subagent: { task: 'Chercher' } })
    expect(shape(group([user(), tool(), tool(), short(), sub, tool()], true))).toBe('U[TT]MST')
  })

  it('rien de perdu ni de déplacé, quelle que soit la suite', () => {
    const makers = [tool, short, think, () => say('Long\ntexte'), user]
    for (let seed = 1; seed < 200; seed++) {
      let x = seed
      const items = Array.from({ length: 30 }, () => {
        x = (x * 1103515245 + 12345) % 2147483648
        return (makers[x % makers.length] ?? tool)()
      })
      const out = group(items, seed % 2 === 0).flatMap((e) =>
        e.kind === 'item' ? [e.item] : e.kind === 'tools' ? e.members : e.items
      )
      expect(out).toEqual(items)
    }
  })
})
