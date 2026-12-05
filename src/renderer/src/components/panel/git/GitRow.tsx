import { FolderOpen, Maximize2, SquareArrowUpRightExit, TriangleAlert } from 'lucide-react'
import { memo, useId, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitFileChange, GitFileDiff } from '@shared/changes'
import type { DiffNote } from '@shared/diff-notes'
import { imageType } from '@shared/files'
import { dirOf, nameOf, sizeBar, stateOf } from '@shared/git-sections'
import { countText } from '@shared/i18n/format'
import { displayKeys } from '@shared/shortcuts'
import { looksSecret } from '@shared/worktree-cycle'
import { Tip } from '../../common/Menus'
import { FileIcon } from '../../files/file-icons'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { GitDiff } from '../ChangesList'
import { MiddleCut } from './MiddleCut'
import { runMenuCommand } from '../../../useMenuCommands'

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
  const nameButton = useRef<HTMLButtonElement>(null)
  const bigDiff = useMemo(() => isBigDiff(file, diff), [file, diff])
  const name = nameOf(file.path)
  const dir = dirOf(file.path)
  const shown = file.from ? `${file.from} → ${file.path}` : file.path
  const numbers = file.added === null ? t('changes.binaryBadge') : countsText(file)
  // Survolée : « Ouvrir » et « Finder » montés (revue de l'inc. 2, m5 : pas 1 000 infobulles d'office).
  const [hovered, setHovered] = useState(false)
  // Au bout de la ligne (fiche 327, inc. 2) : rien pour une image, « binaire » pour un autre binaire,
  // sinon la barre de taille, et les chiffres si la place le permet (requête de conteneur).
  const tail = imageType(name) ? 'none' : file.added === null ? 'binary' : 'bar'
  // Les chiffres dans l'infobulle de la ligne : ils ne tiennent pas sur la ligne sous 400 px.
  const rowTitle = tail === 'bar' ? `${shown} · ${numbers}` : shown
  // Un clic sur la ligne ouvre ou ferme le diff (pas de chevron) ; la case et les boutons gardent le leur.
  const onRowClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input, button, [role="checkbox"]')) return
    actions.toggle(file.path)
  }
  // Renommé : l'ancien nom ; déplacé d'un dossier à l'autre sous le même nom, l'ancien dossier
  // (revue de l'inc. 1, mineurs 1 et 2) — dans les deux modes.
  const from = file.from ? fromText(file.from, name, t('changes.git.root')) : undefined
  const word = wordOf(file, mode, !!from)
  const openable = file.status !== 'deleted'
  const secret = looksSecret(file.path)
  // Nom complet de la case, qui a le clavier (revue C, 3) : le fichier, son état, sa taille, ses
  // repères, et si son diff est déplié.
  // Une seule case dans l'ordre de tabulation : celle qui a le clavier.
  const rove = roveFocus
  const label = t('changes.git.rowLabel', {
    path: shown,
    state: t(`changes.badge.${file.status}`),
    stats: numbers,
    marks: [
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
      className={`git-file${on ? ' on' : ''}${file.status === 'deleted' ? ' gone' : ''}${expanded ? ' open' : ''}`}
      data-testid="changes-file"
      data-path={file.path}
      data-checked={on || undefined}
    >
      {/* Le clic sur toute la ligne est un raccourci du nom ; le clavier passe par la case (→ ←). */}
      <div
        className="git-row"
        data-path={file.path}
        title={rowTitle}
        onClick={onRowClick}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
      >
        {file.conflict ? (
          // En conflit : pas de case, il ne se committe pas (fiche 327, inc. 1). Le ⚠ garde la
          // place de la case et le clavier (↑↓ → ← passent dessus) ; Entrée ouvre le fichier dans
          // l'éditeur, Espace ne fait rien (revue de l'inc. 1, B1 et mineur 5).
          <ConflictLock
            shown={shown}
            openable={openable}
            expanded={expanded}
            tabbable={tabbable}
            onFocus={rove}
          />
        ) : (
          <input
            type="checkbox"
            className="changes-check"
            checked={on}
            tabIndex={tabbable ? 0 : -1}
            onFocus={rove}
            onChange={(e) => actions.check(file.path, e.target.checked)}
            aria-label={label}
            aria-keyshortcuts="ArrowUp ArrowDown Space ArrowRight ArrowLeft"
            data-testid="changes-check"
          />
        )}
        <span className={`git-icon ${stateOf(file)}`} aria-hidden data-testid="git-file-icon">
          <FileIcon name={name} size={14} />
        </span>
        <button
          type="button"
          ref={nameButton}
          className="git-name"
          tabIndex={-1}
          aria-expanded={expanded}
          // Nom d'un seul tenant pour le lecteur d'écran : le coupé au milieu est fait de deux boîtes.
          aria-label={name}
          onClick={() => actions.toggle(file.path)}
          data-testid="changes-name"
        >
          {/* Un nom long est coupé au milieu, sa fin et son extension gardées (« account…sync.ts »,
              2b, revue UX 1) ; un nom court reste d'un seul tenant (texte copié, `innerText`). */}
          {name.length > SPLIT_FROM ? (
            <>
              <span className="git-name-stem">{name.slice(0, name.length - NAME_TAIL)}</span>
              <span className="git-name-tail">{name.slice(name.length - NAME_TAIL)}</span>
            </>
          ) : (
            <span className="git-name-stem">{name}</span>
          )}
        </button>
        {isNew && (
          // Apparu pendant la relecture (E3) : un point discret, « nouveau » au survol et pour le
          // lecteur d'écran ; un rond, jamais une case de la barre (lot de la fiche 327).
          <span
            className="git-new"
            role="img"
            aria-label={t('changes.git.appeared')}
            title={t('changes.git.appeared')}
            data-testid="git-appeared"
          />
        )}
        {from ? (
          // Renommé : l'ancien nom à la place du dossier, le trajet entier en infobulle (inc. 1).
          <span className="git-dir git-from" title={shown} data-testid="git-renamed-from">
            {t('changes.git.renamedFrom', { name: from })}
          </span>
        ) : mode === 'state' ? (
          <MiddleCut className="git-dir" text={dir} testid="changes-dir" drop />
        ) : (
          <span className="git-spacer" />
        )}
        {word && (
          <span className={`git-word ${word}`} data-testid="git-word">
            {t(`changes.git.word.${word}`)}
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
        {expanded && bigDiff && (
          // Gros diff à la largeur d'ouverture (2b, revue UX 1) : agrandir le panneau d'un geste ;
          // l'icône disparaît au-delà de 400 px, le focus revient au nom (revue UX, 9).
          <Tip label={t('changes.git.expand', { keys: displayKeys('⇧⌘J') })}>
            <button
              type="button"
              className="icon-button small git-expand"
              aria-label={t('changes.git.expand', { keys: displayKeys('⇧⌘J') })}
              onClick={() => {
                runMenuCommand('maximize-panel')
                requestAnimationFrame(() => nameButton.current?.focus())
              }}
              data-testid="git-expand"
            >
              <Maximize2 size={13} />
            </button>
          </Tip>
        )}
        <RowEnd
          file={file}
          tail={tail}
          numbers={numbers}
          openable={openable}
          expanded={expanded}
          hot={hovered || expanded}
          actions={actions}
        />
      </div>
      {expanded && (
        <div className="changes-diff git-diff" data-testid="changes-diff">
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

/**
 * Une seule case de la liste dans l'ordre de tabulation : celle qui a le clavier, qu'elle soit sur une
 * ligne ou sur un titre de groupe (fiche 327, inc. 2).
 */
export function roveFocus(e: { currentTarget: HTMLElement }) {
  const boxes = e.currentTarget.closest('.git-list')?.querySelectorAll('.changes-check') ?? []
  boxes.forEach((b) => b.setAttribute('tabindex', b === e.currentTarget ? '0' : '-1'))
}

/**
 * Le bout d'une ligne (fiche 327, inc. 2) : rien pour une image, « binaire » pour un autre binaire,
 * sinon les chiffres et la barre de taille ; « Ouvrir » d'un conflit ; « Ouvrir » et « Finder » au
 * survol ou au focus.
 */
function RowEnd({
  file,
  tail,
  numbers,
  openable,
  expanded,
  hot,
  actions
}: {
  file: GitFileChange
  tail: 'none' | 'binary' | 'bar'
  numbers: string
  openable: boolean
  expanded: boolean
  /** Ligne survolée ou diff déplié : ses boutons sont montés (ailleurs, rien à monter). */
  hot: boolean
  actions: RowActions
}) {
  const { t } = useTranslation()
  const bar = sizeBar(file.added, file.removed)
  return (
    <>
      {!file.conflict && tail === 'binary' && (
        <span className="git-binary" data-testid="git-binary">
          {numbers}
        </span>
      )}
      {!file.conflict && tail === 'bar' && (
        <>
          {/* « +48 » seul, sans « −0 » (revue de l'inc. 2, m2, comme la maquette). */}
          <span className="git-num" data-testid="git-num">
            {(file.added ?? 0) > 0 && (
              <span className="diff-added">+{countText(file.added ?? 0)}</span>
            )}
            {(file.added ?? 0) > 0 && (file.removed ?? 0) > 0 && ' '}
            {((file.removed ?? 0) > 0 || (file.added ?? 0) === 0) && (
              <span className="diff-removed">−{countText(file.removed ?? 0)}</span>
            )}
          </span>
          <span className="git-bar" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <i key={i} className={i < bar.added ? 'a' : i < bar.added + bar.removed ? 'd' : ''} />
            ))}
          </span>
        </>
      )}
      {/* Ligne en conflit comme la maquette : ni pastille, ni chiffres, ni barre (mineur 4). */}
      {file.conflict && openable && (
        <Tip label={t('changes.openLabel', { path: file.path })}>
          <button
            type="button"
            className="icon-button small"
            tabIndex={-1}
            aria-label={t('changes.openLabel', { path: file.path })}
            onClick={() => actions.act('open', file.path)}
            data-testid="git-conflict-open"
          >
            <SquareArrowUpRightExit size={13} />
          </button>
        </Tip>
      )}
      {/* « Ouvrir » et « Finder » au bout de la ligne, au survol, ou au focus des boutons eux-mêmes
        (revue de l'inc. 2, M2 : la ligne courante au clavier garde sa barre, comme la maquette).
        Montés seulement pour la ligne survolée ou dépliée (m5) ; dans l'ordre de tabulation
        seulement quand le diff est déplié. `title` vide : pas l'infobulle de la ligne en plus du
        `Tip` (m6). */}
      {!file.conflict && openable && hot && (
        <span className="git-row-actions" title="" data-testid="git-row-actions">
          <Tip label={t('changes.open')}>
            <button
              type="button"
              className="icon-button small"
              tabIndex={expanded ? 0 : -1}
              aria-label={t('changes.openLabel', { path: file.path })}
              onClick={() => actions.act('open', file.path)}
              data-testid="changes-open"
            >
              <SquareArrowUpRightExit size={13} />
            </button>
          </Tip>
          <Tip label={t('changes.reveal')}>
            <button
              type="button"
              className="icon-button small"
              tabIndex={expanded ? 0 : -1}
              aria-label={t('changes.revealLabel', { path: file.path })}
              onClick={() => actions.act('reveal', file.path)}
              data-testid="changes-reveal"
            >
              <FolderOpen size={13} />
            </button>
          </Tip>
        </span>
      )}
    </>
  )
}

/**
 * Les chiffres d'une ligne (revue de l'inc. 2, m2) : « +48 » ou « −40 » seuls quand l'autre est nul,
 * « −0 » si rien n'a changé ; comme sur la ligne.
 */
export function countsText(file: Pick<GitFileChange, 'added' | 'removed'>): string {
  const added = file.added ?? 0
  const removed = file.removed ?? 0
  return [
    added > 0 && `+${countText(added)}`,
    (removed > 0 || added === 0) && `−${countText(removed)}`
  ]
    .filter(Boolean)
    .join(' ')
}

/** Caractères gardés en fin de nom (l'extension et ce qui la précède). */
const NAME_TAIL = 8
/** Au-delà, le nom peut ne pas tenir à la largeur d'ouverture : il est coupé au milieu. */
const SPLIT_FROM = 20

/**
 * Un diff qu'on lit mal à la largeur d'ouverture (2b) : plus de 200 lignes changées, ou une ligne
 * qui se replierait sur plus de deux lignes à l'écran (plus de 160 caractères).
 */
function isBigDiff(
  file: GitFileChange,
  diff: GitFileDiff | { error: string } | undefined
): boolean {
  if ((file.added ?? 0) + (file.removed ?? 0) > 200) return true
  if (!diff || 'error' in diff) return false
  const longest = (text: string | null) =>
    (text ?? '').split('\n').reduce((n, line) => Math.max(n, line.length), 0)
  return Math.max(longest(diff.oldText), longest(diff.newText)) > 160
}

/** D'où vient un renommé : l'ancien nom, ou l'ancien dossier s'il garde son nom (« ← src/a/ »). */
function fromText(from: string, name: string, root: string): string {
  return nameOf(from) === name ? dirOf(from) || root : nameOf(from)
}

/**
 * Le ⚠ d'un fichier en conflit, à la place de la case (fiche 327, inc. 1 et sa revue, B1 et
 * mineur 5) : il garde la place et le clavier (↑↓ → ←) ; Entrée ouvre le fichier dans l'éditeur,
 * Espace ne fait rien.
 */
function ConflictLock({
  shown,
  openable,
  expanded,
  tabbable,
  onFocus
}: {
  shown: string
  openable: boolean
  expanded: boolean
  tabbable: boolean
  onFocus: (e: { currentTarget: HTMLElement }) => void
}) {
  const { t } = useTranslation()
  const hint = useId()
  // Pas un bouton (arbitrage de la seconde revue, R7) : une case indisponible (`aria-disabled`, non
  // cochée), qui garde la place et le clavier ; un clic n'ouvre rien. Entrée est un geste de la ligne
  // (`GitList`), qui fait « Ouvrir » : le lecteur d'écran l'apprend par la description, pas par le nom
  // ni par `aria-keyshortcuts`, qui disent la case elle-même (troisième revue, mineur 1).
  return (
    <>
      <span
        className="changes-check git-lock"
        role="checkbox"
        aria-checked="false"
        aria-disabled="true"
        tabIndex={tabbable ? 0 : -1}
        onFocus={onFocus}
        aria-label={t('changes.git.lockLabel', {
          path: shown,
          marks: t(expanded ? 'changes.git.diffShown' : 'changes.git.diffHidden')
        })}
        aria-describedby={openable ? hint : undefined}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowRight ArrowLeft"
        title={t('changes.git.conflictHint')}
        data-testid="git-conflict-lock"
      >
        <TriangleAlert size={13} aria-hidden />
      </span>
      {openable && (
        <span id={hint} hidden data-testid="git-conflict-hint">
          {t('changes.git.lockOpen')}
        </span>
      )}
    </>
  )
}

/** Le mot d'une ligne en mode Dossier (la section ne dit pas l'état) ; un renommé a sa flèche. */
function wordOf(
  file: GitFileChange,
  mode: 'state' | 'folder',
  hasFrom: boolean
): 'renamed' | 'new' | 'deleted' | undefined {
  if (mode !== 'folder') return undefined
  if (file.status === 'renamed') return hasFrom ? undefined : 'renamed'
  const state = stateOf(file)
  return state === 'new' || state === 'deleted' ? state : undefined
}
