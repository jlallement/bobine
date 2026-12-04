import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, Smartphone, Tablet } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { BootableDevice } from '@shared/device-boot'
import { deviceGroups, pickableDevices, type DeviceKind } from '../../device-starter'

/**
 * Sélecteur de l'appareil à démarrer (fiche 324, C3, C5) : bouton contour pleine largeur (nom, puis
 * runtime en gris), liste groupée par runtime. Son nom accessible est « Simulateur à démarrer : »
 * suivi de la valeur montrée (`aria-labelledby`), jamais un libellé qui la cache.
 */
export function DevicePicker({
  kind,
  devices,
  value,
  onChoose,
  onOpen
}: {
  kind: DeviceKind
  devices: BootableDevice[]
  value: BootableDevice
  onChoose: (id: string) => void
  /** Ouverture du menu : le catalogue est relu (C22). */
  onOpen?: () => void
}) {
  const { t } = useTranslation()
  const labelId = useId()
  const valueId = useId()
  const groups = deviceGroups(pickableDevices(devices))
  return (
    <Dropdown.Root modal={false} onOpenChange={(open) => open && onOpen?.()}>
      <span className="sr-only" id={labelId}>
        {t(kind === 'ios' ? 'deviceStart.pickSimulator' : 'deviceStart.pickAndroid')}
      </span>
      <Dropdown.Trigger
        className="ds-select"
        aria-labelledby={`${labelId} ${valueId}`}
        title={value.id === value.name ? value.name : `${value.name} (${value.id})`}
        data-testid="device-start-picker"
      >
        <DeviceIcon device={value} className="ds-select-icon" />
        <span className="ds-select-text" id={valueId}>
          <span className="ds-select-name">{value.name}</span>
          {value.group && <span className="ds-select-sub">{value.group}</span>}
        </span>
        <ChevronDown size={15} className="ds-select-chevron" aria-hidden="true" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="menu ds-menu"
          align="start"
          side="bottom"
          sideOffset={6}
          collisionPadding={12}
          style={{ width: 'var(--radix-dropdown-menu-trigger-width)' }}
          data-testid="device-start-menu"
        >
          {/* La liste défile dans le menu ; un fondu en bas dit qu'il reste des appareils (I3). */}
          <div className="ds-menu-list" data-testid="device-start-menu-list">
            <Dropdown.RadioGroup value={value.id} onValueChange={onChoose}>
              {groups.map((group, index) => (
                <Dropdown.Group key={group.title || index}>
                  {index > 0 && <Dropdown.Separator className="menu-separator" />}
                  {group.title && (
                    <Dropdown.Label className="menu-label">{group.title}</Dropdown.Label>
                  )}
                  {group.devices.map((device) => (
                    <Dropdown.RadioItem
                      key={device.id}
                      value={device.id}
                      className="menu-item"
                      title={device.id === device.name ? undefined : device.id}
                      data-testid={`device-start-choice-${device.id}`}
                    >
                      <DeviceIcon device={device} className="menu-icon" />
                      <span className="menu-text">
                        <span className="menu-title">{device.name}</span>
                      </span>
                      <span className="ds-check-room">
                        <Dropdown.ItemIndicator>
                          <Check size={15} className="menu-check" />
                        </Dropdown.ItemIndicator>
                      </span>
                    </Dropdown.RadioItem>
                  ))}
                </Dropdown.Group>
              ))}
            </Dropdown.RadioGroup>
          </div>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

export function DeviceIcon({ device, className }: { device: BootableDevice; className: string }) {
  const Icon = device.kind === 'tablet' ? Tablet : Smartphone
  return <Icon size={15} className={className} aria-hidden="true" />
}
