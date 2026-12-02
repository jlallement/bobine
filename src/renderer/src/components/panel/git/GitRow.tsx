import { ChevronDown, ChevronRight, FolderOpen, SquareArrowUpRightExit } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitFileChange, GitFileDiff } from '@shared/changes'
import type { DiffNote } from '@shared/diff-notes'
import { dirOf, nameOf, sizeBar, stateOf } from '@shared/git-sections'
import { countText } from '@shared/i18n/format'
import { looksSecret } from '@shared/worktree-cycle'
import { Tip } from '../../common/Menus'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { GitDiff } from '../ChangesList'
import { MiddleCut } from './MiddleCut'

/** Gestes d'une ligne, stables (voir `GitList`) : ils lisent les dernières props au moment du geste. */
export interface RowActions {
  check: (path: string, on: boolean) => void
  toggle: (path: string) => void
  act: (action: 'open' | 'reveal', path: string) => void
  save: (path: string, note: DiffNote) => void
  remove: (path: string, id: string) => void
  whole: (path: string) => void
}

interface RowProps {
  file: GitFileChange
  tabbable: boolean
  mode: 'state' | 'folder'
  on: boolean
  expanded: boolean
  /** « Apparu depuis » (E3). */
  isNew: boolean
  /** Coché avec des marqueurs de conflit : « marqueurs ? », comme « secret ? ». */
  marked: boolean
  /** Diff du fichier, déplié seulement. */
  diff: GitFileDiff | { error: string } | undefined
  /**
   * Remarques sur ce diff (fiche 085), déplié seulement. Comparées par leur contenu ; ses rappels
   * ne sont pas lus (ceux de `RowActions` les remplacent).
   */
  annotations: DiffAnnotations | undefined
  focus: DiffFocus | undefined
  actions: RowActions
}

const sameFile = (a: GitFileChange, b: GitFileChange) =>
  a === b ||
  (a.path === b.path &&
    a.status === b.status &&
    a.added === b.added &&
    a.removed === b.removed &&
    a.from === b.from &&
    a.conflict === b.conflict)
const sameFocus = (a: DiffFocus | undefined, b: DiffFocus | undefined) =>
  a === b || (!!a && !!b && a.from === b.from && a.to === b.to && a.seq === b.seq)
const sameNotes = (a: DiffAnnotations | undefined, b: DiffAnnotations | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    a.anchor.view === b.anchor.view &&
    a.anchor.file === b.anchor.file &&
    a.anchor.path === b.anchor.path &&
    a.anchor.change === b.anchor.change &&
    a.notes.length === b.notes.length &&
    a.notes.every((n, i) => n === b.notes[i]))

/**
 * Une ligne de la vue Git, re-rendue seulement si ce qu'elle montre change (chasse 1.4, F14) :
 * déplier un petit fichier ne re-rend pas le diff de 10 000 lignes ouvert plus haut. Les nouvelles
 * listes du dépôt (« Actualiser ») gardent les lignes inchangées.
 */
export const Row = memo(
  RowView,
  (a, b) =>
    sameFile(a.file, b.file) &&
    a.tabbable === b.tabbable &&
    a.mode === b.mode &&
    a.on === b.on &&
    a.expanded === b.expanded &&
    a.isNew === b.isNew &&
    a.marked === b.marked &&
    a.diff === b.diff &&
    sameNotes(a.annotations, b.annotations) &&
    sameFocus(a.focus, b.focus) &&
    a.actions === b.actions
)

/**
 * Le diff d'une ligne, re-rendu seulement si son contenu change : cocher le fichier déplié ne
 * re-rend pas ses lignes. Les rappels des remarques passent par `RowActions` (jamais périmés).
 */
const RowDiff = memo(
  GitDiff,
  (a, b) =>
    a.path === b.path &&
    a.diff === b.diff &&
    sameFocus(a.focus, b.focus) &&
    sameNotes(a.annotations, b.annotations)
)

