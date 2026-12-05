import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitFileChange, GitFileDiff } from '@shared/changes'
import { bulkAllowed, nameOf, sectionCheck, stateOf, type GitSection } from '@shared/git-sections'
import { countText } from '@shared/i18n/format'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { MiddleCut } from './MiddleCut'
import { roveFocus, Row, type RowActions } from './GitRow'

/** Ce que la liste montre et fait ; l'état vit dans `GitView`. */
export interface GitListProps {
  sections: GitSection<GitFileChange>[]
  mode: 'state' | 'folder'
  checked: ReadonlySet<string>
  onCheck: (paths: readonly string[], on: boolean) => void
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
  /**
   * L'ouverture de la vue, prise une seule fois : vrai la première fois seulement, et seulement si
   * la vue s'est ouverte avec des fichiers (fiche 327, revue de l'inc. 1, M3).
   */
  claimOpening?: (() => boolean) | undefined
}

/**
 * Ce qu'un geste groupé coche (« Tout cocher », ⌘A, case de groupe, Maj+Espace) : les lignes
 * affichées — toutes, rien n'est replié (fiche 327, inc. 2) —, sans les fichiers « apparus depuis »,
 * à cocher un par un (revue B, 4), ni les conflits, qui ne se committent pas (fiche 327, inc. 1, B1).
 */
export const shownPaths = (
  sections: GitSection<GitFileChange>[],
  appeared: ReadonlySet<string>,
  keep: (file: GitFileChange) => boolean = () => true
) =>
  sections
    .flatMap((s) => s.files.filter((f) => !f.conflict && keep(f)).map((f) => f.path))
    .filter((path) => !appeared.has(path))

/**
 * Zone 3 de la vue Git (fiche 312, V1) : les sections (par état ou par dossier), leurs cases, et
 * les lignes. Au clavier : ↑ ↓ parcourir, Espace cocher, → ← déplier et replier le diff, ⌘A cocher
 * ce qui est affiché, ⌘↵ committer.
 */
