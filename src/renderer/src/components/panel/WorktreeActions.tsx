/**
 * La rangée d'actions de la barre du worktree (fiches 110, 176, 316), sortie de `WorktreeBar.tsx` :
 * Committer, Ouvrir une PR (ou pousser vers elle), Fusionner, Nettoyer ou Archiver. Pendant une
 * question (Nettoyer, Abandonner la fusion), la barre la remplace par la question (revue C v3 D3).
 */
import { GitMerge, GitPullRequestArrow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { ReasonButton } from '../common/ReasonButton'
import { CleanupButton } from './WorktreeCleanupAsk'

export function WorktreeActions({
  info,
  selectedCount,
  busy,
  merging,
  pr,
  merge,
  cleanup,
  onCommit
}: {
  info: WorktreeCycleView
  selectedCount: number
  /** Une action est en cours (`busy` de la barre) : laquelle. */
  busy: string | null
  merging: boolean
  /** Bouton de PR : montré, sa raison, PR ouverte, et le mot de la forge. */
  pr: {
    show: boolean
    reason: string | undefined
    open: boolean
    noun: 'mr' | undefined
    onClick: () => void
  }
  merge: { reason: string | undefined; label: string; onClick: () => void; onOffer: () => void }
  cleanup: { show: boolean; onAsk: () => void }
  onCommit: () => void
}) {
  const { t } = useTranslation()
  const noun = pr.noun ? { context: pr.noun } : {}
  return (
    <div className="worktree-actions" data-testid="worktree-actions">
      {/* Recette 1.4 finale : grisé faute de fichier coché, il dit pourquoi, comme partout. */}
      <button
        className="btn small"
        disabled={selectedCount === 0 || busy !== null || merging}
        {...(selectedCount === 0
          ? {
              title: t('worktreeCycle.choose.none'),
              'aria-description': t('worktreeCycle.choose.none')
            }
          : {})}
        onClick={onCommit}
        data-testid="worktree-commit"
      >
        {selectedCount > 0
          ? t('worktreeCycle.commit.actionCount', { count: selectedCount })
          : t('worktreeCycle.commit.action')}
      </button>
      {/* Fiche 176 : PR ouverte → « Pousser vers la PR », caché sans rien à pousser ; PR fusionnée → caché. */}
      {pr.show && (
        // Revue C (G5) : grisé, il dit toujours pourquoi, en infobulle et au lecteur d'écran.
        <button
          className="btn small"
          disabled={!!pr.reason || busy !== null}
          aria-disabled={!!pr.reason || busy !== null}
          title={pr.reason}
          aria-description={pr.reason}
          onClick={pr.onClick}
          data-testid="worktree-pr"
        >
          <GitPullRequestArrow size={13} />
          {pr.open
            ? busy === 'pr'
              ? t('worktreeCycle.pr.working', noun)
              : t('worktreeCycle.pr.pushToPr', noun)
            : t('worktreeCycle.pr.open', noun)}
        </button>
      )}
      {/* Grisé : la raison au survol et au clavier, pas seulement un `title` (fiche 287). */}
      <ReasonButton
        className="btn small"
        reason={merge.reason}
        disabled={busy !== null}
        onClick={merge.onClick}
        // Gros changement pas encore relu : l'astuce « Faire relire » (fiche 191).
        onMouseEnter={merge.onOffer}
        onFocus={merge.onOffer}
        data-testid="worktree-merge"
      >
        <GitMerge size={13} />
        {busy === 'merge' ? t('worktreeCycle.merge.working') : merge.label}
      </ReasonButton>
      {/* Fiche 316 : parti d'une HEAD détachée, « Nettoyer » range aussi la conversation. */}
      {cleanup.show && <CleanupButton info={info} busy={busy !== null} onAsk={cleanup.onAsk} />}
    </div>
  )
}
