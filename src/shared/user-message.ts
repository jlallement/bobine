/**
 * Champs facultatifs d'un message de l'utilisateur, recopiés de l'évènement `user-message` dans
 * l'élément `user` du fil (fiches 040, 097, 126, 130, 263, 265) : seulement ceux qui sont là.
 */
import type { AgentEvent } from './agent'
import type { TranscriptItem } from './transcript'

type UserMessage = Extract<AgentEvent, { type: 'user-message' }>

export function userMessageFields(event: UserMessage) {
  return {
    ...(event.attachments?.length ? { attachments: event.attachments } : {}),
    ...(event.mode ? { mode: event.mode } : {}),
    ...(event.model ? { model: event.model } : {}),
    ...(event.at ? { at: event.at } : {}),
    ...(event.from ? { from: event.from } : {}),
    ...(event.compaction ? { compaction: true as const } : {}),
    ...(event.agentCommand ? { agentCommand: true as const } : {}),
    ...(event.about ? { about: event.about } : {})
  }
}

/**
 * Ce message de l'utilisateur a emporté ce que l'app joint au prochain message (échange d'avant une
 * bascule, nouvelles des filles, issues de la mémoire) : pas une compaction (fiche 272), pas une
 * commande de l'agent partie seule (fiche 351), qui le laissent au message suivant.
 */
export function carriedAppContext(item: TranscriptItem): boolean {
  return item.kind === 'user' && !item.compaction && !item.agentCommand
}
