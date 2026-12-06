import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  DEFAULT_COMMIT_STYLE,
  proposeCommitMessage,
  type CommitStyle
} from '@shared/commit-message'
import type { Preferences } from '@shared/preferences'
import type { CommitFile } from '@shared/worktree-cycle'
import { useCommitDraft } from './useCommitDraft'
import { keepMessage, keptMessageOf } from './git/view-memory'

/** Ce que le message de commit lit des réglages (fiche 312) : le format, la rédaction par l'agent. */
export interface CommitPrefs {
  style: CommitStyle
  /** « Rédigé par l'agent » (fiche 246) : sans lui, aucune rédaction ne part. */
  draft: boolean
  /** Les réglages sont connus (sinon, valeurs par défaut). */
  known: boolean
}

const prefsOf = (p: Preferences): CommitPrefs => ({
  style: { conventional: p.commitConventional, gitmoji: p.commitGitmoji },
  draft: p.commitDraftEnabled,
  known: true
})

/** Réglages du message de commit, suivis quand ils changent (Réglages › Général). */
export function useCommitPrefs(): CommitPrefs {
  const [prefs, setPrefs] = useState<CommitPrefs>({
    style: DEFAULT_COMMIT_STYLE,
    draft: true,
    known: false
  })
  useEffect(() => {
    // Essais de composants : pas de réglages, les valeurs par défaut.
    const settings = window.api.settings as Window['api']['settings'] | undefined
    if (!settings) return
    let alive = true
    settings
      .get()
      .then((s) => alive && setPrefs(prefsOf(s.preferences)))
      .catch(() => {})
    const off = settings.onChanged((s) => setPrefs(prefsOf(s.preferences)))
    return () => {
      alive = false
      off()
    }
  }, [])
  return prefs
}

/**
 * Le message de commit d'un formulaire (fiches 246, 312) : la proposition de Bobine tout de suite,
 * d'après les fichiers cochés et le format réglé ; la réponse de l'agent la remplace tant que
 * l'utilisateur n'y a pas touché. Le champ reste modifiable pendant la rédaction.
 *
 * La rédaction par l'agent ne part qu'au clic (« ✦ Rédiger », `restart`) : cocher des fichiers ne
 * la lance jamais (décision du 2026-12-06, fiche 246) — chaque rédaction est une session à part,
 * qui coûte.
 *
 * `remember` (pupitre de la vue Git, F21) : la retouche et la réponse de l'agent survivent au
 * démontage, par conversation ; `forget` les laisse (après un commit).
 */
