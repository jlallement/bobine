/**
 * Catalogue des suites e2e (fiche 115) : nom, fichier, thèmes, et la carte des fichiers sources
 * dont chacune dépend, pour `pnpm e2e --changed`. Lu par `run.mjs` sans charger les suites.
 *
 * Carte écrite en lisant chaque suite : ses `data-testid` rapportés aux composants qui les posent,
 * les modules du main qu'elle exerce, ses fixtures. Motifs : `*` sans `/`, `**` avec, `/` final
 * pour tout un dossier. Le fichier de la suite s'y ajoute toujours. Une suite sans `sources` est
 * jouée à chaque `--changed`. Un fichier de `GLOBAL_SOURCES` modifié fait jouer toutes les suites.
 * Une carte incomplète n'est pas grave : `pnpm e2e --if-needed` joue tout avant le push.
 *
 * Thèmes (ADR-0071) : chaque suite est jouée en clair ; en sombre seulement si elle a `dark: true`
 * (un contrôle qui dépend du thème sombre, pas une simple capture), sauf en `--themes both` (nuit,
 * `--if-needed`) ou quand un fichier de `THEME_SOURCES` est touché : le sombre partout.
 */

const BOTH = ['light', 'dark']
const R = 'src/renderer/src/'
const C = `${R}components/`

/**
 * Fichiers dont dépendent toutes les suites : l'app entière (fenêtre, IPC, réglages, agent et sa
 * session), ce que chaque essai touche (`send`, `ready` : zone de saisie, barre latérale, fil,
 * Markdown des réponses), l'agent factice, les outils des essais, les dépendances.
 */
export const GLOBAL_SOURCES = [
  `${R}styles.css`,
  `${R}themes.generated.css`,
  `${R}syntax.css`,
  'src/shared/themes.ts',
  'src/shared/theme-aurora.ts',
  'e2e/palette.mjs',
  `${R}App.tsx`,
  `${C}Welcome.tsx`,
  `${R}main.tsx`,
  'src/renderer/index.html',
  `${R}useConversations.ts`,
  `${C}composer/Composer.tsx`,
  `${C}sidebar/Sidebar.tsx`,
  `${C}common/ConversationState.tsx`,
  `${C}thread/Transcript.tsx`,
  `${C}thread/Markdown.tsx`,
  'src/shared/transcript.ts',
  'src/shared/transcript-notice.ts',
  'src/shared/ipc.ts',
  'src/shared/agent.ts',
  'src/shared/preferences.ts',
  'src/shared/i18n/**',
  'src/preload/**',
  'src/main/index.ts',
  'src/main/ipc.ts',
  'src/main/app-windows.ts',
  'src/main/renderer-windows.ts',
  'src/main/app-ipc.ts',
  'src/main/window-state.ts',
  'src/main/settings.ts',
  'src/main/settings-store.ts',
  // Capacités de la plateforme (fiche 145) : ce que toutes les fenêtres affichent ou masquent.
  'src/shared/platform.ts',
  'src/main/platform.ts',
  `${R}platform-features.ts`,
  'src/main/conversations/manager.ts',
  'src/main/conversations/settings-view.ts',
  'src/main/agent/agent-host.ts',
  'src/main/agent/initial-controls.ts',
  'src/main/agent/turn-retry.ts',
  'src/main/agent/silence-watch.ts',
  'src/main/agent/agent-process.ts',
  'src/main/agent/agent-progress.ts',
  'src/main/agent/adapters.ts',
  'src/main/agent/profiles.ts',
  'src/main/agent/session-updates.ts',
  'src/mock-agent/**',
  'e2e/lib.mjs',
  'package.json',
  'pnpm-lock.yaml',
  'electron.vite.config.ts'
]

/**
 * Fichiers de thème et de style (ADR-0071) : touché par `--changed`, l'un d'eux fait jouer le
 * sombre à toutes les suites jouées, pas seulement à celles marquées `dark`.
 */
export const THEME_SOURCES = [
  'src/renderer/**/*.css',
  'src/shared/themes.ts',
  'src/shared/theme-aurora.ts',
  `${R}theme.ts`,
  `${R}appearance.*`,
  `${C}settings/Appearance*.tsx`,
  'scripts/themes-css.mts',
  'e2e/palette.mjs'
]

/** Cartes d'outils de l'agent (permission, sortie, groupes). */
const TOOLS = [
  `${C}thread/ToolCall.tsx`,
  `${C}thread/ToolGroup.tsx`,
  `${C}thread/ToolGroupEntry.tsx`,
  'src/shared/tool-groups.ts',
  'src/shared/tool-label.ts'
]
/** Outils de l'app servis à l'agent par MCP (navigateur, appareils, filles). */
/** Suivi de la PR et de la CI (fiche 176) : ce que ses deux suites exercent. */
const PR_SOURCES = [
  'e2e/fake-gh.mjs',
  'e2e/pr-repo.mjs',
  `${C}panel/PrCard.tsx`,
  `${C}panel/WorktreeBar.tsx`,
  `${R}usePrTrack.ts`,
  `${R}pr-card.css`,
  'src/main/changes/pr-watch*.ts',
  'src/main/changes/worktree-ipc.ts',
  'src/main/changes/worktree-cycle.ts',
  'src/main/conversations/folder-fallback.ts',
  'src/shared/pr-tracking.ts'
]
const APP_TOOLS = [
  'src/main/mcp/',
  'src/main/agent/app-tools-bridge.ts',
  'src/main/agent/app-tools-endpoint.ts',
  'src/shared/app-tools.ts'
]
/** Panneau latéral et ses onglets. */
const PANEL = [
  `${C}panel/SidePanel.tsx`,
  `${C}panel/PanelIcons.tsx`,
  `${R}panel-tabs.ts`,
  `${R}panel-width.ts`,
  `${R}usePanel.ts`
]
/** Appareils (simulateur iOS, Android) : cadre, gestes, planche contact. */
const DEVICE = [
  `${C}panel/DeviceControls.tsx`,
  `${C}panel/AttachImageButton.tsx`,
  `${R}device-*.ts`,
  `${R}screen-gestures.ts`,
  'src/main/filmstrip/'
]
/** Réglages (fenêtre et onglets). */
const SETTINGS = [
  `${C}settings/SettingsDialog.tsx`,
  `${C}settings/SettingsBody.tsx`,
  `${C}settings/rows.tsx`
]
/** Réglages › Apparence (fiche 136). */
const APPEARANCE = [
  `${C}settings/AppearanceSettings.tsx`,
  `${C}settings/AppearanceParts.tsx`,
  `${R}appearance.ts`,
  // Police des icônes du terminal (fiche 201).
  `${R}terminal-symbols.css`,
  `${R}assets/fonts/`
]
/** Autorisations retenues : Réglages › Confidentialité (fiche 136). */
const PRIVACY = [`${C}settings/PrivacySettings.tsx`, `${C}settings/RememberedApprovals.tsx`]
/** Liste des agents et page d'un agent (fiche 136). */
const AGENT_PAGES = [
  `${C}settings/AgentsSettings.tsx`,
  `${C}settings/AgentPage.tsx`,
  `${C}settings/ApiKeys.tsx`
]
/** Git : dépôt, modifications, worktrees. */
const GIT = [
  'src/main/changes/',
  'src/main/git/',
  'src/shared/git.ts',
  `${R}useGitStatus.ts`,
  // Vue Git de Modifications (fiche 312) : le pupitre, les sections, la poussée.
  `${C}panel/git/`,
  `${R}git-view.css`,
  'src/shared/git-sections.ts',
  'src/shared/git-push.ts',
  'src/shared/commit-message.ts'
]
/** Conversations gardées et rejouées. */
const REPLAY = [
  'src/main/conversations/store.ts',
  'src/main/conversations/history-writer.ts',
  'src/main/agent/session-replay.ts',
  'src/main/agent/replay-buffer.ts',
  'src/shared/replay-tail.ts'
]

/** Parcours réels enchaînés (fiche 277) : leurs outils, la barre latérale, le fil. */
const PARCOURS = [
  'e2e/parcours.mjs',
  'e2e/affirm.mjs',
  `${C}sidebar/`,
  `${C}thread/`,
  `${R}useConversations.ts`
]

/**
 * Suites, dans l'ordre de `pnpm e2e --jobs 1`. `run` : nom de la fonction exportée par le fichier.
 * `alone` : la suite prend une ressource de toute la machine et tourne seule ; `locks` : deux
 * suites au même verrou ne tournent pas en même temps (fiche 115) ; `needs` : capacités de la
 * plateforme sans lesquelles elle est sautée (fiche 145).
 */
