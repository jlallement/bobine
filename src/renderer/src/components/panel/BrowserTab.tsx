import {
  ArrowLeft,
  ArrowRight,
  CircleExclamationPoint,
  CircleCheck,
  Globe,
  MessageSquarePlus,
  RotateCw,
  ShieldAlert,
  X
} from 'lucide-react'
import type { ImageAttachment } from '@shared/attachments'
import { AttachImageButton } from './AttachImageButton'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import type { BrowserDownload, BrowserState, CertificateException } from '@shared/browser'
import { DevServersBar } from './DevServersBar'
import { Tip } from '../common/Menus'
import { useTranslation } from 'react-i18next'
import { ipcErrorText } from '../../ipc-errors'
import { AnnotateHint, PageAnnotator, PageNotesBar } from './PageAnnotator'
import { CertificateWarning } from './CertificateWarning'
import { usePageAnnotation } from '../../usePageAnnotation'
import { DeviceBar, DeviceButton, sendDevice, type DeviceReport } from './DeviceBar'
import { agentChip } from './device-bar-model'

/** Durée du bandeau d'un téléchargement terminé (fiche 094). */
const DOWNLOAD_NOTICE_MS = 8000
/** Ce qui peut passer sur la page : fenêtres et menus de l'app. */
const COVERS = '.dialog-overlay, [role="menu"]'
/** Images suivies après un changement (menu qui s'ouvre et se place, panneau qui s'anime). */
const FOLLOW_FRAMES = 20

/** Un menu ouvert passe sur cette zone. */
function menuOver(area: DOMRect): boolean {
  return [...document.querySelectorAll('[role="menu"]')].some((menu) => {
    const r = menu.getBoundingClientRect()
    return r.left < area.right && r.right > area.left && r.top < area.bottom && r.bottom > area.top
  })
}

/** Une fenêtre ou un menu de l'app apparaît ou disparaît dans ces changements du DOM. */
function coversChanged(records: MutationRecord[]): boolean {
  return records.some((record) =>
    [...record.addedNodes, ...record.removedNodes].some(
      (node) => node instanceof Element && (node.matches(COVERS) || !!node.querySelector(COVERS))
    )
  )
}

/**
 * Onglet « Navigateur » (fiche 007) : la page de la conversation est une vue native placée par le
 * main exactement sur la zone réservée ici ; la barre d'outils reste dans l'UI.
 */
