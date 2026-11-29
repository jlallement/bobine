import * as Dropdown from '@radix-ui/react-dropdown-menu'
import {
  Bot,
  Check,
  ChevronDown,
  CircleExclamationPoint,
  Contrast,
  Monitor,
  MonitorSmartphone,
  Hand,
  Moon,
  RotateCcwSquare,
  RotateCw,
  Smartphone,
  Sun
} from 'lucide-react'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject
} from 'react'
import { useTranslation } from 'react-i18next'
import type { BrowserDeviceRequest, BrowserState } from '@shared/browser'
import {
  BROWSER_DEVICES,
  SCREEN_SIZE_MAX,
  SCREEN_SIZE_MIN,
  deviceScreen,
  isScreenSize,
  parsePastedSize,
  parseSizeField
} from '@shared/browser-devices'
import { Tip } from '../common/Menus'
import {
  agentHolds,
  agentWhat,
  chosen,
  customFrom,
  deviceLabel,
  menuValue,
  presetName,
  rotated,
  scalePercent,
  shownSize,
  shownTheme,
  stepped,
  withTheme,
  type ThemeChoice
} from './device-bar-model'
import '../../device-bar.css'
import { isComposing } from '../../ime'

/** `t` des fonctions pures du modèle : clés construites à partir de la liste d'appareils. */
type Translate = (key: string, options?: Record<string, unknown>) => string

const RESPONSIVE: BrowserDeviceRequest = { kind: 'responsive', colorScheme: null }

/**
 * Issue d'un geste envoyé au main : accepté (`true`) ou refusé (`false`). Un refus se voit dans la
 * barre (ou une puce de l'adresse, barre fermée), dit avec les mots de l'interface ; le geste
 * accepté suivant l'efface (revue du quatrième passage).
 */
export type DeviceReport = (accepted: boolean) => void

/**
 * Envoie le réglage au main pour l'onglet regardé (tout geste y efface l'essai de l'agent). Le
 * dernier réglage de la conversation est tenu par le main (`BrowserState.lastDevice`), qui ne garde
 * que ce qu'il a accepté ; un refus est dit, jamais avalé. Le texte brut du main (français,
 * identifiants internes) n'est jamais montré : un onglet fermé par l'agent pendant le geste suffit
 * à le provoquer.
 */
export function sendDevice(
  state: BrowserState,
  device: BrowserDeviceRequest | null,
  report: DeviceReport
): Promise<void> {
  return window.api.browser.setDevice(state.conversationId, state.activeTab, device).then(
    () => report(true),
    () => report(false)
  )
}

/**
 * Bouton « Appareil » de la barre d'adresse (fiche 295) : enfoncé tant que la barre est ouverte ;
 * la barre **est** le réglage (fermée : largeur du panneau, thème Auto).
 */
export function DeviceButton({
  state,
  report
}: {
  state: BrowserState | null
  report: DeviceReport
}) {
  const { t } = useTranslation()
  const open = !!state?.device
  return (
    <Tip label={t('browser.device.button')}>
      <button
        type="button"
        className={`icon-button small browser-device-toggle${open ? ' active' : ''}`}
        disabled={!state}
        aria-pressed={open}
        aria-label={t('browser.device.button')}
        onClick={() => {
          if (!state) return
          void sendDevice(state, open ? null : (state.lastDevice ?? RESPONSIVE), report)
        }}
        data-testid="browser-device"
      >
        <MonitorSmartphone size={15} />
      </button>
    </Tip>
  )
}

/**
 * Barre « Appareil » (fiche 295, maquette validée) : menu d'appareils, largeur × hauteur,
 * rotation, échelle, thème. **Hauteur fixe** : rien de ce que dit l'état (essai de l'agent,
 * réglage non appliqué, valeurs) ne change la zone de la page, posée par le main sous la barre
 * (sinon chaque prise de Chromium referait la mise en page). Seule une saisie invalide, geste de
 * l'utilisateur, ajoute sa ligne d'erreur dessous.
 */
