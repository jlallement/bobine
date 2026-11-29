/**
 * Canaux IPC de la fenêtre rapide (fiches 062, 306), sortis de `ipc.ts` (taille bornée, fiche 089) :
 * le contrat `IpcInvokeContract` les reprend (`extends`), `IPC_CHANNELS` aussi.
 */
import type { PromptAttachment } from './attachments'
import type { QuickEntryInfo } from './quick-entry'

export interface QuickIpcContract {
  /** Fenêtre rapide (fiche 062) : où partira le message (réglages « Nouvelle conversation »). */
  'quick:info': { args: []; result: QuickEntryInfo }
  /** Envoie le message dans une nouvelle conversation et ouvre la fenêtre principale dessus. */
  'quick:send': { args: [text: string, attachments: PromptAttachment[]]; result: undefined }
  'quick:hide': { args: []; result: undefined }
  /** Ouvre la fenêtre rapide depuis l'app (« Essayer » de l'astuce du jour, fiche 306). */
  'quick:show': { args: []; result: undefined }
  /** Hauteur voulue par le contenu de la fenêtre rapide. */
  'quick:resize': { args: [height: number]; result: undefined }
}

export const QUICK_CHANNELS = [
  'quick:info',
  'quick:send',
  'quick:hide',
  'quick:show',
  'quick:resize'
] as const satisfies readonly (keyof QuickIpcContract)[]
