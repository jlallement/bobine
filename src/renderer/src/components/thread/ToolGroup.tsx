import { Ban, Brain, Check, ChevronRight, Layers, LoaderCircle, ShieldX, X } from 'lucide-react'
import { memo, useContext, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { isBlankText, plainSentence, type NarrationItem } from '@shared/narration'
import type { TerminalState } from '@shared/terminal-output'
import {
  toolGroupState,
  toolGroupSummary,
  type GroupMember,
  type ToolItem
} from '@shared/tool-groups'
import { findMatches } from '../../thread-find'
import { FindQueryContext } from './CappedText'
import { Markdown } from './Markdown'
import { ToolCall, ToolImages, WorkspaceContext, type RespondPermission } from './ToolCall'
import { appToolText } from '@shared/app-tools'
import { toolText } from '@shared/tool-label'
import { DiscussionContext } from '../discussion/DocumentCards'

/**
 * Outils regroupés (fiche 047) : une ligne de résumé, les cartes au dépliage. L'outil en cours
 * reste nommé (par l'indicateur sous le fil pour le groupe en cours), et les dernières captures restent visibles sans déplier. La narration entre deux
 * outils (fiche 313) se relit au dépliage, à sa place ; la dernière phrase est sur la ligne.
 */
export const ToolGroup = memo(
  function ToolGroup({
    items,
    members = items,
    live = false,
    terminals,
    onRespond
  }: {
    items: ToolItem[]
    /** Groupe en cours : le dernier du fil, pendant le tour (contre-revue de la 313, 1). */
    live?: boolean
    /** Outils et narration, dans l'ordre du fil (fiche 313) ; par défaut, les outils seuls. */
    members?: GroupMember[]
    terminals: Record<string, TerminalState>
    onRespond: RespondPermission
  }) {
    const workspace = useContext(WorkspaceContext)
    const { t } = useTranslation()
    // Discussion (fiche 224) : son dossier se dit « Documents ».
    const documents = useContext(DiscussionContext) ? t('discussion.documents.tab') : undefined
    const { running, failed, refused, cancelled } = toolGroupState(items)
    const images = items.findLast((item) => item.images?.length)?.images
    // Dernière phrase de l'agent dans le groupe : lisible sur la ligne (fiche 313, règle 2), sauf
    // si une commande est en cours après celle que la phrase annonce (revue, point 4).
    const said = lineSentence(members, live)
    const details = useFoundOpen(members)
    return (
      <div className="tool-group" data-testid="tool-group" data-count={items.length}>
        <details className="tool" ref={details}>
          <summary className="tool-row">
            <Layers size={15} className="tool-icon" />
            <span className="tool-title" data-testid="tool-group-summary">
              {toolGroupSummary(items)}
              {said ? (
                <span
                  className="tool-group-said"
                  data-testid="tool-group-said"
                  title={plainSentence(said.text)}
                >
                  {t('toolGroup.saidSeparator')}
                  {plainSentence(said.text)}
                </span>
              ) : (
                // La commande en cours du groupe en cours est dite par l'indicateur sous le fil
                // (chasse UX, F23) ; un groupe plus ancien la nomme, avec le même séparateur.
                running &&
                !live && (
                  <span className="tool-group-current">
                    {t('toolGroup.saidSeparator')}
                    {running.appTool
                      ? appToolText(running.appTool)
                      : toolText(running, workspace, documents)}
                  </span>
                )
              )}
            </span>
            <GroupState
              running={!!running}
              failed={failed}
              refused={refused}
              cancelled={cancelled}
            />
            <ChevronRight size={14} className="chevron tool-icon" />
          </summary>
          <div className="tool-group-items">
            {members.map((item) =>
              item.kind === 'tool' ? (
                <GroupedTool
                  key={item.id}
                  item={item}
                  terminal={item.terminalId ? terminals[item.terminalId] : undefined}
                  onRespond={onRespond}
                />
              ) : (
                <Narration key={item.id} item={item} />
              )
            )}
          </div>
        </details>
        {images && <ToolImages images={images} />}
      </div>
    )
  },
  // Même groupe tant que ses outils, sa narration, leurs terminaux et la réponse aux autorisations
  // sont les mêmes.
  (a, b) =>
    a.onRespond === b.onRespond &&
    a.live === b.live &&
    a.items.length === b.items.length &&
    (a.members ?? a.items).length === (b.members ?? b.items).length &&
    (a.members ?? a.items).every((member, i) => member === (b.members ?? b.items)[i]) &&
    a.items.every(
      (item, i) =>
        item === b.items[i] &&
        (!item.terminalId || a.terminals[item.terminalId] === b.terminals[item.terminalId])
    )
)

/**
 * Carte d'un outil du groupe : seule celle qui change refait son rendu. Un groupe narré peut
 * compter des dizaines de commandes (fiche 313) ; la fin de l'une ne redessine pas les autres.
 */
const GroupedTool = memo(function GroupedTool({
  item,
  terminal,
  onRespond
}: {
  item: ToolItem
  terminal: TerminalState | undefined
  onRespond: RespondPermission
}) {
  return <ToolCall item={item} terminal={terminal} onRespond={onRespond} hideImages />
})

/**
 * Recherche dans le fil (fiche 086) : une phrase repliée dans le groupe qui correspond l'ouvre
 * (fiche 313, règle 6). Le groupe reste ouvert ensuite, comme ouvert à la main.
 */
function useFoundOpen(members: readonly GroupMember[]) {
  const query = useContext(FindQueryContext)?.trim()
  const found =
    !!query &&
    members.some(
      (member) =>
        member.kind === 'agent' && findMatches(plainSentence(member.text), query).length > 0
    )
  const details = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (found && details.current && !details.current.open) details.current.open = true
  }, [found])
  return details
}

