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
import { NoticeModelRetry, NoticeRestart, NoticeRetry } from './NoticeRestart'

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
export function NoticeEntry({
  item,
  retry
}: {
  item: Extract<TranscriptItem, { kind: 'notice' }>
  /** Dernier message de l'utilisateur, à renvoyer après une erreur (chasse 1.4, n° 12). */
  retry?: string
}) {
  const { t } = useTranslation()
  // Avis réglé (« Modèle choisi : … ») : une trace neutre, seulement sa phrase au passé (revue UI).
  if (item.resolved) {
    return (
      <div className="notice notice-closed" data-testid="notice-closed">
        <span>{translate(item.resolved)}</span>
      </div>
    )
  }
  // Outils apparus avec un projet (fiche 241) : l'icône d'un appareil.
  const Icon = item.appTools ? Smartphone : NOTICE_ICONS[item.level]
  const text = noticeText(item)
  const block = !!item.title || text.includes('\n')
  return (
    <div
      className={`notice notice-${item.level}${block ? ' notice-block' : ''}${item.link ? ' notice-linked' : ''}`}
      data-testid={
        item.title
          ? 'notice-report'
          : item.appTools
            ? 'notice-app-tools'
            : modelChanged(item)
              ? 'notice-model-changed'
              : undefined
      }
      // Modèle changé sur la carte d'un modèle refusé (spec v5 de la fiche 323) : annoncé.
      role={modelChanged(item) ? 'status' : undefined}
      data-family={item.appTools}
    >
      {item.level !== 'info' && <Icon size={15} />}
      {item.title ? (
        <div className="notice-body">
          <strong className="notice-title">{item.title}</strong>
          <span>{text}</span>
        </div>
      ) : (
        <span className="notice-text">
          {text}
          {/* Le choix sera repris : dit seulement là où un choix est offert (revue UI v2). */}
          {item.action === 'choose-model' && ` ${t('transcript.notice.carriesOver')}`}
          {item.link && <NoticeLink link={item.link} />}
        </span>
      )}
      {item.message && SHOW_LOG_NOTICES.has(item.message.key) && (
        <button className="link-button notice-action" onClick={() => void window.api.app.showLog()}>
          {t('errorBoundary.showLog')}
        </button>
      )}
      {item.action === 'restart-agent' && <NoticeRestart />}
      {item.action === 'retry-last' && retry !== undefined && <NoticeRetry text={retry} />}
      {item.action === 'model-retry' && <NoticeModelRetry text={retry} />}
      {item.action === 'choose-model' && <NoticeChooseModel />}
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
        {link === 'data'
          ? t('transcript.notice.trashLink')
          : t('transcript.notice.diagnosticsLink')}
      </button>
    </>
  )
}

/** Ligne « Modèle changé … » du fil (spec v5 de la fiche 323). */
const modelChanged = (item: Extract<TranscriptItem, { kind: 'notice' }>): boolean =>
  !!item.message?.key.startsWith('agentHost.modelChanged')
