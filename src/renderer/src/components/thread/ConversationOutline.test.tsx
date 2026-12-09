import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { ConversationOutline } from './ConversationOutline'

/** Trois messages de l'utilisateur, une réponse courte après chacun. */
const items: TranscriptItem[] = [1, 2, 3].map((id) => ({
  kind: 'user',
  id,
  text: `Question ${id}`
}))

/** Haut (px, dans la fenêtre) de chaque message rendu ; le fil commence à 0. */
let tops: Record<number, number>

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

/**
 * Fil factice qui défile : 600 px de haut, 2000 px de contenu, une colonne de 600 px dans 1000 px
 * (place pour le sommaire). Les messages sont placés par `tops`.
 */
function thread(scrollTop: number, dock?: string) {
  // Volet du fil : la zone de saisie qui flotte sur son bas y pose sa hauteur (chasse 1.3).
  const pane = document.createElement('section')
  if (dock) pane.style.setProperty('--thread-dock-height', dock)
  const scroller = document.createElement('div')
  const column = document.createElement('div')
  column.className = 'column'
  scroller.append(column)
  for (const { id } of items) {
    const node = document.createElement('div')
    node.dataset['testid'] = 'user-message'
    node.dataset['itemId'] = String(id)
    node.getBoundingClientRect = () => ({ top: tops[id] ?? 0 }) as DOMRect
    column.append(node)
  }
  const size = (el: HTMLElement, values: Record<string, number>) => {
    for (const [name, value] of Object.entries(values)) {
      Object.defineProperty(el, name, { configurable: true, value })
    }
  }
  size(scroller, { clientHeight: 600, clientWidth: 1000, scrollHeight: 2000, scrollTop })
  size(column, { clientWidth: 600 })
  scroller.getBoundingClientRect = () => ({ top: 0 }) as DOMRect
  pane.append(scroller)
  document.body.append(pane)
  return scroller
}

const currentBar = (container: HTMLElement) => {
  const bars = [...container.querySelectorAll('.outline-bar')]
  return bars.findIndex((bar) => bar.classList.contains('current'))
}

it('tout en bas du fil : le dernier message est le courant, même sous le premier tiers (fiche 277)', () => {
  // Fin de fil d'échanges courts : le haut du dernier message (450 px) reste sous le tiers (200 px).
  tops = { 1: -900, 2: 100, 3: 450 }
  const ref = { current: thread(1400) }
  const { container } = render(<ConversationOutline items={items} scroller={ref} />)
  expect(currentBar(container)).toBe(2)
})

it('plus haut dans le fil : le dernier message dont le haut a passé le premier tiers', () => {
  tops = { 1: -900, 2: 100, 3: 450 }
  const ref = { current: thread(1000) }
  const { container } = render(<ConversationOutline items={items} scroller={ref} />)
  expect(currentBar(container)).toBe(1)
})

it('saisie sur le bas du fil (chasse 1.3) : le premier tiers est celui de la partie visible', () => {
  // 600 px de fil dont 150 sous la saisie : tiers à 150 px, pas à 200 px. Le message 3 (à 180 px)
  // n'est pas encore lu ; sans saisie mesurée, il l'est (premier tiers à 200 px).
  tops = { 1: -900, 2: 100, 3: 180 }
  const under = render(
    <ConversationOutline items={items} scroller={{ current: thread(1000, '150px') }} />
  )
  expect(currentBar(under.container)).toBe(1)
  under.unmount()
  document.body.replaceChildren()
  const bare = render(<ConversationOutline items={items} scroller={{ current: thread(1000) }} />)
  expect(currentBar(bare.container)).toBe(2)
})

it('tour de table (fiche 285) : sa question marquée, jamais les demandes internes de l’app', async () => {
  const { roundtable } = await import('../roundtable/test-fixtures')
  const rt = roundtable()
  const withTour: TranscriptItem[] = [
    ...items,
    { kind: 'roundtable', id: 4, ...rt },
    {
      kind: 'user',
      id: 5,
      text: 'Roundtable: 3 participants answered…',
      from: { kind: 'roundtable', id: 'rt1', title: 'q', step: 'synthesis' }
    }
  ]
  tops = { 1: -900, 2: 100, 3: 450 }
  const ref = { current: thread(1000) }
  const { getAllByTestId } = render(<ConversationOutline items={withTour} scroller={ref} />)
  const entries = getAllByTestId('outline-item').map((b) => b.textContent)
  expect(entries).toEqual([
    'Question 1',
    'Question 2',
    'Question 3',
    'Tour de table · Quelle file de tâches ?'
  ])
})

