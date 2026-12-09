/**
 * Démarrer un appareil depuis le panneau (fiche 324) : choix, « Démarrer », démarrage et
 * « Arrêter », focus et annonces, dans l'onglet iOS rendu sans l'app (le main est simulé par
 * `window.api`). La vraie fenêtre et les menus ouverts restent aux essais e2e et aux captures.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import type { SimulatorState } from '@shared/simulator'
import { SimulatorTab } from './SimulatorTab'
import { starterView, deviceGroups, chosenDevice, pickableDevices } from '../../device-starter'

const original = window.api
afterEach(() => {
  window.api = original
})

const CATALOG: DeviceCatalog = {
  tools: 'ok',
  canOpenIde: true,
  preferred: 'U2',
  devices: [
    { id: 'U1', name: 'iPhone 17', group: 'iOS 26.5', running: false, kind: 'phone' },
    { id: 'U2', name: 'iPhone 17 Pro', group: 'iOS 26.5', running: false, kind: 'phone' },
    { id: 'U3', name: 'iPad Pro 13-inch (M5)', group: 'iOS 26.5', running: false, kind: 'tablet' },
    { id: 'U4', name: 'iPhone 16', group: 'iOS 18.6', running: false, kind: 'phone' }
  ]
}
const EMPTY: SimulatorState = { conversationId: 'c1', device: null, screen: null, touch: true }
const booting = (over: Partial<DeviceBoot> = {}): DeviceBoot => ({
  id: 'U2',
  name: 'iPhone 17 Pro',
  origin: 'panel',
  startedAt: Date.now() - 12_000,
  status: 'booting',
  canStop: true,
  ...over
})

/** Le main simulé : `push` envoie un nouvel état comme `simulator:state`. */
function main(
  options: { state?: SimulatorState; agentTools?: string[]; catalog?: DeviceCatalog } = {}
) {
  let catalog = options.catalog ?? CATALOG
  let listener: ((s: SimulatorState) => void) | undefined
  let current = options.state ?? EMPTY
  const simulator = {
    getState: vi.fn(async () => current),
    onState: (l: (s: SimulatorState) => void) => {
      listener = l
      return () => {}
    },
    onFrame: () => () => {},
    onGesture: () => () => {},
    onRecordingEnded: () => () => {},
    onStreamEnded: () => () => {},
    startStream: vi.fn(async () => false),
    stopStream: vi.fn(async () => undefined),
    screenshot: vi.fn(async () => ({ data: 'U0hPVA==', width: 402, height: 874 })),
    tap: vi.fn(async () => undefined),
    swipe: vi.fn(async () => undefined),
    button: vi.fn(async () => undefined),
    catalog: vi.fn(async () => catalog),
    boot: vi.fn(async () => true),
    stopBoot: vi.fn(async () => true),
    waitMore: vi.fn(async () => undefined)
  }
  const deviceTools = { open: vi.fn(async () => undefined) }
  const conversations = {
    ...original.conversations,
    appTools: vi.fn(async () => ({ names: options.agentTools ?? [], tokens: 0 }))
  }
  window.api = { ...original, simulator, conversations, deviceTools } as unknown as Window['api']
  return {
    simulator,
    deviceTools,
    setCatalog: (next: DeviceCatalog) => (catalog = next),
    push: (state: SimulatorState) => {
      current = state
      act(() => listener?.(state))
    }
  }
}

const show = () =>
  render(
    <Tooltip.Provider>
      <SimulatorTab conversationId="c1" />
    </Tooltip.Provider>
  )
const flat = (value: string | null) => (value ?? '').replace(/\s+/g, ' ')
const text = () => flat(screen.getByTestId('device-start').textContent)

