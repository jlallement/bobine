import { resources } from '@shared/i18n'
/**
 * Accueil (fiche 306) : astuce du jour et « Pendant votre absence ». Apparition, disparition,
 * « Essayer » qui fait la chose, liens qui ouvrent la bonne conversation, accessibilité (une note,
 * des boutons, rien qui prend le focus ni ne s'annonce d'office).
 */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { t } from 'i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentSettingsView, ConversationSummary } from '@shared/agent'
import type { AttentionDetails, AttentionState } from '@shared/attention'
import { DEFAULT_PREFERENCES } from '@shared/preferences'
import { setKeyNotation } from '@shared/shortcuts'
import type { HomeTip } from '../../home-tips'
import { AwayLine, awayGroups } from './AwayLine'
import { HomeTipLine } from './HomeTip'
import { useHomeExtras } from './useHomeExtras'

const api = window.api as unknown as Record<string, unknown>
afterEach(() => {
  delete api.help
  delete api.quick
  setKeyNotation(true)
  vi.useRealTimers()
})

const conv = (id: string, extra: Partial<ConversationSummary> = {}): ConversationSummary =>
  ({
    id,
    title: `Titre ${id}`,
    profileId: 'mock',
    profileLabel: 'Factice',
    workspace: '/p',
    updatedAt: '2026-11-29T10:00:00.000Z',
    status: 'ready',
    draft: false,
    ...extra
  }) as ConversationSummary

describe('astuce du jour : la ligne', () => {
  const tip = (extra: Partial<HomeTip>): HomeTip =>
    ({
      id: 'help',
      keys: '⌘?',
      action: { kind: 'help', topic: null },
      label: 'try',
      ...extra
    }) as HomeTip

  it('« Astuce · texte · Essayer » : la touche en <kbd>, une note nommée, rien de focalisé', () => {
    api.help = { open: vi.fn() }
    render(<HomeTipLine tip={tip({})} fill={vi.fn()} />)
    const line = screen.getByTestId('home-tip')
    expect(line.getAttribute('role')).toBe('note')
    expect(line.getAttribute('aria-label')).toBe(t('homeTip.label'))
    // Jamais une zone vivante : elle ne s'annonce pas d'office.
    expect(line.getAttribute('aria-live')).toBeNull()
    expect(line.querySelector('kbd')?.textContent).toBe('⌘?')
    expect(screen.getByTestId('home-tip-action').textContent).toBe(t('homeTip.try'))
    expect(document.activeElement).toBe(document.body)
    // Chaque « · » est dans un groupe insécable avec l'étiquette ou l'action : jamais seul en bout
    // de ligne quand le texte passe à la ligne (chasse 1.4, n° 20).
    const seps = [...line.querySelectorAll('.home-tip-sep')]
    expect(seps).toHaveLength(2)
    for (const sep of seps) expect(sep.closest('.home-tip-head, .home-tip-tail')).not.toBeNull()
    expect(line.querySelector('.home-tip-tail [data-testid=home-tip-action]')).not.toBeNull()
  })

  it('« Essayer » de l’aide : ouvre le guide à son accueil', () => {
    const open = vi.fn(async () => undefined)
    api.help = { open }
    render(<HomeTipLine tip={tip({})} fill={vi.fn()} />)
    fireEvent.click(screen.getByTestId('home-tip-action'))
    expect(open).toHaveBeenCalledWith(null)
  })

  it('« Voir comment » d’une fonction qui demande une conversation : la bonne page du guide', () => {
    const open = vi.fn(async () => undefined)
    api.help = { open }
    render(
      <HomeTipLine
        tip={tip({
          id: 'restart',
          keys: undefined,
          action: { kind: 'help', topic: 'restart' },
          label: 'learn'
        })}
        fill={vi.fn()}
      />
    )
    expect(screen.getByTestId('home-tip-action').textContent).toBe(t('homeTip.learn'))
    expect(screen.getByTestId('home-tip').querySelector('kbd')).toBeNull()
    fireEvent.click(screen.getByTestId('home-tip-action'))
    expect(open).toHaveBeenCalledWith('restart')
  })

  it('« Essayer » du tour de table : `/roundtable ` dans la saisie, rien d’envoyé', () => {
    const fill = vi.fn()
    render(
      <HomeTipLine
        tip={tip({ id: 'roundtable', keys: undefined, action: { kind: 'roundtable' } })}
        fill={fill}
      />
    )
    expect(screen.getByTestId('home-tip').querySelector('kbd')?.textContent).toBe('/roundtable')
    fireEvent.click(screen.getByTestId('home-tip-action'))
    expect(fill).toHaveBeenCalledWith('/roundtable ')
  })

  it('« Essayer » de la fenêtre rapide : l’ouvre ; un refus du main ne casse rien', async () => {
    const show = vi.fn(async () => {
      throw new Error('indisponible')
    })
    api.quick = { show }
    render(
      <HomeTipLine
        tip={tip({ id: 'quick', keys: '⌥⌘B', action: { kind: 'quick' } })}
        fill={vi.fn()}
      />
    )
    fireEvent.click(screen.getByTestId('home-tip-action'))
    fireEvent.click(screen.getByTestId('home-tip-action'))
    await act(async () => {})
    expect(show).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('home-tip')).toBeTruthy()
  })

  it('hors macOS : la touche dans la notation de la plateforme (Ctrl+Alt+B)', () => {
    setKeyNotation(false)
    const settings = {
      preferences: { ...DEFAULT_PREFERENCES, tipsEnabled: true },
      quickEntry: { shortcut: 'alt-cmd-b', refused: false }
    } as unknown as AgentSettingsView
    vi.useFakeTimers({ toFake: ['Date'] })
    // Un jour où l'astuce tirée est celle de la fenêtre rapide (rotation sur sept, ordre fixe).
    let quick: HomeTip | undefined
    for (let i = 0; i < 7 && !quick; i++) {
      vi.setSystemTime(new Date(2026, 10, 29 + i, 12))
      const { result } = renderHook(() =>
        useHomeExtras({
          list: [],
          attention: {},
          activeId: null,
          settings,
          select: vi.fn(),
          space: 'code',
          fill: vi.fn(),
          firstConversation: false
        })
      )
      render(<>{result.current.tip}</>)
      if (screen.queryByTestId('home-tip')?.dataset.tip === 'quick') {
        quick = { id: 'quick' } as HomeTip
        expect(screen.getByTestId('home-tip').querySelector('kbd')?.textContent).not.toContain('⌘')
      }
      document.body.innerHTML = ''
    }
    expect(quick).toBeDefined()
  })
})

