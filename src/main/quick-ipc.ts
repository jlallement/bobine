/**
 * Canaux IPC de la fenêtre rapide (fiches 062, 306), branchés par `ipc.ts` (sortis pour borner sa
 * taille, fiche 089) ; le contrat est dans `@shared/quick-ipc`.
 */
import { t } from 'i18next'
import { parseAttachments, type PromptAttachment } from '@shared/attachments'
import type { IpcHandlers } from '@shared/ipc'
import type { QuickEntryInfo } from '@shared/quick-entry'

type QuickChannel = Extract<keyof IpcHandlers, `quick:${string}`>

/** Fenêtre rapide (fiche 062, injectée : fenêtres, conversations). */
export interface QuickIpcDeps {
  info: () => QuickEntryInfo
  send: (text: string, attachments: PromptAttachment[]) => Promise<void>
  hide: () => void
  /** Ouvre la fenêtre rapide (fiche 306). */
  show?: () => void
  resize: (height: number) => void
}

/** Absente (essais, fenêtre non créée) : chaque canal refuse. */
export function quickHandlers(deps: QuickIpcDeps | undefined): Pick<IpcHandlers, QuickChannel> {
  const quick = (): QuickIpcDeps => {
    if (!deps) throw new Error(t('ipc.unavailable.quick'))
    return deps
  }
  return {
    'quick:info': () => quick().info(),
    'quick:send': async (text, attachments) => {
      if (typeof text !== 'string') throw new Error('Message invalide')
      const files = parseAttachments(attachments)
      if (!text.trim() && files.length === 0) throw new Error(t('ipc.emptyMessage'))
      await quick().send(text, files)
      return undefined
    },
    'quick:hide': () => {
      quick().hide()
      return undefined
    },
    'quick:show': () => {
      const open = quick().show
      if (!open) throw new Error(t('ipc.unavailable.quick'))
      open()
      return undefined
    },
    'quick:resize': (height) => {
      if (typeof height !== 'number' || !Number.isFinite(height)) {
        throw new Error('Paramètre invalide : height')
      }
      quick().resize(height)
      return undefined
    }
  }
}
