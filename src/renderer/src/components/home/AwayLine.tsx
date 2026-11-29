import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConversationSpace, ConversationSummary } from '@shared/agent'
import type { AttentionKind, AttentionState } from '@shared/attention'
import { inboxEntries } from '@shared/inbox'
import '../../home.css'

/** Ordre des parties de la ligne : ce qui bloque un agent, puis les erreurs, puis ce qui est à lire. */
const ORDER: readonly AttentionKind[] = ['request', 'error', 'done']

export interface AwayGroup {
  kind: AttentionKind
  count: number
  /** La conversation que le lien ouvre : la plus ancienne qui attend (comme la liste, fiche 149). */
  first: ConversationSummary
}

/**
 * « Pendant votre absence » (fiche 306) : ce qui attend dans les autres conversations de cet espace,
 * groupé par attente (fiche 024) ; rien si rien n'attend. Ni brouillon, ni archive, ni la
 * conversation ouverte, ni participant d'un tour de table (rangé sous sa conversation).
 */
export function awayGroups(
  conversations: readonly ConversationSummary[],
  attention: AttentionState,
  activeId: string | null,
  space: ConversationSpace
): AwayGroup[] {
  const shown = conversations.filter(
    (c) =>
      c.id !== activeId && !c.archived && !c.roundtable && (c.space ?? 'code') === space && !c.draft
  )
  const entries = inboxEntries(shown, attention)
  return ORDER.flatMap((kind) => {
    const of = entries.filter((e) => e.kind === kind)
    const first = of[0]
    return first ? [{ kind, count: of.length, first: first.conversation }] : []
  })
}

/** La ligne : « Pendant votre absence : 2 réponses à lire · 1 conversation vous attend ». */
export function AwayLine({
  groups,
  onOpen
}: {
  groups: readonly AwayGroup[]
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation()
  if (groups.length === 0) return null
  return (
    <p className="home-away" data-testid="home-away">
      <span className="home-away-label">{t('homeAway.label')}</span>
      {groups.map((group, i) => (
        <Fragment key={group.kind}>
          {i > 0 && (
            <span className="home-tip-sep" aria-hidden>
              ·
            </span>
          )}
          <button
            type="button"
            className="link-button home-away-link"
            title={t('homeAway.open', { title: group.first.title })}
            onClick={() => onOpen(group.first.id)}
            data-testid="home-away-link"
            data-kind={group.kind}
          >
            {t(`homeAway.${group.kind}`, { count: group.count })}
          </button>
        </Fragment>
      ))}
    </p>
  )
}
