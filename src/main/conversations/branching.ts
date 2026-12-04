/**
 * Repartir d'un message (fiche 023) et annuler une modification de l'agent (fiche 021, levée par
 * la 043) : ce qui se calcule sur le fil et le dossier, sans toucher aux conversations. Sorti du
 * gestionnaire (fiche 089), qui garde l'orchestration (brouillon, agent, envoi, avis dans le fil).
 */
import { realpathSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { t } from 'i18next'
import type { BranchPreview, RestoredFile } from '@shared/agent'
import type { AttachmentView, PromptAttachment } from '@shared/attachments'
import { lastTurn, sameTurn, type TurnMark } from '@shared/turns'
import {
  branchBase,
  branchContext,
  branchPoint,
  commandsSince,
  fileChangesSince,
  inheritedTranscript,
  type FileChange
} from '@shared/branch'
import { stripAppContext } from '@shared/app-context'
import type { RevertOutcome } from '@shared/changes'
import type { Message } from '@shared/i18n/message'
import { emptyTranscript, type TranscriptItem, type TranscriptState } from '@shared/transcript'
import type { ConversationRecord } from './store'
import { applyRestore, planRestore } from './restore-files'

/**
 * Fichiers (absolus) commités depuis l'heure d'un message (`committed-since.ts`, fiche 286) ;
 * jamais d'erreur.
 */
export type CommittedSince = (
  workspace: string,
  paths: readonly string[],
  since: number | undefined
) => Promise<ReadonlySet<string>>

/**
 * Avant de repartir d'un message : fichiers modifiés par l'agent depuis ce point et ce qu'il
 * adviendrait de chacun, commandes lancées depuis. `committed` (fiche 286) : les fichiers à
 * remettre qu'un commit a touchés depuis le message sont marqués ; absent, aucun ne l'est.
 */
export async function previewBranch(
  items: readonly TranscriptItem[],
  itemId: number,
  workspace: string,
  committed?: CommittedSince,
  sharedWith?: string
): Promise<BranchPreview> {
  const point = branchPoint(items, itemId)
  if (!point) throw new Error(t('conversations.error.messageMissing'))
  const changes = fileChangesSince(items, point.index)
  const plan = await planRestore(workspace, changes)
  const restorable = plan.filter((f) => f.status === 'restore').map((f) => f.path)
  const since =
    committed && restorable.length > 0
      ? await committed(workspace, restorable, point.message.at).catch(() => new Set(restorable))
      : new Set<string>()
  // Recette 1.4 de la 316 : un fichier écrit après la dernière réponse de cette conversation a pu
  // l'être par quelqu'un d'autre ; jamais écrasé d'office.
  const last = lastAnswerAt(items)
  const changed = (path: string) => {
    const at = last === undefined ? undefined : mtimeOf(path)
    return at !== undefined && last !== undefined && at > last + CLOCK_SLACK_MS
  }
  return {
    files: plan.map(({ path, status, created }) => ({
      path,
      status,
      created,
      ...(status === 'restore' && since.has(path) ? { committedSince: true as const } : {}),
      ...(status === 'restore' && changed(path) ? { changedSince: true as const } : {})
    })),
    commands: commandsSince(items, point.index),
    ...(sharedWith ? { sharedWith } : {})
  }
}

export interface BranchSource {
  id: string
  title: string
  workspace: string
  transcript: TranscriptState
}

export interface PreparedBranch {
  /** Message de l'utilisateur, nettoyé, et ses pièces jointes reprises. */
  text: string
  attachments: PromptAttachment[]
  /** Fil de la branche : l'échange antérieur, puis la marque de la branche. */
  transcript: TranscriptState
  /** Contexte envoyé à l'agent avant le message. */
  context: string
  title: string
}

/**
 * Chemin relatif d'un fichier dans `folder` (tel quel, ou atteint par son vrai chemin) ; `undefined`
 * s'il est dehors.
 */
function relativeIn(folder: string, path: string): string | undefined {
  const real = (() => {
    try {
      return realpathSync(folder)
    } catch {
      return folder
    }
  })()
  for (const base of new Set([resolve(folder), real])) {
    const rel = relative(base, resolve(folder, path))
    if (rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)) return rel
  }
  return undefined
}

/**
 * Modifications d'un dossier reportées sur sa copie (branche d'une discussion, fiche 224) : un
 * fichier du dossier d'origine devient le même fichier de la copie ; un fichier hors du dossier
 * reste tel quel (il sera « hors du dossier : pas touché »).
 */
export function changesIn(changes: readonly FileChange[], from: string, to: string): FileChange[] {
  return changes.map((change) => {
    const rel = relativeIn(from, change.path)
    return rel === undefined ? change : { ...change, path: join(to, rel) }
  })
}

