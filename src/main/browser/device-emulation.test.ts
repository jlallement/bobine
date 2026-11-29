/**
 * Deux couches (fiche 295, ADR-0078) : ce qui s'applique (fonction pure), qui tient quoi (champ par
 * champ), et la file des poses d'un onglet contre un faux `CdpTab` : rien d'envoyé si c'est déjà
 * posé, demandes en attente regroupées, champs posés indépendamment, une seule reprise après un
 * refus (aucune après un refus par une boîte de la page), l'hôte prévenu seulement de ce qui a été
 * pris, essai de l'agent lié à sa pose et à son tour.
 */
import { describe, expect, it } from 'vitest'
import type { BrowserDeviceRequest, BrowserEmulation } from '@shared/browser'
import { AgentTurnOver, DeviceEmulation } from './device-emulation'
import { PageDialogOpen } from './page-dialogs'
import { appliedSettings, sameEmulation } from './page-view'

const IPHONE: BrowserDeviceRequest = {
  kind: 'preset',
  id: 'iphone-se',
  landscape: false,
  colorScheme: 'dark'
}
const FREE: BrowserDeviceRequest = {
  kind: 'custom',
  width: 600,
  height: 400,
  mobile: false,
  colorScheme: null
}
const SE = { width: 375, height: 667, mobile: true }

describe('ce qui s’applique, et qui tient quoi (fiche 295)', () => {
  it.each([
    ['rien', undefined, undefined, {}],
    [
      'réglage seul',
      IPHONE,
      undefined,
      { screen: SE, colorScheme: 'dark', control: { screen: 'user', colorScheme: 'user' } }
    ],
    [
      'Adaptatif sombre',
      { kind: 'responsive', colorScheme: 'dark' },
      undefined,
      { colorScheme: 'dark', control: { screen: 'user', colorScheme: 'user' } }
    ],
    [
      'barre ouverte, Adaptatif, Auto',
      { kind: 'responsive', colorScheme: null },
      undefined,
      { control: { screen: 'user', colorScheme: 'user' } }
    ],
    [
      'agent seul, taille',
      undefined,
      { screen: { width: 768, height: 1024, mobile: true } },
      { screen: { width: 768, height: 1024, mobile: true }, control: { screen: 'agent' } }
    ],
    [
      'agent devant le réglage, taille',
      IPHONE,
      { screen: { width: 768, height: 1024, mobile: true } },
      {
        screen: { width: 768, height: 1024, mobile: true },
        colorScheme: 'dark',
        control: { screen: 'agent', colorScheme: 'user' }
      }
    ],
    [
      '`desktop` de l’agent devant le réglage',
      IPHONE,
      { screen: 'panel' },
      { colorScheme: 'dark', control: { screen: 'agent', colorScheme: 'user' } }
    ],
    [
      '`auto` de l’agent devant le réglage',
      IPHONE,
      { colorScheme: 'auto' },
      { screen: SE, control: { screen: 'user', colorScheme: 'agent' } }
    ],
    [
      'thème de l’agent, taille de l’utilisateur',
      FREE,
      { colorScheme: 'light' },
      {
        screen: { width: 600, height: 400, mobile: false },
        colorScheme: 'light',
        control: { screen: 'user', colorScheme: 'agent' }
      }
    ],
    [
      'thème de l’agent sans réglage',
      undefined,
      { colorScheme: 'dark' },
      { colorScheme: 'dark', control: { colorScheme: 'agent' } }
    ],
    [
      'essai vide : l’utilisateur',
      IPHONE,
      {},
      { screen: SE, colorScheme: 'dark', control: { screen: 'user', colorScheme: 'user' } }
    ]
  ] as const)('%s', (_label, user, agent, want) => {
    expect(appliedSettings(user as BrowserDeviceRequest | undefined, agent)).toEqual(want)
  })

  it('même écran posé : au millième de réduction près', () => {
    const a = { width: 390, height: 844, mobile: true, scale: 0.5 }
    expect(sameEmulation(a, { ...a, scale: 0.5009 })).toBe(true)
    expect(sameEmulation(a, { ...a, scale: 0.502 })).toBe(false)
    expect(sameEmulation(a, { ...a, mobile: false })).toBe(false)
    expect(sameEmulation(a, { ...a, width: 391 })).toBe(false)
    expect(sameEmulation(undefined, undefined)).toBe(true)
    expect(sameEmulation(a, undefined)).toBe(false)
  })
})

