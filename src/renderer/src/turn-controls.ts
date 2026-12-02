import { createContext } from 'react'
import type { CostCapAnswer } from '@shared/agent'
import type { TurnLimitAnswer } from '@shared/turn-limit'
import type { MemoryDecisionResult } from '@shared/memory'

/**
 * Ce que les cartes du fil peuvent faire du tour en cours (fiche 157), fourni par `App` autour du
 * fil : interrompre une commande sans sortie (comme ■), répondre à la carte du plafond. Sans
 * fournisseur (fils des sous-agents, essais), rien n'est proposé.
 */
export interface TurnControls {
  /** L'agent travaille : une commande en cours peut être signalée. */
  busy: boolean
  /** Arrête la réponse de l'agent (`session/cancel`), comme ■. */
  cancel: () => void
  /** Délai sans sortie avant de signaler une commande (ms). */
  stalledAfterMs: number
  /** Réponse à la carte « Plafond atteint ». */
  answerCostCap: (itemId: number, answer: CostCapAnswer) => void
  /** Réponse à la carte « limite d'étapes » (fiche 209). */
  answerTurnLimit: (itemId: number, answer: TurnLimitAnswer) => void
  /** Cartes « Retenir ce souvenir ? » (fiche 182). */
  memory?: MemoryControls
  /** Redémarre l'agent de la conversation, comme le menu ⚙ (avis d'outils apparus, fiche 241). */
  restartAgent?: () => void
  /**
   * Bouton « Choisir un modèle » d'un avis de modèle (chasse de la 1.4) : présent quand la
   * conversation a un réglage de modèle à choisir (absent pour Bob) ; `toChoose` : aucun modèle en
   * cours, le bouton dit « Choisir un modèle » plutôt que « … un autre modèle ».
   */
  modelChoice?: { toChoose: boolean; ready: boolean; busy: boolean }
  /** Renvoie ce texte, le dernier message, après une erreur de l'agent (chasse 1.4, n° 12). */
  retryLast?: (text: string) => void
  /** Réglage du modèle de la session, et le choix d'une autre valeur (budget épuisé, chasse 1.4). */
  model?: { control: import('@shared/agent').SessionControl; pick: (value: string) => void }
}

export interface MemoryControls {
  /** Réglage « Mémoire activée » : coupée, les boutons des cartes sont grisés. */
  enabled: boolean
  /** Décision sur une carte (`force` : remplacer une version changée depuis la proposition). */
  decide: (proposalId: string, accept: boolean, force: boolean) => Promise<MemoryDecisionResult>
  /** Ouvre Réglages › Mémoire, sur un souvenir s'il est nommé. */
  open: (name?: string) => void
}

export const TurnControlsContext = createContext<TurnControls | null>(null)
