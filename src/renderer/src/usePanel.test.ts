import { act, fireEvent, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MarkdownDocument } from '@shared/file-links'
import type { PanelTab } from '@shared/panel'
import type { TranscriptItem } from '@shared/transcript'
import { forgetFilesState } from './files-state'
import { usePanel } from './usePanel'

interface Props {
  conversationId: string | null
  request: { tab: PanelTab; seq: number } | null
  items: readonly TranscriptItem[]
  hasChanges: boolean
  autoOpen?: { eligible: boolean; sidebarOpen: boolean }
}

const NO_ITEMS: readonly TranscriptItem[] = []
const initialProps: Props = {
  conversationId: 'c1',
  request: null,
  items: NO_ITEMS,
  hasChanges: false
}

function setup(props: Partial<Props> = {}) {
  const hook = renderHook((p: Props) => usePanel(p), {
    initialProps: { ...initialProps, ...props }
  })
  const run = (action: () => void) => act(action)
  return { ...hook, run }
}

const saved = () => JSON.parse(localStorage.getItem('bobine.panel') ?? 'null') as unknown
/** État enregistré, sans l'ordre des onglets (fiche 319, essayé à part). */
const savedState = () => {
  const { order: _order, ...rest } = saved() as Record<string, unknown>
  return rest
}
const savedClosed = () =>
  JSON.parse(localStorage.getItem('bobine.panel.closedTabs') ?? '{}') as unknown

const doc = (title: string) => ({ title }) as unknown as MarkdownDocument

beforeEach(() => localStorage.clear())

describe('panneau de droite : état mémorisé (fiche 029)', () => {
  it('par défaut : fermé, sur « Session », 320 px ; ouverture et onglet mémorisés', () => {
    const { result, run } = setup()
    expect(result.current).toMatchObject({ open: false, tab: 'session', width: 320 })
    run(() => result.current.update({ open: true, tab: 'browser' }))
    // Fiche 226 : la largeur n'est pas enregistrée tant qu'on n'a pas tiré le bord.
    expect(savedState()).toEqual({ open: true, tab: 'browser', conversation: 'c1' })
  })

  it('relu au lancement, sans l’aperçu d’un document et pas plus étroit que le minimum', () => {
    localStorage.setItem(
      'bobine.panel',
      JSON.stringify({ open: true, tab: 'document', customWidth: 10 })
    )
    const { result } = setup()
    expect(result.current).toMatchObject({ open: true, tab: 'session', width: 280 })
  })
})

describe('largeur du panneau (fiche 226)', () => {
  it('tirée à la main : retenue, et relue au lancement suivant', () => {
    const { result, run, unmount } = setup()
    run(() => result.current.resize(412))
    expect(result.current.width).toBe(412)
    expect(savedState()).toEqual({
      open: false,
      tab: 'session',
      customWidth: 412,
      conversation: 'c1'
    })
    // Un autre changement du panneau garde la largeur tirée.
    run(() => result.current.update({ open: true, tab: 'terminal' }))
    expect(savedState()).toEqual({
      open: true,
      tab: 'terminal',
      customWidth: 412,
      conversation: 'c1'
    })
    unmount()
    expect(setup().result.current.width).toBe(412)
  })

  it('jamais plus étroite que le minimum', () => {
    const { result, run } = setup()
    run(() => result.current.resize(100))
    expect(result.current.width).toBe(280)
  })

  it('double-clic sur le bord : retour au défaut, plus rien d’enregistré', () => {
    localStorage.setItem('bobine.panel', JSON.stringify({ open: true, customWidth: 450 }))
    const { result, run } = setup()
    expect(result.current.width).toBe(450)
    run(() => result.current.resetWidth())
    expect(result.current.width).toBe(320)
    expect(savedState()).toEqual({ open: true, tab: 'session', conversation: 'c1' })
  })

  it('reprise : l’ancien défaut enregistré d’office (380) vaut « jamais réglée »', () => {
    localStorage.setItem('bobine.panel', JSON.stringify({ open: true, tab: 'session', width: 380 }))
    const { result, run } = setup()
    expect(result.current.width).toBe(320)
    // Le prochain enregistrement oublie l'ancienne largeur.
    run(() => result.current.update({ tab: 'terminal' }))
    expect(savedState()).toEqual({ open: true, tab: 'terminal', conversation: 'c1' })
  })

  it('reprise : une autre ancienne largeur est gardée, enregistrée comme réglée', () => {
    localStorage.setItem('bobine.panel', JSON.stringify({ open: true, tab: 'session', width: 420 }))
    const { result, run } = setup()
    expect(result.current.width).toBe(420)
    run(() => result.current.update({ tab: 'terminal' }))
    expect(savedState()).toEqual({
      open: true,
      tab: 'terminal',
      customWidth: 420,
      conversation: 'c1'
    })
  })
})