type Refusal = 'none' | 'touch' | 'metrics' | 'scheme' | 'dialog' | 'all'

/** Faux `CdpTab` : ce qui est noté (comme le vrai), les appels, des refus réglables. */
function fakeTab() {
  const calls: string[] = []
  let gate: (() => void) | undefined
  let hold = false
  let refuse: Refusal = 'none'
  let destroyed = false
  const refused = (what: 'touch' | 'metrics' | 'scheme') => {
    if (refuse === 'dialog') return new PageDialogOpen({ type: 'alert', message: 'x' })
    if (refuse === 'all' || refuse === what) return new Error(`refused: ${what}`)
    return undefined
  }
  const tab = {
    cdp: {
      emulation: undefined as BrowserEmulation | undefined,
      touch: false,
      colorScheme: undefined as 'light' | 'dark' | undefined,
      contents: { isDestroyed: () => destroyed },
      onTaken: undefined as (() => void) | undefined,
      async emulate(emulation: BrowserEmulation | undefined) {
        calls.push(`emulate ${emulation ? `${emulation.width}x${emulation.height}` : 'none'}`)
        if (hold) {
          await new Promise<void>((resolve) => (gate = resolve))
          gate = undefined
        }
        const metrics = refused('metrics')
        if (metrics) throw metrics
        if (!sameEmulation(tab.cdp.emulation, emulation)) {
          tab.cdp.emulation = emulation
          tab.cdp.onTaken?.()
        }
        const touch = refused('touch')
        if (touch) throw touch
        if (tab.cdp.touch !== !!emulation?.mobile) {
          tab.cdp.touch = !!emulation?.mobile
          tab.cdp.onTaken?.()
        }
      },
      async setColorScheme(scheme: 'light' | 'dark' | undefined) {
        calls.push(`scheme ${scheme ?? 'auto'}`)
        const error = refused('scheme')
        if (error) throw error
        if (tab.cdp.colorScheme !== scheme) {
          tab.cdp.colorScheme = scheme
          tab.cdp.onTaken?.()
        }
      }
    }
  }
  return {
    tab,
    calls,
    hold: (on: boolean) => (hold = on),
    release: () => gate?.(),
    refuse: (what: Refusal) => (refuse = what),
    destroy: () => (destroyed = true)
  }
}

function engine() {
  const changed: string[] = []
  const devices = new DeviceEmulation<ReturnType<typeof fakeTab>['tab']>({
    area: (id) => (id === 'gone' ? undefined : { x: 0, y: 0, width: 600, height: 700 }),
    changed: (id) => changed.push(id)
  })
  return { devices, changed }
}

/** Assez de tours de boucle pour qu'une reprise programmée soit passée. */
async function loopTurns(n = 5) {
  for (let i = 0; i < n; i++) await new Promise<void>((resolve) => setImmediate(resolve))
}

