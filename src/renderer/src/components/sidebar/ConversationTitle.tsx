import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { ChevronDown } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import type { ConversationSummary } from '@shared/agent'
import { ConversationMenuItems, type ConversationActions } from './ConversationMenu'
import { useTranslation } from 'react-i18next'
import { isComposing } from '../../ime'
import { branchBase } from '@shared/branch'
import { Tip } from '../common/Menus'
import { useOriginFit } from './useOriginFit'

/**
 * Titre de la conversation dans la barre de titre (fiche 049), aligné à gauche : un clic ouvre le
 * menu de la conversation (le même que dans la barre latérale) ; « Renommer » édite le titre en
 * place.
 */
export function ConversationTitle({
  conversation,
  onRename,
  ...actions
}: Omit<ConversationActions, 'onRename' | 'onOpenBeside'> & {
  conversation: ConversationSummary
  onRename: (title: string) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const finish = (save: boolean) => {
    const title = draft?.trim()
    setDraft(null)
    if (save && title && title !== conversation.title) onRename(title)
  }
  if (draft !== null) {
    return (
      <input
        className="main-title-input no-drag"
        value={draft}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          // Composition IME : Entrée la valide, Échap l'annule ; rien pour le titre (fiche 304).
          if (isComposing(e)) return
          if (e.key === 'Enter') finish(true)
          if (e.key === 'Escape') finish(false)
        }}
        onBlur={() => finish(true)}
        aria-label={t('conversationTitle.label')}
        data-testid="title-input"
      />
    )
  }
  return (
    // Non modal : un menu modal qui ouvre une boîte (Supprimer) laisse la page bloquée aux clics
    // (`pointer-events: none` sur le body) une fois la boîte refermée.
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger className="main-title no-drag" data-testid="title-menu">
        <TitleText title={conversation.title} origin={conversation.branchedFrom?.title} />
        <ChevronDown size={14} className="main-title-chevron" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="menu" align="start" sideOffset={6}>
          <ConversationMenuItems
            conversation={conversation}
            testIdPrefix="title"
            {...actions}
            onRename={() => setDraft(conversation.title)}
          />
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

/**
 * D'où vient la conversation, dans l'en-tête après son titre : une fille dit d'où elle vient et y
 * ramène (fiche 117) ; une branche aussi (fiche 131), elle n'est plus rangée sous son origine.
 */
export function TitleOrigin({
  conversation,
  list,
  onSelect
}: {
  conversation: Pick<ConversationSummary, 'startedFrom' | 'branchedFrom'> & { title?: string }
  list: readonly Pick<ConversationSummary, 'id' | 'title'>[]
  onSelect: (id: string) => void
}) {
  const { t } = useTranslation()
  const mother = conversation.startedFrom
  // Le titre porte déjà « · branche » : l'origine ne le redit pas (revue UI, chasse 1.4).
  const title = conversation.title
  const marked = title !== undefined && branchBase(title, t('conversations.branchSuffix')) !== title
  if (mother) {
    return (
      <button
        className="main-title-origin no-drag"
        title={t('conversationTitle.fromTitle')}
        onClick={() => onSelect(mother.id)}
        data-testid="title-origin"
      >
        {t('conversationTitle.from', { title: mother.title })}
      </button>
    )
  }
  return conversation.branchedFrom ? (
    <BranchOrigin
      origin={conversation.branchedFrom}
      list={list}
      onSelect={onSelect}
      short={marked}
    />
  ) : null
}

/**
 * Origine d'une branche dans l'en-tête (fiche 131), comme « ↳ depuis » pour une fille : la branche
 * n'est plus rangée sous elle dans la barre latérale. Ramène à l'origine si elle existe encore ; son
 * titre actuel, sinon celui retenu à la création.
 */
export function BranchOrigin({
  origin,
  list,
  onSelect,
  short = false
}: {
  origin: { id: string; title: string }
  list: readonly Pick<ConversationSummary, 'id' | 'title'>[]
  onSelect: (id: string) => void
  /** Le titre dit déjà « branche » : « ↳ depuis « … » ». */
  short?: boolean
}) {
  const { t } = useTranslation()
  const current = list.find((c) => c.id === origin.id)
  const values = { title: current?.title ?? origin.title }
  const label = short
    ? t('conversationTitle.from', values)
    : t('conversationTitle.branchFrom', values)
  // Faute de place dans l'en-tête, l'origine se cache : « · branche » la dit dans son infobulle.
  const { ref, hidden: off } = useOriginFit<HTMLButtonElement & HTMLSpanElement>(label)
  const hidden = off ? { 'data-hidden': '' } : {}
  if (!current) {
    return (
      <span
        ref={ref}
        className="main-title-origin branch-origin"
        data-testid="title-branch-origin"
        {...hidden}
      >
        {label}
      </span>
    )
  }
  return (
    <button
      ref={ref}
      className="main-title-origin branch-origin no-drag"
      title={t('conversationTitle.branchFromTitle')}
      onClick={() => onSelect(current.id)}
      data-testid="title-branch-origin"
      {...hidden}
    >
      {label}
    </button>
  )
}

/**
 * Titre de la barre : celui d'une branche garde sa marque « · branche » entière, le reste se coupe
 * avant elle (revue UI, chasse 1.4, n° 10 : deux titres presque identiques dans la barre). La marque
 * dit d'où vient la branche dans son infobulle : en-tête sans place, l'origine n'y est plus écrite.
 */
function TitleText({ title, origin }: { title: string; origin?: string }) {
  const { t } = useTranslation()
  const suffix = t('conversations.branchSuffix')
  const base = origin === undefined ? title : branchBase(title, suffix)
  if (base === title || origin === undefined)
    return <span className="main-title-text">{title}</span>
  return (
    <>
      <span className="main-title-text">{base}</span>
      <Tip label={t('conversationTitle.branchMarkTitle', { title: origin })} side="bottom">
        <span className="main-title-mark" data-testid="title-branch-mark">
          · {title.slice(base.length + 3)}
        </span>
      </Tip>
    </>
  )
}