describe('demande de l’agent (fiche 029)', () => {
  it('ouvre l’onglet demandé, une fois par demande', () => {
    const { result, rerender, run } = setup()
    rerender({ ...initialProps, request: { tab: 'browser', seq: 1 } })
    expect(result.current).toMatchObject({ open: true, tab: 'browser' })
    run(() => result.current.update({ open: false }))
    rerender({ ...initialProps, request: { tab: 'browser', seq: 1 } })
    expect(result.current.open).toBe(false)
    rerender({ ...initialProps, request: { tab: 'browser', seq: 2 } })
    expect(result.current.open).toBe(true)
  })
})

describe('panneau agrandi (fiche 082)', () => {
  it('réduit en fermant le panneau', () => {
    const { result, run } = setup()
    run(() => {
      result.current.update({ open: true })
      result.current.setMaximized(true)
    })
    expect(result.current.maximized).toBe(true)
    run(() => result.current.update({ open: false }))
    expect(result.current.maximized).toBe(false)
    // Rouvert : il n'est plus agrandi.
    run(() => result.current.update({ open: true }))
    expect(result.current.maximized).toBe(false)
  })

  it('réduit en changeant de conversation', () => {
    const { result, rerender, run } = setup()
    run(() => {
      result.current.update({ open: true })
      result.current.setMaximized(true)
    })
    rerender({ ...initialProps, conversationId: 'c2' })
    expect(result.current.maximized).toBe(false)
  })
})

describe('onglets ouverts et fermés (fiche 082)', () => {
  it('un onglet affiché garde sa place dans la conversation', () => {
    const { result, run } = setup()
    run(() => result.current.update({ open: true, tab: 'browser' }))
    run(() => result.current.update({ tab: 'tasks' }))
    expect(result.current.tabs).toEqual(['session', 'browser', 'tasks'])
  })

  it('✕ : l’onglet disparaît, le voisin s’affiche, et c’est mémorisé', () => {
    const { result, run } = setup()
    run(() => result.current.update({ open: true, tab: 'browser' }))
    run(() => result.current.update({ tab: 'terminal' }))
    run(() => result.current.closeTab('terminal'))
    expect(result.current).toMatchObject({ open: true, tab: 'browser' })
    expect(result.current.tabs).toEqual(['session', 'browser'])
    expect(savedClosed()).toEqual({ c1: ['terminal'] })
  })

  it('le dernier onglet fermé ferme le panneau ; rouvert, il n’est plus caché', () => {
    const { result, run } = setup()
    run(() => result.current.update({ open: true, tab: 'session' }))
    run(() => result.current.closeTab('session'))
    expect(result.current.open).toBe(false)
    run(() => result.current.update({ open: true, tab: 'session' }))
    expect(savedClosed()).toEqual({})
  })

  it('les onglets fermés sont ceux de la conversation active', () => {
    const { result, rerender, run } = setup()
    run(() => result.current.update({ open: true, tab: 'browser' }))
    run(() => result.current.update({ tab: 'tasks' }))
    run(() => result.current.closeTab('browser'))
    rerender({ ...initialProps, conversationId: 'c2' })
    run(() => result.current.update({ tab: 'browser' }))
    run(() => result.current.update({ tab: 'tasks' }))
    expect(result.current.tabs).toEqual(['session', 'browser', 'tasks'])
    rerender({ ...initialProps, conversationId: 'c1' })
    expect(result.current.tabs).toEqual(['session', 'tasks'])
  })
})

