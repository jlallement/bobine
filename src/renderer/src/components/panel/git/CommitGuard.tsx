import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CommitCheck } from '@shared/commit-check'
import type { EditorAction } from '../../../useEditor'
import { isComposing } from '../../../ime'

const names = (paths: readonly string[]) =>
  paths.map((p) => p.slice(p.lastIndexOf('/') + 1)).join(', ')

/**
 * Ce qu'un commit de la vue Git rencontre avant de partir (chasse dev 1.4, F2) : les fichiers non
 * fusionnés de la liste ou trouvés au clic, et les marqueurs des cochés, tenus pour les cochés du
 * moment seulement (`key`).
 */
export function useCommitGuard(
  listedConflicts: readonly string[],
  chosenKey: string,
  conversationId: string,
  chosen: readonly string[],
  /** Change à chaque lecture de la liste (« Actualiser », surveillance, fin de tour). */
  listRead: unknown
) {
  const [found, setFound] = useState<{ key: string; check: CommitCheck } | null>(null)
  // Avant le commit (revue de l'incrément 1, 3) : les cochés sont relus pour leurs marqueurs, une
  // fois les cases posées et à chaque lecture de la liste ; la ligne porte « marqueurs ? » comme
  // « secret ? ».
  const [preview, setPreview] = useState<ReadonlySet<string>>(new Set())
  const latest = useRef(chosen)
  useEffect(() => {
    latest.current = chosen
  })
  useEffect(() => {
    const check = window.api.changes.commitCheck as
      Window['api']['changes']['commitCheck'] | undefined
    const paths = latest.current
    if (!check || paths.length === 0 || !conversationId) return
    let alive = true
    const timer = setTimeout(() => {
      check(conversationId, [...paths])
        .then((result) => {
          if (alive) setPreview(new Set(result.markers.map((m) => m.path)))
        })
        .catch(() => {})
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // Relus aussi à chaque lecture de la liste : corrigé, le fichier perd sa pastille (revue 1b, 1).
  }, [chosenKey, conversationId, listRead])
  const marked = new Set(chosen.filter((p) => preview.has(p)))
  const current = found?.key === chosenKey ? found.check : undefined
  const unmerged = listedConflicts.length > 0 ? listedConflicts : (current?.unmerged ?? [])
  const markers = current?.markers ?? []
  return {
    unmerged,
    /** Les non fusionnés viennent du clic (la liste ne les montrait pas encore). */
    foundAtClick: listedConflicts.length === 0 && unmerged.length > 0,
    markers,
    /** Cochés qui portent des marqueurs, lus avant le commit. */
    marked,
    /** « Annuler » ou Échap sur l'avertissement des marqueurs : il part. */
    dismissMarkers: () => setFound(null),
    /** Vérifie au clic : `true` si le commit peut partir (`force` : marqueurs confirmés). */
    passes: async (conversationId: string, paths: string[], force: boolean) => {
      const check = window.api.changes.commitCheck as
        Window['api']['changes']['commitCheck'] | undefined
      if (!check) return true
      const result = await check(conversationId, paths)
      if (result.unmerged.length > 0 || (!force && result.markers.length > 0)) {
        setFound({ key: chosenKey, check: force ? { ...result, markers: [] } : result })
        return false
      }
      setFound(null)
      return true
    }
  }
}

/** Le commit refusé : des fichiers non fusionnés, à résoudre dans l'éditeur. */
export function ConflictStop({
  paths,
  editor,
  takeFocus = false
}: {
  paths: readonly string[]
  editor: EditorAction | null
  /** Trouvé au clic sur « Committer » (qui se grise) : le focus vient ici (I5). */
  takeFocus?: boolean
}) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (takeFocus) box.current?.focus()
  }, [takeFocus])
  const first = paths[0]
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="git-warn git-stop"
      role="status"
      data-testid="changes-commit-conflict"
    >
      <TriangleAlert size={13} aria-hidden />
      <span>
        {t('changes.dock.conflict', { count: paths.length, names: names(paths) })}
        {editor && first && (
          <>
            {' '}
            <button
              type="button"
              className="link-button"
              onClick={() => editor.open(first)}
              data-testid="changes-commit-conflict-open"
            >
              {t('editor.open', { editor: editor.name })}
            </button>
          </>
        )}
      </span>
    </div>
  )
}

/** Des marqueurs dans les cochés : dit lesquels, « Committer quand même » après confirmation. */
export function MarkersConfirm({
  markers,
  busy,
  onConfirm,
  onCancel
}: {
  markers: CommitCheck['markers']
  busy: boolean
  onConfirm: () => void
  /** Renoncer (« Annuler », Échap) : le focus revient à « Committer ». */
  onCancel: () => void
}) {
  const { t } = useTranslation()
  // Arrivée après un clic sur « Committer », qui se grise : le focus passe à « Committer quand
  // même », jamais à la saisie de la conversation (liste avant relecture, I5).
  const anyway = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    anyway.current?.focus()
  }, [])
  const where = markers
    .map((m) => t('changes.dock.markersAt', { name: names([m.path]), lines: m.lines.join(', ') }))
    .join(' ; ')
  return (
    // Ambré, comme « secret ? » : des marqueurs peuvent être légitimes (revue de l'incrément 1, 4).
    <div
      className="git-warn git-caution"
      role="alert"
      data-testid="changes-commit-markers"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !isComposing(e)) {
          e.preventDefault()
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <TriangleAlert size={13} aria-hidden />
      <span>{t('changes.dock.markers', { count: markers.length, where })}</span>
      {/* Deux vrais boutons de même taille, à droite (revue de l'utilisateur) : « Annuler » en
          contour, « Committer quand même » en contour ambré, jamais plein (action risquée). */}
      <span className="git-warn-actions">
        <button
          type="button"
          className="btn small"
          onClick={onCancel}
          data-testid="changes-commit-markers-cancel"
        >
          {t('worktreeCycle.commit.cancel')}
        </button>
        <button
          ref={anyway}
          type="button"
          className="btn small git-risky"
          disabled={busy}
          onClick={onConfirm}
          data-testid="changes-commit-anyway"
        >
          {t('changes.dock.commitAnyway')}
        </button>
      </span>
    </div>
  )
}