export const SUITES = [
  {
    name: 'base',
    file: 'base.mjs',
    run: 'suite',
    themes: BOTH,
    sources: [
      `${C}common/Menus.tsx`,
      `${C}common/ModelMenu.tsx`,
      `${C}common/SpoolMark.tsx`,
      `${C}composer/AgentMenu.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}thread/WorkingIndicator.tsx`,
      `${C}thread/PlanList.tsx`,
      ...TOOLS,
      'src/main/approvals.ts',
      'src/shared/permissions.ts',
      'src/shared/models.ts'
    ]
  },
  {
    name: 'composer',
    file: 'composer.mjs',
    run: 'composerSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : Plan distinct de l'accent sur Nuit noire et Fjord nuit.
    dark: true,
    sources: [
      `${C}composer/`,
      `${C}common/`,
      `${C}thread/PlanDocument.tsx`,
      `${R}composer-*.ts`,
      `${R}useTextareaLayout.ts`,
      `${R}drafts.ts`,
      `${R}useComposerDraft.ts`,
      `${R}app-commands.ts`,
      'src/shared/app-commands.ts'
    ]
  },
  {
    name: 'restart',
    file: 'restart.mjs',
    run: 'restartSuite',
    themes: [null],
    sources: [
      ...REPLAY,
      'src/main/conversations/live-agents.ts',
      'src/main/agent/session-list.ts',
      'src/main/storage.ts',
      `${C}sidebar/ConversationMenu.tsx`,
      `${C}sidebar/SidebarSection.tsx`,
      `${C}composer/UsageMeter.tsx`
    ]
  },
  {
    // Reprendre où on en était au lancement (fiche 319) : position de lecture, panneau, replis.
    name: 'reprise-lancement',
    file: 'reprise-lancement.mjs',
    run: 'repriseLancementSuite',
    themes: BOTH,
    sources: [
      ...REPLAY,
      ...PANEL,
      `${R}reading-position.ts`,
      `${R}useReadingPosition.ts`,
      `${R}useThreadScroll.ts`,
      `${C}thread/useEntryWindow.ts`,
      `${C}thread/Transcript.tsx`,
      `${C}thread/ThreadDock.tsx`,
      `${C}thread/ScrollDownButton.tsx`,
      `${C}thread/ConversationOutline.tsx`,
      `${C}Welcome.tsx`,
      'src/main/conversations/shown-at-launch.ts',
      'src/main/launch-request.ts',
      'src/main/launch-app.ts'
    ]
  },
  {
    name: 'startup',
    file: 'startup.mjs',
    run: 'startupSuite',
    themes: BOTH,
    sources: [
      `${C}composer/BlockerPanel.tsx`,
      `${C}composer/AgentMenu.tsx`,
      `${C}sidebar/AgentQuotaStatus.tsx`,
      'src/main/menu.ts',
      'src/main/dialogs.ts',
      'src/main/is-directory.ts',
      'src/main/user-data-migration.ts',
      'src/main/conversations/agentless.ts'
    ]
  },
  {
    name: 'bob',
    file: 'bob.mjs',
    run: 'bobSuite',
    themes: BOTH,
    sources: [
      `${C}composer/BlockerPanel.tsx`,
      `${C}composer/AgentMenu.tsx`,
      `${C}thread/ElicitationCard.tsx`,
      'src/shared/elicitation.ts',
      'src/main/agent/bob-*.ts',
      'src/main/agent/agent-check.ts',
      'src/main/agent/capabilities.ts'
    ]
  },
  {
    name: 'questions',
    file: 'questions.mjs',
    run: 'questionsSuite',
    themes: BOTH,
    sources: [
      `${C}thread/QuestionCard.tsx`,
      `${C}thread/PlanApproval.tsx`,
      `${C}thread/ElicitationCard.tsx`,
      `${C}thread/PlanDocument.tsx`,
      ...TOOLS,
      'src/shared/questions.ts',
      'src/shared/ask-user.ts',
      'src/shared/elicitation.ts',
      'src/main/mcp/ask-user-tool.ts',
      'src/main/agent/pending-requests.ts'
    ]
  },
  {
    name: 'cout-connexion',
    file: 'cout-connexion.mjs',
    run: 'coutConnexionSuite',
    themes: BOTH,
    sources: [
      `${C}composer/UsageMeter.tsx`,
      `${C}composer/UsageGuards.tsx`,
      `${C}composer/BlockerPanel.tsx`,
      `${C}common/ModelMenu.tsx`,
      `${C}activity/ActivityKpis.tsx`,
      `${C}activity/UsageTables.tsx`,
      'src/shared/usage.ts',
      'src/main/usage/stats.ts',
      'src/main/agent/refused-models.ts',
      'src/mock-agent/scenarios-consommation.mts'
    ]
  },
  {
    name: 'usage-bob',
    file: 'usage.mjs',
    run: 'usageBobSuite',
    themes: BOTH,
    sources: [
      `${C}composer/UsageMeter.tsx`,
      'src/shared/usage.ts',
      'src/main/agent/bob-*.ts',
      'src/main/usage/*.ts',
      `${C}thread/TurnSummary.tsx`,
      `${C}thread/MessageTime.tsx`,
      'src/shared/turn-duration.ts',
      'src/main/agent/replay-buffer.ts'
    ]
  },
  {
    // Recommencer à neuf : profil temporaire, réinitialisation (fiche 148).
    name: 'fresh-start',
    file: 'fresh-start.mjs',
    run: 'freshStartSuite',
    themes: BOTH,
    sources: [
      `${C}settings/FreshStart.tsx`,
      `${C}settings/DataSettings.tsx`,
      `${R}fresh-start.ts`,
      'src/main/fresh-start.ts',
      'src/main/fresh-start-app.ts',
      'src/main/reset.ts',
      'src/shared/fresh-start.ts'
    ]
  },
  {
    name: 'usage-board',
    file: 'usage-board.mjs',
    run: 'usageBoardSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      `${C}activity/`,
      `${C}sidebar/Sidebar.tsx`,
      `${C}settings/UsageReset.tsx`,
      `${C}settings/DataSettings.tsx`,
      `${C}settings/ConfirmRow.tsx`,
      `${R}useActivityPage.ts`,
      'src/shared/usage-periods.ts',
      'src/shared/shortcuts.ts',
      'src/main/menu.ts',
      `${C}composer/UsageMeter.tsx`,
      `${R}usage-board.ts`,
      `${R}usage-board.css`,
      `${R}settings-search.ts`,
      'src/shared/usage-stats.ts',
      'src/shared/usage.ts',
      'src/main/usage/*.ts',
      'src/main/dialogs.ts'
    ]
  },
  {
    name: 'quota',
    file: 'quota.mjs',
    run: 'quotaSuite',
    themes: BOTH,
    sources: [
      `${C}sidebar/AgentQuotaStatus.tsx`,
      `${R}useAgentQuotas.ts`,
      'src/main/agent/quota*.ts',
      'src/main/agent/bob-status.ts'
    ]
  },
  {
    name: 'commands',
    file: 'commands.mjs',
    run: 'commandsSuite',
    themes: BOTH,
    sources: [
      `${C}composer/CommandMenu.tsx`,
      `${C}settings/CommandsSettings.tsx`,
      `${R}useCommandMenu.ts`,
      `${R}app-commands.ts`,
      'src/shared/commands.ts',
      'src/shared/app-commands.ts',
      'src/main/agent/compaction.ts'
    ]
  },
  {
    name: 'user-commands',
    file: 'user-commands.mjs',
    run: 'userCommandsSuite',
    themes: BOTH,
    sources: [
      `${C}composer/CommandMenu.tsx`,
      `${C}settings/CommandsSettings.tsx`,
      `${R}useCommandMenu.ts`,
      `${R}useProjectCommands.ts`,
      'src/shared/commands.ts',
      'src/shared/user-commands.ts',
      'src/main/user-commands.ts'
    ]
  },
  {
    name: 'attachments',
    file: 'attachments.mjs',
    run: 'attachmentsSuite',
    themes: BOTH,
    sources: [
      `${C}composer/FileMenu.tsx`,
      `${C}composer/ComposerAttachments.tsx`,
      `${C}composer/DropOverlay.tsx`,
      `${C}composer/AttachButton.tsx`,
      `${R}useAttachments.ts`,
      `${R}useFileDrop.ts`,
      `${R}useMentions.ts`,
      'src/shared/attachments.ts',
      'src/shared/context-mentions.ts',
      'src/main/agent/prompt-content.ts',
      'src/main/workspace-files.ts',
      `${C}composer/PastedText.tsx`,
      `${C}composer/ExcludedConfirm.tsx`,
      'src/main/agent-config/exclusions.ts',
      'src/main/agent-config/bob-exclusions.ts'
    ]
  },
  {
    // Tâches planifiées (fiche 178) : page, formulaire, échéances, plafond, repère de la barre.
    name: 'scheduled',
    file: 'scheduled.mjs',
    run: 'scheduledSuite',
    themes: BOTH,
    sources: [
      `${C}scheduled/`,
      'src/main/scheduler/',
      'src/shared/schedule.ts',
      `${R}useActivityPage.ts`,
      `${C}sidebar/HistoryItem.tsx`,
      `${C}sidebar/Sidebar.tsx`,
      'src/main/conversations/cost-cap.ts',
      'src/shared/cost-cap.ts',
      `${C}thread/CostCapCard.tsx`
    ]
  },
  {
    name: 'activity',
    file: 'activity.mjs',
    run: 'activitySuite',
    themes: BOTH,
    sources: [
      ...TOOLS,
      `${C}thread/WorkingIndicator.tsx`,
      `${C}thread/TerminalView.tsx`,
      'src/mock-agent/scenarios-roles.mts',
      'src/shared/activity.ts',
      'src/shared/json-output.ts'
    ]
  },
  {
    name: 'command-output',
    file: 'command-output.mjs',
    run: 'terminalSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : fond et vert ANSI de Nuit noire.
    dark: true,
    sources: [
      ...TOOLS,
      `${C}thread/TerminalView.tsx`,
      'src/shared/terminal-output.ts',
      'src/main/terminal/',
      'src/main/jobs/'
    ]
  },
  {
    name: 'queue',
    file: 'queue.mjs',
    run: 'queueSuite',
    themes: BOTH,
    sources: [
      `${C}composer/QueuedMessages.tsx`,
      `${R}useComposerInbox.ts`,
      'src/main/agent/message-queue.ts'
    ]
  },
  {
    name: 'panel',
    file: 'panel.mjs',
    run: 'panelSuite',
    themes: BOTH,
    sources: [
      `${C}panel/`,
      `${C}thread/BesidePane.tsx`,
      ...PANEL,
      `${R}useBeside.ts`,
      'src/shared/panel.ts'
    ]
  },
  {
    // Onglet « Session » (fiche 166) : ouvert d'office, contexte, modifications, en cours.
    name: 'session',
    file: 'session.mjs',
    run: 'sessionSuite',
    themes: BOTH,
    sources: [
      `${C}panel/Session*.tsx`,
      `${C}panel/DevServersBar.tsx`,
      `${C}common/ModelMenu.tsx`,
      `${C}common/Menus.tsx`,
      ...PANEL,
      ...GIT,
      `${R}session-*.ts`,
      `${R}session-tab.css`,
      `${R}useSessionRunning.ts`,
      `${R}mcp-status.ts`,
      `${R}components/sidebar/sidebar-width.ts`,
      'src/shared/context-breakdown.ts',
      'src/shared/usage.ts',
      'src/shared/panel.ts',
      'src/shared/launch.ts',
      'src/shared/terminal.ts',
      'src/main/preview/',
      'src/main/terminal/',
      'src/main/agent-config/mcp-probe.ts',
      'src/main/mcp/catalog.ts'
    ]
  },
  {
    // Plusieurs dossiers par conversation (fiche 179) : ajout, retrait, agent sans la capacité ;
    // chemin saisi ou glissé, refus avec sa raison, panneau étroit (fiche 290).
    name: 'dossiers',
    file: 'dossiers.mjs',
    run: 'dossiersSuite',
    themes: BOTH,
    sources: [
      `${C}panel/SessionFolders.tsx`,
      `${C}panel/FolderPathField.tsx`,
      `${C}panel/folder-capability.ts`,
      'src/main/conversations/extra-folder-check.ts',
      'src/shared/extra-folders.ts',
      `${C}common/ReasonButton.tsx`,
      `${C}panel/SessionEnvironment.tsx`,
      `${C}panel/SessionTab.tsx`,
      `${R}session-tab.css`,
      'src/main/conversations/additional-directories.ts',
      'src/main/conversations/additional-directories-ipc.ts',
      'src/main/agent/additional-directories.ts',
      'src/main/conversations/store.ts',
      'src/main/conversations/helpers.ts',
      'src/main/conversations/host-options.ts',
      'src/main/dialogs.ts'
    ]
  },
  {
    // Finitions de la 0.9.1 (fiche 185) : bilan du tour, « ↓ N nouveaux ».
    name: 'finitions',
    file: 'finitions.mjs',
    run: 'finitionsSuite',
    themes: BOTH,
    sources: [
      `${C}thread/TurnSummary.tsx`,
      `${C}thread/ScrollDownButton.tsx`,
      `${C}thread/MessageTime.tsx`,
      `${C}thread/ThreadDock.tsx`,
      `${R}useNewSinceScroll.ts`,
      `${R}useThreadScroll.ts`,
      `${R}motion.css`
    ]
  },
  {
    // Onglets du panneau au plus étroit, en français puis en anglais (fiche 185, D25, D26).
    name: 'onglets-etroits',
    file: 'onglets-etroits.mjs',
    run: 'narrowTabsSuite',
    themes: BOTH,
    sources: [
      `${C}panel/SidePanel.tsx`,
      `${C}panel/compact-tabs.ts`,
      `${C}composer/useBarFold.ts`,
      `${C}composer/AgentMenu.tsx`,
      'src/mock-agent/scenarios-debordements.mts'
    ]
  },
  {
    name: 'pinned-plan',
    file: 'pinned-plan.mjs',
    run: 'pinnedPlanSuite',
    themes: BOTH,
    sources: [
      `${C}thread/PinnedPlan.tsx`,
      `${C}thread/ThreadDock.tsx`,
      `${C}thread/PlanList.tsx`,
      `${C}thread/BesidePane.tsx`,
      `${R}useBeside.ts`
    ]
  },
  {
    // Aparté (fiche 180) : question à côté pendant le tour, session à part, « Ajouter au fil ».
    name: 'aparte',
    file: 'aparte.mjs',
    run: 'asideSuite',
    themes: BOTH,
    sources: [
      `${C}thread/AsideCard.tsx`,
      `${R}useAside.ts`,
      `${R}aside.css`,
      `${R}app-commands.ts`,
      `${R}useFileDrop.ts`,
      `${C}composer/CommandMenu.tsx`,
      'src/shared/aside.ts',
      'src/shared/app-commands.ts',
      'src/shared/shortcuts.ts',
      'src/shared/usage.ts',
      'src/main/conversations/aside.ts',
      'src/main/conversations/aside-ipc.ts',
      'src/main/conversations/host-options.ts',
      'src/main/conversations/agent-outside.ts',
      'src/main/menu.ts'
    ]
  },
  {
    name: 'browser',
    file: 'browser.mjs',
    run: 'browserSuite',
    themes: BOTH,
    sources: [
      `${C}panel/BrowserTab.tsx`,
      ...PANEL,
      ...DEVICE,
      ...TOOLS,
      ...APP_TOOLS,
      'src/main/browser/',
      'src/shared/browser.ts',
      'e2e/pages.mjs'
    ]
  },
  {
    // Défilement, zoom, la page suit le panneau, taille imposée par l'agent (fiche 129).
    name: 'browser-view',
    file: 'browser-view.mjs',
    run: 'browserViewSuite',
    themes: BOTH,
    sources: [
      `${C}panel/BrowserTab.tsx`,
      `${C}panel/SidePanel.tsx`,
      'src/main/browser/',
      'src/main/menu.ts',
      'src/shared/browser.ts',
      'e2e/pages.mjs'
    ]
  },
  {
    // Taille d'écran et thème réglés par l'utilisateur, essai de l'agent devant pendant son tour,
    // réglage rendu à la fin (fiche 295, ADR-0078). Rendu sombre vérifié (ADR-0071) : le thème
    // « Auto » de la page suit celui que l'app donne à Chromium (`nativeTheme.themeSource`).
    name: 'browser-device',
    file: 'browser-device.mjs',
    run: 'browserDeviceSuite',
    themes: BOTH,
    dark: true,
    sources: [
      `${C}panel/BrowserTab.tsx`,
      `${C}panel/SidePanel.tsx`,
      'src/main/browser/',
      'src/main/read-only-guard.ts',
      'src/shared/browser.ts',
      'src/shared/browser-devices.ts',
      'src/shared/browser-ipc.ts',
      'e2e/pages.mjs'
    ]
  },
  {
    // Barre « Appareil » du navigateur intégré (fiche 295, lots 2 et 3) : planches de la maquette
    // en captures, clavier, agent pendant un réglage, zone indépendante de l'état, poses au repos.
    // Rendu sombre vérifié (ADR-0071) : barre, menu et page en sombre regardés.
    name: 'browser-device-bar',
    file: 'browser-device-bar.mjs',
    run: 'browserDeviceBarSuite',
    themes: BOTH,
    dark: true,
    sources: [
      `${C}panel/BrowserTab.tsx`,
      `${C}panel/DeviceBar.tsx`,
      `${C}panel/device-bar-model.ts`,
      `${C}panel/SidePanel.tsx`,
      'src/renderer/src/device-bar.css',
      'src/main/browser/',
      'src/shared/browser.ts',
      'src/shared/browser-devices.ts',
      'e2e/pages.mjs'
    ]
  },
  {
    // Revue adverse du troisième passage (fiche 295), gardée : page dessinée entière quand la taille
    // change sans que la vue change, boîte du nouveau document ; IPC hostile, rafale, collages,
    // rien après redémarrage.
    name: 'browser-device-revue-scale',
    file: 'browser-device-revue-scale.mjs',
    run: 'revueScaleSuite',
    themes: ['light'],
    sources: ['src/main/browser/', 'e2e/pages.mjs']
  },
  {
    // Revue adverse, cinquième passage (fiche 295) : quel évènement repose la vue sur un nouveau
    // document (did-navigate, dom-ready, did-finish-load). Une expérience, pas une vérification du
    // produit : jouée seulement par son nom (`pnpm e2e browser-device-revue-5`), décision du tech
    // lead du 2026-11-28 après deux échecs de sa mise en place sur le Mac de GitHub.
    name: 'browser-device-revue-5',
    file: 'browser-device-revue-5.mjs',
    run: 'revue5Suite',
    byName: true,
    themes: ['light'],
    sources: ['src/main/browser/', 'e2e/pages.mjs']
  },
  {
    // Revue adverse, quatrième passage (fiche 295) : la page remplit sa vue (type d'écran seul,
    // autre site, plantage puis rechargement, onglet de fond, agent seul et panneau élargi).
    name: 'browser-device-revue-4',
    file: 'browser-device-revue-4.mjs',
    run: 'revue4Suite',
    themes: ['light'],
    sources: ['src/main/browser/', 'e2e/pages.mjs']
  },
  {
    name: 'browser-device-revue-ui',
    file: 'browser-device-revue-ui.mjs',
    run: 'revueUiSuite',
    themes: ['light'],
    sources: [
      `${C}panel/DeviceBar.tsx`,
      `${C}panel/device-bar-model.ts`,
      'src/main/browser/',
      'src/shared/browser-ipc.ts',
      'e2e/pages.mjs'
    ]
  },
  {
    // Annoter la page au clic, façon Figma (fiche 132), page vivante (fiche 146).
    name: 'browser-annotate',
    file: 'browser-annotate.mjs',
    run: 'browserAnnotateSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : épingle dessinée dans la page à l'accent du sombre.
    dark: true,
    sources: [
      `${C}panel/BrowserTab.tsx`,
      `${C}panel/PageAnnotator.tsx`,
      `${C}panel/SidePanel.tsx`,
      `${R}page-annotation.ts`,
      `${R}page-notes-store.ts`,
      `${R}usePageAnnotation.ts`,
      `${R}annotation.ts`,
      'src/main/browser/',
      'src/shared/page-notes.ts'
    ]
  },
  {
    // Certificat auto-signé d'un serveur de dev : avertissement, exception étroite, révocation
    // (fiche 269, ADR-0064). Serveur HTTPS et certificats faits par l'essai (`openssl`).
    name: 'certificats',
    file: 'certificats.mjs',
    run: 'certificatsSuite',
    themes: BOTH,
    sources: [
      `${C}panel/BrowserTab.tsx`,
      `${C}panel/CertificateWarning.tsx`,
      `${C}settings/RememberedApprovals.tsx`,
      `${C}settings/PrivacySettings.tsx`,
      'src/main/browser/',
      'src/main/approvals.ts',
      'src/shared/browser.ts',
      'src/shared/browser-ipc.ts',
      'src/shared/approvals.ts',
      'src/mock-agent/scenarios.mts'
    ]
  },
  {
    name: 'launch',
    file: 'launch.mjs',
    run: 'launchSuite',
    themes: BOTH,
    sources: [
      `${C}panel/DevServersBar.tsx`,
      `${C}panel/BrowserTab.tsx`,
      ...PANEL,
      'src/main/preview/',
      'src/main/jobs/',
      'src/shared/launch.ts'
    ]
  },
  {
    name: 'simulator',
    file: 'simulator.mjs',
    run: 'simulatorSuite',
    themes: BOTH,
    needs: ['simulator'],
    sources: [
      'src/main/device-ipc.ts',
      `${C}panel/SimulatorTab.tsx`,
      ...PANEL,
      ...DEVICE,
      ...TOOLS,
      ...APP_TOOLS,
      'src/main/simulator/',
      'src/shared/simulator.ts',
      'e2e/fixtures/simulateur.jpg'
    ]
  },
  {
    // Outils iOS apparus avec un projet créé pendant la conversation (fiche 241).
    name: 'outils-projet',
    file: 'outils-projet.mjs',
    run: 'outilsProjetSuite',
    themes: BOTH,
    needs: ['simulator'],
    sources: [
      ...APP_TOOLS,
      `${C}thread/NoticeRestart.tsx`,
      `${R}useTurnGuards.ts`,
      `${R}turn-controls.ts`,
      'src/shared/transcript-notice.ts',
      'src/main/simulator/simulator-tools.ts',
      'src/main/simulator/xcode.ts',
      'src/main/workspace-scan.ts',
      'src/mock-agent/suit-outils.mts'
    ]
  },
  {
    // Fiche 324, recette du 2026-12-05 : retour sur l'onglet pendant un démarrage (iOS, Android,
    // les deux à la fois). Simulateur iOS requis (macOS).
    name: 'demarrer-appareil-onglets',
    file: 'demarrer-appareil-onglets.mjs',
    run: 'demarrerAppareilOngletsSuite',
    themes: BOTH,
    needs: ['simulator'],
    sources: [
      `${C}panel/SimulatorTab.tsx`,
      `${C}panel/AndroidTab.tsx`,
      `${C}panel/DeviceStarter.tsx`,
      'src/main/simulator/simulator-manager.ts',
      'src/main/android/android-manager.ts',
      'src/main/device-boot-queue.ts'
    ]
  },
  {
    // Démarrer un simulateur ou un émulateur depuis le panneau (fiche 324) : iOS sous macOS
    // seulement (capacité `simulator`, sauté ailleurs dans la suite), Android partout.
    name: 'demarrer-appareil',
    file: 'demarrer-appareil.mjs',
    run: 'demarrerAppareilSuite',
    themes: BOTH,
    sources: [
      'src/main/device-ipc.ts',
      'src/main/device-boot-queue.ts',
      'src/main/device-open.ts',
      'src/main/simulator/simulator-boot.ts',
      'src/main/simulator/xcode-presence.ts',
      'src/main/android/android-boot.ts',
      'src/shared/device-boot.ts',
      'src/shared/device-boot-ipc.ts',
      `${C}panel/DeviceStarter.tsx`,
      `${C}panel/DevicePicker.tsx`,
      `${C}panel/StarterBooting.tsx`,
      `${C}panel/StarterFailed.tsx`,
      `${C}panel/StarterDetails.tsx`,
      `${C}panel/StarterTools.tsx`,
      `${C}panel/DeviceNameMenu.tsx`,
      `${C}panel/OtherDeviceNotice.tsx`,
      'src/main/device-agent-notes.ts',
      'src/main/device-seen-elsewhere.ts',
      'src/main/simulator/simulator-setup.ts',
      'src/main/android/android-setup.ts',
      'e2e/suites/demarrer-appareil-etats.mjs',
      `${R}device-starter.ts`,
      `${R}device-starter.css`,
      `${C}panel/SimulatorTab.tsx`,
      `${C}panel/AndroidTab.tsx`
    ]
  },
  {
    name: 'android',
    file: 'android.mjs',
    run: 'androidSuite',
    themes: BOTH,
    sources: [
      'src/main/device-ipc.ts',
      `${C}panel/AndroidTab.tsx`,
      ...PANEL,
      ...DEVICE,
      ...TOOLS,
      ...APP_TOOLS,
      `${R}android-chassis.ts`,
      'src/main/android/',
      'src/shared/android.ts',
      'e2e/fixtures/android*'
    ]
  },
  {
    name: 'terminal',
    file: 'terminal.mjs',
    run: 'terminalPanelSuite',
    themes: BOTH,
    // Fiche 250 (audit B4) : échec connu sous Linux seulement, sans défaut visible (fiche 145,
    // 2026-11-16). Elle masquait tous les autres échecs du job Linux.
    quarantine: {
      linux:
        'flèche powerline U+E0B0 de MesloLGS encrée 0,59 px à gauche de sa cellule par FreeType (0,446 px sur le Mac, tolérance 0,5 px) ; aucune coupure visible à l’écran — critère à trancher, fiche 145 (journal du 2026-11-16) et fiche 250'
    },
    sources: [
      `${C}panel/TerminalTab.tsx`,
      `${R}theme.ts`,
      ...PANEL,
      ...SETTINGS,
      ...APPEARANCE,
      ...PRIVACY,
      'src/main/terminal/',
      'src/shared/terminal.ts'
    ]
  },
  {
    name: 'notifications',
    file: 'notifications.mjs',
    run: 'notificationsSuite',
    themes: BOTH,
    sources: [
      'src/main/notifications/',
      'src/shared/attention.ts',
      'src/shared/inbox.ts',
      `${C}sidebar/`,
      ...TOOLS
    ]
  },
  {
    name: 'inbox',
    file: 'inbox.mjs',
    run: 'inboxSuite',
    themes: BOTH,
    sources: [
      'e2e/sidebar-tooltip.mjs',
      'src/main/notifications/',
      'src/shared/attention.ts',
      'src/shared/inbox.ts',
      'src/shared/questions.ts',
      `${C}sidebar/`,
      `${C}thread/QuestionCard.tsx`,
      `${C}settings/GeneralSettings.tsx`,
      `${R}settings-search.ts`,
      'src/main/conversations/children.ts',
      ...TOOLS,
      ...SETTINGS
    ]
  },
  {
    name: 'changes',
    file: 'changes.mjs',
    run: 'changesSuite',
    themes: BOTH,
    sources: [
      `${C}panel/ChangesTab.tsx`,
      `${C}thread/DiffView.tsx`,
      ...PANEL,
      ...GIT,
      'src/shared/changes.ts',
      'src/shared/diff.ts',
      'src/shared/diff-notes.ts',
      `${R}diff-notes-store.ts`
    ]
  },
  {
    name: 'replay-changes',
    file: 'replay-changes.mjs',
    run: 'replayChangesSuite',
    themes: BOTH,
    sources: [
      `${C}panel/ChangesTab.tsx`,
      `${C}thread/DiffView.tsx`,
      ...REPLAY,
      'src/main/agent/opencode-diffs.ts',
      'src/shared/changes.ts',
      'src/shared/diff.ts'
    ]
  },
  {
    name: 'git',
    file: 'git.mjs',
    run: 'gitSuite',
    themes: BOTH,
    sources: [
      `${C}sidebar/ConversationTitle.tsx`,
      `${C}sidebar/ConversationMenu.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}panel/ChangesTab.tsx`,
      ...PANEL,
      ...GIT
    ]
  },
  {
    name: 'settings',
    file: 'settings.mjs',
    run: 'settingsSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : fond de Fjord nuit ; menu ☰ opaque sur Aurore nuit hors macOS.
    dark: true,
    sources: [
      `${C}settings/`,
      `${C}dialogs/SearchDialog.tsx`,
      `${C}thread/FindBar.tsx`,
      `${R}settings-search.ts`,
      `${R}useMenuCommands.ts`,
      `${R}appearance.ts`,
      'src/main/menu.ts',
      'src/shared/shortcuts.ts'
    ]
  },
  {
    name: 'language',
    file: 'language.mjs',
    run: 'languageSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      `${C}settings/GeneralSettings.tsx`,
      `${R}i18n.ts`,
      'src/main/i18n.ts',
      'src/main/native-language.ts',
      'src/main/menu.ts'
    ]
  },
  {
    name: 'history',
    file: 'history.mjs',
    run: 'historySuite',
    themes: BOTH,
    sources: [
      'e2e/sidebar-tooltip.mjs',
      `${C}dialogs/SearchDialog.tsx`,
      `${C}thread/FindBar.tsx`,
      `${C}sidebar/`,
      `${R}useThreadFind.ts`,
      `${R}thread-find.ts`,
      `${R}drafts.ts`,
      'src/main/conversations/content-search.ts',
      'src/shared/conversation-search.ts'
    ]
  },
  {
    name: 'worktree-setup',
    file: 'worktree-setup.mjs',
    run: 'worktreeSetupSuite',
    themes: BOTH,
    sources: [
      `${C}thread/WorktreeSetup.tsx`,
      `${C}thread/WorktreeStart.tsx`,
      'src/shared/worktree-setup.ts',
      'src/main/changes/worktree-setup.ts',
      'src/main/changes/worktree-include.ts',
      'src/main/changes/worktree-setup-wiring.ts',
      'src/main/changes/worktree-setup-ipc.ts',
      'src/main/changes/worktrees.ts',
      'src/main/approvals.ts',
      'src/main/scheduler/scheduler.ts'
    ]
  },
  {
    name: 'parallel',
    file: 'parallel.mjs',
    run: 'parallelSuite',
    themes: BOTH,
    sources: [
      'e2e/sidebar-tooltip.mjs',
      `${C}sidebar/HistoryItem.tsx`,
      `${C}thread/BesidePane.tsx`,
      `${C}sidebar/ConversationMenu.tsx`,
      `${R}useBeside.ts`,
      'src/main/conversations/live-agents.ts',
      'src/main/changes/worktrees.ts'
    ]
  },
  {
    name: 'worktree-cycle',
    file: 'worktree-cycle.mjs',
    run: 'worktreeCycleSuite',
    themes: BOTH,
    sources: [
      `${C}panel/WorktreeBar.tsx`,
      `${C}panel/ChangesTab.tsx`,
      `${C}settings/OrphanWorktrees.tsx`,
      `${C}settings/DataSettings.tsx`,
      `${R}useWorktreeCycle.ts`,
      ...GIT,
      'src/shared/worktree-cycle.ts'
    ]
  },
  {
    // Irritants git de la recette 1.4 (fiche 325) : refus de fusion, bandeau, brouillon, renommage,
    // conflit, pastilles grisées pendant un tour.
    name: 'git-irritants',
    file: 'git-irritants.mjs',
    run: 'gitIrritantsSuite',
    themes: BOTH,
    sources: [
      `${C}panel/WorktreeBar.tsx`,
      `${C}panel/MainDirtyCard.tsx`,
      `${C}panel/CommitChooser.tsx`,
      `${C}panel/CommitForm.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}composer/AgentMenu.tsx`,
      `${C}common/ModelMenu.tsx`,
      `${C}common/Menus.tsx`,
      ...GIT,
      'src/shared/worktree-cycle.ts'
    ]
  },
  {
    // Suivi de la PR et de la CI (fiche 176) : faux `gh` (`BOBINE_GH`), jamais GitHub.
    name: 'pr-ci',
    file: 'pr-ci.mjs',
    run: 'prCiSuite',
    themes: BOTH,
    sources: [
      ...PR_SOURCES,
      `${C}panel/SessionTab.tsx`,
      `${C}panel/ChangesTab.tsx`,
      `${R}useWorktreeCycle.ts`
    ]
  },
  {
    // Dépôt sans CI (fiche 176, 0.9.1) : « Aucune CI détectée », « Fusionner maintenant ».
    name: 'pr-ci-sans-ci',
    file: 'pr-ci-sans-ci.mjs',
    run: 'prCiNoCiSuite',
    themes: BOTH,
    sources: PR_SOURCES
  },
  {
    // GitLab auto-hébergé (fiche 189) : faux `glab` (`BOBINE_GLAB`), jamais GitLab.
    name: 'gitlab',
    file: 'gitlab.mjs',
    run: 'gitlabSuite',
    themes: BOTH,
    sources: [
      'e2e/fake-glab.mjs',
      'e2e/pr-repo.mjs',
      `${C}panel/WorktreeBar.tsx`,
      `${C}panel/ChangesTab.tsx`,
      `${R}useWorktreeCycle.ts`,
      'src/main/changes/forge*.ts',
      `${C}panel/worktree-outcome.ts`,
      'src/main/changes/worktree-ipc.ts',
      'src/main/changes/worktree-cycle.ts',
      'src/shared/worktree-cycle.ts'
    ]
  },
  {
    name: 'filles',
    file: 'filles.mjs',
    run: 'fillesSuite',
    themes: BOTH,
    sources: [
      'e2e/sidebar-tooltip.mjs',
      `${C}thread/ChildProposals.tsx`,
      `${C}thread/Subtasks.tsx`,
      `${C}thread/WorkGroup.tsx`,
      `${C}thread/WorkCue.tsx`,
      `${C}thread/work-cue*.ts`,
      `${C}panel/ChildrenView.tsx`,
      'src/shared/children-rows.ts',
      `${R}useThreadScroll.ts`,
      `${C}sidebar/`,
      `${C}settings/ConversationSettings.tsx`,
      `${C}composer/QueuedMessages.tsx`,
      'src/main/conversations/children*.ts',
      'src/main/mcp/children-tools.ts',
      'src/main/conversations/host-options.ts',
      'src/main/changes/worktrees.ts',
      'src/shared/children.ts',
      'src/shared/app-commands.ts',
      `${R}app-commands.ts`
    ]
  },
  {
    name: 'relecture',
    file: 'relecture.mjs',
    run: 'relectureSuite',
    themes: BOTH,
    sources: [
      `${C}panel/ChangesTab.tsx`,
      `${C}panel/ChangesBars.tsx`,
      `${C}panel/ChildrenView.tsx`,
      `${C}panel/ReviewDialog.tsx`,
      `${C}panel/ReviewNotes.tsx`,
      `${C}thread/ReviewCard.tsx`,
      `${C}thread/WorkReview.tsx`,
      `${C}thread/WorkCard.tsx`,
      `${C}thread/WorkFoot.tsx`,
      `${C}thread/WorkAnswer.tsx`,
      `${C}thread/DiffView.tsx`,
      `${C}sidebar/child-options.tsx`,
      `${C}dialogs/AppDialogs.tsx`,
      `${R}diff-notes-store.ts`,
      'src/shared/review.ts',
      'src/shared/role-request.ts',
      'src/shared/work-groups.ts',
      'src/shared/diff-notes.ts',
      'src/main/conversations/children*.ts',
      'src/main/mcp/children-tools.ts',
      'src/main/mcp/review-tools.ts',
      'src/mock-agent/scenarios-relecture.mts'
    ]
  },
  {
    name: 'relecture-commits',
    file: 'relecture-commits.mjs',
    run: 'relectureCommitsSuite',
    themes: BOTH,
    sources: [
      `${C}panel/ChangesTab.tsx`,
      `${C}panel/ReviewFileDiff.tsx`,
      `${C}panel/ChangesBars.tsx`,
      `${C}thread/WorkReview.tsx`,
      `${C}thread/WorkCard.tsx`,
      `${C}thread/DiffView.tsx`,
      `${C}roles/`,
      'src/shared/review.ts',
      'src/shared/review-scope.ts',
      'src/main/conversations/review-target.ts',
      'src/main/conversations/children*.ts',
      'src/main/changes/git.ts',
      'src/mock-agent/scenarios-relecture.mts'
    ]
  },
  {
    name: 'travail-recette',
    file: 'travail-recette.mjs',
    run: 'travailRecetteSuite',
    themes: BOTH,
    sources: [
      `${C}composer/BlockerPanel.tsx`,
      `${C}common/ModelMenu.tsx`,
      `${C}roles/`,
      `${C}thread/WorkCard.tsx`,
      `${C}thread/WorkBlocked.tsx`,
      `${R}work-card.css`,
      `${R}useComposerRoles.ts`,
      'src/main/agent/turn-auth.ts',
      'src/main/agent/opencode-contract.ts',
      'src/main/roles/',
      'src/main/conversations/children.ts',
      'src/mock-agent/scenarios-roles.mts'
    ]
  },
  {
    // Chasse 1.4, OpenCode (fiche 323) : sous-agent déplacé dans un worktree, carte du quota.
    name: 'chasse-opencode',
    file: 'chasse-opencode.mjs',
    run: 'chasseOpenCodeSuite',
    themes: BOTH,
    sources: [
      `${C}composer/BlockerPanel.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}composer/useRefusedModelPick.ts`,
      `${C}common/card-list-placement.ts`,
      `${C}common/scroll-fades.ts`,
      `${R}composer-view.ts`,
      'e2e/suites/chasse-opencode-carte.mjs',
      `${C}common/ModelMenu.tsx`,
      `${C}thread/SubagentsCard.tsx`,
      `${C}thread/WorkingIndicator.tsx`,
      `${C}thread/TurnSummary.tsx`,
      `${C}panel/SessionTab.tsx`,
      `${C}panel/SessionEnvironment.tsx`,
      `${C}panel/SessionRunning.tsx`,
      `${R}session-running.ts`,
      'src/shared/turn-duration.ts',
      'src/main/agent/subagent-*.ts',
      'src/main/agent/session-replay.ts',
      'src/main/agent/opencode-contract.ts',
      'src/main/agent/turn-auth.ts',
      'src/main/conversations/helpers.ts',
      'src/main/conversations/host-options.ts',
      'src/shared/subagent.ts'
    ]
  },
  {
    // Modèle courant absent de la liste de l'agent (fiche 314) : conversation et essai de l'accueil.
    name: 'modele-absent',
    file: 'modele-absent.mjs',
    run: 'modeleAbsentSuite',
    themes: BOTH,
    sources: [
      `${C}common/ModelMenu.tsx`,
      `${C}Welcome.tsx`,
      `${C}WelcomeNotices.tsx`,
      `${C}thread/NoticeEntry.tsx`,
      `${C}thread/NoticeChooseModel.tsx`,
      `${R}welcome-shown.ts`,
      `${R}useTurnGuards.ts`,
      'src/main/agent/initial-controls.ts',
      `${C}composer/Composer.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}composer/BlockerPanel.tsx`,
      `${C}onboarding/`,
      `${R}model-chip.css`,
      `${R}composer-view.ts`,
      'src/main/agent/model-missing.ts',
      'src/main/agent/session-controls.ts',
      'src/main/agent/turn-auth.ts',
      'src/main/onboarding/',
      'src/shared/onboarding.ts',
      'src/mock-agent/scenarios-modele-absent.mts'
    ]
  },
  {
    name: 'libelles',
    file: 'libelles.mjs',
    run: 'libellesSuite',
    themes: BOTH,
    sources: [
      'src/shared/permissions.ts',
      'src/shared/presentation.ts',
      `${C}settings/DataSettings.tsx`,
      `${C}thread/ToolCall.tsx`
    ]
  },
  {
    name: 'memoire',
    file: 'memoire.mjs',
    run: 'memoireSuite',
    themes: BOTH,
    sources: [
      'src/shared/app-tools.ts',
      `${C}thread/MemoryProposalCard.tsx`,
      `${C}settings/MemorySettings.tsx`,
      `${C}settings/MemoryEntryRow.tsx`,
      `${C}settings/AppToolsTab.tsx`,
      `${C}panel/SessionContext.tsx`,
      `${R}memory.css`,
      `${R}memory-focus.ts`,
      `${R}useTurnGuards.ts`,
      'src/shared/memory.ts',
      'src/main/memory/',
      'src/main/mcp/memory-tools.ts',
      'src/main/secret-scan.ts',
      'src/mock-agent/scenarios-memoire.mts'
    ]
  },
  {
    name: 'filles-visibilite',
    file: 'filles-visibilite.mjs',
    run: 'fillesVisibilitySuite',
    themes: BOTH,
    sources: [
      `${C}sidebar/`,
      'src/main/conversations/children.ts',
      'src/main/conversations/manager.ts',
      'src/main/changes/worktrees.ts'
    ]
  },
  {
    name: 'filles-tech-lead',
    file: 'filles-tech-lead.mjs',
    run: 'fillesTechLeadSuite',
    themes: BOTH,
    sources: [
      `${C}thread/ChildProposals.tsx`,
      `${C}thread/Subtasks.tsx`,
      `${C}thread/SubtasksMerge.tsx`,
      `${C}thread/WorkGroup.tsx`,
      'src/shared/work-groups.ts',
      'src/main/conversations/children.ts',
      'src/main/mcp/children-tools.ts',
      'src/shared/children.ts',
      'src/mock-agent/scenarios-filles.mts'
    ]
  },
  {
    // « Committer d'abord » : fichiers à cocher (fiche 244), carte « Fusion refusée » d'un worktree.
    name: 'commit-choisi',
    file: 'commit-choisi.mjs',
    run: 'commitChoisiSuite',
    themes: BOTH,
    sources: [
      `${C}panel/CommitChooser.tsx`,
      `${C}panel/CommitForm.tsx`,
      `${C}panel/MainDirtyCard.tsx`,
      `${C}panel/WorktreeBar.tsx`,
      `${C}panel/ChangesList.tsx`,
      `${R}commit-chooser.css`,
      `${R}useWorktreeCycle.ts`,
      ...GIT,
      'src/shared/worktree-cycle.ts'
    ]
  },
  {
    // Message de commit rédigé par l'agent (fiche 246) : rédaction, repli, « Arrêter », et la vue
    // Git relue après « Committer puis fusionner » depuis la carte « Sous-tâches » (D4).
    name: 'commit-redige',
    file: 'commit-redige.mjs',
    run: 'commitRedigeSuite',
    themes: BOTH,
    sources: [
      `${C}panel/CommitForm.tsx`,
      `${C}panel/useCommitDraft.ts`,
      `${C}panel/ChangesTab.tsx`,
      `${C}panel/git/CommitDock.tsx`,
      `${C}panel/useCommitMessage.ts`,
      'src/shared/commit-message.ts',
      `${C}panel/MainDirtyCard.tsx`,
      `${C}thread/SubtasksMerge.tsx`,
      `${R}commit-draft.css`,
      ...GIT,
      'src/shared/commit-draft.ts',
      'src/main/changes/commit-diff.ts',
      'src/main/changes/git-changed.ts',
      'src/main/conversations/commit-draft.ts',
      'src/main/conversations/commit-draft-setup.ts',
      'src/mock-agent/scenarios-commit.mts'
    ]
  },
  {
    // Repère en bas du fil (fiche 261, écran E) : un rôle répond hors de l'écran, « Voir ».
    name: 'repere',
    file: 'repere.mjs',
    run: 'repereSuite',
    themes: BOTH,
    sources: [
      // Fil haut : `fil-long` déplié, ses outils regroupés avec leur narration (fiche 313).
      'src/shared/tool-groups.ts',
      'src/shared/narration.ts',
      `${C}thread/WorkCue.tsx`,
      `${C}thread/work-cue*.ts`,
      `${C}thread/ThreadDock.tsx`,
      `${C}thread/ScrollDownButton.tsx`,
      `${C}thread/Subtasks.tsx`,
      `${C}thread/WorkGroup.tsx`,
      `${C}thread/WorkCard.tsx`,
      `${C}thread/work-card.ts`,
      `${C}roles/RoleWork.tsx`,
      `${R}thread-extras.css`,
      `${R}work-card.css`,
      `${R}useThreadScroll.ts`,
      'src/shared/children.ts',
      'src/shared/role-request.ts',
      'src/mock-agent/scenarios-roles.mts'
    ]
  },
  {
    // Rôles au travail (fiche 223, phase 3B) : menu `@`, jetons, travaux des rôles, proposition ;
    // bulle « @Rôle … » et carte-réponse (fiche 263).
    name: 'roles-travail',
    file: 'roles-travail.mjs',
    run: 'rolesTravailSuite',
    themes: BOTH,
    sources: [
      `${C}roles/`,
      `${C}composer/FileMenu.tsx`,
      `${C}thread/ChildProposals.tsx`,
      `${C}thread/Subtasks.tsx`,
      `${C}thread/WorkGroup.tsx`,
      `${C}thread/WorkCue.tsx`,
      `${C}thread/work-cue*.ts`,
      `${C}thread/WorkCard.tsx`,
      `${C}thread/work-card.ts`,
      `${C}thread/Transcript.tsx`,
      `${C}composer/Composer.tsx`,
      `${R}work-card.css`,
      `${R}thread-subtasks.ts`,
      `${R}useMentions.ts`,
      `${R}useComposerRoles.ts`,
      `${R}roles.css`,
      `${R}roles/`,
      'src/shared/role-mentions.ts',
      'src/shared/role-request.ts',
      'src/shared/roles.ts',
      'src/shared/roles-ipc.ts',
      'src/shared/children.ts',
      'src/main/roles/',
      'src/main/conversations/children.ts',
      'src/main/mcp/children-tools.ts',
      'src/mock-agent/scenarios-roles.mts'
    ]
  },
  {
    // Espace Discussion (fiche 224) : sélecteur, accueil, documents, continuer dans un projet.
    name: 'discussion',
    file: 'discussion.mjs',
    run: 'discussionSuite',
    themes: BOTH,
    sources: [
      `${C}discussion/`,
      `${C}panel/SidePanel.tsx`,
      `${C}sidebar/ConversationMenu.tsx`,
      `${C}composer/ComposerContext.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${R}useSpace.ts`,
      `${R}discussion.css`,
      `${R}panel-tabs.ts`,
      `${R}usePanel.ts`,
      'src/shared/documents.ts',
      'src/shared/documents-ipc.ts',
      'src/shared/panel.ts',
      'src/main/documents/',
      'src/main/conversations/discussion-space.ts',
      'src/main/agent/permission-answers.ts',
      'src/mock-agent/scenarios-discussion.mts'
    ]
  },
  {
    // Skills Office de la Discussion (fiche 296) : ligne de Réglages › Conversations dans ses
    // états, ligne « une fois » sous la saisie, carte « skill · xlsx », skills posés.
    name: 'skills-office',
    file: 'skills-office.mjs',
    run: 'skillsOfficeSuite',
    themes: BOTH,
    sources: [
      `${C}settings/OfficeSkillsRow.tsx`,
      `${C}settings/ConversationSettings.tsx`,
      `${C}discussion/OfficeTip.tsx`,
      `${C}thread/ToolCall.tsx`,
      `${R}office-skills.css`,
      `${R}open-settings.ts`,
      'src/shared/office-skills.ts',
      'src/shared/office-skills-ipc.ts',
      'src/shared/tool-marks.ts',
      'src/main/office-skills/',
      'src/main/agent/opencode-skills.ts',
      'src/main/agent/profile-updates.ts',
      'src/main/conversations/host-options.ts',
      'src/mock-agent/scenarios-skills-office.mts',
      'vendor/office-skills/'
    ]
  },
  {
    // Carte de groupe et fusion dans la carte (fiche 264) : captures `264-*` des écrans C et D ;
    // relecture d'un travail dans sa carte (fiche 265) : `265-relecture-travail`.
    name: 'travaux-groupe',
    file: 'travaux-groupe.mjs',
    run: 'travauxGroupeSuite',
    themes: BOTH,
    sources: [
      `${C}thread/WorkGroup.tsx`,
      `${C}thread/WorkGroupRow.tsx`,
      `${C}thread/WorkMerge.tsx`,
      `${C}thread/WorkReview.tsx`,
      `${C}thread/WorkCard.tsx`,
      `${C}thread/WorkFoot.tsx`,
      `${C}thread/WorkAnswer.tsx`,
      `${C}thread/ChildProposals.tsx`,
      `${C}thread/SubtasksMerge.tsx`,
      `${R}work-card.css`,
      'src/shared/work-groups.ts',
      'src/shared/role-request.ts',
      'src/main/conversations/children-merge*.ts',
      'src/main/conversations/children-review.ts',
      'src/main/mcp/children-tools.ts',
      'src/mock-agent/scenarios-filles.mts',
      'src/mock-agent/scenarios-relecture.mts'
    ]
  },
  {
    name: 'filles-fusion',
    file: 'filles-fusion.mjs',
    run: 'fillesFusionSuite',
    themes: BOTH,
    sources: [
      `${C}thread/Subtasks.tsx`,
      `${C}thread/SubtasksMerge.tsx`,
      `${C}thread/WorkGroup.tsx`,
      'src/shared/work-groups.ts',
      'src/main/conversations/children-merge*.ts',
      'src/main/conversations/children.ts',
      'src/main/changes/worktree-cycle.ts',
      'src/main/changes/worktrees.ts',
      'src/shared/children-merge.ts',
      'src/shared/worktree-cycle.ts'
    ]
  },
  {
    // Fiche 289 (testeur, T11) : l'app fermée pendant le tour de résolution d'un conflit ; au
    // redémarrage, la fusion s'arrête « à relire ».
    name: 'filles-fusion-redemarrage',
    file: 'filles-fusion-redemarrage.mjs',
    run: 'fillesFusionRedemarrageSuite',
    themes: BOTH,
    sources: [
      `${C}thread/SubtasksMerge.tsx`,
      'src/main/conversations/children-merge*.ts',
      'src/main/changes/merge-conclude.ts',
      'src/main/changes/worktree-cycle.ts',
      'src/shared/children-merge.ts'
    ]
  },
  {
    // Retouches de la recette Bricole (fiche 287) : commit puis fusion refusé avant tout commit
    // pendant un tour, fusion et nettoyage depuis l'onglet Git dits sur la carte, raisons au clavier.
    name: 'filles-retouches',
    file: 'filles-retouches.mjs',
    run: 'fillesRetouchesSuite',
    themes: BOTH,
    sources: [
      `${C}common/ReasonButton.tsx`,
      `${C}common/Menus.tsx`,
      `${C}thread/Subtasks.tsx`,
      `${C}thread/SubtasksMerge.tsx`,
      `${C}thread/WorkGroup.tsx`,
      `${C}thread/WorkGroupRow.tsx`,
      `${C}thread/WorkMerge.tsx`,
      `${C}panel/MainDirtyCard.tsx`,
      `${C}panel/CommitChooser.tsx`,
      `${C}panel/WorktreeBar.tsx`,
      'src/shared/work-groups.ts',
      'src/shared/children-merge.ts',
      'src/shared/worktree-cycle.ts',
      'src/main/conversations/children-merge*.ts',
      'src/main/conversations/child-merge-record.ts',
      'src/main/changes/commit-then-merge.ts',
      'src/main/changes/folder-turn.ts',
      'src/main/changes/worktree-cycle.ts',
      'src/main/changes/worktree-ipc.ts',
      'src/mock-agent/scenarios-filles.mts',
      'src/mock-agent/verrou-fin-de-tour.mts'
    ]
  },
  {
    name: 'plan',
    file: 'plan.mjs',
    run: 'planSuite',
    themes: BOTH,
    sources: [
      `${C}thread/PlanDocument.tsx`,
      `${C}thread/PlanApproval.tsx`,
      `${R}plan-notes.ts`,
      'src/shared/plan-doc.ts'
    ]
  },
  {
    name: 'network',
    file: 'network.mjs',
    run: 'networkSuite',
    themes: BOTH,
    sources: [
      `${C}thread/TurnRetryBanner.tsx`,
      `${R}turn-retry.css`,
      'src/main/agent/turn-failure.ts',
      'src/main/network-watch.ts',
      'src/main/network-watch-electron.ts'
    ]
  },
  {
    name: 'failures',
    file: 'failures.mjs',
    run: 'failuresSuite',
    themes: BOTH,
    sources: [
      ...REPLAY,
      `${C}common/ErrorBoundary.tsx`,
      `${R}ipc-errors.ts`,
      'src/main/agent/process-utils.ts',
      'src/main/log.ts',
      'src/main/log-redact.ts',
      'src/shared/errors.ts'
    ]
  },
  {
    name: 'pannes-visibles',
    file: 'pannes-visibles.mjs',
    run: 'failuresVisibleSuite',
    themes: BOTH,
    // Compte ses `sleep` dans `ps` de toute la machine : ses deux thèmes jamais ensemble.
    locks: ['sleeps-machine'],
    sources: [
      ...REPLAY,
      `${C}common/SafeBoundary.tsx`,
      `${C}common/AppAlertsBar.tsx`,
      `${C}thread/SilenceBanner.tsx`,
      `${C}thread/TurnFooter.tsx`,
      `${C}thread/AgentUnreachableBanner.tsx`,
      `${C}thread/network-hint.tsx`,
      `${C}settings/NetworkSettings.tsx`,
      `${R}open-settings.ts`,
      'src/main/agent/opencode-retry.ts',
      'src/shared/url-credentials.ts',
      `${R}silence-banner.css`,
      `${R}safe-boundary.css`,
      `${R}app-alerts.css`,
      'src/shared/app-alerts.ts',
      'src/main/app-alerts.ts',
      'src/main/app-failures.ts',
      'src/main/crash-marker.ts',
      'src/main/quit-guard.ts',
      'src/main/process-group.ts',
      'src/main/process-registry.ts',
      'src/main/agent/stop-watch.ts',
      'src/main/agent/process-utils.ts',
      'src/mock-agent/scenarios-pannes.mts'
    ]
  },
  {
    name: 'branch',
    file: 'branch.mjs',
    run: 'branchSuite',
    themes: BOTH,
    sources: [
      'e2e/sidebar-tooltip.mjs',
      `${C}sidebar/HistoryItem.tsx`,
      `${C}dialogs/BranchDialog.tsx`,
      'src/main/conversations/branching.ts',
      'src/main/conversations/committed-since.ts',
      'src/main/conversations/restore-files.ts',
      'src/shared/branch.ts'
    ]
  },
  {
    // Rôles, interface de gestion (fiche 223, phase 3A) : assistant, Réglages › Rôles, Équipe.
    name: 'roles-gestion',
    file: 'roles-gestion.mjs',
    run: 'rolesGestionSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      `${C}roles/`,
      `${R}roles/`,
      `${R}roles.css`,
      `${C}settings/ConfirmRow.tsx`,
      `${C}thread/Subtasks.tsx`,
      `${C}thread/WorkGroup.tsx`,
      `${C}thread/Transcript.tsx`,
      `${C}sidebar/HistoryItem.tsx`,
      `${C}sidebar/SidebarSection.tsx`,
      `${C}dialogs/AppDialogs.tsx`,
      `${R}settings-search.ts`,
      'src/shared/roles.ts',
      'src/shared/roles-ipc.ts',
      'src/shared/children.ts',
      'src/main/roles/'
    ]
  },
  {
    // « Installer dans Bob / OpenCode » (fiche 223, phase 4) : feuille, états, retrait, mode installé.
    name: 'roles-export',
    file: 'roles-export.mjs',
    run: 'rolesExportSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      `${C}roles/`,
      `${R}roles.css`,
      `${C}thread/WorkCard.tsx`,
      `${C}settings/ConfirmRow.tsx`,
      'src/shared/role-export.ts',
      'src/shared/roles-ipc.ts',
      'src/main/roles/',
      'src/mock-agent/modes-installes.mts'
    ]
  },
  {
    name: 'custom-agent',
    file: 'custom-agent.mjs',
    run: 'customAgentSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      ...AGENT_PAGES,
      `${C}settings/CustomAgentForm.tsx`,
      `${C}settings/ConfirmRow.tsx`,
      `${C}composer/AgentMenu.tsx`,
      `${R}custom-agent.css`,
      'src/shared/custom-agents.ts',
      'src/shared/handover.ts',
      'src/shared/session-renewal.ts',
      'src/main/agent/custom-profiles.ts'
    ]
  },
  {
    name: 'handover',
    file: 'handover.mjs',
    run: 'handoverSuite',
    themes: BOTH,
    sources: [
      `${C}composer/HandoverDialog.tsx`,
      `${C}composer/AgentMenu.tsx`,
      `${C}common/ModelMenu.tsx`,
      'src/main/conversations/handover.ts',
      'src/main/agent-config/provider-files.ts',
      'src/main/agent/models-seen.ts',
      'src/shared/handover.ts',
      'src/shared/models.ts'
    ]
  },
  {
    name: 'mcp',
    file: 'mcp.mjs',
    run: 'mcpSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      `${C}settings/McpSettings.tsx`,
      `${C}settings/AppToolsTab.tsx`,
      `${C}common/Menus.tsx`,
      `${R}mcp-status.ts`,
      'src/main/agent-config/mcp-*.ts',
      'src/main/agent-config/*-mcp.ts',
      ...APP_TOOLS,
      'src/shared/mcp.ts',
      `${C}settings/McpAuth.tsx`,
      `${R}mcp-auth.ts`,
      `${R}mcp-auth.css`,
      'e2e/fixtures/mcp-serveur.mjs'
    ]
  },
  {
    // Nom des outils d'un serveur MCP tiers appelés par du code (fiche 293, lot 3) : cartes
    // `execute` de l'agent factice à la forme relevée d'OpenCode 2.3.0, titrées d'après leurs outils.
    name: 'fil-outils-mcp',
    file: 'fil-outils-mcp.mjs',
    run: 'filOutilsMcpSuite',
    themes: BOTH,
    dark: true,
    sources: [
      `${C}thread/ToolCall.tsx`,
      `${C}thread/CalledToolsTitle.tsx`,
      'src/shared/called-tools.ts',
      'src/shared/called-tools-text.ts',
      'src/main/agent/opencode-contract.ts',
      'src/main/agent/profile-updates.ts',
      'src/main/agent/profiles.ts',
      'src/mock-agent/scenarios-outils-mcp.mts'
    ]
  },
  {
    // Figma en un clic (fiche 293, lot 2) : connexion d'un serveur MCP distant par l'agent, contre
    // une fausse commande (`BOBINE_FAKE_MCP_AUTH`), page interceptée (`BOBINE_OPEN_LOG`).
    name: 'mcp-figma',
    file: 'mcp-figma.mjs',
    run: 'mcpFigmaSuite',
    themes: BOTH,
    // Contrastes des états et des liens mesurés dans les deux thèmes.
    dark: true,
    sources: [
      ...SETTINGS,
      `${C}settings/McpSettings.tsx`,
      `${C}settings/McpAuth.tsx`,
      `${C}settings/ConfirmRow.tsx`,
      `${C}common/SessionMcpServer.tsx`,
      `${C}common/Menus.tsx`,
      'src/main/agent/profiles.ts',
      `${C}common/ReasonButton.tsx`,
      `${R}mcp-auth.ts`,
      `${R}mcp-auth.css`,
      `${R}brand-logos.ts`,
      `${R}mcp-status.ts`,
      'src/renderer/src/assets/brands/',
      'src/main/agent-config/mcp-*.ts',
      'src/main/agent-config/opencode-mcp-auth.ts',
      'src/main/file-openers.ts',
      'src/shared/mcp.ts',
      'src/shared/mcp-presets.ts',
      'e2e/fake-opencode-mcp.mjs'
    ]
  },
  {
    // Règles d'approbation de Bob (fiche 215) : IPC, section des cartes de commande, réglages.
    name: 'regles-approbation',
    file: 'regles-approbation.mjs',
    run: 'approvalRulesSuite',
    themes: BOTH,
    sources: [
      'src/main/agent-config/*approval-rules*.ts',
      'src/main/agent-config/config-prune.ts',
      'src/main/storage.ts',
      'src/main/read-only-guard.ts',
      'src/shared/approval-rules*.ts',
      'src/shared/shell-parts.ts',
      'src/shared/command-wrappers.ts',
      'src/shared/command-view.ts',
      'src/main/agent/profiles.ts',
      `${C}thread/ToolCall.tsx`,
      `${C}thread/GlobalRuleSection.tsx`,
      `${C}thread/global-rules.ts`,
      `${C}thread/useArmedCard.ts`,
      `${C}settings/ApprovalRulesPage.tsx`,
      `${C}settings/AgentPage.tsx`,
      `${C}settings/SettingsDialog.tsx`,
      `${C}settings/SettingsBody.tsx`,
      `${C}settings/ConfirmRow.tsx`,
      `${C}dialogs/AppDialogs.tsx`,
      `${R}approval-rules.css`,
      `${C}thread/PermissionRisks.tsx`,
      'src/main/mcp/command-approval.ts',
      'src/main/agent/app-tools-bridge.ts',
      'src/main/conversations/host-options.ts',
      'src/mock-agent/scenarios-commandes.mts',
      'src/mock-agent/scenarios.mts'
    ]
  },
  {
    // « Autoriser cette commande ? » : la commande entière avant d'accepter (0.11, M1) ; cartes
    // « commande » et « fichier » de la recette OpenCode (fiche 203) ; cartes à risque (fiche 211).
    name: 'autorisation-commande',
    file: 'autorisation-commande.mjs',
    run: 'autorisationCommandeSuite',
    themes: BOTH,
    sources: [
      ...TOOLS,
      `${C}thread/CommandBlock.tsx`,
      `${C}thread/DiffView.tsx`,
      `${C}thread/PermissionRisks.tsx`,
      `${C}thread/workspace-context.ts`,
      'src/shared/command-view.ts',
      'src/shared/permissions.ts',
      'src/shared/presentation.ts',
      'src/main/agent/permission-risk.ts',
      'src/main/agent/command-writes.ts',
      'src/main/agent/shell-words.ts',
      'src/mock-agent/scenarios-commandes.mts'
    ]
  },
  {
    name: 'permissions',
    file: 'permissions.mjs',
    run: 'permissionsSuite',
    themes: BOTH,
    sources: [
      ...SETTINGS,
      ...PRIVACY,
      ...TOOLS,
      'src/main/approvals.ts',
      'src/main/mcp/command-approval.ts',
      'src/shared/approvals.ts',
      'src/shared/permissions.ts'
    ]
  },
  {
    name: 'presentation',
    file: 'presentation.mjs',
    run: 'presentationSuite',
    themes: BOTH,
    sources: [
      `${C}common/PresentationPill.tsx`,
      `${C}composer/UsageMeter.tsx`,
      `${C}sidebar/AgentQuotaStatus.tsx`,
      ...SETTINGS,
      ...APPEARANCE,
      `${R}presentation.ts`,
      'src/shared/presentation.ts',
      'src/main/presentation.ts',
      'src/main/menu.ts',
      'scripts/themes-css.mts'
    ]
  },
  {
    // Historique de la saisie (fiche 227) : ↑ / ↓, lignes d'abord, jeton de rôle, Échap, fille.
    name: 'historique-saisie',
    file: 'historique-saisie.mjs',
    run: 'historiqueSaisieSuite',
    themes: BOTH,
    sources: [
      `${C}composer/SentHistory.tsx`,
      `${C}composer/useSentHistory.ts`,
      `${C}composer/useComposerHistory.ts`,
      `${C}composer/composer-key-down.ts`,
      `${C}roles/useRoleCompose.tsx`,
      `${C}thread/WorkCard.tsx`,
      `${R}composer-keys.ts`,
      `${R}visual-lines.ts`,
      `${R}useTextareaLayout.ts`,
      `${R}useTips.ts`,
      `${R}sent-history.css`,
      'src/shared/sent-history.ts',
      'src/shared/transcript-kept.ts',
      'src/shared/tips.ts',
      'src/main/conversations/sent-history-ipc.ts',
      'src/main/conversations/children.ts'
    ]
  },
  {
    // Thème Aurore (fiche 226) : vignette, touches, verre, repli d'accessibilité de macOS.
    name: 'aurore',
    file: 'aurore.mjs',
    run: 'auroreSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : Aurore nuit : fond `--bg` aux jetons d'`auroraNight`.
    dark: true,
    sources: [
      ...SETTINGS,
      ...APPEARANCE,
      `${C}common/ModelMenu.tsx`,
      `${C}thread/ToolCall.tsx`,
      'scripts/themes-css.mts'
    ]
  },
  {
    // Accessibilité (fiche 321) : contrôles sans nom (arbre d'accessibilité de Chromium) sur un
    // parcours de l'app, fin de tour annoncée, menus « / » et « @ », barre latérale repliée au
    // clavier, contraste élevé du système (captures).
    name: 'accessibilite',
    file: 'accessibilite.mjs',
    run: 'accessibiliteSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : contraste élevé en sombre, jetons renforcés relus.
    dark: true,
    sources: [
      ...SETTINGS,
      ...APPEARANCE,
      `${C}composer/Composer.tsx`,
      `${C}composer/ComposerMenus.tsx`,
      `${C}composer/CommandMenu.tsx`,
      `${C}composer/FileMenu.tsx`,
      `${C}composer/menu-aria.ts`,
      `${C}sidebar/Sidebar.tsx`,
      `${C}sidebar/CollapsedSidebarButtons.tsx`,
      `${C}thread/TurnFooter.tsx`,
      `${C}thread/TurnDoneAnnounce.tsx`,
      `${R}App.tsx`,
      'src/shared/theme-contrast.ts',
      `${R}a11y.css`,
      'scripts/themes-css.mts'
    ]
  },
  {
    name: 'fun',
    file: 'fun.mjs',
    run: 'funSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : fond de Nuit noire.
    dark: true,
    sources: [
      ...SETTINGS,
      ...APPEARANCE,
      `${C}composer/UsageMeter.tsx`,
      `${C}thread/ConversationOutline.tsx`,
      'src/main/agent/bob-costs.ts'
    ]
  },
  {
    name: 'auth',
    file: 'auth.mjs',
    run: 'authSuite',
    themes: BOTH,
    sources: [
      `${C}composer/BlockerPanel.tsx`,
      `${C}dialogs/InstallDialog.tsx`,
      ...SETTINGS,
      ...AGENT_PAGES,
      'src/main/agent-config/api-keys.ts',
      'src/main/agent/agent-check.ts',
      'src/main/terminal/',
      'src/shared/install.ts'
    ]
  },
  {
    name: 'versions',
    file: 'versions.mjs',
    run: 'versionsSuite',
    themes: BOTH,
    sources: [
      'src/main/agent/agent-version.ts',
      'src/main/agent/version-check.ts',
      'src/main/conversations/host-options.ts',
      'src/mock-agent/scenarios-limites.mts',
      `${R}open-settings.ts`,
      `${C}thread/Transcript.tsx`
    ]
  },
  {
    name: 'onboarding',
    file: 'onboarding.mjs',
    run: 'onboardingSuite',
    themes: BOTH,
    sources: [
      `${C}onboarding/`,
      `${R}onboarding.css`,
      `${C}composer/BlockerPanel.tsx`,
      'src/shared/onboarding.ts',
      'src/main/onboarding/',
      'src/main/conversations/agentless.ts',
      'src/main/agent/short-lived-agent.ts',
      'src/main/agent/session-blocker.ts',
      'src/main/agent/turn-auth.ts'
    ]
  },
  {
    name: 'connexion-expiree',
    file: 'connexion-expiree.mjs',
    run: 'connexionExpireeSuite',
    themes: BOTH,
    sources: [
      `${C}composer/BlockerPanel.tsx`,
      `${C}composer/Composer.tsx`,
      `${C}sidebar/Sidebar.tsx`,
      'src/main/agent/turn-auth.ts',
      'src/main/agent/session-blocker.ts',
      'src/main/agent/app-tools-bridge.ts'
    ]
  },
  {
    name: 'subagents',
    file: 'subagents.mjs',
    run: 'subagentsSuite',
    themes: BOTH,
    sources: [
      ...TOOLS,
      `${C}thread/WorkingIndicator.tsx`,
      `${C}thread/TurnSummary.tsx`,
      `${C}thread/MessageTime.tsx`,
      `${R}subagent-work.ts`,
      'src/main/agent/subagent-*.ts',
      'src/main/agent/*-subagents.ts',
      'src/main/agent/profile-updates.ts',
      'src/main/agent/bob-costs.ts',
      'src/shared/subagent.ts'
    ]
  },
  {
    name: 'tables',
    file: 'tables.mjs',
    run: 'tablesSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : couleurs `hljs` aux jetons du sombre et de Nuit noire.
    dark: true,
    sources: []
  },
  {
    // Fiche 294 : texte tapé aligné sur la colonne du fil, à la taille de la bulle envoyée.
    name: 'saisie-alignee',
    file: 'saisie-alignee.mjs',
    run: 'saisieAligneeSuite',
    themes: BOTH,
    // Ombre du cadre et halo du focus mesurés en sombre aussi (ombre plus marquée).
    dark: true,
    sources: [
      `${R}styles.css`,
      `${R}thread-extras.css`,
      `${R}useTextareaLayout.ts`,
      `${R}appearance-event.ts`,
      `${R}appearance.ts`,
      `${C}composer/Composer.tsx`,
      `${C}thread/ThreadDock.tsx`
    ]
  },
  {
    // Fiche 145 (D9) : Inter et JetBrains Mono livrées, ligatures du code (Réglages › Apparence).
    name: 'polices',
    file: 'polices.mjs',
    run: 'policesSuite',
    themes: BOTH,
    sources: [...SETTINGS, ...APPEARANCE, `${R}bundled-fonts.css`, `${R}styles.css`]
  },
  {
    name: 'debordements',
    file: 'debordements.mjs',
    run: 'overflowSuite',
    themes: BOTH,
    // Fiche 173 : tout ce que le fil affiche peut déborder ; styles.css est déjà global.
    sources: [
      'e2e/affirm.mjs',
      ...TOOLS,
      `${C}thread/SubagentsCard.tsx`,
      `${C}thread/MermaidBlock.tsx`,
      `${C}thread/TerminalView.tsx`,
      `${C}thread/DiffView.tsx`,
      `${C}thread/ImageZoom.tsx`
    ]
  },
  {
    // Dégradé du haut (fiche 270) : défilement vers un message, racine immobile, Mon activité.
    name: 'degrade-haut',
    file: 'degrade-haut.mjs',
    run: 'topFadeSuite',
    themes: BOTH,
    sources: [
      `${C}thread/ConversationOutline.tsx`,
      `${C}activity/`,
      `${R}useThreadScroll.ts`,
      `${R}useThreadFind.ts`,
      `${R}usage-board.css`
    ]
  },
  {
    name: 'sommaire',
    file: 'sommaire.mjs',
    run: 'outlineSuite',
    themes: BOTH,
    sources: [`${C}thread/ConversationOutline.tsx`]
  },
  {
    name: 'profil',
    file: 'profil.mjs',
    run: 'profileSuite',
    themes: BOTH,
    sources: [
      'e2e/fixtures/profils/',
      `${C}common/Profile.tsx`,
      `${C}settings/ProfileData.tsx`,
      `${C}settings/DataSettings.tsx`,
      `${C}settings/SettingsDialog.tsx`,
      `${C}sidebar/ConversationMenu.tsx`,
      `${C}scheduled/ScheduledPage.tsx`,
      `${R}profile.css`,
      'src/main/storage.ts',
      'src/main/settings.ts',
      'src/main/approvals.ts',
      'src/main/profile-*.ts',
      'src/main/unsaved-at-quit.ts',
      'src/main/conversations/store.ts',
      'src/main/conversations/trash.ts',
      'src/main/conversations/backup.ts',
      'src/main/conversations/history-writer.ts',
      'src/main/scheduler/scheduler-ipc.ts',
      'src/shared/profile.ts'
    ]
  },
  {
    name: 'fil-regroupe',
    file: 'fil-regroupe.mjs',
    run: 'filRegroupeSuite',
    themes: BOTH,
    sources: [
      ...TOOLS,
      'src/shared/narration.ts',
      `${C}thread/Transcript.tsx`,
      `${R}useThreadFind.ts`,
      'src/mock-agent/scenarios-fil-commandes.mts'
    ]
  },
  {
    name: 'fil-regroupe-50',
    file: 'fil-regroupe-50.mjs',
    run: 'filRegroupe50Suite',
    themes: BOTH,
    sources: [
      ...TOOLS,
      'src/shared/narration.ts',
      'src/shared/turn-stamps.ts',
      `${C}thread/Transcript.tsx`,
      `${R}useThreadScroll.ts`,
      'src/mock-agent/scenarios-fil-commandes.mts'
    ]
  },
  {
    name: 'long-thread',
    file: 'long-thread.mjs',
    run: 'longThreadSuite',
    themes: BOTH,
    sources: [...TOOLS, `${R}useThreadScroll.ts`]
  },
  {
    name: 'perf',
    file: 'perf.mjs',
    run: 'perfSuite',
    themes: BOTH,
    // Mesure des durées : jamais avec d'autres apps d'essai sur la machine (sur les 2 cœurs du
    // job Linux de GitHub, elles faisaient passer les seuils, fiche 145).
    alone: true,
    sources: [
      ...TOOLS,
      `${R}useThreadScroll.ts`,
      `${C}thread/DiffView.tsx`,
      `${C}thread/DiffCap.tsx`,
      `${C}thread/CappedText.tsx`,
      `${C}thread/TerminalView.tsx`,
      `${C}thread/useEntryWindow.ts`,
      `${C}thread/useReveal.ts`,
      `${C}thread/ConversationOutline.tsx`,
      `${C}common/LazyDetails.tsx`,
      'src/shared/display-cap.ts',
      'src/shared/terminal-output.ts',
      'src/main/editors/output-file.ts',
      'src/shared/diff.ts',
      'src/shared/changes.ts',
      'src/main/conversations/',
      'src/mock-agent/scenarios-limites.mts',
      'e2e/perf-fixtures.mjs'
    ]
  },
  {
    // Vue des fichiers (fiche 271) : onglet Fichiers, arbre, filtre, fichier ouvert, remarque.
    name: 'files',
    file: 'files.mjs',
    run: 'filesSuite',
    themes: BOTH,
    sources: [
      `${C}files/`,
      ...PANEL,
      `${R}useFileLinks.ts`,
      `${R}usePanel.ts`,
      `${R}code-lines.ts`,
      `${R}files-state.ts`,
      `${R}file-notes.ts`,
      'src/main/files/',
      'src/shared/files.ts',
      'src/shared/diff-notes.ts',
      'src/mock-agent/scenarios-fichiers.mts'
    ]
  },
  {
    name: 'links',
    file: 'links.mjs',
    run: 'linksSuite',
    themes: BOTH,
    sources: [
      `${C}thread/FileLink.tsx`,
      `${C}panel/DocumentTab.tsx`,
      ...PANEL,
      `${R}useFileLinks.ts`,
      'src/main/files/',
      'src/shared/file-links.ts'
    ]
  },
  {
    name: 'resume',
    file: 'resume.mjs',
    run: 'resumeSuite',
    themes: BOTH,
    sources: [`${C}dialogs/ResumeDialog.tsx`, 'src/main/agent/session-list.ts', ...REPLAY]
  },
  {
    name: 'rules',
    file: 'rules.mjs',
    run: 'rulesSuite',
    themes: BOTH,
    sources: [
      `${C}panel/DocumentTab.tsx`,
      `${C}common/Menus.tsx`,
      `${C}thread/ConversationScope.tsx`,
      'src/main/agent-config/rules.ts',
      'src/main/agent-config/*-rules.ts',
      'src/shared/rules.ts'
    ]
  },
  {
    name: 'diagnostic',
    file: 'diagnostic.mjs',
    run: 'diagnosticSuite',
    themes: BOTH,
    // Rapport copié dans le presse-papiers de la machine, relu ensuite (comme `touches`).
    locks: ['presse-papiers'],
    sources: [
      ...SETTINGS,
      `${C}settings/DiagnosticsSettings.tsx`,
      `${C}settings/LogSettings.tsx`,
      `${R}diagnostics-view.ts`,
      'src/main/diagnostics.ts',
      'src/main/log.ts',
      'src/main/diagnostics-ipc.ts',
      'src/main/log-redact.ts',
      'src/main/shell-env.ts',
      'src/main/agent/acp-log.ts',
      'src/main/agent/agent-check.ts',
      'src/shared/diagnostics.ts',
      'src/shared/log-level.ts',
      'src/shared/issue-url.ts'
    ]
  },
  {
    name: 'quick',
    file: 'quick.mjs',
    run: 'quickSuite',
    themes: BOTH,
    // Vérifie que le raccourci global ⌥⌘B est à elle : toute autre app d'essai le prendrait.
    alone: true,
    sources: [
      `${C}composer/QuickEntry.tsx`,
      `${C}composer/AttachButton.tsx`,
      `${C}composer/CaptureProblem.tsx`,
      `${C}composer/useScreenCapture.tsx`,
      `${C}settings/GeneralSettings.tsx`,
      'src/main/quick-entry.ts',
      'src/main/screen-capture.ts',
      'src/main/menu.ts',
      'src/shared/quick-entry.ts',
      'e2e/fixtures/capture.png'
    ]
  },
  {
    name: 'mermaid',
    file: 'mermaid.mjs',
    run: 'mermaidSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : diagramme redessiné aux couleurs de Nuit noire puis du sombre.
    dark: true,
    sources: [`${C}thread/MermaidBlock.tsx`, `${R}mermaid-render.ts`, `${R}theme.ts`]
  },
  {
    name: 'annotate',
    file: 'annotate.mjs',
    run: 'annotateSuite',
    themes: BOTH,
    sources: [
      `${C}composer/ImageAnnotator.tsx`,
      `${C}composer/AttachButton.tsx`,
      `${C}composer/ComposerAttachments.tsx`,
      `${C}composer/QuickEntry.tsx`,
      `${R}annotation.ts`,
      'src/main/screen-capture.ts',
      'e2e/fixtures/capture.png'
    ]
  },
  {
    // Capacités de la plateforme (fiches 145, 229) : Mac, puis Linux et Windows imposés, dans la
    // même suite.
    name: 'platform',
    file: 'platform.mjs',
    run: 'platformSuite',
    themes: [null],
    sources: [
      ...PANEL,
      `${C}composer/AttachButton.tsx`,
      `${C}settings/DiagnosticsSettings.tsx`,
      'src/main/diagnostics.ts',
      'src/main/platform.ts',
      'src/shared/platform.ts',
      'src/main/menu.ts',
      'src/main/window-chrome.ts',
      'src/shared/shortcuts.ts'
    ]
  },
  {
    // Dossier et lancement (fiche 158) : menu du dossier, `bobine <dossier>`, commande installée.
    name: 'command',
    file: 'command.mjs',
    run: 'commandSuite',
    themes: BOTH,
    // « Copier le chemin » écrit dans le presse-papiers de la machine, relu ensuite.
    locks: ['presse-papiers'],
    sources: [
      `${C}common/Menus.tsx`,
      `${C}composer/ComposerContext.tsx`,
      `${C}settings/CommandLineRow.tsx`,
      `${C}settings/GeneralSettings.tsx`,
      `${R}usePanel.ts`,
      `${R}useComposerInbox.ts`,
      'src/main/launch-request.ts',
      'src/main/launch-app.ts',
      'src/main/command-line.ts',
      'src/shared/command-line.ts'
    ]
  },
  {
    // Aide intégrée (fiche 186) : fenêtre d'aide, recherche, liens « ? ».
    name: 'aide',
    file: 'aide.mjs',
    run: 'helpSuite',
    themes: BOTH,
    sources: [
      `${C}help/`,
      `${R}help/`,
      `${R}help.css`,
      `${R}help-link.css`,
      `${C}settings/rows.tsx`,
      `${C}settings/PrivacySettings.tsx`,
      `${C}settings/RememberedApprovals.tsx`,
      'src/shared/help-topics.ts',
      'src/shared/shortcuts.ts',
      'src/main/help-window.ts',
      'src/main/secondary-windows.ts',
      'src/main/app-ipc.ts',
      'src/main/renderer-windows.ts',
      'src/main/menu.ts',
      'docs/guide/'
    ]
  },
  {
    // Avis de nouvelle version (fiche 274) contre un faux serveur local.
    name: 'nouvelle-version',
    file: 'nouvelle-version.mjs',
    run: 'nouvelleVersionSuite',
    themes: BOTH,
    sources: [
      `${C}sidebar/UpdateLine.tsx`,
      `${C}settings/UpdateCheckCard.tsx`,
      `${C}settings/AboutSettings.tsx`,
      `${C}settings/PrivacySettings.tsx`,
      `${C}common/useUpdate.ts`,
      `${R}update-notice.css`,
      'src/shared/update-check.ts',
      'src/main/update-check*.ts',
      'e2e/fixtures/faux-versions.mjs'
    ]
  },
  {
    name: 'about',
    file: 'about.mjs',
    run: 'aboutSuite',
    themes: BOTH,
    sources: [
      `${C}about/AboutWindow.tsx`,
      'src/main/about-window.ts',
      'src/main/secondary-windows.ts',
      'src/main/app-ipc.ts',
      'src/main/build-info.ts',
      'src/main/technical-info.ts',
      'src/main/renderer-windows.ts',
      'src/main/menu.ts'
    ]
  },
  {
    // Pendant le tour (fiche 157) : commande sans sortie, « Compacter », plafond de coût.
    name: 'turn-guards',
    file: 'pendant-tour.mjs',
    run: 'turnGuardsSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : couleur d'alerte du compteur aux jetons du sombre.
    dark: true,
    sources: [
      `${C}thread/StalledNotice.tsx`,
      `${C}thread/CostCapCard.tsx`,
      `${C}thread/ToolCall.tsx`,
      `${C}composer/UsageMeter.tsx`,
      `${C}composer/UsageGuards.tsx`,
      `${C}settings/ConversationSettings.tsx`,
      `${R}turn-controls.ts`,
      `${R}turn-guards.css`,
      `${R}useTurnGuards.ts`,
      'src/shared/cost-cap.ts',
      'src/shared/usage.ts',
      'src/shared/terminal-output.ts',
      'src/main/conversations/cost-cap.ts',
      'src/main/settings-store.ts'
    ]
  },
  {
    // Limite d'étapes de l'agent (fiche 209) : Continuer, rouvrir la session, session neuve.
    name: 'limite-etapes',
    file: 'limite-etapes.mjs',
    run: 'limiteEtapesSuite',
    themes: BOTH,
    sources: [
      `${C}thread/TurnLimitCard.tsx`,
      `${C}thread/TurnSummary.tsx`,
      `${R}turn-controls.ts`,
      `${R}turn-guards.css`,
      `${R}useTurnGuards.ts`,
      'src/shared/turn-limit.ts',
      'src/shared/handover.ts',
      'src/main/agent/turn-limit.ts',
      'src/main/agent/turn-auth.ts',
      'src/main/agent/replay-buffer.ts',
      'src/main/conversations/turn-limit.ts',
      'src/main/conversations/cost-cap.ts'
    ]
  },
  {
    // Pilote de Bobine (fiche 206) : la commande, sur un profil temporaire ; ce qu'elle lit.
    name: 'pilote',
    file: 'pilote.mjs',
    run: 'piloteSuite',
    themes: [null],
    sources: [
      'scripts/pilote/',
      `${C}onboarding/`,
      `${C}thread/ToolCall.tsx`,
      `${C}thread/WorkingIndicator.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}panel/SidePanel.tsx`,
      `${C}panel/SessionTab.tsx`,
      `${C}sidebar/HistoryItem.tsx`,
      'src/main/fresh-start.ts',
      'src/main/onboarding/'
    ]
  },
  // Parcours réels enchaînés (fiche 277) : une « journée » d'usage dans une même instance, avec
  // un redémarrage ; ils touchent l'app presque entière, d'où des dossiers entiers en sources.
  {
    name: 'parcours-matinee',
    file: 'parcours-matinee.mjs',
    run: 'parcoursMatineeSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      ...GIT,
      ...REPLAY,
      ...TOOLS,
      `${C}panel/`,
      `${C}composer/`,
      // Rôle qui écrit, dossier modifié (étape 16, ancienne suite `filles-non-commite`).
      `${R}launch-choice.ts`,
      `${R}useComposerRoles.ts`,
      'src/shared/launch-folder.ts',
      'src/main/roles/invoke.ts',
      'src/main/approvals.ts',
      'src/main/conversations/'
    ]
  },
  {
    name: 'parcours-deleguer',
    file: 'parcours-deleguer.mjs',
    run: 'parcoursDeleguerSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      ...GIT,
      ...REPLAY,
      `${C}settings/ProfileData.tsx`,
      `${C}settings/DataSettings.tsx`,
      'src/main/conversations/',
      'src/main/storage.ts'
    ]
  },
  {
    name: 'parcours-reglages',
    file: 'parcours-reglages.mjs',
    run: 'parcoursReglagesSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      ...SETTINGS,
      ...APPEARANCE,
      `${C}settings/`,
      `${C}composer/`,
      'src/main/memory/',
      'src/main/roles/',
      'src/main/i18n.ts',
      'src/shared/memory*.ts'
    ]
  },
  {
    name: 'parcours-outils',
    file: 'parcours-outils.mjs',
    run: 'parcoursOutilsSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : sortie de commande aux jetons du sombre.
    dark: true,
    sources: [
      ...PARCOURS,
      ...PANEL,
      ...APP_TOOLS,
      `${C}panel/`,
      // `@terminal` (étape 1, ancienne suite `mentions`) et échanges ACP (étape 9, ancienne `acp`).
      `${R}useMentions.ts`,
      'src/shared/context-mentions.ts',
      'src/main/agent/prompt-content.ts',
      `${R}acp-view.ts`,
      `${R}useAcpExchanges.ts`,
      'src/main/agent/acp-exchanges*.ts',
      'src/shared/acp-exchanges.ts',
      'src/main/quick-entry*.ts',
      'src/main/browser/',
      'src/main/terminal/',
      'src/main/conversations/'
    ]
  },
  {
    name: 'parcours-longue',
    file: 'parcours-longue.mjs',
    run: 'parcoursLongueSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      ...PANEL,
      ...REPLAY,
      ...TOOLS,
      `${R}useThreadScroll.ts`,
      // Étape « commandes narrées » (fiche 313).
      'src/mock-agent/scenarios-fil-commandes.mts'
    ]
  },
  {
    name: 'parcours-pannes',
    file: 'parcours-pannes.mjs',
    run: 'parcoursPannesSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      ...REPLAY,
      'src/main/conversations/',
      'src/main/quit-guard.ts',
      'src/main/agent/'
    ]
  },
  {
    name: 'parcours-premier-lancement',
    file: 'parcours-premier-lancement.mjs',
    run: 'parcoursPremierLancementSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      `${C}onboarding/`,
      `${R}onboarding.css`,
      `${C}composer/`,
      'src/shared/onboarding.ts',
      'src/main/onboarding/',
      'src/main/conversations/'
    ]
  },
  {
    // Tour de table (fiche 285) : lancement, menu, ligne du surcoût mesurée à trois largeurs,
    // carte, avis, synthèse et lettres, réplique, décision, cas dégradés, redémarrage. La vie des
    // participants après le tour est la suite `tour-de-table-vie`.
    name: 'tour-de-table',
    file: 'tour-de-table.mjs',
    run: 'roundtableSuite',
    themes: BOTH,
    // Rendu sombre vérifié (ADR-0071) : contraste du surcoût et de la carte aux jetons du sombre.
    dark: true,
    sources: [
      `${C}roundtable/`,
      `${C}thread/Roundtable*.tsx`,
      `${C}sidebar/history-order.ts`,
      `${C}sidebar/conversation-state.ts`,
      `${C}panel/SessionRunning.tsx`,
      `${C}thread/CostCapCard.tsx`,
      'src/main/conversations/cost-cap.ts',
      `${C}thread/Markdown.tsx`,
      `${C}composer/ComposerBar.tsx`,
      `${C}composer/composer-key-down.ts`,
      `${R}roundtable.css`,
      `${R}app-commands.ts`,
      `${R}useComposerDraft.ts`,
      'src/shared/roundtable*.ts',
      'src/shared/work-groups.ts',
      'src/shared/app-commands.ts',
      'src/main/roundtable/',
      'src/main/conversations/children*.ts',
      'src/main/roles/',
      'src/mock-agent/scenarios-tour-de-table.mts'
    ]
  },
  {
    // Tour de table (fiche 285), vie des participants après le tour : arrêt, barre latérale,
    // corbeille, synthèse retenue, deux tours, synthèse qui écrit, synthèse en échec et son coût.
    // Sortie de `tour-de-table` (trop longue sur les machines lentes de GitHub) ; aucun rendu
    // sombre vérifié ici : clair seulement, sauf `--themes both`.
    name: 'tour-de-table-vie',
    file: 'tour-de-table-vie.mjs',
    run: 'lifecycleSuite',
    themes: BOTH,
    sources: [
      `${C}roundtable/`,
      `${C}thread/Roundtable*.tsx`,
      `${C}sidebar/history-order.ts`,
      `${C}sidebar/conversation-state.ts`,
      `${C}panel/SessionRunning.tsx`,
      `${C}thread/CostCapCard.tsx`,
      'src/main/conversations/cost-cap.ts',
      `${R}roundtable.css`,
      'src/shared/roundtable*.ts',
      'src/shared/work-groups.ts',
      'src/main/roundtable/',
      'src/main/conversations/children*.ts',
      'src/main/roles/',
      'src/mock-agent/scenarios-tour-de-table.mts',
      'e2e/suites/tour-de-table.mjs'
    ]
  },
  {
    // Journée « tour de table » (fiches 277, 285) : un tour complet au milieu d'un vrai usage.
    name: 'parcours-tour-de-table',
    file: 'parcours-tour-de-table.mjs',
    run: 'parcoursTourDeTableSuite',
    themes: BOTH,
    sources: [
      ...PARCOURS,
      `${C}roundtable/`,
      `${C}composer/`,
      `${R}roundtable.css`,
      'src/shared/roundtable*.ts',
      'src/main/roundtable/'
    ]
  }
]
