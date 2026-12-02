/**
 * Puce du modèle et sa liste (fiches 090, 092). OpenCode propose une quarantaine de modèles : la
 * liste s'ouvre sur le modèle en cours, bornée à la place disponible, avec un champ de recherche
 * au-delà de 10. Une liste à la manière d'une combobox (et non un menu Radix, dont la recherche
 * par première lettre prendrait le focus du champ).
 */
import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown, Search, TriangleAlert } from 'lucide-react'
import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject
} from 'react'
import { useTranslation } from 'react-i18next'
import type { ControlValue, SessionControl } from '@shared/agent'
import { modelProvider, shortModelName } from '@shared/models'
import { Tip, useReturnFocus, valueLabel } from './Menus'
import { controlName } from '../../control-name'
import { modelMenuOrigin } from '../../model-menu-request'
import { hiddenEdges } from '../../scroll-edges'
import '../../model-chip.css'

export { modelProvider, shortModelName }

/** Au-delà, la liste a un champ de recherche. */
export const MODEL_SEARCH_THRESHOLD = 10

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/**
 * Options dans l'ordre affiché (groupes dans leur ordre d'apparition), filtrées sans casse ni
 * accents sur le nom, le groupe et l'identifiant (`gpt-6.1-sol`, recette 0.9 D11).
 */
export function modelOptions(control: SessionControl, query: string): SessionControl['options'] {
  const groups = [...new Set(control.options.map((o) => o.group))]
  const ordered = groups.flatMap((group) => control.options.filter((o) => o.group === group))
  const wanted = fold(query.trim())
  if (!wanted) return ordered
  return ordered.filter((o) => fold(`${o.name} ${o.group ?? ''} ${o.value}`).includes(wanted))
}

/**
 * Puce du modèle (réglage de catégorie `model`), à droite avant le choix de l'agent, comme dans
 * Claude Desktop : nom court, nom complet dans l'infobulle.
 */
export function ModelChip({
  control,
  disabled,
  onSetControl,
  className,
  icon,
  openRequest
}: {
  control: SessionControl
  disabled: boolean
  onSetControl: (id: string, value: ControlValue) => void
  /** Classe ajoutée à la puce (style discret de l'onglet « Session », fiche 166). */
  className?: string
  /** Icône avant le nom (onglet « Session ») ; la zone de saisie n'en a pas. */
  icon?: ReactNode
  /** Change à chaque demande d'ouvrir la liste (envoi retenu, modèle à choisir : fiche 314). */
  openRequest?: number
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // Ouverte à la demande d'un autre élément (bouton d'un avis) : le focus y revient (revue UI v3).
  const [requested, setRequested] = useState(false)
  // Choix fait depuis un avis : le focus quitte l'avis, le choix est dit aux lecteurs d'écran.
  const [announced, setAnnounced] = useState('')
  const returnFocus = useOriginFocus(useReturnFocus(), requested)
  const trigger = useRef<HTMLButtonElement>(null)
  // Nouvelle demande d'ouverture : la liste s'ouvre (état dérivé, sans effet).
  const [seenRequest, setSeenRequest] = useState(openRequest)
  if (openRequest !== seenRequest) {
    setSeenRequest(openRequest)
    if (openRequest && !disabled) {
      setOpen(true)
      setRequested(true)
    }
  }
  const name = valueLabel(control)
  // Modèle courant absent de la liste de l'agent (fiche 314) : « à choisir », jamais choisi pour lui.
  const toChoose = control.currentMissing === true
  const tip = toChoose
    ? t('sessionSettings.modelToChooseTip', { value: String(control.currentValue) })
    : t('sessionSettings.modelTip', { name: controlName(control), value: name })
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // Ouverte par la puce elle-même : le focus revient à la puce, comme toujours.
        if (next) {
          setRequested(false)
          setAnnounced('')
        }
      }}
    >
      <Tip label={tip}>
        <Popover.Trigger
          ref={trigger}
          className={`chip model-chip${toChoose ? ' to-choose' : ''}${className ? ` ${className}` : ''}`}
          disabled={disabled}
          data-testid="model-chip"
          {...(toChoose ? { 'data-to-choose': 'true' } : {})}
        >
          {toChoose ? <TriangleAlert size={14} /> : icon}
          <span className="chip-label">
            {toChoose ? t('sessionSettings.modelToChoose') : shortModelName(name)}
          </span>
          <ChevronDown size={14} />
        </Popover.Trigger>
      </Tip>
      <ModelPopover
        control={control}
        align="end"
        anchor={trigger}
        returnFocus={returnFocus}
        onPick={(value) => {
          // Un choix : l'avis se clôt, son bouton part ; le focus suit la règle de la puce.
          if (requested && value !== control.currentValue) {
            const option = control.options.find((o) => o.value === value)
            const chosen = shortModelName(option?.name ?? String(value))
            setAnnounced(t('transcript.notice.modelChosen', { name: chosen }))
          }
          setRequested(false)
          setOpen(false)
          if (value !== control.currentValue) onSetControl(control.id, value)
        }}
      />
      <span className="sr-only" role="status" aria-live="polite" data-testid="model-chosen-live">
        {announced}
      </span>
    </Popover.Root>
  )
}

