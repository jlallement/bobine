/**
 * La rangée d'actions de la barre du worktree (fiches 110, 176, 316, 329), sortie de
 * `WorktreeBar.tsx` : Committer, « Demander à l'agent de fusionner », « Ouvrir le terminal ».
 */
import { GitMerge, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ReasonButton } from '../common/ReasonButton'

export function WorktreeActions({
  selectedCount,
  busy,
  ask,
  onTerminal,
  onCommit
}: {
  selectedCount: number
  /** Une action est en cours (`busy` de la barre) : laquelle. */
  busy: string | null
  /** « Demander à l'agent de fusionner » (fiche 329) ; `sent` : la consigne est partie. */
  ask: { reason: string | undefined; sent: boolean; onClick: () => void; onOffer: () => void }
  onTerminal: () => void
  onCommit: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="worktree-actions" data-testid="worktree-actions">
      {/* Recette 1.4 finale : grisé faute de fichier coché, il dit pourquoi, comme partout. */}
      <button
        className="btn small"
        disabled={selectedCount === 0 || busy !== null}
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
      {/* Grisé : la raison au survol et au clavier, pas seulement un `title` (fiche 287). */}
      <ReasonButton
        className="btn small"
        reason={ask.reason}
        tip={t('askMerge.label')}
        disabled={busy !== null || ask.sent}
        onClick={ask.onClick}
        // Gros changement pas encore relu : l'astuce « Faire relire » (fiche 191).
        onMouseEnter={ask.onOffer}
        onFocus={ask.onOffer}
        data-testid="ask-merge"
        data-state={busy === 'ask' ? 'sending' : ask.sent ? 'sent' : 'idle'}
      >
        <GitMerge size={13} aria-hidden />
        {t(ask.sent ? 'askMerge.sent' : 'askMerge.action')}
      </ReasonButton>
      <button className="btn small" onClick={onTerminal} data-testid="worktree-terminal">
        <SquareTerminal size={13} aria-hidden />
        {t('changes.git.openTerminal')}
      </button>
    </div>
  )
}