export function BrowserTab({
  conversationId,
  onAttach,
  onSendNotes,
  focusRequested,
  onFocused
}: {
  conversationId: string
  /** Ouvert par l'utilisateur : la page prend le clavier, ou le champ d'adresse sans page. */
  focusRequested?: boolean
  onFocused?: (() => void) | undefined
  /** « Joindre au message » (fiche 066). */
  onAttach?: (image: ImageAttachment) => void
  /** Remarques sur la page (fiches 132, 146) : un message à l'agent, captures annotées. */
  onSendNotes?: ((text: string, images: ImageAttachment[]) => void) | undefined
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<BrowserState | null>(null)
  const [address, setAddress] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Dernier geste de taille ou de thème refusé par le main (fiche 295) : dit dans la barre « Appareil »
  // ou par une puce de l'adresse, jusqu'au prochain accepté ; jamais une rangée sous la barre.
  const [refusedIn, setRefusedIn] = useState<string | null>(null)
  const deviceRefused = refusedIn === conversationId
  const reportDevice = (accepted: boolean) => setRefusedIn(accepted ? null : conversationId)
  const [download, setDownload] = useState<BrowserDownload | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // Mode Annoter (fiches 132, 146) : la page reste vivante ; figée seulement le temps d'écrire
  // une remarque (brouillon), où la vue native n'est plus posée.
  const shown = state && state.url !== '' && state.url !== 'about:blank' ? state : null
  const annotation = usePageAnnotation(
    conversationId,
    shown ? { url: shown.url, tab: shown.activeTab } : null,
    onSendNotes,
    setError
  )
  const { annotating, draft } = annotation
  const frozen = !!draft

  // État lu une première fois : sans lui, « pas de page » ne se distingue pas de « pas encore lu ».
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    void window.api.browser.getState(conversationId).then((s) => {
      if (!alive) return
      if (s) setState(s)
      setLoaded(true)
    })
    const off = window.api.browser.onState((s) => {
      if (s.conversationId === conversationId) setState(s)
    })
    return () => {
      alive = false
      off()
    }
  }, [conversationId])

  // Téléchargement enregistré ou en échec (fiche 094) : un bandeau qui s'efface seul.
  useEffect(
    () =>
      window.api.browser.onDownload((d) => {
        if (d.conversationId === conversationId) setDownload(d)
      }),
    [conversationId]
  )
  useEffect(() => {
    if (!download) return
    const timer = setTimeout(() => setDownload(null), DOWNLOAD_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [download])

  const hasPage = !!state && state.url !== '' && state.url !== 'about:blank'
  // Avertissement de certificat (fiche 269) : pas de page à joindre ni à annoter.
  const certificate = state?.certificate
  const pageShown = hasPage && !certificate

  // Onglet ouvert par l'utilisateur (seconde chasse rc.4) : la page prend le clavier à sa prochaine
  // pose (`focusPage`, lu par `place`) ; sans page, le champ d'adresse.
  const focusPage = useRef(false)
  const placeNow = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!focusRequested || !loaded) return
    if (pageShown && !frozen) {
      focusPage.current = true
      placeNow.current?.()
    } else {
      input.current?.focus()
    }
    onFocused?.()
  }, [focusRequested, loaded, pageShown, frozen, onFocused])

  // La vue native suit la zone réservée (fiche 129) : taille de la colonne, panneau agrandi,
  // fenêtre, zoom de l'interface. Le main convertit les pixels CSS envoyés selon ce zoom.
  useEffect(() => {
    const el = area.current
    if (!hasPage || !el || frozen) return
    let frame = 0
    let frames = 0
    let last = ''
    const place = () => {
      // Une fenêtre de l'app est ouverte, ou un menu qui passe sur la page (« + » du panneau,
      // fiche 082) : la vue native, posée par-dessus toute la page, les couvrirait et prendrait
      // leurs clics ; masquée le temps qu'ils restent ouverts.
      const r = el.getBoundingClientRect()
      if (document.querySelector('.dialog-overlay') || menuOver(r)) {
        if (last !== 'masquée') {
          last = 'masquée'
          void window.api.browser.hide()
        }
        return
      }
      const key = `${r.x},${r.y},${r.width},${r.height}`
      const focus = focusPage.current
      if (key === last && !focus) return
      last = key
      focusPage.current = false
      void window.api.browser.show(
        conversationId,
        { x: r.x, y: r.y, width: r.width, height: r.height },
        focus
      )
    }
    placeNow.current = place
    // Placée tout de suite, puis suivie quelques images (un menu se place après son ouverture).
    const follow = () => {
      place()
      frames = FOLLOW_FRAMES
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const tick = () => {
      frame = 0
      place()
      if (--frames > 0) frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(follow)
    resize.observe(el)
    const covers = new MutationObserver((records) => {
      if (coversChanged(records)) follow()
    })
    covers.observe(document.body, { childList: true, subtree: true })
    // Fenêtre redimensionnée ou zoom de l'interface : la zone bouge sans changer de taille CSS.
    window.addEventListener('resize', follow)
    follow()
    return () => {
      placeNow.current = null
      resize.disconnect()
      covers.disconnect()
      window.removeEventListener('resize', follow)
      cancelAnimationFrame(frame)
      void window.api.browser.hide()
    }
  }, [conversationId, hasPage, frozen])

  // ⌘L tapé dans la page (fiche 129) : le champ d'adresse prend le clavier.
  useEffect(
    () =>
      window.api.browser.onCommand((command) => {
        if (command.conversationId !== conversationId) return
        if (command.command === 'focus-address') input.current?.focus()
      }),
    [conversationId]
  )

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!address.trim()) return
    setEditing(false)
    setError(null)
    // Comme un navigateur : la barre rend la main une fois l'adresse validée.
    input.current?.blur()
    window.api.browser.navigate(conversationId, address).catch((e: unknown) => {
      setError(ipcErrorText(e))
    })
  }

  return (
    <div className="browser-tab" data-testid="browser-tab">
      {state && state.tabs.length > 1 && (
        <BrowserTabsStrip conversationId={conversationId} state={state} />
      )}
      <form className="browser-bar" onSubmit={submit}>
        <Tip label={t('browser.back')}>
          <button
            type="button"
            className="icon-button small"
            disabled={!state?.canGoBack}
            onClick={() => void window.api.browser.go(conversationId, 'back')}
            aria-label={t('browser.back')}
          >
            <ArrowLeft size={15} />
          </button>
        </Tip>
        <Tip label={t('browser.forward')}>
          <button
            type="button"
            className="icon-button small"
            disabled={!state?.canGoForward}
            onClick={() => void window.api.browser.go(conversationId, 'forward')}
            aria-label={t('browser.forward')}
          >
            <ArrowRight size={15} />
          </button>
        </Tip>
        <ReloadButton conversationId={conversationId} state={state} hasPage={hasPage} />
        <span className="browser-address-field">
          {state?.insecure && hasPage && <InsecureChip exception={state.insecure} />}
          <input
            ref={input}
            className="browser-address"
            value={editing ? address : hasPage ? shownAddress(state) : address}
            // Court, pour ne jamais être coupé (fiche 272, recette) ; le nom entier en aria-label.
            placeholder={t('browser.addressPlaceholder')}
            aria-label={t('browser.addressLabel')}
            // L'adresse entière au survol, schéma compris (D8) ; le nom du champ sans page.
            title={hasPage && state ? state.url : t('browser.addressLabel')}
            spellCheck={false}
            onFocus={(e) => {
              setEditing(true)
              setAddress(hasPage ? (state?.url ?? '') : address)
              e.currentTarget.select()
            }}
            onBlur={() => setEditing(false)}
            onChange={(e) => setAddress(e.target.value)}
            data-testid="browser-address"
          />
          {hasPage && state && (
            <PageChips
              conversationId={conversationId}
              state={state}
              report={reportDevice}
              refused={deviceRefused}
            />
          )}
        </span>
        <DeviceButton state={state} report={reportDevice} />
        {onSendNotes && (
          <Tip label={t('browser.annotate.button')}>
            <button
              type="button"
              className={`icon-button small${annotating ? ' annotating' : ''}`}
              disabled={!pageShown && !annotating}
              aria-pressed={annotating}
              aria-label={t('browser.annotate.button')}
              onClick={() => void annotation.toggle()}
              data-testid="browser-annotate"
            >
              <MessageSquarePlus size={15} />
            </button>
          </Tip>
        )}
        {onAttach && (
          <AttachImageButton
            label={t('browser.attach')}
            testId="browser-attach"
            disabled={!pageShown}
            take={() => window.api.browser.capture(conversationId)}
            onAttach={onAttach}
          />
        )}
      </form>
      {state?.device && <DeviceBar state={state} report={reportDevice} refused={deviceRefused} />}
      {annotating && <AnnotateHint />}
      {error && (
        <div className="browser-error" role="alert" data-testid="browser-error">
          {error}
        </div>
      )}
      {download && (
        <DownloadNotice
          download={download}
          onShow={(path) => void window.api.browser.showDownload(conversationId, path)}
          onDismiss={() => setDownload(null)}
        />
      )}
      <DevServersBar
        conversationId={conversationId}
        onOpen={(url) => void window.api.browser.navigate(conversationId, url)}
      />
      <div
        className={`browser-page${state?.emulation ? ' emulated' : ''}`}
        ref={area}
        data-testid="browser-page"
      >
        {draft && (
          <PageAnnotator
            key={draft.id}
            draft={draft}
            number={annotation.draftNumber}
            onSave={annotation.save}
            onCancel={annotation.cancel}
            onDelete={annotation.remove}
          />
        )}
        {certificate && (
          <CertificateWarning
            key={certificate.token}
            conversationId={conversationId}
            problem={certificate}
          />
        )}
        {!hasPage && !annotating && (
          <div className="side-panel-empty">
            <Globe size={22} aria-hidden />
            <b className="side-panel-empty-title">{t('browser.emptyTitle')}</b>
            <p>{t('browser.empty')}</p>
          </div>
        )}
      </div>
      {onSendNotes && <PageNotesBar annotation={annotation} />}
    </div>
  )
}

