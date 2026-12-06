import type { AppDialogsState } from './components/dialogs/AppDialogs'
import { stepConversation } from './app-commands'
import { panelCommandsOutsidePages } from './app-page-panel'
import { focusComposer } from './useAside'
import type { useActivityPage } from './useActivityPage'
import type { Conversations } from './useConversations'
import type { useConversationFind } from './useConversationFind'
import { useMenuCommands } from './useMenuCommands'
import type { usePanel } from './usePanel'
import type { useSpace } from './useSpace'

/** Commandes du menu macOS et de leurs raccourcis (fiche 027). Sorti d'`App.tsx` tel quel. */
export function useAppMenuCommands(app: {
  c: Pick<Conversations, 'list' | 'activeId' | 'select' | 'cancel'>
  spaces: Pick<ReturnType<typeof useSpace>, 'create' | 'choose'>
  dialogs: Pick<AppDialogsState, 'openSearch' | 'setResuming' | 'setSettingsSection'>
  panel: ReturnType<typeof usePanel>
  find: Pick<ReturnType<typeof useConversationFind>, 'find' | 'openFind' | 'threadFind'>
  startAside: () => void
  toggleSidebar: () => void
  activity: Pick<ReturnType<typeof useActivityPage>, 'open' | 'show'>
}) {
  const { c, spaces, dialogs, panel, startAside, activity } = app
  const { find, openFind, threadFind } = app.find
  const goTo = (delta: number) => {
    const id = stepConversation(c.list, c.activeId, delta)
    if (id) c.select(id)
  }
  useMenuCommands({
    'new-conversation': spaces.create,
    'space-code': () => spaces.choose('code'),
    'space-discussion': () => spaces.choose('discussion'),
    search: dialogs.openSearch,
    find: () => panel.findInFile() || openFind(),
    'find-next': () => (find.open ? threadFind.next() : openFind()),
    'find-previous': () => (find.open ? threadFind.previous() : openFind()),
    'resume-session': () => dialogs.setResuming(true),
    settings: () => dialogs.setSettingsSection('general'),
    shortcuts: () => dialogs.setSettingsSection('shortcuts'),
    diagnostics: () => dialogs.setSettingsSection('diagnostics'),
    'focus-composer': focusComposer,
    aside: () => startAside(),
    stop: () => c.cancel(),
    'toggle-sidebar': app.toggleSidebar,
    // Pages de l'app (Mon activité, Tâches planifiées) : pas de panneau, ses commandes n'y font
    // rien (fiche 185, F3 ; recette rc.2, D7).
    ...panelCommandsOutsidePages(activity.open, {
      'toggle-panel': () => panel.update({ open: !panel.open }),
      'maximize-panel': () => {
        if (!panel.open) panel.update({ open: true })
        panel.setMaximized(!panel.maximized)
      },
      'toggle-terminal': () => panel.toggleTerminal(),
      'show-changes': () =>
        panel.changesOpen ? panel.update({ open: false }) : panel.openChanges('conversation'),
      ...panel.filesCommands
    }),
    'previous-conversation': () => goTo(-1),
    'next-conversation': () => goTo(1),
    activity: activity.show,
    // Traitée par le main (fenêtre d'aide, fiche 186) ; jamais envoyée ici.
    help: () => void window.api.help.open(null)
  })
}
