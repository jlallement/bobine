/**
 * Question posée avant qu'un outil de l'app lance une commande (terminal, serveur de dev,
 * compilation iOS ou Android — fiches 030, 034, 008, 032), comme Claude Code (fiche 072) :
 * « Lancer » pour cette conversation, « Toujours cette commande ici » (la commande exacte, retenue
 * pour ce dossier, révocable dans les Réglages ; fiche 247 : le libellé le dit), « Refuser ». L'utilisateur voit toujours la commande exacte.
 */
import type { CommandMemory } from '../approvals'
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

/** Choix « Toujours cette commande ici » (fiche 247), dans la langue courante. */
export const alwaysInProject = () => t('approvals.alwaysInProject')

/** `undefined` : la commande peut partir ; sinon le résultat à rendre à l'agent. */
export async function approveCommand(
  context: ToolContext,
  approval: CommandApproval
): Promise<ToolResult | undefined> {
  const { session, key, workspace, command } = approval
  // Fille en lecture seule (fiche 223) : un accord « toujours » ne vaut pas, et n'est pas proposé.
  const always = context.readOnly || approval.askEveryTime ? undefined : approval.always
  // Refusée partout par les règles de l'agent : jamais lancée, même déjà autorisée ici (fiche 215).
  const denied = context.deniedCommand?.(command)
  if (denied !== undefined) {
    return refusedResult(
      `"${denied}" is denied everywhere in the agent's own approval rules: the app will not run ` +
        'it either. Do not try another way; tell the user it is denied and how to change the rule.'
    )
  }
  const once = approval.askEveryTime === true
  // Carte à chaque fois : seul un accord donné trop tard pour l'appel précédent vaut, une fois,
  // pour la relance qu'il annonce à l'agent.
  if (once) {
    if (session.delete(ONCE + key)) return undefined
  } else if (session.has(key) || always?.has(workspace, command)) return undefined
  const alwaysLabel = alwaysInProject()
  const accept = (choices: string[] | null) => {
    if (choices?.includes(alwaysLabel)) always?.add(workspace, command)
    else if (choices?.includes(approval.allow)) {
      if (!once) session.add(key)
    } else return false
    return true
  }
  const answer = await context.ask(
    {
      question: approval.question,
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
      if (accept(late)) {
        if (once) session.add(ONCE + key)
        context.tellAgent(approval.texts.retry)
      } else context.tellAgent(approval.texts.refusedByUser)
    }
  )
  if (answer === 'late') return textResult(approval.texts.pending)
  if (accept(answer)) return undefined
  return refusedResult(approval.texts.refused)
}
