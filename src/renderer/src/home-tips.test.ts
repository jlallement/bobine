/**
 * Astuce du jour de l'accueil (fiche 306) : tirage pur. Une par jour, la même toute la journée ;
 * seulement des fonctions jamais utilisées quand la liste des conversations le dit ; rien de
 * proposé qui n'existe pas ici (espace Discussion, fenêtre rapide désactivée ou refusée).
 */
import { describe, expect, it } from 'vitest'
import type { ConversationSummary } from '@shared/agent'
import { HELP_TOPICS } from '@shared/help-topics'
import { SHORTCUTS } from '@shared/shortcuts'
import {
  dayNumber,
  HOME_TIP_IDS,
  homeTipCandidates,
  homeTipOfDay,
  type HomeTipContext
} from './home-tips'

const conv = (extra: Partial<ConversationSummary> = {}): ConversationSummary =>
  ({
    id: 'c',
    title: 'T',
    profileId: 'mock',
    profileLabel: 'Factice',
    workspace: '/p',
    updatedAt: '2026-11-29T10:00:00.000Z',
    status: 'ready',
    draft: false,
    ...extra
  }) as ConversationSummary

const ctx = (extra: Partial<HomeTipContext> = {}): HomeTipContext => ({
  space: 'code',
  conversations: [],
  quickShortcut: 'alt-cmd-b',
  quickStatus: { shortcut: 'alt-cmd-b', refused: false },
  ...extra
})

describe('catalogue', () => {
  it('espace Code, rien utilisé : les sept astuces, dans l’ordre du catalogue', () => {
    expect(homeTipCandidates(ctx()).map((t) => t.id)).toEqual([...HOME_TIP_IDS])
  })

  it('chaque « Voir comment » vise un sujet d’aide connu ; chaque touche est celle du menu', () => {
    for (const tip of homeTipCandidates(ctx())) {
      if (tip.action.kind === 'help' && tip.action.topic) {
        expect(Object.hasOwn(HELP_TOPICS, tip.action.topic)).toBe(true)
      }
      expect(tip.label === 'try').toBe(tip.action.kind !== 'help' || tip.action.topic === null)
    }
    const keys = Object.fromEntries(homeTipCandidates(ctx()).map((t) => [t.id, t.keys]))
    expect(keys['help']).toBe(SHORTCUTS.find((s) => s.command === 'help')?.keys)
    expect(keys['review']).toBe(SHORTCUTS.find((s) => s.command === 'show-changes')?.keys)
    expect(keys['quick']).toBe('⌥⌘B')
  })

  it('espace Discussion : ni tour de table, ni relecture, ni navigateur', () => {
    expect(homeTipCandidates(ctx({ space: 'discussion' })).map((t) => t.id)).toEqual([
      'restart',
      'quick',
      'help'
    ])
  })

  it('fenêtre rapide désactivée, refusée par le système, ou réglage inconnu : pas son astuce', () => {
    const ids = (extra: Partial<HomeTipContext>) => homeTipCandidates(ctx(extra)).map((t) => t.id)
    expect(
      ids({ quickShortcut: 'off', quickStatus: { shortcut: 'off', refused: false } })
    ).not.toContain('quick')
    expect(ids({ quickStatus: { shortcut: 'alt-cmd-b', refused: true } })).not.toContain('quick')
    expect(ids({ quickShortcut: undefined, quickStatus: undefined })).not.toContain('quick')
    // Le statut du main fait foi sur le réglage (raccourci changé, pas encore relu) : ⌥Espace.
    const alt = homeTipCandidates(
      ctx({ quickShortcut: 'alt-cmd-b', quickStatus: { shortcut: 'alt-space', refused: false } })
    ).find((t) => t.id === 'quick')
    expect(alt?.keys).not.toBe('⌥⌘B')
    expect(alt?.keys).toBeTruthy()
  })

  it('fonction déjà utilisée (tour de table, relecture, branche) : son astuce ne paraît plus', () => {
    const ids = (list: ConversationSummary[]) =>
      homeTipCandidates(ctx({ conversations: list })).map((t) => t.id)
    expect(ids([conv({ roundtable: { id: 'r', active: false } })])).not.toContain('roundtable')
    expect(ids([conv({ reviewOf: { id: 'x', title: 'X' } })])).not.toContain('review')
    expect(ids([conv({ branchedFrom: { id: 'x', title: 'X' } })])).not.toContain('restart')
    // Une conversation ordinaire, une fille, une tâche planifiée : rien d'utilisé.
    expect(
      ids([
        conv(),
        conv({ startedFrom: { id: 'm', title: 'M' } }),
        conv({ scheduled: { taskId: 't', name: 'n' } })
      ])
    ).toEqual([...HOME_TIP_IDS])
  })

  it('tout utilisé et rien de réglé : aucune astuce (pas de ligne vide)', () => {
    const used = [
      conv({ roundtable: { id: 'r', active: false } }),
      conv({ reviewOf: { id: 'x', title: 'X' } }),
      conv({ branchedFrom: { id: 'x', title: 'X' } })
    ]
    // Discussion : il resterait la fenêtre rapide et l'aide ; sans raccourci d'aide connu, rien.
    const candidates = homeTipCandidates(
      ctx({
        space: 'discussion',
        conversations: used,
        quickShortcut: 'off',
        quickStatus: undefined
      })
    )
    expect(candidates.map((t) => t.id)).toEqual(['help'])
    expect(
      homeTipOfDay(
        ctx({
          space: 'discussion',
          conversations: used,
          quickShortcut: 'off',
          quickStatus: undefined
        }),
        '2026-11-29'
      )?.id
    ).toBe('help')
  })
})

describe('une par jour', () => {
  it('numéro du jour : stable, croissant, insensible au fuseau ; jour illisible → 0', () => {
    expect(dayNumber('1970-01-01')).toBe(0)
    expect(dayNumber('1970-01-02')).toBe(1)
    expect(dayNumber('2026-11-30') - dayNumber('2026-11-29')).toBe(1)
    // Passage d'année, année bissextile.
    expect(dayNumber('2027-01-01') - dayNumber('2026-12-31')).toBe(1)
    expect(dayNumber('2028-03-01') - dayNumber('2028-02-28')).toBe(2)
    expect(dayNumber('')).toBe(0)
    expect(dayNumber('pas-une-date')).toBe(0)
  })

  it('la même toute la journée, une autre le lendemain, toutes en sept jours', () => {
    const a = homeTipOfDay(ctx(), '2026-11-29')
    expect(homeTipOfDay(ctx(), '2026-11-29')).toEqual(a)
    const week = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(Date.UTC(2026, 10, 29 + i)).toISOString().slice(0, 10)
      return homeTipOfDay(ctx(), day)?.id
    })
    expect(new Set(week).size).toBe(7)
    expect(week[1]).not.toBe(week[0])
  })

  it('une seule possible : tous les jours la même', () => {
    const one = ctx({
      space: 'discussion',
      quickShortcut: 'off',
      quickStatus: undefined,
      conversations: [conv({ branchedFrom: { id: 'x', title: 'X' } })]
    })
    for (const day of ['2026-01-01', '2026-06-15', '2030-12-31']) {
      expect(homeTipOfDay(one, day)?.id).toBe('help')
    }
  })

  it('jour illisible : une astuce quand même, jamais d’erreur', () => {
    expect(homeTipOfDay(ctx(), '')).toBeDefined()
  })
})
