import { FileDiff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { changesSummary } from '@shared/changes'
import { LineTotals } from '../common/LineTotals'
import { Tip } from '../common/Menus'

/**
 * Raccourci des modifications dans l'en-tête de la conversation (fiche 021) : « 2 +6 −1 », qui
 * ouvre ou ferme l'onglet Modifications ; rien tant que l'agent n'a rien modifié.
 */
export function ChangesToggle({
  changes,
  open,
  onToggle
}: {
  changes: ReturnType<typeof changesSummary>
  /** L'onglet Modifications est affiché. */
  open: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation()
  if (changes.files === 0) return null
  // Jamais « +0 −0 » inventé, même pour un lecteur d'écran (fiches 272, 335).
  const changesLabel = ({ files, added, removed, unknown = 0, binary = 0 }: typeof changes) =>
    unknown + binary >= files
      ? t('a11y.changesNoTotals', { action: t('app.showChanges'), count: files })
      : t('a11y.changes', { action: t('app.showChanges'), count: files, added, removed }) +
        (unknown > 0 ? t('a11y.changesNotCounted', { count: unknown }) : '')
  return (
    <Tip label={open ? t('app.hideChanges') : t('app.showChanges')} command="show-changes">
      <button
        className={`icon-button panel-toggle no-drag${open ? ' active' : ''}`}
        onClick={onToggle}
        // Nom stable, état dit par `aria-expanded` (revue de la fiche 321) : l'onglet ouvert ou non.
        aria-expanded={open}
        aria-label={changesLabel(changes)}
        data-testid="changes-toggle"
        // Ouvre la vue Modifications : la liste Git peut y prendre le clavier (fiche 327).
        data-opens-changes
      >
        <FileDiff size={15} />
        {changes.files}
        <LineTotals {...changes} />
      </button>
    </Tip>
  )
}
