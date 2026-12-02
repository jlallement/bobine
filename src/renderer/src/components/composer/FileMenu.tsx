import { FileText } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { WorkspaceFile } from '@shared/attachments'
import type { ContextMention } from '@shared/context-mentions'
import { ContextIcon } from './ContextIcon'
import { useMenuPlacement } from './menu-placement'
import { useTranslation } from 'react-i18next'
import { optionId } from './menu-aria'
import {
  RoleMenuFooterActions,
  RoleMenuRow,
  RolesInvite,
  type RoleMenuEntry
} from '../roles/RoleMenu'

/**
 * Entrée du menu `@` : un rôle (fiche 223), une mention de contexte (fiche 057) ou un fichier du
 * dossier.
 */
export type MentionEntry =
  | RoleMenuEntry
  | { kind: 'context'; mention: ContextMention }
  | { kind: 'file'; file: WorkspaceFile }

const isRoleEntry = (entry: MentionEntry): entry is RoleMenuEntry =>
  entry.kind === 'role' || entry.kind === 'role-more' || entry.kind === 'role-new'
/**
 * Rôles de la section en tête (trouvés par leur nom ou leur libellé). Les rôles trouvés par leur
 * seule description et « + Nouveau rôle » sont en fin de menu, après les fichiers (derniers au
 * clavier) : Entrée après `@git`, `@test` ou `@src` prend la mention ou le fichier.
 */
const isRoleSection = (entry: MentionEntry): boolean =>
  (entry.kind === 'role' && !entry.byDescription) || entry.kind === 'role-more'
const isLateRole = (entry: MentionEntry): boolean =>
  (entry.kind === 'role' && !!entry.byDescription) || entry.kind === 'role-new'

/** Rôles dans le menu (fiche 223) : invitation sans rôle, création et gestion si l'app les ouvre. */
export interface RoleMenuOptions {
  /** Aucun rôle actif et invitation pas écartée : elle remplace la section des rôles. */
  invite?: { onHide: () => void }
  onCreate?: () => void
  onManage?: () => void
}

interface Props {
  /** Identifiant de la liste, que la saisie commande (fiche 321). */
  listId: string
  items: MentionEntry[]
  active: number
  workspaceName: string
  onHover: (index: number) => void
  onPick: (entry: MentionEntry) => void
  roles?: RoleMenuOptions
}

/**
 * Mention `@` en cours de saisie : les rôles (fiche 223), `@git-changes`, `@terminal` (fiche 057),
 * puis les fichiers du dossier (placé comme `CommandMenu`).
 */