/**
 * Phrase à montrer sur la ligne du groupe : la dernière (règle 2). Pendant le tour, sur le groupe
 * en cours (`live`), elle cède la ligne une fois dépassée (une commande qui la suit est finie, et
 * une autre est arrivée après elle) : la ligne nomme la commande en cours, ou garde son seul
 * compte, pour qu'une phrase dite 30 commandes plus tôt ne cache pas ce qui tourne (revue, 4).
 * Les états ne font que finir et les outils que s'ajouter : avec des appels en parallèle
 * (OpenCode), la ligne passe au plus une fois de la phrase à la commande pendant le tour
 * (troisième passe, 3), et la phrase revient une fois, à la fin du tour (contre-revue, 1).
 */
function lineSentence(members: readonly GroupMember[], live: boolean) {
  const index = members.findLastIndex((m) => m.kind === 'agent' && !isBlankText(m.text))
  const said = members[index]
  if (index === -1 || said?.kind !== 'agent') return undefined
  if (!live) return said
  const after = members.slice(index + 1).filter((m): m is ToolItem => m.kind === 'tool')
  const passed = after.some(
    (tool, i) => i < after.length - 1 && tool.status !== 'pending' && tool.status !== 'in_progress'
  )
  return passed ? undefined : said
}

/** Narration d'un groupe déplié (fiche 313) : la phrase à sa place, la réflexion repliée. */
function Narration({ item }: { item: NarrationItem }) {
  const { t } = useTranslation()
  // Texte vide (revue, point 5) : il ne coupe pas le groupe, et n'y laisse pas de ligne vide.
  if (isBlankText(item.text)) return null
  if (item.kind === 'thought') {
    return (
      <details className="thought tool-group-thought" data-testid="tool-group-thought">
        <summary>
          <Brain size={14} />
          {t('transcript.thought')}
          <ChevronRight size={13} className="chevron" />
        </summary>
        <div className="thought-body">{item.text}</div>
      </details>
    )
  }
  return (
    <div className="tool-group-narration" data-testid="tool-group-narration" data-item-id={item.id}>
      <Markdown text={item.text} />
    </div>
  )
}

function GroupState({
  running,
  failed,
  refused,
  cancelled
}: {
  running: boolean
  failed: number
  refused: number
  cancelled: number
}) {
  const { t } = useTranslation()
  if (running) {
    return (
      <span className="tool-state" aria-label={t('toolGroup.running')}>
        <LoaderCircle size={14} className="spin" />
      </span>
    )
  }
  // Tous les états du groupe, pas seulement le plus grave (fiche 245, D13) : une commande qui a
  // vraiment échoué avant Arrêter, et l'outil interrompu par Arrêter.
  const states = [
    failed > 0 && (
      <span className="tool-state failed" key="failed">
        <X size={14} /> {t('toolGroup.failed', { count: failed })}
      </span>
    ),
    refused > 0 && (
      <span className="tool-state refused" key="refused">
        <ShieldX size={14} /> {t('toolGroup.refused', { count: refused })}
      </span>
    ),
    cancelled > 0 && (
      <span className="tool-state cancelled" key="cancelled">
        <Ban size={13} /> {t('toolGroup.cancelled', { count: cancelled })}
      </span>
    )
  ].filter((state) => !!state)
  if (states.length > 0) {
    return (
      <span className="tool-group-states" data-testid="tool-group-states">
        {states.flatMap((state, index) =>
          index === 0
            ? [state]
            : [
                <span className="tool-group-sep" key={`sep-${index}`} aria-hidden>
                  {t('toolGroup.separator')}
                </span>,
                state
              ]
        )}
      </span>
    )
  }
  return (
    <span className="tool-state completed" aria-label={t('toolGroup.completed')}>
      <Check size={15} />
    </span>
  )
}