/**
 * Prépare une branche depuis le message `itemId` de `source`, avec un nouveau texte. `restoreFiles` :
 * les fichiers modifiés par l'agent depuis ce point sont remis dans leur état d'alors (sur le
 * disque, tout de suite) : dans le dossier de `source`, ou dans celui que rend `restoreIn` (appelé
 * une fois, après les vérifications et seulement s'il y a des fichiers à remettre) — la copie
 * d'une branche de discussion, jamais l'originale (chasse 1.3).
 */
export async function prepareBranch(
  source: BranchSource,
  itemId: number,
  text: string,
  options: { restoreFiles?: boolean; restoreIn?: () => string } = {}
): Promise<PreparedBranch> {
  const { items } = source.transcript
  const point = branchPoint(items, itemId)
  if (!point) throw new Error(t('conversations.error.messageMissing'))
  const clean = text.trim()
  const attachments = (point.message.attachments ?? []).flatMap(toPromptAttachment)
  if (!clean && attachments.length === 0) throw new Error(t('conversations.error.emptyMessage'))

  const changes = fileChangesSince(items, point.index)
  const restore = options.restoreFiles && changes.length > 0
  const target = restore ? (options.restoreIn?.() ?? source.workspace) : source.workspace
  const { restored, skipped } = restore
    ? await applyRestore(target, changesIn(changes, source.workspace, target))
    : { restored: [], skipped: [] }

  const inherited = inheritedTranscript(source.transcript, point.index)
  // Titre d'une conversation remplacé avant la fiche 125 par ce que l'app joint au message.
  const sourceTitle = stripAppContext(source.title) ?? source.title
  return {
    text: clean,
    attachments,
    transcript: {
      ...inherited,
      items: [
        ...inherited.items,
        {
          kind: 'branch',
          id: inherited.nextId,
          fromId: source.id,
          fromTitle: sourceTitle,
          restored: restored.length,
          skipped: skipped.length,
          // Rien de repris au-dessus : la bannière ne parle pas d'un « échange ci-dessus ».
          ...(inherited.items.some((i) => i.kind === 'user') ? {} : { first: true as const })
        }
      ],
      nextId: inherited.nextId + 1
    },
    context: branchContext(inherited.items, {
      filesRestored: restored.length > 0,
      filesChanged: changes.length > 0 && restored.length === 0
    }),
    title: branchTitle(sourceTitle)
  }
}

/** Ce qu'une branche reprend de l'originale (fiche 023). */
export function branchFields(record: {
  id: string
  title: string
  controls?: ConversationRecord['controls']
  worktree?: ConversationRecord['worktree']
  space?: ConversationRecord['space']
}): Partial<ConversationRecord> {
  return {
    branchedFrom: { id: record.id, title: record.title },
    // Une branche continue l'originale : mêmes réglages (une conversation en Plan le reste).
    ...(record.controls ? { controls: structuredClone(record.controls) } : {}),
    // Même worktree que l'originale : il reste à elle (voir `sharesWorktree`). Même espace : une
    // branche de discussion a son propre dossier, documents copiés (fiche 224).
    ...(record.worktree ? { worktree: record.worktree } : {}),
    ...(record.space ? { space: record.space } : {})
  }
}

/**
 * Prépare la branche et l'ouvre (`open`). Discussion : la branche a son propre dossier ; s'il y a
 * des fichiers à remettre, elle est ouverte d'abord (fil vide), et la remise se fait dans sa
 * copie, jamais dans les documents de l'originale (chasse 1.3) ; `early` : son fil reste à poser.
 * Ailleurs : ouverte après, la remise se fait dans le dossier partagé, comme avant.
 */
export async function openBranch<C extends { record: { title: string; workspace: string } }>(
  source: BranchSource & { space?: ConversationRecord['space'] },
  request: { itemId: number; text: string; restoreFiles?: boolean },
  open: (transcript: TranscriptState, title: string) => C
): Promise<{ prepared: PreparedBranch; conversation: C; early: boolean }> {
  let early: C | undefined
  const restoreIn = (): string => (early = open(emptyTranscript, source.title)).record.workspace
  const prepared = await prepareBranch(source, request.itemId, request.text, {
    ...(request.restoreFiles !== undefined ? { restoreFiles: request.restoreFiles } : {}),
    ...(source.space === 'discussion' ? { restoreIn } : {})
  })
  const opened = early as C | undefined
  if (!opened)
    return { prepared, conversation: open(prepared.transcript, prepared.title), early: false }
  opened.record.title = prepared.title
  return { prepared, conversation: opened, early: true }
}

export interface RevertResult {
  outcome: RevertOutcome
  /** Avis à mettre dans le fil, dans tous les cas. */
  notice: { level: 'info' | 'warning' | 'error'; message: Message; restored?: RestoredFile }
}

