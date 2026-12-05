/**
 * Puce grisée qui dit pourquoi (relecture I6, fiche 325) : un déclencheur `disabled` ne reçoit ni
 * survol ni focus, son infobulle ne s'ouvrait jamais. Avec une raison, il reste atteignable mais
 * `aria-disabled`, la raison dans sa description, et ni le pointeur, ni le clic, ni les touches
 * d'ouverture n'ouvrent son menu (Radix n'agit pas sur un événement déjà `defaultPrevented`).
 */
export function blockedTrigger(reason: string | undefined) {
  if (!reason) return {}
  const stop = (event: { preventDefault: () => void }) => event.preventDefault()
  return {
    'aria-disabled': true,
    'aria-description': reason,
    'data-reason': reason,
    onPointerDown: stop,
    onClick: stop,
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) event.preventDefault()
    }
  } as const
}