export function FileMenu({ listId, items, active, workspaceName, onHover, onPick, roles }: Props) {
  const { t } = useTranslation()
  const menu = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const placement = useMenuPlacement(menu)

  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const indexed = items.map((entry, index) => ({ entry, index }))
  const roleRows = (late: boolean) =>
    indexed.map(({ entry, index }) =>
      isRoleEntry(entry) && (late ? isLateRole(entry) : isRoleSection(entry)) ? (
        <RoleMenuRow
          key={entry.kind === 'role' ? `role:${entry.role.name}` : entry.kind}
          entry={entry}
          id={optionId(listId, index)}
          index={index}
          active={index === active}
          onHover={onHover}
          onPick={() => onPick(entry)}
        />
      ) : null
    )
  const option = (entry: Exclude<MentionEntry, RoleMenuEntry>, index: number) => {
    const common = {
      type: 'button' as const,
      role: 'option',
      id: optionId(listId, index),
      'aria-selected': index === active,
      'data-index': index,
      className: `command-item file-item${index === active ? ' active' : ''}`,
      onMouseDown: (e: { preventDefault: () => void }) => {
        e.preventDefault()
        onPick(entry)
      },
      onMouseMove: () => onHover(index)
    }
    if (entry.kind === 'context') {
      const { mention } = entry
      return (
        <button key={`@${mention.name}`} {...common} data-testid="context-item">
          <span className="file-item-icon">
            <ContextIcon source={mention.source} />
          </span>
          <span className="file-item-name">@{mention.name}</span>
          <span className="command-description">{mention.description}</span>
        </button>
      )
    }
    const { file } = entry
    const slash = file.relative.lastIndexOf('/')
    return (
      <button key={file.path} {...common} data-testid="file-item">
        <FileText size={14} className="file-item-icon" />
        <span className="file-item-name">{file.relative.slice(slash + 1)}</span>
        {slash > 0 && <span className="command-description">{file.relative.slice(0, slash)}</span>}
      </button>
    )
  }
  const contexts = indexed.filter(
    (x): x is { entry: Extract<MentionEntry, { kind: 'context' }>; index: number } =>
      !isRoleEntry(x.entry) && x.entry.kind === 'context'
  )
  const files = indexed.filter(
    (x): x is { entry: Extract<MentionEntry, { kind: 'file' }>; index: number } =>
      !isRoleEntry(x.entry) && x.entry.kind === 'file'
  )
  /** Section de la liste (fiche 321) : un groupe nommé par son titre, qui reste hors des options. */
  const group = (key: string, label: ReactNode, children: ReactNode, testId?: string) => (
    <div key={key} role="group" className="command-group" aria-labelledby={`${listId}-${key}`}>
      <div
        id={`${listId}-${key}`}
        className={`menu-label${key.startsWith('roles') ? ' role-menu-label' : ''}`}
        {...(testId ? { 'data-testid': testId } : {})}
      >
        {label}
      </div>
      {children}
    </div>
  )

  return (
    <div
      ref={menu}
      className={`command-menu ${placement.side}`}
      style={{ maxHeight: placement.maxHeight }}
      data-placement={placement.side}
      data-testid="file-menu"
    >
      {/* Invitation (des boutons) : hors de la liste, qui ne contient que des options. */}
      {roles?.invite && <RolesInvite onCreate={roles.onCreate} onHide={roles.invite.onHide} />}
      <div
        className="command-list"
        ref={list}
        role="listbox"
        id={listId}
        aria-label={t('a11y.mentionMenu')}
      >
        {items.some(isRoleSection) &&
          group(
            'roles',
            <>
              <span>{t('roleWork.menu.title')}</span>
              <span className="role-menu-hint">{t('roleWork.menu.hint')}</span>
            </>,
            roleRows(false)
          )}
        {/* `@git-changes`, `@terminal` : sous leur propre titre, pas sous les fichiers (fiche 272). */}
        {contexts.length > 0 &&
          group(
            'context',
            t('fileMenu.context'),
            contexts.map(({ entry, index }) => option(entry, index))
          )}
        {/* Aucun fichier : le titre des fichiers, puis « aucun », après le contexte. */}
        {group(
          'files',
          t('fileMenu.title', { workspace: workspaceName }),
          files.length > 0 ? (
            files.map(({ entry, index }) => option(entry, index))
          ) : (
            <div className="command-empty">{t('fileMenu.empty')}</div>
          )
        )}
        {/* Rôles trouvés par leur description : sous leur titre ; « + Nouveau rôle » seul, sans. */}
        {items.some((entry) => entry.kind === 'role' && entry.byDescription)
          ? group(
              'roles-late',
              <span>{t('roleWork.menu.byDescription')}</span>,
              roleRows(true),
              'role-menu-by-description'
            )
          : roleRows(true)}
      </div>
      <div className="command-footer role-menu-footer">
        <span>{t('fileMenu.keys')}</span>
        {/* « Nouveau rôle « … » » déjà dans la liste : pas une seconde fois au pied (chasse 1.4). */}
        <RoleMenuFooterActions
          onCreate={indexed.some((x) => x.entry.kind === 'role-new') ? undefined : roles?.onCreate}
          onManage={roles?.onManage}
        />
      </div>
    </div>
  )
}