/**
 * Bouton qui ouvre la même liste (carte d'un modèle refusé faute de connexion, fiche 210) ; seul un
 * autre modèle que celui en cours est rendu à `onPick`.
 */
export function ModelPickButton({
  control,
  className,
  testId,
  onPick,
  children
}: {
  control: SessionControl
  className: string
  testId: string
  onPick: (value: string) => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const returnFocus = useReturnFocus()
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={className} data-testid={testId}>
        {children}
      </Popover.Trigger>
      <ModelPopover
        control={control}
        align="start"
        returnFocus={returnFocus}
        onPick={(value) => {
          setOpen(false)
          if (value !== control.currentValue) onPick(value)
        }}
      />
    </Popover.Root>
  )
}

/** Écart de la liste à la puce (`sideOffset`) plus sa marge au bord de la fenêtre. */
const MENU_GAP = 8 + 12

/**
 * Côté où ouvrir la liste des modèles et hauteur qu'elle peut prendre (revue UI v3 de la 314) :
 * celui où il y a le plus de place autour de la puce, à 12 px au moins du bord. Bornée à cette
 * place, la liste tient de ce côté et n'est jamais retournée vers le côté le plus étroit.
 */
export function menuRoom(
  rect: { top: number; bottom: number },
  windowHeight: number
): { side: 'top' | 'bottom'; max: number } {
  const above = Math.round(rect.top - MENU_GAP)
  const below = Math.round(windowHeight - rect.bottom - MENU_GAP)
  return above >= below ? { side: 'top', max: above } : { side: 'bottom', max: below }
}

/**
 * Liste ouverte à la demande d'un autre élément (bouton d'un avis, revue UI v3) : fermée sans
 * choix, le focus revient à cet élément, avec son anneau, plutôt qu'à la puce.
 */
function useOriginFocus(
  base: ReturnType<typeof useReturnFocus>,
  requested: boolean
): ReturnType<typeof useReturnFocus> {
  return {
    ...base,
    onCloseAutoFocus: (event: Event) => {
      const from = requested ? modelMenuOrigin() : null
      if (from && !from.closest('[aria-hidden="true"]')) {
        // Rappelé plusieurs fois par fermeture : toujours le même élément, jamais la puce.
        event.preventDefault()
        if (document.activeElement !== from) from.focus({ focusVisible: true } as FocusOptions)
        return
      }
      base.onCloseAutoFocus(event)
    }
  }
}

function ModelPopover({
  control,
  align,
  anchor,
  returnFocus,
  onPick
}: {
  control: SessionControl
  align: 'start' | 'end'
  /** Puce ou bouton qui ouvre la liste : la place autour décide du côté. */
  anchor?: RefObject<HTMLElement | null>
  returnFocus: ReturnType<typeof useReturnFocus>
  onPick: (value: string) => void
}) {
  const [room, setRoom] = useState<ReturnType<typeof menuRoom> | null>(null)
  // Mesurée à l'ouverture (référence de rappel : avant l'affichage, sans effet) ; inchangée, rien.
  const measure = (node: HTMLDivElement | null) => {
    const from = anchor?.current
    if (!node || !from) return
    const next = menuRoom(from.getBoundingClientRect(), window.innerHeight)
    setRoom((was) => (was?.side === next.side && was.max === next.max ? was : next))
  }
  const searchable = control.options.length > MODEL_SEARCH_THRESHOLD
  const height = room ? Math.min(440, room.max) : undefined
  return (
    <Popover.Portal>
      <Popover.Content
        ref={measure}
        className="menu model-menu"
        side={room?.side ?? 'top'}
        align={align}
        sideOffset={8}
        collisionPadding={12}
        style={
          height === undefined
            ? undefined
            : searchable
              ? { height, maxHeight: height }
              : { maxHeight: height }
        }
        data-testid="model-menu-content"
        data-searchable={searchable ? '' : undefined}
        {...returnFocus}
        // Le focus va au champ de recherche (ou à la liste) : `ModelList` s'en charge.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <ModelList control={control} onPick={onPick} />
      </Popover.Content>
    </Popover.Portal>
  )
}

