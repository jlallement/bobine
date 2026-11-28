/**
 * Ce que l'agent décrit à sa façon dans ses mises à jour, remis en forme générique d'après son
 * profil (ADR-0015) avant que l'hôte ne les trie : diffs manquants (`diffSource`, fiches 096, 202),
 * échecs d'outils (`toolStatus`, fiche 122), sous-agents (`subagentFormat`, fiche 140). Avant
 * tout, ce qui est générique : le diff de la demande d'autorisation (fiche 202), les fichiers
 * nouveaux d'après le disque quand l'outil est proposé (`new-files.ts`, fiche 203).
 */
import type { ToolCallLocation, SessionUpdate, ToolCallUpdate } from '../../shared/acp-sdk.mts'
import type { AgentProfile } from './profiles'
import { SubagentMarker } from './subagent-marks'
import { existsOnDisk, noteProposedFiles, withNewFiles, type FileExists } from './new-files'
import { ToolCallMemory, withPermissionDiffs, type ToolCallSoFar } from './tool-call-memory'
import { SKILL_META } from '@shared/office-skills'

/** Ce que l'adaptation reprend du profil (l'hôte passe le profil entier, le rejeu une partie). */
export type UpdateAdapters = Pick<
  AgentProfile,
  'diffSource' | 'toolStatus' | 'subagentFormat' | 'skillCalls'
>

/** Fin d'un appel d'outil : il n'y a plus rien à compléter. */
const ENDED = new Set(['completed', 'failed', 'cancelled'])

/** Outil proposé, pas encore lancé (ACP : un `tool_call` sans état est en attente). */
function isProposed(
  update: SessionUpdate
): update is Extract<SessionUpdate, { sessionUpdate: 'tool_call' | 'tool_call_update' }> {
  if (update.sessionUpdate === 'tool_call') return (update.status ?? 'pending') === 'pending'
  return update.sessionUpdate === 'tool_call_update' && update.status === 'pending'
}

export class ProfileUpdates {
  private readonly profile: UpdateAdapters
  private readonly workspace: string
  private readonly marker: SubagentMarker
  private readonly calls = new ToolCallMemory()
  private readonly exists: FileExists

  constructor(profile: UpdateAdapters, workspace: string, exists: FileExists = existsOnDisk) {
    this.profile = profile
    this.workspace = workspace
    this.exists = exists
    this.marker = new SubagentMarker(profile.subagentFormat)
  }

  /**
   * La mise à jour de l'agent, complétée et marquée. `live` faux pendant le rejeu de
   * `session/load` : un outil rejoué parle du passé, le disque d'aujourd'hui n'en dit rien.
   */
  adapt(update: SessionUpdate, live = true): SessionUpdate {
    const { diffSource, toolStatus } = this.profile
    const soFar = this.calls.note(update)
    if (live && soFar && isProposed(update)) noteProposedFiles(soFar, update, this.exists)
    // Générique d'abord (le diff de la demande d'autorisation, les fichiers nouveaux), puis ce
    // que l'agent dit à sa façon.
    const kept = withNewFiles(withPermissionDiffs(update, soFar), soFar)
    const completed = diffSource?.complete(kept, this.workspace, soFar) ?? kept
    if (
      (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') &&
      update.status &&
      ENDED.has(update.status)
    ) {
      this.calls.forget(update.toolCallId)
    }
    return this.marker.mark(this.skillMarked(toolStatus?.correct(completed) ?? completed, soFar))
  }

  /**
   * Skill ouvert (fiche 296) : son nom en marque générique, d'après ce que le profil sait lire ; une
   * marque envoyée par l'agent lui-même est retirée (seul le main la pose).
   */
  private skillMarked(update: SessionUpdate, soFar: ToolCallSoFar | undefined): SessionUpdate {
    if (update.sessionUpdate !== 'tool_call' && update.sessionUpdate !== 'tool_call_update') {
      return update
    }
    const { [SKILL_META]: _sent, ...meta } = update._meta ?? {}
    const name = this.profile.skillCalls?.skillOf(
      update.title ?? soFar?.title,
      update.kind ?? soFar?.kind,
      soFar?.rawInput ?? update.rawInput
    )
    if (!name && !(update._meta && SKILL_META in update._meta)) return update
    return { ...update, _meta: name ? { ...meta, [SKILL_META]: name } : meta }
  }

  /**
   * Appel d'outil d'une demande d'autorisation (l'outil n'a pas tourné : ses fichiers sont
   * regardés), ses fichiers nouveaux dits, marqué s'il lance un sous-agent.
   */
  permission(toolCall: ToolCallUpdate): ToolCallUpdate {
    const soFar = this.calls.notePermission(toolCall)
    noteProposedFiles(soFar, toolCall, this.exists)
    const marked = this.marker.markPermission(withNewFiles(toolCall, soFar))
    // Genre annoncé plus tôt (`tool_call`) quand la demande n'en porte pas (fiche 223).
    return marked.kind || !soFar.kind ? marked : { ...marked, kind: soFar.kind }
  }

  /**
   * Emplacements annoncés par le `tool_call` d'une demande qui n'en porte pas (Bob 2.1.0, fiche
   * 224) : pour la seule décision d'écriture d'une discussion. La demande montrée reste telle que
   * l'agent l'a envoyée (son libellé, sa notification).
   */
  knownLocations(toolCallId: string): ToolCallLocation[] | undefined {
    return this.calls.locationsOf(toolCallId)
  }

  /** Nouvelle session ou agent arrêté. */
  clear(): void {
    this.marker.clear()
    this.calls.clear()
  }
}
