import { ChevronDown, ChevronRight } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitFileChange, GitFileDiff } from '@shared/changes'
import { bulkAllowed, nameOf, sectionCheck, type GitSection } from '@shared/git-sections'
import { countText } from '@shared/i18n/format'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { MiddleCut } from './MiddleCut'
import { Row, type RowActions } from './GitRow'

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
  /** « Afficher quand même » un gros fichier (chasse 1.4, F11). */
  onWhole?: ((path: string) => void) | undefined
  /** Cochés qui portent des marqueurs de conflit (« marqueurs ? »). */
  marked?: ReadonlySet<string> | undefined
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
  // Gestes des lignes, stables d'un rendu à l'autre (chasse 1.4, F14) : une ligne ne se re-rend que
  // si ce qu'elle montre change ; ils lisent les dernières props au moment du geste.
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  const actions = useMemo<RowActions>(
    () => ({
      check: (path, on) => latest.current.onCheck([path], on),
      toggle: (path) => latest.current.onToggle(path),
      act: (action, path) => latest.current.onAct(action, path),
      save: (path, note) => latest.current.annotationsFor(path)?.onSave(note),
      remove: (path, id) => latest.current.annotationsFor(path)?.onDelete(id),
      whole: (path) => latest.current.onWhole?.(path)
    }),
    []
  )
  const first = sections.find((s) => !folded.has(s.key))?.files[0]?.path
  // Clavier dès l'ouverture (fiche 327, inc. 1) : la première ligne prend le focus dès que la liste
  // en a une, une seule fois par ouverture de la vue, sauf si l'on écrit déjà dans un champ.
  const focusedOnce = useRef(false)
  useEffect(() => {
    if (focusedOnce.current || !first) return
    focusedOnce.current = true
    const active = document.activeElement
    if (active?.closest('input:not([type="checkbox"]), textarea, [contenteditable="true"]')) return
    list.current?.querySelector<HTMLElement>('.git-row .changes-check')?.focus()
  }, [first])
  return (
    <div className="git-list" ref={list} onKeyDown={onKeyDown}>
      <span className="sr-only" aria-live="polite" data-testid="git-said">
        {said}
      </span>
      {sections.map((section) => (
        <Section
          key={section.key}
          section={section}
          {...props}
          firstPath={first}
          actions={actions}
        />
      ))}
    </div>
  )
}

function Section({
  section,
  firstPath,
  actions,
  ...props
}: GitListProps & {
  section: GitSection<GitFileChange>
  firstPath: string | undefined
  actions: RowActions
}) {
  const { t } = useTranslation()
  const { checked, onCheck, folded, onFold, truncated } = props
  const isFolded = folded.has(section.key)
  // Les gestes groupés ignorent les fichiers « apparus depuis » (revue B, 4).
  // Ni un conflit, qui ne se committe pas (fiche 327, inc. 1).
  const bulk = {
    ...section,
    files: section.files.filter((f) => !props.appeared.has(f.path) && !f.conflict)
  }
  const onlyConflicts = section.files.every((f) => f.conflict)
  const state = sectionCheck(bulk, checked)
  // La case dit toute la section (chasse 1.4, F6) : un « apparu » décoché la rend indéterminée,
  // même si tout ce qui se coche d'un geste l'est.
  const boxState = sectionCheck(section, checked)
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
        {onlyConflicts ? (
          // « En conflit » : rien à cocher, pas de case (fiche 327, inc. 1).
          <span className="git-lockspace" aria-hidden />
        ) : (
          <input
            type="checkbox"
            className="changes-check"
            checked={boxState === 'all'}
            ref={(el) => {
              if (el) el.indeterminate = boxState === 'some'
            }}
            disabled={!allowed}
            title={why}
            aria-label={t('changes.git.checkSection', { name: label })}
            onChange={() => onCheck(paths, state !== 'all')}
            data-testid="git-section-check"
          />
        )}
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
          {section.files.map((file) => {
            const expanded = props.open.has(file.path)
            return (
              <Row
                key={file.path}
                file={file}
                tabbable={file.path === firstPath}
                mode={props.mode}
                on={checked.has(file.path)}
                expanded={expanded}
                isNew={props.appeared.has(file.path)}
                marked={!!props.marked?.has(file.path)}
                diff={expanded ? props.gitDiffs[file.path] : undefined}
                annotations={expanded ? props.annotationsFor(file.path) : undefined}
                focus={props.focus?.file === file.path ? props.focus : undefined}
                actions={actions}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
