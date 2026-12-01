import { describe, expect, it } from 'vitest'
import { methods } from '../../shared/acp-sdk.mts'
import { initialize, withMockAgent } from '../../mock-agent/testing.mts'
import { sendControl } from './initial-controls'

const CWD = '/tmp/projet'

/**
 * Forme envoyée par `session/set_config_option` (fiche 315) : depuis le schéma ACP 1.35 (SDK
 * 2.12), un agent refuse une chaîne pour un réglage booléen (`{ type: 'boolean', value: 'on' }`)
 * au lieu de la lire comme l'identifiant d'une valeur. L'app envoie un booléen avec
 * `type: 'boolean'`, une chaîne sans `type`.
 */
describe('sendControl (fiche 315)', () => {
  it('booléen et liste acceptés par un agent du SDK 2.12', async () => {
    await withMockAgent({ scenario: 'demo' }, async (ctx) => {
      await initialize(ctx)
      const session = await ctx.buildSession(CWD).start()
      const request = { sessionId: session.sessionId, fromModes: false }
      const verbose = await sendControl({ agent: ctx }, { ...request, id: 'verbose', value: true })
      expect(verbose?.find((o) => o.id === 'verbose')).toMatchObject({ currentValue: true })
      const model = await sendControl(
        { agent: ctx },
        { ...request, id: 'model', value: 'factice-precis' }
      )
      expect(model?.find((o) => o.id === 'model')).toMatchObject({ currentValue: 'factice-precis' })
      session.dispose()
    })
  })

  it('sentinelle du SDK : une chaîne pour un réglage booléen est refusée (schéma 1.35)', async () => {
    await withMockAgent({ scenario: 'demo' }, async (ctx) => {
      await initialize(ctx)
      const session = await ctx.buildSession(CWD).start()
      // Sentinelle du SDK : échoue si une version future laisse passer cette forme.
      // Seul le code compte ; le détail du refus est interne au SDK.
      await expect(
        ctx.request(methods.agent.session.setConfigOption, {
          sessionId: session.sessionId,
          configId: 'verbose',
          type: 'boolean',
          value: 'on'
        } as never)
      ).rejects.toMatchObject({ code: -32602 })
      session.dispose()
    })
  })
})
