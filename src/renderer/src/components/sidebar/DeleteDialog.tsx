import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { ConversationSummary, DeleteOptions, WorktreeStatusView } from '@shared/agent'
import type { FamilyMember } from '@shared/children'
import { focusComposer } from '../../useAside'
import { detailLoses, lossDetailLines } from '../../worktree-loss-lines'
import { agentsOf, familyRows } from './delete-family'
import '../../worktree-rows.css'

/**
 * Confirmation de suppression (fiche 026), à la place de la boîte du navigateur. Pour une
 * conversation en worktree (fiche 036) : ce qui serait perdu, et le choix de supprimer le worktree.
 * Pour une mère (fiche 228) : ses filles nommées, et « Supprimer aussi ses N filles », coché.
 */
export function DeleteDialog({
  conversation,
  onWorktreeStatus,
  onFamily,
  participant,
  onClose,
  onConfirm
}: {
  conversation: ConversationSummary
  onWorktreeStatus: (id: string) => Promise<WorktreeStatusView | null>
  /** Descendance de la conversation (fiche 228) ; absente : aucune. */
  onFamily?: (id: string) => Promise<FamilyMember[]>
  /** Participant d'un tour de table (`summary.roundtable`, fiche 285) : il n'a pas de worktree. */
  participant?: (id: string) => boolean
  onClose: () => void
  onConfirm: (options: DeleteOptions & { fromAgent: boolean; removeWorktree: boolean }) => void
}) {
  const { t, i18n } = useTranslation()
  // Jamais coché d'office (fiche 196) : c'est le seul geste définitif, la corbeille ne le rattrape pas.
  const [fromAgent, setFromAgent] = useState(false)
  const [worktree, setWorktree] = useState<WorktreeStatusView | null>(null)
  // Coché d'office seulement s'il n'y a rien à perdre ; sinon c'est à l'utilisateur de cocher.
  const [removeWorktree, setRemoveWorktree] = useState<boolean | null>(null)
  const [family, setFamily] = useState<FamilyMember[]>([])
  // Coché d'office (fiche 228) : la famille part avec la mère.
  const [withChildren, setWithChildren] = useState(true)
  // Confirmée : la ligne qui a ouvert la boîte va disparaître (recette rc.4).
  const confirmed = useRef(false)
  useEffect(() => {
    if (!conversation.branch) return
    let alive = true
    void onWorktreeStatus(conversation.id)
      .then((status) => alive && setWorktree(status))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [conversation.id, conversation.branch, onWorktreeStatus])
  useEffect(() => {
    if (!onFamily) return
    let alive = true
    void onFamily(conversation.id)
      .then((members) => alive && setFamily(members))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [conversation.id, onFamily])
  // Fiche 316 (revue A D6) : « sûr », donc coché d'office, seulement sans rien à perdre — ni
  // commit (même quand le dossier a disparu), ni modification, ni élément ignoré, ni le reste.
  const detail = worktree?.detail
  const safe =
    !!worktree &&
    worktree.ahead === 0 &&
    !worktree.offBranch &&
    (worktree.missing || worktree.dirty === 0) &&
    (worktree.ignored ?? 0) === 0 &&
    !detailLoses(detail)
  const remove = removeWorktree ?? safe
  // Revue M2 (fiche 329) : git garde un worktree modifié (rien n'est alors supprimé) et une branche
  // qu'il dit non fusionnée ; dit à part, jamais comme une perte.
  const keptAll = !!worktree && worktree.dirty > 0
  const kept = !worktree
    ? undefined
    : keptAll
      ? t('deleteDialog.kept.modified', { count: worktree.dirty })
      : // Branche renommée : ce n'est plus la nôtre que git garde, rien à nommer ici.
        !worktree.branchGone && (worktree.ahead > 0 || (detail?.prOnly ?? 0) > 0)
        ? t('deleteDialog.kept.branch', { count: worktree.ahead + (detail?.prOnly ?? 0) })
        : undefined
  const losses =
    worktree && !keptAll
      ? [
          !!worktree.offBranch && t('deleteDialog.loss.offBranch', { count: worktree.offBranch }),
          (worktree.ignored ?? 0) > 0 &&
            t('deleteDialog.loss.ignored', {
              count: worktree.ignored ?? 0,
              files: shortNames(worktree.ignoredNames ?? [])
            }),
          // Dans la phrase de la boîte : sans majuscule ni point (revue C v3, captures).
          ...lossDetailLines(detail, t)
            .filter((line) => line.id !== 'pr')
            .map((line) =>
              line.id === 'regenerable'
                ? t('deleteDialog.loss.regenerable', {
                    names: shortNames(detail?.regenerable ?? [])
                  })
                : line.text
            )
        ].filter(Boolean)
      : []
  // Chaque conversation supprimée l'est chez son propre agent (fiche 228).
  const deleted = [conversation, ...(withChildren ? family : [])]
  const agents = agentsOf(deleted)
  const list = (labels: string[]) =>
    new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(labels)
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="dialog confirm-dialog"
          data-testid="delete-dialog"
          // Après « Mettre à la corbeille », Radix rendrait le focus au bouton qui a ouvert la boîte,
          // dans la ligne supprimée juste après : il tombait sur la page (recette rc.4). Il va à la
          // zone de saisie. Annuler le rend au bouton, qui reste.
          onCloseAutoFocus={(event) => {
            if (!confirmed.current) return
            event.preventDefault()
            focusComposer()
          }}
        >
          <Dialog.Title className="confirm-title">
            {t('deleteDialog.title', { title: conversation.title })}
          </Dialog.Title>
          <Dialog.Description className="confirm-text">
            {t('deleteDialog.description')}
          </Dialog.Description>
          {family.length > 0 && (
            <FamilyOption
              rootId={conversation.id}
              family={family}
              participants={!!participant && family.every((m) => participant(m.id))}
              checked={withChildren}
              onChange={setWithChildren}
            />
          )}
          {/* Seulement si un agent concerné sait supprimer une session (fiche 196). */}
          {agents.deleting.length > 0 && (
            <label className="confirm-option">
              <input
                type="checkbox"
                checked={fromAgent}
                onChange={(e) => setFromAgent(e.target.checked)}
                data-testid="delete-from-agent"
              />
              <span>
                <Trans
                  t={t}
                  i18nKey={
                    deleted.length > 1 ? 'deleteDialog.fromAgents' : 'deleteDialog.fromAgent'
                  }
                  values={{ agent: list(agents.deleting) }}
                  components={{ muted: <span className="muted" /> }}
                />
                {agents.keeping.length > 0 && (
                  <span className="family-note" data-testid="delete-from-agent-keeping">
                    {t('deleteDialog.fromAgentKeeping', {
                      count: agents.keeping.length,
                      agents: list(agents.keeping)
                    })}
                  </span>
                )}
              </span>
            </label>
          )}
          {conversation.branch && (
            <label className="confirm-option">
              <input
                type="checkbox"
                checked={remove}
                disabled={!worktree}
                onChange={(e) => setRemoveWorktree(e.target.checked)}
                data-testid="delete-worktree"
              />
              <span>
                {worktree?.branchGone ? (
                  // Revue C v3 D4 : renommée par l'agent, la branche de Bobine n'existe plus.
                  t('deleteDialog.worktreeNoBranch')
                ) : (
                  <Trans
                    t={t}
                    i18nKey="deleteDialog.worktree"
                    values={{ branch: conversation.branch }}
                    components={{ code: <code /> }}
                  />
                )}
                {kept && (
                  <span className="worktree-kept-inline" data-testid="delete-worktree-kept">
                    {' '}
                    {kept}
                  </span>
                )}
                {losses.length > 0 && (
                  <span className="worktree-loss-inline" data-testid="delete-worktree-losses">
                    {' '}
                    {t('deleteDialog.losses', { losses: losses.join(', ') })}
                  </span>
                )}
              </span>
            </label>
          )}
          <div className="confirm-actions">
            <Dialog.Close className="btn ghost">{t('common.cancel')}</Dialog.Close>
            <button
              className="btn danger"
              autoFocus
              onClick={() => {
                confirmed.current = true
                onConfirm({
                  fromAgent: fromAgent && agents.deleting.length > 0,
                  removeWorktree: !!conversation.branch && remove,
                  // Fiches 301, 316 : l'empreinte de ce que la boîte a montré ; le main remesure au
                  // clic (l'agent a pu écrire depuis) et garde le worktree si elle diffère.
                  ...(conversation.branch && remove && worktree?.print
                    ? { worktreeSeen: worktree.print }
                    : {}),
                  ...(family.length > 0 ? { children: withChildren ? 'delete' : 'keep' } : {})
                })
              }}
              data-testid="delete-confirm"
            >
              {t('deleteDialog.confirm')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** « Supprimer aussi ses N filles » (fiche 228) : la descendance nommée, sous ses mères. */
function FamilyOption({
  rootId,
  family,
  checked,
  onChange,
  participants
}: {
  rootId: string
  family: FamilyMember[]
  /** Que des participants d'un tour de table : rien à dire d'un worktree (M8). */
  participants: boolean
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const { t } = useTranslation()
  const count = family.length
  return (
    <label className="confirm-option">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        data-testid="delete-children"
      />
      <span>
        {t('deleteDialog.children', { count })}
        <ul className="family-list" data-testid="delete-children-list">
          {familyRows(family, rootId).map(({ member, depth }) => (
            <li
              key={member.id}
              className={depth > 0 ? 'nested' : undefined}
              style={depth > 1 ? { paddingLeft: depth * 16 } : undefined}
            >
              {depth > 0 && (
                <span className="elbow" aria-hidden>
                  ↳
                </span>
              )}
              <span className="title">{member.title}</span>
              {member.busy && (
                <span className="busy" data-testid="delete-child-busy">
                  {t(checked ? 'deleteDialog.childBusyStop' : 'deleteDialog.childBusy')}
                </span>
              )}
            </li>
          ))}
        </ul>
        <span className="family-note" data-testid="delete-children-note">
          {t(
            checked
              ? participants
                ? 'deleteDialog.childrenTrash'
                : 'deleteDialog.childrenDelete'
              : 'deleteDialog.childrenKeep',
            { count }
          )}
        </span>
      </span>
    </label>
  )
}

/** Les premiers noms, tels quels (revue C, M1). */
function shortNames(names: readonly string[]): string {
  return names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', ')
}
