import { ChevronDown, ChevronRight, FolderOpen, SquareArrowUpRightExit, Undo2 } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import {
  MAX_DIFF_LINES,
  splitPath,
  type conversationChanges,
  type GitFileChange,
  type GitFileDiff,
  type TextChange
} from '@shared/changes'
import { DiffView, type DiffAnnotations, type DiffFocus } from '../thread/DiffView'
import { Tip } from '../common/Menus'
import { countText } from '@shared/i18n/format'
import { sizeText } from '../../acp-view'

/** Une ligne de la liste, quelle que soit la vue. */
export interface Row {
  key: string
  /** Chemin montré (relatif au dossier quand il y est). */
  path: string
  /** Chemin à ouvrir ; absent si le fichier est hors du dossier ou supprimé. */
  openable?: string
  badge?: { letter: string; label: string; tone: 'add' | 'mod' | 'del' }
  added: number | null
  removed: number | null
  /** Écrit sans diff connu (fiche 272) : ni totaux, ni annulation, une phrase à la place du diff. */
  unknown?: boolean
  /** Tout remis par « Annuler » (F8) : montré « remis », même après un rechargement. */
  restored?: boolean
}

/** Pastille d'un fichier dans la vue git ; son libellé : clé `changes.badge.<statut>`. */
export const GIT_BADGES: Record<
  GitFileChange['status'],
  Omit<NonNullable<Row['badge']>, 'label'>
> = {
  modified: { letter: 'M', tone: 'mod' },
  added: { letter: 'A', tone: 'add' },
  untracked: { letter: 'U', tone: 'add' },
  deleted: { letter: 'D', tone: 'del' },
  renamed: { letter: 'R', tone: 'mod' }
}

/**
 * Fichiers de l'onglet Modifications (fiche 021), vue conversation ou git : une ligne par fichier,
 * ses actions (annuler, ouvrir, afficher) et son diff déplié. Sorti de `ChangesTab` (fiche 161).
 */
