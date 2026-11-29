/**
 * Skill ouvert par OpenCode (fiche 296, relevé R2 du 2026-11-28 sur OpenCode 2.3.0, trace
 * `__traces__/opencode-2.3.0/skills-office-appel-skill.ndjson`) : `tool_call` titré « skill »,
 * `kind: "other"`, `rawInput: {}` ; puis `in_progress`, même titre, `rawInput: { id: "xlsx" }` ;
 * fin `completed` (`rawOutput.metadata: { name, directory }`). Aucune demande d'autorisation.
 *
 * Sans alias ni import de valeur : la sonde peut le charger sous Node.
 */
import type { SkillCallSource } from './adapters'

/** Nom acceptable : court, sans espace ni caractère spécial (même règle que la marque). */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

export const OPENCODE_SKILL_CALLS: SkillCallSource = {
  id: 'opencode-skill',
  skillOf(title, kind, rawInput) {
    if (title !== 'skill' || (kind !== undefined && kind !== 'other')) return undefined
    if (typeof rawInput !== 'object' || rawInput === null) return undefined
    const id: unknown = (rawInput as Record<string, unknown>)['id']
    return typeof id === 'string' && NAME.test(id) ? id : undefined
  }
}
