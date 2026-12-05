import { ArrowUp, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { RuleFileView } from '@shared/rules'
import type { ConversationAppTools, McpAgentView } from '@shared/mcp'
import type {
  AgentConfigureRequest,
  AgentSettingsView,
  AgentStatus,
  ControlValue,
  SessionControl
} from '@shared/agent'
import type { ConversationUsage } from '@shared/usage'
import type { UsageActions } from '../../useTurnGuards'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { ComposerFocus, ItemText, ModeChip, SessionSettingsMenu, Tip } from '../common/Menus'
import { AgentMenu } from './AgentMenu'
import { ModelChip } from '../common/ModelMenu'
import {
  ChipPlaceholder,
  StartingSettingsButton,
  useRememberChipWidths,
  useReservedWidths
} from './chip-slots'
import { AttachButton } from './AttachButton'
import { UsageMeter } from './UsageMeter'
import { foldText, useBarFold } from './useBarFold'
import { RoundtableIcon } from '../roundtable/RoundtableIcon'

interface Props {
  settings: AgentSettingsView | null
  /** Profil de l'agent de la conversation, connu dès le premier instant (puces réservées, F11). */
  profileId: string | undefined
  /** Pas encore d'état de l'agent (conversation qui s'ouvre). */
  pending: boolean
  status: AgentStatus
  /** Action requise par l'agent : pièces jointes et capture désactivées. */
  blocked: boolean
  /** Réponse ou démarrage en cours : pas d'agent à changer. */
  locked: boolean
  canSend: boolean
  /** Texte ou pièces jointes : le bouton d'envoi reste pendant une réponse (file d'attente). */
  hasContent: boolean
  controls: SessionControl[]
  modeControl: SessionControl | undefined
  /** Espace Discussion (fiche 224) : la puce de mode reste dans les réglages de la session. */
  hideMode?: boolean | undefined
  modelControl: SessionControl | undefined
  /** Demande d'ouvrir la liste des modèles (modèle à choisir, fiche 314). */
  modelAsk?: number
  /**
   * Modèle refusé au message (chasse 1.4, F5) : la puce reste utilisable malgré la carte, et son
   * choix passe par `onPickModel` (même question que la carte si des outils avaient tourné).
   */
  modelRefused?: boolean
  onPickModel?: (id: string, value: ControlValue) => void
  agentLabel: string
  usage: ConversationUsage | undefined
  /** Compaction en un clic, plafond de coût (fiche 157). */
  usageActions?: UsageActions
  conversationId: string | undefined
  /** Conversation encore vide : rien à transmettre, pas de « Continuer avec » (fiche 108). */
  fresh: boolean
  onPickFiles: () => void
  /** Capture d'une zone de l'écran (fiche 062), si l'app la propose. */
  onCaptureScreen: (() => void) | undefined
  onCancel: () => void
  onConfigure: (request: AgentConfigureRequest) => void
  /** Rend le focus à la zone de saisie, après un choix dans un menu de la barre (fiche 092). */
  onFocusInput: () => void
  onSetControl: (id: string, value: ControlValue) => void
  onLoadRules: (() => Promise<RuleFileView[]>) | undefined
  onOpenRule: ((rule: RuleFileView) => void) | undefined
  onLoadMcp: (() => Promise<McpAgentView | undefined>) | undefined
  onLoadAppTools: (() => Promise<ConversationAppTools>) | undefined
  onOpenMcpSettings: ((tab?: string) => void) | undefined
  /** Réglages › Consommation (fiche 137), depuis le détail de la puce de consommation. */
  onOpenUsage: (() => void) | undefined
  onRestart: () => void
  /** Tour de table (fiche 285) : le bouton qui fait passer la question en tour de table. */
  roundtable?: { active: boolean; blocked?: boolean; onToggle: () => void }
}

/**
 * Barre sous la zone de saisie (sortie de `Composer`, fiche 089) : joindre, capturer, mode,
 * réglages de la session, consommation, modèle, agent, puis arrêter ou envoyer. Le dossier et la
 * branche sont sous la zone de saisie (`ComposerContext`) ; faute de place, la barre se replie une
 * étape après l'autre (`useBarFold`, fiche 092).
 */
export function ComposerBar(props: Props) {
  const { t } = useTranslation()
  const { settings, status, agentLabel } = props
  const busy = status === 'busy'
  const toChoose = status === 'ready' && props.modelControl?.currentMissing === true
  const sendLabel = toChoose
    ? t('composer.send.chooseModel')
    : busy
      ? t('composer.send.queued')
      : t('composer.send.now')
  const [bar, fold] = useBarFold()
  // Agent qui démarre (ou pas encore d'état) : la place de ses puces est gardée (fiche 185, F11).
  const starting = props.pending || status === 'starting'
  const reserved = useReservedWidths(props.profileId, starting)
  useRememberChipWidths(
    bar,
    props.profileId,
    status === 'ready',
    `${String(props.modeControl?.currentValue)}|${String(props.modelControl?.currentValue)}`
  )
  // Réglages de la session : leur bouton, ou (saisie étroite, fiche 276) un sous-menu de 📎. Le
  // bouton reste dans la page, caché par le CSS, pour que la mesure du repli le voie.
  // Grisé pendant le démarrage, avec sa raison (relecture I6).
  const startingReason = t('composer.startingReason')
  // Pendant un tour, mode, modèle et agent sont grisés : ils disent pourquoi (fiche 325).
  const busyReason = busy ? t('composer.busyReason') : undefined
  // Revue B (m2, I12) : la même raison, courte, pour les trois puces.
  const agentReason = busy ? busyReason : status === 'starting' ? startingReason : undefined
  const sessionSettings = (asSub: boolean) =>
    starting && !asSub ? (
      <StartingSettingsButton label={t('sessionSettings.label')} reason={startingReason} />
    ) : (
      <SessionSettingsMenu
        controls={props.controls}
        agentLabel={agentLabel}
        disabled={status !== 'ready'}
        onSetControl={props.onSetControl}
        {...(props.onLoadRules ? { onLoadRules: props.onLoadRules } : {})}
        {...(props.onOpenRule ? { onOpenRule: props.onOpenRule } : {})}
        {...(props.onLoadMcp ? { onLoadMcp: props.onLoadMcp } : {})}
        {...(props.onLoadAppTools ? { onLoadAppTools: props.onLoadAppTools } : {})}
        {...(props.onOpenMcpSettings ? { onOpenMcpSettings: props.onOpenMcpSettings } : {})}
        onRestartAgent={props.onRestart}
        asSub={asSub}
      />
    )
  return (
    <ComposerFocus.Provider value={props.onFocusInput}>
      <div
        className="composer-bar"
        ref={bar}
        data-fold={foldText(fold.steps)}
        {...(fold.wrapped ? { 'data-wrapped': '' } : {})}
        // Sans capture d'écran, 📎 reste un bouton simple : les réglages gardent leur bouton.
        {...(props.onCaptureScreen ? {} : { 'data-no-capture': '' })}
        data-testid="composer-bar"
      >
        <AttachButton
          folded={fold.steps.has('capture')}
          disabled={props.blocked}
          onPickFiles={props.onPickFiles}
          onCaptureScreen={props.onCaptureScreen}
          {...(fold.steps.has('options') && props.onCaptureScreen
            ? {
                extra: (
                  <>
                    {props.roundtable && <RoundtableMenuItem {...props.roundtable} />}
                    {sessionSettings(true)}
                  </>
                )
              }
            : {})}
        />
        {props.roundtable && (
          // Replié avec les réglages de la session (niveau 4, dans le menu de 📎) : toujours dans la
          // page, caché par le CSS, pour que la mesure du repli compte sa largeur.
          <span className="roundtable-toggle-slot">
            <Tip
              label={t(
                props.roundtable.blocked
                  ? 'roundtable.command.running'
                  : 'roundtable.command.button'
              )}
            >
              <button
                type="button"
                className="chip icon-chip roundtable-toggle"
                aria-pressed={props.roundtable.active}
                aria-label={t('roundtable.command.button')}
                // Un tour en cours : désactivé, l'infobulle dit pourquoi (B11).
                aria-disabled={props.roundtable.blocked || undefined}
                onClick={props.roundtable.blocked ? undefined : props.roundtable.onToggle}
                data-testid="roundtable-toggle"
              >
                <RoundtableIcon size={16} />
              </button>
            </Tip>
          </span>
        )}
        {props.modeControl && !props.hideMode ? (
          <ModeChip
            control={props.modeControl}
            disabled={status !== 'ready'}
            reason={busyReason}
            onSetControl={props.onSetControl}
          />
        ) : (
          <ChipPlaceholder width={reserved.mode} text={reserved.modeText} reason={startingReason} />
        )}
        <span className="session-settings-slot">{sessionSettings(false)}</span>
        <span className="grow" />
        {/* D'un tenant : sur deux lignes (niveau 4), ce bloc forme la seconde. */}
        <div className="composer-bar-end">
          <UsageMeter
            usage={props.usage}
            agentLabel={agentLabel}
            compact={fold.steps.has('percent')}
            {...(chosenModel(props.modelControl) ? { model: chosenModel(props.modelControl) } : {})}
            {...(props.usageActions ? { actions: props.usageActions } : {})}
            {...(props.onOpenUsage ? { onOpenUsage: props.onOpenUsage } : {})}
          />
          {props.modelControl ? (
            <ModelChip
              control={props.modelControl}
              disabled={status !== 'ready' && !(status === 'needs-action' && props.modelRefused)}
              reason={busyReason}
              onSetControl={props.onPickModel ?? props.onSetControl}
              {...(props.modelAsk ? { openRequest: props.modelAsk } : {})}
            />
          ) : (
            <ChipPlaceholder
              width={reserved.model}
              text={reserved.modelText}
              fallback={t('sidebar.status.starting')}
              reason={startingReason}
            />
          )}
          {settings && (
            <AgentMenu
              settings={settings}
              label={agentLabel}
              disabled={props.locked}
              reason={props.locked ? agentReason : undefined}
              {...(props.conversationId && !props.fresh
                ? { conversationId: props.conversationId }
                : {})}
              onConfigure={props.onConfigure}
            />
          )}
          {busy && (
            <Tip label={t('composer.stop')} command="stop">
              <button
                type="button"
                className="send-button stop"
                // Nom accessible : l'icône seule n'en donne pas (computer use, fiche 206).
                aria-label={t('shortcuts.menu.stop')}
                onClick={props.onCancel}
                data-testid="stop"
              >
                <Square size={13} fill="currentColor" />
              </button>
            </Tip>
          )}
          {(!busy || props.hasContent) && (
            <Tip label={sendLabel}>
              <button
                type="submit"
                // Modèle à choisir (fiche 314) : rien ne partira, le bouton ouvre la liste des modèles.
                className={`send-button${toChoose ? ' to-choose' : ''}`}
                // L'infobulle n'est qu'une description : le nom accessible, pour VoiceOver (fiche 304).
                aria-label={sendLabel}
                disabled={!props.canSend}
                data-testid="send"
              >
                <ArrowUp size={18} strokeWidth={2.4} />
              </button>
            </Tip>
          )}
        </div>
      </div>
    </ComposerFocus.Provider>
  )
}

/** Modèle choisi dans le réglage de modèle (avant le premier envoi, fiche 266). */
function chosenModel(
  control: SessionControl | undefined
): { value: string; name: string } | undefined {
  if (control?.type !== 'select') return undefined
  return control.options.find((o) => o.value === control.currentValue)
}

/** Le bouton du tour de table, replié dans le menu de 📎 quand la barre manque de place. */
function RoundtableMenuItem(props: { active: boolean; blocked?: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  return (
    <Dropdown.CheckboxItem
      className="menu-item"
      checked={props.active}
      disabled={props.blocked}
      onSelect={props.onToggle}
      data-testid="attach-roundtable"
    >
      <RoundtableIcon size={16} className="menu-icon" />
      <ItemText title={t('roundtable.command.tag')} />
    </Dropdown.CheckboxItem>
  )
}
