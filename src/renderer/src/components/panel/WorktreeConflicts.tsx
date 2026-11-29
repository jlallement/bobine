/**
 * Conflits d'une fusion arrêtée dans la barre du worktree (fiche 301) : les conflits sans marqueurs
 * (binaire, modifié d'un côté et supprimé de l'autre) dont l'utilisateur choisit le côté.
 */
import { useTranslation } from 'react-i18next'

/** Fichiers en conflit, et parmi eux ceux dont le côté reste à choisir. */
export interface Conflicts {
  files: string[]
  undecided?: string[]
}

/** Les conflits sans ce fichier (son côté vient d'être choisi). */
export function withoutFile(from: Conflicts, file: string): Conflicts {
  return {
    files: from.files.filter((f) => f !== file),
    undecided: (from.undecided ?? []).filter((f) => f !== file)
  }
}

/** Formulaire des conflits, depuis une issue ou l'état lu (fiche 301 : côtés à choisir). */
export function conflictsMode(from: Conflicts): { kind: 'conflicts' } & Conflicts {
  return from.undecided?.length
    ? { kind: 'conflicts', files: from.files, undecided: from.undecided }
    : { kind: 'conflicts', files: from.files }
}

/**
 * Conflit sans marqueurs (binaire, modifié d'un côté et supprimé de l'autre, fiche 301) : rien à
 * retoucher à la main, l'utilisateur garde la version de la branche ou celle de la base.
 */
export function SidePicker({
  file,
  base,
  disabled,
  onPick
}: {
  file: string
  base: string
  disabled: boolean
  onPick: (side: 'branch' | 'base') => void
}) {
  const { t } = useTranslation()
  return (
    <span className="worktree-side-picker" data-testid="worktree-side-picker">
      <span className="muted">{t('worktreeCycle.merge.undecided')}</span>
      <button
        className="btn small ghost"
        disabled={disabled}
        onClick={() => onPick('branch')}
        aria-label={t('worktreeCycle.merge.keepBranchFile', { file })}
        data-testid="worktree-keep-branch"
      >
        {t('worktreeCycle.merge.keepBranch')}
      </button>
      <button
        className="btn small ghost"
        disabled={disabled}
        onClick={() => onPick('base')}
        aria-label={t('worktreeCycle.merge.keepBaseFile', { file, base })}
        data-testid="worktree-keep-base"
      >
        {t('worktreeCycle.merge.keepBase', { base })}
      </button>
    </span>
  )
}
