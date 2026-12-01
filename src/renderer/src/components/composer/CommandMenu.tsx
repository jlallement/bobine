import { useEffect, useRef } from 'react'
import type { AgentCommand } from '@shared/agent'
import { useMenuPlacement } from './menu-placement'
import { useTranslation } from 'react-i18next'
import { optionId } from './menu-aria'

interface Props {
  /** Identifiant de la liste, que la saisie commande (fiche 321). */
  listId: string
  items: AgentCommand[]
  active: number
  /** Agent de la conversation : badge de ses propres commandes. */
  agentLabel: string
  onHover: (index: number) => void
  onPick: (command: AgentCommand) => void
}

/**
 * Liste des commandes « / » contre la zone de saisie, comme dans Claude Code : au-dessus, ou en
 * dessous quand il y a plus de place (écran d'accueil), sans jamais déborder de la fenêtre.
 */
export function CommandMenu({ listId, items, active, agentLabel, onHover, onPick }: Props) {
  const { t } = useTranslation()
  const menu = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const placement = useMenuPlacement(menu)

  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [active])

  return (
    <div
      ref={menu}
      className={`command-menu ${placement.side}`}
      style={{ maxHeight: placement.maxHeight }}
      data-placement={placement.side}
      data-testid="command-menu"
    >
      <div className="menu-label">{t('commandMenu.title')}</div>
      {/* La liste seule (fiche 321) : le titre et le pied restent hors des options. */}
      <div
        className="command-list"
        ref={list}
        role="listbox"
        id={listId}
        aria-label={t('commandMenu.title')}
      >
        {items.length === 0 ? (
          <div className="command-empty">{t('commandMenu.empty')}</div>
        ) : (
          items.map((command, i) => (
            <button
              key={command.name}
              type="button"
              role="option"
              id={optionId(listId, i)}
              aria-selected={i === active}
              aria-disabled={command.unavailable ? true : undefined}
              data-index={i}
              className={`command-item${i === active ? ' active' : ''}${command.unavailable ? ' unavailable' : ''}`}
              // mousedown : garde le focus dans la zone de saisie.
              onMouseDown={(e) => {
                e.preventDefault()
                // Grisée (pas possible pour le moment) : rien ne part, la raison est dite.
                if (!command.unavailable) onPick(command)
              }}
              onMouseMove={() => onHover(i)}
              data-testid="command-item"
            >
              <span className="command-name">
                /{command.name}
                {command.hint && <span className="command-hint"> {command.hint}</span>}
              </span>
              <span className="command-description">
                {command.unavailable ?? command.description}
              </span>
              {/* Hors de la description (coupée si elle est longue) : toujours visibles. Commande
                  de l'app : valable avec chaque agent ; seul celui de la conversation est nommé
                  (fiche 272, recette : « IBM Bob » dans une conversation OpenCode). */}
              <span
                className="command-sources"
                {...(command.source === 'app' ? { title: t('commandMenu.appCommand') } : {})}
              >
                {command.source === 'app' ? (
                  <span className="command-source from-app">{agentLabel}</span>
                ) : (
                  <span
                    className={`command-source${command.source ? ` from-${command.source}` : ''}`}
                  >
                    {command.source === 'user'
                      ? t('commandMenu.source.user')
                      : command.source === 'project'
                        ? t('commandMenu.source.project')
                        : agentLabel}
                  </span>
                )}
              </span>
            </button>
          ))
        )}
      </div>
      <div className="command-footer">{t('commandMenu.keys')}</div>
    </div>
  )
}
