import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GitFileChange } from '@shared/changes'
import { pruneChecked, setChecked } from '@shared/git-sections'
import { useSeen } from './useGitMemory'
import { rememberViewMemory, viewMemoryOf } from './view-memory'

/**
 * Les cases de la vue Git et les marques « apparu depuis » (E3), gardées par conversation (chasse
 * 1.4, F21) : un passage sur « Conversation », sur un autre onglet du panneau ou le panneau masqué
 * ne les perd pas. Un fichier parti (commité ailleurs, remis en état) sort des cases, et c'est dit
 * (`dropped`) ; revenu, il n'est pas recoché. Un « apparu » n'est jamais coché d'un geste groupé.
 * Un fichier en conflit n'entre jamais dans la sélection, quel que soit le geste (fiche 327, revue
 * de l'inc. 1, B1) : coché avant de passer en conflit, il en sort, et c'est dit (`conflicted`).
 */
export function useSelection(
  conversationId: string,
  files: readonly GitFileChange[],
  running: boolean,
  turnEndRead: number
) {
  const [kept] = useState(() => viewMemoryOf(conversationId))
  const [checkedState, setCheckedState] = useState<ReadonlySet<string>>(() =>
    pruneChecked(kept?.checked ?? new Set(), files)
  )
  const [dropped, setDropped] = useState<readonly string[]>(() => goneFrom(kept?.checked, files))
  // Au retour dans la vue aussi (seconde revue, R1b) : un coché passé en conflit pendant l'absence.
  const [conflicted, setConflicted] = useState<readonly string[]>(() =>
    conflictsIn(kept?.checked ?? new Set(), files)
  )
  // Ajusté pendant le rendu, à chaque nouvelle liste (pas dans un effet).
  const [listed, setListed] = useState(files)
  if (listed !== files) {
    setListed(files)
    const gone = goneFrom(checkedState, files)
    if (gone.length > 0) setDropped(gone)
    const now = conflictsIn(checkedState, files)
    if (now.length > 0) setConflicted(now)
    setCheckedState((before) => pruneChecked(before, files))
  }
  const checked = pruneChecked(checkedState, files)
  const conflictKey = files
    .filter((f) => f.conflict)
    .map((f) => f.path)
    .join('\n')
  const locked = useMemo(() => new Set(conflictKey ? conflictKey.split('\n') : []), [conflictKey])
  const check = useCallback(
    (paths: readonly string[], on: boolean) => {
      setDropped([])
      setConflicted([])
      // À la source : un conflit n'est jamais écrit dans les cases, ni gardé pour plus tard.
      const allowed = paths.filter((p) => !locked.has(p))
      setCheckedState((before) => setChecked(before, allowed, on))
    },
    [locked]
  )
  const { appeared, markSeen } = useSeen(files, running, turnEndRead, kept?.appeared)
  useEffect(() => {
    rememberViewMemory(conversationId, { checked: checkedState, appeared })
  }, [conversationId, checkedState, appeared])
  // Coché à la main : relu, il n'est plus « apparu depuis » (R9). Les gestes groupés ne cochent
  // jamais un « apparu » : pour eux, rien ne change.
  const checkRead = (paths: readonly string[], on: boolean) => {
    check(paths, on)
    if (on) markSeen(paths)
  }
  /** Après un commit : plus rien de coché. */
  const clear = () => {
    setCheckedState(new Set())
    setDropped([])
  }
  // Revue B (M4) : un fichier sorti puis revenu (en conflit après une fusion) n'est plus dit
  // « sans modification » ; seuls ceux qui restent absents de la liste le sont.
  const absent = dropped.filter((path) => !files.some((f) => f.path === path))
  // Décochés parce qu'en conflit : dit tant qu'ils le restent.
  const stillConflicted = conflicted.filter((path) => locked.has(path))
  return {
    checked,
    check,
    checkRead,
    clear,
    dropped: absent,
    conflicted: stillConflicted,
    appeared,
    markSeen
  }
}

/** Les cochés qui sont maintenant en conflit. */
function conflictsIn(checked: ReadonlySet<string>, files: readonly GitFileChange[]) {
  if (checked.size === 0) return []
  return files.filter((f) => f.conflict && checked.has(f.path)).map((f) => f.path)
}

/** Les cochés qui ne sont plus dans la liste. */
function goneFrom(checked: ReadonlySet<string> | undefined, files: readonly { path: string }[]) {
  if (!checked || checked.size === 0) return []
  const listed = new Set(files.map((f) => f.path))
  return [...checked].filter((p) => !listed.has(p))
}

const namesOf = (paths: readonly string[]) =>
  paths.map((p) => p.slice(p.lastIndexOf('/') + 1)).join(', ')

/** « app.js n'a plus de modification : décoché. » ; « todo.js est en conflit : décoché. » */
export function DroppedNote({
  paths,
  conflicted = []
}: {
  paths: readonly string[]
  conflicted?: readonly string[]
}) {
  const { t } = useTranslation()
  return (
    <>
      {paths.length > 0 && (
        <p className="git-note" role="status" data-testid="git-dropped">
          {t('changes.git.dropped', { count: paths.length, names: namesOf(paths) })}
        </p>
      )}
      {conflicted.length > 0 && (
        <p className="git-note" role="status" data-testid="git-dropped-conflict">
          {t('changes.git.droppedConflict', {
            count: conflicted.length,
            names: namesOf(conflicted)
          })}
        </p>
      )}
    </>
  )
}
