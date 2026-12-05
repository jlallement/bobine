import { RefreshCw, SquareTerminal } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OrphanWorktree } from '@shared/worktree-cycle'
import { ipcErrorText } from '../../ipc-errors'
import '../../worktree-rows.css'

/**
 * Réglages › Données › Worktrees orphelins (fiches 110, 136) : les worktrees de Bobine sans
 * conversation. Fiche 329 (ADR-0085) : en lecture seule — Bobine n'en supprime aucun ; « Ouvrir le
 * terminal » dans le worktree, où git (ou l'agent) les garde ou les retire. Relue à l'ouverture et
 * par « Rechercher ».
 */
export function OrphanWorktrees() {
  const { t } = useTranslation()
  const [orphans, setOrphans] = useState<OrphanWorktree[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const fetchList = useCallback(
    () =>
      window.api.worktree
        .orphans()
        .then((found) => {
          setOrphans(found)
          setError(null)
        })
        .catch((e: unknown) => setError(ipcErrorText(e)))
        .finally(() => setLoading(false)),
    []
  )
  useEffect(() => {
    void fetchList()
  }, [fetchList])
  const load = () => {
    setLoading(true)
    void fetchList()
  }
  const terminal = (orphan: OrphanWorktree) =>
    void window.api.worktree.openTerminal(orphan.path).catch((e: unknown) => {
      setError(ipcErrorText(e))
    })
  return (
    <>
      <h3 className="settings-h3 settings-heading-row">
        {t('settings.data.orphans.label')}
        <button
          className="icon-button small"
          aria-label={t('settings.data.orphans.refresh')}
          title={t('settings.data.orphans.refresh')}
          disabled={loading}
          onClick={load}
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
          {(orphans ?? []).map((orphan) => (
            <li key={orphan.path} className="orphan-row" data-testid="orphans-row">
              <span className="orphan-main" title={orphan.path}>
                <span className="mono orphan-name">{orphan.branch || orphan.path}</span>
                {orphan.missing && (
                  <span className="orphan-loss" data-testid="orphans-missing">
                    {t('settings.data.orphans.missing')}
                  </span>
                )}
              </span>
              {!orphan.missing && (
                <button
                  className="btn small"
                  aria-label={t('settings.data.orphans.terminalLabel', { path: orphan.path })}
                  onClick={() => terminal(orphan)}
                  data-testid="orphans-terminal"
                >
                  <SquareTerminal size={13} aria-hidden />
                  {t('changes.git.openTerminal')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