describe('terminal (⌃`, fiche 034)', () => {
  it('⌃` ouvre le terminal avec le clavier, puis le referme', () => {
    const { result, run } = setup()
    fireEvent.keyDown(window, { code: 'Backquote', ctrlKey: true })
    expect(result.current).toMatchObject({ open: true, tab: 'terminal', focusTab: 'terminal' })
    run(() => result.current.tabFocused())
    expect(result.current.focusTab).toBeNull()
    run(() => result.current.toggleTerminal())
    expect(result.current.open).toBe(false)
  })

  it('onglet Terminal ou Navigateur choisi : il prend le clavier ; un autre, non (seconde chasse rc.4)', () => {
    const { result, run } = setup()
    run(() => result.current.select('terminal'))
    expect(result.current).toMatchObject({ tab: 'terminal', focusTab: 'terminal' })
    run(() => result.current.select('browser'))
    expect(result.current).toMatchObject({ tab: 'browser', focusTab: 'browser' })
    run(() => result.current.select('session'))
    expect(result.current).toMatchObject({ tab: 'session', focusTab: null })
  })

  it('⌘` ou ⌥⌃` ne sont pas le raccourci', () => {
    const { result } = setup()
    fireEvent.keyDown(window, { code: 'Backquote', ctrlKey: true, metaKey: true })
    fireEvent.keyDown(window, { code: 'Backquote', ctrlKey: true, altKey: true })
    expect(result.current.open).toBe(false)
  })
})

describe('modifications (fiche 021) et aperçu (fiche 052)', () => {
  it('« Modifications » sur une vue : l’onglet s’ouvre, chaque demande est nouvelle', () => {
    const { result, run } = setup({ hasChanges: true })
    run(() => result.current.openChanges('git'))
    expect(result.current.changesOpen).toBe(true)
    expect(result.current.changesRequest).toEqual({ view: 'git', seq: 1 })
    run(() => result.current.openChanges('git'))
    expect(result.current.changesRequest).toEqual({ view: 'git', seq: 2 })
  })

  it('document en aperçu : onglet ouvert, document remplacé, fermé par ✕', () => {
    const { result, run } = setup()
    run(() => result.current.showDocument('c1', doc('a')))
    expect(result.current).toMatchObject({ open: true, tab: 'document' })
    expect(result.current.preview).toEqual({ conversationId: 'c1', document: doc('a') })
    expect(result.current.tabs).toContain('document')
    run(() => result.current.updateDocument(doc('b')))
    expect(result.current.preview?.document).toEqual(doc('b'))
    run(() => result.current.closeTab('document'))
    expect(result.current.preview).toBeNull()
    expect(result.current.tabs).not.toContain('document')
  })

  it('fonctions stables pour les liens : `update`, `showDocument`, `updateDocument`', () => {
    const { result, rerender } = setup()
    const first = result.current
    rerender({ ...initialProps, conversationId: 'c2' })
    expect(result.current.update).toBe(first.update)
    expect(result.current.showDocument).toBe(first.showDocument)
    expect(result.current.updateDocument).toBe(first.updateDocument)
  })
})

