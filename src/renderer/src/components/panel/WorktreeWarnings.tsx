/**
 * Avertissements de la barre du worktree (fiche 316), sortis de `WorktreeBar.tsx` : la branche
 * changée ou renommée par l'agent, la tête détachée, le départ d'une HEAD détachée, le worktree
 * partagé avec une autre conversation. Revue C (F1, H1 à H3, M4) : une phrase de tête courte en
 * ambre, le détail en gris ; le nom de branche une fois ; aucune consigne de terminal ; l'icône
 * alignée sur la première ligne.
 */
import type { ReactNode } from 'react'
import { Trans } from 'react-i18next'
import { TriangleExclamationPoint } from 'lucide-react'
import type { WorktreeCycleView } from '@shared/worktree-cycle'

interface Warning {
  key: string
  lead: ReactNode
  detail?: ReactNode
}

type Named = 'moved' | 'renamed' | 'detached' | 'start'

/** Un avertissement : clé i18n de tête et de détail (`worktreeCycle.warn.*`), et leurs valeurs. */
function warning(
  key: string,
  name: Named,
  values: { branch: string; hash: string; from: string }
): Warning {
  const code = { code: <code /> }
  return {
    key,
    lead: <Trans i18nKey={`worktreeCycle.warn.${name}Lead`} values={values} components={code} />,
    detail: <Trans i18nKey={`worktreeCycle.warn.${name}Detail`} values={values} components={code} />
  }
}

/** Ce qu'il faut dire, dans l'ordre ; rien : rien d'affiché. */
function warningsOf(info: WorktreeCycleView): Warning[] {
  const found: Warning[] = []
  if (info.moved) {
    // Revue C H2 : renommée (la branche de Bobine n'existe plus) ou changée.
    found.push(
      warning('moved', info.moved.gone ? 'renamed' : 'moved', {
        branch: info.branch,
        hash: '',
        from: info.moved?.from ?? ''
      })
    )
  }
  if (info.headDetached)
    found.push(
      warning('headDetached', 'detached', {
        branch: info.branch,
        hash: '',
        from: info.moved?.from ?? ''
      })
    )
  if (info.detachedStart) {
    found.push(
      warning('detachedStart', 'start', {
        hash: info.baseShort ?? '',
        branch: info.branch,
        from: ''
      })
    )
  }
  if (info.sharedWith !== undefined) {
    found.push({
      key: 'shared',
      lead: (
        <Trans
          i18nKey="worktreeCycle.warn.sharedLead"
          values={{ title: info.sharedWith }}
          components={{ code: <code /> }}
        />
      )
    })
  }
  return found
}

export function BranchWarnings({ info }: { info: WorktreeCycleView }) {
  return warningsOf(info).map((line) => (
    <div className="worktree-warning" key={line.key} data-testid={`worktree-${line.key}`}>
      <TriangleExclamationPoint size={13} aria-hidden />
      <span className="worktree-warning-text">
        <span className="worktree-warning-lead">{line.lead}</span>
        {line.detail && <span className="worktree-warning-detail"> {line.detail}</span>}
      </span>
    </div>
  ))
}
