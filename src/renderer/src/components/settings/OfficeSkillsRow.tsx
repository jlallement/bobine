import { Check, CircleCheck, Copy, Info, TriangleAlert } from 'lucide-react'
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import {
  OFFICE_SKILLS_SOURCE,
  officeCommand,
  type OfficeOpenTarget,
  type OfficeSkillsStatus
} from '@shared/office-skills'
import type { Preferences } from '@shared/preferences'
import { onOfficeSkillsReveal } from '../../open-settings'
import { officeSkillsApi, platformFeatures, revealLabelKey } from '../../platform-features'
import { useCopyFeedback } from '../common/useCopyFeedback'
import { SettingsCard, SettingsTitle } from './rows'

/** Repère d'un chemin dans un texte traduit, remplacé par le chemin en `<code>`. */
const MARK = '\u2063'

/** Le texte traduit, le chemin (donnée, jamais traduit) à la place du repère, en `<code>`. */
function withCode(text: string, path: string): ReactNode {
  const [before, after] = text.split(MARK)
  return after === undefined ? (
    text
  ) : (
    <>
      {before}
      <code>{path}</code>
      {after}
    </>
  )
}

/** Noms montrés dans « Outils manquants : … » ; la liste entière en infobulle. */
const SHOWN_NAMES = 4

type Tone = 'info' | 'ok' | 'warn'

const ICONS: Record<Tone, ReactNode> = {
  info: <Info size={12} aria-hidden />,
  ok: <CircleCheck size={12} aria-hidden />,
  warn: <TriangleAlert size={12} aria-hidden />
}

interface Action {
  label: string
  onClick: () => void
  testId: string
  expanded?: boolean
}

/**
 * Une ligne d'état (gabarit de la fiche 293) : icône et texte, puis les actions en liens séparées
 * par « · ». Le premier « · » colle au texte ; les liens restent ensemble.
 */
function StateLine({
  tone,
  children,
  actions = [],
  title,
  testId
}: {
  tone: Tone
  children: ReactNode
  actions?: Action[]
  title?: string
  testId: string
}) {
  return (
    <div className={`office-state ${tone}`} title={title} data-testid={testId}>
      <span className="office-state-text">
        {ICONS[tone]}
        {children}
      </span>
      {actions.length > 0 && (
        <>
          <span className="office-state-sep">&nbsp;·</span>{' '}
          <span className="office-state-actions">
            {actions.map((action, i) => (
              <Fragment key={action.testId}>
                {i > 0 && <span className="office-state-sep">·</span>}
                <button
                  type="button"
                  className="office-link"
                  onClick={action.onClick}
                  aria-expanded={action.expanded}
                  data-testid={action.testId}
                >
                  {action.label}
                </button>
              </Fragment>
            ))}
          </span>
        </>
      )}
    </div>
  )
}

/** « Pourquoi ? » d'une ligne facultative : l'explication s'ouvre dessous. */
function OptionalLine({ text, why, testId }: { text: string; why: string; testId: string }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <>
      <StateLine
        tone="info"
        testId={testId}
        actions={[
          {
            label: t('settings.conversation.officeSkills.why'),
            onClick: () => setOpen((o) => !o),
            testId: `${testId}-why`,
            expanded: open
          }
        ]}
      >
        {text}
      </StateLine>
      {open && (
        <p className="office-why" data-testid={`${testId}-text`}>
          {why}
        </p>
      )}
    </>
  )
}

/** Date des skills livrés, dans la langue de l'interface (« 16 novembre 2026 »). */
const skillsDate = (language: string): string =>
  new Date(`${OFFICE_SKILLS_SOURCE.date}T12:00:00Z`).toLocaleDateString(language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })

