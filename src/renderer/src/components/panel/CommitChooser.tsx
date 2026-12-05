import { Info } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { splitPath } from '@shared/changes'
import { MiddleCut } from './git/MiddleCut'
import type { CommitDraftPlace } from '@shared/commit-draft'
import { looksSecret, type CommitFile } from '@shared/worktree-cycle'
import { sectionsByState } from '@shared/git-sections'
import type { CommitCheck } from '@shared/commit-check'
import { CommitForm } from './CommitForm'
import { useCommitStop } from './useCommitStop'
import '../../commit-chooser.css'

/** Au-delà, la liste défile dans un cadre de hauteur bornée (« Tout afficher » la déplie). */
const SCROLL_FROM = 8

/**
 * « Committer d'abord » avec la liste complète des fichiers (fiche 244) : une case par fichier,
 * **rien de coché** au départ et les fichiers rangés par état, comme la vue Git (fiche 312, Q5) ;
 * « tout cocher » seulement quand toute la liste est affichée (D3). Seuls les cochés partent, et le
 * message proposé ne cite qu'eux. Commun à « Fusion refusée » (fiche 123) et à
 * l'avertissement avant le lancement d'une fille en worktree (fiche 240). `leftNote` dit ce que
 * deviennent les décochés, propre à chaque carte ; `onCommit` reçoit leur nombre.
 */