describe('astuce du jour : quand elle paraît', () => {
  const settings = (tipsEnabled: boolean) =>
    ({
      preferences: { ...DEFAULT_PREFERENCES, tipsEnabled },
      quickEntry: { shortcut: 'alt-cmd-b', refused: false }
    }) as unknown as AgentSettingsView
  const extras = (over: Partial<Parameters<typeof useHomeExtras>[0]> = {}) =>
    renderHook(() =>
      useHomeExtras({
        list: [],
        attention: {},
        activeId: null,
        settings: settings(true),
        select: vi.fn(),
        space: 'code',
        fill: vi.fn(),
        firstConversation: false,
        ...over
      })
    ).result.current

  it('réglage « Astuces de Bobine » allumé : une astuce', () => {
    expect(extras().tip).not.toBeNull()
  })
  it('réglage coupé, réglages pas encore lus, ou juste après l’accueil du premier lancement : rien', () => {
    expect(extras({ settings: settings(false) }).tip).toBeNull()
    expect(extras({ settings: null }).tip).toBeNull()
    expect(extras({ firstConversation: true }).tip).toBeNull()
  })
})

describe('« Pendant votre absence »', () => {
  const list = [
    conv('a', { updatedAt: '2026-11-29T09:00:00.000Z' }),
    conv('b', { updatedAt: '2026-11-29T08:00:00.000Z' }),
    conv('c'),
    conv('d'),
    conv('e')
  ]

  it('rien n’attend : aucune ligne', () => {
    expect(awayGroups(list, {}, null, 'code')).toEqual([])
    const { container } = render(<AwayLine groups={[]} onOpen={vi.fn()} />)
    expect(container.innerHTML).toBe('')
  })

  it('groupé par attente, ce qui bloque d’abord ; le lien ouvre la plus ancienne', () => {
    const attention: AttentionState = { a: 'done', b: 'done', c: 'request', d: 'error' }
    const groups = awayGroups(list, attention, null, 'code')
    expect(groups.map((g) => [g.kind, g.count, g.first.id])).toEqual([
      ['request', 1, 'c'],
      ['error', 1, 'd'],
      ['done', 2, 'b']
    ])
    const onOpen = vi.fn()
    render(<AwayLine groups={groups} onOpen={onOpen} />)
    const links = screen.getAllByTestId('home-away-link')
    expect(links.map((l) => l.textContent)).toEqual([
      t('homeAway.request', { count: 1 }),
      t('homeAway.error', { count: 1 }),
      t('homeAway.done', { count: 2 })
    ])
    expect(links.every((l) => l.tagName === 'BUTTON')).toBe(true)
    expect(screen.getByTestId('home-away').getAttribute('aria-live')).toBeNull()
    fireEvent.click(links[2] as HTMLElement)
    expect(onOpen).toHaveBeenCalledWith('b')
    // Clavier : un bouton, donc Entrée et Espace l'activent ; rien ne prend le focus tout seul.
    expect(document.activeElement).toBe(document.body)
  })

  it('ni la conversation ouverte, ni brouillon, ni archive, ni participant, ni autre espace', () => {
    const others = [
      conv('open'),
      conv('draft', { draft: true }),
      conv('archived', { archived: true }),
      conv('seat', { roundtable: { id: 'r', active: true } }),
      conv('doc', { space: 'discussion' })
    ]
    const attention: AttentionState = {
      open: 'done',
      draft: 'done',
      archived: 'done',
      seat: 'done',
      doc: 'done'
    }
    expect(awayGroups(others, attention, 'open', 'code')).toEqual([])
    // Dans l'espace Discussion, seule la discussion compte.
    expect(awayGroups(others, attention, 'open', 'discussion').map((g) => g.first.id)).toEqual([
      'doc'
    ])
  })

  it('la ligne suit les attentes : une réponse lue s’en va', () => {
    const { result, rerender } = renderHook(
      ({ attention }: { attention: AttentionState }) =>
        useHomeExtras({
          list,
          attention,
          activeId: null,
          settings: null,
          select: vi.fn(),
          space: 'code',
          fill: vi.fn(),
          firstConversation: false
        }),
      { initialProps: { attention: { a: 'done' } as AttentionState } }
    )
    const { unmount } = render(<>{result.current.away}</>)
    expect(screen.getByTestId('home-away')).toBeTruthy()
    unmount()
    rerender({ attention: {} })
    render(<>{result.current.away}</>)
    expect(screen.queryByTestId('home-away')).toBeNull()
  })

  it('bug : le lien ouvre celle qui attend depuis le plus longtemps, pas la moins récemment modifiée', () => {
    // a modifiée avant b, mais b attend depuis plus longtemps (début de l'attente, `since`).
    const attention: AttentionState = { a: 'request', b: 'request', c: 'done', d: 'done' }
    const details: AttentionDetails = {
      a: { reason: 'question', since: Date.parse('2026-11-29T09:30:00.000Z') },
      b: { reason: 'permission', since: Date.parse('2026-11-29T09:10:00.000Z') },
      c: { reason: 'done', since: Date.parse('2026-11-29T11:00:00.000Z') },
      d: { reason: 'done', since: Date.parse('2026-11-29T10:30:00.000Z') }
    }
    const list2 = [
      conv('a', { updatedAt: '2026-11-29T07:00:00.000Z' }),
      conv('b', { updatedAt: '2026-11-29T12:00:00.000Z' }),
      conv('c', { updatedAt: '2026-11-29T06:00:00.000Z' }),
      conv('d', { updatedAt: '2026-11-29T12:00:00.000Z' })
    ]
    expect(
      awayGroups(list2, attention, null, 'code', details).map((g) => [g.kind, g.count, g.first.id])
    ).toEqual([
      ['request', 2, 'b'],
      ['done', 2, 'd']
    ])
  })

  it('détail absent ou d’une autre attente (l’état a bougé) : l’heure de modification, comme avant', () => {
    const attention: AttentionState = { a: 'done', b: 'done' }
    // b : détail d'une demande alors que l'attente est « réponse à lire » → ignoré.
    const details: AttentionDetails = { b: { reason: 'question', since: 0 } }
    expect(awayGroups(list, attention, null, 'code', details)[0]?.first.id).toBe('b')
    expect(awayGroups(list, attention, null, 'code', {})[0]?.first.id).toBe('b')
    expect(awayGroups(list, attention, null, 'code')[0]?.first.id).toBe('b')
    // a attend depuis plus longtemps (détail connu) : a passe devant b.
    const older: AttentionDetails = { a: { reason: 'done', since: 0 } }
    expect(awayGroups(list, attention, null, 'code', older)[0]?.first.id).toBe('a')
  })

  it('le crochet transmet le début des attentes', () => {
    const attention: AttentionState = { a: 'done', b: 'done' }
    const attentionDetails: AttentionDetails = {
      a: { reason: 'done', since: 1 },
      b: { reason: 'done', since: 2 }
    }
    const select = vi.fn()
    const { result } = renderHook(() =>
      useHomeExtras({
        list,
        attention,
        attentionDetails,
        activeId: null,
        settings: null,
        select,
        space: 'code',
        fill: vi.fn(),
        firstConversation: false
      })
    )
    render(<>{result.current.away}</>)
    fireEvent.click(screen.getByTestId('home-away-link'))
    expect(select).toHaveBeenCalledWith('a')
  })
})

describe('astuce du jour : une seule ponctuation avant « · Essayer » (revue UI, chasse 1.4)', () => {
  it('aucun texte d’astuce ne finit par un point', () => {
    for (const language of ['fr', 'en'] as const) {
      const tips = resources[language].translation.homeTip as Record<string, unknown>
      for (const [id, tip] of Object.entries(tips)) {
        if (typeof tip !== 'object' || tip === null || !('text' in tip)) continue
        expect([language, id, String(tip.text).endsWith('.')]).toEqual([language, id, false])
      }
    }
  })
})