describe('onglet iOS sans appareil : choisir et démarrer (fiche 324)', () => {
  it('titre, sélecteur sur l’appareil proposé, un seul bouton plein « Démarrer »', async () => {
    main()
    show()
    const picker = await screen.findByTestId('device-start-picker')
    expect(text()).toContain('Aucun simulateur démarré')
    expect(picker.textContent).toContain('iPhone 17 Pro')
    expect(picker.textContent).toContain('iOS 26.5')
    // Nom accessible : libellé puis valeur (C5).
    const ids = (picker.getAttribute('aria-labelledby') ?? '').split(' ')
    const name = ids.map((id) => document.getElementById(id)?.textContent).join(' ')
    expect(name.replace(/\s+/g, ' ')).toMatch(/Simulateur à démarrer\s*: iPhone 17 Pro\s*iOS 26.5/)
    const primaries = screen.getByTestId('device-start').querySelectorAll('.btn.primary')
    expect([...primaries].map((b) => b.textContent)).toEqual(['Démarrer'])
  })

  it('la phrase sur l’agent seulement s’il a `ios_boot` (C1)', async () => {
    main()
    const view = show()
    await screen.findByTestId('device-start-picker')
    expect(text()).not.toContain('L’agent peut aussi')
    view.unmount()
    main({ agentTools: ['ios_boot', 'ios_build'] })
    show()
    await waitFor(() => expect(text()).toContain('L’agent peut aussi en démarrer un'))
  })

  it('« Démarrer » demande l’appareil choisi ; l’état démarrage montre le temps et « Arrêter »', async () => {
    const app = main()
    show()
    fireEvent.click(await screen.findByTestId('device-start-button'))
    expect(app.simulator.boot).toHaveBeenCalledWith('c1', 'U2')
    app.push({ ...EMPTY, boot: booting() })
    await waitFor(() => expect(text()).toMatch(/Démarrage de « iPhone 17 Pro »…/))
    expect(screen.getByTestId('device-start-elapsed').textContent).toMatch(/1[23]\s+s/)
    expect(screen.getByTestId('device-start-elapsed').getAttribute('aria-hidden')).toBe('true')
    expect(text()).not.toContain('plusieurs minutes')
    fireEvent.click(screen.getByTestId('device-start-stop'))
    expect(app.simulator.stopBoot).toHaveBeenCalledWith('c1', 'U2')
  })

  it('après 30 s : la phrase du premier démarrage ; démarrage de l’agent : pas d’« Arrêter »', async () => {
    const app = main({ state: { ...EMPTY, boot: booting({ startedAt: Date.now() - 65_000 }) } })
    show()
    await waitFor(() =>
      expect(text()).toContain('Un premier démarrage peut prendre plusieurs minutes.')
    )
    expect(screen.getByTestId('device-start-elapsed').textContent).toMatch(/1\s+min 5\s+s/)
    app.push({ ...EMPTY, boot: booting({ origin: 'agent', canStop: false }) })
    await waitFor(() => expect(text()).toMatch(/L’agent démarre « iPhone 17 Pro »…/))
    expect(screen.queryByTestId('device-start-stop')).toBeNull()
  })

  it('focus : « Démarrer » → « Arrêter » → « Démarrer », sans jamais aller dans la saisie (C30)', async () => {
    const app = main()
    show()
    const start = await screen.findByTestId('device-start-button')
    start.focus()
    fireEvent.click(start)
    app.push({ ...EMPTY, boot: booting() })
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('device-start-stop'))
    )
    screen.getByTestId('device-start-stop').focus()
    fireEvent.click(screen.getByTestId('device-start-stop'))
    app.push({ ...EMPTY })
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('device-start-button'))
    )
  })

  it('un démarrage qui arrive pendant qu’on écrit ailleurs ne prend pas le focus', async () => {
    const app = main()
    show()
    await screen.findByTestId('device-start-button')
    const composer = document.createElement('textarea')
    document.body.append(composer)
    composer.focus()
    app.push({ ...EMPTY, boot: booting({ origin: 'agent', canStop: false }) })
    await waitFor(() => expect(text()).toMatch(/L’agent démarre/))
    expect(document.activeElement).toBe(composer)
    composer.remove()
  })

  it('annonces : début, puis « est prêt » quand l’écran arrive ; jamais le temps qui passe', async () => {
    const app = main()
    show()
    await screen.findByTestId('device-start-button')
    app.push({ ...EMPTY, boot: booting() })
    const live = screen.getByTestId('device-start-announce')
    await waitFor(() => expect(flat(live.textContent)).toMatch(/Démarrage de « iPhone 17 Pro »/))
    app.push({
      ...EMPTY,
      device: { udid: 'U2', name: 'iPhone 17 Pro', state: 'Booted', runtime: 'iOS 26.5' },
      screen: { width: 402, height: 874 }
    })
    await waitFor(() =>
      expect(flat(screen.getByTestId('device-start-announce').textContent)).toMatch(
        /« iPhone 17 Pro » est prêt/
      )
    )
  })

  it('l’appareil dit « Booted » avant la fin du démarrage : le démarrage reste affiché (C6)', async () => {
    main({
      state: {
        ...EMPTY,
        device: { udid: 'U2', name: 'iPhone 17 Pro', state: 'Booted', runtime: 'iOS 26.5' },
        boot: booting()
      }
    })
    show()
    await waitFor(() => expect(text()).toMatch(/Démarrage de « iPhone 17 Pro »/))
    expect(screen.queryByTestId('simulator-tab')).toBeNull()
  })
})

