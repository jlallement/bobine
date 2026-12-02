import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import type { BranchPreview } from '@shared/agent'
import { useTranslation } from 'react-i18next'
import { folderName } from '@shared/windows-paths'

const basename = (path: string) => folderName(path)

/**
 * Repartir d'un message alors que l'agent a modifié des fichiers depuis (fiche 023) : on propose de
 * les remettre dans leur état d'alors, comme le « Rewind » de Claude Code. Un fichier modifié
 * depuis par quelqu'un d'autre n'est jamais touché ; les commandes lancées ne s'annulent pas. Case
 * décochée d'office si l'un des fichiers à remettre a été commité depuis (fiche 286).
 */
export function BranchDialog({
  preview,
  onClose,
  onConfirm
}: {
  preview: BranchPreview
  onClose: () => void
  onConfirm: (options: { restoreFiles: boolean }) => void
}) {
  const { t } = useTranslation()
  const restorable = preview.files.filter((f) => f.status === 'restore')
  const untouched = preview.files.filter((f) => f.status === 'conflict' || f.status === 'outside')
  // Fichiers commités depuis le message (fiche 286) : les remettre déferait ces commits. La case
  // n'est cochée d'office que s'il n'y en a aucun ; l'utilisateur peut toujours la cocher.
  const committed = restorable.filter((f) => f.committedSince).length
  // Recette 1.4 de la 316 : jamais le travail d'autrui écrasé d'office — décochée aussi si un
  // fichier a changé depuis la dernière réponse, ou si le worktree sert à une autre conversation.
  const changed = restorable.filter((f) => f.changedSince).length
  const [restore, setRestore] = useState(
    restorable.length > 0 && committed === 0 && changed === 0 && !preview.sharedWith
  )
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog confirm-dialog" data-testid="branch-dialog">
          <Dialog.Title className="confirm-title">{t('branchDialog.title')}</Dialog.Title>
          <Dialog.Description className="confirm-text">
            {t('branchDialog.description')}
          </Dialog.Description>
          {restorable.length > 0 && (
            <label className="confirm-option">
              <input
                type="checkbox"
                checked={restore}
                onChange={(e) => setRestore(e.target.checked)}
                data-testid="branch-restore"
              />
              <span>
                {t('branchDialog.restore', { count: restorable.length })}
                <ul className="confirm-files" data-testid="branch-files">
                  {restorable.map((f) => (
                    <li key={f.path} title={f.path}>
                      <code>{basename(f.path)}</code>
                      {f.created && (
                        <span className="muted"> {t('branchDialog.createdSince')}</span>
                      )}
                      {f.committedSince && (
                        <span className="muted"> {t('branchDialog.committedFile')}</span>
                      )}
                      {f.changedSince && (
                        <span className="muted"> {t('branchDialog.changedFile')}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </span>
            </label>
          )}
          {restorable.length > 0 && (preview.sharedWith || changed > 0) && (
            <p className="confirm-text confirm-warning" data-testid="branch-overwrite">
              {preview.sharedWith
                ? t('branchDialog.shared', { title: preview.sharedWith })
                : t('branchDialog.changedSince', { count: changed })}
            </p>
          )}
          {committed > 0 && (
            <p className="confirm-text confirm-warning" data-testid="branch-committed">
              {t('branchDialog.committedSince', { count: committed })}
            </p>
          )}
          {untouched.length > 0 && (
            <p className="confirm-text confirm-warning" data-testid="branch-conflicts">
              {t('branchDialog.untouched', {
                files: untouched.map((f) => basename(f.path)).join(', ')
              })}
            </p>
          )}
          {preview.commands > 0 && (
            <p className="confirm-text muted" data-testid="branch-commands">
              {t('branchDialog.commands', { count: preview.commands })}
            </p>
          )}
          <div className="confirm-actions">
            <Dialog.Close className="btn ghost">{t('common.cancel')}</Dialog.Close>
            <button
              className="btn primary"
              autoFocus
              onClick={() => onConfirm({ restoreFiles: restore && restorable.length > 0 })}
              data-testid="branch-confirm"
            >
              {t('branchDialog.confirm')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