/** L'agent tient la taille ou le thème : la barre ne montre que sa ligne. */
function agentHolding(state: BrowserState): boolean {
  return state.control?.screen === 'agent' || state.control?.colorScheme === 'agent'
}

/** Recharger la page, ou l'arrêter pendant qu'elle se charge. */
function ReloadButton({
  conversationId,
  state,
  hasPage
}: {
  conversationId: string
  state: BrowserState | null
  hasPage: boolean
}) {
  const { t } = useTranslation()
  const loading = !!state?.loading
  const label = loading ? t('browser.stop') : t('browser.reload')
  return (
    <Tip label={label}>
      <button
        type="button"
        className="icon-button small"
        disabled={!hasPage}
        onClick={() => void window.api.browser.go(conversationId, loading ? 'stop' : 'reload')}
        aria-label={label}
      >
        {loading ? <X size={15} /> : <RotateCw size={14} />}
      </button>
    </Tip>
  )
}

/** Bandeau des onglets de la page (fiche 031), dès qu'il y en a deux. */
function BrowserTabsStrip({
  conversationId,
  state
}: {
  conversationId: string
  state: BrowserState
}) {
  const { t } = useTranslation()
  return (
    <div className="browser-tabs" role="tablist" data-testid="browser-tabs">
      {state.tabs.map((tab) => (
        <div
          key={tab.id}
          className={`browser-tab-chip${tab.id === state.activeTab ? ' active' : ''}`}
          data-testid="browser-tab-chip"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab.id === state.activeTab}
            title={tab.url}
            onClick={() => void window.api.browser.selectTab(conversationId, tab.id)}
          >
            {tab.title || tab.url || t('browser.newTab')}
          </button>
          <button
            type="button"
            className="browser-tab-close"
            aria-label={t('browser.closeTab')}
            onClick={() => void window.api.browser.closeTab(conversationId, tab.id)}
          >
            <X size={11} />
          </button>
        </div>
      ))}
    </div>
  )
}

