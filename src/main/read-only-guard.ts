/**
 * Profil en lecture seule (fiche 196) : tout canal IPC est refusé par défaut, sauf ceux de
 * `READ_ONLY_SAFE`, qui ne changent pas le profil (lecture, fenêtres, aide, dossier de travail,
 * navigateur, simulateurs, terminal). Un canal ajouté demain est donc refusé tant que personne ne
 * l'a déclaré sûr : jamais accepté puis perdu en silence.
 *
 * Chaque canal de `IPC_CHANNELS` est dans l'une des deux listes ; un essai le vérifie
 * (`read-only-guard.test.ts`) et échoue pour un canal non classé.
 */
import { readOnlyError } from './read-only-error'
import { ROUNDTABLE_CHANNELS, ROUNDTABLE_READ_ONLY_SAFE } from '@shared/roundtable-ipc'
import type { IpcChannel, IpcHandlers } from '@shared/ipc'
import { DEVICE_BOOT_CHANNELS } from '@shared/device-boot-ipc'
import type { ConversationManager } from './conversations/manager'

/** Permis en lecture seule : rien n'y change le profil. */
export const READ_ONLY_SAFE = [
  'app:getInfo',
  'app:alerts',
  'app:dismissAlert',
  'app:showCrashReport',
  'app:fonts',
  'app:presentation',
  'app:animatedImagesPaused',
  'app:setPresentation',
  'app:setSpace',
  // Menu ☰ (fiche 145) : ses entrées passent ensuite par leurs propres canaux, gardés.
  'app:menu',
  'app:menuInvoke',
  'about:technicalInfo',
  'about:close',
  'about:showChangelog',
  'help:open',
  'help:target',
  'help:showChangelog',
  'app:reportError',
  'app:showLog',
  'app:relaunch',
  'app:installOffer',
  'app:install',
  'app:resetPlan',
  'app:openTemporaryProfile',
  'app:takeLaunch',
  'app:commandStatus',
  // Avis de nouvelle version (fiche 274) : en lecture seule, le main n'écrit rien (état en mémoire).
  'app:updateView',
  'app:updateCheck',
  'app:updateDismiss',
  'app:updateOpen',
  'app:installCommand',
  'app:uninstallCommand',
  'app:backupHistory',
  'usage:stats',
  'usage:heatmap',
  'usage:export',
  'usage:spends',
  'usage:hasAny',
  'usage:quotas',
  'usage:refreshQuota',
  'profile:status',
  'profile:dismiss',
  'profile:reveal',
  'profile:openReleases',
  'trash:list',
  'schedule:list',
  'mcp:list',
  'approvalRules:get',
  'approvalRules:open',
  'mcp:test',
  'mcp:appTools',
  // Connexion par l'agent (fiche 293) : lire l'état, rouvrir la page, annuler ne changent rien.
  'mcp:authStates',
  'mcp:reopenPage',
  'mcp:cancelConnect',
  // Ouvre une page publique du préréglage dans le navigateur (fiche 293) : rien d'écrit.
  'mcp:openPresetList',
  'providers:list',
  'providers:test',
  'providers:diagnose',
  'settings:network',
  'settings:get',
  'settings:reloadShellEnv',
  'diagnostics:system',
  'diagnostics:agent',
  'log:status',
  'log:open',
  'log:reveal',
  'acp:watch',
  'acp:unwatch',
  'quick:info',
  'quick:hide',
  'quick:show',
  'quick:resize',
  'capture:screen',
  'capture:openSettings',
  'sound:preview',
  'conversations:get',
  'conversations:search',
  'conversation:view',
  'conversation:select',
  'conversation:open',
  'conversation:release',
  'conversation:childLaunches',
  'conversation:childCapacity',
  'conversation:childFolder',
  'conversation:family',
  'conversation:worktreeStatus',
  'conversation:branchPreview',
  'conversation:handoverTargets',
  'conversation:subagentWork',
  'conversation:rules',
  'conversation:appTools',
  'conversation:export',
  'agent:listSessions',
  'agent:unqueue',
  'agent:cancel',
  'agent:restart',
  'agent:authenticate',
  'agent:retrySession',
  'tips:state',
  'commands:project',
  'attention:get',
  'attention:details',
  'notifications:status',
  'notifications:openSettings',
  'changes:git',
  'changes:pushState',
  'changes:gitFile',
  'changes:commitCheck',
  'changes:open',
  'changes:reveal',
  'git:status',
  // Documents d'une discussion (fiche 224) : lus, ouverts, montrés, copiés hors du profil.
  'documents:list',
  'documents:open',
  'documents:reveal',
  'documents:saveCopy',
  'documents:preview',
  'worktree:info',
  'worktree:mainDirty',
  // Lit les cochés pour leurs marqueurs (fiche 312) : rien ne change.
  'worktree:commitCheckMain',
  'worktree:orphans',
  'pr:status',
  'pr:refresh',
  'children:mergePlan',
  'aside:close',
  'aside:view',
  'commit:draftStop',
  'onboarding:state',
  'onboarding:cancel',
  'onboarding:hints',
  'files:openLink',
  'files:existing',
  'files:readMarkdown',
  // Vue des fichiers (fiche 271) : lecture seule, ouvrir ailleurs, Finder.
  'files:roots',
  'files:list',
  'files:listMany',
  'files:read',
  'files:search',
  'files:reveal',
  'files:open',
  'editors:list',
  'editors:open',
  'editors:openText',
  'images:startDrag',
  'workspace:openTerminal',
  'workspace:choose',
  'workspace:searchFiles',
  'workspace:pickFiles',
  'workspace:excludedPaths',
  'browser:show',
  'browser:hide',
  'browser:navigate',
  'browser:capture',
  'browser:go',
  'browser:getState',
  'browser:selectTab',
  'browser:closeTab',
  'browser:showDownload',
  'browser:zoom',
  'browser:clearEmulation',
  // Réglage de taille et de thème (fiche 295) : en mémoire seulement, rien d'écrit.
  'browser:setDevice',
  'browser:freeze',
  'browser:pagePins',
  // Avertissement de certificat (fiche 269) : comme une navigation ; une exception « retenue »
  // n'est pas écrite en lecture seule (`writeFileAtomic`), elle vaut pour la session.
  'browser:allowCertificate',
  'browser:leaveCertificate',
  'browser:openCertificateSite',
  // Révoquer un certificat accepté (fiche 269) : toujours possible ; en lecture seule, rien n'est
  // écrit (`writeFileAtomic`), l'exception de la session s'en va.
  'settings:forgetCertificate',
  'preview:list',
  'preview:stop',
  'preview:logs',
  'simulator:getState',
  'simulator:screenshot',
  'simulator:tap',
  'simulator:swipe',
  'simulator:button',
  'simulator:startStream',
  'simulator:stopStream',
  'android:getState',
  'android:screenshot',
  'android:tap',
  'android:swipe',
  'android:key',
  'android:startStream',
  'android:stopStream',
  // Démarrer, arrêter, choisir un appareil, ouvrir Xcode ou Android Studio (fiche 324) : rien
  // n'est écrit dans le profil.
  ...DEVICE_BOOT_CHANNELS,
  'terminal:list',
  'terminal:create',
  'terminal:write',
  'terminal:resize',
  'terminal:close',
  'terminal:stop',
  'terminal:snapshot',
  'memory:projects',
  'memory:list',
  'memory:export',
  'memory:reveal',
  'roles:list',
  'roles:workState',
  'roles:read',
  'roles:suggestName',
  'roles:exportPreview',
  'roles:exportStatus',
  'roles:exportOrphans',
  // Skills Office (fiche 296) : vérifier les outils, montrer un dossier, ouvrir une page ; rien
  // n'est écrit dans le profil (l'interrupteur est une préférence, refusée par son propre canal).
  'officeSkills:status',
  'officeSkills:open',
  // Tour de table (fiche 285) : seuls les canaux déclarés sûrs par le contrat.
  ...ROUNDTABLE_READ_ONLY_SAFE
] as const satisfies readonly IpcChannel[]

