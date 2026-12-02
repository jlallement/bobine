/**
 * Ce que la vue Git garde d'une conversation quand elle est démontée (chasse UX 1.4, F21) : passage
 * sur « Conversation », sur un autre onglet du panneau, panneau masqué puis rouvert. Les cases
 * cochées et les marques « apparu depuis » ; le message retouché est gardé à côté
 * (`useCommitMessage`). Perdu au rechargement de la fenêtre, comme le dernier commit.
 */
export interface GitViewMemory {
  checked: ReadonlySet<string>
  /** Les fichiers marqués « apparu depuis » au départ : ils le restent au retour (E3). */
  appeared: ReadonlySet<string>
}

const kept = new Map<string, GitViewMemory>()

export const viewMemoryOf = (conversationId: string): GitViewMemory | undefined =>
  kept.get(conversationId)

export function rememberViewMemory(conversationId: string, memory: GitViewMemory): void {
  if (memory.checked.size === 0 && memory.appeared.size === 0) kept.delete(conversationId)
  else kept.set(conversationId, memory)
}

/** Essais : chaque essai repart sans mémoire. */
export const forgetViewMemories = (): void => kept.clear()

/** Message retouché du pupitre, par conversation (F21). */
export interface KeptMessage {
  text: string
  during: boolean
  /** Les cochés au moment de la retouche. */
  files: string
}

const messages = new Map<string, KeptMessage>()

export const keptMessageOf = (key: string): KeptMessage | undefined => messages.get(key)

export function keepMessage(key: string, message: KeptMessage | null): void {
  if (message) messages.set(key, message)
  else messages.delete(key)
}

/** Rédaction par l'agent déjà reçue, par conversation : pas relancée (elle coûte) au retour. */
const drafts = new Map<string, unknown>()

export const keptDraftOf = <T>(key: string): T | undefined => drafts.get(key) as T | undefined

export function keepDraft(key: string, draft: unknown): void {
  if (draft) drafts.set(key, draft)
  else drafts.delete(key)
}

export const forgetMessages = (): void => {
  messages.clear()
  drafts.clear()
}
