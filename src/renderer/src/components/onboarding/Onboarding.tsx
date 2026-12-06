import { ArrowRight, Cpu, Folder, FolderOpen, Sparkles, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import i18next from 'i18next'
import { useTranslation } from 'react-i18next'
import type {
  AgentConfigureRequest,
  ControlValue,
  ProfileSummary,
  SessionControl
} from '@shared/agent'
import { PROBE_PROMPT, REPLY_TIMEOUT_SECONDS, type AgentReadiness } from '@shared/onboarding'
import { numberFormat } from '@shared/i18n/format'
import { ipcErrorText } from '../../ipc-errors'
import { CodeText } from '../common/CodeText'
import { SpoolMark } from '../common/SpoolMark'
import { BlockerPanel } from '../composer/BlockerPanel'
import { ModelPickButton } from '../common/ModelMenu'
import { ActionLine, Alert, ReadinessError, Stepper, Waiting } from './OnboardingParts'
import type { OnboardingController, OnboardingStep } from './useOnboarding'

interface Props {
  onboarding: OnboardingController
  /** Reconfigure la conversation de l'accueil (agent, dossier) ; erreurs déjà signalées. */
  configure: (request: AgentConfigureRequest) => Promise<unknown> | undefined
  /** Dossier de la conversation de l'accueil (vide tant qu'aucun n'est choisi). */
  workspace: string
  /** Panneau de droite sur le terminal de la conversation. */
  onShowTerminal: () => void
  /**
   * Modèle de la conversation de l'accueil (fiche 314) : choisi depuis l'essai quand celui de
   * l'agent est absent de sa liste ou refusé ; l'essai repart avec lui.
   */
  modelControl?: SessionControl | undefined
  onSetControl?: (id: string, value: ControlValue) => Promise<unknown> | undefined
}

/**
 * Accueil du premier lancement (fiche 188, verdict UX du 2026-11-07) : Agent → Connexion →
 * Dossier → Essai, dans la zone principale. Rien de propre à un agent : agents, connexions et
 * conseils viennent des profils, la carte de connexion est celle des conversations (fiche 022).
 */
export function Onboarding(props: Props) {
  const { t } = useTranslation()
  const { onboarding } = props
  const available = onboarding.agents.filter((a) => a.available)
  const [step, setStep] = useState<OnboardingStep>('agent')
  const [profileId, setProfileId] = useState(available[0]?.id ?? '')
  // Modèle annoncé à la vérification, montré avant l'essai.
  const [model, setModel] = useState<string | undefined>()
  const agent = onboarding.agents.find((a) => a.id === profileId)
  const label = agent?.label ?? ''
  const { check } = onboarding

  // Échap annule une vérification ou un essai en cours ; ne passe jamais une étape.
  useEffect(() => {
    if (check.status !== 'running') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onboarding.cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [check.status, onboarding])

  const announced =
    check.status === 'done' && check.result.state === 'ready' ? check.result.model : undefined
  if (announced && announced !== model) setModel(announced)

  const go = (next: OnboardingStep) => {
    onboarding.reset()
    setStep(next)
  }
  const reconfigure = async (request: AgentConfigureRequest): Promise<boolean> => {
    onboarding.rebind()
    try {
      await props.configure(request)
      return true
    } catch (failure) {
      onboarding.setError(ipcErrorText(failure))
      return false
    }
  }
  const chooseAgent = async () => {
    if (!profileId || !(await reconfigure({ profileId }))) return
    setModel(undefined)
    go('connect')
    onboarding.start(profileId, 'connect')
  }
  const useFolder = async (folder: string | null) => {
    if (!folder || !(await reconfigure({ workspace: folder }))) return
    go('trial')
  }

  const body = (() => {
    switch (step) {
      case 'agent':
        return (
          <AgentStep
            agents={onboarding.agents}
            selected={profileId}
            onSelect={setProfileId}
            onContinue={() => void chooseAgent()}
            onboarding={onboarding}
          />
        )
      case 'connect':
        return (
          <ConnectStep
            {...props}
            label={label}
            profileId={profileId}
            onContinue={() => go('folder')}
            onOtherAgent={() => go('agent')}
          />
        )
      case 'folder':
        return (
          <FolderStep
            trialFolder={onboarding.trialFolder}
            launchFolder={onboarding.launchFolder}
            onLaunchFolder={useFolder}
            writesWithoutAsking={agent?.writesWithoutAsking === true}
            onChoose={() => void window.api.workspace.choose().then(useFolder, () => {})}
            onTrial={() =>
              void window.api.onboarding
                .trialFolder()
                .then(useFolder, (failure: unknown) => onboarding.setError(ipcErrorText(failure)))
            }
          />
        )
      case 'trial':
        return (
          <TrialStep
            {...props}
            label={label}
            profileId={profileId}
            model={model}
            onOtherAgent={() => go('agent')}
          />
        )
    }
  })()

  return (
    <div className="onboarding" data-testid="onboarding">
      <div className="onboarding-top">
        <Stepper step={step} onBack={go} />
        <span className="grow" />
        <button
          className="link-button onboarding-skip-all"
          onClick={() => onboarding.finish('skipped')}
          data-testid="onboarding-skip-all"
        >
          {t('onboarding.skipAll')}
        </button>
      </div>
      <div className="onboarding-center" key={step}>
        {body}
        {onboarding.error && (
          <p className="onboarding-text error" role="alert">
            {onboarding.error}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * Titre d'une étape. Étape sans choix pris d'office (« Bienvenue dans Bobine ») : le focus, resté
 * sur la page, va au titre (`tabIndex` -1, revue de la fiche 321) ; le lecteur d'écran le lit et
 * Tab mène au premier choix. Un choix qui a déjà le focus (`autoFocus`) le garde.
 */
function Title(props: { title: string; subtitle?: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const active = document.activeElement
    if (!active || active === document.body) heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="greeting onboarding-title">
        <SpoolMark size={30} motion="intro" />
        {props.title}
      </h1>
      {props.subtitle && <p className="onboarding-subtitle">{props.subtitle}</p>}
    </>
  )
}

function AgentStep(props: {
  agents: ProfileSummary[]
  selected: string
  onSelect: (id: string) => void
  onContinue: () => void
  onboarding: OnboardingController
}) {
  const { t } = useTranslation()
  const [searched, setSearched] = useState<'idle' | 'searching' | 'none'>('idle')
  const available = props.agents.filter((a) => a.available)
  if (available.length === 0) {
    const search = async () => {
      setSearched('searching')
      const agents = await props.onboarding.refreshAgents().catch(() => [])
      const first = agents.find((a) => a.available)
      if (first) {
        props.onSelect(first.id)
        setSearched('idle')
      } else setSearched('none')
    }
    return (
      <>
        <Title title={t('onboarding.agent.title')} subtitle={t('onboarding.agent.noneSubtitle')} />
        <div className="onboarding-card" data-testid="onboarding-no-agent">
          {props.agents.map((a) => (
            <ActionLine
              key={a.id}
              icon={<Sparkles size={15} />}
              title={a.label}
              help={a.reason ? <CodeText text={a.reason} /> : undefined}
            />
          ))}
        </div>
        <div className="onboarding-actions">
          <span className="grow" />
          <button
            className="btn ghost"
            onClick={() => props.onboarding.finish('skipped')}
            data-testid="onboarding-explore"
          >
            {t('onboarding.agent.explore')}
          </button>
          <button
            className="btn primary"
            onClick={() => void search()}
            disabled={searched === 'searching'}
            autoFocus
            data-testid="onboarding-search"
          >
            {t('onboarding.agent.search')}
          </button>
        </div>
        <p
          className="onboarding-text muted small"
          aria-live="polite"
          data-testid="onboarding-still-none"
        >
          {searched === 'none' ? t('onboarding.agent.stillNone') : ''}
        </p>
      </>
    )
  }
  return (
    <>
      <Title title={t('onboarding.agent.title')} subtitle={t('onboarding.agent.subtitle')} />
      <div className="onboarding-card" role="radiogroup" aria-label={t('onboarding.agent.group')}>
        {props.agents.map((a) => {
          const help = a.available ? destinationLine(a) : a.reason
          return (
            <label
              key={a.id}
              className={`onboarding-choice ${a.id === props.selected ? 'selected' : ''} ${a.available ? '' : 'off'}`}
              data-testid={`onboarding-agent-${a.id}`}
            >
              <input
                type="radio"
                name="onboarding-agent"
                value={a.id}
                checked={a.id === props.selected}
                disabled={!a.available}
                onChange={() => props.onSelect(a.id)}
              />
              <div className="grow" style={{ minWidth: 0 }}>
                <div>
                  <b>{a.label}</b>{' '}
                  <span className={`onboarding-badge ${a.available ? 'ok' : ''}`}>
                    {a.available ? t('onboarding.agent.found') : t('onboarding.agent.missing')}
                  </span>
                </div>
                {help && (
                  <div className="muted small" data-testid="onboarding-agent-help">
                    <CodeText text={help} />
                  </div>
                )}
              </div>
            </label>
          )
        })}
      </div>
      <p className="onboarding-text muted small">{t('onboarding.agent.note')}</p>
      <div className="onboarding-actions">
        <span className="grow" />
        <button
          className="btn primary"
          onClick={props.onContinue}
          data-testid="onboarding-continue"
        >
          {t('onboarding.continue')}
          <ArrowRight size={14} />
        </button>
      </div>
    </>
  )
}

/**
 * Sous-titre d'un agent trouvé : où partent ses messages (fiche 108), dit par son profil. Un agent
 * sans destination propre mais à fournisseurs de modèles (`providers`) les envoie au fournisseur du
 * modèle choisi (recette rc.2, D11a) : dit aussi, sans nom d'agent ici (ADR-0011).
 */
function destinationLine(agent: ProfileSummary): string | undefined {
  if (agent.destination) return agent.destination
  return agent.providers ? i18next.t('onboarding.agent.providerDestination') : undefined
}

type StepProps = Props & { label: string; profileId: string; onOtherAgent: () => void }

/**
 * Modèle choisi depuis l'essai (fiche 314) : posé sur la conversation de l'accueil, puis l'essai
 * repart (il prend le modèle de la conversation, fiche 245).
 */
function pickModel(props: StepProps, level: 'connect' | 'reply') {
  const { onSetControl } = props
  if (!onSetControl) return undefined
  // Choix refusé (conversation pas prête, délai) : l'erreur est dite, l'essai ne repart pas.
  return (id: string, value: ControlValue) =>
    void Promise.resolve(onSetControl(id, value)).then(
      () => props.onboarding.start(props.profileId, level),
      (failure: unknown) => props.onboarding.setError(ipcErrorText(failure))
    )
}

/** Carte de connexion (fiche 022), ses actions passant par l'essai plutôt que par une conversation. */
function Blocker(props: StepProps & { result: AgentReadiness; level: 'connect' | 'reply' }) {
  const { onboarding, profileId, level } = props
  const onPickModel = pickModel(props, level)
  if (
    props.result.state !== 'auth' &&
    props.result.state !== 'license' &&
    props.result.state !== 'trust'
  ) {
    return null
  }
  return (
    <BlockerPanel
      blocker={props.result.blocker}
      agentLabel={props.label}
      workspace={props.workspace}
      onAuthenticate={(methodId) => onboarding.start(profileId, level, methodId)}
      onRetry={() => onboarding.start(profileId, level)}
      onUseApiKey={async (env, value) => {
        await window.api.settings.setApiKey(profileId, env, value)
        onboarding.start(profileId, level)
      }}
      onRunStep={(stepId) => {
        const id = onboarding.homeId()
        if (!id) return
        // L'onglet du terminal d'abord : sans dossier choisi, le panneau n'en crée pas lui-même.
        window.api.onboarding
          .runStep(id, profileId, stepId)
          .then(props.onShowTerminal, (failure: unknown) =>
            onboarding.setError(ipcErrorText(failure))
          )
      }}
      onTrustForSession={() => {}}
      onOpenTerminal={props.onShowTerminal}
      onChooseWorkspace={() => {}}
      // Modèle refusé au tour (fiche 259, 314) : « Choisir un autre modèle », puis l'essai repart.
      {...(props.modelControl && onPickModel
        ? { modelControl: props.modelControl, onSetControl: onPickModel }
        : {})}
    />
  )
}

/**
 * Modèle de la session d'essai absent de la liste de l'agent (fiche 314) : rien n'a été envoyé. Un
 * modèle de la conversation de l'accueil à choisir, s'il y en a, puis l'essai repart.
 */
function ModelMissing(
  props: StepProps & { result: Extract<AgentReadiness, { state: 'model-missing' }> }
) {
  const { t } = useTranslation()
  const { result, label } = props
  const onPick = pickModel(props, 'reply')
  const control = props.modelControl
  const choices = control?.options.filter((o) => o.value !== result.model)
  return (
    <Alert
      tone="warn"
      icon={<TriangleAlert size={16} />}
      title={t('onboarding.trial.modelMissingTitle', { agent: label })}
      testId="onboarding-model-missing"
    >
      <p className="onboarding-text">
        {t('onboarding.trial.modelMissingText', { model: result.model, agent: label })}
      </p>
      {result.requested && (
        <p className="onboarding-text small">
          {t('onboarding.trial.modelMissingRequested', { requested: result.requested })}
        </p>
      )}
      {control && onPick && choices && choices.length > 0 ? (
        <div className="onboarding-actions">
          <ModelPickButton
            control={{ ...control, options: choices }}
            className="btn primary"
            testId="onboarding-choose-model"
            onPick={(value) => onPick(control.id, value)}
          >
            <Cpu size={15} /> {t('onboarding.trial.chooseModel')}
          </ModelPickButton>
        </div>
      ) : (
        <p className="onboarding-text small muted">{t('onboarding.trial.modelMissingLater')}</p>
      )}
    </Alert>
  )
}

const BLOCKERS = new Set(['auth', 'license', 'trust'])

function ConnectStep(props: StepProps & { onContinue: () => void }) {
  const { t } = useTranslation()
  const { onboarding, profileId, label } = props
  const { check } = onboarding
  const retry = () => onboarding.start(profileId, 'connect')
  const content = (() => {
    if (check.status === 'running') {
      // SSO dans le navigateur (fiche 207) : dit ce qu'on attend, et une sortie si rien ne revient.
      return check.authenticating ? (
        <Waiting
          text={t('blocker.auth.waitBrowser')}
          started={check.started}
          onCancel={onboarding.cancel}
          onStuck={retry}
        />
      ) : (
        <Waiting
          text={t('onboarding.connect.checking')}
          started={check.started}
          onCancel={onboarding.cancel}
        />
      )
    }
    if (check.status !== 'done') return null
    const { result } = check
    if (result.state === 'ready') {
      return (
        <>
          <Alert
            tone="ok"
            title={t('onboarding.connect.readyTitle', { agent: label })}
            testId="onboarding-ready"
          >
            <p className="onboarding-text">
              {t('onboarding.connect.readyText', { seconds: seconds(result.ms) })}
            </p>
          </Alert>
          <div className="onboarding-actions">
            <span className="grow" />
            <button
              className="btn primary"
              onClick={props.onContinue}
              autoFocus
              data-testid="onboarding-continue"
            >
              {t('onboarding.continue')}
              <ArrowRight size={14} />
            </button>
          </div>
        </>
      )
    }
    const blocker = BLOCKERS.has(result.state)
    return (
      <>
        {blocker ? (
          <Blocker {...props} result={result} level="connect" />
        ) : result.state === 'cancelled' ? (
          <Alert
            tone="neutral"
            title={t('onboarding.connect.cancelled')}
            testId="onboarding-cancelled"
          />
        ) : (
          <ReadinessError result={result} agent={label} />
        )}
        <Actions
          onOtherAgent={props.onOtherAgent}
          onSkip={props.onContinue}
          {...(blocker ? {} : { onRetry: retry })}
        />
      </>
    )
  })()
  return (
    <>
      <Title title={t('onboarding.connect.title', { agent: label })} />
      <div aria-live="polite">{content}</div>
    </>
  )
}

/** Actions d'une étape en erreur : autre agent à gauche, passer, réessayer (principal). */
function Actions(props: { onOtherAgent: () => void; onSkip: () => void; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="onboarding-actions">
      <button
        className="link-button"
        onClick={props.onOtherAgent}
        data-testid="onboarding-other-agent"
      >
        {t('onboarding.otherAgent')}
      </button>
      <span className="grow" />
      <button className="btn ghost" onClick={props.onSkip} data-testid="onboarding-skip-step">
        {t('onboarding.skipStep')}
      </button>
      {props.onRetry && (
        <button
          className="btn primary"
          onClick={props.onRetry}
          autoFocus
          data-testid="onboarding-retry"
        >
          {t('onboarding.retry')}
        </button>
      )}
    </div>
  )
}

/**
 * « Où travailler ? ». `writesWithoutAsking` : l'agent choisi écrit sans demander (profil, fiche
 * 259, D30) ; « avec votre accord » serait faux. Aucun nom d'agent ici.
 */
function FolderStep(props: {
  trialFolder: string
  /** `bobine <dossier>` : le dossier demandé, proposé d'abord (évaluation du 2026-11-25, E4). */
  launchFolder: string | undefined
  onLaunchFolder: (folder: string) => unknown
  writesWithoutAsking: boolean
  onChoose: () => void
  onTrial: () => void
}) {
  const { t } = useTranslation()
  const { launchFolder } = props
  const subtitle = props.writesWithoutAsking
    ? t('onboarding.folder.subtitleWithoutAsking')
    : t('onboarding.folder.subtitle')
  return (
    <>
      <Title title={t('onboarding.folder.title')} subtitle={subtitle} />
      <div className="onboarding-card">
        {launchFolder && (
          <ActionLine
            icon={<FolderOpen size={16} />}
            title={t('onboarding.folder.launchTitle')}
            // Chemin long, sans espace : coupé où il faut, jamais sous le bouton.
            help={<span className="onboarding-path">{launchFolder}</span>}
            testId="onboarding-launch-folder"
          >
            <button
              className="btn primary"
              onClick={() => props.onLaunchFolder(launchFolder)}
              autoFocus
              data-testid="onboarding-use-launch-folder"
            >
              {t('onboarding.folder.useLaunch')}
            </button>
          </ActionLine>
        )}
        <ActionLine
          icon={<FolderOpen size={16} />}
          title={t('onboarding.folder.projectTitle')}
          help={t('onboarding.folder.projectHelp')}
        >
          <button
            className={`btn ${launchFolder ? '' : 'primary'}`}
            onClick={props.onChoose}
            autoFocus={!launchFolder}
            data-testid="onboarding-choose-folder"
          >
            {t('onboarding.folder.choose')}
          </button>
        </ActionLine>
        <ActionLine
          icon={<Folder size={16} />}
          title={t('onboarding.folder.trialTitle')}
          help={t('onboarding.folder.trialHelp', {
            path: `${props.trialFolder}/${t('onboarding.trialFolderName')}`
          })}
        >
          <button className="btn" onClick={props.onTrial} data-testid="onboarding-trial-folder">
            {t('onboarding.folder.create')}
          </button>
        </ActionLine>
      </div>
    </>
  )
}

function TrialStep(props: StepProps & { model: string | undefined }) {
  const { t } = useTranslation()
  const { onboarding, profileId, label } = props
  const { check } = onboarding
  const send = () => onboarding.start(profileId, 'reply')
  // « Passer » pendant l'envoi annule d'abord, puis termine l'accueil.
  const skip = () => onboarding.finish('skipped')
  const content = (() => {
    if (check.status === 'running') {
      return (
        <Waiting
          text={t('onboarding.trial.waiting')}
          started={check.started}
          max={REPLY_TIMEOUT_SECONDS}
          onCancel={onboarding.cancel}
          onSkip={skip}
        />
      )
    }
    if (check.status === 'idle') {
      return (
        <>
          <div className="onboarding-card">
            <ActionLine
              icon={<Sparkles size={16} />}
              title={t('onboarding.trial.toSend')}
              help={
                <>
                  <span className="onboarding-prompt">« {PROBE_PROMPT} »</span>
                  {/* Pas de coût ici (fiche 304) : un message très court. */}
                  {props.model && (
                    <>
                      <br />
                      {t('onboarding.trial.model', { model: props.model })}
                    </>
                  )}
                </>
              }
            />
            {/* Hors du projet (fiche 314) : la session d'essai a son dossier vide, jetable. */}
            <p
              className="onboarding-trial-outside small muted"
              data-testid="onboarding-trial-outside"
            >
              {t('onboarding.trial.outside')}
            </p>
          </div>
          <div className="onboarding-actions">
            <span className="grow" />
            <button className="btn ghost" onClick={skip} data-testid="onboarding-skip-step">
              {t('onboarding.skipStep')}
            </button>
            <button className="btn primary" onClick={send} autoFocus data-testid="onboarding-send">
              {t('onboarding.trial.send')}
            </button>
          </div>
        </>
      )
    }
    const { result } = check
    if (result.state === 'ready') {
      // Ni coût ni jetons après l'essai (fiche 304) : « a répondu en … s » le dit assez.
      const facts = [
        result.model && !result.modelRequested
          ? t('onboarding.trial.model', { model: result.model })
          : null
      ].filter(Boolean)
      return (
        <>
          <Alert
            tone="ok"
            title={t('onboarding.trial.repliedTitle', {
              agent: label,
              seconds: seconds(result.ms)
            })}
            testId="onboarding-replied"
          >
            <div className="onboarding-reply">{result.reply}</div>
            {facts.length > 0 && <div className="onboarding-facts">{facts.join(' · ')}</div>}
            {result.modelRequested && result.model && (
              <p
                className="onboarding-text small onboarding-model-missed"
                data-testid="onboarding-model-missed"
              >
                {t('onboarding.trial.modelMissed', {
                  model: result.model,
                  requested: result.modelRequested,
                  agent: label
                })}
              </p>
            )}
            {result.toolRefused && (
              <p className="onboarding-text muted small">{t('onboarding.trial.toolRefused')}</p>
            )}
          </Alert>
          <div className="onboarding-actions">
            <span className="grow" />
            <button
              className="btn primary"
              onClick={() => onboarding.finish('finished')}
              autoFocus
              data-testid="onboarding-start"
            >
              {t('onboarding.start')}
            </button>
          </div>
        </>
      )
    }
    const blocker = BLOCKERS.has(result.state)
    return (
      <>
        {blocker ? (
          <Blocker {...props} result={result} level="reply" />
        ) : result.state === 'model-missing' ? (
          <ModelMissing {...props} result={result} />
        ) : result.state === 'cancelled' ? (
          <Alert
            tone="neutral"
            title={t('onboarding.trial.cancelled')}
            testId="onboarding-cancelled"
          />
        ) : (
          <ReadinessError result={result} agent={label} />
        )}
        <Actions
          onOtherAgent={props.onOtherAgent}
          onSkip={skip}
          {...(blocker || result.state === 'model-missing' ? {} : { onRetry: send })}
        />
      </>
    )
  })()
  return (
    <>
      <Title
        title={t('onboarding.trial.title', { agent: label })}
        subtitle={check.status === 'idle' ? t('onboarding.trial.subtitle') : undefined}
      />
      <div aria-live="polite">{content}</div>
    </>
  )
}

const seconds = (ms: number) => numberFormat({ maximumFractionDigits: 1 }).format(ms / 1000)