export function ChangesFileList({
  view,
  rows,
  open,
  onToggle,
  reverted,
  reverting,
  setReverting,
  onRevert,
  onAct,
  conversation,
  gitDiffs,
  annotationsFor,
  focus,
  turn = false
}: {
  view: 'conversation' | 'git'
  /** « Ce tour » (fiche 320) : l'annulation porte sur ce tour, et ses textes le disent. */
  turn?: boolean
  rows: Row[]
  open: ReadonlySet<string>
  onToggle: (row: Row) => void
  reverted: ReadonlySet<string>
  reverting: string | null
  setReverting: (key: string | null) => void
  onRevert: (path: string) => void
  onAct: (action: 'open' | 'reveal', path: string) => void
  conversation: ReturnType<typeof conversationChanges>
  gitDiffs: Record<string, GitFileDiff | { error: string }>
  annotationsFor: (anchor: DiffAnnotations['anchor']) => DiffAnnotations | undefined
  /** Lignes d'un fichier à montrer dans la vue Git (remarque du Code reviewer, fiche 265). */
  focus?: ({ file: string } & DiffFocus) | undefined
}) {
  const { t } = useTranslation()
  return (
    <ul className="changes-list">
      {rows.map((row) => {
        const { dir, name } = splitPath(row.path)
        const expanded = open.has(row.key)
        // Remis dans son état d'avant la conversation (fiche 304) : la ligne le montre, le diff aussi.
        const putBack = view === 'conversation' && (reverted.has(row.key) || !!row.restored)
        return (
          <li
            key={row.key}
            className={`changes-file${putBack ? ' reverted' : ''}`}
            data-reverted={putBack ? 'true' : undefined}
            data-testid="changes-file"
          >
            <div className="changes-row">
              <button
                className="changes-toggle"
                onClick={() => onToggle(row)}
                aria-expanded={expanded}
                title={row.path}
              >
                {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                {row.badge && (
                  <span className={`changes-badge ${row.badge.tone}`} title={row.badge.label}>
                    {row.badge.letter}
                  </span>
                )}
                <span className="changes-name">{name}</span>
                <span className="changes-dir">{dir}</span>
              </button>
              <span className="changes-stats">
                {row.restored ? null : row.unknown ? (
                  <span className="muted">{t('changes.unknownBadge')}</span>
                ) : row.added === null ? (
                  <span className="muted">{t('changes.binaryBadge')}</span>
                ) : (
                  <>
                    <span className="diff-added">+{countText(row.added)}</span>{' '}
                    <span className="diff-removed">−{countText(row.removed ?? 0)}</span>
                  </>
                )}
              </span>
              {putBack && (
                <span className="muted changes-reverted" data-testid="changes-reverted">
                  {t('changes.reverted')}
                </span>
              )}
              {/* Actions de la ligne : au survol ou au clavier dans un panneau étroit (fiche 226). */}
              <span className="changes-actions">
                {view === 'conversation' && !row.unknown && !putBack && (
                  <Tip label={t('changes.revert')}>
                    <button
                      className={`icon-button small${reverting === row.key ? ' active' : ''}`}
                      aria-label={t('changes.revertLabel', { path: row.path })}
                      onClick={() => setReverting(reverting === row.key ? null : row.key)}
                      data-testid="changes-revert"
                    >
                      <Undo2 size={13} />
                    </button>
                  </Tip>
                )}
                <Tip label={t('changes.open')}>
                  <button
                    className="icon-button small"
                    aria-label={t('changes.openLabel', { path: row.path })}
                    disabled={!row.openable}
                    onClick={() => row.openable && onAct('open', row.openable)}
                    data-testid="changes-open"
                  >
                    <SquareArrowUpRightExit size={13} />
                  </button>
                </Tip>
                <Tip label={t('changes.reveal')}>
                  <button
                    className="icon-button small"
                    aria-label={t('changes.revealLabel', { path: row.path })}
                    disabled={!row.openable}
                    onClick={() => row.openable && onAct('reveal', row.openable)}
                  >
                    <FolderOpen size={13} />
                  </button>
                </Tip>
              </span>
            </div>
            {reverting === row.key && (
              <div className="changes-confirm" data-testid="changes-revert-ask">
                <span>
                  <Trans
                    t={t}
                    i18nKey={turn ? 'changes.revertAskTurn' : 'changes.revertAsk'}
                    values={{ name }}
                    components={{ strong: <strong /> }}
                  />
                  {conversation.find((f) => f.path === row.key)?.created
                    ? ` ${t(turn ? 'changes.revertCreatedTurn' : 'changes.revertCreated')}`
                    : ''}
                </span>
                <button
                  className="btn small primary"
                  onClick={(e) => {
                    // La confirmation se ferme : le focus reste sur la ligne, jamais dans la saisie.
                    rowToggle(e.currentTarget)?.focus()
                    onRevert(row.key)
                  }}
                  data-testid="changes-revert-confirm"
                >
                  {t('changes.revertConfirm')}
                </button>
                <button
                  className="btn small ghost"
                  onClick={(e) => {
                    rowToggle(e.currentTarget)?.focus()
                    setReverting(null)
                  }}
                  data-testid="changes-revert-keep"
                >
                  {t('changes.keep')}
                </button>
              </div>
            )}
            {expanded && (
              <div className="changes-diff" data-testid="changes-diff">
                {putBack ? (
                  <p className="muted changes-unknown" data-testid="changes-reverted-note">
                    {t(turn ? 'changes.revertedNoteTurn' : 'changes.revertedNote')}
                  </p>
                ) : view === 'conversation' && row.unknown ? (
                  <p className="muted changes-unknown" data-testid="changes-unknown">
                    {t('changes.unknownDiff')}
                  </p>
                ) : view === 'conversation' ? (
                  <ConversationDiffs
                    path={row.path}
                    diffs={conversation.find((f) => f.path === row.key)?.diffs ?? []}
                    annotate={(change) =>
                      annotationsFor({
                        view: 'conversation',
                        file: row.key,
                        path: row.path,
                        change
                      })
                    }
                  />
                ) : (
                  <GitDiff
                    path={row.path}
                    diff={gitDiffs[row.key]}
                    annotations={annotationsFor({
                      view: 'git',
                      file: row.key,
                      path: row.key
                    })}
                    focus={focus?.file === row.key ? focus : undefined}
                  />
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ConversationDiffs({
  path,
  diffs,
  annotate
}: {
  path: string
  diffs: TextChange[]
  /** Remarques du diff de chaque modification (rang 0, 1…). */
  annotate: (change: number) => DiffAnnotations | undefined
}) {
  const { t } = useTranslation()
  return (
    <>
      {diffs.map((change, i) => {
        const annotations = annotate(i)
        return (
          <div key={i}>
            {diffs.length > 1 && (
              <div className="changes-caption">
                {t('changes.changeOf', { index: i + 1, total: diffs.length })}
              </div>
            )}
            <DiffView
              path={path}
              oldText={change.oldText}
              newText={change.newText}
              bare
              {...(annotations ? { annotations } : {})}
            />
          </div>
        )
      })}
    </>
  )
}

export function GitDiff({
  path,
  diff,
  annotations,
  focus,
  onWhole
}: {
  path: string
  diff?: GitFileDiff | { error: string }
  annotations?: DiffAnnotations | undefined
  focus?: DiffFocus | undefined
  /** « Afficher quand même » un gros fichier (chasse 1.4, F11). */
  onWhole?: (() => void) | undefined
}) {
  const { t } = useTranslation()
  if (!diff) return <div className="changes-caption">{t('changes.loading')}</div>
  if ('error' in diff)
    return (
      <div className="browser-error" role="alert">
        {diff.error}
      </div>
    )
  if (diff.binary) return <div className="changes-caption">{t('changes.binary')}</div>
  if (diff.tooLarge) return <TooLarge diff={diff} onWhole={onWhole} />
  return (
    <DiffView
      path={path}
      oldText={diff.oldText}
      newText={diff.newText ?? ''}
      bare
      focus={focus}
      {...(annotations ? { annotations } : {})}
    />
  )
}

/**
 * Gros fichier au diff long (chasse 1.4, F11) : sa taille et la limite, puis « Afficher quand
 * même » tant qu'il reste sous la limite dure.
 */
function TooLarge({ diff, onWhole }: { diff: GitFileDiff; onWhole?: (() => void) | undefined }) {
  const { t } = useTranslation()
  const size = diff.size !== undefined ? sizeText(diff.size) : undefined
  return (
    <div className="changes-caption" data-testid="changes-too-large">
      {size === undefined
        ? t('changes.tooLarge')
        : diff.forcible
          ? diff.diffLines !== undefined
            ? t('changes.tooLargeDiff', {
                size,
                lines: countText(diff.diffLines),
                count: diff.diffLines,
                max: countText(MAX_DIFF_LINES)
              })
            : t('changes.tooLargeFile', { size })
          : t('changes.tooLargeHard', { size })}
      {diff.forcible && onWhole && (
        <>
          {' '}
          <button
            type="button"
            className="link-button"
            onClick={(e) => {
              // La phrase laisse la place au diff : le focus revient à la case du fichier (I5).
              e.currentTarget.closest('li')?.querySelector<HTMLElement>('.changes-check')?.focus()
              onWhole()
            }}
            data-testid="changes-show-whole"
          >
            {t('changes.showWhole')}
          </button>
        </>
      )}
    </div>
  )
}

/** Le bouton de la ligne d'un fichier, où rendre le focus quand sa confirmation se ferme. */
const rowToggle = (from: HTMLElement): HTMLElement | null =>
  from.closest('li')?.querySelector<HTMLElement>('.changes-toggle') ?? null