export function DeviceBar({
  state: received,
  report,
  refused = false
}: {
  state: BrowserState
  report: DeviceReport
  /** Le dernier geste a été refusé par le main : dit dans la barre jusqu'au prochain accepté. */
  refused?: boolean
}) {
  const { t, i18n } = useTranslation()
  const tr = t as unknown as Translate
  // Réglage parti, pas encore revenu du main : la barre part de lui (deux gestes rapides, collage
  // puis ↑, ne repartent pas de l'ancien). Retiré dès que le main a répondu.
  const [pending, setPending] = useState<BrowserDeviceRequest | undefined>(undefined)
  const state =
    pending && agentHolds(received).screen === false ? { ...received, device: pending } : received
  const device = state.device ?? RESPONSIVE
  const shown = shownSize(state)
  const theme = shownTheme(state)
  const scale = scalePercent(state)
  const what = agentWhat(state, tr)
  const errorId = useId()
  const statusId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [drafts, setDrafts] = useState<{ width?: string; height?: string }>({})
  const [invalid, setInvalid] = useState<'width' | 'height' | undefined>(undefined)
  const focusTrigger = () => trigger.current?.focus()

  const number = new Intl.NumberFormat(i18n.language)
  const edited =
    (drafts.width !== undefined && drafts.width !== String(shown.width ?? '')) ||
    (drafts.height !== undefined && drafts.height !== String(shown.height ?? ''))
  const label = edited ? t('browser.device.custom') : deviceLabel(device, tr)
  const send = (next: BrowserDeviceRequest | undefined) => {
    if (!next) return
    setPending(next)
    // L'état du main arrive avant la réponse de l'appel (même canal, dans l'ordre).
    void sendDevice(state, next, report).finally(() =>
      setPending((current) => (current === next ? undefined : current))
    )
  }
  /** Applique une taille tapée, collée ou pas à pas ; invalide : rien ne part. */
  const apply = (size: { width?: number; height?: number }, field: 'width' | 'height') => {
    const values = [size.width, size.height].filter((v) => v !== undefined)
    if (!values.every((v) => isScreenSize(v))) {
      setInvalid(field)
      return false
    }
    setInvalid(undefined)
    setDrafts({})
    send(customFrom(device, shown, size))
    return true
  }
  const revert = () => {
    setDrafts({})
    setInvalid(undefined)
  }

  const field = (name: 'width' | 'height') => (
    <SizeField
      name={name}
      label={t(name === 'width' ? 'browser.device.width' : 'browser.device.height')}
      value={shown[name]}
      auto={shown.auto}
      draft={drafts[name]}
      invalid={invalid === name}
      errorId={errorId}
      tip={scale !== undefined ? t('browser.device.scaleTip', { percent: scale }) : undefined}
      onDraft={(text) => setDrafts((d) => ({ ...d, [name]: text }))}
      onCommit={(text) => {
        const value = parseSizeField(text)
        if (value === undefined) {
          setInvalid(name)
          return false
        }
        return apply({ [name]: value }, name)
      }}
      onPastePair={(pair) => {
        setDrafts({ width: String(pair.width), height: String(pair.height) })
        return apply(pair, name)
      }}
      onStep={(delta) => {
        const base = parseSizeField(drafts[name] ?? '') ?? shown[name]
        if (base !== undefined) apply({ [name]: stepped(base, delta) }, name)
      }}
      onCancel={() => {
        revert()
        focusTrigger()
      }}
      onLeave={(text) => {
        const value = parseSizeField(text)
        if (value === undefined || !isScreenSize(value)) revert()
        else apply({ [name]: value }, name)
      }}
    />
  )

  const agentMode = what !== undefined
  const sentence = what !== undefined ? t('browser.device.agentTip', { what }) : undefined
  const bar = useRef<HTMLDivElement>(null)
  const takeBack = useRef<HTMLButtonElement>(null)
  // Saisie en cours quand l'agent prend la main : abandonnée (décision du tech lead : l'agent a la
  // main), mais dite aux lecteurs d'écran, pas perdue en silence (revue du quatrième passage).
  const [dropped, setDropped] = useState(false)
  const pendingInput = Object.keys(drafts).length > 0 || invalid !== undefined
  useModeFocus(agentMode, bar, takeBack, () => {
    setDropped(agentMode && pendingInput)
    revert()
  })

  return (
    <>
      <div
        ref={bar}
        className="device-bar"
        role="toolbar"
        aria-label={t('browser.device.bar')}
        data-testid="device-bar"
        data-status={!agentMode && state.unapplied ? '' : undefined}
        data-agent={agentMode ? '' : undefined}
      >
        {what !== undefined ? (
          <AgentLine
            what={what}
            scale={scale}
            takeBackRef={takeBack}
            onTakeBack={() => void sendDevice(state, device, report)}
          />
        ) : (
          <>
            <DeviceMenu
              triggerRef={trigger}
              device={device}
              label={label}
              onChoose={(value) => {
                revert()
                send(chosen(value, device.colorScheme))
              }}
            />
            <span className="device-size">
              {field('width')}
              <span aria-hidden="true">{t('browser.device.times')}</span>
              {field('height')}
            </span>
            <Tip label={t('browser.device.rotate')}>
              <button
                type="button"
                className="icon-button small"
                aria-label={t('browser.device.rotate')}
                disabled={device.kind === 'responsive'}
                onClick={() => send(rotated(device))}
                data-testid="device-rotate"
              >
                <RotateCcwSquare size={15} />
              </button>
            </Tip>
            {scale !== undefined && (
              <Tip label={t('browser.device.scaleTip', { percent: scale })}>
                <span
                  className="device-scale"
                  aria-label={t('browser.device.scaleTip', { percent: scale })}
                  data-testid="device-scale"
                >
                  {t('browser.device.scale', { percent: scale })}
                </span>
              </Tip>
            )}
            <div className="device-status" data-testid="device-status">
              {refused && (
                <span className="device-refused" data-testid="device-refused">
                  <CircleExclamationPoint size={13} className="device-status-icon" aria-hidden />
                  <span className="device-status-text">{t('browser.device.refused')}</span>
                </span>
              )}
              {!refused && state.unapplied && (
                <>
                  <CircleExclamationPoint size={13} className="device-status-icon" aria-hidden />
                  <span className="device-status-text" id={statusId}>
                    {t('browser.device.unapplied')}
                  </span>
                  <Tip label={t('browser.device.unapplied')}>
                    <button
                      type="button"
                      className="link-button device-status-action"
                      aria-describedby={statusId}
                      onClick={() => {
                        trigger.current?.focus()
                        void sendDevice(state, device, report)
                      }}
                      aria-label={t('browser.device.retry')}
                      data-testid="device-retry"
                    >
                      <span className="device-status-action-icon" aria-hidden="true">
                        <RotateCw size={14} />
                      </span>
                      <span className="device-status-action-text">{t('browser.device.retry')}</span>
                    </button>
                  </Tip>
                </>
              )}
            </div>
            <ThemeChoices value={theme} onChange={(next) => send(withTheme(device, next))} />
          </>
        )}
        {/*
          Annonce discrète : l'essai de l'agent (une fois, à son début ; la saisie abandonnée s'il
          y en avait une), un refus, sinon le réglage. En Adaptatif, sans la taille de la zone,
          qui change à chaque pixel quand on tire le panneau.
        */}
        <span className="sr-only" role="status" data-testid="device-announce">
          {sentence !== undefined
            ? dropped
              ? t('browser.device.agentDropped', { sentence })
              : sentence
            : refused
              ? t('browser.device.refused')
              : device.kind === 'responsive'
                ? deviceLabel(device, tr)
                : t('browser.device.announce', {
                    name: deviceLabel(device, tr),
                    size: t('browser.device.size', {
                      width: shown.width ?? '',
                      height: shown.height ?? ''
                    })
                  })}
        </span>
      </div>
      {invalid && (
        <div className="browser-error" id={errorId} role="alert" data-testid="device-invalid">
          {t('browser.device.invalid', {
            min: number.format(SCREEN_SIZE_MIN),
            max: number.format(SCREEN_SIZE_MAX)
          })}
        </div>
      )}
    </>
  )
}

