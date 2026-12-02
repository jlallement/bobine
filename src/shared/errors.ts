/**
 * Refus attendu, où rien n'est cassé (fiche 316, revue C v4 V5 : « Nouveau worktree » d'un
 * sous-dossier pas encore commité) : l'interface le dit en avertissement. Ce marqueur ne sort jamais
 * du main ni de l'IPC dans un texte lu : `messageOf` le retire (ni l'agent, ni le journal, ni
 * l'écran ne le voient) ; seul `isRefusalNotice` le lit.
 */
export const REFUSAL_NOTICE = 'BOBINE_REFUSAL'

/** Message brut d'une erreur, marqueurs compris. */
export function rawMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Message d'une erreur levée : son `message` si c'est une `Error`, sinon la valeur en texte. */
export function messageOf(error: unknown): string {
  return rawMessageOf(error).replace(`${REFUSAL_NOTICE}: `, '')
}