describe('file des poses d’un onglet (fiche 295)', () => {
  it('rien n’est envoyé quand c’est déjà posé ; l’état est relu sur le CDP', async () => {
    const { devices, changed } = engine()
    const { tab, calls } = fakeTab()
    await devices.sync('c1', tab)
    expect(calls).toEqual([])
    expect(changed).toEqual([])
    devices.setDevice('c1', IPHONE)
    await devices.sync('c1', tab)
    await devices.sync('c1', tab)
    expect(calls).toEqual(['emulate 375x667', 'scheme dark'])
    // Une prise par champ : taille, tactile, thème.
    expect(changed).toEqual(['c1', 'c1', 'c1'])
    expect(devices.view('c1', tab)).toEqual({
      emulation: { ...SE, scale: 1 },
      touch: true,
      colorScheme: 'dark',
      device: IPHONE,
      control: { screen: 'user', colorScheme: 'user' }
    })
  })

  it('une pose à la fois ; les demandes faites pendant qu’elle attend n’en font qu’une, la dernière', async () => {
    const { devices } = engine()
    const f = fakeTab()
    f.hold(true)
    devices.setDevice('c1', IPHONE)
    const first = devices.sync('c1', f.tab)
    await Promise.resolve()
    devices.setDevice('c1', FREE)
    const second = devices.sync('c1', f.tab)
    devices.setDevice('c1', {
      kind: 'preset',
      id: 'pixel-7',
      landscape: false,
      colorScheme: null
    })
    const third = devices.sync('c1', f.tab)
    expect(third).toBe(second)
    f.hold(false)
    f.release()
    await Promise.all([first, second, third])
    expect(f.calls).toEqual(['emulate 375x667', 'scheme dark', 'emulate 412x915', 'scheme auto'])
    expect(f.tab.cdp.emulation).toMatchObject({ width: 412, height: 915 })
  })

  it('tactile refusé : la taille et le thème sont pris, l’état le dit, une reprise pose le tactile', async () => {
    const { devices, changed } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('touch')
    await expect(devices.sync('c1', f.tab)).rejects.toThrow('refused: touch')
    // Pris : la taille et le thème ; pas le tactile. L'état ne l'annonce pas.
    expect(devices.view('c1', f.tab)).toMatchObject({ emulation: SE, colorScheme: 'dark' })
    expect(devices.view('c1', f.tab).touch).toBeUndefined()
    expect(changed).toEqual(['c1', 'c1'])
    f.refuse('none')
    await loopTurns()
    await devices.settled(f.tab)
    expect(devices.view('c1', f.tab).touch).toBe(true)
    expect(f.calls).toEqual(['emulate 375x667', 'scheme dark', 'emulate 375x667', 'scheme dark'])
  })

  it('un refus qui dure : une seule reprise, puis plus rien ; l’hôte prévenu une fois, pour le dire', async () => {
    const { devices, changed } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('all')
    await expect(devices.sync('c1', f.tab)).rejects.toThrow('refused')
    await loopTurns(20)
    await devices.settled(f.tab)
    expect(f.calls).toEqual(['emulate 375x667', 'scheme dark', 'emulate 375x667', 'scheme dark'])
    // Une seule fois : l'état dit que le réglage n'est pas appliqué (revue du second passage, R5).
    expect(changed).toEqual(['c1'])
    expect(devices.view('c1', f.tab).emulation).toBeUndefined()
    expect(devices.view('c1', f.tab).unapplied).toBe(true)
  })

  it('réglage non appliqué : dit une fois, jamais de reprise en boucle ; « Réessayer » repose tout', async () => {
    const { devices, changed } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('all')
    await devices.sync('c1', f.tab).catch(() => {})
    await loopTurns(20)
    await devices.settled(f.tab)
    expect(changed).toEqual(['c1'])
    // Nouvelles demandes, toujours refusées (mise en page, « Réessayer ») : plus rien n'est dit,
    // et chacune finit (une reprise au plus), rien ne se relance seul.
    for (let i = 0; i < 3; i++) await devices.sync('c1', f.tab).catch(() => {})
    await loopTurns(20)
    await devices.settled(f.tab)
    expect(changed).toEqual(['c1'])
    expect(f.calls.length).toBe(2 * 2 + 3 * 2 * 2)
    // « Réessayer » quand le CDP accepte de nouveau : tout est posé, l'état ne le dit plus.
    f.refuse('none')
    await devices.sync('c1', f.tab)
    expect(devices.view('c1', f.tab)).toMatchObject({
      emulation: SE,
      touch: true,
      colorScheme: 'dark'
    })
    expect(devices.view('c1', f.tab).unapplied).toBeUndefined()
  })

  it('reprise unique refusée par une boîte ouverte entre-temps : « bloqué », jamais « non appliqué »', async () => {
    const { devices, changed } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('all')
    await devices.sync('c1', f.tab).catch(() => {})
    // La reprise part au tour de boucle suivant : une boîte s'ouvre avant.
    f.refuse('dialog')
    await loopTurns(20)
    await devices.settled(f.tab)
    expect(devices.blocked(f.tab)).toBe(true)
    expect(devices.view('c1', f.tab).unapplied).toBeUndefined()
    expect(changed).toEqual([])
  })

  it('refus par une boîte : jamais dit « non appliqué » (sa fermeture reprend) ; boîte oubliée : débloqué et reposé', async () => {
    const { devices } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('dialog')
    await devices.sync('c1', f.tab).catch(() => {})
    await loopTurns(20)
    expect(devices.view('c1', f.tab).unapplied).toBeUndefined()
    expect(devices.blocked(f.tab)).toBe(true)
    // Fermée (ou oubliée : page plantée…), mais la reprise est refusée deux fois : plus « bloqué »
    // pour autant (revue du second passage, R4), la mise en page pourra redemander.
    f.refuse('all')
    devices.dialogGone('c1', f.tab)
    await loopTurns(20)
    await devices.settled(f.tab)
    expect(devices.blocked(f.tab)).toBe(false)
    expect(devices.view('c1', f.tab).unapplied).toBe(true)
    f.refuse('none')
    devices.dialogGone('c1', f.tab)
    await loopTurns(5)
    await devices.settled(f.tab)
    expect(devices.view('c1', f.tab)).toMatchObject({ emulation: SE, touch: true })
  })

  it('refus par une boîte de la page : aucune reprise, onglet bloqué jusqu’à la prochaine demande', async () => {
    const { devices, changed } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('dialog')
    await expect(devices.sync('c1', f.tab)).rejects.toBeInstanceOf(PageDialogOpen)
    await loopTurns(20)
    expect(f.calls).toEqual(['emulate 375x667', 'scheme dark'])
    expect(devices.blocked(f.tab)).toBe(true)
    expect(changed).toEqual([])
    f.refuse('none')
    await devices.sync('c1', f.tab)
    expect(devices.blocked(f.tab)).toBe(false)
    expect(devices.view('c1', f.tab)).toMatchObject({ emulation: SE, touch: true })
  })

  it('taille déjà posée mais tactile absent (deux commandes, S2) : le passage pose le tactile', async () => {
    const { devices } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.tab.cdp.emulation = { ...SE, scale: 1 }
    f.tab.cdp.touch = false
    f.tab.cdp.colorScheme = 'dark'
    await devices.sync('c1', f.tab)
    expect(f.calls).toEqual(['emulate 375x667'])
    expect(f.tab.cdp.touch).toBe(true)
  })

  it('onglet fermé : aucune reprise', async () => {
    const { devices } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('all')
    f.destroy()
    await expect(devices.sync('c1', f.tab)).rejects.toThrow('refused')
    await loopTurns(20)
    expect(f.calls).toEqual(['emulate 375x667', 'scheme dark'])
  })

  it('après un refus, tout est reposé au passage suivant, puis plus rien', async () => {
    const { devices } = engine()
    const f = fakeTab()
    devices.setDevice('c1', IPHONE)
    f.refuse('dialog')
    await expect(devices.sync('c1', f.tab)).rejects.toThrow()
    f.refuse('none')
    f.tab.cdp.emulation = { ...SE, scale: 1 }
    f.tab.cdp.touch = true
    f.tab.cdp.colorScheme = 'dark'
    f.calls.length = 0
    await devices.sync('c1', f.tab)
    expect(f.calls).toEqual(['emulate 375x667', 'scheme dark'])
    f.calls.length = 0
    await devices.sync('c1', f.tab)
    expect(f.calls).toEqual([])
  })

  it('conversation fermée entre-temps : rien n’est posé', async () => {
    const { devices } = engine()
    const f = fakeTab()
    devices.setDevice('gone', IPHONE)
    await devices.sync('gone', f.tab)
    expect(f.calls).toEqual([])
  })
})