/**
 * Le focus ne se perd jamais quand la barre change de forme (fiche 295) : s'il était sur un
 * élément qui disparaît, il va sur « Reprendre la main » au début de l'essai de l'agent, et sur le
 * bouton « Appareil » à sa fin. Un brouillon de saisie est abandonné au changement.
 */
function useModeFocus(
  agentMode: boolean,
  bar: RefObject<HTMLDivElement | null>,
  takeBack: RefObject<HTMLButtonElement | null>,
  revert: () => void
): void {
  const last = useRef<Element | null>(null)
  const mode = useRef(agentMode)
  useEffect(() => {
    const root = bar.current
    if (!root) return
    const note = (event: FocusEvent) => (last.current = event.target as Element)
    root.addEventListener('focusin', note)
    return () => root.removeEventListener('focusin', note)
  }, [bar])
  useLayoutEffect(() => {
    if (mode.current === agentMode) return
    mode.current = agentMode
    revert()
    const lost =
      !!last.current &&
      !last.current.isConnected &&
      (document.activeElement === null || document.activeElement === document.body)
    if (!lost) return
    if (agentMode) takeBack.current?.focus()
    else
      bar.current
        ?.closest('.browser-tab')
        ?.querySelector<HTMLButtonElement>('.browser-device-toggle')
        ?.focus()
  })
}

