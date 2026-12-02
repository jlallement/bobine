import { useState, type ReactNode } from 'react'
import type { CommitCheck } from '@shared/commit-check'
import { ipcErrorText } from '../../ipc-errors'
import { ConflictStop, MarkersConfirm } from './git/CommitGuard'
import '../../git-view.css'

/**
 * Règle de la fiche 312 (conflit ou marqueurs) appliquée aux autres commits de l'app (fiche 316) :
 * « Committer » de la barre du worktree et « Committer d'abord ». Avant de committer, `check` lit
 * les cochés : un fichier non fusionné refuse (`ConflictStop`), des marqueurs demandent « Committer
 * quand même » (`MarkersConfirm`), mêmes textes et mêmes boutons que la vue Git.
 */
export function useCommitStop(check: ((paths: string[]) => Promise<CommitCheck>) | undefined): {
  /** Committe (`go`) si rien ne l'arrête, sinon montre pourquoi. */
  gate: (paths: string[], go: () => void) => Promise<void>
  /** L'arrêt à montrer sous le formulaire, ou rien. */
  stop: (busy: boolean) => ReactNode
} {
  const [found, setFound] = useState<{ check: CommitCheck; go: () => void } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const gate = async (paths: string[], go: () => void) => {
    setError(null)
    if (!check) return go()
    let result: CommitCheck
    try {
      result = await check(paths)
    } catch (e: unknown) {
      // Dans le doute, rien ne part (zéro perte) : l'erreur est dite.
      setError(ipcErrorText(e))
      return
    }
    if (result.unmerged.length > 0 || result.markers.length > 0) {
      setFound({ check: result, go })
      return
    }
    setFound(null)
    go()
  }
  const stop = (busy: boolean): ReactNode => {
    if (error) {
      return (
        <p className="git-warn git-stop" role="alert" data-testid="commit-check-error">
          {error}
        </p>
      )
    }
    if (!found) return null
    if (found.check.unmerged.length > 0) {
      return <ConflictStop paths={found.check.unmerged} editor={null} takeFocus />
    }
    return (
      <MarkersConfirm
        markers={found.check.markers}
        busy={busy}
        onConfirm={() => {
          const { go } = found
          setFound(null)
          go()
        }}
        onCancel={() => setFound(null)}
      />
    )
  }
  return { gate, stop }
}