describe('modèle de l’état vide (fiche 324)', () => {
  it('vue : démarrage et délai d’abord, puis outils, échec, choix', () => {
    expect(starterView(null, undefined).kind).toBe('loading')
    expect(starterView(CATALOG, booting()).kind).toBe('booting')
    expect(starterView(CATALOG, booting({ status: 'timeout' })).kind).toBe('timeout')
    expect(starterView({ ...CATALOG, tools: 'no-xcode' }, undefined).kind).toBe('tools')
    expect(starterView(CATALOG, booting({ status: 'failed' })).kind).toBe('failed')
    expect(starterView(CATALOG, undefined).kind).toBe('choice')
  })

  it('groupes dans l’ordre du catalogue ; appareil proposé, puis le choix de l’utilisateur', () => {
    expect(deviceGroups(CATALOG.devices).map((g) => [g.title, g.devices.length])).toEqual([
      ['iOS 26.5', 3],
      ['iOS 18.6', 1]
    ])
    expect(chosenDevice(CATALOG, undefined)?.id).toBe('U2')
    expect(chosenDevice(CATALOG, 'U4')?.id).toBe('U4')
    expect(chosenDevice(CATALOG, 'disparu')?.id).toBe('U2')
  })

  it('un téléphone branché n’est jamais proposé ni choisi d’office (revue 324-1b, b1)', () => {
    const catalog: DeviceCatalog = {
      tools: 'ok',
      canOpenIde: false,
      devices: [
        { id: 'R5CT', name: 'Pixel 8', group: '', running: true, kind: 'phone', plugged: true },
        { id: 'Medium', name: 'Medium Phone', group: '', running: false, kind: 'phone' }
      ]
    }
    expect(pickableDevices(catalog.devices).map((d) => d.id)).toEqual(['Medium'])
    expect(chosenDevice(catalog, undefined)?.id).toBe('Medium')
    expect(chosenDevice(catalog, 'R5CT')?.id).toBe('Medium')
  })
})

describe('onglet Android sans appareil (fiche 324)', () => {
  it('titre Android, AVD sous son nom d’Android Studio, « Démarrer » demande l’AVD', async () => {
    const android = {
      getState: vi.fn(async () => ({
        conversationId: 'c1',
        device: null,
        screen: null,
        sdk: true
      })),
      onState: () => () => {},
      onFrame: () => () => {},
      onGesture: () => () => {},
      onRecordingEnded: () => () => {},
      onStreamEnded: () => () => {},
      startStream: vi.fn(async () => false),
      stopStream: vi.fn(async () => undefined),
      catalog: vi.fn(async () => ({
        tools: 'ok',
        canOpenIde: false,
        preferred: 'Medium_Phone_API_37.0',
        devices: [
          {
            id: 'Medium_Phone_API_37.0',
            name: 'Medium Phone API 37.0',
            group: '',
            running: false,
            kind: 'phone'
          }
        ]
      })),
      boot: vi.fn(async () => true)
    }
    const conversations = {
      ...original.conversations,
      appTools: vi.fn(async () => ({ names: ['android_boot'], tokens: 0 }))
    }
    window.api = { ...original, android, conversations } as unknown as Window['api']
    const { AndroidTab } = await import('./AndroidTab')
    render(
      <Tooltip.Provider>
        <AndroidTab conversationId="c1" />
      </Tooltip.Provider>
    )
    const picker = await screen.findByTestId('device-start-picker')
    expect(picker.textContent).toContain('Medium Phone API 37.0')
    expect(picker.getAttribute('title')).toBe('Medium Phone API 37.0 (Medium_Phone_API_37.0)')
    await waitFor(() => expect(text()).toContain('Aucun appareil Android prêt'))
    expect(text()).toContain('L’agent peut aussi en démarrer un')
    fireEvent.click(screen.getByTestId('device-start-button'))
    expect(android.boot).toHaveBeenCalledWith('c1', 'Medium_Phone_API_37.0')
  })
})

