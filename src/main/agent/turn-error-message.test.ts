import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RequestError } from '../../shared/acp-sdk.mts'
import { parseTrace } from './acp-trace'
import { noticeText, turnErrorNotice } from '../../shared/transcript-notice'
import { errorMessage } from './process-utils'
import { classifyTurnFailure } from './turn-failure'

/**
 * Essai gratuit terminé (fiche 352) : la réponse réelle de Bob 2.1.0 au premier message, rejouée
 * depuis sa trace (relevé du 2026-12-10), donne un avis qui dit quoi faire, sans « Réessayer ».
 */
const TRACE = join(__dirname, '__traces__/bob-2.1.0/essai-gratuit-expire-au-tour.ndjson')

function recordedRefusal(): RequestError {
  const { lines } = parseTrace(readFileSync(TRACE, 'utf8'))
  for (const line of lines) {
    const msg = line.msg as { error?: { code: number; message: string; data?: unknown } }
    if (line.from === 'agent' && msg.error) {
      return new RequestError(msg.error.code, msg.error.message, msg.error.data)
    }
  }
  throw new Error('Trace sans refus')
}

/** Espaces fines insécables de la typographie française (fiche 074) remises en espaces. */
const plain = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ')

describe('essai gratuit terminé au tour (fiche 352)', () => {
  it('trace réelle : ce qu’il faut faire, puis la réponse de l’agent telle quelle', () => {
    const error = recordedRefusal()
    expect(error.code).toBe(-32603)
    const notice = turnErrorNotice(errorMessage(error))
    expect(notice.kind === 'notice' && notice.action).toBe(undefined)
    expect(notice.kind === 'notice' && plain(noticeText(notice))).toBe(
      'Essai gratuit terminé chez l’agent : « Your Free trial has expired — You have reached the ' +
        'end of your free trial period. Upgrade your plan to continue. ». Un abonnement est ' +
        'nécessaire pour continuer ; votre message n’a pas été traité, réessayer n’y changera rien.'
    )
  })

  it('jamais réessayé : attendre ne change rien', () => {
    expect(classifyTurnFailure(recordedRefusal())).toBe('other')
    expect(classifyTurnFailure(new Error('internal'), 'fetch failed\nYour trial has ended.')).toBe(
      'other'
    )
  })

  it('générique : d’autres tournures d’essai terminé, aucun autre refus', () => {
    for (const text of ['Your trial has ended', 'Free trial expired.', 'the trial is over']) {
      expect(turnErrorNotice(text)).toMatchObject({
        message: { key: 'transcript.notice.errorTrial' }
      })
    }
    expect(turnErrorNotice('Budget Exceeded — over your budget allowance.')).toMatchObject({
      message: { key: 'transcript.notice.errorQuota' }
    })
    for (const text of ['Invalid or expired API key.', 'Trial run failed: tool expired']) {
      expect(turnErrorNotice(text)).toMatchObject({ message: { key: 'transcript.notice.error' } })
    }
  })
})
