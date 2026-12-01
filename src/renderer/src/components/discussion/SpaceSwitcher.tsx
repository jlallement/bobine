import { CodeXml, MessageCircle } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConversationSpace } from '@shared/agent'
import { SHORTCUTS } from '@shared/shortcuts'

const keysOf = (command: string) => SHORTCUTS.find((s) => s.command === command)?.keys ?? ''

const SPACES: readonly ConversationSpace[] = ['code', 'discussion']

/**
 * Sélecteur d'espace en tête de la barre latérale (fiche 224) : Code | Discussion. Motif d'onglets
 * à activation manuelle (fiche 321, APG, changement lourd) : un seul arrêt de Tab, l'onglet
 * choisi ; les flèches, Début et Fin ne font que déplacer le focus ; Entrée ou Espace choisit
 * (le bouton). Choisir aussitôt ouvrait l'espace, dont la saisie prenait le focus.
 */
export function SpaceSwitcher(props: {
  space: ConversationSpace
  onChoose: (space: ConversationSpace) => void
}) {
  const { t } = useTranslation()
  const buttons = useRef(new Map<ConversationSpace, HTMLButtonElement | null>())
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Depuis l'onglet qui a le focus (pas forcément le choisi).
    const focused = SPACES.find((space) => buttons.current.get(space) === document.activeElement)
    const at = SPACES.indexOf(focused ?? props.space)
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? SPACES[(at + 1) % SPACES.length]
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? SPACES[(at + SPACES.length - 1) % SPACES.length]
          : event.key === 'Home'
            ? SPACES[0]
            : event.key === 'End'
              ? SPACES[SPACES.length - 1]
              : undefined
    if (!next) return
    event.preventDefault()
    buttons.current.get(next)?.focus()
  }
  const tab = (space: ConversationSpace, icon: React.ReactNode, command: string) => (
    <button
      ref={(element) => void buttons.current.set(space, element)}
      type="button"
      role="tab"
      aria-selected={props.space === space}
      tabIndex={props.space === space ? 0 : -1}
      onClick={() => props.onChoose(space)}
      data-testid={`space-${space}`}
    >
      {icon}
      {t(`discussion.space.${space}`)}
      <kbd>{keysOf(command)}</kbd>
    </button>
  )
  return (
    <div
      className="space-switch"
      role="tablist"
      aria-label={t('discussion.space.label')}
      onKeyDown={onKeyDown}
    >
      {tab('code', <CodeXml size={14} />, 'space-code')}
      {tab('discussion', <MessageCircle size={14} />, 'space-discussion')}
    </div>
  )
}
