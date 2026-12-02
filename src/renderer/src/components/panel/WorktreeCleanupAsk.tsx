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
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { Trash2 } from 'lucide-react'
import { ReasonButton } from '../common/ReasonButton'
import { detailLoses, lossDetailLines } from '../../worktree-loss-lines'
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
  lines.push(...lossDetailLines(detail, t))
  return lines
}

export function WorktreeCleanupAsk({
  info,
  current,
  remoteToo,
  busy,
  onKeep,
  onConfirm,
  onReread
}: {
  /** La vue figée à l'ouverture de la question : c'est elle qui est montrée et confirmée. */
  info: WorktreeCycleView
  /**
   * La vue relue depuis (focus, fin de tour) : si ce qui serait effacé a changé, la question le
   * dit et redemande (`onReread`), au lieu de confirmer ce qui n'a pas été vu (revue B v3 D2).
   */
  current?: WorktreeCycleView
  /** PR fusionnée : la question dit que la branche distante reste. */
  remoteToo: boolean
  busy: boolean
  onKeep: () => void
  onConfirm: () => void
  onReread?: () => void
}) {
  const { t } = useTranslation()
  const shared = info.sharedWith !== undefined
  const changed = !!current && !shared && current.lossPrint !== info.lossPrint
  const key = shared
    ? 'worktreeCycle.cleanup.askShared'
    : remoteToo
      ? 'worktreeCycle.cleanup.askRemote'
      : 'worktreeCycle.cleanup.ask'
  const losses = shared ? [] : cleanupLosses(info, t)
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
      losses={
        changed ? [...losses, { id: 'changed', text: t('worktreeCycle.cleanup.changed') }] : losses
      }
      refuse={shared ? t('worktreeCycle.cleanup.keepShared') : t('worktreeCycle.cleanup.keep')}
      action={
        changed
          ? t('worktreeCycle.cleanup.reread')
          : shared
            ? t('worktreeCycle.cleanup.archive')
            : t('worktreeCycle.cleanup.confirm')
      }
      danger={!shared && !changed}
      busy={busy}
      onRefuse={onKeep}
      onAction={changed && onReread ? onReread : onConfirm}
      returnFocus={() => document.querySelector<HTMLElement>('[data-testid="worktree-cleanup"]')}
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
      // Revue C v3 D9 : les guillemets de la langue, dans la traduction.
      titles: info.dependents
        .map((title) => t('worktreeCycle.cleanup.quoted', { title }))
        .join(', ')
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

/**
 * La relecture `now` ne fait-elle que retirer des parties de ce que `seen` montrait ? Chaque partie
 * (commits ; fichiers ; journal et PR ; sous-modules) est vide, ou identique. Sans les parties
 * (main d'avant) : seulement si rien n'est plus à effacer.
 */
function onlyLess(now: WorktreeCycleView, seen: WorktreeCycleView): boolean {
  const parts = now.lossParts
  if (parts && seen.lossParts) {
    return Object.entries(parts).every(([key, print]) => !print || print === seen.lossParts?.[key])
  }
  return (
    (now.lost ?? 0) === 0 &&
    now.dirty === 0 &&
    (now.ignored ?? 0) === 0 &&
    !detailLoses(now.lossDetail) &&
    !now.lossDetail?.regenerable.length
  )
}

/**
 * La question de « Nettoyer » dans la barre (revue B v3 D2, revue C v3 D3) : à son ouverture, elle
 * montre la vue de la barre, puis la **mesure relue** dès qu'elle arrive (la vue de la barre peut
 * dater : PR fusionnée depuis, fichier effacé — e2e `pr-ci`, `worktree-cycle`). Une confirmation
 * avant cette relecture l'attend : si elle dit autre chose, la question la montre et attend un
 * nouveau clic. Ensuite, si la vue de la barre change sous la question, elle le dit (`current`).
 */
export function CleanupQuestion({
  conversationId,
  opened,
  live,
  remoteToo,
  busy,
  onClose,
  confirm
}: {
  conversationId: string
  /** La vue de la barre à l'ouverture. */
  opened: WorktreeCycleView
  /** La vue de la barre maintenant. */
  live: WorktreeCycleView
  remoteToo: boolean
  busy: boolean
  onClose: () => void
  /** Supprime, avec l'empreinte de ce qui est montré. */
  confirm: (shown: WorktreeCycleView) => Promise<unknown>
}) {
  const [shown, setShown] = useState({ view: opened, base: opened.lossPrint })
  const fresh = useRef<Promise<WorktreeCycleView | null> | null>(null)
  useEffect(() => {
    let alive = true
    const read = window.api.worktree.info(conversationId).catch(() => null)
    fresh.current = read
    void read.then((view) => {
      if (alive && view) setShown((now) => (now.view === opened ? { ...now, view } : now))
    })
    return () => {
      alive = false
    }
  }, [conversationId, opened])
  const onConfirm = async () => {
    const view = await fresh.current
    fresh.current = null
    // Relu autrement que ce qui était affiché au clic : la question se redemande, sauf si la
    // relecture ne fait que retirer ce qui était montré (rien de neuf ne peut partir sans être vu).
    if (view && view.lossPrint !== shown.view.lossPrint && !onlyLess(view, shown.view)) {
      setShown({ view, base: live.lossPrint })
      return
    }
    await confirm(view && view.lossPrint !== shown.view.lossPrint ? view : shown.view)
  }
  const changed = live.lossPrint !== shown.base && live.lossPrint !== shown.view.lossPrint
  return (
    <WorktreeCleanupAsk
      info={shown.view}
      {...(changed ? { current: live } : {})}
      remoteToo={remoteToo}
      busy={busy}
      onKeep={onClose}
      onConfirm={() => void onConfirm()}
      onReread={() => setShown({ view: live, base: live.lossPrint })}
    />
  )
}
