/**
 * Les lignes « ce qui serait perdu » au-delà des commits, modifications et éléments ignorés
 * (fiche 316) : commits abandonnés, seulement dans une PR fusionnée, sous-modules (commits et
 * fichiers) et dépôts git imbriqués. Les mêmes dans « Nettoyer » et la boîte de suppression.
 */
import type { TFunction } from 'i18next'
import type { LossDetail } from '@shared/worktree-cycle'

export function lossDetailLines(
  detail: LossDetail | undefined,
  t: TFunction
): { id: string; text: string }[] {
  if (!detail) return []
  const lines: { id: string; text: string }[] = []
  if (detail.abandoned > 0) {
    lines.push({ id: 'abandoned', text: t('worktrees.lossAbandoned', { count: detail.abandoned }) })
  }
  if (detail.prOnly > 0) {
    lines.push({ id: 'pr', text: t('worktrees.lossPrOnly', { count: detail.prOnly }) })
  }
  for (const sub of detail.submodules) {
    if (sub.count > 0) {
      lines.push({
        id: `sub-${sub.path}`,
        text: t('worktrees.lossSubmodule', { count: sub.count, path: sub.path })
      })
    }
    if (sub.files > 0) {
      lines.push({
        id: `sub-files-${sub.path}`,
        text: t('worktrees.lossSubmoduleFiles', { count: sub.files, path: sub.path })
      })
    }
  }
  // Dossiers régénérables de la liste écrite (`node_modules/`…), nommés (revue C v3 D4).
  if (detail.regenerable.length > 0) {
    const names = detail.regenerable
    lines.push({
      id: 'regenerable',
      text: t('worktreeCycle.cleanup.regenerable', {
        names: names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', ')
      })
    })
  }
  for (const repo of detail.repos ?? []) {
    lines.push({
      id: `repo-${repo.path}`,
      text: t('worktrees.lossRepo', { count: repo.commits, path: repo.path })
    })
  }
  return lines
}

/** Le détail dit-il une perte ? */
export function detailLoses(detail: LossDetail | undefined): boolean {
  if (!detail) return false
  return (
    detail.abandoned > 0 ||
    detail.prOnly > 0 ||
    detail.submodules.some((m) => m.count > 0 || m.files > 0) ||
    (detail.repos ?? []).length > 0
  )
}