it('clic sur un message rendu : le suivi du bas est lâché avant le défilement doux (chasse 1.3)', () => {
  tops = { 1: -900, 2: 100, 3: 450 }
  const scroller = thread(1400)
  const calls: string[] = []
  const target = scroller.querySelector<HTMLElement>('[data-item-id="1"]')
  if (!target) throw new Error('message absent')
  target.scrollIntoView = ((options: ScrollIntoViewOptions) =>
    calls.push(`scroll ${options.block} ${options.behavior}`)) as typeof target.scrollIntoView
  const { getAllByTestId } = render(
    <ConversationOutline
      items={items}
      scroller={{ current: scroller }}
      onLeave={() => calls.push('leave')}
      onGo={(id) => calls.push(`go ${id}`)}
    />
  )
  fireEvent.click(getAllByTestId('outline-item')[0] as HTMLElement)
  expect(calls).toEqual(['leave', 'scroll start smooth'])
})

it('clic sur un message pas encore rendu : le fil le rend (onGo), qui lâche lui-même le bas', () => {
  tops = { 1: -900, 2: 100, 3: 450 }
  const scroller = thread(1400)
  scroller.querySelector('[data-item-id="1"]')?.remove()
  const calls: string[] = []
  const { getAllByTestId } = render(
    <ConversationOutline
      items={items}
      scroller={{ current: scroller }}
      onLeave={() => calls.push('leave')}
      onGo={(id) => calls.push(`go ${id}`)}
    />
  )
  fireEvent.click(getAllByTestId('outline-item')[0] as HTMLElement)
  expect(calls).toEqual(['go 1'])
})

it('défilement : relevé une fois par image, dans l’image même (fiche 347)', () => {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
  tops = { 1: -900, 2: -300, 3: 400 }
  const scroller = thread(1000)
  const { container } = render(
    <ConversationOutline items={items} scroller={{ current: scroller }} />
  )
  expect(currentBar(container)).toBe(1)
  const scan = vi.spyOn(scroller, 'querySelectorAll')
  // Trois défilements dans la même image : le troisième message passe le premier tiers.
  tops = { 1: -1300, 2: -700, 3: 100 }
  for (let i = 0; i < 3; i++) fireEvent.scroll(scroller)
  expect(scan).not.toHaveBeenCalled()
  expect(frames).toHaveLength(1)
  act(() => frames.shift()?.(0))
  expect(scan).toHaveBeenCalledTimes(1)
  expect(currentBar(container)).toBe(2)
  // Image suivante : un nouveau défilement est relevé de nouveau.
  fireEvent.scroll(scroller)
  expect(frames).toHaveLength(1)
})

it('tout en bas : le dernier message, trouvé depuis la fin, sans parcourir tout le fil (fiche 347)', () => {
  tops = { 1: -1300, 2: -700, 3: 100 }
  const scroller = thread(1400)
  // Une demande à des rôles, dans une carte, après le dernier message : c'est elle, la dernière.
  const card = document.createElement('div')
  const request = document.createElement('div')
  request.dataset['testid'] = 'role-request'
  request.dataset['itemId'] = '4'
  card.append(request, document.createElement('p'))
  scroller.querySelector('.column')?.append(card, document.createElement('div'))
  const scan = vi.spyOn(scroller, 'querySelectorAll')
  const withRequest: TranscriptItem[] = [
    ...items,
    { kind: 'role-request', id: 4, text: 'Relis', roles: [] } as unknown as TranscriptItem
  ]
  const { container } = render(
    <ConversationOutline items={withRequest} scroller={{ current: scroller }} />
  )
  expect(scan).not.toHaveBeenCalled()
  expect(currentBar(container)).toBe(3)
})

it('tout en bas : la recherche s’arrête au dernier enfant qui contient un message (fiche 347)', () => {
  tops = { 1: -1300, 2: -700, 3: 100 }
  const scroller = thread(1400)
  const children = [...(scroller.querySelector('.column')?.children ?? [])]
  const earlier = children.slice(0, -1).map((child) => vi.spyOn(child, 'querySelectorAll'))
  const { container } = render(
    <ConversationOutline items={items} scroller={{ current: scroller }} />
  )
  expect(currentBar(container)).toBe(2)
  for (const spy of earlier) expect(spy).not.toHaveBeenCalled()
})

it('tout en bas sans aucun message rendu : le premier du fil, sans relevé complet (fiche 347)', () => {
  tops = {}
  const scroller = thread(1400)
  for (const node of [...scroller.querySelectorAll('[data-testid=user-message]')]) node.remove()
  scroller.querySelector('.column')?.append(document.createElement('div'))
  const scan = vi.spyOn(scroller, 'querySelectorAll')
  const { container } = render(
    <ConversationOutline items={items} scroller={{ current: scroller }} />
  )
  expect(scan).not.toHaveBeenCalled()
  expect(currentBar(container)).toBe(0)
})
