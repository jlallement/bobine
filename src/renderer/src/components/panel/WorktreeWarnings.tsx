/**
 * Avertissements de la barre du worktree (fiche 316), sortis de `WorktreeBar.tsx` : la branche
 * changée par l'agent, la tête détachée, le worktree partagé avec une autre conversation.
 */
import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { TriangleExclamationPoint } from 'lucide-react'
import type { WorktreeCycleView } from '@shared/worktree-cycle'

/**
 * Fiche 316 : ce qui a bougé sous le worktree — branche changée par l'agent, tête détachée —, le
 * départ d'une HEAD détachée (que faire, sans consigne de terminal), et le worktree partagé avec
 * une autre conversation (« Repartir »). Rien : rien d'affiché.
 */
export function BranchWarnings({ info }: { info: WorktreeCycleView }) {
  const { t } = useTranslation()
  const lines: { key: string; text: ReactNode }[] = []
  const code = { code: <code /> }
  if (info.moved) {
    lines.push({
      key: 'moved',
      text: (
        <Trans
          i18nKey="worktreeCycle.state.moved"
          values={{ branch: info.branch, from: info.moved.from }}
          components={code}
        />
      )
    })
  }
  if (info.headDetached) {
    lines.push({
      key: 'headDetached',
      text: (
        <Trans
          i18nKey="worktreeCycle.state.headDetached"
          values={{ branch: info.branch }}
          components={code}
        />
      )
    })
  }
  if (info.detachedStart) {
    lines.push({
      key: 'detachedStart',
      text: (
        <Trans
          i18nKey="worktreeCycle.state.detachedStart"
          values={{ hash: info.baseShort, branch: info.branch }}
          components={code}
        />
      )
    })
  }
  if (info.sharedWith !== undefined) {
    lines.push({ key: 'shared', text: t('worktreeCycle.state.shared', { title: info.sharedWith }) })
  }
  return lines.map((line) => (
    <div className="worktree-warning" key={line.key} data-testid={`worktree-${line.key}`}>
      <TriangleExclamationPoint size={13} />
      <span>{line.text}</span>
    </div>
  ))
}
