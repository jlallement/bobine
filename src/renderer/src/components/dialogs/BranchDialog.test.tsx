import { fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { describe, expect, it, vi } from 'vitest'
import type { BranchPreview } from '@shared/agent'
import { BranchDialog } from './BranchDialog'

/**
 * Repartir d'un message (fiche 023) : remplace la vérification de composant de
 * `e2e/suites/branch.mjs` (n° 3). L'aperçu (fichiers à remettre, commandes) et la remise en état
 * restent au main (`branching.test.ts`).
 */

const preview: BranchPreview = {
  files: [
    { path: '/projet/README.md', status: 'restore', created: false },
    { path: '/projet/notes.txt', status: 'restore', created: true },
    { path: '/projet/package.json', status: 'conflict', created: false },
    { path: '/projet/stable.ts', status: 'unchanged', created: false }
  ],
  commands: 1
}

function setup(change: Partial<BranchPreview> = {}) {
  const onConfirm = vi.fn()
  render(
    <BranchDialog preview={{ ...preview, ...change }} onClose={vi.fn()} onConfirm={onConfirm} />
  )
  return { onConfirm }
}

describe('repartir d’un message (fiche 023)', () => {
  it('fichiers modifiés depuis : proposés à la remise en état, case cochée (branch n° 3)', () => {
    const { onConfirm } = setup()
    const box = screen.getByTestId('branch-restore') as HTMLInputElement
    expect(box.checked).toBe(true)
    expect(box.closest('label')?.textContent).toContain(
      i18next.t('branchDialog.restore', { count: 2 })
    )
    const files = [...screen.getByTestId('branch-files').querySelectorAll('li')]
    expect(files.map((li) => li.querySelector('code')?.textContent)).toEqual([
      'README.md',
      'notes.txt'
    ])
    expect(files[1]?.textContent).toContain(i18next.t('branchDialog.createdSince'))
    // Un fichier modifié depuis par quelqu'un d'autre n'est pas proposé : il est nommé à part.
    expect(screen.getByTestId('branch-conflicts').textContent).toContain('package.json')
    expect(screen.getByTestId('branch-commands').textContent).toBe(
      i18next.t('branchDialog.commands', { count: 1 })
    )
    fireEvent.click(screen.getByTestId('branch-confirm'))
    expect(onConfirm).toHaveBeenCalledWith({ restoreFiles: true })
  })

  it('case décochée : on repart sans rien remettre', () => {
    const { onConfirm } = setup()
    fireEvent.click(screen.getByTestId('branch-restore'))
    fireEvent.click(screen.getByTestId('branch-confirm'))
    expect(onConfirm).toHaveBeenCalledWith({ restoreFiles: false })
  })

  it('aucun fichier commité depuis : case cochée, pas d’avis (fiche 286)', () => {
    setup()
    expect((screen.getByTestId('branch-restore') as HTMLInputElement).checked).toBe(true)
    expect(screen.queryByTestId('branch-committed')).toBeNull()
  })

  it('un fichier commité depuis : case décochée, compte dit, fichier marqué (fiche 286)', () => {
    const { onConfirm } = setup({
      files: [
        { path: '/projet/README.md', status: 'restore', created: false, committedSince: true },
        { path: '/projet/notes.txt', status: 'restore', created: true }
      ]
    })
    const box = screen.getByTestId('branch-restore') as HTMLInputElement
    expect(box.checked).toBe(false)
    expect(screen.getByTestId('branch-committed').textContent).toBe(
      i18next.t('branchDialog.committedSince', { count: 1 })
    )
    const files = [...screen.getByTestId('branch-files').querySelectorAll('li')]
    expect(files[0]?.textContent).toContain(i18next.t('branchDialog.committedFile'))
    expect(files[1]?.textContent).not.toContain(i18next.t('branchDialog.committedFile'))
    fireEvent.click(screen.getByTestId('branch-confirm'))
    expect(onConfirm).toHaveBeenCalledWith({ restoreFiles: false })
  })

  it('fichiers commités depuis : l’utilisateur peut toujours cocher (fiche 286)', () => {
    const { onConfirm } = setup({
      files: [
        { path: '/projet/a.md', status: 'restore', created: false, committedSince: true },
        { path: '/projet/b.md', status: 'restore', created: false, committedSince: true }
      ]
    })
    expect(screen.getByTestId('branch-committed').textContent).toBe(
      i18next.t('branchDialog.committedSince', { count: 2 })
    )
    fireEvent.click(screen.getByTestId('branch-restore'))
    fireEvent.click(screen.getByTestId('branch-confirm'))
    expect(onConfirm).toHaveBeenCalledWith({ restoreFiles: true })
  })

  it('rien à remettre : pas de case, rien de remis', () => {
    const { onConfirm } = setup({ files: [], commands: 0 })
    expect(screen.queryByTestId('branch-restore')).toBeNull()
    expect(screen.queryByTestId('branch-commands')).toBeNull()
    fireEvent.click(screen.getByTestId('branch-confirm'))
    expect(onConfirm).toHaveBeenCalledWith({ restoreFiles: false })
  })

  it('recette 1.4 de la 316 : worktree partagé, case décochée, ce qui serait écrasé est dit', () => {
    const { onConfirm } = setup({ sharedWith: 'Autre conversation' })
    expect((screen.getByTestId('branch-restore') as HTMLInputElement).checked).toBe(false)
    expect(screen.getByTestId('branch-overwrite').textContent).toContain('Autre conversation')
    // Revue C (G5) : « Laissé décoché, rien n’est touché » est un état sûr : ambre, pas rouge.
    expect(screen.getByTestId('branch-overwrite').className).toContain('confirm-caution')
    expect(screen.getByTestId('branch-overwrite').className).not.toContain('confirm-warning')
    fireEvent.click(screen.getByTestId('branch-confirm'))
    expect(onConfirm).toHaveBeenCalledWith({ restoreFiles: false })
  })

  it('recette 1.4 de la 316 : un fichier changé depuis la dernière réponse, case décochée', () => {
    setup({
      files: [{ path: '/projet/todo.js', status: 'restore', created: false, changedSince: true }]
    })
    expect((screen.getByTestId('branch-restore') as HTMLInputElement).checked).toBe(false)
    expect(screen.getByTestId('branch-files').textContent).toContain('modifié depuis')
    expect(screen.getByTestId('branch-overwrite')).toBeTruthy()
  })
})
