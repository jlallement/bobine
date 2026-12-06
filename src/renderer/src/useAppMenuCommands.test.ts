import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MenuCommand } from '@shared/shortcuts'
import { pagePanel } from './app-page-panel'
import { useAppMenuCommands } from './useAppMenuCommands'

const originalApi = window.api
let send: (command: MenuCommand) => void = () => {}
beforeEach(() => {
  window.api = {
    ...originalApi,
    app: {
      onCommand: (listener: (command: MenuCommand) => void) => {
        send = listener
        return () => {}
      }
    }
  } as unknown as Window['api']
})
afterEach(() => {
  window.api = originalApi
})

/** Panneau ouvert et agrandi, ses actions espionnées. */
function setup(page: 'activity' | 'scheduled' | null) {
  const panel = {
    open: true,
    maximized: true,
    changesOpen: false,
    update: vi.fn(),
    setMaximized: vi.fn(),
    toggleTerminal: vi.fn(),
    openChanges: vi.fn(),
    findInFile: () => false,
    filesCommands: { files: vi.fn(), 'files-tree': vi.fn() }
  }
  const files = { ...panel.filesCommands }
  renderHook(() =>
    useAppMenuCommands({
      c: { list: [], activeId: 'c1', select: vi.fn(), cancel: vi.fn() },
      spaces: { create: vi.fn(), choose: vi.fn() },
      dialogs: { openSearch: vi.fn(), setResuming: vi.fn(), setSettingsSection: vi.fn() },
      panel: panel as unknown as Parameters<typeof useAppMenuCommands>[0]['panel'],
      find: {
        find: { open: false },
        openFind: vi.fn(),
        threadFind: { next: vi.fn(), previous: vi.fn() }
      } as unknown as Parameters<typeof useAppMenuCommands>[0]['find'],
      startAside: vi.fn(),
      toggleSidebar: vi.fn(),
      activity: { open: page !== null, show: vi.fn() }
    })
  )
  const press = (...commands: MenuCommand[]) =>
    act(() => {
      for (const command of commands) send(command)
    })
  return { panel, files, press }
}

const PANEL_COMMANDS: MenuCommand[] = [
  'toggle-panel',
  'maximize-panel',
  'toggle-terminal',
  'show-changes',
  'files',
  'files-tree'
]

describe('panneau et pages de l’app (recette rc.2, D7, fiche 332)', () => {
  for (const page of ['activity', 'scheduled'] as const) {
    it(`${page} : panneau agrandi avant la page, la page n’est pas inerte ; ses raccourcis n’y font rien`, () => {
      const { panel, files, press } = setup(page)
      // La zone principale n'est inerte que pour un panneau agrandi et montré.
      expect(pagePanel(true, panel)).toEqual({ shown: false, maximized: false })
      press(...PANEL_COMMANDS)
      expect(panel.update).not.toHaveBeenCalled()
      expect(panel.setMaximized).not.toHaveBeenCalled()
      expect(panel.toggleTerminal).not.toHaveBeenCalled()
      expect(panel.openChanges).not.toHaveBeenCalled()
      expect(files.files).not.toHaveBeenCalled()
      expect(files['files-tree']).not.toHaveBeenCalled()
    })
  }

  it('dans une conversation : les raccourcis du panneau agissent, l’agrandi rend le fil inerte', () => {
    const { panel, files, press } = setup(null)
    expect(pagePanel(false, panel)).toEqual({ shown: true, maximized: true })
    press(...PANEL_COMMANDS)
    expect(panel.update).toHaveBeenCalledWith({ open: false })
    expect(panel.setMaximized).toHaveBeenCalledWith(false)
    expect(panel.toggleTerminal).toHaveBeenCalled()
    expect(panel.openChanges).toHaveBeenCalledWith('conversation')
    expect(files.files).toHaveBeenCalled()
    expect(files['files-tree']).toHaveBeenCalled()
  })
})