describe('délai, échec, outils absents (fiche 324, incrément 3)', () => {
  const tools = (over: Partial<DeviceCatalog>): DeviceCatalog => ({
    tools: 'ok',
    devices: [],
    canOpenIde: true,
    ...over
  })
  const primaries = () => screen.getByTestId('device-start').querySelectorAll('.btn.primary')

  it('toujours pas prêt : minutes entières, « Attendre encore » seul bouton plein, « Arrêter » en contour (C12)', async () => {
    const t = main({
      state: {
        ...EMPTY,
        boot: booting({ status: 'timeout', startedAt: Date.now() - 6 * 60_000 - 5000 })
      }
    })
    show()
    await waitFor(() => expect(text()).toContain('« iPhone 17 Pro » n’est toujours pas prêt'))
    expect(text()).toContain('Démarrage en cours depuis 6 min. Il peut encore aboutir.')
    expect(primaries()).toHaveLength(1)
    expect(primaries()[0]?.textContent).toBe('Attendre encore')
    expect(screen.getByTestId('device-start-stop').className).toBe('btn')
    fireEvent.click(screen.getByTestId('device-start-wait-more'))
    expect(t.simulator.waitMore).toHaveBeenCalledWith('U2')
  })

  it('toujours pas prêt depuis moins d’une minute (délai d’essai) : pas de phrase fausse (I8)', async () => {
    main({
      state: { ...EMPTY, boot: booting({ status: 'timeout', startedAt: Date.now() - 2500 }) }
    })
    show()
    await screen.findByTestId('device-start-wait-more')
    expect(text()).not.toContain('Démarrage en cours depuis')
  })

  it('retour sur la fenêtre (depuis Xcode) : le catalogue est relu (C17, C22)', async () => {
    const t = main({ catalog: tools({ tools: 'no-xcode', canOpenIde: false }) })
    show()
    await waitFor(() => expect(text()).toContain('Xcode n’est pas installé'))
    const before = t.simulator.catalog.mock.calls.length
    t.setCatalog(tools({ tools: 'xcode-not-selected', selectCommand: 'x' }))
    act(() => void window.dispatchEvent(new Event('focus')))
    await waitFor(() => expect(text()).toContain('Xcode n’est pas sélectionné'))
    expect(t.simulator.catalog.mock.calls.length).toBe(before + 1)
  })

  it('toujours pas prêt, arrêt impossible ou interdit : pas de bouton « Arrêter » (C12, C32)', async () => {
    main({ state: { ...EMPTY, boot: booting({ status: 'timeout', canStop: false }) } })
    show()
    await screen.findByTestId('device-start-wait-more')
    expect(screen.queryByTestId('device-start-stop')).toBeNull()
  })

  it('échec à raison reconnue : la raison traduite, « Réessayer » sur cet appareil (C13)', async () => {
    const boot = booting({
      status: 'failed',
      canStop: false,
      reason: { key: 'deviceStart.reason.closed', values: { name: 'iPhone 17 Pro' } }
    })
    const t = main({ state: { ...EMPTY, boot } })
    show()
    await waitFor(() => expect(text()).toContain('« iPhone 17 Pro » n’a pas démarré'))
    // Le nom est dans le titre : la raison ne le répète pas (revue 324-inc3, m5).
    expect(text()).toContain('n’a pas démarréIl a été fermé avant d’être prêt.')
    expect(screen.getByTestId('device-start-picker').textContent).toContain('iPhone 17 Pro')
    expect(primaries()).toHaveLength(1)
    fireEvent.click(screen.getByTestId('device-start-button'))
    expect(screen.getByTestId('device-start-button').textContent).toBe('Réessayer')
    expect(t.simulator.boot).toHaveBeenCalledWith('c1', 'U2')
    expect(screen.queryByTestId('device-start-details')).toBeNull()
  })

  it('échec non reconnu : « Xcode a répondu : » et sa dernière ligne ; « Détails » déplie la sortie', async () => {
    const boot = booting({
      status: 'failed',
      canStop: false,
      said: 'launchd failed to respond.',
      detail: 'Unable to boot the Simulator.\nlaunchd failed to respond.'
    })
    main({ state: { ...EMPTY, boot } })
    show()
    await waitFor(() => expect(text()).toContain('Xcode a répondu : launchd failed to respond.'))
    const toggle = screen.getByTestId('device-start-details')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByTestId('device-start-log').textContent).toContain('Unable to boot')
    expect(screen.getByTestId('device-start-copy-log').getAttribute('aria-label')).toBe(
      'Copier la sortie'
    )
    expect(document.querySelector('.device-start.has-details')).not.toBeNull()
  })

  it('Xcode absent : « Obtenir Xcode (App Store) » ouvre la page de la boutique (C17)', async () => {
    const t = main({ catalog: tools({ tools: 'no-xcode', canOpenIde: false }) })
    show()
    await waitFor(() => expect(text()).toContain('Xcode n’est pas installé'))
    expect(primaries()).toHaveLength(1)
    fireEvent.click(screen.getByTestId('device-start-tool'))
    expect(t.deviceTools.open).toHaveBeenCalledWith('appStoreXcode')
    expect(screen.queryByTestId('device-start-button')).toBeNull()
  })

  it('Xcode pas sélectionné : la commande, « Ouvrir Xcode » (plein) et « Copier la commande », puis « Copié » (C18)', async () => {
    const command = "sudo xcode-select -s '/Applications/Xcode.app'"
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const t = main({ catalog: tools({ tools: 'xcode-not-selected', selectCommand: command }) })
    show()
    await waitFor(() => expect(text()).toContain('Xcode n’est pas sélectionné'))
    expect(screen.getByTestId('device-start-command').textContent).toBe(command)
    expect(primaries()).toHaveLength(1)
    fireEvent.click(screen.getByTestId('device-start-tool'))
    expect(t.deviceTools.open).toHaveBeenCalledWith('xcode')
    fireEvent.click(screen.getByTestId('device-start-copy-command'))
    expect(writeText).toHaveBeenCalledWith(command)
    await waitFor(() =>
      expect(screen.getByTestId('device-start-copy-command').textContent).toBe('Copié')
    )
  })

  it('`simctl` en erreur : ce qu’Xcode a répondu, « Ouvrir Xcode » en contour, « Détails » (C19)', async () => {
    main({
      catalog: tools({
        tools: 'error',
        said: 'Unable to locate device set.',
        detail: 'code=2: Unable to locate device set.'
      })
    })
    show()
    await waitFor(() => expect(text()).toContain('Les simulateurs ne répondent pas'))
    expect(text()).toContain('Xcode a répondu : Unable to locate device set.')
    expect(primaries()).toHaveLength(0)
    expect(screen.getByTestId('device-start-tool').className).toBe('btn')
    expect(screen.getByTestId('device-start-details')).toBeTruthy()
  })

  it('Xcode choisi entre-temps : la relecture légère le voit, le catalogue est relu (C22)', async () => {
    const t = main({
      state: { ...EMPTY, toolsMissing: true },
      catalog: tools({ tools: 'xcode-not-selected', selectCommand: 'x' })
    })
    show()
    await waitFor(() => expect(text()).toContain('Xcode n’est pas sélectionné'))
    t.setCatalog(CATALOG)
    t.push(EMPTY)
    await screen.findByTestId('device-start-picker')
    expect(text()).toContain('Aucun simulateur démarré')
  })
})

