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
    expect(shape(group(items))).toBe('U[MTMTRT]M')
    const [, entry] = group(items)
    expect(entry?.kind === 'tools' && entry.items.length).toBe(3)
    expect(entry?.kind === 'tools' && entry.key).toBe(items[2]?.id)
  })

  it('forme B de l’analyse : 40 commandes narrées, une seule ligne', () => {
    const items = [user(), say('Je fais le tour.')]
    for (let i = 0; i < 40; i++) items.push(short(), tool())
    items.push(say('## Bilan\n\nTout est vu.'))
    // La phrase d'avant la première commande reste dehors : aucun groupe n'est encore ouvert.
    expect(shape(group(items))).toBe(`U[MMT${'MT'.repeat(39)}]M`)
  })

  it('chasse UX, F22 : la phrase courte qui ouvre une série entre dans son groupe', () => {
    const long = say('Voici ce que j’ai trouvé jusqu’ici. '.repeat(8))
    const items = [user(), short(), tool(), short(), tool(), long, short(), think(), tool(), tool()]
    // La phrase (et la réflexion) qui précède le premier outil n’est plus seule au-dessus du groupe.
    expect(shape(group(items))).toBe('U[MTMT]M[MRTT]')
    // Pas de groupe d’un seul outil : la phrase reste à sa place, seule.
    expect(shape(group([user(), short(), tool(), say('C’est fait, rien à signaler.')]))).toBe(
      'UMTM'
    )
    // Avant une carte d’autorisation, elle reste dehors (règle 3).
    const card = tool({ permission: { state: 'pending', options: [] } as never })
    expect(shape(group([user(), short(), card, tool(), tool()]))).toBe('UMT[TT]')
    // Une question ou un texte long ne sont jamais tirés dans le groupe qui suit.
    const ask = say('Je continue avec le module 3 ?')
    expect(shape(group([user(), ask, tool(), tool()]))).toBe('UM[TT]')
  })

  it('règle 1 : une phrase n’entre qu’une fois suivie d’un outil (pendant qu’elle s’écrit, seule)', () => {
    const items = [user(), tool(), short(), tool(), short()]
    expect(shape(group(items, true))).toBe('U[TMT]M')
    items.push(tool())
    expect(shape(group(items, true))).toBe('U[TMTMT]')
  })

  it('règle 3 : la réponse du tour ne rentre jamais ; une tâche ou une réflexion après ne compte pas', () => {
    // Réponse, puis mise à jour de la liste de tâches (outil de suivi) : elle reste la réponse.
    const todos = () => tool({ toolKind: 'other', todos: [{ text: 'Fini', done: true }] } as never)
    const reply = say('Tout est à jour.')
    expect(shape(group([user(), tool(), tool(), reply, todos()]))).toBe('U[TT]MT')
    expect(shape(group([user(), tool(), tool(), say('OK.'), tool({ toolKind: 'think' })]))).toBe(
      'U[TT]MT'
    )
    expect(
      shape(group([user(), tool(), tool(), say('OK.'), tool({ toolKind: 'switch_mode' })]))
    ).toBe('U[TT]MT')
  })

  it('seconde revue, B : la réponse suivie d’outils arrivés après la fin du tour reste dehors', () => {
    const done: TranscriptItem = {
      kind: 'agent',
      id: next++,
      text: 'C’est fait, tout est vert.',
      at: 5000
    }
    const late = () => tool({ late: true })
    expect(shape(group([user(), tool(), tool(), done, late(), late()]))).toBe('U[TT]M[TT]')
    // Outils hors tour d'OpenCode 2.3 (fiche 232), le fil encore « en cours ».
    const reply: TranscriptItem = {
      kind: 'agent',
      id: next++,
      text: 'Corrigé : les tests passent.',
      at: 6000
    }
    expect(shape(group([user(), tool(), short(), tool(), reply, late()], true))).toBe('U[TMT]MT')
    // Le même texte suivi d'outils du tour (vérification) : pas une réponse, dans le groupe.
    expect(shape(group([user(), tool(), tool(), done, tool(), tool()]))).toBe('U[TTMTT]')
  })

  it('troisième passe, 4 : un tour fini sur des commandes n’a pas de réponse inventée', () => {
    const items = [user(), tool(), short(), tool(), short(), tool()]
    expect(shape(group(items, true))).toBe('U[TMTMT]')
    // Fini normalement, sans texte final : le groupe reste entier, rien n'est la réponse.
    expect(shape(group(items, false))).toBe('U[TMTMT]')
    // Tour interrompu au milieu des commandes (Arrêter) : de même.
    const stopped: TranscriptItem = {
      kind: 'notice',
      id: next++,
      level: 'info',
      message: { key: 'transcript.notice.cancelled' }
    } as never
    const interrupted = [
      user(),
      tool(),
      short(),
      tool(),
      short(),
      tool({ status: 'cancelled' }),
      stopped
    ]
    expect(shape(group(interrupted, false))).toBe('U[TMTMT]U')
    // Puis un autre tour : il a sa propre réponse.
    expect(shape(group([...interrupted, user(), say('Fini.')], false))).toBe('U[TMTMT]UUM')
  })

  it('revue, point 5 : texte vide, réflexion vide, caractère invisible ne coupent pas le groupe', () => {
    const blanks = [say('   '), think(''), say('\u200b'), think('\u2060')]
    for (const blank of blanks) {
      expect(shape(group([user(), tool(), blank, tool(), say('Fin.')]))).toBe(
        `U[T${letter(blank)}T]M`
      )
    }
  })

  it('règle 3 : texte long, liste, titre, code, question : dehors, et le groupe se ferme', () => {
    for (const text of [
      'a'.repeat(201),
      `${'a'.repeat(101)}.`,
      'Tous les tests passent. Je continue.',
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
    expect(shape(group(items, true))).toBe('U[TMT]MT[MTMT]')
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