/**
 * Changent le profil (conversations, réglages, autorisations, tâches, consommation, agents,
 * corbeille, sauvegarde) ou font travailler un agent : refusés en lecture seule. Liste tenue pour
 * l'essai qui classe chaque canal ; le refus vient de l'absence dans `READ_ONLY_SAFE`.
 */
export const PROFILE_CHANGING = [
  'app:dismissInstall',
  'app:reset',
  'usage:reset',
  'trash:restore',
  'trash:erase',
  'backup:choose',
  'backup:restore',
  'schedule:save',
  'schedule:setPaused',
  'schedule:runNow',
  'schedule:remove',
  'mcp:save',
  // Fichier de l'agent, comme les serveurs MCP : refusé aussi en lecture seule (fiche 215).
  'approvalRules:change',
  'mcp:remove',
  'mcp:setEnabled',
  'mcp:setAppToolFamily',
  // Écrivent le fichier ou la connexion de l'agent, comme `mcp:save` (fiche 293).
  'mcp:addPreset',
  'mcp:connect',
  'mcp:disconnect',
  'providers:save',
  'providers:remove',
  'providers:setEnabled',
  'providers:setOnly',
  'providers:setKey',
  'providers:removeKey',
  'settings:setNetwork',
  'settings:setNotifications',
  'settings:setPreferences',
  'settings:forgetWorkspace',
  'settings:forgetTool',
  'settings:forgetSite',
  'settings:forgetCommand',
  'settings:forgetWorktreeSetup',
  'settings:setCommands',
  'settings:setApiKey',
  'settings:removeApiKey',
  'settings:saveCustomAgent',
  'settings:removeCustomAgent',
  'settings:setNewConversation',
  'log:setLevel',
  'quick:send',
  'conversation:create',
  'conversation:rename',
  'conversation:delete',
  'conversation:pin',
  'conversation:archive',
  'conversation:addFolder',
  'conversation:removeFolder',
  'conversation:setCostCap',
  'conversation:recordSent',
  'conversation:answerCostCap',
  'conversation:answerTurnLimit',
  'conversation:createWorktree',
  'conversation:startChild',
  'conversation:commitForChildren',
  'conversation:startReview',
  'conversation:approveWorktreeSetup',
  'conversation:skipWorktreeSetup',
  'conversation:stopWorktreeSetup',
  'conversation:branch',
  'conversation:continueWith',
  'conversation:resumeSession',
  'agent:prompt',
  'agent:sendNow',
  'agent:retryTurn',
  'agent:respondPermission',
  'agent:respondElicitation',
  'agent:useApiKey',
  'agent:runStep',
  'agent:trustForSession',
  'agent:setControl',
  'agent:configure',
  'tips:record',
  'tips:reset',
  'tips:noteMessage',
  'pr:fixChecks',
  'pr:options',
  'pr:mergeNow',
  'worktree:commit',
  'worktree:undoCommit',
  'worktree:merge',
  'worktree:mergeContinue',
  'worktree:mergeAbort',
  'worktree:pickSide',
  'worktree:resolveWithAgent',
  'worktree:pullRequest',
  'worktree:cleanup',
  'worktree:removeOrphan',
  'worktree:aside',
  'changes:commit',
  'changes:undoCommit',
  'changes:push',
  'changes:publish',
  'changes:revert',
  'children:merge',
  'children:mergeStop',
  'aside:ask',
  'commit:draft',
  'onboarding:check',
  'onboarding:finish',
  'onboarding:runStep',
  'onboarding:trialFolder',
  'browser:clearData',
  'browser:noteShot',
  'browser:annotate',
  'memory:decide',
  'memory:save',
  'memory:remove',
  'memory:clear',
  'memory:approve',
  'memory:move',
  'memory:attach',
  'roles:save',
  'roles:setEnabled',
  'roles:remove',
  'roles:startChildren',
  'roles:reply',
  // Écrit dans les fichiers d'un agent ET dans le registre du profil : jamais l'un sans l'autre.
  'roles:export',
  'roles:exportRemove',
  // Copiés dans le dossier de la discussion, dans le profil (fiche 224).
  'documents:add',
  'documents:pick',
  'discussion:continueInProject',
  // Tour de table (fiche 285) : lance ou mène des agents.
  ...ROUNDTABLE_CHANNELS.filter((c) => !ROUNDTABLE_READ_ONLY_SAFE.includes(c))
] as const satisfies readonly IpcChannel[]

