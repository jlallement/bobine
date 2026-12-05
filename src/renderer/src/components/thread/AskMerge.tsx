import { GitMerge } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ipcErrorText } from '../../ipc-errors'

/**
 * Gestes des cartes de travaux sur les branches (fiche 329, git light) : ouvrir la vue Git d'un
 * travail, et « Demander à l'agent de fusionner ». Bobine ne fusionne rien : la consigne part à
 * l'agent de la conversation mère (`worktree:askMerge`), qui fusionne dans le fil.
 */
export interface ChildActions {
  /** Ouvre le travail et sa vue Git ; `conversation` : la vue de ses modifications. */
  openGit: (childId: string, view?: 'conversation') => void
  askMerge: (ids: string[]) => Promise<unknown>
}

export function childActions(openGit: ChildActions['openGit']): ChildActions {
  return { openGit, askMerge: (ids) => window.api.worktree.askMerge(ids) }
}

/** « Demander à l'agent de fusionner » : une consigne, puis « Consigne envoyée ». */
export function AskMergeButton({
  ids,
  actions,
  secondary = false,
  onWarn
}: {
  ids: readonly string[]
  actions: ChildActions | undefined
  /** Une autre action est la principale (« Faire corriger ») : celle-ci passe en second. */
  secondary?: boolean
  onWarn?: ((text: string) => void) | undefined
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  if (!actions || ids.length === 0) return null
  const ask = () => {
    setState('sending')
    actions.askMerge([...ids]).then(
      () => setState('sent'),
      (error: unknown) => {
        setState('idle')
        onWarn?.(ipcErrorText(error))
      }
    )
  }
  return (
    <button
      type="button"
      className={`btn small${secondary ? '' : ' primary'}`}
      title={t('askMerge.label')}
      disabled={state !== 'idle'}
      onClick={ask}
      data-testid="ask-merge"
      data-state={state}
    >
      <GitMerge size={13} aria-hidden />
      {t(state === 'sent' ? 'askMerge.sent' : 'askMerge.action')}
    </button>
  )
}
