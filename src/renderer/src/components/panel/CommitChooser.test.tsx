/**
 * « Committer d'abord » avec les fichiers à cocher (fiches 244, 312) : la liste complète, rangée
 * par état, rien de coché au départ ; seuls les cochés partent et le message ne cite qu'eux ; rien
 * de coché, rien ne part, et la raison est écrite.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CommitFile } from '@shared/worktree-cycle'
import { looksSecret } from '@shared/worktree-cycle'
import { CommitChooser } from './CommitChooser'

/** Texte affiché, espaces insécables (typographie française de l'app) rendues ordinaires. */
const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')

/** Quarante fichiers, le `.env` (non suivi, non ignoré) vers la fin, comme sur la maquette. */
const FORTY: CommitFile[] = Array.from({ length: 40 }, (_, i) =>
  i === 35
    ? { path: '.env', status: 'untracked' as const }
    : { path: `src/f${String(i).padStart(2, '0')}.js`, status: 'modified' as const }
)

function setup(files: readonly CommitFile[]) {
  const onCommit = vi.fn()
  render(
    <CommitChooser
      files={files}
      conversationId="c1"
      busy={false}
      testid="t"
      confirmLabel="Committer puis fusionner"
      leftNote={(n) => `${n} laissé(s)`}
      onCommit={onCommit}
      onCancel={vi.fn()}
    />
  )
  const box = (path: string) =>
    screen
      .getAllByTestId('t-file')
      .find((li) => li.dataset.path === path)
      ?.querySelector('input') as HTMLInputElement
  const message = () => (screen.getByTestId('t-message') as HTMLTextAreaElement).value
  const confirm = () => screen.getByTestId('t-confirm') as HTMLButtonElement
  /** Fiche 246 : la proposition arrive du main (ici le repli) ; le champ s'ouvre. */
  const settled = () =>
    waitFor(() =>
      expect((screen.getByTestId('t-message') as HTMLTextAreaElement).disabled).toBe(false)
    )
  return { onCommit, box, message, confirm, settled }
}