export function CommitChooser({
  conversationId,
  place = 'root',
  files,
  busy,
  testid,
  confirmLabel,
  leftNote,
  onCommit,
  onCancel,
  check: checkCommit
}: {
  /** Conversation dont l'agent rédige le message (fiche 246). */
  conversationId: string
  /** Chemins relatifs à la racine du dépôt (« Committer d'abord »), par défaut. */
  place?: CommitDraftPlace
  files: readonly CommitFile[]
  busy: boolean
  testid: string
  confirmLabel: string
  /** Phrase pour `count` fichiers décochés. */
  leftNote: (count: number) => string
  /** Ces fichiers (les cochés), avec ce message ; `left` : combien restent décochés. */
  onCommit: (message: string, files: string[], left: number) => void
  onCancel: () => void
  /** Fiche 316 : la règle de la 312 (conflit, marqueurs) sur les cochés, avant de committer. */
  check?: (paths: string[]) => Promise<CommitCheck>
}) {
  const { t } = useTranslation()
  const guard = useCommitStop(checkCommit)
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
  const [expanded, setExpanded] = useState(false)
  const head = useRef<HTMLInputElement>(null)
  const sections = sectionsByState(files)
  const ordered = sections.flatMap((s) => s.files)
  const chosen = ordered.filter((file) => checked.has(file.path))
  const left = files.length - chosen.length
  const all = left === 0
  const none = chosen.length === 0
  useEffect(() => {
    if (head.current) head.current.indeterminate = !all && !none
  }, [all, none])
  const check = (path: string, on: boolean) =>
    setChecked((before) => {
      const next = new Set(before)
      if (on) next.add(path)
      else next.delete(path)
      return next
    })
  const long = files.length > SCROLL_FROM
  // D3 : on ne coche pas ce qu'on ne voit pas ; la liste repliée défile, « Tout afficher » d'abord.
  const hidden = long && !expanded
  const state = all
    ? t('worktreeCycle.choose.allChecked', { count: files.length })
    : none
      ? t('worktreeCycle.choose.noneChecked')
      : t('worktreeCycle.choose.someChecked', { checked: chosen.length, count: files.length })
  return (
    <>
      <div className="commit-chooser" data-testid={`${testid}-chooser`}>
        <div className="commit-chooser-head">
          <input
            ref={head}
            type="checkbox"
            className="changes-check"
            checked={all}
            disabled={hidden}
            title={hidden ? t('changes.git.unfoldToCheck') : undefined}
            onChange={() => setChecked(all ? new Set() : new Set(files.map((f) => f.path)))}
            aria-label={t('worktreeCycle.choose.toggleAll')}
            data-testid={`${testid}-check-all`}
          />
          <span data-testid={`${testid}-count`}>
            {t('worktreeCycle.choose.total', { count: files.length })} · <strong>{state}</strong>
          </span>
          {/* « Tout afficher » à droite par sa marge (`commit-chooser.css`), sans espaceur : son
              écart suffisait à renvoyer le lien à la ligne (quatrième revue, R8). */}
          {long && (
            <button
              type="button"
              className="link-button"
              onClick={() => setExpanded((on) => !on)}
              aria-expanded={expanded}
              data-testid={`${testid}-expand`}
            >
              {t(expanded ? 'worktreeCycle.choose.collapse' : 'worktreeCycle.choose.expand')}
            </button>
          )}
        </div>
        <ul
          className={`commit-chooser-list${long && !expanded ? ' scroll' : ''}`}
          aria-label={t('worktreeCycle.choose.files')}
        >
          {sections.map((section) => [
            <li
              key={section.key}
              className="commit-chooser-group"
              aria-hidden
              data-testid={`${testid}-group`}
            >
              {t(`changes.git.section.${section.state ?? 'modified'}`)}
            </li>,
            ...section.files.map((file) => {
              const { dir, name } = splitPath(file.path)
              const on = checked.has(file.path)
              return (
                <li
                  key={file.path}
                  className={on ? 'on' : undefined}
                  title={file.from ? `${file.from} → ${file.path}` : file.path}
                  data-testid={`${testid}-file`}
                  data-path={file.path}
                >
                  <input
                    type="checkbox"
                    className="changes-check"
                    checked={on}
                    onChange={(e) => check(file.path, e.target.checked)}
                    aria-label={t('worktreeCycle.commit.select', { path: file.path })}
                    data-testid={`${testid}-check`}
                  />
                  <span className="changes-name">{name}</span>
                  {/* Coupé au milieu, comme la vue Git (troisième revue de la fiche 312, R4). */}
                  {file.from && (
                    // Renommage : l'ancien nom juste après le nouveau, coupé au milieu s'il ne
                    // tient pas, entier au survol (fiche 325, revue B m1).
                    <span
                      className="commit-chooser-from"
                      title={t('worktreeCycle.choose.fromHint', { path: file.from })}
                      data-testid={`${testid}-from`}
                    >
                      <MiddleCut
                        text={t('worktreeCycle.choose.from', {
                          name: renamedFromLabel(file.from, dir)
                        })}
                      />
                    </span>
                  )}
                  <MiddleCut className="changes-dir" text={dir} testid={`${testid}-dir`} drop />
                  {looksSecret(file.path) && (
                    <span
                      className="commit-chooser-tag"
                      title={t('worktreeCycle.choose.secretHint')}
                      data-testid={`${testid}-secret`}
                    >
                      {t('worktreeCycle.choose.secret')}
                    </span>
                  )}
                </li>
              )
            })
          ])}
        </ul>
      </div>
      {left > 0 && !none && (
        <div className="commit-chooser-left" data-testid={`${testid}-left`}>
          <Info size={13} aria-hidden />
          <span>{leftNote(left)}</span>
        </div>
      )}
      <CommitForm
        conversationId={conversationId}
        files={chosen}
        place={place}
        busy={busy}
        testid={testid}
        startDelayMs={1200}
        confirmLabel={confirmLabel}
        {...(none ? { blocked: t('worktreeCycle.choose.none') } : {})}
        onCommit={(message) => {
          const paths = chosen.map((f) => f.path)
          void guard.gate(paths, () => onCommit(message, paths, left))
        }}
        onCancel={onCancel}
      />
      {guard.stop(busy)}
    </>
  )
}

/** L'ancien nom d'un renommage : son nom seul s'il était dans le même dossier, son chemin sinon. */
function renamedFromLabel(from: string, dir: string): string {
  const old = splitPath(from)
  return old.dir === dir ? old.name : from
}
