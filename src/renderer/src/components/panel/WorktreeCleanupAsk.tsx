/**
 * La question de « Nettoyer » (fiches 301, 316), sortie de `WorktreeBar.tsx`, au modèle unique de
 * confirmation (`ConfirmBlock`) : tout ce qui serait effacé est dit avant — commits gardés nulle
 * part ailleurs, modifications non commitées, éléments ignorés (leurs vrais noms), commits
 * abandonnés, d'une PR fusionnée ou des sous-modules, dossiers régénérables — et « Garder » prend
 * le focus s'il y a quelque chose à perdre. La confirmation renvoie l'**empreinte** de ce qui a été
 * montré (`lossPrint`) : le main remesure et refuse si elle diffère. Rien n'est jamais supprimé sur
 * le distant (ADR-0083). Worktree partagé (« Repartir ») : « Archiver », style normal, rien
 * d'effacé.
 */
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { Trash2 } from 'lucide-react'
import { ReasonButton } from '../common/ReasonButton'
import { ConfirmBlock } from './ConfirmBlock'

/** Ce qui a été vu, envoyé avec la confirmation : l'empreinte (revue B, P1-1). */
export function cleanupSeen(
  info: Pick<WorktreeCycleView, 'lossPrint' | 'sharedWith'>
): { seen: string } | undefined {
  if (info.sharedWith !== undefined || !info.lossPrint) return undefined
  return { seen: info.lossPrint }
}

/** Les premiers noms, tels quels (revue C, M1). */
const names = (list: readonly string[]) =>
  list.length > 3 ? `${list.slice(0, 3).join(', ')}…` : list.join(', ')

/** Ce que « Nettoyer » effacerait, une ligne par perte. */
export function cleanupLosses(
  info: WorktreeCycleView,
  t: TFunction
): { id: string; text: string }[] {
  const lost = info.lost ?? 0
  const ignored = info.ignoredNames ?? []
  const detail = info.lossDetail
  const lines: { id: string; text: string }[] = []
  if (info.dirty > 0) {
    lines.push({ id: 'loss', text: t('worktreeCycle.cleanup.loss', { count: info.dirty }) })
  }
  if (lost > 0) {
    // Revue C M2 : sur un départ détaché, « Fusionner » est grisé ; ne pas conseiller de fusionner.
    lines.push({
      id: 'lost',
      text: info.detachedStart
        ? t('worktreeCycle.cleanup.lostDetached', { count: lost })
        : t('worktreeCycle.cleanup.lost', { count: lost })
    })
  }
  if (ignored.length > 0) {
    lines.push({
      id: 'ignored',
      text: t('worktreeCycle.cleanup.ignored', { count: ignored.length, files: names(ignored) })
    })
  }
  if (detail?.abandoned) {
    lines.push({ id: 'abandoned', text: t('worktrees.lossAbandoned', { count: detail.abandoned }) })
  }
  if (detail?.prOnly) {
    lines.push({ id: 'pr', text: t('worktrees.lossPrOnly', { count: detail.prOnly }) })
  }
  for (const sub of detail?.submodules ?? []) {
    if (sub.count > 0) {
      lines.push({
        id: `sub-${sub.path}`,
        text: t('worktrees.lossSubmodule', { count: sub.count, path: sub.path })
      })
    }
  }
  if (detail?.regenerable.length) {
    lines.push({
      id: 'regenerable',
      text: t('worktreeCycle.cleanup.regenerable', { names: names(detail.regenerable) })
    })
  }
  return lines
}

export function WorktreeCleanupAsk({
  info,
  remoteToo,
  busy,
  onKeep,
  onConfirm
}: {
  info: WorktreeCycleView
  /** PR fusionnée : la question dit que la branche distante reste. */
  remoteToo: boolean
  busy: boolean
  onKeep: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const shared = info.sharedWith !== undefined
  const key = shared
    ? 'worktreeCycle.cleanup.askShared'
    : remoteToo
      ? 'worktreeCycle.cleanup.askRemote'
      : 'worktreeCycle.cleanup.ask'
  return (
    <ConfirmBlock
      testId="worktree-cleanup-ask"
      idPrefix="worktree-cleanup"
      question={
        <Trans
          t={t}
          i18nKey={key}
          values={{ branch: info.moved?.from ?? info.branch, title: info.sharedWith ?? '' }}
          components={{ code: <code />, b: <b /> }}
        />
      }
      losses={shared ? [] : cleanupLosses(info, t)}
      refuse={shared ? t('worktreeCycle.cleanup.keepShared') : t('worktreeCycle.cleanup.keep')}
      action={shared ? t('worktreeCycle.cleanup.archive') : t('worktreeCycle.cleanup.confirm')}
      danger={!shared}
      busy={busy}
      onRefuse={onKeep}
      onAction={onConfirm}
    />
  )
}

/** Le tour qui retient : celui de cette conversation, ou d'une autre du worktree (revue C, F4). */
export function turnReason(info: WorktreeCycleView, t: TFunction): string {
  return info.turnBy
    ? t('worktreeCycle.merge.turnOther', { title: info.turnBy })
    : t('worktreeCycle.merge.turn')
}

/**
 * Pourquoi « Nettoyer » attend : un tour d'un agent qui travaille dans ce worktree (fiches 301,
 * 316), ou une fille qui en part (revue C, M6 : grisé d'avance, et nommée). Partagé (« Repartir »),
 * il reste possible : seule cette conversation est archivée.
 */
function cleanupReason(info: WorktreeCycleView, t: TFunction): string | undefined {
  if (info.turn) return turnReason(info, t)
  if (info.dependents?.length) {
    return t('worktreeCycle.cleanup.dependents', {
      titles: info.dependents.map((title) => `« ${title} »`).join(', ')
    })
  }
  return undefined
}

/** « Nettoyer », ou « Archiver » pour un worktree partagé (revue C, M4, M5), grisé avec sa raison. */
export function CleanupButton({
  info,
  busy,
  onAsk
}: {
  info: WorktreeCycleView
  busy: boolean
  onAsk: () => void
}) {
  const { t } = useTranslation()
  const shared = info.sharedWith !== undefined
  return (
    <ReasonButton
      className="btn small"
      reason={cleanupReason(info, t)}
      {...(shared
        ? { tip: t('worktreeCycle.cleanup.shared', { title: info.sharedWith ?? '' }) }
        : {})}
      disabled={busy}
      onClick={onAsk}
      data-testid="worktree-cleanup"
    >
      {!shared && <Trash2 size={13} />}
      {shared ? t('worktreeCycle.cleanup.archive') : t('worktreeCycle.cleanup.action')}
    </ReasonButton>
  )
}
