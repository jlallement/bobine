/**
 * Message de l'app en préparation chez l'hôte (fiche 303, 317) : un lot de la file d'attente ou une
 * réponse tardive, lancé mais pas encore parti. « Relancer » pendant sa préparation le rend à
 * l'hôte suivant (`take`) ; il ne part alors plus d'ici (`claim` le dit au moment de l'envoi).
 */
import type { QueuedMessage } from '@shared/agent'

interface Flight {
  messages: QueuedMessage[]
  taken: boolean
}

export class InFlight {
  private current: Flight | undefined

  /**
   * Lance ces messages : rend `claim`, à appeler au moment de l'envoi (ou de l'échec) ; `false` si
   * le lot a été rendu à l'hôte suivant entre-temps.
   */
  launch(messages: QueuedMessage[]): () => boolean {
    const flight: Flight = { messages, taken: false }
    this.current = flight
    return () => {
      if (this.current === flight) this.current = undefined
      return !flight.taken
    }
  }

  /** Le lot en préparation, retiré pour l'hôte suivant (« Relancer ») ; vide s'il n'y en a pas. */
  take(): QueuedMessage[] {
    const flight = this.current
    this.current = undefined
    if (!flight) return []
    flight.taken = true
    return flight.messages
  }
}
