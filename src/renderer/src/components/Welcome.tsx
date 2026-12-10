import {
  BookOpen,
  Bug,
  ClipboardList,
  FileText,
  FileUp,
  FlaskConical,
  Lightbulb,
  Mail,
  ShieldCheck,
  Table
} from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import type { AgentConfigureRequest, ControlValue, SessionControl } from '@shared/agent'
import type { TranscriptItem } from '@shared/transcript'
import { WelcomeNotices } from './WelcomeNotices'
import { CodeText } from './common/CodeText'
import { SpoolMark } from './common/SpoolMark'
import { useSuggestionGrid } from '../useSuggestionGrid'
import { openHelp } from './help/HelpLink'
import { Onboarding } from './onboarding/Onboarding'
import { appNow } from '../clock'
import type { OnboardingController } from './onboarding/useOnboarding'

/** Salutation selon l'heure, avec le prénom choisi dans les réglages. */
export function greeting(name: string, hour = appNow().getHours(), discussion = false): string {
  const hello = i18next.t(
    hour >= 5 && hour < 12
      ? 'home.hello.morning'
      : hour >= 12 && hour < 18
        ? 'home.hello.afternoon'
        : 'home.hello.evening'
  )
  if (discussion) {
    return name
      ? i18next.t('discussion.greetingWithName', { hello, name })
      : i18next.t('discussion.greeting', { hello })
  }
  return name
    ? i18next.t('home.greetingWithName', { hello, name })
    : i18next.t('home.greeting', { hello })
}

/** Suggestions de départ de l'écran d'accueil : le texte va dans la zone de saisie, sans envoyer. */
/** Clés `home.suggestions.<id>.label` (bouton) et `.text` (ce qui va dans la zone de saisie). */
const SUGGESTIONS = [
  { id: 'explain', icon: <BookOpen size={15} /> },
  { id: 'bugs', icon: <Bug size={15} /> },
  { id: 'tests', icon: <FlaskConical size={15} /> },
  { id: 'plan', icon: <ClipboardList size={15} /> }
] as const

/** Suggestions de l'espace Discussion (fiche 224) : clés `discussion.suggestions.<id>.*`. */
const DISCUSSION_SUGGESTIONS = [
  { id: 'summarize', icon: <FileText size={15} /> },
  { id: 'table', icon: <Table size={15} /> },
  { id: 'email', icon: <Mail size={15} /> },
  { id: 'explain', icon: <Lightbulb size={15} /> }
] as const

interface Props {
  /**
   * Conversation enregistrée dont le fil n'est pas encore arrivé (lancement, fiche 319) : une zone
   * neutre, jamais l'accueil d'une nouvelle conversation sous le titre de la conversation rouverte.
   */
  loading?: boolean
  /** Espace Discussion (fiche 224) : salutation, suggestions et zone de dépôt propres. */
  discussion?: boolean
  /**
   * Agent qui écrit sans demander d'autorisation (profil `writesWithoutAsking`) : son nom, pour
   * dire que rester dans les documents lui est seulement demandé (fiche 224).
   */
  requestedOnly?: string | undefined
  userName: string
  /** Carte de l'aparté et zone de saisie, rendues par l'app. */
  asideCard: ReactNode
  composer: ReactNode
  /**
   * Avis d'une conversation qui n'a encore que des avis (chasse de la 1.4) : au-dessus de la
   * saisie, l'accueil reste.
   */
  notices?: Extract<TranscriptItem, { kind: 'notice' }>[]
  welcomeHint?: string | undefined
  /** Remplit la zone de saisie, sans envoyer. */
  fill: (text: string) => void
  /** Accueil du premier lancement (fiche 188) : à la place de cette page tant qu'il est là. */
  onboarding: OnboardingController
  configure: (request: AgentConfigureRequest) => Promise<unknown> | undefined
  workspace: string
  onShowTerminal: () => void
  /** Modèle de la conversation de l'accueil, à choisir depuis l'essai (fiche 314). */
  modelControl?: SessionControl | undefined
  onSetControl?: (id: string, value: ControlValue) => Promise<unknown> | undefined
  /** « Pendant votre absence » (fiche 306), sous la salutation ; rien si rien n'attend. */
  away?: ReactNode
  /** Astuce du jour (fiche 306), sous les suggestions, à la place de l'astuce du profil. */
  tip?: ReactNode
}

/**
 * Page d'accueil d'une conversation vide ; l'accueil du premier lancement à sa place tant qu'il
 * n'est ni fini ni passé. Juste après lui, la première conversation propose aussi de lancer les
 * tests du dossier (gestionnaire d'après son fichier de verrouillage).
 */
