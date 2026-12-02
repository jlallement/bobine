import { useTranslation } from 'react-i18next'
import { usePresentation } from '../../presentation'
import { costText, formatEstimate, formatTokens, isEstimate } from '@shared/usage'
import type {
  CostMap,
  UsageConversationRow,
  UsageModelRow,
  UsageProjectRow,
  UsageSeries
} from '@shared/usage-stats'
import { boardModelFree, costPerTurn, orderedCosts, seriesColor } from '../../usage-board'
import { SettingsCard, SettingsTitle } from '../settings/rows'

/**
 * Coûts d'une ligne, par unité, jamais additionnés ; « non communiqué » sans aucun. Un coût nul en
 * monnaie : « gratuit » seulement pour un modèle qui se dit gratuit (`free`), sinon « coût
 * inconnu » (fiche 266).
 */
export function CostText({
  costs,
  units,
  free = false
}: {
  costs: CostMap
  units: readonly string[]
  free?: boolean
}) {
  const { t } = useTranslation()
  const list = orderedCosts(costs, units)
  if (list.length === 0) return <small>{t('usage.board.unknown')}</small>
  return <>{list.map(([currency, amount]) => costText({ amount, currency }, free)).join(' · ')}</>
}

/**
 * « Par modèle » : modèle (ou l'agent, s'il n'en annonce pas), échanges, jetons entrée · sortie,
 * coût et coût par échange. La pastille a la couleur de la série du graphique affiché.
 */
export function ModelTable({
  rows,
  units,
  colorOf
}: {
  rows: readonly UsageModelRow[]
  units: readonly string[]
  colorOf: (row: UsageModelRow) => UsageSeries | undefined
}) {
  const { t } = useTranslation()
  const presenting = usePresentation()
  return (
    <>
      <SettingsTitle>{t('usage.board.byModel')}</SettingsTitle>
      <SettingsCard testId="usage-models">
        {/* Large : défile dans sa carte en fenêtre étroite, la page ne défile pas de côté. */}
        <div className="activity-table-scroll">
          <table className="usage-table wide">
            <thead>
              <tr>
                <th>{t('usage.board.columns.model')}</th>
                <th>{t('usage.board.columns.turns')}</th>
                <th>{t('usage.board.columns.tokens')}</th>
                {!presenting && (
                  <th>
                    {units.some(isEstimate)
                      ? t('usage.board.columns.costEstimate')
                      : t('usage.board.columns.cost')}
                  </th>
                )}
                {!presenting && <th>{t('usage.board.columns.perTurn')}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const perTurn = units.flatMap((unit) => {
                  const amount = costPerTurn(row, unit)
                  return amount === undefined ? [] : [formatEstimate({ amount, currency: unit })]
                })
                return (
                  <tr key={row.key} data-testid="usage-model-row">
                    <td>
                      <span
                        className="usage-dot"
                        style={{ background: seriesColor(colorOf(row)?.slot ?? null) }}
                      />
                      {row.model ?? row.agentLabel}{' '}
                      <small>· {row.model ? row.agentLabel : t('usage.board.modelUnknown')}</small>
                    </td>
                    <td>{row.turns}</td>
                    <td>
                      {row.turnsWithoutTokens === row.turns ? (
                        <small>{t('usage.board.unknown')}</small>
                      ) : (
                        t('usage.board.inOut', {
                          input: formatTokens(row.input, true),
                          output: formatTokens(row.output, true)
                        })
                      )}
                    </td>
                    {!presenting && (
                      <td>
                        <CostText
                          costs={row.costs}
                          units={units}
                          free={boardModelFree(row.key, row.model)}
                        />
                      </td>
                    )}
                    {!presenting && <td>{perTurn.length ? perTurn.join(' · ') : '—'}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </SettingsCard>
    </>
  )
}

/** « Par projet » : les worktrees comptent pour leur dépôt ; une barre proportionnelle. */
export function ProjectTable({ rows }: { rows: readonly UsageProjectRow[] }) {
  const { t } = useTranslation()
  const max = Math.max(1, ...rows.map((r) => r.turns))
  return (
    <div>
      <SettingsTitle>{t('usage.board.byProject')}</SettingsTitle>
      <SettingsCard testId="usage-projects">
        <table className="usage-table">
          {/* Rangées par nombre d'échanges : la colonne le dit (chasse 1.4, n° 14). */}
          <thead>
            <tr>
              <th>{t('usage.board.columns.project')}</th>
              <th>{t('usage.board.columns.turns')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} data-testid="usage-project-row">
                <td className="usage-name" title={(!row.discussions && row.key) || undefined}>
                  {row.discussions
                    ? t('usage.board.discussions')
                    : row.name || <small>{t('usage.board.noFolder')}</small>}
                </td>
                <td>
                  <span className="usage-bar-cell">
                    <i style={{ width: `${Math.max(4, (row.turns / max) * 90)}px` }} />
                    {row.turns}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SettingsCard>
    </div>
  )
}

/** Les conversations les plus actives (par échanges) ; un clic ouvre la conversation. */
export function ConversationTable({
  rows,
  units,
  onOpen
}: {
  rows: readonly UsageConversationRow[]
  units: readonly string[]
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div>
      <SettingsTitle>{t('usage.board.topConversations')}</SettingsTitle>
      <SettingsCard testId="usage-conversations">
        <table className="usage-table">
          {/* Rangées par nombre d'échanges : la colonne le dit (chasse 1.4, n° 14). */}
          <thead>
            <tr>
              <th>{t('usage.board.columns.conversation')}</th>
              <th>{t('usage.board.columns.turns')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              // Pas de modèle connu par conversation ici : un coût nul est « coût inconnu ».
              const costs = orderedCosts(row.costs, units)
                .map(([currency, amount]) => costText({ amount, currency }, false))
                .join(' · ')
              const tip = [row.agentLabel, formatTokens(row.tokens, true), costs]
                .filter(Boolean)
                .join(' · ')
              return (
                <tr key={row.id} data-testid="usage-conversation-row">
                  <td className="usage-name">
                    {row.title !== undefined ? (
                      <button
                        className="usage-link"
                        title={tip}
                        onClick={() => onOpen(row.id)}
                        data-testid="usage-conversation-open"
                      >
                        {row.title}
                      </button>
                    ) : (
                      <small title={tip}>{t('usage.board.deleted')}</small>
                    )}
                  </td>
                  {/* Rangées par nombre d'échanges : l'unité le dit (chasse 1.4, n° 14). */}
                  <td>{row.turns}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </SettingsCard>
    </div>
  )
}