describe('outils Android absents, téléphone qui attend l’accord (fiche 324, C20)', () => {
  async function android(catalog: DeviceCatalog, sdk = true) {
    const api = {
      getState: vi.fn(async () => ({ conversationId: 'c1', device: null, screen: null, sdk })),
      onState: () => () => {},
      onFrame: () => () => {},
      onGesture: () => () => {},
      onRecordingEnded: () => () => {},
      onStreamEnded: () => () => {},
      startStream: vi.fn(async () => false),
      stopStream: vi.fn(async () => undefined),
      catalog: vi.fn(async () => catalog),
      boot: vi.fn(async () => true)
    }
    const deviceTools = { open: vi.fn(async () => undefined) }
    const conversations = {
      ...original.conversations,
      appTools: vi.fn(async () => ({ names: [], tokens: 0 }))
    }
    window.api = {
      ...original,
      android: api,
      conversations,
      deviceTools
    } as unknown as Window['api']
    const { AndroidTab } = await import('./AndroidTab')
    render(
      <Tooltip.Provider>
        <AndroidTab conversationId="c1" />
      </Tooltip.Provider>
    )
    return { deviceTools }
  }

  it('SDK absent : la phrase avec ANDROID_HOME, « Obtenir Android Studio » ouvre sa page web', async () => {
    const t = await android({ tools: 'no-sdk', devices: [], canOpenIde: false }, false)
    await waitFor(() => expect(text()).toContain('SDK Android introuvable'))
    expect(screen.getByTestId('device-start').querySelector('code')?.textContent).toBe(
      'ANDROID_HOME'
    )
    fireEvent.click(screen.getByTestId('device-start-tool'))
    expect(t.deviceTools.open).toHaveBeenCalledWith('androidStudioPage')
  })

  it('aucun AVD, Android Studio introuvable : aucun bouton (C20, C32)', async () => {
    await android({ tools: 'no-avd', devices: [], canOpenIde: false })
    await waitFor(() => expect(text()).toContain('Aucun appareil virtuel'))
    expect(screen.getByTestId('device-start').querySelectorAll('button')).toHaveLength(0)
  })

  it('téléphone non autorisé : avis au-dessus du choix, le sélecteur reste dessous', async () => {
    await android({
      tools: 'ok',
      canOpenIde: false,
      unauthorized: ['R5CT'],
      devices: [{ id: 'Pixel_9', name: 'Pixel 9', group: '', running: false, kind: 'phone' }]
    })
    await screen.findByTestId('device-start-unauthorized')
    expect(text()).toContain(
      '« R5CT » attend votre accordAcceptez le débogage USB sur le téléphone.'
    )
    expect(screen.getByTestId('device-start-picker')).toBeTruthy()
  })
})

