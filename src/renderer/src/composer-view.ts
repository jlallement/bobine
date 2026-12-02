import i18next from 'i18next'
import { modelControl as modelControlOf } from '@shared/models'
import type {
  AgentBlocker,
  AgentSnapshot,
  AgentStatus,
  QueuedMessageView,
  SessionControl
} from '@shared/agent'
import { isPlanMode } from '@shared/plan-doc'
import { nextOption } from './composer-keys'

/** Ce que la zone de saisie tire de l'état de l'agent (sorti de `Composer`, fiche 089). */
export interface ComposerView {
  status: AgentStatus
  busy: boolean
  /**
   * Un message peut partir : agent prêt, en réponse (file d'attente, fiche 020), arrêté ou en échec
   * (relancé d'abord, fiche 041).
   */
  canSendNow: boolean
  /** Réponse ou démarrage en cours : ni agent ni dossier à changer. */
  locked: boolean
  queued: QueuedMessageView[]
  controls: SessionControl[]
  modeControl: SessionControl | undefined
  /** Réglage du modèle (catégorie `model`), en puce à droite de la barre (fiche 090). */
  modelControl: SessionControl | undefined
  /**
   * Modèle courant absent de la liste de l'agent (fiche 314) : rien ne part, l'envoi ouvre la
   * liste des modèles.
   */
  modelToChoose: boolean
  /** Nom de l'agent dans les phrases (« L'agent » à défaut). */
  agentName: string
  /** Nom de l'agent dans la barre et ses menus (« Agent » à défaut). */
  agentLabel: string
  /** Badge du menu « / » : le profil de l'agent de la conversation (fiche 272). */
  profileLabel: string
  /** Action requise par l'agent (connexion, dossier) : son panneau passe au-dessus de la saisie. */
  blocker: AgentBlocker | undefined
  /**
   * La carte bloque la saisie. Pas une fois un autre modèle choisi sur la carte d'un modèle refusé
   * (spec v5 de la fiche 323, états 3 et 4) : un nouveau message part avec lui et ferme la carte.
   */
  inputBlocked: boolean
  /** Ce modèle choisi depuis le refus, s'il y en a un (spec v5). */
  chosenModel: string | undefined
  /** Le mode courant est un mode plan (`isPlanMode`) : la zone de saisie le montre (fiche 098). */
  planMode: boolean
  /** Mode où mène Maj+Tab depuis un mode plan, s'il n'en est pas un lui-même (ligne de rappel). */
  nextModeName: string | undefined
}

/** Mode plan courant, et le mode suivant (Maj+Tab) s'il permet d'en sortir. */
function planState(
  mode: SessionControl | undefined
): Pick<ComposerView, 'planMode' | 'nextModeName'> {
  const option = (value: unknown) => mode?.options.find((o) => o.value === value)
  const current = option(mode?.currentValue)
  const planMode =
    !!mode && isPlanMode({ id: String(mode.currentValue), name: current?.name ?? '' })
  const next = planMode && mode ? option(nextOption(mode)) : undefined
  const leaves = next && !isPlanMode({ id: next.value, name: next.name })
  return { planMode, nextModeName: leaves ? next.name : undefined }
}

/**
 * Modèle choisi depuis la carte d'un modèle refusé au message (indisponible, quota épuisé) : son
 * nom, s'il diffère du modèle refusé (spec v5 de la fiche 323).
 */
export function chosenAfterRefusal(
  blocker: AgentBlocker | undefined,
  control: SessionControl | undefined
): string | undefined {
  if (blocker?.kind !== 'auth' || !blocker.atTurn) return undefined
  const model = blocker.model
  if (!model || (!model.unavailable && !model.quota) || !control) return undefined
  if (control.currentValue === model.id) return undefined
  return control.options.find((o) => o.value === control.currentValue)?.name
}

/**
 * `settings` : le profil de la conversation, dont le nom est connu avant le premier état de l'agent ;
 * pendant le démarrage, la barre dit son nom plutôt que « Agent » (chasse 1.4, n° 16).
 */
export function composerView(
  snapshot: AgentSnapshot | null,
  settings?: { profileId: string; profiles: readonly { id: string; label: string }[] } | null
): ComposerView {
  const known = settings?.profiles.find((p) => p.id === settings.profileId)?.label
  const status = snapshot?.status ?? 'idle'
  const busy = status === 'busy'
  const controls = snapshot?.controls ?? []
  const modeControl = controls.find((c) => c.category === 'mode' && c.type === 'select')
  const modelControl = modelControlOf(controls)
  const named = snapshot?.info.agentName ?? snapshot?.info.profileLabel ?? known
  const agentLabel = named ?? i18next.t('composer.agent')
  const profileLabel = snapshot?.info.profileLabel ?? agentLabel
  const blocker = status === 'needs-action' ? snapshot?.blocker : undefined
  const chosen = chosenAfterRefusal(blocker, modelControl)
  return {
    status,
    busy,
    canSendNow: status === 'ready' || busy || status === 'exited' || status === 'error' || !!chosen,
    locked: busy || status === 'starting',
    queued: snapshot?.queued ?? [],
    controls,
    modeControl,
    modelControl,
    modelToChoose: modelControl?.currentMissing === true,
    agentName: named ?? i18next.t('composer.theAgent'),
    agentLabel,
    profileLabel,
    blocker,
    inputBlocked: !!blocker && !chosen,
    chosenModel: chosen,
    ...planState(modeControl)
  }
}
