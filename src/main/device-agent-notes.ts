/**
 * Ligne pour l'agent (fiche 324, C28, Q2) : quand l'utilisateur change l'appareil de la conversation
 * ou l'arrête depuis le panneau, le prochain résultat d'outil de cette famille commence par une
 * phrase qui le dit. Une seule fois ; le texte va à l'agent, il n'est pas traduit (ADR-0014).
 */
import type { AppTool } from './mcp/tools'

export class AgentNotes {
  private readonly notes = new Map<string, string>()

  set(conversationId: string, text: string): void {
    this.notes.set(conversationId, text)
  }

  take(conversationId: string): string | undefined {
    const text = this.notes.get(conversationId)
    this.notes.delete(conversationId)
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
