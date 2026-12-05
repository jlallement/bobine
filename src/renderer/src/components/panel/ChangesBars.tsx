import {
  MessageSquare,
  RefreshCw,
  ScanSearch,
  Send,
  SquareArrowUpRightExit,
  SquareTerminal,
  Trash2
} from 'lucide-react'
import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitChanges } from '@shared/changes'
import { Tip } from '../common/Menus'
import type { EditorAction } from '../../useEditor'

type View = 'conversation' | 'git' | 'children'

/**
 * Barre des vues de l'onglet Modifications : conversation, filles (seulement s'il y en a,
 * fiche 161), git (dépôt connu) ; branche en vue git, et « Actualiser ».
 */
export function ChangesViews({
  view,
  conversationCount,
  git,
  childCount,
  onChoose,
  onRefresh,
  onReview,
  editor,
  onShowTerminal
}: {
  view: View
  conversationCount: number
  git?: GitChanges
  childCount: number
  onChoose: (view: View) => void
  onRefresh: () => void
  /** « Faire relire… » (fiche 177) : seulement dans un dépôt git, hors de la vue des filles. */
  onReview?: (() => void) | undefined
  /** Vue Git (fiche 312, D6) : l'éditeur réglé ouvre le dossier ; sans éditeur, le terminal. */
  editor?: EditorAction | null
  onShowTerminal?: (() => void) | undefined
}) {
  const { t } = useTranslation()
  const stickyTop = useStickyTop()
  const tab = (id: View, label: string, count: number) => (
    <button
      role="tab"
      aria-selected={view === id}
      className={view === id ? 'active' : ''}
      onClick={() => onChoose(id)}
      data-testid={`changes-view-${id}`}
      // « Git » ouvre la vue Git : sa liste peut y prendre le clavier (fiche 327).
      data-opens-changes={id === 'git' || undefined}
    >
      {label} <span className="count">{count}</span>
    </button>
  )
  return (
    <div className="changes-bar" ref={stickyTop}>
      <div className="segmented" role="tablist">
        {tab('conversation', t('changes.view.conversation'), conversationCount)}
        {childCount > 0 && tab('children', t('changes.view.children'), childCount)}
        {/* Git en dernier : il n'apparaît qu'une fois le dépôt lu, sans décaler les autres. */}
        {/* Le total réel, même au-delà des 500 listés (seconde revue C, P). */}
        {git && tab('git', t('changes.view.git'), git.total ?? git.files.length)}
      </div>
      {/* Branche et actions ensemble, calées à droite ; trop étroit, elles passent à la ligne
          plutôt que de déborder du panneau (fiche 267 : « Actualiser » était hors du bord). */}
      <div className="changes-bar-actions">
        {view === 'git' && git?.branch && (
          <span className="changes-branch" title={`${git.branch} · ${git.root}`}>
            {git.branch}
          </span>
        )}
        {view === 'git' && git && editor && (
          <Tip label={t('editor.open', { editor: editor.name })}>
            <button
              className="icon-button small"
              aria-label={t('editor.open', { editor: editor.name })}
              onClick={() => editor.open('.')}
              data-testid="changes-editor"
            >
              <SquareArrowUpRightExit size={13} />
            </button>
          </Tip>
        )}
        {view === 'git' && git && !editor && onShowTerminal && (
          <Tip label={t('changes.git.openTerminal')}>
            <button
              className="icon-button small"
              aria-label={t('changes.git.openTerminal')}
              onClick={onShowTerminal}
              data-testid="changes-editor"
            >
              <SquareTerminal size={13} />
            </button>
          </Tip>
        )}
        {onReview && git && view !== 'children' && (
          // Libellé « Faire relire » quand la barre est assez large (fiche 265, revue UX) ; sinon
          // l'icône seule (fiche 177) : l'infobulle et le nom accessible disent « Faire relire… ».
          <Tip label={t('review.actionTip')}>
            <button
              className="btn ghost small changes-review"
              aria-label={t('review.action')}
              onClick={onReview}
              data-testid="changes-review"
            >
              <ScanSearch size={14} aria-hidden />
              <span className="changes-review-label" aria-hidden>
                {t('workCard.review')}
              </span>
            </button>
          </Tip>
        )}
        <Tip label={t('changes.refresh')}>
          <button
            className="icon-button small"
            aria-label={t('changes.refresh')}
            onClick={onRefresh}
          >
            <RefreshCw size={13} />
          </button>
        </Tip>
      </div>
    </div>
  )
}

/** Remarques en attente sur les diffs (fiche 085) : les effacer, ou les envoyer à l'agent. */
export function DiffNotesBar({
  count,
  onClear,
  onSend,
  fix = false
}: {
  count: number
  onClear: () => void
  onSend: () => void
  /** Toutes des remarques du Code reviewer : le même mot que sa carte (fiche 265, revue UX). */
  fix?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="diff-notes-bar" data-testid="diff-notes-bar">
      <MessageSquare size={14} />
      <span className="diff-notes-count">{t('diffNotes.count', { count })}</span>
      <span className="grow" />
      <Tip label={t('diffNotes.clear')}>
        <button
          className="icon-button small"
          aria-label={t('diffNotes.clear')}
          onClick={onClear}
          data-testid="diff-notes-clear"
        >
          <Trash2 size={13} />
        </button>
      </Tip>
      <button className="btn small primary" onClick={onSend} data-testid="diff-notes-send">
        <Send size={13} />
        {t(fix ? 'diffNotes.sendFix' : 'diffNotes.send')}
      </button>
    </div>
  )
}

/**
 * La hauteur de la barre collée en haut de l'onglet, posée en `--sticky-top` sur l'onglet : la
 * ligne d'un fichier déplié colle juste dessous (fiche 312, 2b ; une rangée ou deux selon la place).
 */
function useStickyTop() {
  const observer = useRef<ResizeObserver | null>(null)
  return useCallback((bar: HTMLDivElement | null) => {
    observer.current?.disconnect()
    observer.current = null
    const tab = bar?.parentElement
    if (!bar || !tab) return
    const set = () => tab.style.setProperty('--sticky-top', `${bar.offsetHeight}px`)
    set()
    if (typeof ResizeObserver === 'undefined') return
    observer.current = new ResizeObserver(set)
    observer.current.observe(bar)
  }, [])
}
