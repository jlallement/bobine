import { ChevronDown, ChevronRight, FolderOpen, SquareArrowUpRightExit } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitFileChange, GitFileDiff } from '@shared/changes'
import {
  bulkAllowed,
  nameOf,
  dirOf,
  sectionCheck,
  sizeBar,
  stateOf,
  type GitSection
} from '@shared/git-sections'
import { looksSecret } from '@shared/worktree-cycle'
import { countText } from '@shared/i18n/format'
import { Tip } from '../../common/Menus'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { GitDiff } from '../ChangesList'
import { MiddleCut } from './MiddleCut'

/** Ce que la liste montre et fait ; l'état vit dans `GitView`. */
export interface GitListProps {
  sections: GitSection<GitFileChange>[]
  mode: 'state' | 'folder'
  checked: ReadonlySet<string>
  onCheck: (paths: readonly string[], on: boolean) => void
  folded: ReadonlySet<string>
  onFold: (key: string) => void
  /** La liste s'arrête à 500 fichiers (E4) : plus aucun « tout ». */
  truncated: boolean
  /** Apparus depuis l'ouverture (E3). */
  appeared: ReadonlySet<string>
  open: ReadonlySet<string>
  onToggle: (path: string) => void
  gitDiffs: Record<string, GitFileDiff | { error: string }>
  annotationsFor: (path: string) => DiffAnnotations | undefined
  focus?: ({ file: string } & DiffFocus) | undefined
  onAct: (action: 'open' | 'reveal', path: string) => void
  /** ⌘↵ depuis la liste : committer les fichiers cochés. */
  onCommitKey: () => void
  /** Un tour écrit dans ce dossier (E1) : la raison ; les gestes groupés sont grisés (revue C, K). */
  locked?: string | undefined
}

/** Les lignes affichées, dans l'ordre : celles des sections dépliées. */
/**
 * Ce qu'un geste groupé coche (« Tout cocher », ⌘A, case de section) : les lignes affichées, sans
 * les fichiers « apparus depuis », à cocher un par un (revue B, 4).
 */
export const shownPaths = (
  sections: GitSection<GitFileChange>[],
  folded: ReadonlySet<string>,
  appeared: ReadonlySet<string>
) =>
  sections
    .filter((s) => !folded.has(s.key))
    .flatMap((s) => s.files.map((f) => f.path))
    .filter((path) => !appeared.has(path))

/**
 * Zone 3 de la vue Git (fiche 312, V1) : les sections (par état ou par dossier), leurs cases, et
 * les lignes. Au clavier : ↑ ↓ parcourir, Espace cocher, → ← déplier et replier le diff, ⌘A cocher
 * ce qui est affiché, ⌘↵ committer.
 */
export function GitList(props: GitListProps) {
  const { sections, folded, checked, onCheck, truncated } = props
  const { t } = useTranslation()
  const list = useRef<HTMLDivElement>(null)
  // Ce que le clavier vient de faire au diff, dit aux lecteurs d'écran (revue C, 3).
  const [said, setSaid] = useState('')
  const move = (from: HTMLElement, step: 1 | -1) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('.git-row') ?? [])]
    const at = rows.indexOf(from)
    rows[Math.min(rows.length - 1, Math.max(0, at + step))]
      ?.querySelector<HTMLElement>('.changes-check')
      ?.focus()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const mod = event.metaKey || event.ctrlKey
    if (mod && event.key === 'Enter') {
      event.preventDefault()
      props.onCommitKey()
      return
    }
    if (mod && (event.key === 'a' || event.key === 'A')) {
      // ⌘A : seulement les lignes affichées — sections dépliées, 500 premiers fichiers au plus
      // (D3, décision du 2026-12-01 : comme « Tout cocher »).
      if ((event.target as HTMLElement).closest('input[type="text"], textarea')) return
      event.preventDefault()
      // Au-delà de 500 fichiers, aucun « tout » (ADR-0081, E4) ; pendant un tour, non plus.
      if (!truncated && !props.locked) onCheck(shownPaths(sections, folded, props.appeared), true)
      return
    }
    const row = (event.target as HTMLElement).closest<HTMLElement>('.git-row')
    if (!row || event.altKey || mod) return
    const path = row.dataset.path ?? ''
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        move(row, event.key === 'ArrowDown' ? 1 : -1)
        break
      case ' ':
        // La case garde son propre Espace ; ailleurs sur la ligne, Espace coche aussi.
        if ((event.target as HTMLElement).matches('input')) return
        event.preventDefault()
        onCheck([path], !checked.has(path))
        break
      case 'ArrowRight':
        event.preventDefault()
        if (!props.open.has(path)) {
          props.onToggle(path)
          setSaid(t('changes.git.diffShownOf', { name: nameOf(path) }))
        }
        break
      case 'ArrowLeft':
        event.preventDefault()
        if (props.open.has(path)) {
          props.onToggle(path)
          setSaid(t('changes.git.diffHiddenOf', { name: nameOf(path) }))
        }
        break
    }
  }
  const first = sections.find((s) => !folded.has(s.key))?.files[0]?.path
  return (
    <div className="git-list" ref={list} onKeyDown={onKeyDown}>
      <span className="sr-only" aria-live="polite" data-testid="git-said">
        {said}
      </span>
      {sections.map((section) => (
        <Section key={section.key} section={section} {...props} firstPath={first} />
      ))}
    </div>
  )
}

