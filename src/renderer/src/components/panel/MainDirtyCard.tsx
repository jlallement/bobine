import { TriangleExclamationPoint } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import { translate } from '@shared/i18n/message'
import type { MainDirty, StashOutcome } from '@shared/worktree-cycle'
import { CommitChooser } from './CommitChooser'
import { MiddleCut } from './git/MiddleCut'

/** Fichiers montrés, au plus ; les autres sont comptés. */
const MAX_SHOWN = 6

/**
 * « Fusion refusée » (fiche 123) : le dossier principal, où la base est extraite, a des
 * modifications non commitées. Dit lesquelles et pourquoi, puis « Committer d'abord » (message
 * proposé, puis la fusion part) ou « Mettre de côté » (`git stash` le temps de la fusion). Dans la
 * carte « Sous-tâches » comme dans la barre d'un worktree. Fiche 244 : « Committer d'abord » montre
 * tous les fichiers, à cocher ; les décochés sont mis de côté le temps de la fusion, puis remis.
 */
export function MainDirtyCard({
  conversationId,
  dirty,
  busy,
  onCommit,
  onStash,
  onReread,
  children
}: {
  /** Conversation dont l'agent rédige le message de commit (fiche 246). */
  conversationId: string
  dirty: MainDirty
  busy: boolean
  /**
   * « Committer puis fusionner » : ces fichiers (les cochés), avec ce message, dans le dossier
   * principal ; `left` décochés restent : la fusion les met de côté, puis les remet.
   */
  onCommit: (message: string, files: string[], left: number) => void
  onStash: () => void
  /**
   * Revue C (G3) : après « Committer d'abord » puis « Annuler », le refus est relu (un fichier
   * commité ou remis entre-temps n'y est plus cité).
   */
  onReread?: () => void
  /** Boutons de plus, après les deux actions (« Puis nettoyer »). */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [committing, setCommitting] = useState(false)
  // Fiche 316 : la règle de la 312 avant « Committer d'abord » ; sans le canal (essais), rien.
  const checkMain = window.api.worktree.commitCheckMain as
    Window['api']['worktree']['commitCheckMain'] | undefined
  const count = dirty.files.length
  // Fiche 325 (recette 1.4, f1) : « pourrait les écraser » ne vaut que pour les fichiers qui bloquent
  // la fusion ; les non suivis qu'elle n'écrit pas (`untouched`, relu dans le main) sont à part :
  // ils restent en place, mise de côté comprise.
  const untouched = new Set(dirty.untouched ?? [])
  const blocking = dirty.files.filter((file) => !untouched.has(file.path))
  const kept = dirty.files.filter((file) => untouched.has(file.path))
  const more = blocking.length - MAX_SHOWN
  return (
    <div className="main-dirty" data-testid="main-dirty">
      <div className="main-dirty-title" data-testid="main-dirty-title">
        <TriangleExclamationPoint size={13} />
        {t('worktreeCycle.mainDirty.title', { count })}
      </div>
      {!committing && (
        <ul
          className="main-dirty-files"
          aria-label={t('worktreeCycle.mainDirty.files')}
          title={dirty.root}
        >
          {blocking.slice(0, MAX_SHOWN).map((file) => (
            <li
              key={file.path}
              className={file.from ? 'rename' : undefined}
              data-testid="main-dirty-file"
            >
              {/* Un renommage garde son ancien nom (fiche 325) ; d'un tenant, l'ancien chemin coupé
                  au milieu s'il ne tient pas (revue B, B2). */}
              {file.from ? (
                <>
                  <MiddleCut className="main-dirty-from" text={file.from} />
                  <span className="main-dirty-arrow">{'\u00a0→\u00a0'}</span>
                  <MiddleCut className="main-dirty-to" text={file.path} />
                </>
              ) : (
                file.path
              )}
            </li>
          ))}
          {more > 0 && (
            <li className="muted" data-testid="main-dirty-more">
              {t('worktreeCycle.mainDirty.more', { count: more })}
            </li>
          )}
        </ul>
      )}
      <div className="main-dirty-why" data-testid="main-dirty-why">
        {t('worktreeCycle.mainDirty.why', { count: blocking.length, base: dirty.base })}
        {/* Revue B (M1) : les non suivis hors de la fusion, dans la même phrase, pas un bloc de plus. */}
        {kept.length > 0 && (
          <span data-testid="main-dirty-untouched">
            {' '}
            {t('worktreeCycle.mainDirty.untouched', {
              count: kept.length,
              files: namesList(
                kept.map((file) => file.path),
                (n) => t('worktreeCycle.mainDirty.others', { count: n })
              )
            })}
          </span>
        )}
      </div>
      {committing ? (
        <CommitChooser
          conversationId={conversationId}
          files={dirty.files}
          busy={busy}
          testid="main-dirty-commit"
          confirmLabel={t('worktreeCycle.mainDirty.commitConfirm')}
          leftNote={(left) => t('worktreeCycle.mainDirty.left', { count: left })}
          onCommit={onCommit}
          {...(checkMain
            ? { check: (paths: string[]) => checkMain(conversationId, dirty.root, paths) }
            : {})}
          onCancel={() => {
            setCommitting(false)
            onReread?.()
          }}
        />
      ) : (
        <div className="main-dirty-actions">
          <button
            className="btn small"
            disabled={busy}
            onClick={() => setCommitting(true)}
            data-testid="main-dirty-commit"
          >
            {t('worktreeCycle.mainDirty.commit')}
          </button>
          <button
            className="btn small"
            disabled={busy}
            title={t('worktreeCycle.mainDirty.stashHint')}
            onClick={onStash}
            data-testid="main-dirty-stash"
          >
            {t('worktreeCycle.mainDirty.stash')}
          </button>
          {children}
        </div>
      )}
    </div>
  )
}

/** Ce que la remise des modifications mises de côté a donné, en une phrase. */
export function stashSentence(outcome: StashOutcome): string {
  if (outcome.restored) {
    return translate({
      key: 'worktreeCycle.mainDirty.stashRestored',
      params: { count: outcome.count }
    })
  }
  // Chasse 1.4 dev (F2) : le dossier est remis comme après la fusion, l'entrée intacte, la commande
  // qui la reprend dite ; s'il n'a pas pu l'être exactement, c'est dit aussi.
  // Recette 1.4 finale (f1) : une ligne courte ; le hash court suffit à git pour la reprendre.
  const command = `git stash apply ${outcome.ref}`
  if (outcome.dirty) {
    return translate({
      key: 'worktreeCycle.mainDirty.stashDirty',
      params: { files: outcome.conflicts.join(', '), command }
    })
  }
  return outcome.conflicts.length > 0
    ? translate({
        key: 'worktreeCycle.mainDirty.stashFailed',
        params: { files: outcome.conflicts.join(', '), ref: outcome.ref, command }
      })
    : translate({ key: 'worktreeCycle.mainDirty.stashKept', params: { command } })
}

/** Au plus trois noms, puis « et N autres » : la liste dite dans la langue de l'interface. */
function namesList(names: readonly string[], others: (count: number) => string): string {
  const shown = names.length > 3 ? [...names.slice(0, 3), others(names.length - 3)] : [...names]
  return new Intl.ListFormat(i18next.language || 'fr', { type: 'conjunction' }).format(shown)
}
