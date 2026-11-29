import type { AgentInfo } from '@shared/agent'
import type { AgentProfile } from './profiles'

/** Ce que l'instantané d'un hôte dit de son agent (sorti d'`agent-host.ts`, fiche 089). */
export function agentInfo(profile: AgentProfile, workspace: string): AgentInfo {
  return {
    profileId: profile.id,
    profileLabel: profile.label,
    // Un seul nom pour l'agent, partout : celui du profil (recette 0.11, C4), pas le titre
    // qu'il annonce à `initialize` (« Bob » pour le profil « IBM Bob »).
    agentName: profile.label,
    workspace,
    ...(profile.alwaysScope ? { alwaysScope: profile.alwaysScope } : {}),
    ...(profile.welcomeHint ? { welcomeHint: profile.welcomeHint } : {})
  }
}
