import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { WorkingIndicator } from './WorkingIndicator'

const user = (id: number): TranscriptItem => ({ kind: 'user', id, text: `message ${id}` })
const agent = (id: number): TranscriptItem => ({ kind: 'agent', id, text: `réponse ${id}` })
const elapsed = () => screen.getByTestId('working').querySelector('.working-time')?.textContent
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('chronomètre du tour (fiche 095)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 9, 20, 18, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('repart de zéro quand le message du nouveau tour arrive après le statut « occupé »', () => {
    const first = render(<WorkingIndicator conversationId="c-tours" items={[user(1)]} />)
    wait(67_000)
    expect(elapsed()).toBe('1 min 07')
    first.unmount()

    // 2e tour : l'indicateur apparaît avant le message de l'utilisateur, puis le message arrive.
    const before = [user(1), agent(2)]
    const second = render(<WorkingIndicator conversationId="c-tours" items={before} />)
    second.rerender(<WorkingIndicator conversationId="c-tours" items={[...before, user(3)]} />)
    wait(6_000)
    expect(elapsed()).toBe('6 s')
  })

  it('garde le début du tour en revenant sur la conversation', () => {
    const items = [user(1)]
    const first = render(<WorkingIndicator conversationId="c-retour" items={items} />)
    wait(10_000)
    first.unmount()
    render(<WorkingIndicator conversationId="c-retour" items={items} />)
    wait(1_000)
    expect(elapsed()).toBe('11 s')
  })
})

describe('chronomètre de l’étape (fiche 128)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 9, 23, 18, 0))
  })
  afterEach(() => vi.useRealTimers())

  const thought = (id: number): TranscriptItem => ({ kind: 'thought', id, text: 'je réfléchis' })
  const patch = (id: number): TranscriptItem => ({
    kind: 'tool',
    id,
    toolCallId: `t${id}`,
    title: 'patch',
    toolKind: 'edit',
    status: 'pending',
    content: [],
    locations: []
  })
  const time = () => screen.getByTestId('working').querySelector('.working-time')

  it('fiche 267 (D14) : la durée du tour, l’étape en cours en plus petit', () => {
    const ui = (items: TranscriptItem[]) => (
      <WorkingIndicator conversationId="c-etapes" items={items} />
    )
    const step = () => screen.queryByTestId('working-step')
    const first = [user(1), thought(2)]
    const view = render(ui(first))
    wait(10_000)
    // Première étape : c'est le tour entier, pas de doublon.
    expect(time()?.textContent).toBe('10 s')
    expect(step()).toBeNull()
    // Le patch est annoncé : nouvelle étape ; le tour continue de compter.
    view.rerender(ui([...first, patch(3)]))
    wait(5_000)
    expect(time()?.textContent).toBe('15 s')
    expect(step()?.textContent).toBe('étape 5 s')
    expect(step()?.getAttribute('title')).toBe('Étape en cours depuis 5 s')
    expect(screen.getByTestId('working').querySelector('.working-label')?.textContent).toBe(
      'Prépare une modification…'
    )
    expect(time()?.getAttribute('title')).toBe('Tour commencé il y a 15 s')
    wait(55_000)
    expect(time()?.textContent).toBe('1 min 10')
    expect(step()?.textContent).toBe('étape 1 min 00')
  })
})

describe('après la fin du tour, l’agent travaille encore (fiche 255)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 19, 20, 37, 0))
  })
  afterEach(() => vi.useRealTimers())

  const sent: TranscriptItem = { kind: 'user', id: 1, text: 'Lance un sous-agent', at: Date.now() }
  const card = (run: Record<string, unknown>): TranscriptItem => ({
    kind: 'tool',
    id: 2,
    toolCallId: 's',
    title: 'subagent',
    status: 'in_progress',
    content: [],
    locations: [],
    subagent: { task: 'Inventaire des endpoints REST' },
    subagentRun: { startedAt: 1, background: true, ...run }
  })
  const label = () => screen.getByTestId('working').querySelector('.working-label')?.textContent

  it('le sous-agent en cours, et le temps depuis l’envoi du message', () => {
    const items = [{ ...sent, at: Date.now() - 40_000 }, card({}), agent(3)]
    render(<WorkingIndicator conversationId="c-arriere-plan" items={items} background />)
    expect(label()).toMatch(/^Sous-agent\s:\sInventaire des endpoints REST…$/)
    expect(elapsed()).toBe('40 s')
    expect(screen.getByTestId('working').dataset.activity).toBe('tool')
  })

  it('sous-agent fini, réponse hors tour qui s’écrit : « Travaille après le tour… »', () => {
    const items = [sent, card({ endedAt: 2 }), agent(3), agent(4)]
    render(<WorkingIndicator conversationId="c-hors-tour" items={items} background />)
    expect(label()).toBe('Travaille après le tour…')
    expect(screen.getByTestId('working').dataset.activity).toBe('background')
  })
})

