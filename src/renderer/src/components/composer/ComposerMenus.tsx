import type { AgentCommand } from '@shared/agent'
import { useTranslation } from 'react-i18next'
import type { useCommandMenu } from '../../useCommandMenu'
import type { useMentions } from '../../useMentions'
import { CommandMenu } from './CommandMenu'
import { FileMenu, type MentionEntry, type RoleMenuOptions } from './FileMenu'
import type { OpenMenu } from './menu-aria'

type Commands = Pick<ReturnType<typeof useCommandMenu>, 'open' | 'matches' | 'active' | 'setActive'>
type Mentions = Pick<ReturnType<typeof useMentions>, 'open' | 'entries' | 'active' | 'setActive'>

/** Menu ouvert, vu par la saisie (`composerInputAria`) : celui des commandes passe d'abord. */
export function openMenu(id: string, commands: Commands, mentions: Mentions): OpenMenu | undefined {
  if (commands.open)
    return { listId: `${id}-commands`, count: commands.matches.length, active: commands.active }
  if (mentions.open)
    return { listId: `${id}-mentions`, count: mentions.entries.length, active: mentions.active }
  return undefined
}

/**
 * Menus « / » et « @ » de la zone de saisie (sortis de `Composer`, fiche 321), et le nombre de
 * propositions annoncé poliment au lecteur d'écran pendant qu'on tape.
 */
export function ComposerMenus({
  id,
  commands,
  mentions,
  agentLabel,
  workspaceName,
  roles,
  onPickCommand,
  onPickEntry
}: {
  /** Préfixe des identifiants des listes et de leurs options. */
  id: string
  commands: Commands
  mentions: Mentions
  agentLabel: string
  workspaceName: string
  roles?: RoleMenuOptions
  onPickCommand: (command: AgentCommand) => void
  onPickEntry: (entry: MentionEntry) => void
}) {
  const { t } = useTranslation()
  const count = commands.open
    ? commands.matches.length > 0
      ? t('a11y.commandCount', { count: commands.matches.length })
      : t('commandMenu.empty')
    : mentions.open
      ? mentions.entries.length > 0
        ? t('a11y.mentionCount', { count: mentions.entries.length })
        : t('fileMenu.empty')
      : ''
  return (
    <>
      {commands.open && (
        <CommandMenu
          listId={`${id}-commands`}
          items={commands.matches}
          active={commands.active}
          agentLabel={agentLabel}
          onHover={commands.setActive}
          onPick={onPickCommand}
        />
      )}
      {mentions.open && (
        <FileMenu
          listId={`${id}-mentions`}
          items={mentions.entries}
          active={mentions.active}
          workspaceName={workspaceName}
          onHover={mentions.setActive}
          onPick={onPickEntry}
          {...(roles ? { roles } : {})}
        />
      )}
      <div className="sr-only" role="status" aria-live="polite" data-testid="composer-menu-live">
        {count}
      </div>
    </>
  )
}
