/**
 * Canal IPC des hooks d'un agent (fiche 354), à part du contrat principal (`ipc.ts`, taille
 * bornée) : `IpcInvokeContract` le reprend, `IPC_CHANNELS` aussi. Lecture seule.
 */
import type { AgentHooksRead } from './agent-hooks'

export interface AgentHooksIpcContract {
  /**
   * Hooks actifs de l'agent de ce profil : réglages de l'utilisateur, du dossier de la conversation
   * active (choisi par le main, jamais par le renderer) et imposés s'ils se lisent.
   */
  'agentHooks:get': { args: [profileId: string]; result: AgentHooksRead }
}

export const AGENT_HOOKS_CHANNELS = ['agentHooks:get'] as const