function RowView({
  file,
  tabbable,
  mode,
  on,
  expanded,
  isNew,
  marked,
  diff,
  annotations,
  focus,
  actions
}: RowProps) {
  const { t } = useTranslation()
  const name = nameOf(file.path)
  const dir = dirOf(file.path)
  const shown = file.from ? `${file.from} → ${file.path}` : file.path
  const bar = sizeBar(file.added, file.removed)
  const numbers =
    file.added === null
      ? t('changes.binaryBadge')
      : `+${countText(file.added)} −${countText(file.removed ?? 0)}`
  const word =
    mode === 'folder'
      ? file.status === 'renamed'
        ? 'renamed'
        : stateOf(file) === 'new'
          ? 'new'
          : stateOf(file) === 'deleted'
            ? 'deleted'
            : undefined
      : undefined
  const openable = file.status !== 'deleted'
  const secret = looksSecret(file.path)
  // Nom complet de la case, qui a le clavier (revue C, 3) : le fichier, son état, sa taille, ses
  // repères, et si son diff est déplié.
  const label = t('changes.git.rowLabel', {
    path: shown,
    state: t(`changes.badge.${file.status}`),
    stats: numbers,
    marks: [
      file.conflict ? t('changes.git.conflict') : '',
      marked ? t('changes.git.markers') : '',
      secret ? t('worktreeCycle.choose.secret') : '',
      isNew ? t('changes.git.appeared') : '',
      t(expanded ? 'changes.git.diffShown' : 'changes.git.diffHidden')
    ]
      .filter(Boolean)
      .join(', ')
  })
  return (
    <li
      className={`git-file${on ? ' on' : ''}${file.status === 'deleted' ? ' gone' : ''}`}
      data-testid="changes-file"
      data-path={file.path}
      data-checked={on || undefined}
    >
      <div className="git-row" data-path={file.path}>
        <input
          type="checkbox"
          className="changes-check"
          checked={on}
          tabIndex={tabbable ? 0 : -1}
          onFocus={(e) => {
            // Une seule case dans l'ordre de tabulation : celle qui a le clavier.
            const boxes =
              e.currentTarget.closest('.git-list')?.querySelectorAll('.git-row .changes-check') ??
              []
            boxes.forEach((b) => b.setAttribute('tabindex', b === e.currentTarget ? '0' : '-1'))
          }}
          onChange={(e) => actions.check(file.path, e.target.checked)}
          aria-label={label}
          aria-keyshortcuts="ArrowUp ArrowDown Space ArrowRight ArrowLeft"
          data-testid="changes-check"
        />
        <button
          type="button"
          className="git-chevron"
          tabIndex={-1}
          aria-expanded={expanded}
          aria-label={t('changes.git.showDiff', { path: file.path })}
          onClick={() => actions.toggle(file.path)}
          data-testid="changes-chevron"
        >
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <button
          type="button"
          className="git-name"
          tabIndex={-1}
          title={shown}
          onClick={() => actions.toggle(file.path)}
          data-testid="changes-name"
        >
          {name}
        </button>
        {mode === 'state' ? (
          <MiddleCut className="git-dir" text={dir} testid="changes-dir" />
        ) : (
          <span className="git-spacer" />
        )}
        {word && (
          <span className={`git-word ${word}`} data-testid="git-word">
            {t(`changes.git.word.${word}`)}
          </span>
        )}
        {file.conflict && (
          <span
            className="git-pill conflict"
            title={t('changes.git.conflictHint')}
            data-testid="git-conflict"
          >
            {t('changes.git.conflict')}
          </span>
        )}
        {marked && (
          <span
            className="git-pill secret"
            title={t('changes.git.markersHint')}
            data-testid="git-markers"
          >
            {t('changes.git.markers')}
          </span>
        )}
        {secret && (
          <span
            className="git-pill secret"
            title={t('worktreeCycle.choose.secretHint')}
            data-testid="git-secret"
          >
            {t('worktreeCycle.choose.secret')}
          </span>
        )}
        {isNew && (
          <span
            className="git-pill since"
            title={t('changes.git.appearedHint')}
            data-testid="git-appeared"
          >
            {t('changes.git.appeared')}
          </span>
        )}
        <span className="git-num" data-testid="git-num">
          {file.added === null ? (
            <span className="muted">{numbers}</span>
          ) : (
            <>
              <span className="diff-added">+{countText(file.added)}</span>{' '}
              <span className="diff-removed">−{countText(file.removed ?? 0)}</span>
            </>
          )}
        </span>
        <span className="git-bar" title={numbers} aria-hidden>
          {Array.from({ length: 5 }, (_, i) => (
            <i key={i} className={i < bar.added ? 'a' : i < bar.added + bar.removed ? 'd' : ''} />
          ))}
        </span>
      </div>
      {expanded && (
        <div className="changes-diff git-diff" data-testid="changes-diff">
          <div className="git-diff-path" data-testid="git-diff-path">
            <span className="git-diff-name">
              {shown}{' '}
              {file.added !== null && (
                <span className="git-nowrap">
                  <span className="diff-added">+{countText(file.added)}</span>{' '}
                  <span className="diff-removed">−{countText(file.removed ?? 0)}</span>
                </span>
              )}
            </span>
            {/* « Ouvrir » et « Finder » en tête du diff (revue C, 5) : la ligne ne cache rien. */}
            {openable && (
              <span className="git-diff-actions">
                <Tip label={t('changes.open')}>
                  <button
                    className="icon-button small"
                    aria-label={t('changes.openLabel', { path: file.path })}
                    onClick={() => actions.act('open', file.path)}
                    data-testid="changes-open"
                  >
                    <SquareArrowUpRightExit size={13} />
                  </button>
                </Tip>
                <Tip label={t('changes.reveal')}>
                  <button
                    className="icon-button small"
                    aria-label={t('changes.revealLabel', { path: file.path })}
                    onClick={() => actions.act('reveal', file.path)}
                  >
                    <FolderOpen size={13} />
                  </button>
                </Tip>
              </span>
            )}
          </div>
          <RowDiff
            path={file.path}
            diff={diff}
            annotations={
              annotations && {
                anchor: annotations.anchor,
                notes: annotations.notes,
                onSave: (note) => actions.save(file.path, note),
                onDelete: (id) => actions.remove(file.path, id)
              }
            }
            focus={focus}
            onWhole={() => actions.whole(file.path)}
          />
        </div>
      )}
    </li>
  )
}