describe('« Committer d’abord » : fichiers à cocher (fiches 244, 312)', () => {
  it('un renommage montre son ancien nom, entier au survol (fiche 325)', () => {
    setup([
      { path: 'docs/plan.md', status: 'renamed', from: 'docs/feuille-de-route.md' },
      { path: 'src/b.js', status: 'renamed', from: 'lib/a.js' },
      { path: 'src/c.js', status: 'modified' }
    ])
    const from = screen.getAllByTestId('t-from')
    expect(from.map((f) => f.textContent)).toEqual(['← feuille-de-route.md', '← lib/a.js'])
    expect(plain(from[0]?.getAttribute('title'))).toBe(
      'Renommé, ancien nom : docs/feuille-de-route.md'
    )
    const row = screen.getAllByTestId('t-file').find((li) => li.dataset.path === 'docs/plan.md')
    expect(row?.getAttribute('title')).toBe('docs/feuille-de-route.md → docs/plan.md')
  })

  it('la liste complète, rangée par état, rien de coché ; longue, « tout cocher » attend qu’elle soit dépliée', () => {
    const { box } = setup(FORTY)
    expect(screen.getAllByTestId('t-file')).toHaveLength(40)
    expect(screen.getAllByTestId('t-check').some((c) => (c as HTMLInputElement).checked)).toBe(
      false
    )
    expect(screen.getAllByTestId('t-group').map((g) => g.textContent)).toEqual([
      'Modifiés',
      'Nouveaux'
    ])
    // Rangé par état : le `.env` (nouveau) après les 39 modifiés.
    expect(screen.getAllByTestId('t-file').at(-1)?.dataset.path).toBe('.env')
    expect(plain(screen.getByTestId('t-count').textContent)).toBe('40 fichiers · aucun coché')
    const list = screen.getByRole('list', { name: 'Fichiers à committer' })
    expect(list.classList.contains('scroll')).toBe(true)
    const all = screen.getByTestId('t-check-all') as HTMLInputElement
    expect(all.disabled).toBe(true)
    fireEvent.click(screen.getByTestId('t-expand'))
    expect(list.classList.contains('scroll')).toBe(false)
    expect(all.disabled).toBe(false)
    // Le `.env` est montré, décoché, avec l'étiquette « secret ? ».
    expect(box('.env').checked).toBe(false)
    expect(screen.getAllByTestId('t-secret')).toHaveLength(1)
    expect(screen.getByTestId('t-secret').closest('li')?.dataset.path).toBe('.env')
  })

  it('le dossier est coupé au milieu, comme dans la vue Git (troisième revue de la fiche 312, R4)', () => {
    setup([{ path: 'apps/desktop/src/renderer/components/Toolbar.tsx', status: 'untracked' }])
    const dir = screen.getByTestId('t-dir')
    // Le composant de la vue Git : le chemin entier en infobulle, la coupe mesurée au rendu.
    expect(dir.dataset.full).toBe('apps/desktop/src/renderer/components/')
    expect(dir.getAttribute('title')).toBe('apps/desktop/src/renderer/components/')
  })

  it('seuls les cochés partent, et le message ne cite qu’eux', async () => {
    const files: CommitFile[] = [
      { path: 'plan.md', status: 'modified' },
      { path: '.env', status: 'untracked' },
      { path: 'server/index.js', status: 'untracked' }
    ]
    const { onCommit, box, message, confirm } = setup(files)
    expect(confirm().disabled).toBe(true)
    fireEvent.click(box('plan.md'))
    fireEvent.click(box('server/index.js'))
    expect(plain(screen.getByTestId('t-count').textContent)).toBe('3 fichiers · 2 sur 3 cochés')
    expect((screen.getByTestId('t-check-all') as HTMLInputElement).indeterminate).toBe(true)
    await waitFor(() => expect(message()).toBe('feat: add index.js, update plan.md'))
    expect(message()).not.toContain('.env')
    expect(screen.getByTestId('t-left').textContent).toBe('1 laissé(s)')
    fireEvent.click(confirm())
    expect(onCommit).toHaveBeenCalledWith(message(), ['plan.md', 'server/index.js'], 1)
  })

  it('rien de coché : bouton désactivé, la raison est écrite ; la case de tête coche tout', () => {
    const files = FORTY.slice(0, 5)
    const { onCommit, confirm, message } = setup(files)
    expect(confirm().disabled).toBe(true)
    expect(screen.getByTestId('t-blocked').textContent).toBe(
      'Cochez au moins un fichier à committer.'
    )
    expect(message()).toBe('')
    fireEvent.click(confirm())
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('t-check-all'))
    expect(screen.getAllByTestId('t-check').every((c) => (c as HTMLInputElement).checked)).toBe(
      true
    )
    expect(confirm().disabled).toBe(false)
    expect(screen.queryByTestId('t-blocked')).toBeNull()
  })

  it('« secret ? » : .env*, *.pem, *.key, id_rsa*, *.p12, pas les autres', () => {
    for (const path of [
      '.env',
      'app/.env.local',
      'certs/server.pem',
      'a.key',
      'id_rsa.pub',
      'x.p12'
    ]) {
      expect(looksSecret(path)).toBe(true)
    }
    for (const path of ['env.md', 'src/keyboard.ts', 'docs/.envoi.md.bak/x', 'README.md']) {
      expect(looksSecret(path)).toBe(false)
    }
  })

  it('« secret ? » élargi (fiche 249) : jetons de paquets, clés SSH, magasins de certificats', () => {
    for (const path of [
      '.npmrc',
      'home/.netrc',
      '.pypirc',
      '.ssh/id_ed25519',
      'id_ecdsa',
      'certs/client.pfx',
      'android/release.jks',
      'app/upload.keystore',
      'config/credentials.json',
      'gcp/service-account-prod.json'
    ]) {
      expect(looksSecret(path), path).toBe(true)
    }
    for (const path of ['npmrc.md', 'src/credentials.ts', 'service.json', 'docs/keystore.md']) {
      expect(looksSecret(path), path).toBe(false)
    }
  })
})