describe('ouverture d’office sur « Session » (fiche 166)', () => {
  const eligible = { eligible: true, sidebarOpen: true }
  const withRoom = (width: number) =>
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })

  it('à l’ouverture d’une conversation non vide, s’il reste 500 px ; pas en fenêtre étroite', () => {
    withRoom(1280)
    const { result, rerender } = setup({ autoOpen: { eligible: false, sidebarOpen: true } })
    expect(result.current.open).toBe(false)
    // Premier message : la conversation n'est plus vide.
    rerender({ ...initialProps, autoOpen: eligible })
    expect(result.current).toMatchObject({ open: true, tab: 'session' })
    withRoom(900)
    localStorage.clear()
    const narrow = setup({ conversationId: 'c2', autoOpen: eligible })
    expect(narrow.result.current.open).toBe(false)
  })

  it('fermé par l’utilisateur : ne se rouvre plus de lui-même pour cette conversation', () => {
    withRoom(1280)
    const { result, rerender, run } = setup({ autoOpen: eligible })
    expect(result.current.open).toBe(true)
    run(() => result.current.update({ open: false }))
    rerender({ ...initialProps, conversationId: 'c2', autoOpen: eligible })
    expect(result.current).toMatchObject({ open: true, tab: 'session' })
    // Fermé dans c2 aussi ; retour dans c1 : il reste fermé.
    run(() => result.current.update({ open: false }))
    rerender({ ...initialProps, conversationId: 'c1', autoOpen: eligible })
    expect(result.current.open).toBe(false)
    // Une conversation jamais refusée l'ouvre toujours.
    rerender({ ...initialProps, conversationId: 'c3', autoOpen: eligible })
    expect(result.current.open).toBe(true)
  })

  it('conversation rouverte au lancement (fiche 319) : le panneau tel qu’on l’a laissé, fermé compris', () => {
    withRoom(1280)
    // Panneau fermé dans c1 en quittant.
    localStorage.setItem(
      'bobine.panel',
      JSON.stringify({ open: false, tab: 'browser', conversation: 'c1' })
    )
    // Au lancement, la conversation arrive avant son fil.
    const { result, rerender } = setup({ conversationId: null })
    rerender({ ...initialProps, autoOpen: { eligible: false, sidebarOpen: true } })
    rerender({ ...initialProps, autoOpen: eligible })
    expect(result.current).toMatchObject({ open: false, tab: 'browser' })
    // Une autre conversation ensuite : l'ouverture d'office de la fiche 166, comme avant.
    rerender({ ...initialProps, conversationId: 'c2', autoOpen: eligible })
    expect(result.current).toMatchObject({ open: true, tab: 'session' })
  })

  it('rouverte pas éligible au lancement, puis revenue : ouverture d’office (fiche 319)', () => {
    withRoom(1280)
    localStorage.setItem(
      'bobine.panel',
      JSON.stringify({ open: false, tab: 'session', conversation: 'c1' })
    )
    const { result, rerender } = setup({ autoOpen: { eligible: false, sidebarOpen: true } })
    expect(result.current.open).toBe(false)
    rerender({
      ...initialProps,
      conversationId: 'c2',
      autoOpen: { eligible: false, sidebarOpen: true }
    })
    rerender({ ...initialProps, conversationId: 'c1', autoOpen: eligible })
    expect(result.current).toMatchObject({ open: true, tab: 'session' })
  })

  it('ordre des onglets retenu pour la conversation rouverte (fiche 319)', () => {
    withRoom(1280)
    // « Modifications » d'abord (l'agent a modifié des fichiers), puis « Tâches » ouvert : à droite
    // (fiche 154), alors que l'ordre par défaut met « Tâches » avant.
    const first = setup({ hasChanges: true })
    first.run(() => first.result.current.update({ open: true, tab: 'session' }))
    first.run(() => first.result.current.update({ tab: 'tasks' }))
    const order = first.result.current.tabs
    expect(order).toEqual(['session', 'changes', 'tasks'])
    expect(saved()).toMatchObject({ conversation: 'c1', order })
    first.unmount()
    // Relance : le même ordre, pas celui par défaut.
    expect(setup({ hasChanges: true }).result.current.tabs).toEqual(order)
    // Ordre abîmé : ignoré, l'ordre par défaut.
    localStorage.setItem(
      'bobine.panel',
      JSON.stringify({ open: true, tab: 'tasks', conversation: 'c1', order: ['?', 3] })
    )
    expect(setup({ hasChanges: true }).result.current.tabs).toEqual(['session', 'tasks', 'changes'])
  })

  it('autre conversation au lancement (nouvelle, supprimée) : ouverture d’office, comme avant', () => {
    withRoom(1280)
    localStorage.setItem(
      'bobine.panel',
      JSON.stringify({ open: false, tab: 'session', conversation: 'c9' })
    )
    const { result } = setup({ autoOpen: eligible })
    expect(result.current).toMatchObject({ open: true, tab: 'session' })
  })

  it('panneau déjà ouvert : il garde son onglet', () => {
    withRoom(1280)
    localStorage.setItem('bobine.panel', JSON.stringify({ open: true, tab: 'browser', width: 380 }))
    const { result, rerender } = setup()
    rerender({ ...initialProps, conversationId: 'c2', autoOpen: eligible })
    expect(result.current).toMatchObject({ open: true, tab: 'browser' })
  })
})