export function GitList(props: GitListProps) {
  const { sections, checked, onCheck, truncated } = props
  const { t } = useTranslation()
  const list = useRef<HTMLDivElement>(null)
  // Ce que le clavier vient de faire au diff, dit aux lecteurs d'écran (revue C, 3).
  const [said, setSaid] = useState('')
  // Repère de la ligne courante (revue de l'inc. 1, M4) : posé quand le clavier mène (ouverture,
  // ↑↓), retiré au premier geste de souris. `:focus-visible` ne suffit pas : le focus donné à
  // l'ouverture, après un clic sur l'onglet, ne le déclenche pas.
  const keyboard = (on: boolean) => {
    if (on) list.current?.setAttribute('data-keyboard', '')
    else list.current?.removeAttribute('data-keyboard')
  }
  // ↑↓ passent par les lignes et par les cases des titres de groupe (fiche 327, inc. 2), dans
  // l'ordre de la liste ; une case grisée est sautée.
  const move = (from: HTMLElement, step: 1 | -1) => {
    const boxes = [
      ...(list.current?.querySelectorAll<HTMLElement>('.changes-check:not(:disabled)') ?? [])
    ]
    const at = boxes.indexOf(from)
    boxes[Math.min(boxes.length - 1, Math.max(0, at + step))]?.focus()
  }
  // Maj+Espace : tous les fichiers du même état que la ligne, cochés, ou décochés s'ils le sont tous.
  const checkSameState = (path: string) => {
    const file = sections.flatMap((s) => s.files).find((f) => f.path === path)
    if (!file || file.conflict) return
    // Rien à cocher d'un geste : dit au clavier aussi (revue de l'inc. 2, m12).
    if (truncated || props.locked) {
      setSaid(truncated ? t('changes.git.noAll') : (props.locked ?? ''))
      return
    }
    const state = stateOf(file)
    const same = shownPaths(sections, props.appeared, (f) => stateOf(f) === state)
    if (same.length > 0) onCheck(same, !same.every((p) => checked.has(p)))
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
      if (!truncated && !props.locked) onCheck(shownPaths(sections, props.appeared), true)
      return
    }
    if (event.altKey || mod) return
    const target = event.target as HTMLElement
    // Un titre de groupe : ↑↓ seulement ; Espace reste celui de sa case (native).
    const head = target.closest<HTMLElement>('.git-section-head')
    const headBox = head?.querySelector<HTMLElement>('.changes-check')
    if (headBox && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      keyboard(true)
      move(headBox, event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    const row = target.closest<HTMLElement>('.git-row')
    if (!row) return
    const path = row.dataset.path ?? ''
    const rowBox = row.querySelector<HTMLElement>('.changes-check')
    if (event.key === ' ' && event.shiftKey) {
      // Empêcher le défaut du keydown suffit : la case ne se coche pas en plus au keyup.
      event.preventDefault()
      checkSameState(path)
      return
    }
    switch (event.key) {
      case 'Enter':
        // Sur le ⚠ d'un conflit : « Ouvrir » au clavier (seconde revue de l'inc. 1, R7).
        if (!(event.target as HTMLElement).matches('.git-lock')) return
        event.preventDefault()
        row.querySelector<HTMLElement>('[data-testid="git-conflict-open"]')?.click()
        break
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        keyboard(true)
        if (rowBox) move(rowBox, event.key === 'ArrowDown' ? 1 : -1)
        break
      case ' ':
        // La case garde son propre Espace ; ailleurs sur la ligne, Espace coche aussi. Sur une
        // ligne en conflit, rien : il n'y a rien à cocher (revue de l'inc. 1, B1).
        if ((event.target as HTMLElement).matches('input')) return
        event.preventDefault()
        if (row.querySelector('.git-lock')) return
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
  const first = sections[0]?.files[0]?.path
  // Clavier dès l'ouverture (fiche 327, inc. 1 et ses revues, M3) : à une vraie ouverture de la vue
  // par l'utilisateur seulement (`claimOpening`, tenu par ce qui ouvre la vue : `ChangesTab`), une
  // fois, et seulement si une ligne est alors affichée. Jamais plus tard : ni une liste qui apparaît
  // pendant un tour, ni une section dépliée, ni la vue remontée après une erreur de lecture. Et
  // seulement si le focus est libre ou sur ce qui a ouvert la vue (onglet « Git », onglet et bouton
  // Modifications, puce de branche : `data-opens-changes`) : ailleurs, il y reste.
  const [atOpen] = useState(first)
  useEffect(() => {
    const opened = latest.current.claimOpening?.() ?? false
    if (!opened || !atOpen) return
    // Libre : rien n'a le focus (le corps de la page), ou ce qui vient d'ouvrir la vue l'a.
    const active = document.activeElement
    if (active && active !== document.body && !active.closest('[data-opens-changes]')) return
    list.current?.querySelector<HTMLElement>('.git-row .changes-check')?.focus()
    keyboard(true)
  }, [atOpen])
  return (
    <div
      className="git-list"
      ref={list}
      onKeyDown={onKeyDown}
      onPointerDown={() => keyboard(false)}
    >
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
  const { checked, onCheck, truncated } = props
  // Les gestes groupés ignorent les fichiers « apparus depuis » (revue B, 4).
  // Ni un conflit, qui ne se committe pas (fiche 327, inc. 1).
  const bulk = {
    ...section,
    files: section.files.filter((f) => !props.appeared.has(f.path) && !f.conflict)
  }
  const onlyConflicts = section.files.every((f) => f.conflict)
  const state = sectionCheck(bulk, checked)
  // La case dit toute la section (chasse 1.4, F6) : un « apparu » décoché la rend partielle, même si
  // tout ce qui se coche d'un geste l'est. Un conflit ne compte pas : il ne se coche pas (inc. 1, M2).
  const boxState = sectionCheck(
    { ...section, files: section.files.filter((f) => !f.conflict) },
    checked
  )
  const allowed = bulkAllowed(truncated) && bulk.files.length > 0 && !props.locked
  const paths = bulk.files.map((f) => f.path)
  const label =
    section.kind === 'state'
      ? t(`changes.git.section.${section.state ?? 'modified'}`)
      : section.dir || t('changes.git.root')
  const why = truncated
    ? t('changes.git.noAll')
    : props.locked
      ? props.locked
      : bulk.files.length === 0
        ? t('changes.git.allAppearedHint')
        : undefined
  const title = (
    <>
      {section.kind === 'folder' ? (
        <MiddleCut className="git-section-path" text={label} />
      ) : (
        <span className="git-section-label">{label}</span>
      )}
      <span className="git-section-count">{countText(section.files.length)}</span>
    </>
  )
  return (
    <section
      className={`git-section${section.kind === 'folder' ? ' folder' : ''}`}
      data-testid="git-section"
      data-key={section.key}
    >
      {/* Le titre colle en haut au défilement, avec sa case (fiche 327, inc. 2) ; jamais replié. */}
      <div className="git-section-head">
        {onlyConflicts ? (
          // « En conflit » : rien à cocher, pas de case (fiche 327, inc. 1) ; la place gardée.
          <span className="git-section-title" data-testid="git-section-title">
            <span className="git-lockspace" aria-hidden />
            {title}
          </span>
        ) : (
          // Le titre est l'étiquette de sa case : un clic dessus coche le groupe.
          <label className="git-section-title" title={why} data-testid="git-section-title">
            <input
              type="checkbox"
              className="changes-check"
              checked={boxState === 'all'}
              ref={(el) => {
                if (el) el.indeterminate = boxState === 'some'
              }}
              aria-checked={boxState === 'some' ? 'mixed' : boxState === 'all'}
              disabled={!allowed}
              tabIndex={-1}
              onFocus={roveFocus}
              aria-label={t('changes.git.checkSection', { name: label })}
              onChange={() => onCheck(paths, state !== 'all')}
              data-testid="git-section-check"
            />
            {title}
          </label>
        )}
      </div>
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
    </section>
  )
}
