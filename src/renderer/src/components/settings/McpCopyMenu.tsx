import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ItemText } from '../common/Menus'

interface Target {
  profileId: string
  label: string
}

/**
 * Copier un serveur vers un autre agent : un bouton s'il n'y en a qu'un ; un seul bouton et un
 * menu des agents sinon, plutôt que des icônes identiques côte à côte que seule l'infobulle
 * distinguait (chasse 1.4, n° 21).
 */
export function McpCopyMenu({
  name,
  targets,
  onCopy
}: {
  /** Nom du serveur. */
  name: string
  targets: readonly Target[]
  onCopy: (target: Target) => void
}) {
  const { t } = useTranslation()
  const [only] = targets
  if (!only) return null
  if (targets.length === 1) {
    return (
      <button
        className="icon-button small"
        aria-label={t('mcp.server.copyLabel', { name, agent: only.label })}
        title={t('mcp.server.copy', { agent: only.label })}
        onClick={() => onCopy(only)}
        data-testid="mcp-copy"
      >
        <Copy size={13} />
      </button>
    )
  }
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger
        className="icon-button small"
        aria-label={t('mcp.server.copyMenuLabel', { name })}
        title={t('mcp.server.copyMenu')}
        data-testid="mcp-copy"
      >
        <Copy size={13} />
      </Dropdown.Trigger>
      {/* Au-dessus de la fenêtre des réglages (`.dialog`, z-index 61), sous le bouton. */}
      <Dropdown.Portal>
        <Dropdown.Content
          className="menu menu-over-dialog"
          align="end"
          sideOffset={6}
          collisionPadding={12}
          data-testid="mcp-copy-menu"
        >
          <div className="menu-label">{t('mcp.server.copyMenu')}</div>
          {targets.map((target) => (
            <Dropdown.Item
              key={target.profileId}
              className="menu-item"
              onSelect={() => onCopy(target)}
              data-testid="mcp-copy-to"
              data-agent={target.profileId}
            >
              <ItemText title={target.label} />
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}