/**
 * Puces du champ d'adresse (fiches 129, 295) : zoom de la page hors de 100 % ; essai de l'agent
 * seulement (sa taille, « · sombre » ou « · clair » s'il force le thème), qu'un clic efface en
 * entier ; taille non appliquée, barre fermée (« Réessayer »). Le réglage de l'utilisateur est dit
 * par la barre « Appareil », pas par une puce.
 */
function PageChips({
  conversationId,
  state,
  report,
  refused
}: {
  conversationId: string
  state: BrowserState
  report: DeviceReport
  /** Geste de la barre refusé : dit ici quand la barre ne le montre pas (fermée, essai de l'agent). */
  refused: boolean
}) {
  const { t } = useTranslation()
  const zoom = Math.round(state.zoom * 100)
  const chip = agentChip(state, t as unknown as Parameters<typeof agentChip>[1])
  const tip =
    state.control?.screen === 'agent' && state.emulation
      ? t('browser.emulation.tip', { percent: Math.round(state.emulation.scale * 100) })
      : t('browser.emulation.tipTheme')
  return (
    <>
      {chip && (
        <Tip label={tip}>
          <button
            type="button"
            className="browser-chip"
            aria-label={`${chip} — ${tip}`}
            onClick={() =>
              void window.api.browser.clearEmulation(conversationId).then(
                () => report(true),
                () => report(false)
              )
            }
            data-testid="browser-emulation"
          >
            {chip}
          </button>
        </Tip>
      )}
      {refused && (!state.device || agentHolding(state)) && (
        <Tip label={t('browser.device.refused')}>
          <button
            type="button"
            className="browser-chip browser-unapplied"
            aria-label={t('browser.device.refused')}
            onClick={() => report(true)}
            data-testid="device-refused-chip"
          >
            <CircleExclamationPoint size={12} />
          </button>
        </Tip>
      )}
      {!state.device && state.unapplied && (
        <Tip label={t('browser.emulation.unapplied')}>
          <button
            type="button"
            className="browser-chip browser-unapplied"
            aria-label={t('browser.emulation.unapplied')}
            onClick={() => void sendDevice(state, null, report)}
            data-testid="browser-unapplied"
          >
            <CircleExclamationPoint size={12} />
          </button>
        </Tip>
      )}
      {zoom !== 100 && (
        <Tip label={t('browser.zoom.reset', { percent: zoom })}>
          <button
            type="button"
            className="browser-chip"
            aria-label={t('browser.zoom.reset', { percent: zoom })}
            onClick={() => void window.api.browser.zoom(conversationId, 'reset')}
            data-testid="browser-zoom"
          >
            {t('browser.zoom.chip', { percent: zoom })}
          </button>
        </Tip>
      )}
    </>
  )
}

