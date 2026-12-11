/**
 * Ce que l'app joint à un message envoyé à l'agent, après lui (fiche 125 : un agent titre sa
 * session d'après le début du premier message) : demande de découpage (`/split`), nouvelles des
 * filles et travail visé (fiches 097, 263), dossiers en plus (fiche 179), origine du message,
 * contexte propre (branche, aparté), contexte de session dû (fiches 118, 182, 223).
 *
 * Une commande annoncée par l'agent (`/goal …`) part seule : l'agent prend tout le texte du message
 * pour ses arguments (OpenCode 2.5.1 joint chaque bloc à l'objectif, relevé de la fiche 351). Ce
 * qui lui aurait été joint attend le premier message ordinaire suivant : le contexte propre du
 * message est gardé ici ; nouvelles, dossiers et contexte de session restent dus là où ils sont.
 */
import type { ContentBlock } from '../../shared/acp-sdk.mts'
import type { AgentCommand } from '@shared/agent'
import type { SessionMoment } from '@shared/app-context'
import { CHILDREN_REQUEST, originContext } from '@shared/children'
import type { AgentHostOptions, PromptOptions } from './agent-host-options'
import { compactCommandOf, isCompactionRequest } from './compaction'
import { isAgentCommand, withContext } from './prompt-content'

export class MessageContexts {
  private readonly held: string[] = []
  private readonly source: Pick<AgentHostOptions, 'extraContext' | 'directories' | 'profile'>
  /** Commandes annoncées par l'agent et outils de l'app, lus au moment de l'envoi. */
  private readonly host: () => [commands: readonly AgentCommand[], tools: readonly string[]]

  constructor(
    source: Pick<AgentHostOptions, 'extraContext' | 'directories' | 'profile'>,
    host: () => [commands: readonly AgentCommand[], tools: readonly string[]]
  ) {
    this.source = source
    this.host = host
  }

  /**
   * Nature du message : demande de compaction (fiche 182 : le contexte suit, en rappel), ou autre
   * commande annoncée par l'agent, qui part seule.
   */
  kind(
    text: string,
    due: SessionMoment | undefined
  ): { compaction: boolean; command: boolean; due: SessionMoment | undefined } {
    const [commands] = this.host()
    const compact = compactCommandOf(commands, this.source.profile.compactCommand)
    const compaction = isCompactionRequest(text, compact)
    const command = !compaction && isAgentCommand(text, commands)
    return { compaction, command, due: command ? undefined : due }
  }

  /** Blocs du message, contextes joints ; à une commande de l'agent (`command`), rien. */
  blocks(
    blocks: ContentBlock[],
    message: {
      text: string
      options: PromptOptions
      compaction: boolean
      command: boolean
      sessionId: string
      session: string | undefined
    }
  ): ContentBlock[] {
    const { options } = message
    const own = [
      options.askChildren && CHILDREN_REQUEST,
      options.from && originContext(options.from),
      options.context
    ]
    if (message.command) {
      this.held.push(...own.filter((context): context is string => !!context))
      return blocks
    }
    return withContext(blocks, [
      ...this.held.splice(0),
      own[0],
      !message.compaction &&
        this.source.extraContext?.(message.text, this.host()[1], options.about),
      this.source.directories?.context(message.sessionId),
      own[1],
      own[2],
      message.session
    ])
  }

  /**
   * Contexte de session dû à un message renvoyé (D10) dans une session neuve (`renewed`), sauf si
   * c'est une commande de l'agent : il attend alors le message suivant.
   */
  dueOnResend(blocks: readonly ContentBlock[], renewed: boolean): 'opened' | undefined {
    const first = blocks[0]
    const command = first?.type === 'text' && isAgentCommand(first.text, this.host()[0])
    return renewed && !command ? 'opened' : undefined
  }

  /**
   * Message refusé faute de connexion, renvoyé (D10) : dans une session neuve (`due`), nouvelles
   * des filles et contexte de session le suivent ; sinon, il les avait déjà.
   */
  resent(
    blocks: ContentBlock[],
    due: 'opened' | undefined,
    session: string | undefined
  ): ContentBlock[] {
    if (!due) return blocks
    return withContext(blocks, [this.source.extraContext?.('', this.host()[1]), session])
  }
}
