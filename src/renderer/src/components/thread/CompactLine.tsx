import { MessageSquarePlus } from 'lucide-react'
import { Fragment, useMemo, useRef, type ClipboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DiffLine, DiffResult } from '@shared/diff'
import { compactLayout, copiedText, indentOf, type ShownRow } from '@shared/diff-layout'
import { intraline, visibleBlanks, type IntraResult, type IntraSpan } from '@shared/intraline'
import { LONG_LINE } from '@shared/long-line'
import { LongLine } from './LongLine'

/**
 * Coupure permise après la ponctuation d'un jeton (`account.` / `id`, revue du build v3, 4) : une
 * ligne étroite passe à la ligne là plutôt qu'au milieu d'un mot. `<wbr>` n'a pas de texte : la
 * copie ne change pas.
 */
export function breakable(text: string): ReactNode {
  if (text.length < 12 || !/[.,;([{/]/.test(text)) return text
  return text.split(/(?<=[.,;([{/])(?=\S)/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ))
}

/**
 * Le texte d'une ligne avec ses morceaux changés (fiche 312, 2b ; revue UX, 3) : `<del>` barré côté
 * retiré, `<ins>` souligné côté ajouté — jamais la couleur seule. Un morceau vide marque
 * l'emplacement d'un ajout ou d'un retrait pur en face ; des blancs changés se voient.
 */
export function ChangedText({ spans, side }: { spans: readonly IntraSpan[]; side: 'del' | 'add' }) {
  return (
    <>
      {spans.map((span, k) => {
        if (!span.changed) return <Fragment key={k}>{breakable(span.text)}</Fragment>
        const text = visibleBlanks(span.text)
        const gap = span.text === '' ? ' gap' : ''
        return side === 'del' ? (
          <del key={k} className={`diff-changed${gap}`}>
            {breakable(text)}
          </del>
        ) : (
          <ins key={k} className={`diff-changed${gap}`}>
            {breakable(text)}
          </ins>
        )
      })}
    </>
  )
}

/**
 * Les deux cellules d'une ligne en mise en page compacte (vue Git) : la gouttière (le numéro
 * nouveau ; aucun pour une ligne retirée, l'ancien en infobulle — revue UX, 5 ; le « + » des
 * remarques par-dessus), puis le code, repliable avec un retrait suspendu (revue UX, 6) et
 * précédé, pour le lecteur d'écran seulement, de « Retirée, ligne 141 : » (revue UX, 9).
 */
export function CompactCells({
  row,
  other,
  intra,
  skipped,
  noteLabel,
  onNote
}: {
  row: DiffLine
  /** La ligne d'en face (paire), pour l'extrait d'une ligne très longue (F13). */
  other: string | undefined
  /** Morceaux changés de la paire, si elle est surlignée. */
  intra: IntraResult | undefined
  /** Pourquoi la paire n'est pas surlignée alors qu'elle aurait pu l'être (dit en infobulle). */
  skipped: 'many' | 'long' | undefined
  noteLabel?: string | undefined
  onNote?: ((shift: boolean) => void) | undefined
}) {
  const { t } = useTranslation()
  const number = row.type === 'del' ? row.oldNo : row.newNo
  const spoken =
    row.type === 'del'
      ? t('diff.sr.removed', { line: row.oldNo })
      : row.type === 'add'
        ? t('diff.sr.added', { line: row.newNo })
        : t('diff.sr.unchanged', { line: row.newNo })
  let code: ReactNode = breakable(row.text)
  if (row.text.length > LONG_LINE) {
    code = <LongLine text={row.text} other={other} side={row.type === 'add' ? 'add' : 'del'} />
  } else if (intra && !('skipped' in intra) && row.type !== 'ctx') {
    code = <ChangedText spans={row.type === 'del' ? intra.a : intra.b} side={row.type} />
  }
  return (
    <>
      <td
        className="diff-gutter-c"
        title={row.type === 'del' ? t('diff.oldLine', { line: row.oldNo }) : undefined}
      >
        <span className="diff-gutter-no" aria-hidden>
          {row.type === 'del' ? '' : number}
        </span>
        {onNote && (
          <button
            className="diff-note-add"
            aria-label={noteLabel}
            title={noteLabel}
            onClick={(e) => onNote(e.shiftKey)}
            data-testid="diff-note-add"
          >
            <MessageSquarePlus size={12} />
          </button>
        )}
      </td>
      <td
        className="diff-code"
        style={{ '--ind': `${Math.min(indentOf(row.text), 40)}ch` } as React.CSSProperties}
        // Une ligne très longue a son extrait surligné (F13) : rien à dire de plus.
        title={
          skipped && row.text.length <= LONG_LINE ? t(`diff.notHighlighted.${skipped}`) : undefined
        }
      >
        <span className="sr-only">{spoken}</span>
        {code}
      </td>
    </>
  )
}

/**
 * Mise en page compacte d'un diff (vue Git, 2b) : l'ordre affiché (paires alternées), la ligne
 * d'en face, les morceaux changés calculés à la demande pour les lignes rendues (bornés), et la
 * copie dans l'ordre de git.
 */
export function useCompactLayout(diff: DiffResult, compact: boolean) {
  const shape = useMemo(() => (compact ? compactLayout(diff.rows) : undefined), [compact, diff])
  const cache = useRef<{ shape: typeof shape; found: Map<number, IntraResult> }>({
    shape: undefined,
    found: new Map()
  })
  const pairOf = (i: number): DiffLine | undefined => {
    const partner = shape?.rows[i]?.partner
    const row = partner === undefined ? undefined : shape?.rows[partner]?.row
    return row && row.type !== 'skip' ? row : undefined
  }
  const intraOf = (i: number): IntraResult | undefined => {
    const shown = shape?.rows[i]
    if (!shown?.highlight || shown.partner === undefined) return undefined
    if (cache.current.shape !== shape) cache.current = { shape, found: new Map() }
    const key = Math.min(i, shown.partner)
    const known = cache.current.found.get(key)
    if (known) return known
    const del = shape?.rows[key]?.row
    const add = shape?.rows[key + 1]?.row
    if (!del || !add || del.type === 'skip' || add.type === 'skip') return undefined
    const found = intraline(del.text, add.text)
    cache.current.found.set(key, found)
    return found
  }
  const skippedOf = (i: number): 'many' | 'long' | undefined => {
    const shown = shape?.rows[i]
    if (shown?.partner === undefined) return undefined
    if (!shown.highlight) return 'many'
    const intra = intraOf(i)
    return intra && 'skipped' in intra && intra.skipped === 'long' ? 'long' : undefined
  }
  /** La copie rend l'ordre de git, avec les signes (revue UX, 8 et 9). */
  const onCopy = (event: ClipboardEvent<HTMLTableElement>) => {
    const selection = window.getSelection()
    if (!shape || !selection || selection.isCollapsed) return
    const picked = [...event.currentTarget.querySelectorAll<HTMLTableRowElement>('tr[data-index]')]
      .filter((tr) => selection.containsNode(tr, true))
      .map((tr) => shape.rows[Number(tr.dataset.index)])
      .filter((r): r is ShownRow => !!r)
    if (picked.length === 0) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', copiedText(picked))
  }
  /** Ce qu'une ligne affichée reçoit : la ligne d'en face, ses morceaux, pourquoi pas surlignée. */
  const compactOf = (i: number) => ({
    other: pairOf(i)?.text,
    intra: intraOf(i),
    skipped: skippedOf(i)
  })
  return { shape, compactOf, onCopy }
}

/** Seules les fins de ligne ou des blancs changent (revue UX, 8) : dit, le détail à la demande. */
export function LayoutOnly({ kind, onShow }: { kind: 'crlf' | 'blanks'; onShow: () => void }) {
  const { t } = useTranslation()
  return (
    <p className="diff-layout-only" data-testid="diff-layout-only">
      {t(`diff.layoutOnly.${kind}`)}{' '}
      <button type="button" className="link-button" onClick={onShow}>
        {t('diff.layoutOnly.show')}
      </button>
    </p>
  )
}
