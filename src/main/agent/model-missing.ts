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
import { missingModel } from './session-controls'
import { t } from 'i18next'

/** L'hôte d'agent : le nom de l'agent dans l'avis, et où l'émettre. */
interface WatchHost {
  profile: Pick<AgentProfile, 'label'>
  emit: (event: AgentEvent) => void
}

export class ModelMissingWatch {
  /** Valeur déjà signalée ; oubliée dès qu'un modèle proposé est en place. */
  private noticed: string | undefined

  private readonly controls: () => readonly SessionControl[]
  private readonly host: WatchHost | undefined

  constructor(controls: () => readonly SessionControl[] = () => [], host?: WatchHost) {
    this.controls = controls
    this.host = host
  }

  /** Réglages de la session relus : l'avis part s'il est dû (hôte d'agent). */
  check(): void {
    const notice = this.host && this.note(this.controls(), this.host.profile.label)
    if (notice) this.host?.emit(notice)
  }

  /** Avis à émettre pour ces réglages, une fois par valeur absente ; `undefined` sinon. */
  note(controls: readonly SessionControl[], agent: string): AgentEvent | undefined {
    const missing = missingModel(controls)
    if (missing === this.noticed) return undefined
    this.noticed = missing
    if (missing === undefined) return undefined
    return {
      type: 'notice',
      level: 'warning',
      message: { key: 'agentHost.modelMissing', params: { agent, model: missing } }
    }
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
  }
}
