/**
 * Canaux IPC des skills Office (fiche 296), sortis de `ipc.ts` (taille bornée, fiche 089) : le
 * contrat `IpcInvokeContract` les reprend (`extends`), `IPC_CHANNELS` aussi. Aucun chemin ni texte
 * venu du renderer : l'état, et une cible choisie dans une liste fermée.
 */
import type { OfficeOpenTarget, OfficeSkillsStatus } from './office-skills'

export interface OfficeSkillsIpcContract {
  /**
   * État de la ligne « Skills Office » ; vérifie les outils (Python dédié lancé une fois) quand les
   * skills sont activés : à l'ouverture de la page et sur « Vérifier ».
   */
  'officeSkills:status': { args: []; result: OfficeSkillsStatus }
  /**
   * « Afficher dans le Finder » (dossier des outils), « Licences » (texte livré), « python.org »
   * (page de téléchargement, dans le navigateur) ; rend `false` si rien ne s'est ouvert.
   */
  'officeSkills:open': { args: [target: OfficeOpenTarget]; result: boolean }
}

export const OFFICE_SKILLS_CHANNELS = ['officeSkills:status', 'officeSkills:open'] as const