/**
 * Pendant l'essai de l'agent (décision de Jérôme, 2026-11-28) : la barre ne dit que lui — l'icône,
 * ce qu'il essaie (taille, thème, échelle si la page est réduite) et « Reprendre la main ». La
 * phrase se raccourcit avec la largeur (requêtes de conteneur) ; le bouton reste toujours là.
 */
function AgentLine({
  what,
  scale,
  takeBackRef,
  onTakeBack
}: {
  what: string
  scale: number | undefined
  takeBackRef: RefObject<HTMLButtonElement | null>
  onTakeBack: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="device-agent" data-testid="device-agent">
      <Tip label={t('browser.device.agentTip', { what })}>
        <span className="device-agent-text" aria-hidden="true">
          <Bot size={14} className="device-agent-icon" />
          <span className="device-agent-long">{t('browser.device.agent', { what })}</span>
          <span className="device-agent-short">{what}</span>
          {scale !== undefined && (
            <span className="device-agent-scale">
              {t('browser.device.agentScale', { percent: scale })}
            </span>
          )}
        </span>
      </Tip>
      <button
        ref={takeBackRef}
        type="button"
        className="link-button device-status-action"
        aria-label={t('browser.device.takeBack')}
        onClick={onTakeBack}
        data-testid="device-take-back"
      >
        <span className="device-status-action-icon" aria-hidden="true">
          <Hand size={14} />
        </span>
        <span className="device-status-action-text">{t('browser.device.takeBack')}</span>
      </button>
    </div>
  )
}

/** Icône du choix : téléphone ou tablette, écran d'ordinateur, ou les deux (Adaptatif). */
function deviceIcon(device: BrowserDeviceRequest): ReactNode {
  if (device.kind === 'responsive') return <MonitorSmartphone size={14} />
  const mobile = deviceScreen(device)?.mobile ?? false
  return mobile ? <Smartphone size={14} /> : <Monitor size={14} />
}

