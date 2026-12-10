/**
 * Canal IPC des hooks d'un agent (fiche 354), en lecture seule. Le profil vient du renderer :
 * vérifié ici ; le dossier lu est celui de la conversation active, choisi par le main.
 */
import type { AgentHooksRead } from '@shared/agent-hooks'
import type { IpcHandlers } from '@shared/ipc'
import type { AgentProfile } from '../agent/profiles'

export function agentHooksHandlers(
  profiles: () => readonly Pick<AgentProfile, 'id' | 'hooks'>[],
  locations: () => { home: string; workspace?: string }
): Pick<IpcHandlers, 'agentHooks:get'> {
  return {
    'agentHooks:get': async (profileId): Promise<AgentHooksRead> => {
      if (typeof profileId !== 'string' || !profileId) {
        throw new Error('Paramètre invalide : profileId')
      }
      const source = profiles().find((p) => p.id === profileId)?.hooks
      if (!source) return { ok: false, error: { code: 'unsupported' } }
      return source.read(locations())
    }
  }
}
