import { describe, expect, it } from 'vitest'
import type { AgentEvent } from './agent'
import { emptyTranscript, reduceTranscript, type TranscriptItem } from './transcript'
import { withoutCardedRefusal } from './transcript-notice'

/**
 * Avis d'un message refusé (fiches 210, 259) : vrai jusqu'à la réponse suivante de l'agent. D6 de
 * l'exploration du 2026-11-19 : « … pas connecté à son fournisseur » restait affiché après la
 * connexion, quand le tour suivant était refusé pour une autre raison.
 */
const refused = (key: 'agentHost.modelAuthRefused' | 'agentHost.modelUnavailable'): AgentEvent => ({
  type: 'notice',
  level: 'warning',
  message: { key, params: { agent: 'OpenCode', model: 'GPT' } },
  refusal: true
})

const notices = (events: AgentEvent[]) =>
  events
    .reduce(reduceTranscript, emptyTranscript)
    .items.flatMap((i) => (i.kind === 'notice' ? [i.message?.key ?? i.text] : []))

const user: AgentEvent = { type: 'user-message', text: 'Ajoute un test' }

describe('avis d’un refus au tour (fiche 259)', () => {
  it('remplacé par l’avis d’un nouveau refus : un seul à la fois', () => {
    expect(
      notices([user, refused('agentHost.modelAuthRefused'), refused('agentHost.modelUnavailable')])
    ).toEqual(['agentHost.modelUnavailable'])
  })

  it('retiré quand l’agent répond (tour fini)', () => {
    expect(
      notices([
        user,
        refused('agentHost.modelAuthRefused'),
        { type: 'turn-end', stopReason: 'end_turn' }
      ])
    ).toEqual([])
  })

  it('retiré par une autre erreur du tour, qui dit la sienne', () => {
    expect(
      notices([
        user,
        refused('agentHost.modelAuthRefused'),
        { type: 'turn-error', message: 'boum' }
      ])
    ).toEqual(['transcript.notice.error'])
  })

  it('les autres avis ne bougent pas', () => {
    const other: AgentEvent = { type: 'notice', level: 'info', message: 'Contexte compacté' }
    expect(
      notices([
        other,
        user,
        refused('agentHost.modelAuthRefused'),
        { type: 'turn-end', stopReason: 'end_turn' },
        { type: 'notice', level: 'warning', message: 'Sans marque' },
        { type: 'turn-end', stopReason: 'end_turn' }
      ])
    ).toEqual(['Contexte compacté', 'Sans marque'])
  })

  it('l’élément du fil garde la marque (fil relu après un redémarrage)', () => {
    const state = [user, refused('agentHost.modelUnavailable')].reduce(
      reduceTranscript,
      emptyTranscript
    )
    expect(state.items.at(-1)).toMatchObject({ kind: 'notice', refusal: true })
  })
})

describe('avis d’un refus et sa carte (fiche 267, revue UX)', () => {
  const items = [user, refused('agentHost.modelUnavailable')].reduce(
    reduceTranscript,
    emptyTranscript
  ).items
  const card = {
    status: 'needs-action' as const,
    blocker: { kind: 'auth' as const, methods: [], authenticating: false, atTurn: true as const }
  }
  it('pas d’avis en double tant que la carte est à l’écran', () => {
    expect(withoutCardedRefusal(items, card).some((i) => i.kind === 'notice')).toBe(false)
    expect(withoutCardedRefusal(items, card).some((i) => i.kind === 'user')).toBe(true)
  })
  it('carte partie : l’avis reste jusqu’à la réponse suivante', () => {
    expect(withoutCardedRefusal(items, { status: 'busy' }).some((i) => i.kind === 'notice')).toBe(
      true
    )
  })
})

describe('avis de l’interface redonné (recette de la rc.3)', () => {
  const local = (message: string, extra: Partial<Extract<AgentEvent, { type: 'notice' }>> = {}) =>
    ({ type: 'notice', level: 'error', message, local: true, ...extra }) as AgentEvent
  const shown = (events: AgentEvent[]) =>
    events
      .reduce(reduceTranscript, emptyTranscript)
      .items.flatMap((i) => (i.kind === 'notice' ? [`${i.level}|${i.title ?? ''}|${i.text}`] : []))

  it('le même avis dans le tour : seul le plus récent remplacé, en bas', () => {
    expect(shown([user, local('x'), local('y'), local('x')])).toEqual(['error||y', 'error||x'])
  })

  it('niveau ou titre différent : un autre avis ; un tour précédent garde le sien', () => {
    expect(
      shown([
        user,
        local('x', { title: 'Contexte' }),
        local('x'),
        local('x', { level: 'info' }),
        local('x', { title: 'Contexte' })
      ])
    ).toEqual(['error||x', 'info||x', 'error|Contexte|x'])
    expect(shown([user, local('x'), user, local('x')])).toEqual(['error||x', 'error||x'])
  })

  it('un avis de l’agent au même texte n’est jamais retiré', () => {
    const agent: AgentEvent = { type: 'notice', level: 'error', message: 'x' }
    expect(shown([user, agent, local('x'), local('x')])).toEqual(['error||x', 'error||x'])
  })
})