function DeviceMenu({
  triggerRef,
  device,
  label,
  onChoose
}: {
  triggerRef: RefObject<HTMLButtonElement | null>
  device: BrowserDeviceRequest
  label: string
  onChoose: (value: string) => void
}) {
  const { t } = useTranslation()
  const tr = t as unknown as Translate
  const footId = useId()
  const custom = device.kind === 'custom' ? device : undefined
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger
        ref={triggerRef}
        className="device-trigger"
        aria-label={t('browser.device.menu', { name: label })}
        data-testid="device-menu"
      >
        <span className="device-trigger-icon" aria-hidden="true">
          {deviceIcon(device)}
        </span>
        <span className="device-trigger-text">{label}</span>
        <ChevronDown size={13} className="device-trigger-chevron" aria-hidden="true" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="menu device-menu"
          align="start"
          side="bottom"
          sideOffset={6}
          collisionPadding={12}
          aria-describedby={footId}
          data-testid="device-menu-list"
        >
          <Dropdown.RadioGroup value={menuValue(device)} onValueChange={onChoose}>
            <MenuChoice value="responsive" name={t('browser.device.responsive')}>
              {t('browser.device.responsiveHint')}
            </MenuChoice>
            <Dropdown.Separator className="menu-separator" />
            {BROWSER_DEVICES.map((preset) => (
              <MenuChoice key={preset.id} value={preset.id} name={presetName(preset, tr)}>
                {t('browser.device.size', { width: preset.width, height: preset.height })}
              </MenuChoice>
            ))}
            {custom && (
              <MenuChoice value="custom" name={t('browser.device.custom')}>
                {t('browser.device.size', { width: custom.width, height: custom.height })}
              </MenuChoice>
            )}
          </Dropdown.RadioGroup>
          <Dropdown.Separator className="menu-separator" />
          <div className="menu-foot device-menu-foot" id={footId}>
            <p>{t('browser.device.honest')}</p>
            <p>{t('browser.device.reload')}</p>
          </div>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

function MenuChoice({
  value,
  name,
  children
}: {
  value: string
  name: string
  children: ReactNode
}) {
  return (
    <Dropdown.RadioItem
      value={value}
      className="menu-item device-menu-item"
      data-testid={`device-choice-${value}`}
    >
      <span className="device-menu-check">
        <Dropdown.ItemIndicator>
          <Check size={14} className="menu-check" />
        </Dropdown.ItemIndicator>
      </span>
      <span className="menu-text">{name}</span>
      <span className="menu-value device-menu-size">{children}</span>
    </Dropdown.RadioItem>
  )
}

/**
 * Champ de largeur ou de hauteur (fiche 295) : Entrée ou sortie appliquent, Échap rend la dernière
 * valeur appliquée, ↑ / ↓ ± 1 et Maj ± 10 tout de suite, « 390x844 » collé remplit les deux.
 */
function SizeField({
  name,
  label,
  value,
  auto,
  draft,
  invalid,
  errorId,
  tip,
  onDraft,
  onCommit,
  onPastePair,
  onStep,
  onCancel,
  onLeave
}: {
  name: 'width' | 'height'
  label: string
  value: number | undefined
  auto: boolean
  draft: string | undefined
  invalid: boolean
  errorId: string
  /** Échelle de la page, dite ici quand la barre est trop étroite pour l'afficher. */
  tip: string | undefined
  onDraft: (text: string) => void
  onCommit: (text: string) => boolean
  onPastePair: (pair: { width: number; height: number }) => boolean
  onStep: (delta: number) => void
  onCancel: () => void
  onLeave: (text: string) => void
}) {
  const cancelled = useRef(false)
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Composition IME : Entrée la valide, Échap l'annule (fiche 304).
    if (isComposing(event)) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (draft !== undefined) onCommit(draft)
    } else if (event.key === 'Escape' && !isComposing(event)) {
      event.preventDefault()
      event.stopPropagation()
      cancelled.current = true
      onCancel()
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const step = event.shiftKey ? 10 : 1
      onStep(event.key === 'ArrowUp' ? step : -step)
    }
  }
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pair = parsePastedSize(event.clipboardData.getData('text'))
    if (!pair) return
    event.preventDefault()
    onPastePair(pair)
  }
  const input = (
    <input
      className={`device-field${auto && draft === undefined ? ' auto' : ''}`}
      value={draft ?? (value === undefined ? '' : String(value))}
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? errorId : undefined}
      onChange={(event) => onDraft(event.target.value)}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={() => {
        if (cancelled.current) {
          cancelled.current = false
          return
        }
        if (draft !== undefined) onLeave(draft)
      }}
      data-testid={`device-${name}`}
    />
  )
  return tip ? (
    <Tip label={tip} className="device-field-tip">
      {input}
    </Tip>
  ) : (
    input
  )
}