/** Lignes d'état des skills activés, selon la vérification. */
function EnabledLines({
  status,
  copied,
  onCheck,
  onOpen
}: {
  status: OfficeSkillsStatus
  copied: boolean | undefined
  onCheck: () => void
  onOpen: (target: OfficeOpenTarget) => void
}) {
  const { t, i18n } = useTranslation()
  const check: Action = {
    label: t('settings.conversation.officeSkills.check'),
    onClick: onCheck,
    testId: 'office-skills-check'
  }
  const tools = status.tools
  if (!tools) return null
  const sameName = status.sameName && (
    <StateLine tone="warn" testId="office-skills-same-name">
      {withCode(
        t('settings.conversation.officeSkills.sameName', {
          name: status.sameName.name,
          place: MARK
        }),
        status.sameName.place
      )}
    </StateLine>
  )
  if (tools.state === 'noPython') {
    return (
      <>
        <StateLine
          tone="warn"
          testId="office-skills-no-python"
          actions={[
            {
              label: t('settings.conversation.officeSkills.pythonOrg'),
              onClick: () => onOpen('python'),
              testId: 'office-skills-python-org'
            },
            check
          ]}
        >
          {t('settings.conversation.officeSkills.noPython')}
        </StateLine>
        {sameName}
      </>
    )
  }
  if (tools.state === 'missing') {
    const names = tools.missing.slice(0, SHOWN_NAMES).join(', ')
    const more = tools.missing.length > SHOWN_NAMES ? '…' : ''
    return (
      <>
        {copied ? (
          <StateLine tone="ok" testId="office-skills-copied" actions={[check]}>
            {t('settings.conversation.officeSkills.copied')}
          </StateLine>
        ) : (
          <StateLine
            tone="warn"
            testId="office-skills-missing"
            title={tools.missing.join(', ')}
            actions={[check]}
          >
            {t('settings.conversation.officeSkills.missing', { names: names + more })}
          </StateLine>
        )}
        {sameName}
      </>
    )
  }
  return (
    <>
      <StateLine
        tone="ok"
        testId="office-skills-ready"
        title={t('settings.conversation.officeSkills.readyTitle', {
          date: skillsDate(i18n.language),
          commit: OFFICE_SKILLS_SOURCE.commit.slice(0, 7),
          path: status.toolsDir
        })}
        actions={[
          {
            label: t('settings.conversation.officeSkills.licenses'),
            onClick: () => onOpen('licenses'),
            testId: 'office-skills-licenses'
          },
          check
        ]}
      >
        {t('settings.conversation.officeSkills.ready', { version: tools.pythonVersion })}
      </StateLine>
      {!status.node && (
        <OptionalLine
          text={t('settings.conversation.officeSkills.noNode')}
          why={t('settings.conversation.officeSkills.whyNode')}
          testId="office-skills-no-node"
        />
      )}
      {!status.libreOffice && (
        <OptionalLine
          text={t('settings.conversation.officeSkills.noLibreOffice')}
          why={t('settings.conversation.officeSkills.whyLibreOffice')}
          testId="office-skills-no-libreoffice"
        />
      )}
      {sameName}
    </>
  )
}

/**
 * Commande à coller, en entier, sans ligatures, et son bouton « Copier » : il devient une coche
 * « Copié » comme les autres (fiche 306, `useCopyFeedback` ; fiche 307).
 */
function CommandBlock({ command, onCopied }: { command: string; onCopied: (ok: boolean) => void }) {
  const { t } = useTranslation()
  const { state, copy } = useCopyFeedback()
  return (
    <div className="office-command">
      <pre
        tabIndex={0}
        aria-label={t('settings.conversation.officeSkills.commandLabel')}
        data-testid="office-skills-command"
      >
        {command}
      </pre>
      <button
        type="button"
        className="btn small office-command-copy"
        onClick={() => void copy(command).then(onCopied)}
        data-testid="office-skills-copy"
      >
        {state === 'done' ? (
          <Check size={13} aria-hidden className="copy-check" />
        ) : (
          <Copy size={13} aria-hidden />
        )}
        {state === 'done'
          ? t('copy.done')
          : state === 'failed'
            ? t('copy.failed')
            : t('settings.conversation.officeSkills.copy')}
      </button>
      {/* Ce que la commande utilisera, dit sans détour (revue de la fiche 296). */}
      <p className="office-why office-command-note" data-testid="office-skills-python-note">
        {t('settings.conversation.officeSkills.pythonNote')}
      </p>
    </div>
  )
}

/** Ce que la région annoncée dit après « Vérifier » ou l'interrupteur (pas à l'ouverture). */
function announcement(status: OfficeSkillsStatus): string {
  const tools = status.tools
  if (!status.enabled || !tools) return ''
  if (tools.state === 'noPython') return i18next.t('settings.conversation.officeSkills.noPython')
  if (tools.state === 'missing') {
    return i18next.t('settings.conversation.officeSkills.missing', {
      names: tools.missing.join(', ')
    })
  }
  return i18next.t('settings.conversation.officeSkills.ready', { version: tools.pythonVersion })
}

/**
 * Réglages › Conversations › Discussion (fiche 296) : la ligne « Skills Office », un interrupteur,
 * l'aide, puis une ligne d'état à la fois (et ses lignes facultatives). Bobine vérifie les outils,
 * elle ne les installe pas : s'il en manque, la commande constante s'affiche avec « Copier ».
 * Vérification : à l'ouverture de la page (skills activés), au changement de l'interrupteur, sur
 * « Vérifier ». Le résultat d'un geste est annoncé une fois (une seule région `status`).
 */
