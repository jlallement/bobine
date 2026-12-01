import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RevertOutcome } from '@shared/changes'
import { openOutcomeNote } from '@shared/file-links'
import { ipcErrorText } from '../../ipc-errors'
import type { ChangesScope } from './TurnScope'

/** Pourquoi une modification n'a pas été annulée (le fil le dit aussi). */
const REVERT_FAILURES = ['conflict', 'outside', 'failed'] as const
const isRevertFailure = (outcome: RevertOutcome): outcome is (typeof REVERT_FAILURES)[number] =>
  (REVERT_FAILURES as readonly RevertOutcome[]).includes(outcome)

/**
 * Ouvrir, montrer dans le Finder et annuler une modification de l'onglet Modifications (fiches 043,
 * 071). Fiche 320 : l'annulation porte sur le choix affiché (« Ce tour » : l'état d'avant le tour),
 * et chaque choix a ses fichiers « remis » (N2).
 */
export function useChangeActions(conversationId: string, scope: ChangesScope, refresh: () => void) {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  // « Annuler cette modification » (fiche 043) : confirmation en place, puis fichiers remis en état.
  const [reverting, setReverting] = useState<string | null>(null)
  const [revertedBy, setRevertedBy] = useState<Record<string, ReadonlySet<string>>>({})
  const reverted = revertedBy[scope] ?? new Set<string>()
  const act = (action: 'open' | 'reveal', path: string) => {
    setError(null)
    setNote(null)
    if (action === 'reveal') {
      window.api.changes
        .reveal(conversationId, path)
        .catch((e: unknown) => setError(ipcErrorText(e)))
      return
    }
    // Un fichier qui peut s'exécuter est montré dans le Finder au lieu d'être ouvert (fiche 071).
    window.api.changes
      .open(conversationId, path)
      .then((outcome) => setNote(openOutcomeNote(outcome) ?? null))
      .catch((e: unknown) => setError(ipcErrorText(e)))
  }
  const revert = (path: string) => {
    setReverting(null)
    setError(null)
    window.api.changes
      .revert(conversationId, path, scope)
      .then((outcome) => {
        if (outcome === 'restored' || outcome === 'unchanged') {
          setRevertedBy((all) => ({ ...all, [scope]: new Set(all[scope]).add(path) }))
        } else setError(isRevertFailure(outcome) ? t(`changes.revertFailed.${outcome}`) : outcome)
        refresh()
      })
      .catch((e: unknown) => setError(ipcErrorText(e)))
  }
  return { error, setError, note, reverting, setReverting, reverted, act, revert }
}