const SAFE: ReadonlySet<string> = new Set(READ_ONLY_SAFE)

/**
 * Canaux qui changent le profil sauf pour certains arguments, alors permis en lecture seule.
 * Fiche 316 (revue B) : `worktree:aside` « Ouvrir le dossier » ne fait que montrer le dossier ;
 * « Remettre à sa place » renomme, refusé.
 */
const SAFE_WHEN: Readonly<Record<string, (args: readonly unknown[]) => boolean>> = {
  'worktree:aside': (args) => args[1] === 'reveal'
}

/**
 * Défense en profondeur (fiche 196) : en lecture seule, le gestionnaire refuse tout envoi, d'où
 * qu'il vienne (correction automatique d'une PR, tâche, outil d'un agent, renvoi d'un message
 * retenu). `prompt` lui-même est enveloppé : aucune garde (`promptGate`), dans aucun ordre de
 * démarrage, ne passe avant ce refus.
 */
export function guardPrompts(
  manager: { prompt: ConversationManager['prompt'] },
  readOnly: () => boolean
): void {
  const prompt = manager.prompt.bind(manager)
  manager.prompt = (...args) => (readOnly() ? Promise.reject(readOnlyError()) : prompt(...args))
}

/** En lecture seule, tout canal hors de `READ_ONLY_SAFE` est refusé. */
export function guardReadOnly(handlers: IpcHandlers, readOnly: () => boolean): IpcHandlers {
  const guarded = { ...handlers } as Record<string, (...args: unknown[]) => unknown>
  for (const [channel, handler] of Object.entries(handlers) as [
    string,
    (...a: unknown[]) => unknown
  ][]) {
    if (SAFE.has(channel)) continue
    const safeWhen = SAFE_WHEN[channel]
    guarded[channel] = (...args: unknown[]) => {
      if (readOnly() && !safeWhen?.(args)) throw readOnlyError()
      return handler(...args)
    }
  }
  return guarded as unknown as IpcHandlers
}