/** Liste des modèles : recherche, ↑ ↓ Entrée, ouverte sur le modèle en cours. */
function ModelList({
  control,
  onPick
}: {
  control: SessionControl
  onPick: (value: string) => void
}) {
  const { t } = useTranslation()
  const searchable = control.options.length > MODEL_SEARCH_THRESHOLD
  const [query, setQuery] = useState('')
  const visible = useMemo(() => modelOptions(control, query), [control, query])
  const current = String(control.currentValue)
  /** Place du modèle en cours dans une liste (la première option s'il n'y est pas). */
  const currentIn = (options: SessionControl['options']) =>
    Math.max(
      0,
      options.findIndex((o) => o.value === current)
    )
  const [active, setActive] = useState(() => currentIn(visible))
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  /** Ouverture : focus, et l'option en cours au milieu de la liste ; ensuite, gardée visible. */
  const opened = useRef(false)

  // Il reste des modèles à lire au-dessus ou au-dessous : ce bord s'estompe (revue UI v3).
  const [edges, setEdges] = useState('')
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    const measure = () => setEdges(hiddenEdges(box))
    measure()
    // Hauteur bornée une fois la liste placée (côté choisi) : les bords se relisent alors.
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [visible])
  useLayoutEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (!box) return
    if (!opened.current) {
      opened.current = true
      ;(input.current ?? box).focus({ preventScroll: true })
      if (row) box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2
      return
    }
    if (!row) return
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight
    }
  }, [active])

  const search = (value: string) => {
    setQuery(value)
    // Sans recherche, retour sur le modèle en cours ; sinon, la première option trouvée.
    setActive(value.trim() ? 0 : currentIn(modelOptions(control, value)))
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const count = visible.length
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (count) setActive((i) => (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const option = visible[active]
      if (option) onPick(option.value)
    }
  }

  const id = (index: number) => `model-option-${control.id}-${index}`
  const activeId = visible[active] ? id(active) : undefined
  return (
    <>
      <div className="menu-label">{controlName(control)}</div>
      {searchable && (
        <label className="model-search">
          <Search size={14} />
          <input
            ref={input}
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('modelMenu.search')}
            role="combobox"
            aria-expanded
            aria-controls={`model-list-${control.id}`}
            aria-activedescendant={activeId}
            aria-label={t('modelMenu.search')}
            spellCheck={false}
            data-testid="model-search"
          />
        </label>
      )}
      <div
        ref={list}
        id={`model-list-${control.id}`}
        className={`model-list${edges}`}
        onScroll={(event) => setEdges(hiddenEdges(event.currentTarget))}
        role="listbox"
        aria-label={controlName(control)}
        tabIndex={searchable ? -1 : 0}
        onKeyDown={searchable ? undefined : onKeyDown}
        aria-activedescendant={searchable ? undefined : activeId}
      >
        {visible.length === 0 && (
          <div className="menu-item model-none" data-testid="model-none">
            {t('modelMenu.none')}
          </div>
        )}
        {visible.map((option, index) => {
          const group = option.group !== visible[index - 1]?.group ? option.group : undefined
          const provider = modelProvider(option.name)
          // Même fournisseur qu'un modèle refusé (D31, fiche 266) : marqué par le main.
          const sibling = option.authLikely === true
          const selected = option.value === current
          return (
            <Fragment key={option.value}>
              {group && (
                <div className="menu-label" aria-hidden>
                  {group}
                </div>
              )}
              <div
                id={id(index)}
                role="option"
                aria-selected={selected}
                className={`menu-item model-option${option.authRequired ? ' model-auth-required' : ''}${sibling ? ' model-auth-likely' : ''}`}
                data-index={index}
                data-highlighted={index === active ? '' : undefined}
                onMouseMove={() => index !== active && setActive(index)}
                onClick={() => onPick(option.value)}
                title={
                  option.authRequired
                    ? `${option.name} — ${t('modelMenu.authRequiredTip')}`
                    : sibling
                      ? `${option.name} — ${t('modelMenu.authLikelyTip')}`
                      : option.name
                }
                data-testid={`control-${control.id}-${option.value}`}
              >
                <span className="menu-text">
                  <div className="menu-title">{shortModelName(option.name)}</div>
                  {option.description && <div className="menu-desc">{option.description}</div>}
                </span>
                {/* Refusé faute de connexion (fiche 210) : toujours choisissable. */}
                {option.authRequired && (
                  <span className="model-auth-tag" data-testid="model-auth-required">
                    {t('modelMenu.authRequired')}
                  </span>
                )}
                {sibling && (
                  <span className="model-auth-tag likely" data-testid="model-auth-likely">
                    {t('modelMenu.authLikely')}
                  </span>
                )}
                {provider && <span className="model-provider">{provider}</span>}
                {selected && <Check size={16} className="menu-check" />}
              </div>
            </Fragment>
          )
        })}
      </div>
    </>
  )
}
