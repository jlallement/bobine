import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Power } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BootableDevice, DeviceCatalog } from '@shared/device-boot'
import { deviceGroups, pickableDevices, type DeviceKind } from '../../device-starter'
import { DeviceIcon } from './DevicePicker'

const api = (kind: DeviceKind) => (kind === 'ios' ? window.api.simulator : window.api.android)

/** Appareil de la conversation, tel que la barre le montre. */
export interface CurrentDevice {
  /** UDID (iOS) ou série (Android). */
  id: string
  name: string
  /** Runtime (iOS) ou série (Android) : dans l'infobulle et le menu, pas dans la barre. */
  detail?: string
}

/**
 * Le nom de l'appareil, dans la barre, en bouton-menu (fiche 324, C25) : « Démarrés » (coche sur
 * celui de la conversation ; en choisir un autre en fait celui de la conversation), « Démarrer un
 * autre appareil › » (la liste remplace le menu, ‹ ou ← ou Échap pour revenir), « Arrêter « … » ».
 */
export function DeviceNameMenu({
  kind,
  conversationId,
  current,
  onChanged,
  onStartOther,
  onStop
}: {
  kind: DeviceKind
  conversationId: string
  current: CurrentDevice
  /** L'état de l'onglet est à relire (appareil choisi). */
  onChanged: () => void
  /** Un autre appareil est demandé : l'onglet retient l'ancien pour y revenir (C26). */
  onStartOther: (device: BootableDevice) => void
  /** Avant l'arrêt : l'onglet prépare le focus sur « Démarrer » (C27, C30). */
  onStop: () => void
}) {
  const { t } = useTranslation()
  const [catalog, setCatalog] = useState<DeviceCatalog | null>(null)
  const [page, setPage] = useState<'main' | 'start'>('main')
  const load = () => {
    void api(kind)
      .catalog(conversationId)
      .then(setCatalog)
      .catch(() => {})
  }
  const devices = catalog?.devices ?? []
  // En marche : téléphones branchés compris (Android) ; l'identifiant d'action est la série.
  const running = devices.filter((d) => d.running)
  const actionId = (d: BootableDevice) => (kind === 'android' ? (d.serial ?? d.id) : d.id)
  const others = deviceGroups(pickableDevices(devices).filter((d) => !d.running))
  // Même nom que dans « Démarrés » (Android : celui d'Android Studio, pas l'AVD brut, I12).
  const shownName = running.find((d) => actionId(d) === current.id)?.name ?? current.name
  // Seuls les émulateurs s'arrêtent, jamais un téléphone branché (C27).
  const stoppable = kind === 'ios' || current.id.startsWith('emulator-')
  const choose = (id: string) => {
    if (id === current.id) return
    void api(kind)
      .select(conversationId, id)
      .then(onChanged)
      .catch(() => {})
  }
  const start = (device: BootableDevice) => {
    onStartOther(device)
    void api(kind)
      .boot(conversationId, device.id)
      .then(onChanged)
      .catch(() => {})
  }
  const stop = () => {
    onStop()
    void api(kind)
      .shutdown(conversationId, current.id)
      .then(onChanged)
      .catch(() => {})
  }
  const title = current.detail ? `${current.name} · ${current.detail}` : current.name
  return (
    <Dropdown.Root
      modal={false}
      onOpenChange={(open) => {
        setPage('main')
        if (open) load()
      }}
    >
      <Dropdown.Trigger className="ds-name" title={title} data-testid="device-name">
        <span className="simulator-name">{current.name}</span>
        <ChevronDown size={14} className="ds-name-chevron" aria-hidden="true" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="menu ds-menu ds-bar-menu"
          align="start"
          side="bottom"
          sideOffset={6}
          collisionPadding={12}
          data-testid="device-name-menu"
          onEscapeKeyDown={(event) => {
            // Liste « Démarrer un autre appareil » : Échap revient au menu, comme ‹ et ←.
            if (page === 'start') {
              event.preventDefault()
              setPage('main')
            }
          }}
          onKeyDown={(event) => {
            if (page === 'start' && event.key === 'ArrowLeft') {
              event.preventDefault()
              setPage('main')
            }
          }}
        >
          <div className="ds-menu-list">
            {page === 'main' ? (
              <>
                <Dropdown.Label className="menu-label">{t('deviceStart.running')}</Dropdown.Label>
                <Dropdown.RadioGroup value={current.id} onValueChange={choose}>
                  {running.map((device) => (
                    <Dropdown.RadioItem
                      key={device.id}
                      value={actionId(device)}
                      className="menu-item"
                      data-testid={`device-name-running-${device.id}`}
                    >
                      <DeviceIcon device={device} className="menu-icon" />
                      <span className="menu-text">
                        <span className="menu-title">{device.name}</span>
                        {device.group && <span className="menu-desc">{device.group}</span>}
                      </span>
                      <span className="ds-check-room">
                        <Dropdown.ItemIndicator>
                          <Check size={15} className="menu-check" />
                        </Dropdown.ItemIndicator>
                      </span>
                    </Dropdown.RadioItem>
                  ))}
                </Dropdown.RadioGroup>
                {(others.length > 0 || stoppable) && (
                  <Dropdown.Separator className="menu-separator" />
                )}
                {others.length > 0 && (
                  <Dropdown.Item
                    className="menu-item ds-wrap"
                    onSelect={(event) => {
                      event.preventDefault()
                      setPage('start')
                    }}
                    data-testid="device-name-start-other"
                  >
                    <Plus size={15} className="menu-icon" aria-hidden="true" />
                    <span className="menu-text">
                      <span className="menu-title">{t('deviceStart.startOther')}</span>
                    </span>
                    <ChevronRight size={15} className="menu-icon" aria-hidden="true" />
                  </Dropdown.Item>
                )}
                {stoppable && (
                  <Dropdown.Item
                    className="menu-item"
                    onSelect={stop}
                    data-testid="device-name-stop"
                  >
                    <Power size={15} className="menu-icon" aria-hidden="true" />
                    <span className="menu-text">
                      <span className="menu-title">
                        {t('deviceStart.stopDevice', { name: shownName })}
                      </span>
                    </span>
                  </Dropdown.Item>
                )}
              </>
            ) : (
              <>
                <Dropdown.Item
                  className="menu-item ds-menu-back"
                  onSelect={(event) => {
                    event.preventDefault()
                    setPage('main')
                  }}
                  data-testid="device-name-back"
                >
                  <ChevronLeft size={15} className="menu-icon" aria-hidden="true" />
                  <span className="menu-text">
                    <span className="menu-title">{t('deviceStart.startOther')}</span>
                  </span>
                </Dropdown.Item>
                {others.map((group, index) => (
                  <Dropdown.Group key={group.title || index}>
                    <Dropdown.Separator className="menu-separator" />
                    {group.title && (
                      <Dropdown.Label className="menu-label">{group.title}</Dropdown.Label>
                    )}
                    {group.devices.map((device) => (
                      <Dropdown.Item
                        key={device.id}
                        className="menu-item"
                        onSelect={() => start(device)}
                        title={device.id === device.name ? undefined : device.id}
                        data-testid={`device-name-other-${device.id}`}
                      >
                        <DeviceIcon device={device} className="menu-icon" />
                        <span className="menu-text">
                          <span className="menu-title">{device.name}</span>
                        </span>
                      </Dropdown.Item>
                    ))}
                  </Dropdown.Group>
                ))}
              </>
            )}
          </div>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

/**
 * « en direct » : la pastille existante ; sous 300 px de barre, un point neutre (`--muted`), même
 * nom accessible et infobulle (fiche 324, C25 ; requête de conteneur dans `device-starter.css`).
 */
export function LiveBadge({ testId }: { testId: string }) {
  const { t } = useTranslation()
  const live = t('panel.device.live')
  return (
    <span className="simulator-live" role="img" aria-label={live} title={live} data-testid={testId}>
      <span className="ds-live-text" aria-hidden="true">
        {live}
      </span>
    </span>
  )
}
