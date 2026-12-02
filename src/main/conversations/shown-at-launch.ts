/**
 * Conversation affichée au lancement (fiche 243) : la dernière affichée à la fermeture précédente,
 * si elle est encore dans l'historique, pas archivée, et son dossier toujours là (fiche 319) ;
 * sinon aucune (le gestionnaire ouvre alors une nouvelle conversation, comme avant). Un brouillon
 * n'est jamais retenu : il n'est pas enregistré.
 */
import { isDirectory } from '../agent/process-utils'
import type { Settings } from '../settings'
import { hasFolder, NO_FOLDER } from './agentless'
import type { ConversationRecord } from './store'

type Shown = Pick<ConversationRecord, 'id' | 'archived' | 'workspace' | 'space'> & {
  title?: string
}

/**
 * Dossier de la conversation disparu (fiche 319) : supprimé, déplacé, worktree nettoyé, disque
 * démonté. Une discussion (fiche 224) recrée le sien à l'envoi (fiche 272) : jamais disparu ici.
 */
export function folderGone(record: Pick<Shown, 'workspace' | 'space'>): boolean {
  return (
    record.space !== 'discussion' && hasFolder(record.workspace) && !isDirectory(record.workspace)
  )
}
type Overrides = { profileId?: string; workspace?: string }

/**
 * Conversation à rouvrir au lancement (`reopen`), ou rien : rien de retenu, plus dans l'historique,
 * archivée, ou un agent ou un dossier imposé (il gagne : nouvelle conversation avec). Son dossier
 * disparu (fiche 319) : rien non plus, et `folderGone` la nomme, pour l'avis du lancement.
 */
export function launchReopen(
  saved: string | undefined,
  records: Iterable<Shown>,
  overrides?: Overrides,
  gone: (record: Shown) => boolean = folderGone
): { reopen?: string; folderGone?: { title: string; workspace: string } } {
  if (!saved || imposed(overrides)) return {}
  for (const record of records) {
    if (record.id !== saved || record.archived) continue
    if (!gone(record)) return { reopen: record.id }
    return { folderGone: { title: record.title ?? '', workspace: record.workspace } }
  }
  return {}
}

/** Identifiant de la conversation à rouvrir (`launchReopen`), ou rien. */
export function conversationToReopen(
  saved: string | undefined,
  records: Iterable<Shown>,
  overrides?: Overrides,
  gone: (record: Shown) => boolean = folderGone
): string | undefined {
  return launchReopen(saved, records, overrides, gone).reopen
}

/**
 * Agent ou dossier imposé au lancement (`BOBINE_AGENT_PROFILE`, `BOBINE_WORKSPACE` : essais,
 * pilote) : il gagne sur la conversation retenue, une nouvelle conversation s'ouvre avec. Vide :
 * rien d'imposé.
 */
export function imposed(overrides: Overrides | undefined): boolean {
  return !!overrides?.profileId || !!overrides?.workspace
}

/** Ce qui est retenu de la conversation affichée : son identifiant, rien pour un brouillon. */
export function shownToRemember(shown: { record: { id: string }; draft: boolean } | undefined) {
  return shown && !shown.draft ? shown.record.id : undefined
}

/**
 * Agent et dossier de la nouvelle conversation du lancement (quand aucune n'est rouverte) : imposés
 * (essais), réglage « Nouvelle conversation », derniers choisis ; sinon aucun dossier, l'agent
 * attend le choix (premier lancement, fiche 093).
 */
export function launchDraftTarget(
  settings: Readonly<Settings>,
  options: { overrides?: Overrides; defaultWorkspace?: string }
): { profileId: string | undefined; wanted: string; fallback: string } {
  // Valeur vide : rien d'imposé (comme `imposed`).
  const overrides = imposed(options.overrides) ? options.overrides : undefined
  const defaults = settings.newConversation
  const fallback = options.defaultWorkspace ?? NO_FOLDER
  return {
    profileId: overrides?.profileId || defaults?.profileId || settings.profileId,
    wanted: overrides?.workspace || defaults?.workspace || settings.workspace || fallback,
    fallback
  }
}