function Section({
  section,
  firstPath,
  ...props
}: GitListProps & { section: GitSection<GitFileChange>; firstPath: string | undefined }) {
  const { t } = useTranslation()
  const { checked, onCheck, folded, onFold, truncated } = props
  const isFolded = folded.has(section.key)
  // Les gestes groupés ignorent les fichiers « apparus depuis » (revue B, 4).
  const bulk = { ...section, files: section.files.filter((f) => !props.appeared.has(f.path)) }
  const state = sectionCheck(bulk, checked)
  const allowed = bulkAllowed(isFolded, truncated) && bulk.files.length > 0 && !props.locked
  const paths = bulk.files.map((f) => f.path)
  const label =
    section.kind === 'state'
      ? t(`changes.git.section.${section.state ?? 'modified'}`)
      : section.dir || t('changes.git.root')
  const why = truncated
    ? t('changes.git.noAll')
    : props.locked
      ? props.locked
      : isFolded
        ? t('changes.git.unfoldToCheck')
        : bulk.files.length === 0
          ? t('changes.git.allAppearedHint')
          : undefined
  return (
    <section
      className={`git-section${section.kind === 'folder' ? ' folder' : ''}`}
      data-testid="git-section"
      data-key={section.key}
      data-folded={isFolded || undefined}
    >
      <div className="git-section-head">
        <input
          type="checkbox"
          className="changes-check"
          checked={state === 'all'}
          ref={(el) => {
            if (el) el.indeterminate = state === 'some'
          }}
          disabled={!allowed}
          title={why}
          aria-label={t('changes.git.checkSection', { name: label })}
          onChange={() => onCheck(paths, state !== 'all')}
          data-testid="git-section-check"
        />
        <button
          type="button"
          className="git-section-toggle"
          aria-expanded={!isFolded}
          onClick={() => onFold(section.key)}
          data-testid="git-section-toggle"
        >
          {isFolded ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
          {section.kind === 'folder' ? (
            <MiddleCut className="git-section-path" text={label} />
          ) : (
            <span className="git-section-label">{label}</span>
          )}
          <span className="git-section-count">{countText(section.files.length)}</span>
        </button>
        {/* Rien à cocher d'un geste (tout est « apparu depuis ») : pas de « cocher les 0 » (revue C, I). */}
        {!truncated && (paths.length > 0 || state === 'all') && (
          <button
            type="button"
            className="link-button git-quick"
            disabled={!allowed}
            title={why}
            onClick={() => onCheck(paths, state !== 'all')}
            data-testid="git-section-quick"
          >
            {state === 'all'
              ? t('changes.git.uncheckAll')
              : t('changes.git.checkAll', { count: paths.length })}
          </button>
        )}
      </div>
      {!isFolded && (
        <ul className="git-rows">
          {section.files.map((file) => (
            <Row key={file.path} file={file} {...props} tabbable={file.path === firstPath} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Row({
  file,
  tabbable,
  mode,
  checked,
  onCheck,
  appeared,
  open,
  onToggle,
  gitDiffs,
  annotationsFor,
  focus,
  onAct
}: GitListProps & { file: GitFileChange; tabbable: boolean }) {
  const { t } = useTranslation()
  const on = checked.has(file.path)
  const expanded = open.has(file.path)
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
  const isNew = appeared.has(file.path)
  // Nom complet de la case, qui a le clavier (revue C, 3) : le fichier, son état, sa taille, ses
  // repères, et si son diff est déplié.
  const label = t('changes.git.rowLabel', {
    path: shown,
    state: t(`changes.badge.${file.status}`),
    stats: numbers,
    marks: [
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
          onChange={(e) => onCheck([file.path], e.target.checked)}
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
          onClick={() => onToggle(file.path)}
          data-testid="changes-chevron"
        >
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <button
          type="button"
          className="git-name"
          tabIndex={-1}
          title={shown}
          onClick={() => onToggle(file.path)}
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
                    onClick={() => onAct('open', file.path)}
                    data-testid="changes-open"
                  >
                    <SquareArrowUpRightExit size={13} />
                  </button>
                </Tip>
                <Tip label={t('changes.reveal')}>
                  <button
                    className="icon-button small"
                    aria-label={t('changes.revealLabel', { path: file.path })}
                    onClick={() => onAct('reveal', file.path)}
                  >
                    <FolderOpen size={13} />
                  </button>
                </Tip>
              </span>
            )}
          </div>
          <GitDiff
            path={file.path}
            diff={gitDiffs[file.path]}
            annotations={annotationsFor(file.path)}
            focus={focus?.file === file.path ? focus : undefined}
          />
        </div>
      )}
    </li>
  )
}