describe('avis retiré par sujet (fiche 314)', () => {
  const missing: AgentEvent = {
    type: 'notice',
    level: 'warning',
    message: { key: 'agentHost.modelMissing', params: { agent: 'OpenCode', model: 'gpt-5.6' } },
    topic: 'model-missing'
  }
  const other: AgentEvent = { type: 'notice', level: 'info', message: 'Autre avis' }

  it('un avis à sujet remplace ceux du même sujet (agent relancé) : jamais en double', () => {
    expect(notices([user, missing, other, missing])).toEqual([
      'Autre avis',
      'agentHost.modelMissing'
    ])
  })

  it('seuls les avis de ce sujet partent ; sans avis du sujet, rien ne change', () => {
    const withdrawn: AgentEvent = { type: 'notice-withdrawn', topic: 'model-missing' }
    expect(notices([user, missing, other, withdrawn])).toEqual(['Autre avis'])
    expect(notices([user, other, withdrawn])).toEqual(['Autre avis'])
  })
})

describe('bouton d’un avis de modèle (chasse de la 1.4)', () => {
  it('l’action de l’évènement passe à l’avis du fil', () => {
    const state = reduceTranscript(emptyTranscript, {
      type: 'notice',
      level: 'warning',
      message: { key: 'agentHost.modelMissing', params: { agent: 'OpenCode', model: 'x' } },
      action: 'choose-model'
    })
    expect(state.items[0]).toMatchObject({ kind: 'notice', action: 'choose-model' })
  })
})

describe('avis de modèle : un seul bouton, clos au choix (revue UI de la 314-fix)', () => {
  const notOffered: AgentEvent = {
    type: 'notice',
    level: 'warning',
    message: {
      key: 'agentHost.notice.modelNotOfferedNone',
      params: { wanted: 'Factice précis', agent: 'Agent factice' }
    },
    action: 'choose-model'
  }
  const missing: AgentEvent = {
    type: 'notice',
    level: 'warning',
    message: { key: 'agentHost.modelMissing', params: { agent: 'Agent factice', model: 'x' } },
    topic: 'model-missing',
    action: 'choose-model'
  }
  const run = (events: AgentEvent[]) => events.reduce(reduceTranscript, emptyTranscript).items

  it('deux avis : le bouton seulement sur le plus récent, l’autre en texte seul', () => {
    const items = run([notOffered, missing])
    expect(items.map((i) => (i.kind === 'notice' ? i.action : undefined))).toEqual([
      undefined,
      'choose-model'
    ])
  })

  it('modèle choisi : l’avis reste, sans bouton, clos par une phrase au passé (revue UI v2)', () => {
    const items = run([notOffered, missing, { type: 'model-chosen', name: 'Qwen3 32B' }])
    const last = items.at(-1)
    expect(last).toMatchObject({
      kind: 'notice',
      resolved: {
        key: 'transcript.notice.closed.missing',
        params: { model: 'x', name: 'Qwen3 32B' }
      }
    })
    expect(last && 'action' in last ? last.action : undefined).toBeUndefined()
  })

  it('l’avis clos n’est plus retiré quand le modèle absent disparaît : il reste comme trace', () => {
    const items = run([
      missing,
      { type: 'model-chosen', name: 'Qwen3 32B' },
      { type: 'notice-withdrawn', topic: 'model-missing' }
    ])
    expect(items).toHaveLength(1)
  })

  it('aucun avis à bouton : le choix d’un modèle ne change rien au fil', () => {
    const items = run([{ type: 'notice', level: 'info', message: 'x' }])
    expect(
      run([
        { type: 'notice', level: 'info', message: 'x' },
        { type: 'model-chosen', name: 'A' }
      ])
    ).toEqual(items)
  })
})

describe('avis de modèle clos : exact au passé (revue UI v2 de la 314-fix)', () => {
  it('« plus proposé » clos : « n’était plus proposé. Modèle choisi : … »', () => {
    const events: AgentEvent[] = [
      {
        type: 'notice',
        level: 'warning',
        message: {
          key: 'agentHost.notice.modelNotOffered',
          params: { wanted: 'Interne/Qwen3 32B', agent: 'Agent factice', current: 'Factice rapide' }
        },
        action: 'choose-model'
      },
      { type: 'model-chosen', name: 'Factice précis' }
    ]
    const items: TranscriptItem[] = events.reduce(reduceTranscript, emptyTranscript).items
    expect(items[0]).toMatchObject({
      resolved: {
        key: 'transcript.notice.closed.notOffered',
        params: { wanted: 'Interne/Qwen3 32B', name: 'Factice précis' }
      }
    })
  })
})

describe('deux avis de modèle, un choix : les deux réglés (revue UI v2 de la 314-fix)', () => {
  it('l’avis remplacé est clos aussi, au passé, sans « Modèle choisi » répété', () => {
    const events: AgentEvent[] = [
      {
        type: 'notice',
        level: 'warning',
        message: {
          key: 'agentHost.notice.modelNotOfferedNone',
          params: { wanted: 'Factice précis', agent: 'Agent factice' }
        },
        action: 'choose-model'
      },
      {
        type: 'notice',
        level: 'warning',
        message: { key: 'agentHost.modelMissing', params: { agent: 'Agent factice', model: 'x' } },
        topic: 'model-missing',
        action: 'choose-model'
      },
      { type: 'model-chosen', name: 'Qwen3 32B' }
    ]
    const items = events.reduce(reduceTranscript, emptyTranscript).items
    expect(items.map((i) => (i.kind === 'notice' ? i.resolved : undefined))).toEqual([
      { key: 'transcript.notice.closed.notOfferedOnly', params: { wanted: 'Factice précis' } },
      { key: 'transcript.notice.closed.missing', params: { model: 'x', name: 'Qwen3 32B' } }
    ])
  })
})
