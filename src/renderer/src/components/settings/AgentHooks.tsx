import {
  AlertTriangle,
  Building2,
  FolderOpen,
  RotateCw,
  UserRound,
  type LucideIcon
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { ProfileSummary } from '@shared/agent'
import type {
  AgentHookScope,
  AgentHookSource,
  AgentHooksRead,
  AgentHookView
} from '@shared/agent-hooks'
import { SettingsCard, SettingsTitle } from './rows'
import '../../agent-hooks.css'

/** Portées dans l'ordre où l'agent lance les hooks : imposés, puis globaux, puis du dossier. */
const SCOPES: { scope: AgentHookScope; icon: LucideIcon }[] = [
  { scope: 'enforced', icon: Building2 },
  { scope: 'global', icon: UserRound },
  { scope: 'folder', icon: FolderOpen }
]

/**
 * Événements documentés par IBM (« Lifecycle hooks », journal 2.1.0 pour `SessionEnd`) : une phrase
 * dans la langue de l'app, l'identifiant ensuite. Un événement inconnu est montré tel quel.
 */
const EVENT_LABELS: Record<string, (t: TFunction) => string> = {
  SessionStart: (t) => t('agentHooks.event.SessionStart'),
  UserPromptSubmit: (t) => t('agentHooks.event.UserPromptSubmit'),
  PreToolUse: (t) => t('agentHooks.event.PreToolUse'),
  PostToolUse: (t) => t('agentHooks.event.PostToolUse'),
  PreCompact: (t) => t('agentHooks.event.PreCompact'),
  PostCompact: (t) => t('agentHooks.event.PostCompact'),
  Stop: (t) => t('agentHooks.event.Stop'),
  SessionEnd: (t) => t('agentHooks.event.SessionEnd')
}

/**
 * Hooks actifs de l'agent (fiche 354), en lecture seule, sur sa page de Réglages › Agents : une
 * liste neutre lue par le main (adaptateur du profil). Chaque portée est dite par un titre et une
 * icône de forme distincte, jamais par la couleur seule ; un fichier illisible ou mal formé est dit
 * en toutes lettres.
 */
export function AgentHooks({ profile }: { profile: ProfileSummary }) {
  const { t } = useTranslation()
  const [read, setRead] = useState<AgentHooksRead | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [readAt, setReadAt] = useState<Date | null>(null)
  const load = useCallback(
    () =>
      window.api.agentHooks
        .get(profile.id)
        .then((next) => {
          setError(null)
          setRead(next)
          setReadAt(new Date())
        })
        .catch((e: Error) => {
          // Une liste d'une lecture précédente pourrait être périmée : plus montrée.
          setRead(null)
          setError(t('agentHooks.failed', { message: e.message }))
        }),
    [profile.id, t]
  )
  const reload = () => {
    setLoading(true)
    void load().finally(() => setLoading(false))
  }
  useEffect(() => {
    void load()
  }, [load])
  if (read && !read.ok) return null
  const hooks = read?.hooks ?? []
  const editCommand = profile.hooks?.editCommand
  return (
    <>
      <SettingsTitle>{t('agentHooks.title')}</SettingsTitle>
      <p className="settings-row-hint settings-before-card">
        {t('agentHooks.intro', { agent: profile.label })}
      </p>
      <SettingsCard testId="agent-hooks">
        {error && (
          <div className="settings-note error" role="alert">
            {error}
          </div>
        )}
        {read && hooks.length === 0 && (
          <p className="agent-hooks-empty" data-testid="agent-hooks-empty">
            {t('agentHooks.none')}
          </p>
        )}
        {read && (
          <div
            className="agent-hooks-groups"
            {...(hooks.length > 0 ? { 'data-testid': 'agent-hooks-list' } : {})}
          >
            {SCOPES.map(({ scope, icon }) => (
              <ScopeGroup
                key={scope}
                scope={scope}
                icon={icon}
                source={read.sources.find((s) => s.scope === scope)}
                hooks={hooks.filter((h) => h.scope === scope)}
              />
            ))}
          </div>
        )}
        <div className="agent-hooks-foot">
          <span className="agent-hooks-foot-text">
            {t('agentHooks.readOnly')}{' '}
            {editCommand ? (
              <Trans
                t={t}
                i18nKey="agentHooks.editWith"
                values={{ command: editCommand, agent: profile.label }}
                components={{ code: <code className="agent-hooks-code" /> }}
              />
            ) : (
              t('agentHooks.editFiles', { agent: profile.label })
            )}
            <span className="agent-hooks-status" role="status" data-testid="agent-hooks-status">
              {readAt && !loading
                ? ` ${t('agentHooks.reloaded', { time: readAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}`
                : ''}
            </span>
          </span>
          <button
            type="button"
            className="btn small"
            onClick={reload}
            disabled={loading}
            aria-busy={loading}
            data-testid="agent-hooks-reload"
          >
            <RotateCw size={13} aria-hidden className={loading ? 'agent-hooks-spin' : undefined} />{' '}
            {loading ? t('agentHooks.reloading') : t('agentHooks.reload')}
          </button>
        </div>
      </SettingsCard>
    </>
  )
}

function ScopeGroup({
  scope,
  icon: Icon,
  source,
  hooks
}: {
  scope: AgentHookScope
  icon: LucideIcon
  source: AgentHookSource | undefined
  hooks: AgentHookView[]
}) {
  const { t } = useTranslation()
  const state = source?.state ?? 'absent'
  const problem = state === 'unreadable' || state === 'invalid'
  // Le nombre n'a de sens que pour une source lue : un fichier ignoré n'a pas « 0 hook ».
  const count =
    state === 'read' && hooks.length > 0
      ? t('agentHooks.count', { count: hooks.length })
      : problem
        ? t('agentHooks.ignored')
        : null
  return (
    <section className="agent-hooks-group" aria-labelledby={`agent-hooks-${scope}`}>
      <div className="agent-hooks-scope-row">
        <Icon size={14} aria-hidden />
        <h4 className="agent-hooks-scope" id={`agent-hooks-${scope}`}>
          {t(`agentHooks.scope.${scope}`)}
        </h4>
        {count && <span className="agent-hooks-count">{count}</span>}
      </div>
      <p
        className="agent-hooks-source"
        data-testid="agent-hooks-source"
        data-scope={scope}
        data-state={state}
      >
        {problem && <AlertTriangle size={13} aria-hidden className="agent-hooks-warn" />}
        <span>{stateText(t, scope, state)}</span>
        {source?.where && state !== 'no-folder' && (
          <code className="agent-hooks-where" title={source.path ?? source.where}>
            {source.where}
          </code>
        )}
      </p>
      {hooks.length > 0 && (
        <ul className="agent-hooks-rows">
          {hooks.map((hook, i) => (
            <HookRow key={`${hook.event}-${i}`} hook={hook} />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Ce que dit la source d'une portée : d'où les hooks sont lus, ou pourquoi ils ne le sont pas. */
function stateText(t: TFunction, scope: AgentHookScope, state: AgentHookSource['state']): string {
  if (scope === 'enforced') {
    if (state === 'read') return t('agentHooks.state.enforcedRead')
    if (state === 'unreadable') return t('agentHooks.state.enforcedUnreadable')
    if (state === 'invalid') return t('agentHooks.state.enforcedInvalid')
    return t('agentHooks.state.enforcedAbsent')
  }
  if (state === 'unreadable') return t('agentHooks.state.unreadable')
  if (state === 'invalid') return t('agentHooks.state.invalid')
  if (scope === 'global') {
    return state === 'read' ? t('agentHooks.state.globalRead') : t('agentHooks.state.globalAbsent')
  }
  if (state === 'no-folder') return t('agentHooks.state.folderNone')
  return state === 'read' ? t('agentHooks.state.folderRead') : t('agentHooks.state.folderAbsent')
}

/** Séparateur visuel entre les éléments de l'en-tête d'un hook, tu par les lecteurs d'écran. */
function Dot() {
  return (
    <span className="agent-hook-dot" aria-hidden>
      ·
    </span>
  )
}

function HookRow({ hook }: { hook: AgentHookView }) {
  const { t } = useTranslation()
  const label = EVENT_LABELS[hook.event]?.(t)
  const parts: ReactNode[] = [
    <span key="kind" className="agent-hook-kind">
      {t(`agentHooks.kind.${hook.kind}`)}
    </span>
  ]
  if (hook.matcher) {
    parts.push(
      <span key="matcher" className="agent-hook-meta">
        {t('agentHooks.matcher')}
        <code>{hook.matcher}</code>
      </span>
    )
  }
  if (hook.timeoutSec !== undefined) {
    parts.push(
      <span key="timeout" className="agent-hook-meta">
        {t('agentHooks.timeout', { seconds: hook.timeoutSec })}
      </span>
    )
  }
  return (
    <li
      className="agent-hook"
      data-testid="agent-hook"
      data-scope={hook.scope}
      data-event={hook.event}
    >
      <div className="agent-hook-head">
        <span className="agent-hook-event">{label ?? <code>{hook.event}</code>}</span>
        {label && (
          <>
            <Dot />
            <code className="agent-hook-id">{hook.event}</code>
          </>
        )}
      </div>
      <div className="agent-hook-meta-row">
        {parts.map((part, i) => (
          <span key={i} className="agent-hook-part">
            {i > 0 && <Dot />}
            {part}
          </span>
        ))}
      </div>
      <code className="agent-hook-target">{hook.target}</code>
    </li>
  )
}
