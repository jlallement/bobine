import { RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { folderName } from '@shared/windows-paths'
import { asideOrigin, type OrphanWorktree } from '@shared/worktree-cycle'
import { ipcErrorText } from '../../ipc-errors'
import { ConfirmBlock } from '../panel/ConfirmBlock'
import { useConfirm } from './ConfirmRow'

/**
 * Réglages › Données › Worktrees orphelins (fiches 110, 136) : les worktrees de Bobine dont
 * la conversation a été supprimée sans eux, avec « Nettoyer » (dossier et branche supprimés),
 * confirmé dans la ligne (fiche 126) : c'est une suppression, avec ce qu'ils contiennent.
 * Relue quand la corbeille change (fiche 228) ; le main refuse de toute façon un worktree qu'une
 * conversation tient encore, même désigné par une liste périmée. Fiche 316 (revue C, M3, F2, F3) :
 * la confirmation est celle de toute la fiche (`ConfirmBlock`), les pertes en ambre comme dans la
 * vue Git, avec les vrais noms des éléments ignorés ; seule la branche de Bobine est supprimée.
 */
interface Loss {
  id: string
  text: string
}

const names = (list: readonly string[]) =>
  list.length > 3 ? `${list.slice(0, 3).join(', ')}…` : list.join(', ')

export function OrphanWorktrees() {
  const { t } = useTranslation()
  const [orphans, setOrphans] = useState<OrphanWorktree[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const confirm = useConfirm()
  // Revue de l'incrément 3 (I5) : après « Reprendre », la ligne disparaît ; le focus va au bouton
  // « Rechercher » du titre, une fois la liste relue (jamais sur une ligne partie).
  const refreshButton = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (!refocus.current || busy !== null) return
    refocus.current = false
    refreshButton.current?.focus()
  }, [busy])
  // Revue B v3 D2 : la ligne telle qu'elle était à l'ouverture de la question, celle qui est confirmée.
  const [shown, setShown] = useState<OrphanWorktree | null>(null)
  const load = (promise: Promise<OrphanWorktree[]>) =>
    promise
      .then((found) => {
        setOrphans(found)
        setError(null)
      })
      .catch((e: unknown) => setError(ipcErrorText(e)))
      .finally(() => setBusy(null))
  // Revue C (G5) : un effacement en cours (gros dossier) : la liste est relue jusqu'à sa fin.
  const erasing = !!orphans?.some((o) => o.purgeErasing)
  useEffect(() => {
    if (!erasing) return
    const timer = setTimeout(() => void load(window.api.worktree.orphans()), 1500)
    return () => clearTimeout(timer)
  }, [erasing, orphans])
  useEffect(() => {
    void load(window.api.worktree.orphans())
    return window.api.worktree.onOrphansChanged(() => void load(window.api.worktree.orphans()))
  }, [])
  /** « Nettoyer » refusé (worktree tenu entre-temps) : l'erreur reste dite, la liste est relue. */
  const reread = (action: Promise<OrphanWorktree[]>) =>
    action.catch(async (e: unknown) => {
      const found = await window.api.worktree.orphans().catch(() => orphans ?? [])
      setOrphans(found)
      throw e
    })
  const clean = (orphan: OrphanWorktree) => reread(window.api.worktree.removeOrphan(orphan))
  /** Ce qui serait perdu, une entrée par perte ; illisible : dit, et le main refuse. */
  const losses = (orphan: OrphanWorktree, named: boolean): Loss[] =>
    (
      [
        orphan.unreadable && {
          id: 'unreadable',
          text: t('settings.data.orphans.detail_unreadable')
        },
        orphan.dirty > 0 && {
          id: 'dirty',
          text: t('settings.data.orphans.detail_dirty', { count: orphan.dirty })
        },
        orphan.ahead > 0 && {
          id: 'ahead',
          text: t('settings.data.orphans.detail_ahead', { count: orphan.ahead })
        },
        // Fiche 316 : éléments ignorés (`.env.local`…) effacés avec lui, dits avant.
        orphan.ignored > 0 && {
          id: 'ignored',
          text:
            named && orphan.ignoredNames?.length
              ? t('settings.data.orphans.ignoredNamed', {
                  count: orphan.ignored,
                  files: names(orphan.ignoredNames)
                })
              : t('settings.data.orphans.detail_ignored', { count: orphan.ignored })
        }
      ] as (Loss | false | undefined)[]
    ).filter((loss): loss is Loss => !!loss)
  const detail = (orphan: OrphanWorktree) =>
    losses(orphan, false)
      .map((loss) => loss.text)
      .join(' · ')
  return (
    <>
      <h3 className="settings-h3 settings-heading-row">
        {t('settings.data.orphans.label')}
        <button
          ref={refreshButton}
          className="icon-button small"
          aria-label={t('settings.data.orphans.refresh')}
          title={t('settings.data.orphans.refresh')}
          disabled={busy !== null}
          onClick={() => {
            setBusy('refresh')
            void load(window.api.worktree.orphans())
          }}
          data-testid="orphans-refresh"
        >
          <RefreshCw size={13} />
        </button>
      </h3>
      <p className="settings-row-hint">{t('settings.data.orphans.hint')}</p>
      {error && <p className="settings-row-hint confirm-warning">{error}</p>}
      {orphans && orphans.length === 0 ? (
        <ul className="settings-list">
          <li className="settings-list-empty" data-testid="orphans-none">
            {t('settings.data.orphans.none')}
          </li>
        </ul>
      ) : (
        <ul className="settings-list" data-testid="orphans">
          {(orphans ?? []).map((orphan) => {
            const asking = confirm.asking === orphan.path && shown !== null
            // Revue finale C 2 (G1) : un effacement interrompu, déjà nettoyé : rien à confirmer.
            if (orphan.purge) {
              return (
                <AsideRow
                  key={orphan.path}
                  orphan={orphan}
                  busy={busy !== null}
                  onAct={(action) => {
                    setBusy(orphan.path)
                    refocus.current = true
                    void load(reread(action))
                  }}
                  onError={(e) => setError(ipcErrorText(e))}
                />
              )
            }
            return (
              <li key={orphan.path} className="orphan-row">
                <span className="orphan-main" title={orphan.path}>
                  <span className="mono orphan-name">{orphan.branch || orphan.path}</span>
                  {/* Revue C v3 D9 : une perte ne se coupe pas, elle passe à la ligne. */}
                  {detail(orphan) && (
                    <span className="worktree-loss-inline orphan-loss" data-testid="orphans-loss">
                      {detail(orphan)}
                    </span>
                  )}
                </span>
                {/* Revue C v3 D3 : pendant la question, elle remplace le bouton, en dessous. */}
                {!asking && (
                  <button
                    className="btn small"
                    disabled={busy !== null}
                    aria-label={t('settings.data.orphans.cleanLabel', { path: orphan.path })}
                    data-orphan-path={orphan.path}
                    onClick={() => {
                      setShown(orphan)
                      confirm.ask(orphan.path)
                    }}
                    data-testid="orphans-clean"
                  >
                    <Trash2 size={13} />
                    {t('settings.data.orphans.clean')}
                  </button>
                )}
                {asking && (
                  <OrphanQuestion
                    shown={shown}
                    current={orphan}
                    losses={losses}
                    onRefuse={confirm.done}
                    onReread={() => setShown(orphan)}
                    onClean={() => {
                      confirm.done()
                      setBusy(orphan.path)
                      void load(clean(shown))
                    }}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/**
 * La question d'un orphelin (fiche 316) : la ligne figée à son ouverture (`shown`) ; si la liste
 * relue dit autre chose (`current`), la question le dit et redemande. Le focus revient ensuite au
 * bouton « Nettoyer » de la ligne.
 */
function OrphanQuestion({
  shown,
  current,
  losses,
  onRefuse,
  onReread,
  onClean
}: {
  shown: OrphanWorktree
  current: OrphanWorktree
  losses: (orphan: OrphanWorktree, named: boolean) => { id: string; text: string }[]
  onRefuse: () => void
  onReread: () => void
  onClean: () => void
}) {
  const { t } = useTranslation()
  const changed = current.print !== shown.print
  const path = shown.path
  return (
    <ConfirmBlock
      testId="orphans-confirm"
      question={
        shown.branch
          ? t('settings.data.orphans.cleanAsk', { branch: shown.branch })
          : t('settings.data.orphans.cleanAskNoBranch', { path: shown.path })
      }
      losses={[
        ...losses(shown, true),
        ...(changed ? [{ id: 'changed', text: t('worktreeCycle.cleanup.changed') }] : [])
      ]}
      refuse={t('settings.data.orphans.keep')}
      action={changed ? t('worktreeCycle.cleanup.reread') : t('settings.data.orphans.clean')}
      danger={!changed}
      onRefuse={onRefuse}
      onAction={changed ? onReread : onClean}
      returnFocus={() =>
        [...document.querySelectorAll<HTMLElement>('[data-orphan-path]')].find(
          (button) => button.dataset['orphanPath'] === path
        )
      }
    />
  )
}

/**
 * Un dossier mis de côté (revue finale C 2, G1) : « Reprendre » l'effacement ; refusé, la raison
 * (I6). Revue C de 3 bis (J2) : un worktree verrouillé resté mis de côté se remet à la place où
 * git l'attend, si elle est libre ; prise, ou sans place sûre (I6), seul « Ouvrir le dossier » est
 * proposé : rien n'est effacé.
 */
function AsideRow({
  orphan,
  busy,
  onAct,
  onError
}: {
  orphan: OrphanWorktree
  busy: boolean
  onAct: (action: Promise<OrphanWorktree[]>) => void
  onError: (error: unknown) => void
}) {
  const { t } = useTranslation()
  const home = orphan.purgeBlocked === 'registered' ? orphan.purgeHome : undefined
  // Revue C de 9017cfab (K1) : une ligne ; la place, entière, est dans l'infobulle de la ligne.
  const reason = orphan.purgeErasing
    ? t('settings.data.orphans.erasing')
    : home
      ? t(
          orphan.purgeHomeTaken
            ? 'settings.data.orphans.homeTaken'
            : 'settings.data.orphans.homeFree'
        )
      : orphan.purgeBlocked
        ? t(`settings.data.orphans.purgeBlocked.${orphan.purgeBlocked}`)
        : t('settings.data.orphans.purge')
  const ref = { root: orphan.root, path: orphan.path, branch: '', purge: true as const }
  // Revue A de 3 bis (I6) : sans place sûre (illisible, ou git l'enregistre ailleurs), seul « Ouvrir
  // le dossier » est proposé ; rien n'est effacé.
  const stuck = orphan.purgeBlocked === 'unreadable' || orphan.purgeBlocked === 'registered'
  return (
    <li className="orphan-row" data-testid="orphans-purge">
      <span className="orphan-main orphan-aside" title={home ?? orphan.path}>
        {/* Le nom du worktree que l'utilisateur reconnaît ; le nom interne en infobulle. */}
        <span className="mono orphan-name" title={folderName(orphan.path)}>
          {asideOrigin(folderName(orphan.path)) ?? folderName(orphan.path)}
        </span>
        <span className="muted orphan-why">{reason}</span>
      </span>
      {orphan.purgeErasing ? null : home && !orphan.purgeHomeTaken ? (
        <button
          className="btn small"
          disabled={busy}
          aria-label={t('settings.data.orphans.restoreLabel', { path: orphan.path, home })}
          onClick={() => onAct(window.api.worktree.aside(ref, 'restore'))}
          data-testid="orphans-restore"
        >
          {t('settings.data.orphans.restore')}
        </button>
      ) : home || stuck ? (
        <button
          className="btn small"
          disabled={busy}
          aria-label={t('settings.data.orphans.revealLabel', { path: orphan.path })}
          onClick={() => void window.api.worktree.aside(ref, 'reveal').catch(onError)}
          data-testid="orphans-reveal"
        >
          {t('settings.data.orphans.reveal')}
        </button>
      ) : (
        <button
          className="btn small"
          // Revue A et C de l'incrément 3 : refusé, le bouton dit pourquoi (I6).
          disabled={busy || !!orphan.purgeBlocked}
          {...(orphan.purgeBlocked ? { title: reason, 'aria-description': reason } : {})}
          aria-label={t('settings.data.orphans.resumeLabel', { path: orphan.path })}
          onClick={() => onAct(window.api.worktree.removeOrphan(ref))}
          data-testid="orphans-resume"
        >
          {t('settings.data.orphans.resume')}
        </button>
      )}
    </li>
  )
}
