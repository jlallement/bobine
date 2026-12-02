import { PanelLeft, SquarePen } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { platformFeatures } from '../../platform-features'
import { AppMenuButton } from '../common/AppMenu'
import { Tip } from '../common/Menus'

/**
 * Focus perdu ou resté dans la barre latérale qui se replie (fiche 321) : elle devient `inert`, le
 * focus tomberait sur la page ; il va au bouton qui la rouvre. Un focus ailleurs (la saisie, après
 * le raccourci) ne bouge pas.
 */
export function focusLeftBehind(): boolean {
  const active = document.activeElement
  return !active || active === document.body || !!active.closest('.sidebar')
}

/**
 * En-tête de la conversation, barre latérale repliée : le menu ☰ hors macOS (fiche 145), puis
 * « Afficher la barre latérale » et « Nouvelle conversation ».
 */
export function CollapsedSidebarButtons({
  onShowSidebar,
  onNew
}: {
  onShowSidebar: () => void
  onNew: () => void
}) {
  const { t } = useTranslation()
  const show = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focusLeftBehind()) show.current?.focus()
  }, [])
  return (
    <>
      {!platformFeatures().appMenu && <AppMenuButton />}
      <Tip label={t('app.showSidebar')} command="toggle-sidebar">
        <button
          ref={show}
          className="icon-button no-drag"
          onClick={onShowSidebar}
          data-testid="sidebar-show"
          aria-label={t('app.showSidebar')}
        >
          <PanelLeft size={18} />
        </button>
      </Tip>
      <Tip label={t('app.newConversation')} command="new-conversation">
        <button
          className="icon-button no-drag"
          onClick={onNew}
          aria-label={t('app.newConversation')}
        >
          <SquarePen size={17} />
        </button>
      </Tip>
    </>
  )
}

/**
 * Barre latérale rouverte (fiche 321) : le bouton « Afficher » vient de disparaître sous le focus ;
 * le focus va à « Masquer la barre latérale », à la même place. Rien au premier rendu.
 */
export function useFocusOnReopen(open: boolean) {
  const hide = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(open)
  useEffect(() => {
    const reopened = open && !wasOpen.current
    wasOpen.current = open
    const active = document.activeElement
    if (reopened && (!active || active === document.body)) hide.current?.focus()
  }, [open])
  return hide
}
