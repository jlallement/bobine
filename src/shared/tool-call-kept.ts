/**
 * Contenu et emplacements d'un `tool_call` reçu pour une carte qui existe déjà (fiche 203). La
 * demande d'autorisation peut atteindre le fil avant le `tool_call` qui l'a précédée : Bob 2.0.9
 * annonce son écriture sans le diff, que seule la demande porte. Un `tool_call` sans contenu (ou
 * sans emplacements) garde donc ceux de la carte ; s'il en a, ils remplacent les siens.
 */
import type { ToolCallContent, ToolCallLocation } from './acp-sdk.mts'
import type { TranscriptItem } from './transcript'

export function contentOrKept(
  update: {
    content?: ToolCallContent[] | null | undefined
    locations?: ToolCallLocation[] | null | undefined
  },
  known: TranscriptItem | undefined
): { content: ToolCallContent[]; locations: ToolCallLocation[] } {
  const tool = known?.kind === 'tool' ? known : undefined
  return {
    content: update.content?.length ? update.content : (tool?.content ?? []),
    locations: update.locations?.length ? update.locations : (tool?.locations ?? [])
  }
}

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>

/**
 * Image d'un outil de l'app que l'agent renvoie aussi dans le contenu de sa carte (OpenCode 2.3.0,
 * trace `opencode-2.3.0/outils-de-l-app.ndjson`) : déjà sous la carte (`images`, fiche 047), elle
 * n'est gardée qu'une fois (fiche 334) ; avant, le fil la gardait, l'affichait et l'écrivait deux
 * fois. Seules les images identiques à l'une de `images` quittent le contenu ; rien d'autre n'y est
 * touché.
 */
export function withoutEchoedImages(tool: ToolItem): ToolItem {
  if (!tool.images?.length) return tool
  const shown = new Set(tool.images.map((image) => image.data))
  const content = tool.content.filter(
    (c) => !(c.type === 'content' && c.content.type === 'image' && shown.has(c.content.data))
  )
  return content.length === tool.content.length ? tool : { ...tool, content }
}