export function OfficeSkillsCard({
  preferences,
  onPreferences
}: {
  preferences: Pick<Preferences, 'officeSkills'>
  onPreferences: (change: Partial<Preferences>) => void
}) {
  const { t } = useTranslation()
  const supported = platformFeatures().officeSkills
  const enabled = preferences.officeSkills
  const [status, setStatus] = useState<OfficeSkillsStatus | undefined>()
  // `true` : commande copiée ; `false` : copie refusée par le système.
  const [copied, setCopied] = useState<boolean | undefined>()
  const [announced, setAnnounced] = useState('')
  const gesture = useRef(false)
  const row = useRef<HTMLDivElement>(null)

  // Numéro de la dernière vérification demandée : une réponse plus ancienne, arrivée tard (Python
  // lent, délai de 10 s), est ignorée (chasse 1.3).
  const asked = useRef(0)

  const refresh = useCallback(() => {
    if (!supported) return
    const api = officeSkillsApi()
    if (!api) return
    const ask = ++asked.current
    void api.status().then(
      (next) => {
        if (ask !== asked.current) return
        setStatus(next)
        setCopied(undefined)
        if (gesture.current) setAnnounced(announcement(next))
        gesture.current = false
      },
      () => ask === asked.current && setStatus(undefined)
    )
  }, [supported])

  // Relue quand le réglage (confirmé par le main) change, et à l'ouverture de la page.
  useEffect(refresh, [refresh, enabled])

  useEffect(
    () =>
      onOfficeSkillsReveal(() => {
        const target = row.current
        if (!target) return
        target.scrollIntoView({ block: 'center' })
        target.classList.remove('settings-flash')
        void target.offsetWidth
        target.classList.add('settings-flash')
      }),
    []
  )

  const check = () => {
    gesture.current = true
    setAnnounced('')
    refresh()
  }
  const open = (target: OfficeOpenTarget) => void officeSkillsApi()?.open(target)
  const command = status?.tools?.state === 'missing' ? officeCommand(status.node) : undefined
  const onCopied = (ok: boolean) => {
    setCopied(ok)
    setAnnounced(
      ok
        ? t('settings.conversation.officeSkills.copied')
        : t('settings.conversation.officeSkills.copyFailed')
    )
  }
  const shown = status && status.enabled === enabled ? status : undefined

  return (
    <>
      <SettingsTitle>{t('settings.conversation.discussion')}</SettingsTitle>
      <SettingsCard testId="office-skills">
        <div className="settings-row office-row" ref={row} data-setting="office-skills">
          <div className="settings-row-text">
            <div className="settings-row-label">
              {t('settings.conversation.officeSkills.label')}
            </div>
            <div className="settings-row-hint">{t('settings.conversation.officeSkills.hint')}</div>
            {!supported ? (
              <StateLine tone="info" testId="office-skills-unsupported">
                {t('settings.conversation.officeSkills.unsupported')}
              </StateLine>
            ) : !enabled ? (
              shown?.toolsDirExists ? (
                <StateLine
                  tone="info"
                  testId="office-skills-turned-off"
                  actions={[
                    {
                      label: t(revealLabelKey(platformFeatures())),
                      onClick: () => open('tools'),
                      testId: 'office-skills-reveal'
                    }
                  ]}
                >
                  {withCode(
                    t('settings.conversation.officeSkills.turnedOff', { path: MARK }),
                    shown.toolsDir
                  )}
                </StateLine>
              ) : (
                <StateLine tone="info" testId="office-skills-off">
                  {t('settings.conversation.officeSkills.off')}
                </StateLine>
              )
            ) : (
              shown && <EnabledLines status={shown} copied={copied} onCheck={check} onOpen={open} />
            )}
            {supported && enabled && command && (
              <CommandBlock command={command} onCopied={onCopied} />
            )}
            {/* Une seule région annoncée, remplie après un geste (jamais à l'ouverture). */}
            <span className="sr-only" role="status" aria-live="polite">
              {announced}
            </span>
          </div>
          {supported && (
            <label className="switch office-switch">
              <input
                type="checkbox"
                role="switch"
                checked={enabled}
                onChange={(e) => {
                  gesture.current = true
                  setAnnounced('')
                  onPreferences({ officeSkills: e.target.checked })
                }}
                aria-label={t('settings.conversation.officeSkills.turnOn')}
                data-testid="office-skills-switch"
              />
              <span />
            </label>
          )}
        </div>
      </SettingsCard>
    </>
  )
}
