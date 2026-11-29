/**
 * Famille d'une conversation (fiche 228) : ses filles (fiche 097), leurs filles, et ce qu'il advient
 * d'elles quand la mère est supprimée ou archivée. Fonctions pures sur les enregistrements : le
 * gestionnaire les applique.
 */
import { t } from 'i18next'
import { descendants } from '@shared/children'
import type { FamilyMember } from '@shared/children'
import type { ConversationRecord } from './store'

type Linked = Pick<ConversationRecord, 'id' | 'startedFrom'>

export const memberOf = (
  record: Pick<ConversationRecord, 'id' | 'title' | 'startedFrom'>
): FamilyMember => ({
  id: record.id,
  title: record.title,
  motherId: record.startedFrom?.id ?? ''
})

export { descendants } from '@shared/children'

/**
 * Liens morts laissés par une version précédente (mère supprimée sans ses filles) : retirés des
 * enregistrements, pour qu'une fille ait une mère présente ou aucun lien. Rend les filles réparées.
 */
export function repairOrphans(records: readonly ConversationRecord[]): ConversationRecord[] {
  const ids = new Set(records.map((r) => r.id))
  const dead = (id: string | undefined) => id !== undefined && !ids.has(id)
  const orphans = records.filter((r) => dead(r.startedFrom?.id) || dead(r.archivedWith))
  for (const orphan of orphans) {
    if (dead(orphan.startedFrom?.id)) delete orphan.startedFrom
    if (dead(orphan.archivedWith)) delete orphan.archivedWith
  }
  return orphans
}

/**
 * Membres touchés quand `id` est archivée (`archived`) ou en sort : elle, puis sa descendance non
 * archivée ; en sortant, elle et les descendantes archivées avec elle (`archivedWith`), pas celles
 * archivées avant (fille fusionnée puis nettoyée, fiche 110).
 */
export function archiveMembers<
  R extends Linked & Pick<ConversationRecord, 'archived' | 'archivedWith'>
>(records: readonly R[], id: string, archived: boolean): R[] {
  const self = records.filter((r) => r.id === id)
  const family = descendants(records, id).reverse()
  return [
    ...self,
    ...family.filter((r) => (archived ? !r.archived : r.archived && r.archivedWith === id))
  ]
}

/**
 * Conversations touchées par l'archivage de `id` (ou sa sortie), vérifiées d'abord : archiver est
 * refusé (levé) si l'une répond encore, avant que quoi que ce soit change (fiche 301 : « Nettoyer »
 * vérifie avant de sortir la conversation de son worktree).
 */
export function archiveTargets<
  C extends {
    record: Linked & Pick<ConversationRecord, 'archived' | 'archivedWith' | 'title'>
    snapshot?: { status?: string } | undefined
  }
>(conversations: Iterable<C>, id: string, archived: boolean): C[] {
  const all = [...conversations]
  const byId = new Map(all.map((c) => [c.record.id, c]))
  const members = archiveMembers(
    all.map((c) => c.record),
    id,
    archived
  ).flatMap((r) => byId.get(r.id) ?? [])
  const busy = archived && members.find((c) => c.snapshot?.status === 'busy')
  if (busy) throw new Error(busyArchiveError(busy.record, id))
  return members
}

/** Archivage refusé : `record` répond encore (la conversation archivée, ou l'une de ses filles). */
export function busyArchiveError(
  record: Pick<ConversationRecord, 'id' | 'title'>,
  top: string
): string {
  return record.id === top
    ? t('conversations.error.busyArchive')
    : t('conversations.error.busyArchiveChild', { title: record.title })
}