/**
 * Annule la modification de `path` par l'agent : le fichier revient à son état d'avant la
 * conversation si rien ne l'a modifié depuis ; sinon il n'est pas touché. `scope: 'turn'`
 * (fiche 320) : à son état d'avant le **dernier tour** (même borne que le pied du tour), les
 * modifications des tours précédents restent ; la borne est relue ici, jamais reçue du renderer.
 */
export async function revertChange(
  items: readonly TranscriptItem[],
  path: string,
  workspace: string,
  scope: 'all' | 'turn' = 'all',
  /** Tour que l'interface montrait (rang, heure) : comparé au dernier du main, refusé s'il diffère. */
  shownTurn?: TurnMark
): Promise<RevertResult> {
  const turn = lastTurn(items)
  // Revue B, 9 : la file a pu envoyer un message entre la confirmation et le clic ; on n'annule pas
  // depuis un autre tour que celui qui était affiché. Revue A, 3a : par le rang, pas par l'index.
  if (scope === 'turn' && !sameTurn(turn, shownTurn)) {
    throw new Error(t('conversations.error.turnChanged'))
  }
  const from = scope === 'turn' ? (turn?.start ?? items.length) : 0
  const change = fileChangesSince(items, from).find((f) => f.path === path)
  if (!change) throw new Error(t('conversations.error.noChange'))
  const rel = relative(workspace, path)
  const shown = rel && !rel.startsWith('..') ? rel : path
  const [plan] = await planRestore(workspace, [change])
  const status = plan?.status ?? 'conflict'
  if (status === 'restore') {
    // Le contenu juste avant, pour inscrire la remise dans le fil (chasse 1.4, F8).
    const before = await readFile(resolve(workspace, change.path), 'utf8').catch(() => null)
    const { restored } = await applyRestore(workspace, [change])
    if (restored.length > 0) {
      const target = plan?.target
      return {
        outcome: 'restored',
        notice: {
          level: 'info',
          ...(before !== null && typeof target === 'string'
            ? { restored: { path: change.path, oldText: before, newText: target } }
            : {}),
          message: {
            key: plan?.created
              ? scope === 'turn'
                ? 'conversations.notice.revertedCreatedTurn'
                : 'conversations.notice.revertedCreated'
              : scope === 'turn'
                ? 'conversations.notice.revertedTurn'
                : 'conversations.notice.reverted',
            params: { file: shown }
          }
        }
      }
    }
    return {
      outcome: 'failed',
      notice: {
        level: 'error',
        message: { key: 'conversations.notice.revertFailed', params: { file: shown } }
      }
    }
  }
  return {
    outcome: status,
    notice: {
      level: status === 'unchanged' ? 'info' : 'warning',
      message: {
        key: 'conversations.notice.untouched',
        params: {
          file: shown,
          why: {
            key:
              status === 'conflict'
                ? 'conversations.notice.why.conflict'
                : status === 'outside'
                  ? 'conversations.notice.why.outside'
                  : 'conversations.notice.why.unchanged'
          }
        }
      }
    }
  }
}

/** Titre d'une branche : celui de l'originale, marqué (sans s'allonger de branche en branche). */
export function branchTitle(title: string): string {
  // Marque d'avant la fiche 074 (« branche ») ou celle de la langue du moment.
  const suffix = t('conversations.branchSuffix')
  return `${branchBase(title, suffix)} · ${suffix}`
}

/** Pièce jointe d'un message repris : les images ont leurs données, les fichiers leur chemin. */
function toPromptAttachment(view: AttachmentView): PromptAttachment[] {
  if (view.kind === 'image') return [view]
  // Repartir d'un message : le contenu git ou terminal est relu au nouvel envoi (fiche 057).
  if (view.kind === 'context') return [{ kind: 'context', source: view.source }]
  if (view.kind === 'text') return [{ kind: 'text', name: view.name, text: view.text }]
  return view.path ? [{ kind: 'file', path: view.path }] : []
}

/** Marge entre l'heure d'une réponse et celle des fichiers qu'elle a écrits. */
const CLOCK_SLACK_MS = 2_000

/**
 * Heure de fin de la dernière réponse de l'agent ; `undefined` si inconnue (rien n'est alors
 * marqué : l'heure d'un message de l'utilisateur précède les écritures de son tour).
 */
function lastAnswerAt(items: readonly TranscriptItem[]): number | undefined {
  let last: number | undefined
  for (const item of items) {
    if (item.kind === 'agent' && item.at !== undefined) {
      last = Math.max(last ?? 0, item.at)
    }
  }
  return last
}

function mtimeOf(path: string): number | undefined {
  try {
    return statSync(path).mtimeMs
  } catch {
    return undefined
  }
}
