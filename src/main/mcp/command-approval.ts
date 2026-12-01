/**
 * Question posée avant qu'un outil de l'app lance une commande (terminal, serveur de dev,
 * compilation iOS ou Android — fiches 030, 034, 008, 032), comme Claude Code (fiche 072) :
 * « Lancer » pour cette conversation, « Toujours cette commande ici » (la commande exacte, retenue
 * pour ce dossier, révocable dans les Réglages ; fiche 247 : le libellé le dit), « Refuser ». L'utilisateur voit toujours la commande exacte.
 */
import type { CommandMemory } from '../approvals'
import type { CommandNote } from '@shared/ask-user'
import { refusedResult, textResult, type ToolContext, type ToolResult } from './tools'
import { t } from 'i18next'

export interface CommandApproval {
  /** Dossier où l'accord « toujours » est retenu. */
  workspace: string
  /** Commande telle que montrée et retenue. */
  command: string
  question: string
  header: string
  /** Libellé de l'accord : « Lancer », « Compiler »… */
  allow: string
  allowDescription: string
  /** Accords de cette conversation (ou de cette session de l'app), par clé. */
  session: Set<string>
  key: string
  /** Accords retenus d'un lancement à l'autre ; absent : pas de choix « toujours ». */
  always?: CommandMemory
  /**
   * La carte à chaque fois (fiche 302 : onglet de l'utilisateur occupé par un programme) : ni
   * accord de la conversation ni « toujours » ne valent, et aucun n'est retenu.
   */
  askEveryTime?: boolean
  /** Textes pour l'agent. */
  texts: { retry: string; refusedByUser: string; pending: string; refused: string }
}

/** Préfixe d'un accord tardif qui vaut une seule fois (`askEveryTime`). */
const ONCE = 'once\n'

/**
 * Cartes encore ouvertes, par ensemble d'accords (une conversation) puis par clé (fiche 307) :
 * l'agent qui rappelle la même commande pendant que sa carte attend l'utilisateur (OpenCode 2.3.0,
 * après une réponse tardive) attend cette carte-là au lieu d'en ouvrir une seconde, identique, qui
 * resterait armée après la réponse à la première.
 */
const shown = new WeakMap<Set<string>, Map<string, Promise<string[] | null | 'late'>>>()

/** Appel en double d'une commande « carte à chaque fois » : il ne part pas, l'accord ne vaut qu'une fois. */
const DUPLICATE_ONCE =
  'An identical call was waiting for the same card: the approval covers one run only, and it went to that call. This one was not run.'

/** Mise en garde d'une commande douteuse (fiche 318) : passage cité seulement s'il n'est pas toute la commande. */
function noteOf(
  unsure: string | undefined,
  tooLong: boolean,
  command: string
): { note?: CommandNote } {
  if (unsure === undefined) return {}
  if (tooLong) return { note: { kind: 'tooLong' } }
  const whole = unsure === command.trim().replace(/\s+/g, ' ')
  return { note: whole ? { kind: 'unsure' } : { kind: 'unsure', part: unsure } }
}

/** Choix « Toujours cette commande ici » (fiche 247), dans la langue courante. */
export const alwaysInProject = () => t('approvals.alwaysInProject')

/** `undefined` : la commande peut partir ; sinon le résultat à rendre à l'agent. */
export async function approveCommand(
  context: ToolContext,
  approval: CommandApproval
): Promise<ToolResult | undefined> {
  const { session, key, workspace, command } = approval
  const rule = context.commandRule?.(command)
  // Refusée partout par les règles de l'agent : jamais lancée, même déjà autorisée ici (fiche 215).
  if (rule?.kind === 'denied') {
    return refusedResult(
      `"${rule.part}" is denied everywhere in the agent's own approval rules: the app will not run ` +
        'it either. Do not try another way; tell the user it is denied and how to change the rule.'
    )
  }
  // Douteuse face à ces règles (enveloppe illisible, nom calculé, fiche 318) : la carte à chaque
  // fois, comme `askEveryTime`, et elle dit pourquoi ; ni accord retenu ni « toujours ».
  const unsure = rule?.kind === 'unsure' ? rule.part : undefined
  const tooLong = rule?.kind === 'unsure' && rule.tooLong === true
  const askEvery = context.askEveryCommand?.() === true
  // Réglage « Toujours demander avant que Bobine lance une commande » (fiche 318) : pareil pour toutes.
  const once = approval.askEveryTime === true || unsure !== undefined || askEvery
  // Fille en lecture seule (fiche 223) : un accord « toujours » ne vaut pas, et n'est pas proposé.
  const always = context.readOnly || once ? undefined : approval.always
  // Carte à chaque fois : seul un accord donné trop tard pour l'appel précédent vaut, une fois,
  // pour la relance qu'il annonce à l'agent.
  if (once) {
    if (session.delete(ONCE + key)) return undefined
  } else if (session.has(key) || always?.has(workspace, command)) return undefined
  const alwaysLabel = alwaysInProject()
  const allowed = (choices: string[] | null) =>
    !!choices && (choices.includes(alwaysLabel) || choices.includes(approval.allow))
  const open = shown.get(session) ?? new Map<string, Promise<string[] | null | 'late'>>()
  shown.set(session, open)
  // Même commande déjà sur une carte ouverte : sa décision vaut pour cet appel aussi.
  const showing = open.get(key)
  if (showing) {
    const answer = await showing
    if (answer === 'late') return textResult(approval.texts.pending)
    if (!allowed(answer)) return refusedResult(approval.texts.refused)
    return once ? textResult(DUPLICATE_ONCE, true) : undefined
  }
  const accept = (choices: string[] | null) => {
    if (choices?.includes(alwaysLabel)) always?.add(workspace, command)
    else if (choices?.includes(approval.allow)) {
      if (!once) session.add(key)
    } else return false
    return true
  }
  const asked = context.ask(
    {
      question: approval.question,
      ...noteOf(unsure, tooLong, command),
      // « Toujours » absent par le réglage seul : la carte dit d'où ça vient.
      ...(askEvery && unsure === undefined && !approval.askEveryTime
        ? { footnote: 'askEvery' as const }
        : {}),
      header: approval.header,
      options: [
        { label: approval.allow, description: approval.allowDescription },
        ...(always
          ? [
              {
                label: alwaysLabel,
                description: t('approvals.alwaysInProjectDescription')
              }
            ]
          : []),
        { label: t('approvals.refuse') }
      ],
      multiSelect: false,
      allowOther: false
    },
    (late) => {
      // Carte répondue (ou fermée par un arrêt) : plus rien n'attend sur elle.
      if (open.get(key) === asked) open.delete(key)
      if (accept(late)) {
        if (once) session.add(ONCE + key)
        context.tellAgent(approval.texts.retry)
      } else context.tellAgent(approval.texts.refusedByUser)
    }
  )
  open.set(key, asked)
  const answer = await asked
  if (answer === 'late') return textResult(approval.texts.pending)
  if (open.get(key) === asked) open.delete(key)
  if (accept(answer)) return undefined
  return refusedResult(approval.texts.refused)
}