/** Remplaçants de `e2e/suites/base.mjs` (n° 5, 8, 9) : ce que l'indicateur dit et montre. */
describe('ce que dit l’indicateur (base)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 24, 9, 0))
  })
  afterEach(() => vi.useRealTimers())

  const working = () => screen.getByTestId('working')
  const label = () => working().querySelector('.working-label')?.textContent

  it('l’agent écrit : « Écrit… », le temps écoulé, la bobine qui tourne (base n° 5)', () => {
    render(<WorkingIndicator conversationId="c-ecrit" items={[user(1), agent(2)]} />)
    wait(3_000)
    expect(label()).toBe('Écrit…')
    expect(elapsed()).toBe('3 s')
    expect(working().getAttribute('data-activity')).toBe('writing')
    expect(screen.getByTestId('spool-mark').getAttribute('data-motion')).toBe('loop')
  })

  it('plus rien n’arrive depuis 8 s : « Réponse en cours », plus « Écrit… » (chasse 1.4, n° 13)', () => {
    const view = render(<WorkingIndicator conversationId="c-muet" items={[user(1), agent(2)]} />)
    wait(7_000)
    expect(label()).toBe('Écrit…')
    wait(1_000)
    expect(label()).toBe('Réponse en cours')
    expect(working().getAttribute('data-activity')).toBe('quiet')
    // La roue, pas la bobine d'accent de « Attend votre réponse » (revue UI).
    expect(working().querySelector('.working-icon.quiet')).toBeTruthy()
    expect(screen.queryByTestId('spool-mark')).toBeNull()
    wait(60_000)
    expect(label()).toBe('Rien reçu de l’agent depuis 1 min')
    // Une seule durée (revue UI v3) : pas « depuis 1 min · 1 min 08 ».
    expect(elapsed()).toBeUndefined()
    // Le texte reprend : « Écrit… » revient.
    const more = { ...agent(2), text: 'Encore du texte' } as TranscriptItem
    view.rerender(<WorkingIndicator conversationId="c-muet" items={[user(1), more]} />)
    expect(label()).toBe('Écrit…')
  })

  it('autorisation demandée : « Attend votre accord », bobine immobile (base n° 8, 9)', () => {
    const asking: TranscriptItem = {
      kind: 'tool',
      id: 2,
      toolCallId: 't2',
      title: 'Écrire hello.txt',
      toolKind: 'edit',
      status: 'pending',
      content: [],
      locations: [],
      permission: { requestId: 'r1', options: [], state: 'pending' }
    }
    render(<WorkingIndicator conversationId="c-accord" items={[user(1), asking]} />)
    expect(label()).toBe('Attend votre accord')
    expect(working().classList.contains('waiting')).toBe(true)
    expect(screen.getByTestId('spool-mark').getAttribute('data-motion')).toBe('none')
  })
})

/** Texte que lit un lecteur d'écran dans la région : sans ce qui est `aria-hidden`. */
function announced(el: Element): string {
  return [...el.childNodes]
    .map((node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
      if (node instanceof Element && node.getAttribute('aria-hidden') !== 'true')
        return announced(node)
      return ''
    })
    .join('')
}

describe('région annoncée de l’indicateur (fiche 304)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 9, 20, 18, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('caractérisation : région polie, chrono visible qui avance chaque seconde', () => {
    render(<WorkingIndicator conversationId="c-live" items={[user(1)]} />)
    // Revue de la fiche 321 : la région est le libellé d'activité, plus tout l'indicateur.
    const live = screen.getByRole('status')
    expect(live.getAttribute('aria-live')).toBe('polite')
    wait(3_000)
    expect(elapsed()).toBe('3 s')
    wait(1_000)
    expect(elapsed()).toBe('4 s')
  })

  it('le chrono n’est plus annoncé chaque seconde ; le verbe d’activité, si', () => {
    render(<WorkingIndicator conversationId="c-live-2" items={[user(1)]} />)
    const live = screen.getByTestId('working')
    const seen = new Set<string>()
    for (let i = 0; i < 4; i++) {
      seen.add(announced(live))
      wait(1_000)
    }
    expect(seen.size).toBe(1)
    expect([...seen][0]).not.toBe('')
    // Le temps reste à l'écran et dans l'infobulle.
    expect(elapsed()).toBe('4 s')
  })

  it('région annoncée : l’activité seule, sans les durées qui changent chaque seconde', () => {
    render(<WorkingIndicator conversationId="c-region" items={[user(1)]} />)
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.classList.contains('working-label')).toBe(true)
    const time = screen.getByTestId('working').querySelector('.working-time')
    expect(time).not.toBeNull()
    expect(region.contains(time)).toBe(false)
    expect(screen.getByTestId('working').getAttribute('role')).toBeNull()
  })
})
