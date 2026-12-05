/**
 * Rangement des travaux du fil (fiche 264, `workLayout`), calculé une fois par `Transcript` et lu
 * par les cartes, sans que chaque carte ne relise le fil à chaque morceau de réponse (revue QA).
 */
import { createContext } from 'react'
import type { WorkLayout } from '@shared/work-groups'

export const WorkLayoutContext = createContext<WorkLayout | undefined>(undefined)