describe('démarrage vu ailleurs (fiche 324, C10)', () => {
  const outside = (over: Partial<DeviceBoot> = {}): DeviceBoot => ({
    id: 'U2',
    name: 'iPhone 17 Pro',
    origin: 'outside',
    seenAt: Date.now() - 20_000,
    status: 'booting',
    canStop: false,
    ...over
  })

  it('« est en train de démarrer », « En démarrage depuis au moins 20 s », « Choisir un autre appareil » en contour', async () => {
    main({ state: { ...EMPTY, boot: outside() } })
    show()
    await waitFor(() => expect(text()).toContain('« iPhone 17 Pro » est en train de démarrer'))
    expect(text()).toContain('En démarrage depuis au moins 20 s.')
    expect(screen.queryByTestId('device-start-elapsed')).toBeNull()
    expect(screen.queryByTestId('device-start-stop')).toBeNull()
    const other = screen.getByTestId('device-start-other')
    expect(other.className).toBe('btn')
    expect(other.textContent).toBe('Choisir un autre appareil')
  })

  it('« Choisir un autre appareil » revient au choix sans rien arrêter, et y reste à la relecture', async () => {
    const t = main({ state: { ...EMPTY, boot: outside() } })
    show()
    fireEvent.click(await screen.findByTestId('device-start-other'))
    await screen.findByTestId('device-start-picker')
    expect(t.simulator.stopBoot).not.toHaveBeenCalled()
    // La relecture de 3 s ramène le même démarrage : le renvoi tient tant que son état ne change pas.
    t.push({ ...EMPTY, boot: outside() })
    expect(screen.getByTestId('device-start-picker')).toBeTruthy()
    t.push({ ...EMPTY, boot: outside({ status: 'timeout', canStop: true }) })
    await screen.findByTestId('device-start-wait-more')
  })

  it('Android `offline` depuis 60 s : « ne répond pas », la phrase sur adb, « Choisir un autre appareil »', async () => {
    main({
      state: {
        ...EMPTY,
        boot: outside({ id: 'emulator-5556', name: 'emulator-5556', unresponsive: true })
      }
    })
    show()
    await waitFor(() => expect(text()).toContain('« emulator-5556 » ne répond pas'))
    expect(text()).toContain('adb le voit sans pouvoir lui parler.')
    expect(screen.getByTestId('device-start-other')).toBeTruthy()
  })

  it('toujours pas prêt, vu ailleurs : « Attendre encore » et « Choisir un autre appareil », jamais « Arrêter » (décision du 2026-12-04)', async () => {
    main({
      state: {
        ...EMPTY,
        // Même si le main disait l'arrêt possible, l'écran ne le propose pas.
        boot: outside({ status: 'timeout', canStop: true, seenAt: Date.now() - 7 * 60_000 })
      }
    })
    show()
    await waitFor(() => expect(text()).toContain('Démarrage en cours depuis 7 min.'))
    expect(screen.queryByTestId('device-start-stop')).toBeNull()
    expect(screen.getByTestId('device-start-wait-more').className).toBe('btn primary')
    const other = screen.getByTestId('device-start-other')
    expect(other.className).toBe('btn')
    // Les deux sur la même rangée.
    expect(other.parentElement).toBe(screen.getByTestId('device-start-wait-more').parentElement)
    fireEvent.click(other)
    await screen.findByTestId('device-start-picker')
  })
})