/**
 * Adresse affichée hors saisie. Une app du poste sans « http:// » (recette rc.2, D8) : à 320 px, la
 * largeur du panneau par défaut, `http://localhost:4173/` était coupé en `http://localhost:41`,
 * port illisible ; l'hôte et le port passent devant. Un site distant en http garde « http:// » :
 * il dit que la page n'est pas chiffrée. Sous une exception de certificat (fiche 269), « https:// »
 * laisse la place à l'hôte et au port, visibles à côté de « Non sécurisé ». L'adresse entière reste
 * dans le champ en saisie et dans son infobulle.
 */
export function shownAddress(state: Pick<BrowserState, 'url' | 'insecure'> | null): string {
  const url = state?.url ?? ''
  if (state?.insecure) return url.replace(/^https:\/\//i, '')
  return /^http:\/\//i.test(url) && onThisComputer(url) ? url.replace(/^http:\/\//i, '') : url
}

/** Hôte du poste : `localhost`, `127.0.0.1`, `[::1]`, `*.localhost` (revue du lot C, M2). */
function onThisComputer(url: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return false
  }
  return (
    host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost')
  )
}

/**
 * « Non sécurisé » (fiche 269) : la page est affichée sous une exception de certificat accordée
 * par l'utilisateur. Le clic ouvre « Certificat accepté pour <site> — Ne plus accepter », la même
 * action que la croix des Réglages. Champ étroit : l'icône seule, le texte en infobulle et en
 * `aria-label`.
 */
function InsecureChip({ exception }: { exception: CertificateException }) {
  const { t } = useTranslation()
  const site = exception.port === 443 ? exception.host : `${exception.host}:${exception.port}`
  const tip = `${t('browser.insecure.chip')} — ${t('browser.insecure.tip', { site })}`
  return (
    <Dropdown.Root modal={false}>
      <Tip label={tip}>
        <Dropdown.Trigger
          className="browser-chip browser-insecure"
          aria-label={tip}
          data-testid="browser-insecure"
        >
          <ShieldAlert size={12} />
          <span className="browser-insecure-label">{t('browser.insecure.chip')}</span>
        </Dropdown.Trigger>
      </Tip>
      <Dropdown.Portal>
        <Dropdown.Content
          className="menu"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          data-testid="browser-insecure-menu"
        >
          <div className="menu-label">{t('browser.insecure.menuLabel', { site })}</div>
          <Dropdown.Item
            className="menu-item"
            onSelect={() => void window.api.settings.forgetCertificate(exception)}
            data-testid="browser-insecure-revoke"
          >
            <span className="menu-text">{t('browser.insecure.revoke')}</span>
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

/** Bandeau d'un téléchargement terminé, sous la barre d'adresse (fiche 094). */
function DownloadNotice({
  download,
  onShow,
  onDismiss
}: {
  download: BrowserDownload
  onShow: (path: string) => void
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const { path } = download
  const saved = download.state === 'completed'
  return (
    <div
      className={`panel-note browser-download${saved ? '' : ' failed'}`}
      role="status"
      data-testid="browser-download"
    >
      {saved ? <CircleCheck size={14} /> : <CircleExclamationPoint size={14} />}
      <span className="browser-download-text">
        {t(saved ? 'browser.download.saved' : 'browser.download.failed', { name: download.name })}
      </span>
      {path && (
        <button
          type="button"
          className="link-button"
          onClick={() => onShow(path)}
          data-testid="browser-download-show"
        >
          {t('browser.download.show')}
        </button>
      )}
      <button
        type="button"
        className="icon-button small"
        aria-label={t('common.close')}
        onClick={onDismiss}
      >
        <X size={13} />
      </button>
    </div>
  )
}
