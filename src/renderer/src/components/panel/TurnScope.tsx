import { FileDiff, LoaderCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { conversationChanges } from '@shared/changes'
import type { TranscriptItem } from '@shared/transcript'
import { commandsIn, lastTurn, turnMark } from '@shared/turns'
import { currentLocale } from '@shared/i18n/format'
import { fullTime, messageTime } from '../../time'
import '../../turn-scope.css'

export type ChangesScope = 'all' | 'turn'

/**
 * Le diff du tour (fiche 320) : « Toute la conversation | Ce tour ». Le choix n'est pas mémorisé
 * (il revient à « Toute la conversation » à chaque ouverture de la conversation). Ce tour : les
 * diffs des outils d'édition après le dernier message envoyé à l'agent, la même borne que le pied
 * du tour (`eachTurn`) ; ce qu'une commande a écrit n'y figure pas, et c'est dit.
 */
export function useTurnScope(items: readonly TranscriptItem[]) {
  const [scope, setScope] = useState<ChangesScope>('all')
  const turn = useMemo(() => lastTurn(items), [items])
  const changes = useMemo(() => (turn ? conversationChanges(turn.items) : []), [turn])
  const commands = useMemo(() => (turn ? commandsIn(turn.items) : 0), [turn])
  const mark = useMemo(() => turnMark(turn), [turn])
  // Un fichier de ce tour remis par « Annuler » (chasse 1.4, F8, F9).
  const restored = !!turn?.items.some((item) => item.kind === 'notice' && !!item.restored)
  return {
    scope: turn ? scope : ('all' as const),
    setScope,
    turn,
    mark,
    changes,
    commands,
    restored
  }
}

/** « 20:02 », « hier, 20:02 », ou la date et l'heure d'un autre jour (un seul format, N6). */
export function turnTime(
  at: number,
  yesterday: (time: string) => string,
  now = new Date()
): string {
  const date = new Date(at)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000)
  if (days === 1) {
    return yesterday(
      date.toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' })
    )
  }
  return messageTime(at, now)
}

/** La rangée du choix : le segmenté, et « depuis … » poussé à droite (origine en infobulle). */
export function TurnScopeBar({
  scope,
  onScope,
  turn,
  running
}: {
  scope: ChangesScope
  onScope: (scope: ChangesScope) => void
  turn: NonNullable<ReturnType<typeof lastTurn>>
  /** Un tour de l'agent est en cours. */
  running: boolean
}) {
  const { t } = useTranslation()
  const origin = !turn.from
    ? t('changes.turn.fromYou')
    : turn.from.kind === 'merge' || turn.from.kind === 'wake' || turn.from.kind === 'roundtable'
      ? t('changes.turn.fromBobine')
      : t('changes.turn.fromOther', { title: turn.from.title })
  const since = turn.sentAt
    ? t('changes.turn.since', {
        time: turnTime(turn.sentAt, (time) => t('changes.turn.yesterday', { time }))
      })
    : t('changes.turn.sinceLast')
  return (
    <div className="turn-scope" data-testid="turn-scope">
      <div className="segmented small" role="tablist" aria-label={t('changes.turn.scope.label')}>
        {(['all', 'turn'] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={scope === s}
            className={scope === s ? 'active' : ''}
            onClick={() => onScope(s)}
            data-testid={`turn-scope-${s}`}
          >
            {t(`changes.turn.scope.${s}`)}
          </button>
        ))}
      </div>
      {scope === 'turn' && (
        <span
          className="turn-since"
          title={turn.sentAt ? `${origin} · ${fullTime(turn.sentAt)}` : origin}
          data-testid="turn-since"
        >
          {running && (
            <LoaderCircle
              size={11}
              className="spin"
              aria-label={t('changes.turn.running')}
              role="img"
            />
          )}
          {since}
        </span>
      )}
    </div>
  )
}

/** La ligne grise des commandes du tour (seulement s'il y en a eu) ; sans git, sans lien. */
export function TurnCommands({
  count,
  onSeeGit
}: {
  count: number
  onSeeGit?: (() => void) | undefined
}) {
  const { t } = useTranslation()
  if (count === 0) return null
  return (
    <p className="turn-note" data-testid="turn-commands">
      {t('changes.turn.commands', { count })}
      {onSeeGit && (
        <>
          {' '}
          <button type="button" className="turn-link" onClick={onSeeGit} data-testid="turn-see-git">
            {t('changes.turn.seeGit')}
          </button>
        </>
      )}
    </p>
  )
}

/** Rien d'édité dans ce tour : l'attente (tour en cours) ou le bilan, et le retour au tout. */
export function TurnEmpty({
  running,
  restored = false,
  onSeeAll
}: {
  running: boolean
  /** Ce que le tour avait modifié a été remis : le dire, pas « rien modifié » (F9). */
  restored?: boolean
  onSeeAll?: (() => void) | undefined
}) {
  const { t } = useTranslation()
  return (
    <div className="side-panel-empty" data-testid="turn-empty">
      <FileDiff size={22} />
      <p>
        {t(
          running
            ? 'changes.turn.waiting'
            : restored
              ? 'changes.turn.allRestored'
              : 'changes.turn.none'
        )}
      </p>
      {onSeeAll && (
        <button type="button" className="turn-link" onClick={onSeeAll} data-testid="turn-see-all">
          {t('changes.turn.seeAll')}
        </button>
      )}
    </div>
  )
}

/** En tête de la vue Conversation (fiche 320) : le choix, puis, sous « Ce tour », les commandes. */
export function TurnHead({
  turnScope,
  running,
  onSeeGit
}: {
  turnScope: ReturnType<typeof useTurnScope>
  running: boolean
  onSeeGit?: (() => void) | undefined
}) {
  const { turn, scope } = turnScope
  if (!turn) return null
  return (
    <>
      <TurnScopeBar scope={scope} onScope={turnScope.setScope} turn={turn} running={running} />
      {scope === 'turn' && <TurnCommands count={turnScope.commands} onSeeGit={onSeeGit} />}
    </>
  )
}