const THEMES: { value: ThemeChoice; key: string; icon: ReactNode }[] = [
  { value: 'auto', key: 'browser.device.themeAuto', icon: <Contrast size={14} /> },
  { value: 'light', key: 'browser.device.themeLight', icon: <Sun size={14} /> },
  { value: 'dark', key: 'browser.device.themeDark', icon: <Moon size={14} /> }
]

/**
 * Thème de la page : Auto, Clair, Sombre (groupe de boutons, flèches comme des boutons radio) ;
 * barre étroite : un bouton à icône qui ouvre le même choix en menu.
 */
function ThemeChoices({
  value,
  onChange
}: {
  value: ThemeChoice
  onChange: (value: ThemeChoice) => void
}) {
  const { t } = useTranslation()
  const tr = t as unknown as Translate
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const index = THEMES.findIndex((theme) => theme.value === value)
  const move = (event: KeyboardEvent, from: number) => {
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (!delta) return
    event.preventDefault()
    const next = (from + delta + THEMES.length) % THEMES.length
    buttons.current[next]?.focus()
    onChange((THEMES[next] as (typeof THEMES)[number]).value)
  }
  const current = THEMES[index] ?? (THEMES[0] as (typeof THEMES)[number])
  return (
    <>
      <Tip label={t('browser.device.themeTip')}>
        <div
          className="segmented device-theme"
          role="radiogroup"
          aria-label={t('browser.device.theme')}
          data-testid="device-theme"
        >
          {THEMES.map((theme, i) => (
            <button
              key={theme.value}
              ref={(element) => {
                buttons.current[i] = element
              }}
              type="button"
              role="radio"
              aria-checked={theme.value === value}
              tabIndex={theme.value === value ? 0 : -1}
              className={theme.value === value ? 'active' : ''}
              onClick={() => onChange(theme.value)}
              onKeyDown={(event) => move(event, i)}
              data-testid={`device-theme-${theme.value}`}
            >
              {tr(theme.key)}
            </button>
          ))}
        </div>
      </Tip>
      <Dropdown.Root modal={false}>
        <Tip label={t('browser.device.themeCurrent', { theme: tr(current.key) })}>
          <Dropdown.Trigger
            className="icon-button small device-theme-compact"
            aria-label={t('browser.device.themeCurrent', { theme: tr(current.key) })}
            data-testid="device-theme-menu"
          >
            {current.icon}
          </Dropdown.Trigger>
        </Tip>
        <Dropdown.Portal>
          <Dropdown.Content className="menu" align="end" sideOffset={6} collisionPadding={12}>
            <Dropdown.RadioGroup
              value={value}
              onValueChange={(next) => onChange(next as ThemeChoice)}
            >
              {THEMES.map((theme) => (
                <Dropdown.RadioItem
                  key={theme.value}
                  value={theme.value}
                  className="menu-item device-menu-item"
                >
                  <span className="device-menu-check">
                    <Dropdown.ItemIndicator>
                      <Check size={14} className="menu-check" />
                    </Dropdown.ItemIndicator>
                  </span>
                  <span className="menu-text">{tr(theme.key)}</span>
                </Dropdown.RadioItem>
              ))}
            </Dropdown.RadioGroup>
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
    </>
  )
}
