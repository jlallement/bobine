import { useRef, type ReactNode } from 'react'
import type { ConversationSummary } from '@shared/agent'
import type { AttentionState } from '@shared/attention'
import type { TranscriptItem } from '@shared/transcript'
import { useScrollbarGutter } from '../../useScrollbarGutter'
import { useThreadDockInset } from '../../useThreadDockInset'
import { PinnedPlan } from './PinnedPlan'
import { ScrollDownButton } from './ScrollDownButton'
import { DelegatedWorkCue } from './WorkCue'

/**
 * Bas de la conversation, sous le fil (sorti d'`App.tsx`, fiche 261) : la flèche « Aller en bas »
 * (fiche 050), le plan épinglé (fiche 077), la carte d'aparté, le repère des travaux qui ont répondu
 * hors de l'écran (fiche 261), puis la zone de saisie. Elle flotte au-dessus du bas du fil, qui
 * défile dessous (chasse 1.3, comme Claude Desktop) : sa hauteur est réservée en bas du fil.
 */
export function ThreadDock({
  conversationId,
  items,
  atBottom,
  onScrollDown,
  pinnedPlan,
  aside,
  composer,
  conversations,
  attention,
  scroller,
  onReveal,
  news
}: {
  conversationId: string | null
  items: readonly TranscriptItem[]
  atBottom: boolean
  onScrollDown: () => void
  pinnedPlan: Extract<TranscriptItem, { kind: 'plan' }> | undefined
  aside: ReactNode
  composer: ReactNode
  /** Conversations filles de celle-ci (liste des conversations), pour le repère. */
  conversations: readonly ConversationSummary[]
  attention: AttentionState
  /** Élément qui fait défiler le fil. */
  scroller: { readonly current: HTMLElement | null }
  /** Rendre un élément d'un long fil pas encore rendu (fiche 193). */
  onReveal: (itemId: number) => void
  /** Du nouveau plus bas depuis la position reprise au lancement (fiche 319). */
  news?: boolean
}) {
  // Même gouttière que le fil quand sa barre de défilement prend de la place (fiche 294).
  useScrollbarGutter(scroller)
  // Hauteur réservée en bas du fil, pour que sa fin reste atteignable au-dessus de la saisie.
  const dock = useRef<HTMLDivElement>(null)
  useThreadDockInset(dock, scroller)
  return (
    <div
      className="column thread-dock"
      style={{ width: '100%' }}
      ref={dock}
      data-testid="thread-dock"
    >
      <ScrollDownButton
        atBottom={atBottom}
        items={items}
        conversation={conversationId}
        onClick={onScrollDown}
        news={news ?? false}
      />
      {pinnedPlan && <PinnedPlan key={`tasks-${conversationId}`} entries={pinnedPlan.entries} />}
      {aside}
      <DelegatedWorkCue
        key={conversationId ?? ''}
        items={items}
        childConversations={conversations}
        attention={attention}
        scroller={scroller}
        onReveal={onReveal}
      />
      {composer}
    </div>
  )
}
