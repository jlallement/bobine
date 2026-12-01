import { describe, expect, it } from 'vitest'

/**
 * Fiche 304 (chasse 1.3, accessibilité 21:15) : une erreur affichée à la suite d'une action
 * (commit, fusion, clé d'API, installation…) est annoncée aux lecteurs d'écran : `role="alert"`
 * sur son conteneur. Balayage des sources : le conteneur de chaque erreur listée porte le rôle.
 */
const sources = import.meta.glob(['./components/**/*.tsx', '!./components/**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

/** Fichier, et repère du conteneur d'erreur (son `data-testid` ou sa classe). */
const ERRORS: [string, string][] = [
  ['./components/panel/git/CommitDock.tsx', 'data-testid="changes-commit-error"'],
  ['./components/panel/git/PushRow.tsx', 'data-testid="changes-push-error"'],
  ['./components/panel/WorktreeBar.tsx', 'data-testid="worktree-error"'],
  ['./components/panel/PrCard.tsx', 'data-testid="pr-action-error"'],
  ['./components/thread/WorkMerge.tsx', 'data-testid="work-merge-error"'],
  ['./components/thread/SubtasksMerge.tsx', 'data-testid="subtasks-merge-error"'],
  ['./components/settings/ApiKeys.tsx', 'data-testid="api-key-error"'],
  ['./components/settings/AppToolsTab.tsx', 'data-testid="app-tools-error"'],
  ['./components/dialogs/InstallDialog.tsx', 'data-testid="install-error"'],
  ['./components/panel/DocumentTab.tsx', 'className="browser-error"'],
  ['./components/thread/MemoryProposalCard.tsx', 'className="memory-error"'],
  ['./components/panel/ChangesTab.tsx', 'className="browser-error"']
]

describe('erreurs annoncées après une action (fiche 304)', () => {
  it.each(ERRORS)('%s : %s porte role="alert"', (file, marker) => {
    const text = sources[file]
    expect(text, file).toBeDefined()
    // La balise ouvrante qui porte le repère (jusqu'à son `>`).
    const tags = (text ?? '').match(/<(div|p|span)\b[^>]*>/g) ?? []
    const tag = tags.filter((t) => t.includes(marker))
    expect(tag.length, `${file} : ${marker}`).toBeGreaterThan(0)
    for (const t of tag) expect(t, t).toContain('role="alert"')
  })
})
