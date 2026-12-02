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
  ['./components/panel/ChangesTab.tsx', 'className="browser-error"'],
  // Fiche 321 (Ac3) : navigateur, simulateur iOS, émulateur Android, et le reste de la liste.
  ['./components/panel/BrowserTab.tsx', 'data-testid="browser-error"'],
  ['./components/panel/SimulatorTab.tsx', 'data-testid="simulator-error"'],
  ['./components/panel/AndroidTab.tsx', 'data-testid="android-error"'],
  ['./components/panel/ChildrenView.tsx', 'className="browser-error"'],
  // `WorktreeCleaned.tsx` retiré par la fiche 316 (ADR-0083 : plus de suppression distante, plus
  // d'erreur de suppression distante à dire).
  ['./components/thread/WorkGroupFold.tsx', 'data-testid="work-group-fold-error"'],
  ['./components/panel/ChangesList.tsx', 'className="browser-error"'],
  ['./components/panel/ReviewFileDiff.tsx', 'className="browser-error"'],
  ['./components/settings/ProvidersSettings.tsx', 'data-testid="providers-file-error"'],
  ['./components/settings/ProvidersSettings.tsx', 'data-testid="provider-key-error"'],
  ['./components/settings/ProvidersSettings.tsx', 'className="mcp-test error"'],
  ['./components/settings/McpSettings.tsx', 'className="mcp-test error"'],
  ['./components/settings/McpSettings.tsx', 'data-testid="mcp-file-error"'],
  ['./components/settings/MemoryEntryRow.tsx', 'className="memory-error"'],
  ['./components/files/FileView.tsx', 'data-testid="file-error"'],
  ['./components/files/FilesTab.tsx', 'data-testid="files-error"'],
  ['./components/composer/BlockerPanel.tsx', 'data-testid="api-key-error"'],
  ['./components/thread/ElicitationCard.tsx', 'className="field-error"'],
  ['./components/scheduled/TaskForm.tsx', 'className="field-error"'],
  ['./components/settings/CommandsSettings.tsx', 'data-testid="command-name-rule"'],
  ['./components/settings/CommandsSettings.tsx', 'data-testid="command-name-taken"'],
  // Mon activité : relue à chaque choix (période, agent, plage) ; une erreur suit ce choix.
  ['./components/activity/ActivityPage.tsx', 'data-testid="activity-error"'],
  ['./components/activity/ActivityHeatmap.tsx', 'data-testid="activity-heat-error"']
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

/**
 * États qui durent (revue de la fiche 321) : un compte rendu de travail en échec, le suivi d'une
 * PR en erreur, une connexion refusée. Ils sont là dès qu'on rouvre l'écran : une alerte (annoncée
 * à l'insertion) repartirait à chaque ouverture. Région polie `role="status"`, jamais `alert`.
 */
const STATES: [string, string][] = [
  ['./components/thread/WorkAnswer.tsx', 'data-testid="work-error"'],
  ['./components/panel/PrCard.tsx', 'data-testid="pr-error"'],
  ['./components/composer/BlockerPanel.tsx', 'data-testid="blocker-auth-failed"']
]

describe('états qui durent : annoncés poliment, sans alerte', () => {
  it.each(STATES)('%s : %s porte role="status"', (file, marker) => {
    const tags = (sources[file] ?? '').match(/<(div|p|span)\b[^>]*>/g) ?? []
    const tag = tags.filter((t) => t.includes(marker))
    expect(tag.length, `${file} : ${marker}`).toBeGreaterThan(0)
    for (const t of tag) {
      expect(t, t).toContain('role="status"')
      expect(t, t).not.toContain('role="alert"')
    }
  })
})
