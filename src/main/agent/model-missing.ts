/**
 * Modèle courant absent de la liste que l'agent annonce (fiche 314) : l'agent choisit son modèle
 * au `session/new` (ou le change par `config_option_update`), mais rien ne garantit qu'il soit
 * dans les `options` de son propre réglage (OpenCode configuré avec un seul fournisseur interne :
 * `gpt-5.6`, inconnu de la passerelle). L'app le dit une fois par valeur, sans jamais choisir à la
 * place de l'utilisateur. Rien de propre à un agent : seul un réglage de catégorie `model` compte
 * (Bob n'en a pas).
 */
import type { AgentEvent, SessionControl } from '@shared/agent'
import type { AgentProfile } from './profiles'
import { modelControl } from '@shared/models'
import { missingModel } from './session-controls'
import { t } from 'i18next'

/** Sujet de l'avis, pour le retirer (`notice-withdrawn`). */
const TOPIC = 'model-missing'

/** L'hôte d'agent : réglages de la session, nom de l'agent dans l'avis, et où l'émettre. */
interface WatchHost {
  controls: readonly SessionControl[]
  profile: Pick<AgentProfile, 'label'>
  emit: (event: AgentEvent) => void
  /** Statut de l'agent : en plein tour, l'avis dit que le prochain message attendra. */
  status?: string
}

export class ModelMissingWatch {
  /** Valeur déjà signalée ; oubliée dès qu'un modèle proposé est en place. */
  private noticed: string | undefined
  /**
   * Premier relevé depuis la création ou `reset()` : le fil, lui, est gardé ; un avis d'avant
   * (agent relancé, fil rouvert) est retiré si plus rien ne manque (seconde revue, fiche 314).
   */
  private first = true

  private readonly host: (() => WatchHost) | undefined

  /** `host` : relu à chaque fois (réglages courants de la session). */
  constructor(host?: () => WatchHost) {
    this.host = host
  }

  private controls(): readonly SessionControl[] {
    return this.host?.().controls ?? []
  }

  /**
   * Réglages de la session relus : l'avis part s'il est dû, ou est retiré si le modèle est
   * maintenant proposé (hôte d'agent). `true` : plus rien à choisir après un avis (la file repart).
   */
  check(): boolean {
    const host = this.host?.()
    if (!host) return false
    const before = this.noticed
    const midTurn = host.status === 'busy'
    for (const event of this.note(host.controls, host.profile.label, midTurn)) host.emit(event)
    return before !== undefined && this.noticed === undefined
  }

  /**
   * Avis à émettre pour ces réglages : une fois par valeur absente, celui d'avant retiré ; retiré
   * aussi dès qu'un modèle proposé est en place (fiche 314, revue). Rien si rien n'a changé.
   */
  note(controls: readonly SessionControl[], agent: string, midTurn = false): AgentEvent[] {
    const missing = missingModel(controls)
    const first = this.first
    this.first = false
    // Sans réglage de modèle (Bob), rien : aucun avis de ce sujet n'a jamais pu être émis.
    if (first && missing === undefined) {
      return modelControl(controls) ? [{ type: 'notice-withdrawn', topic: TOPIC }] : []
    }
    if (missing === this.noticed) return []
    const withdrawn: AgentEvent[] =
      this.noticed === undefined ? [] : [{ type: 'notice-withdrawn', topic: TOPIC }]
    this.noticed = missing
    if (missing === undefined) return withdrawn
    return [
      ...withdrawn,
      {
        type: 'notice',
        level: 'warning',
        // En plein tour, le tour en cours finit : c'est le prochain message qui attendra (I8).
        message: {
          key: midTurn ? 'agentHost.modelMissingMidTurn' : 'agentHost.modelMissing',
          params: { agent, model: missing }
        },
        topic: TOPIC,
        action: 'choose-model'
      }
    ]
  }

  /** Un modèle reste à choisir : la file attend. */
  pending(): boolean {
    return missingModel(this.controls()) !== undefined
  }

  /** Avant un message : refusé tant que le modèle est à choisir. */
  assertChosen(): void {
    const missing = missingModel(this.controls())
    if (missing !== undefined) throw new Error(t('agentHost.modelToChoose', { model: missing }))
  }

  /** Nouvel agent, nouvelle session : tout est redit. */
  reset(): void {
    this.noticed = undefined
    this.first = true
  }
}