describe('toujours pas prêt, démarré par une autre conversation (C11)', () => {
  it('Bobine l’a lancé : « Arrêter » reste proposé à tous après le délai', async () => {
    const boot: DeviceBoot = {
      id: 'U2',
      name: 'iPhone 17 Pro',
      origin: 'outside',
      startedAt: Date.now() - 6 * 60_000,
      status: 'timeout',
      canStop: true
    }
    main({ state: { ...EMPTY, boot } })
    show()
    await screen.findByTestId('device-start-wait-more')
    expect(screen.getByTestId('device-start-stop')).toBeTruthy()
    expect(screen.queryByTestId('device-start-other')).toBeNull()
  })
})

describe('revue de l’incrément 3 (fiche 324)', () => {
  it('vu ailleurs depuis moins d’une seconde : pas de « depuis au moins < 1 s » (B1)', async () => {
    const boot: DeviceBoot = {
      id: 'U2',
      name: 'iPhone 17 Pro',
      origin: 'outside',
      seenAt: Date.now(),
      status: 'booting',
      canStop: false
    }
    main({ state: { ...EMPTY, boot } })
    show()
    await screen.findByTestId('device-start-other')
    expect(text()).not.toContain('au moins')
    expect(text()).not.toContain('< 1')
  })

  it('« Copier la sortie » : une coche visible, puis l’étiquette revient (m7)', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const boot = booting({ status: 'failed', canStop: false, said: 'x', detail: 'sortie' })
    main({ state: { ...EMPTY, boot } })
    show()
    fireEvent.click(await screen.findByTestId('device-start-details'))
    const button = screen.getByTestId('device-start-copy-log')
    fireEvent.click(button)
    await waitFor(() => expect(button.getAttribute('data-copied')).toBe('true'))
    expect(button.getAttribute('aria-label')).toBe('Copié')
    await waitFor(() => expect(button.getAttribute('aria-label')).toBe('Copier la sortie'), {
      timeout: 3000
    })
  })

  it('« Copier la commande » : « Copié », puis l’étiquette revient (m7)', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    main({
      catalog: { tools: 'xcode-not-selected', devices: [], canOpenIde: true, selectCommand: 'x' }
    })
    show()
    const button = await screen.findByTestId('device-start-copy-command')
    fireEvent.click(button)
    await waitFor(() => expect(button.textContent).toBe('Copié'))
    await waitFor(() => expect(button.textContent).toBe('Copier la commande'), { timeout: 3000 })
  })

  it('deux relectures du catalogue qui se croisent : la plus récente l’emporte (m3)', async () => {
    const t = main({ catalog: { tools: 'no-xcode', devices: [], canOpenIde: false } })
    show()
    await waitFor(() => expect(text()).toContain('Xcode n’est pas installé'))
    // La première relecture répond après la seconde.
    let slow: (c: DeviceCatalog) => void = () => {}
    t.simulator.catalog.mockImplementationOnce(() => new Promise((r) => (slow = r)))
    t.simulator.catalog.mockImplementationOnce(async () => CATALOG)
    act(() => void window.dispatchEvent(new Event('focus')))
    act(() => void window.dispatchEvent(new Event('focus')))
    await screen.findByTestId('device-start-picker')
    await act(async () => slow({ tools: 'no-xcode', devices: [], canOpenIde: false }))
    expect(screen.getByTestId('device-start-picker')).toBeTruthy()
  })
})

