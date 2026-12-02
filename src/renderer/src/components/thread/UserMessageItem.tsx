import { BellRing, FileText, GitBranch, Pencil, RotateCcw, Split } from 'lucide-react'
import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { stripAppContext } from '@shared/app-context'
import { originKey, type MessageOrigin as MessageOriginType } from '@shared/children'
import { splitRoleBrief } from '@shared/roles'
import type { TranscriptItem } from '@shared/transcript'
import { CopyButton } from '../common/CopyButton'
import { ContextIcon } from '../composer/ContextIcon'
import { PastedTextDialog, PastedTextLabel } from '../composer/PastedText'
import { RoleBriefFold } from '../roles/RoleWork'
import { isComposing } from '../../ime'
import { ZoomableImage } from './ImageZoom'
import { MessageTime } from './MessageTime'

/**
 * Message de l'utilisateur (modifiable, fiche 023) ou début d'une branche. Sans `onEdit`, en
 * lecture seule.
 */
export const MessageItem = memo(function MessageItem({
  item,
  last,
  arrive = false,
  busy = false,
  refused = false,
  onEdit,
  onOpenConversation
}: {
  item: Extract<TranscriptItem, { kind: 'user' | 'branch' }>
  last: boolean
  /** Message tout juste envoyé : il se pose (fiche 311, 6). */
  arrive?: boolean
  busy?: boolean
  refused?: boolean
  onEdit?: (itemId: number, text: string) => void
  onOpenConversation?: (id: string) => void
}) {
  const { t } = useTranslation()
  const actions = onEdit && onOpenConversation ? { busy, onEdit, onOpenConversation } : undefined
  const [editing, setEditing] = useState<string | null>(null)
  if (item.kind === 'branch') {
    const files =
      item.restored > 0 ? ` ${t('transcript.branch.restored', { count: item.restored })}` : ''
    const skipped =
      item.skipped > 0 ? ` ${t('transcript.branch.skipped', { count: item.skipped })}` : ''
    return (
      <div className="branch-banner" data-testid="branch-banner">
        <GitBranch size={14} />
        <span>
          {/* Titre de l'original : jamais ce que l'app a joint au message (fiche 125). */}
          {/* Branche du premier message : rien n'est repris au-dessus (chasse 1.4, n° 10). */}
          {t(item.first ? 'transcript.branch.bannerFirst' : 'transcript.branch.banner', {
            title: stripAppContext(item.fromTitle) ?? item.fromTitle
          })}
          {files}
          {skipped}
        </span>
        {actions && (
          <button
            className="link-button"
            onClick={() => actions.onOpenConversation(item.fromId)}
            data-testid="branch-original"
          >
            {t('transcript.branch.original')}
          </button>
        )}
      </div>
    )
  }
  if (editing !== null && actions) {
    const submit = () => {
      if (!editing.trim() && !item.attachments?.length) return
      actions.onEdit(item.id, editing)
      setEditing(null)
    }
    return (
      <div className="msg-user-group editing" data-testid="message-editor">
        <textarea
          className="msg-user-edit"
          autoFocus
          value={editing}
          // Hauteur du texte, lignes repliées comprises (`field-sizing`, chasse 1.4, n° 10).
          onChange={(e) => setEditing(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
            if (e.key === 'Escape' && !isComposing(e)) setEditing(null)
          }}
          data-testid="message-edit-input"
        />
        <div className="msg-user-edit-actions">
          <span className="muted">{t('transcript.edit.hint')}</span>
          <button className="btn small ghost" onClick={() => setEditing(null)}>
            {t('common.cancel')}
          </button>
          <button
            className="btn small primary"
            disabled={actions.busy || (!editing.trim() && !item.attachments?.length)}
            onClick={submit}
            data-testid="message-edit-send"
          >
            {t('transcript.edit.send')}
          </button>
        </div>
      </div>
    )
  }
  // Message d'une autre conversation (fiche 097) : ni « Modifier » ni « Réessayer ».
  if (item.from?.kind === 'wake') return <WakeLine at={item.at} />
  // Consigne de conflit envoyée par Bobine (fiche 301) : sa provenance, la consigne repliée — pas une
  // bulle de l'utilisateur, ni un texte anglais déplié dans une interface française.
  if (item.from?.kind === 'merge') {
    return (
      <div className="msg-user-group" data-testid="user-message" data-item-id={item.id}>
        <MessageOrigin from={item.from} onOpen={actions?.onOpenConversation} />
        <details className="merge-instruction" data-testid="merge-instruction">
          <summary>{t('children.from.mergeShow')}</summary>
          <UserMessage item={item} />
        </details>
      </div>
    )
  }
  const own = actions && !item.from ? actions : undefined
  return (
    <div
      className={arrive ? 'msg-user-group arrive' : 'msg-user-group'}
      data-testid="user-message"
      data-item-id={item.id}
    >
      {item.from && <MessageOrigin from={item.from} onOpen={actions?.onOpenConversation} />}
      <UserMessage item={item} />
      <div className="msg-user-actions">
        {item.at && <MessageTime at={item.at} />}
        {copiedText(item) !== undefined && (
          <CopyButton
            text={() => copiedText(item) ?? ''}
            label={t('transcript.copyMessage')}
            testId="copy-message"
          />
        )}
        {/* Branche (fiche 023) : nom distinct du « Réessayer » d'une carte (fiche 210). */}
        {own && !own.busy && last && !refused && (
          <button
            className="icon-button small"
            title={t('transcript.retryBranch')}
            aria-label={t('transcript.retryBranch')}
            onClick={() => own.onEdit(item.id, item.text)}
            data-testid="message-retry"
          >
            <RotateCcw size={13} />
          </button>
        )}
        {own && !own.busy && (
          <button
            className="icon-button small"
            title={t('transcript.edit.action')}
            aria-label={t('transcript.edit.action')}
            onClick={() => setEditing(item.text)}
            data-testid="message-edit"
          >
            <Pencil size={13} />
          </button>
        )}
      </div>
    </div>
  )
})

