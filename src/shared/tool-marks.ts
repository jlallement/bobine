/**
 * Marques que le main pose sur un appel d'outil d'après le profil de l'agent, lues par le fil :
 * sous-agent (fiche 140) et skill ouvert (fiche 296), gardées d'une mise à jour à l'autre. Sortie
 * de `transcript.ts` (taille bornée, fiche 089).
 */
import { withSkill } from './office-skills'
import { withSubagent } from './subagent'
import type { Subagent } from './subagent'

export function withToolMarks(
  update: { rawInput?: unknown; _meta?: Record<string, unknown> | null },
  previous?: { subagent?: Subagent | undefined; skill?: string | undefined }
): { subagent?: Subagent; skill?: string } {
  return { ...withSubagent(update, previous?.subagent), ...withSkill(update, previous?.skill) }
}