describe('retour sur l’onglet pendant un démarrage (fiche 324, 2026-12-05)', () => {
  it('l’onglet remonté attend l’état réel : jamais le choix entre-temps, puis le démarrage et son vrai temps', async () => {
    const app = main({ state: { ...EMPTY, boot: booting({ startedAt: Date.now() - 20_000 }) } })
    const first = show()
    await waitFor(() => expect(text()).toMatch(/Démarrage de « iPhone 17 Pro »/))
    first.unmount()
    // Onglet Android, puis retour : l'état du main arrive tard (capture d'un écran pas encore prêt).
    let answer: (state: SimulatorState) => void = () => {}
    app.simulator.getState.mockImplementationOnce(
      () => new Promise<SimulatorState>((resolve) => (answer = resolve))
    )
    show()
    // En attendant l'état : l'attente visible (jamais un panneau vide), jamais le choix.
    expect(await screen.findByTestId('device-loading')).toBeTruthy()
    expect(screen.getByTestId('device-loading').getAttribute('role')).toBe('status')
    expect(screen.queryByTestId('device-start-button')).toBeNull()
    await act(async () => answer({ ...EMPTY, boot: booting({ startedAt: Date.now() - 21_000 }) }))
    await waitFor(() => expect(text()).toMatch(/Démarrage de « iPhone 17 Pro »/))
    expect(screen.getByTestId('device-start-elapsed').textContent).toMatch(/2[12]\s+s/)
    expect(screen.getByTestId('device-start-stop')).toBeTruthy()
  })
})

describe('onglet Android rouvert (fiche 324, revue 324-onglets)', () => {
  it('état pas encore lu : l’attente visible, jamais un panneau vide', async () => {
    const android = {
      getState: vi.fn(() => new Promise(() => {})),
      onState: () => () => {},
      onFrame: () => () => {},
      onGesture: () => () => {},
      onRecordingEnded: () => () => {},
      onStreamEnded: () => () => {}
    }
    window.api = { ...original, android } as unknown as Window['api']
    const { AndroidTab } = await import('./AndroidTab')
    render(
      <Tooltip.Provider>
        <AndroidTab conversationId="c1" />
      </Tooltip.Provider>
    )
    expect(await screen.findByTestId('device-loading')).toBeTruthy()
  })
})

describe('zone de l’écran sans image encore (fiche 324, revue 324-onglets-2)', () => {
  const booted: SimulatorState = {
    ...EMPTY,
    device: { udid: 'U2', name: 'iPhone 17 Pro', state: 'Booted', runtime: 'iOS 26.5' },
    screen: null,
    touch: false
  }

  it('écran pas encore mesuré : la roue dans la zone, sous la barre de l’appareil (m-7)', async () => {
    const app = main({ state: booted })
    app.simulator.screenshot.mockImplementation(() => new Promise(() => {}))
    show()
    await screen.findByTestId('simulator-tab')
    expect(
      screen.getByTestId('simulator-tab').querySelector('[data-testid=device-loading]')
    ).toBeTruthy()
    expect(screen.queryByTestId('device-unreadable')).toBeNull()
  })

  it('mesure ratée : une phrase courte à la place de la roue (m-1)', async () => {
    const app = main({ state: { ...booted, screenUnreadable: true } })
    app.simulator.screenshot.mockRejectedValue(new Error('Timeout waiting for screen surfaces'))
    show()
    const note = await screen.findByTestId('device-unreadable')
    expect(flat(note.textContent)).toBe('L’écran ne répond pas encore.')
    expect(note.getAttribute('role')).toBe('status')
    expect(screen.queryByTestId('device-loading')).toBeNull()
  })
})
