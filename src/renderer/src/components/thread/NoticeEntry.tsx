import {
  CircleCheck,
  CircleExclamationPoint,
  Info,
  Smartphone,
  TriangleExclamationPoint
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { NoticeLink as NoticeLinkTarget } from '@shared/agent'
import { translate } from '@shared/i18n/message'
import { noticeText, type TranscriptItem } from '@shared/transcript'
import { requestSettings } from '../../open-settings'
import { NoticeChooseModel } from './NoticeChooseModel'
import { NoticeRestart } from './NoticeRestart'

/** Avis de l'app qui renvoient au journal (fiche 194) : un lien « Afficher le journal ». */
const SHOW_LOG_NOTICES: ReadonlySet<string> = new Set(['appTools.serverDown'])

const NOTICE_ICONS = {
  info: Info,
  warning: TriangleExclamationPoint,
  error: CircleExclamationPoint,
  success: CircleCheck
} as const

/**
 * Un avis, dans le fil ou sur l'accueil d'une conversation qui n'a que des avis (chasse de la
 * 1.4) : sorti de `Transcript` pour servir aux deux.
 */
export function NoticeEntry({ item }: { item: Extract<TranscriptItem, { kind: 'notice' }> }) {
  const { t } = useTranslation()
  // Outils apparus avec un projet (fiche 241) : l'icône d'un appareil.
  const Icon = item.appTools ? Smartphone : NOTICE_ICONS[item.level]
  const text = noticeText(item)
  const block = !!item.title || text.includes('\n')
  return (
    <div
      className={`notice notice-${item.level}${block ? ' notice-block' : ''}${item.link ? ' notice-linked' : ''}`}
      data-testid={item.title ? 'notice-report' : item.appTools ? 'notice-app-tools' : undefined}
      data-family={item.appTools}
    >
      {item.level !== 'info' && <Icon size={15} />}
      {item.title ? (
        <div className="notice-body">
          <strong className="notice-title">{item.title}</strong>
          <span>{text}</span>
        </div>
      ) : (
        <span>
          {text}
          {item.link && <NoticeLink link={item.link} />}
        </span>
      )}
      {item.message && SHOW_LOG_NOTICES.has(item.message.key) && (
        <button className="link-button notice-action" onClick={() => void window.api.app.showLog()}>
          {t('errorBoundary.showLog')}
        </button>
      )}
      {item.action === 'restart-agent' && <NoticeRestart />}
      {item.action === 'choose-model' && <NoticeChooseModel />}
      {item.resolved && (
        <span className="notice-resolved" data-testid="notice-resolved">
          {translate(item.resolved)}
        </span>
      )}
    </div>
  )
}

/** Lien à la suite d'un avis (fiche 198) : ouvre la section des Réglages qu'il nomme. */
function NoticeLink({ link }: { link: NoticeLinkTarget }) {
  const { t } = useTranslation()
  return (
    <>
      {' '}
      <button
        type="button"
        className="link-button notice-link"
        data-testid="notice-link"
        onClick={() => requestSettings(link)}
      >
        {t('transcript.notice.diagnosticsLink')}
      </button>
    </>
  )
}