describe('essai de l’agent (fiche 295)', () => {
  it('refusé : retiré, l’essai d’avant revient, l’erreur remonte', async () => {
    const { devices } = engine()
    const f = fakeTab()
    devices.setTrial(f.tab, { colorScheme: 'light' })
    f.refuse('dialog')
    await expect(
      devices.agentTrial(
        'c1',
        f.tab,
        { screen: { width: 500, height: 500, mobile: false } },
        undefined
      )
    ).rejects.toBeInstanceOf(PageDialogOpen)
    expect(devices.trial(f.tab)).toEqual({ colorScheme: 'light' })
  })

  it('venu d’un tour fini : refusé, rien n’est posé ni noté', async () => {
    const { devices, changed } = engine()
    const f = fakeTab()
    devices.beginTurn('c1')
    const turn = devices.turn('c1')
    devices.endTurn('c1')
    await expect(devices.agentTrial('c1', f.tab, { colorScheme: 'dark' }, turn)).rejects.toThrow(
      AgentTurnOver
    )
    expect(devices.trial(f.tab)).toBeUndefined()
    expect(f.calls).toEqual([])
    expect(changed).toEqual([])
    devices.beginTurn('c1')
    await devices.agentTrial('c1', f.tab, { colorScheme: 'dark' }, devices.turn('c1'))
    expect(f.tab.cdp.colorScheme).toBe('dark')
  })

  it('tour en cours : numéroté au début, absent entre deux tours, jamais repris (même après `forget`)', () => {
    const { devices } = engine()
    expect(devices.turn('c1')).toBeUndefined()
    devices.beginTurn('c1')
    const first = devices.turn('c1')
    expect(first).toBeTypeOf('number')
    // Déjà en cours : rien ne change (plusieurs « répond » de suite).
    devices.beginTurn('c1')
    expect(devices.turn('c1')).toBe(first)
    // Une autre conversation a son propre tour.
    devices.beginTurn('c2')
    expect(devices.turn('c2')).not.toBe(first)
    devices.endTurn('c2')
    expect(devices.turn('c1')).toBe(first)
    devices.endTurn('c1')
    expect(devices.turn('c1')).toBeUndefined()
    devices.beginTurn('c1')
    const second = devices.turn('c1')
    expect(second).not.toBe(first)
    devices.forget('c1')
    expect(devices.turn('c1')).toBeUndefined()
    devices.beginTurn('c1')
    expect([first, second]).not.toContain(devices.turn('c1'))
  })

  it('la puce efface tout l’essai (taille et thème) ; un essai vide n’existe pas', () => {
    const { devices } = engine()
    const { tab } = fakeTab()
    expect(devices.clearTrial(tab)).toBe(false)
    devices.setTrial(tab, { screen: 'panel' })
    devices.setTrial(tab, { colorScheme: 'light' })
    expect(devices.trial(tab)).toEqual({ screen: 'panel', colorScheme: 'light' })
    expect(devices.clearTrial(tab)).toBe(true)
    expect(devices.trial(tab)).toBeUndefined()
    devices.setTrial(tab, {})
    expect(devices.trial(tab)).toBeUndefined()
    expect(devices.view('c1', tab)).toEqual({})
  })

  it('l’état rendu est une copie : le modifier ne change pas le moteur', () => {
    const { devices } = engine()
    const { tab } = fakeTab()
    devices.setDevice('c1', { ...IPHONE })
    devices.setTrial(tab, { screen: { width: 500, height: 500, mobile: false } })
    const view = devices.view('c1', tab)
    ;(view.device as { id: string }).id = 'ipad-pro'
    ;(view.agent?.screen as { width: number }).width = 9
    ;(view.control as { screen: string }).screen = 'user'
    expect(devices.view('c1', tab)).toMatchObject({
      device: IPHONE,
      agent: { screen: { width: 500 } },
      control: { screen: 'agent' }
    })
  })
})
