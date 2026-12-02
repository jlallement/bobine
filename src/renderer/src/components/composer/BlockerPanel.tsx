import {
  Cpu,
  FileText,
  FolderLock,
  FolderOpen,
  KeyRound,
  LoaderCircle,
  RotateCw,
  SquareTerminal
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { isComposing } from '../../ime'
import type { AgentBlocker, ControlValue, SessionControl, SetControlOptions } from '@shared/agent'
import { basename } from '../common/Menus'
import { ModelPickButton } from '../common/ModelMenu'
import { KeychainWait, useKeySave } from '../settings/KeySave'
import { Trans, useTranslation } from 'react-i18next'

interface Props {
  blocker: AgentBlocker
  agentLabel: string
  workspace: string
  onAuthenticate: (methodId: string) => void
  /** Rend la promesse de l'appel : « Réessayer » reste désactivé jusqu'à sa fin. */
  onRetry: () => unknown
  onUseApiKey: (env: string, value: string) => Promise<void>
  onRunStep: (stepId: string) => void
  onTrustForSession: () => void
  onOpenTerminal: () => void
  /** Dialogue natif de choix du dossier (carte « Choisissez le dossier… », fiche 093). */
  onChooseWorkspace: () => void
  /**
   * Réglage du modèle de la session et son changement : sur la carte d'un modèle refusé, choisir
   * un autre modèle est un choix seul (`choiceOnly`, revue UI 323) ; c'est le main qui dit si le
   * message repart d'office (indisponible, sans outil passé), sinon « Réessayer » le renvoie.
   */
  modelControl?: SessionControl
  onSetControl?: (id: string, value: ControlValue, options?: SetControlOptions) => void
}

/** Ce que l'utilisateur doit faire avant que l'agent puisse ouvrir la session (Bob : SSO, dossier). */
export function BlockerPanel(props: Props) {
  const { t } = useTranslation()
  const { blocker } = props
  if (blocker.kind === 'auth') return <AuthPanel {...props} blocker={blocker} />
  if (blocker.kind === 'license') return <LicensePanel {...props} blocker={blocker} />
  if (blocker.kind === 'workspace') return <WorkspacePanel {...props} />

  const command = blocker.approveCommand
  return (
    <div className="blocker-card" data-testid="blocker-trust">
      <div className="pc-head">
        <FolderLock size={18} className="pc-icon" />
        <div>
          <div className="pc-title">{t('blocker.trust.title')}</div>
          <div className="pc-sub">
            {t('blocker.trust.notApproved', {
              agent: props.agentLabel,
              folder: basename(props.workspace)
            })}
          </div>
        </div>
      </div>
      <div className="blocker-body">
        <p>
          {command ? (
            <Trans
              t={t}
              i18nKey="blocker.trust.approveWithCommand"
              values={{ command }}
              components={{ code: <code /> }}
            />
          ) : (
            <>{t('blocker.trust.approveInAgent')}</>
          )}
        </p>
        <details className="blocker-details">
          <summary>{t('blocker.trust.agentMessage')}</summary>
          <p>{blocker.message}</p>
        </details>
      </div>
      {/* La confiance, quand le profil la permet, est l'action principale : à droite (fiche 093). */}
      <div className="pc-actions">
        <span className="grow" />
        <button className="btn" onClick={props.onOpenTerminal} data-testid="open-terminal">
          <SquareTerminal size={15} /> {t('blocker.openTerminal')}
        </button>
        <button
          className={`btn ${blocker.canTrustForSession ? '' : 'primary'}`}
          onClick={props.onRetry}
          data-testid="retry"
        >
          <RotateCw size={14} /> {t('blocker.retry')}
        </button>
        {blocker.canTrustForSession && (
          <button
            className="btn primary"
            onClick={props.onTrustForSession}
            title={
              blocker.trustRemembered
                ? t('blocker.trust.rememberedHint', { agent: props.agentLabel })
                : t('blocker.trust.sessionHint')
            }
            data-testid="trust-once"
          >
            {blocker.trustRemembered ? t('blocker.trust.remembered') : t('blocker.trust.session')}
          </button>
        )}
      </div>
    </div>
  )
}

type Blocker<K extends AgentBlocker['kind']> = Extract<AgentBlocker, { kind: K }>

/**
 * Aucun dossier choisi (premier lancement, fiche 093) : l'agent ne démarre qu'une fois le dossier
 * choisi. Icône d'un dossier ouvert, pas le cadenas de « Dossier non approuvé » : rien n'est refusé
 * ici, il reste à choisir.
 */
function WorkspacePanel(props: Props) {
  const { t } = useTranslation()
  return (
    <div className="blocker-card blocker-workspace" data-testid="blocker-workspace">
      <div className="pc-head">
        <FolderOpen size={18} className="pc-icon" />
        <div>
          <div className="pc-title">{t('blocker.workspace.title')}</div>
          <div className="pc-sub">{t('blocker.workspace.subtitle')}</div>
        </div>
      </div>
      <div className="pc-actions">
        <span className="grow" />
        <button
          className="btn primary"
          onClick={props.onChooseWorkspace}
          data-testid="choose-workspace"
        >
          {t('blocker.workspace.choose')}
        </button>
      </div>
    </div>
  )
}

/**
 * Connexion requise : les méthodes de l'agent (SSO de Bob : il ouvre le navigateur ; OpenCode : une
 * commande à lancer dans le terminal), ou une clé d'API (fiche 022).
 */
function AuthPanel(props: Props & { blocker: Blocker<'auth'> }) {
  const { t } = useTranslation()
  const { blocker } = props
  const [stepLaunched, setStepLaunched] = useState(false)
  const [keyOpen, setKeyOpen] = useState(false)
  const [key, setKey] = useState('')
  const apiKey = blocker.apiKey
  // Jamais silencieux (fiche 207) : comme dans Réglages › Agents.
  const keySave = useKeySave((value) =>
    apiKey ? props.onUseApiKey(apiKey.env, value) : Promise.resolve()
  )
  const { saving } = keySave
  const keyErrorId = useId()
  // Refusée à un message (connexion expirée, D10) : « Réessayer » toujours là ; un seul bouton
  // principal, la connexion d'abord, puis « Réessayer » une fois l'étape lancée.
  const atTurn = blocker.atTurn === true
  const [confirming, setConfirming] = useState(false)
  // Modèle refusé (fiche 210) : la carte le nomme ; un autre modèle, s'il y en a, en premier.
  const model = atTurn ? blocker.model : undefined
  // Un autre modèle déjà choisi (revue UI 323) : la carte reste, « Réessayer » le renvoie.
  const chosen = chosenModel(model, props.modelControl)
  const retryFirst = atTurn && (stepLaunched || confirming || !!chosen)
  const { onSetControl } = props
  const otherModel = model && onSetControl ? withOtherModel(props.modelControl) : undefined
  const submitKey = () => {
    if (!apiKey || !key.trim() || saving) return
    void keySave.run(key).then((saved) => saved && setKey(''))
  }
  const waiting = blocker.authenticating
  return (
    <>
      {/* Spec v5, état 3 : le modèle choisi est annoncé poliment (la région existe d'avance, hors de
        la carte : ce n'est pas un texte de la carte). */}
      <span className="sr-only" aria-live="polite" data-testid="auth-model-chosen-live">
        {chosen ? t('blocker.auth.modelChosen', { model: chosen }) : ''}
      </span>
      <div className="blocker-card" data-testid="blocker-auth">
        <AuthHead atTurn={atTurn} model={model} chosen={chosen} agentLabel={props.agentLabel} />
        {waiting ? (
          <div className="blocker-wait" data-testid="authenticating">
            <LoaderCircle size={15} className="spin" />
            {t('blocker.auth.waitBrowser')}
          </div>
        ) : (
          <div className="blocker-methods">
            {otherModel && onSetControl && (
              <ChooseModel
                control={otherModel}
                refused={refusedTag(model)}
                chosen={!!chosen}
                primary={!retryFirst}
                onPick={(value) => onSetControl(otherModel.id, value, { choiceOnly: true })}
              />
            )}
            {blocker.methods.map((method, i) => (
              <button
                key={method.id}
                className={`btn ${i === 0 && !retryFirst && !otherModel ? 'primary' : ''}`}
                onClick={() => {
                  if (method.step) {
                    props.onRunStep(method.step.id)
                    setStepLaunched(true)
                  } else {
                    props.onAuthenticate(method.id)
                  }
                }}
                title={
                  method.step
                    ? t('blocker.runInTerminal', { command: method.step.command })
                    : method.description
                }
                data-testid={`auth-${method.id}`}
              >
                {method.step && <SquareTerminal size={15} />}
                {method.step ? method.step.label : method.name}
              </button>
            ))}
            {apiKey && !keyOpen && (
              <button
                // Un autre modèle proposé : la clé d'API en second, en contour (revue UX, fiche 267).
                className={`btn ${otherModel ? '' : blocker.methods.length ? 'ghost' : 'primary'}`}
                onClick={() => setKeyOpen(true)}
                data-testid="auth-api-key"
              >
                {t('blocker.auth.useApiKey')}
              </button>
            )}
          </div>
        )}
        {/* Modèle refusé : « Réessayer » une fois la connexion lancée (ou des outils déjà passés), ou
          tout de suite si la carte n'a rien d'autre à proposer (fiche 259). */}
        {atTurn &&
          (!model || stepLaunched || waiting || retryShown(blocker, chosen, !!otherModel)) && (
            <ExpiredAuthBody
              blocker={blocker}
              retryFirst={retryIsMain(retryFirst, blocker, !!otherModel)}
              confirming={confirming}
              onConfirming={setConfirming}
              onRetry={props.onRetry}
              waiting={waiting}
              {...(chosen ? { chosen } : {})}
            />
          )}
        {waiting && !atTurn && <StuckSignIn onRetry={props.onRetry} />}
        {stepLaunched && !atTurn && !waiting && (
          <>
            <div className="blocker-body">
              <p>{t('blocker.auth.finishInTerminal')}</p>
            </div>
            <div className="pc-actions">
              <span className="grow" />
              <button className="btn primary" onClick={props.onRetry} data-testid="retry">
                <RotateCw size={14} /> {t('blocker.retry')}
              </button>
            </div>
          </>
        )}
        {apiKey && keyOpen && !blocker.authenticating && (
          <form
            className="blocker-key"
            onSubmit={(event) => {
              event.preventDefault()
              submitKey()
            }}
          >
            <label htmlFor="blocker-api-key">{apiKey.label}</label>
            <div className="blocker-key-row">
              <input
                id="blocker-api-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                autoFocus
                disabled={saving}
                value={key}
                placeholder={t('blocker.auth.keyPlaceholder')}
                onChange={(event) => setKey(event.target.value)}
                aria-invalid={keySave.error ? true : undefined}
                aria-describedby={keySave.error ? keyErrorId : undefined}
                data-testid="api-key-input"
              />
              <button
                type="submit"
                className="btn primary"
                disabled={!key.trim() || saving}
                data-testid="api-key-save"
              >
                {saving ? (
                  <>
                    <LoaderCircle size={14} className="spin" /> {t('settings.apiKeys.saving')}
                  </>
                ) : keySave.timedOut ? (
                  <>
                    <RotateCw size={14} /> {t('settings.apiKeys.retry')}
                  </>
                ) : (
                  t('blocker.auth.signIn')
                )}
              </button>
            </div>
            {keySave.slow ? (
              <KeychainWait className="blocker-key-hint" />
            ) : (
              !keySave.timedOut && (
                <div className="blocker-key-hint">
                  {apiKey.help ? `${apiKey.help} ` : ''}
                  {t('blocker.auth.keyHint')}
                </div>
              )
            )}
            {keySave.error && (
              <div
                className="blocker-error"
                role="alert"
                id={keyErrorId}
                data-testid="api-key-error"
              >
                {keySave.error}
              </div>
            )}
          </form>
        )}
        {blocker.error && (
          <div className="blocker-error" role="status" data-testid="blocker-auth-failed">
            {t('blocker.auth.failed', { error: blocker.error })}
          </div>
        )}
      </div>
    </>
  )
}

/**
 * Le modèle choisi depuis le refus (revue UI 323), s'il diffère du modèle refusé (indisponible ou
 * quota épuisé) : son nom, dit sur la carte avec « Réessayer » en bouton plein.
 */
function chosenModel(
  model: { id: string; unavailable?: true; quota?: true } | undefined,
  control: SessionControl | undefined
): string | undefined {
  if (!model || (!model.unavailable && !model.quota) || !control) return undefined
  if (control.currentValue === model.id) return undefined
  return control.options.find((o) => o.value === control.currentValue)?.name
}

/**
 * « Réessayer » est le bouton plein : une fois la connexion lancée ou une question ouverte, ou
 * quand la carte n'a rien d'autre à proposer. Un autre modèle à choisir reste le seul plein sinon
 * (revue UI 323 : un seul bouton principal sur la carte du quota).
 */
const retryIsMain = (retryFirst: boolean, blocker: Blocker<'auth'>, otherModel: boolean) =>
  retryFirst || (!blocker.methods.length && !otherModel)

/** Le modèle refusé, marqué dans la liste ouverte depuis la carte (revue UI 323). */
function refusedTag(
  model: { id: string; unavailable?: true; quota?: true } | undefined
): { value: string; quota: boolean } | undefined {
  if (!model || (!model.unavailable && !model.quota)) return undefined
  return { value: model.id, quota: model.quota === true }
}

/**
 * « Réessayer » sur la carte d'un modèle refusé : toujours (spec v5, état 1 : un quota ou une panne
 * peuvent être passagers), dès que des outils ont tourné, un modèle est choisi, ou rien d'autre.
 */
const retryShown = (
  blocker: Blocker<'auth'>,
  chosen: string | undefined,
  otherModel: boolean
): boolean =>
  !!blocker.toolsRan || !!chosen || !!refusedTag(blocker.model) || onlyRetry(blocker, otherModel)

/** Rien d'autre à proposer que « Réessayer » : ni autre modèle, ni connexion, ni clé (fiche 259). */
const onlyRetry = (blocker: Blocker<'auth'>, otherModel: boolean): boolean =>
  !otherModel && !blocker.methods.length && !blocker.apiKey

/**
 * « Choisir un autre modèle » (fiche 210) : le choix renvoie le message refusé. Des outils avaient
 * déjà tourné pour lui : la carte pose la question « les relancer ? » en pied, une seule fois.
 */
function ChooseModel({
  control,
  refused,
  chosen,
  primary,
  onPick
}: {
  control: SessionControl
  refused: { value: string; quota: boolean } | undefined
  /** Un modèle déjà choisi (spec v5) : « Changer de modèle ». */
  chosen: boolean
  primary: boolean
  onPick: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <ModelPickButton
      control={control}
      {...(refused
        ? {
            refused: {
              value: refused.value,
              label: t(refused.quota ? 'modelMenu.quota' : 'modelMenu.unavailable')
            }
          }
        : {})}
      className={`btn ${primary ? 'primary' : ''}`}
      testId="auth-choose-model"
      onPick={onPick}
    >
      <Cpu size={15} /> {t(chosen ? 'blocker.auth.changeModel' : 'blocker.auth.chooseModel')}
    </ModelPickButton>
  )
}

/** Le réglage du modèle, s'il propose un autre modèle que celui en cours (fiche 210). */
function withOtherModel(control: SessionControl | undefined): SessionControl | undefined {
  return control?.options.some((o) => o.value !== control.currentValue) ? control : undefined
}

/**
 * Titre de la carte de connexion : à l'ouverture de la session, refusée à un message, ou refusée
 * pour un modèle nommé (fiche 210 : souvent un fournisseur non connecté, pas toute la connexion ;
 * fiche 259 : ou un modèle que l'agent dit indisponible).
 */
function AuthHead({
  atTurn,
  model,
  chosen,
  agentLabel
}: {
  atTurn: boolean
  model: { name: string; unavailable?: true; quota?: true } | undefined
  /** Modèle choisi depuis le refus (spec v5, états 3 à 5) : il devient le titre. */
  chosen?: string | undefined
  agentLabel: string
}) {
  const { t } = useTranslation()
  const [title, subtitle] =
    model && chosen
      ? [
          t('blocker.auth.modelChosen', { model: chosen }),
          t('blocker.auth.modelChosenSubtitle', { model: model.name })
        ]
      : model
        ? [
            t('blocker.auth.modelTitle', { model: model.name }),
            t(
              model.quota
                ? 'blocker.auth.modelQuotaSubtitle'
                : model.unavailable
                  ? 'blocker.auth.modelUnavailableSubtitle'
                  : 'blocker.auth.modelSubtitle'
            )
          ]
        : atTurn
          ? [
              t('blocker.auth.expiredTitle'),
              t('blocker.auth.expiredSubtitle', { agent: agentLabel })
            ]
          : [t('blocker.auth.title'), t('blocker.auth.subtitle', { agent: agentLabel })]
  return (
    <div className="pc-head">
      {/* Modèle indisponible ou quota épuisé : l'icône du modèle ; la clé reste à la connexion. */}
      {model?.unavailable || model?.quota ? (
        <Cpu size={18} className="pc-icon" />
      ) : (
        <KeyRound size={18} className="pc-icon" />
      )}
      <div>
        <div className="pc-title">{title}</div>
        <div className="pc-sub">{subtitle}</div>
      </div>
    </div>
  )
}

/** Licence à accepter (Bob) : l'utilisateur la lit et l'accepte lui-même, dans le terminal. */
function LicensePanel(props: Props & { blocker: Blocker<'license'> }) {
  const { t } = useTranslation()
  const { blocker } = props
  return (
    <div className="blocker-card" data-testid="blocker-license">
      <div className="pc-head">
        <FileText size={18} className="pc-icon" />
        <div>
          <div className="pc-title">{t('blocker.license.title')}</div>
          <div className="pc-sub">{t('blocker.license.subtitle', { agent: props.agentLabel })}</div>
        </div>
      </div>
      <div className="blocker-body">
        <p>{t('blocker.license.hint')}</p>
        <p className="blocker-message" data-testid="license-message">
          {blocker.message}
        </p>
      </div>
      <div className="pc-actions">
        <span className="grow" />
        {blocker.steps.map((step) => (
          <button
            key={step.id}
            className="btn"
            onClick={() => props.onRunStep(step.id)}
            title={t('blocker.runInTerminal', { command: step.command })}
            data-testid={`step-${step.id}`}
          >
            <SquareTerminal size={15} /> {step.label}
          </button>
        ))}
        <button className="btn primary" onClick={props.onRetry} data-testid="retry">
          <RotateCw size={14} /> {t('blocker.retry')}
        </button>
      </div>
    </div>
  )
}

/**
 * Connexion expirée à un message (recette 0.9, D10) : la commande du profil, et « Réessayer » (une
 * fois : désactivé pendant l'appel ; confirmé si des outils ont déjà tourné pour ce message).
 */
function ExpiredAuthBody({
  blocker,
  retryFirst,
  confirming,
  onConfirming: setConfirming,
  onRetry,
  waiting,
  chosen
}: {
  blocker: Blocker<'auth'>
  retryFirst: boolean
  confirming: boolean
  onConfirming: (confirming: boolean) => void
  onRetry: Props['onRetry']
  /** Connexion dans le navigateur en cours : « Réessayer » relance l'agent (fiche 207). */
  waiting: boolean
  /** Modèle choisi depuis le refus (revue UI 323) : dit, et « Réessayer » prend le focus. */
  chosen?: string
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const step = blocker.methods.find((m) => m.step)?.step
  const asking = confirming
  const retryButton = useRef<HTMLButtonElement>(null)
  // Échap ou « Annuler » (spec v5, état 5) : la question se ferme, le focus revient à « Réessayer ».
  const [refocus, setRefocus] = useState(0)
  const closeQuestion = () => {
    setConfirming(false)
    setRefocus((n) => n + 1)
  }
  useEffect(() => {
    if (refocus) retryButton.current?.focus()
  }, [refocus])
  // Un modèle vient d'être choisi : « Réessayer » est la suite, le focus y va.
  useEffect(() => {
    if (chosen) retryButton.current?.focus()
  }, [chosen])
  const retry = () => {
    setConfirming(false)
    setPending(true)
    void Promise.resolve(onRetry())
      .catch(() => {})
      .finally(() => setPending(false))
  }
  return (
    <>
      <div className="blocker-body">
        {step && (
          <p>
            <Trans
              t={t}
              i18nKey="blocker.auth.expiredHow"
              values={{ command: step.command }}
              components={{ code: <code /> }}
            />
          </p>
        )}
        {/* Spec v5 : une question ouverte ou un modèle choisi disent tout ; aucune phrase sur les
            outils (la question les porte). */}
        {!asking && !chosen && (
          <p>{t(blocker.model ? 'blocker.auth.modelRetry' : 'blocker.auth.expiredRetry')}</p>
        )}
      </div>
      <div className="pc-actions">
        {confirming ? (
          <>
            <span className="grow">{t('blocker.auth.confirmToolsRan')}</span>
            {/* Spec v5, état 5 : « Réessayer » reste, grisé, avec sa raison. */}
            <button
              ref={retryButton}
              className="btn"
              disabled
              title={t('blocker.auth.answerFirst')}
              aria-description={t('blocker.auth.answerFirst')}
              data-testid="retry"
            >
              <RotateCw size={14} /> {t('blocker.retry')}
            </button>
            <button className="btn" onClick={closeQuestion} data-testid="retry-cancel">
              {t('common.cancel')}
            </button>
            <button
              className="btn primary"
              onClick={retry}
              onKeyDown={(event) =>
                !isComposing(event) && event.key === 'Escape' && closeQuestion()
              }
              autoFocus
              data-testid="retry-confirm"
            >
              <RotateCw size={14} /> {t('blocker.auth.rerun')}
            </button>
          </>
        ) : (
          <>
            {waiting ? <StuckQuestion /> : <span className="grow" />}
            <button
              className={`btn ${retryFirst || waiting ? 'primary' : ''}`}
              ref={retryButton}
              disabled={pending}
              onClick={blocker.toolsRan ? () => setConfirming(true) : retry}
              data-testid="retry"
            >
              {pending ? <LoaderCircle size={14} className="spin" /> : <RotateCw size={14} />}{' '}
              {t('blocker.retry')}
            </button>
          </>
        )}
      </div>
    </>
  )
}

/** « Connecté dans le navigateur, mais rien ne se passe ici ? » (fiche 207). */
function StuckQuestion() {
  const { t } = useTranslation()
  return (
    <span className="grow muted small blocker-stuck" data-testid="auth-stuck">
      {t('blocker.auth.stuck')}
    </span>
  )
}

/**
 * Connexion dans le navigateur qui ne revient pas (fiche 207) : « Réessayer » relance l'agent, qui
 * relit sa connexion au démarrage. Cliqué avant d'avoir fini dans le navigateur, la connexion en
 * cours est coupée et la carte revient.
 */
function StuckSignIn({ onRetry }: { onRetry: Props['onRetry'] }) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const retry = () => {
    setPending(true)
    void Promise.resolve(onRetry())
      .catch(() => {})
      .finally(() => setPending(false))
  }
  return (
    <div className="pc-actions">
      <StuckQuestion />
      <button className="btn primary" disabled={pending} onClick={retry} data-testid="retry">
        {pending ? <LoaderCircle size={14} className="spin" /> : <RotateCw size={14} />}{' '}
        {t('blocker.retry')}
      </button>
    </div>
  )
}
