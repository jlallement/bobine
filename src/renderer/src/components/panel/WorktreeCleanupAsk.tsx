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
  stale = false,
  remoteToo,
  busy,
  onKeep,
  onConfirm,
  onReread
}: {
  /** La vue montrée : c'est elle qui est confirmée. */
  info: WorktreeCycleView
  /**
   * Ce qui serait effacé a changé depuis ce qui est montré (revue B v3 D2, v4 N1) : la question le
   * dit, ne propose plus l'action qui efface, seulement « Relire » et le refus (revue C v4 V1).
   */
  stale?: boolean
  /** PR fusionnée : la question dit que la branche distante reste. */
  remoteToo: boolean
  busy: boolean
  onKeep: () => void
  onConfirm: () => void
  onReread?: () => void
}) {
  const { t } = useTranslation()
  const shared = info.sharedWith !== undefined
  const key = shared
    ? 'worktreeCycle.cleanup.askShared'
    : remoteToo
      ? 'worktreeCycle.cleanup.askRemote'
      : 'worktreeCycle.cleanup.ask'
  const question = (
    <Trans
      t={t}
      i18nKey={key}
      values={{ branch: info.moved?.from ?? info.branch, title: info.sharedWith ?? '' }}
      components={{ code: <code />, b: <b /> }}
    />
  )
  const refuse = shared ? t('worktreeCycle.cleanup.keepShared') : t('worktreeCycle.cleanup.keep')
  const returnFocus = () => document.querySelector<HTMLElement>('[data-testid="worktree-cleanup"]')
  if (stale && !shared && onReread) {
    // Un autre bloc (clé distincte) : jamais le même bouton qui passerait de « Relire » à
    // « Nettoyer » sous le focus ; les anciennes pertes ne sont plus montrées (revue C v4 V2).
    return (
      <ConfirmBlock
        key={`stale-${info.lossPrint ?? ''}`}
        testId="worktree-cleanup-ask"
        idPrefix="worktree-cleanup"
        actionTestId="worktree-cleanup-reread"
        question={question}
        notice={t('worktreeCycle.cleanup.changed')}
        refuse={refuse}
        action={t('worktreeCycle.cleanup.reread')}
        danger={false}
        busy={busy}
        onRefuse={onKeep}
        onAction={onReread}
        returnFocus={returnFocus}
      />
    )
  }
  return (
    <ConfirmBlock
      key={`ask-${info.lossPrint ?? ''}`}
      testId="worktree-cleanup-ask"
      idPrefix="worktree-cleanup"
      question={question}
      losses={shared ? [] : cleanupLosses(info, t)}
      refuse={refuse}
      action={shared ? t('worktreeCycle.cleanup.archive') : t('worktreeCycle.cleanup.confirm')}
      danger={!shared}
      busy={busy}
      onRefuse={onKeep}
      onAction={onConfirm}
      returnFocus={returnFocus}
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
  // `next` : une mesure plus récente qui dit autre chose que ce qui est montré ; « Relire » la prend.
  const [shown, setShown] = useState<{
    view: WorktreeCycleView
    base: string | undefined
    next?: WorktreeCycleView
  }>({ view: opened, base: opened.lossPrint })
  // Revue B v4 N3 : une seule confirmation à la fois (double clic pendant la relecture).
  const [confirming, setConfirming] = useState(false)
  const fresh = useRef<Promise<WorktreeCycleView | null> | null>(null)
  // Un geste dans la question (pointeur, clavier, confirmation) : après lui, une relecture qui
  // ajoute quelque chose ne remplace plus ce qui est montré sous les yeux (« a changé »).
  const touched = useRef(false)
  useEffect(() => {
    let alive = true
    const read = window.api.worktree.info(conversationId).catch(() => null)
    fresh.current = read
    void read.then((view) => {
      if (!alive || !view || view.lossPrint === opened.lossPrint) return
      // Revue B v4 N1 : une relecture qui ne fait que retirer remplace la vue ; arrivée avant tout
      // geste, elle la remplace aussi (la vue de la barre datait de l'ouverture : rien n'a changé
      // depuis, pour la personne). Sinon, la question dit « a changé » et attend « Relire ». La
      // garde reste au clic : l'empreinte de ce qui est montré est vérifiée côté main.
      setShown((now) =>
        now.view !== opened
          ? now
          : !touched.current || onlyLess(view, opened)
            ? { ...now, view }
            : { ...now, next: view }
      )
    })
    return () => {
      alive = false
    }
  }, [conversationId, opened])
  const onConfirm = async () => {
    if (confirming) return
    touched.current = true
    setConfirming(true)
    try {
      const view = await fresh.current
      fresh.current = null
      if (view && view.lossPrint !== shown.view.lossPrint) {
        // Relu autrement que ce qui était affiché au clic : la question se redemande, sauf si la
        // relecture ne fait que retirer ce qui était montré (rien de neuf ne peut partir sans être vu).
        if (!onlyLess(view, shown.view)) return setShown((now) => ({ ...now, next: view }))
        await confirm(view)
        return
      }
      await confirm(shown.view)
    } finally {
      setConfirming(false)
    }
  }
  const liveMoved = live.lossPrint !== shown.base && live.lossPrint !== shown.view.lossPrint
  const touch = () => {
    touched.current = true
  }
  return (
    <div className="cleanup-question" onPointerDownCapture={touch} onKeyDownCapture={touch}>
      <WorktreeCleanupAsk
        info={shown.view}
        stale={!!shown.next || liveMoved}
        remoteToo={remoteToo}
        busy={busy || confirming}
        onKeep={onClose}
        onConfirm={() => void onConfirm()}
        onReread={() => setShown({ view: shown.next ?? live, base: live.lossPrint })}
      />
    </div>
  )
}
