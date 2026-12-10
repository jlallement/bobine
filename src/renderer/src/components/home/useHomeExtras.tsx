import { useMemo, type ReactNode } from 'react'
import type { AgentSettingsView, ConversationSpace, ConversationSummary } from '@shared/agent'
import type { AttentionDetails, AttentionState } from '@shared/attention'
import { localDay } from '@shared/tips'
import { homeTipOfDay } from '../../home-tips'
import { AwayLine, awayGroups } from './AwayLine'
import { HomeTipLine } from './HomeTip'
import { appNow } from '../../clock'

/**
 * Lignes de l'accueil propres à la fiche 306, sorties d'`App.tsx` (plafond de lignes) :
 * « Pendant votre absence » sous la salutation, l'astuce du jour sous les suggestions.
 */
export function useHomeExtras(c: {
  list: readonly ConversationSummary[]
  attention: AttentionState
  /** Début de chaque attente (« Pendant votre absence » ouvre celle qui attend depuis le plus longtemps). */
  attentionDetails?: AttentionDetails | undefined
  activeId: string | null
  settings: Pick<AgentSettingsView, 'preferences' | 'quickEntry'> | null
  select: (id: string) => unknown
  space: ConversationSpace
  fill: (text: string) => void
  /** Juste après l'accueil du premier lancement : ses deux liens d'aide suffisent. */
  firstConversation: boolean
}): { away: ReactNode; tip: ReactNode } {
  const { list, attention, attentionDetails, activeId, space, settings, firstConversation } = c
  const groups = useMemo(
    () => awayGroups(list, attention, activeId, space, attentionDetails),
    [list, attention, attentionDetails, activeId, space]
  )
  const enabled = settings?.preferences.tipsEnabled ?? false
  const tip = useMemo(
    () =>
      enabled && !firstConversation && settings
        ? homeTipOfDay(
            {
              space,
              conversations: list,
              quickShortcut: settings.preferences.quickEntryShortcut,
              quickStatus: settings.quickEntry
            },
            localDay(appNow())
          )
        : undefined,
    [enabled, firstConversation, settings, space, list]
  )
  const { select, fill } = c
  return {
    away: <AwayLine groups={groups} onOpen={(id) => void select(id)} />,
    tip: tip ? <HomeTipLine tip={tip} fill={fill} /> : null
  }
}