export function useCommitMessage(
  conversationId: string,
  files: readonly CommitFile[],
  remember = false
) {
  const prefs = useCommitPrefs()
  const memory = remember && conversationId ? `conversation:${conversationId}` : undefined
  const draft = useCommitDraft(conversationId, files, memory)
  const { state, start, stale } = draft
  // Retouche de l'utilisateur. Seul un clic (« ✦ Rédiger », « Rédiger à nouveau », « Réessayer »,
  // `restart`) ou « Utiliser sa proposition » la laisse : `resets` compte ces clics. `during` :
  // retouchée pendant la rédaction, avant la réponse.
  const [resets, setResets] = useState(0)
  const key = files.map((f) => `${f.status}:${f.path}`).join('\n')
  // `files` : les cochés au moment de la retouche ; d'autres depuis, c'est dit (I8).
  const [retouched, setRetouched] = useState<{
    resets: number
    text: string
    during: boolean
    files: string
  } | null>(() => {
    const kept = memory ? keptMessageOf(memory) : undefined
    return kept ? { resets: 0, ...kept } : null
  })
  // Relecture du lot D : la retouche d'avant un clic sur « ✦ Rédiger » est gardée ici ; si la
  // rédaction finit en repli (« Arrêter », délai, refus…), elle revient dans le champ au lieu de la
  // proposition de Bobine — le texte de l'utilisateur n'est jamais perdu.
  const [beforeClick, setBeforeClick] = useState<typeof retouched>(null)
  const result = state?.status === 'done' ? state.result : undefined
  const own = retouched?.resets === resets ? retouched : null
  const restored =
    !own && result?.source === 'fallback' && beforeClick?.resets === resets ? beforeClick : null
  const current = own ?? restored
  const edited = current ? current.text : null
  useEffect(() => {
    if (memory)
      keepMessage(
        memory,
        edited === null
          ? null
          : { text: edited, during: !!current?.during, files: current?.files ?? '' }
      )
  }, [memory, edited, current?.during, current?.files])
  const drafting = state?.status === 'drafting'
  const answered = state?.status === 'done'
  const setEdited = (text: string) =>
    setRetouched((before) => ({
      resets,
      text,
      during: before?.resets === resets ? before.during : !answered,
      files: key
    }))
  const restart = () => {
    setBeforeClick(current ? { ...current, resets: resets + 1, during: false } : null)
    setResets((n) => n + 1)
    start()
  }
  // Le format au moment de la réponse (seconde revue C, B) : changé depuis, ou la rédaction par
  // l'agent coupée, le champ non retouché reprend la proposition de Bobine au format du moment.
  const styleKey = `${prefs.style.conventional}|${prefs.style.gitmoji}`
  const [answer, setAnswer] = useState({ result, styleKey })
  if (answer.result !== result) setAnswer({ result, styleKey })
  const sameStyle = answer.result !== result || answer.styleKey === styleKey
  const agent =
    result?.source === 'agent' && !stale && sameStyle && prefs.draft ? result.message : undefined
  const proposed = files.length > 0 ? (agent ?? proposeCommitMessage(files, prefs.style)) : ''
  // Pendant la rédaction, le sujet reçu jusqu'ici prend la place de la proposition (fiche 327).
  const streamed = state?.status === 'drafting' && state.text ? state.text : undefined
  const message = edited ?? streamed ?? proposed
  /** L'agent a répondu après une retouche : son message attend, le texte de l'utilisateur reste. */
  const waiting = edited !== null && !!agent && current?.during === true && agent !== edited
  return {
    ...draft,
    prefs,
    message,
    edited: edited !== null,
    /** Le message retouché a été écrit pour d'autres cochés (liste avant relecture, I8). */
    editedStale: !!current && current.files !== key,
    /** Le champ montre la réponse de l'agent (ni retouchée, ni remplacée par la proposition). */
    agentShown: edited === null && !!agent,
    setEdited,
    drafting,
    /** Le message de l'agent qui attend (voir `waiting`), à reprendre d'un clic. */
    waiting: waiting ? agent : undefined,
    useAgent: () => {
      setRetouched(null)
      setBeforeClick(null)
    },
    /**
     * Après un commit : la retouche et la rédaction sont laissées, la prochaine sélection part de
     * la proposition ; « ✦ Rédiger » en demande une nouvelle (chasse dev 1.4, F3).
     */
    forget: () => {
      setRetouched(null)
      setBeforeClick(null)
      draft.reset()
    },
    restart
  }
}

/**
 * Fiche 325 (recette 1.4, f2) : le texte écrit par la machine (proposition de Bobine, réponse de
 * l'agent) est **sélectionné** quand il arrive dans le champ qui a le focus, et quand le champ
 * prend le focus (Tab ou clic : revue A, m1). La frappe le remplace au lieu de s'y coller
 * (« …modulechore: wip ») ; → le garde, pour le compléter ; ⌘Z (Annuler) le rend après une frappe :
 * le texte posé par la machine est la valeur du champ avant la frappe, que la pile d'annulation
 * native rétablit (décision de Jérôme, revue de la 325). Rien ne bouge une fois le message
 * retouché : une retouche n'est jamais remplacée sans clic (fiche 246).
 */
export function useSelectMachineText(
  field: RefObject<HTMLTextAreaElement | null>,
  message: string,
  edited: boolean
) {
  // Le focus vient d'arriver par un clic : la souris relâchée poserait le curseur au point du clic.
  // Noté à la souris enfoncée sur un champ qui n'a pas le focus (relecture du lot D) : un focus posé
  // par l'app (« ✦ Rédiger ») ne fait pas sélectionner tout au premier clic de l'utilisateur.
  const clicked = useRef(false)
  const selectAll = () => {
    const el = field.current
    if (el && !edited) el.setSelectionRange(0, el.value.length)
  }
  useEffect(() => {
    if (document.activeElement === field.current) selectAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relancé à chaque texte posé, pas à chaque rendu
  }, [field, message, edited])
  return {
    onMouseDown: () => {
      clicked.current = document.activeElement !== field.current
    },
    onFocus: () => {
      selectAll()
    },
    onMouseUp: (event: { preventDefault: () => void }) => {
      if (!clicked.current) return
      clicked.current = false
      if (edited) return
      event.preventDefault()
      selectAll()
    },
    onKeyUp: () => {
      clicked.current = false
    }
  }
}
