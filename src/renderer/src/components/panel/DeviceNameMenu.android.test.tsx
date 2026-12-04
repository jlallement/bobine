/**
 * Menu du nom et retour à l'ancien appareil sous Android (fiche 324, revue de l'incrément 4) : un
 * seul nom (I12), « Arrêter » jamais pour un téléphone branché (C27), démarrage d'un autre AVD vu
 * comme tel, échec d'un autre AVD qui ne remplace pas l'état de celui de la conversation.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AndroidState } from '@shared/android'
import type { DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import { AndroidTab } from './AndroidTab'

const original = window.api
const flat = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ')
afterEach(() => {
  window.api = original
})

const CATALOG: DeviceCatalog = {
  tools: 'ok',
  canOpenIde: true,
  devices: [
    {
      id: 'Pixel_9',
      name: 'Pixel 9 API 37',
      group: '',
      running: true,
      kind: 'phone',
      serial: 'emulator-5554'
    },
    { id: 'Pixel_Autre', name: 'Pixel Autre', group: '', running: false, kind: 'phone' },
    {
      id: 'R5CT',
      name: 'Galaxy S24',
      group: '',
      running: true,
      kind: 'phone',
      serial: 'R5CT',
      plugged: true
    }
  ]
}
const READY: AndroidState = {
  conversationId: 'c1',
  device: { serial: 'emulator-5554', name: 'Pixel_9', state: 'device' },
  displayName: 'Pixel 9 API 37',
  avd: 'Pixel_9',
  screen: null,
  sdk: true
}
const other = (status: DeviceBoot['status']): DeviceBoot => ({
  id: 'Pixel_Autre',
  name: 'Pixel Autre',
  origin: 'panel',
  startedAt: Date.now() - 3000,
  status,
  canStop: false,
  said: 'PANIC: Missing emulator engine program.'
})

function main(state: AndroidState = READY) {
  let listener: ((s: AndroidState) => void) | undefined
  let current = state
  const android = {
    getState: vi.fn(async () => current),
    onState: (l: (s: AndroidState) => void) => {
      listener = l
      return () => {}
    },
    onFrame: () => () => {},
    onStreamEnded: () => () => {},
    startStream: vi.fn(async () => false),
    stopStream: vi.fn(async () => undefined),
    screenshot: vi.fn(async () => ({ data: 'U0hPVA==', width: 412, height: 915 })),
    catalog: vi.fn(async () => CATALOG),
    boot: vi.fn(async () => true),
    stopBoot: vi.fn(async () => true),
    select: vi.fn(async () => true),
    shutdown: vi.fn(async () => true)
  }
  const conversations = {
    ...original.conversations,
    appTools: vi.fn(async () => ({ names: [] as string[], tokens: 0 }))
  }
  const agent = { ...original.agent, onEvent: () => () => {} }
  window.api = { ...original, android, conversations, agent } as unknown as Window['api']
  render(
    <Tooltip.Provider>
      <AndroidTab conversationId="c1" />
    </Tooltip.Provider>
  )
  return {
    android,
    push: (next: AndroidState) => {
      current = next
      act(() => listener?.(next))
    }
  }
}

async function openMenu() {
  fireEvent.keyDown(await screen.findByTestId('device-name'), { key: 'Enter' })
  return screen.findByTestId('device-name-menu')
}

describe('Android : un seul nom, celui d’Android Studio (I12, revue 324-4 M4)', () => {
  it('la barre et le menu disent « Pixel 9 API 37 », pas l’AVD brut', async () => {
    main()
    expect((await screen.findByTestId('device-name')).textContent).toBe('Pixel 9 API 37')
    await openMenu()
    expect(flat((await screen.findByTestId('device-name-stop')).textContent)).toBe(
      'Arrêter « Pixel 9 API 37 »'
    )
  })
})

describe('Android : « Arrêter » jamais pour un téléphone branché (C27)', () => {
  it('téléphone branché : pas d’« Arrêter »', async () => {
    main({
      ...READY,
      device: { serial: 'R5CT', name: 'Galaxy S24', state: 'device' },
      displayName: undefined,
      avd: undefined
    } as AndroidState)
    const menu = await openMenu()
    await waitFor(() => expect(menu.textContent).toContain('Démarrer un autre appareil'))
    expect(screen.queryByTestId('device-name-stop')).toBeNull()
  })
})

describe('Android : un autre AVD demandé depuis le menu (C26)', () => {
  it('son démarrage s’affiche alors que l’ancien émulateur est encore prêt', async () => {
    const t = main()
    await screen.findByTestId('device-name')
    t.push({ ...READY, avd: 'Pixel_Autre', boot: other('booting') })
    await screen.findByTestId('device-start')
    expect(screen.queryByTestId('device-name')).toBeNull()
  })

  it('arrêté depuis le menu après l’échec d’un autre : « est arrêté », pas l’ancien échec', async () => {
    const t = main()
    await screen.findByTestId('device-name')
    t.push({ ...READY, device: null, boot: other('failed') })
    await screen.findByTestId('device-start-button')
    expect(flat(screen.getByTestId('device-start').textContent)).toContain(
      '« Pixel 9 API 37 » est arrêté'
    )
    expect(flat(screen.getByTestId('device-start').textContent)).not.toContain('n’a pas démarré')
  })
})
