/**
 * Ligne pour l'agent (fiche 324, C28, Q2) : quand l'utilisateur change l'appareil de la conversation
 * ou l'arrête depuis le panneau, le prochain résultat d'outil de cette famille commence par une
 * phrase qui le dit. Une seule fois ; le texte va à l'agent, il n'est pas traduit (ADR-0014).
 */
import type { AppTool } from './mcp/tools'

export class AgentNotes {
  private readonly notes = new Map<string, string>()
  /** Appareil que l'agent connaît (avant la ligne en attente), par conversation. */
  private readonly known = new Map<string, string | undefined>()

  /**
   * L'appareil de la conversation est maintenant `id` (avant : `previous`). La ligne n'est posée que
   * si l'agent ne le connaît pas déjà : revenir à l'ancien appareil (échec, arrêt pendant le
   * démarrage) retire la ligne au lieu d'en écrire une seconde (revue de l'incrément 4, B2).
   */
  switched(conversationId: string, previous: string | undefined, id: string, text: string): void {
    if (!this.known.has(conversationId)) this.known.set(conversationId, previous)
    if (this.known.get(conversationId) === id) {
      this.notes.delete(conversationId)
      this.known.delete(conversationId)
      return
    }
    this.notes.set(conversationId, text)
  }

  /**
   * L'appareil de la conversation est arrêté. S'il est redémarré ensuite, l'agent l'apprend (son
   * état est perdu) ; s'il revient à l'appareil qu'il connaissait avant un changement, rien.
   */
  stopped(conversationId: string, text: string): void {
    if (!this.known.has(conversationId)) this.known.set(conversationId, undefined)
    this.notes.set(conversationId, text)
  }

  take(conversationId: string): string | undefined {
    const text = this.notes.get(conversationId)
    this.notes.delete(conversationId)
    this.known.delete(conversationId)
    return text
  }
}

/** Les outils d'une famille, dont le prochain résultat commence par la ligne en attente. */
export function withAgentNote(tools: AppTool[], take: () => string | undefined): AppTool[] {
  return tools.map((tool) => ({
    ...tool,
    call: async (args, context) => {
      const note = take()
      if (!note) return tool.call(args, context)
      try {
        const result = await tool.call(args, context)
        return { ...result, content: [{ type: 'text', text: `${note}\n` }, ...result.content] }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(`${note}\n${message}`)
      }
    }
  }))
}