describe('onglet Fichiers : demandes et purge (fiche 271)', () => {
  const inbox = { mention: () => {}, focus: () => {} }
  const link = () => {}

  it('une demande porte sa conversation, et se consomme une fois traitée (C1)', () => {
    const { result, run } = setup()
    run(() => result.current.filesCommands.files())
    expect(result.current.filesRequest).toMatchObject({ conversationId: 'c1', focusFilter: true })
    // « Parcourir les fichiers » d'un travail délégué : la demande est pour sa conversation.
    run(() => result.current.childLinks(() => {}).onBrowse('c2'))
    const request = result.current.filesRequest
    expect(request).toMatchObject({ conversationId: 'c2' })
    run(() => result.current.filesTab(link, inbox).onRequestDone(request?.seq ?? -1))
    expect(result.current.filesRequest).toBeUndefined()
  })

  it('une demande traitée n’efface pas une demande plus récente', () => {
    const { result, run } = setup()
    run(() => result.current.openFiles({ target: { root: 0, path: 'a.ts' } }))
    const first = result.current.filesRequest?.seq ?? -1
    run(() => result.current.openFiles({ target: { root: 0, path: 'b.ts' } }))
    run(() => result.current.filesTab(link, inbox).onRequestDone(first))
    expect(result.current.filesRequest).toMatchObject({ target: { path: 'b.ts' } })
  })

  it('conversation supprimée : son onglet Fichiers n’est plus retenu (M9)', () => {
    const { result, run, rerender } = setup()
    run(() => result.current.update({ open: true, tab: 'files' }))
    run(() => result.current.update({ tab: 'session' }))
    // c1 supprimée, l'app passe à c2, qui ouvre son onglet : la liste réécrite n'a pas gardé c1.
    rerender({ ...initialProps, conversationId: 'c2' })
    run(() => forgetFilesState('c1'))
    run(() => result.current.update({ tab: 'files' }))
    expect(JSON.parse(localStorage.getItem('bobine.panel.filesOpen') ?? '[]')).toEqual(['c2'])
  })
})

describe('onglet Fichiers en espace Discussion (fiche 271, Q4)', () => {
  it('aucune demande ne l’ouvre : ni lien, ni ⌘P', () => {
    const hook = renderHook((p: Props & { discussion?: boolean }) => usePanel(p), {
      initialProps: { ...initialProps, discussion: true }
    })
    act(() => hook.result.current.openFiles({ target: { root: 0, path: 'a.ts' } }))
    act(() => hook.result.current.filesCommands.files())
    expect(hook.result.current.filesRequest).toBeUndefined()
    expect(hook.result.current.tab).not.toBe('files')
  })
})

describe('repli faute de place (fiche 173) : un appui fait ce que le bouton montre', () => {
  // Barre latérale ouverte (largeur par défaut) : à 760 px, le panneau ne laisse plus 500 px.
  const room = { eligible: false, sidebarOpen: true }
  const resizeTo = (width: number) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
    fireEvent(window, new Event('resize'))
  }
  const savedOpen = () => (saved() as { open: boolean }).open

  it('replié à 760 px : fermé dans l’état et dans le stockage ; rouvert seul à 1280 px', () => {
    resizeTo(1280)
    localStorage.setItem('bobine.panel', JSON.stringify({ open: true, tab: 'session' }))
    const { result, run } = setup({ autoOpen: room })
    expect(result.current.open).toBe(true)
    run(() => resizeTo(760))
    // Ce qui est affiché, ce que le bouton montre et ce qui est mémorisé disent la même chose.
    expect(result.current.open).toBe(false)
    expect(savedOpen()).toBe(false)
    run(() => resizeTo(640))
    expect(result.current.open).toBe(false)
    run(() => resizeTo(1280))
    expect(result.current).toMatchObject({ open: true, tab: 'session' })
    expect(savedOpen()).toBe(true)
    // Un seul appui sur le bouton du panneau le ferme.
    run(() => result.current.update({ open: !result.current.open }))
    expect(result.current.open).toBe(false)
    expect(savedOpen()).toBe(false)
  })

  it('replié : un seul appui le rouvre, même dans la fenêtre étroite, et il y reste', () => {
    resizeTo(1280)
    localStorage.setItem('bobine.panel', JSON.stringify({ open: true, tab: 'session' }))
    const { result, run } = setup({ autoOpen: room })
    run(() => resizeTo(760))
    expect(result.current.open).toBe(false)
    run(() => result.current.update({ open: !result.current.open }))
    expect(result.current.open).toBe(true)
    expect(savedOpen()).toBe(true)
    // Élargie ensuite : rien n'est rejoué, le panneau ouvert à la main reste ouvert.
    run(() => resizeTo(1280))
    expect(result.current.open).toBe(true)
  })
})
