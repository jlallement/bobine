import type { NarrationItem } from '@shared/narration'
import type { TerminalState } from '@shared/terminal-output'
import type { ThreadEntry } from '@shared/tool-groups'
import type { RespondPermission } from './ToolCall'
import { ToolGroup } from './ToolGroup'
import { ReplyFoot, type ReplyFootState } from './TurnSummary'

/**
 * Groupe d'outils dans le fil (fiches 047, 313). Un tour fini sur des commandes, sans texte final,
 * n'a pas de réponse : son bilan (fiche 261), porté par la dernière phrase du groupe, s'affiche
 * après le groupe (décision du tech lead, troisième passe de la 313, point 4).
 */
export function ToolGroupEntry({
  entry,
  live = false,
  terminals,
  onRespond,
  feet,
  onOpenChanges
}: {
  entry: Extract<ThreadEntry, { kind: 'tools' }>
  /** Le dernier groupe du fil, pendant le tour. */
  live?: boolean
  terminals: Record<string, TerminalState>
  onRespond: RespondPermission
  feet: ReadonlyMap<number, ReplyFootState>
  onOpenChanges: (() => void) | undefined
}) {
  const footed = entry.members.findLast(
    (member): member is NarrationItem => member.kind !== 'tool' && feet.has(member.id)
  )
  const foot = footed && feet.get(footed.id)
  const group = (
    <ToolGroup
      items={entry.items}
      members={entry.members}
      live={live}
      terminals={terminals}
      onRespond={onRespond}
    />
  )
  if (!footed || !foot) return group
  const text = footed.text
  return (
    <>
      {group}
      <div className="msg-agent-group plan-foot">
        <ReplyFoot
          foot={foot}
          text={() => text}
          at={footed.kind === 'agent' ? footed.at : undefined}
          onOpenChanges={onOpenChanges}
        />
      </div>
    </>
  )
}