export function Welcome(props: Props) {
  const { t } = useTranslation()
  const { onboarding } = props
  const { clearHints } = onboarding
  // Les suggestions tirées du dossier ne servent qu'à la première conversation.
  useEffect(() => () => clearHints(), [clearHints])
  const grid = useSuggestionGrid()
  // Salutation : les avis d'une conversation sans message prennent sa place (chasse de la 1.4).
  const greetingRef = useRef<HTMLHeadingElement>(null)
  if (props.loading) {
    return <div className="welcome-loading" aria-busy="true" data-testid="thread-loading" />
  }
  if (onboarding.visible) {
    return (
      <Onboarding
        onboarding={onboarding}
        configure={props.configure}
        workspace={props.workspace}
        onShowTerminal={props.onShowTerminal}
        modelControl={props.modelControl}
        {...(props.onSetControl ? { onSetControl: props.onSetControl } : {})}
      />
    )
  }
  const testCommand = onboarding.hints?.testCommand
  const notices = props.notices ?? []
  return (
    // Toute la largeur disponible, pas celle de son contenu : en fenêtre étroite, la barre de
    // saisie et les suggestions débordaient (fiche 092).
    <div
      className={`welcome column${notices.length > 0 ? ' has-notices' : ''}`}
      style={{ width: '100%' }}
      data-testid="welcome"
    >
      {notices.length > 0 && <WelcomeNotices items={notices} greeting={greetingRef} />}
      <h1 className="greeting" ref={greetingRef}>
        <SpoolMark size={38} motion="intro" />
        {greeting(props.userName, undefined, props.discussion)}
      </h1>
      {props.away}
      {props.asideCard}
      {props.composer}
      {props.discussion ? (
        <DiscussionSuggestions fill={props.fill} requestedOnly={props.requestedOnly} />
      ) : (
        <div className="suggestions" data-testid="suggestions" ref={grid}>
          {testCommand && (
            <button
              className="suggestion"
              onClick={() =>
                props.fill(t('onboarding.home.runTestsText', { command: testCommand }))
              }
              data-testid="suggestion-run-tests"
            >
              <FlaskConical size={15} />
              {t('onboarding.home.runTests', { command: testCommand })}
            </button>
          )}
          {SUGGESTIONS.filter((s) => !(testCommand && s.id === 'tests')).map((s) => (
            <button
              key={s.id}
              className="suggestion"
              onClick={() => props.fill(t(`home.suggestions.${s.id}.text`))}
              data-testid="suggestion"
            >
              {s.icon}
              {t(`home.suggestions.${s.id}.label`)}
            </button>
          ))}
        </div>
      )}
      {onboarding.hints && (
        // Juste après l'accueil : deux pages du guide, puis l'aide entière (fiche 188).
        <p className="welcome-help" data-testid="welcome-help">
          <button className="link-button" onClick={() => openHelp('gettingStarted')}>
            <BookOpen size={13} /> {t('onboarding.home.gettingStarted')}
          </button>
          <button className="link-button" onClick={() => openHelp('permissions')}>
            <ShieldCheck size={13} /> {t('onboarding.home.permissions')}
          </button>
          <span>{t('onboarding.home.help')}</span>
        </p>
      )}
      {/* L'astuce du jour prend la place de celle du profil (fiche 306) : l'accueil, centré, garde
          sa hauteur, et la place au-dessus de la saisie (menu des participants) ne change pas. */}
      {props.welcomeHint ? (
        <p className="welcome-hint">
          <CodeText text={props.welcomeHint} />
        </p>
      ) : (
        props.tip
      )}
    </div>
  )
}

/** Accueil de l'espace Discussion (fiche 224) : suggestions de chat, et où déposer des documents. */
function DiscussionSuggestions({
  fill,
  requestedOnly
}: {
  fill: (text: string) => void
  requestedOnly?: string | undefined
}) {
  const { t } = useTranslation()
  const grid = useSuggestionGrid()
  return (
    <>
      <div className="suggestions" data-testid="suggestions" ref={grid}>
        {DISCUSSION_SUGGESTIONS.map((s) => (
          <button
            key={s.id}
            className="suggestion"
            onClick={() => fill(t(`discussion.suggestions.${s.id}.text`))}
            data-testid="suggestion"
          >
            {s.icon}
            {t(`discussion.suggestions.${s.id}.label`)}
          </button>
        ))}
      </div>
      <div className="discussion-drop-hint" data-testid="discussion-drop-hint">
        <FileUp size={16} />
        {t('discussion.dropHint')}
      </div>
      {requestedOnly && (
        <p className="welcome-hint" data-testid="discussion-requested-only">
          {t('discussion.requestedOnlyHint', { agent: requestedOnly })}
        </p>
      )}
    </>
  )
}
