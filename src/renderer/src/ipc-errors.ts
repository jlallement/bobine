import i18next from 'i18next'
import { messageOf } from '@shared/errors'
import { KEYCHAIN_TIMEOUT_ERROR, REFUSAL_NOTICE } from '@shared/agent'
import { READ_ONLY_ERROR } from '@shared/profile'

/**
 * Message d'une erreur venue du main par l'IPC, sans ce qu'Electron met devant
 * (« Error invoking remote method 'canal': Error: ») : seule la cause reste.
 */
export function ipcErrorText(error: unknown): string {
  const text = messageOf(error)
  // Refus de la lecture seule (fiche 196) : dit dans la langue de l'interface.
  if (text.includes(READ_ONLY_ERROR)) return i18next.t('profile.readOnly.refusedShort')
  return (
    text
      // Nom de l'erreur, quel qu'il soit (`TypeError`, `AgentTimeout`… fiche 253).
      .replace(/^Error invoking remote method '[^']+': ([A-Z]\w*: )?/, '')
      .replace(`${KEYCHAIN_TIMEOUT_ERROR}: `, '')
      .replace(`${REFUSAL_NOTICE}: `, '')
  )
}

/** Un refus attendu, où rien n'est cassé : dit en avertissement (fiche 316). */
export function isRefusalNotice(error: unknown): boolean {
  return messageOf(error).includes(REFUSAL_NOTICE)
}

/** Le trousseau macOS n'a pas répondu à temps (fiche 207) : la clé saisie est gardée, à réessayer. */
export function isKeychainTimeout(error: unknown): boolean {
  return messageOf(error).includes(KEYCHAIN_TIMEOUT_ERROR)
}