/**
 * Provenance d'un message venu d'une autre conversation (fiche 097) : « De la conversation mère »,
 * « De la conversation fille « … » », avec un lien vers elle.
 */
function MessageOrigin({
  from,
  onOpen
}: {
  from: Extract<MessageOriginType, { id: string }>
  onOpen?: ((id: string) => void) | undefined
}) {
  const { t } = useTranslation()
  const label = t(originKey(from), { title: from.title })
  return (
    <div className="msg-origin" data-testid="message-origin" data-origin={from.kind}>
      <Split size={12} />
      {onOpen ? (
        <button className="link-button" onClick={() => onOpen(from.id)}>
          {label}
        </button>
      ) : (
        <span>{label}</span>
      )}
    </div>
  )
}

/** Réveil groupé de la mère (fiche 097) : une ligne de l'app, pas une bulle. */
function WakeLine({ at }: { at?: number | undefined }) {
  const { t } = useTranslation()
  return (
    <div className="subtask-launch wake-line" data-testid="wake-message">
      <BellRing size={14} />
      <span>{t('children.from.wake')}</span>
      {at && <MessageTime at={at} />}
    </div>
  )
}

/**
 * Ce que « Copier le message » met dans le presse-papiers (fiche 156) : le texte affiché, puis
 * les textes collés en pièce jointe (fiche 155) ; `undefined` s'il n'y a rien à copier (pas de
 * bouton).
 */
function copiedText(item: Extract<TranscriptItem, { kind: 'user' }>): string | undefined {
  const pasted = (item.attachments ?? []).flatMap((a) => (a.kind === 'text' ? [a.text] : []))
  const parts = [item.text, ...pasted].filter((part) => !!part)
  return parts.length > 0 ? parts.join('\n\n') : undefined
}

export function UserMessage({ item }: { item: Extract<TranscriptItem, { kind: 'user' }> }) {
  // Texte collé ouvert en aperçu (fiche 155).
  const [reading, setReading] = useState<number | null>(null)
  const read = reading === null ? undefined : item.attachments?.[reading]
  // Fille d'un rôle (fiche 223) : la consigne du rôle, jointe après la demande, repliée.
  const { request, brief } = splitRoleBrief(item.text)
  return (
    <>
      {item.attachments && item.attachments.length > 0 && (
        <div className="msg-attachments" data-testid="msg-attachments">
          {item.attachments.map((a, i) =>
            a.kind === 'text' ? (
              <button
                key={i}
                type="button"
                className="attachment file attachment-open attachment-text"
                title={a.text.slice(0, 200)}
                onClick={() => setReading(i)}
              >
                <PastedTextLabel name={a.name} text={a.text} />
              </button>
            ) : a.kind === 'image' ? (
              <ZoomableImage key={i} image={a} className="msg-image" alt={a.name} />
            ) : (
              <span
                key={i}
                className="attachment file"
                title={a.kind === 'context' ? `@${a.source}` : (a.path ?? a.name)}
              >
                {a.kind === 'context' ? <ContextIcon source={a.source} /> : <FileText size={14} />}
                <span>{a.name}</span>
              </span>
            )
          )}
        </div>
      )}
      {request && <div className="msg-user">{request}</div>}
      {brief !== undefined && <RoleBriefFold brief={brief} />}
      {read?.kind === 'text' && (
        <PastedTextDialog name={read.name} text={read.text} onClose={() => setReading(null)} />
      )}
    </>
  )
}
