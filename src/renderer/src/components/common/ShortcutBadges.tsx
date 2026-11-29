import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { platformFeatures } from '../../platform-features'
import '../../shortcut-badges.css'

/** Appui sur ⌘ seul avant que les pastilles paraissent : un raccourci tapé vite n'en montre aucune. */
export const HOLD_MS = 600

interface Badge {
  keys: string
  top: number
  left: number
}

/**
 * Boutons qui ont un raccourci (`data-shortcut-keys`, posé par `Tip`), visibles et non couverts :
 * dans la fenêtre, pas cachés aux lecteurs d'écran (dialogue ouvert par-dessus), et c'est bien
 * eux qu'on toucherait en cliquant en leur milieu.
 */
export function shortcutBadges(root: ParentNode = document): Badge[] {
  const width = window.innerWidth
  const height = window.innerHeight
  return [...root.querySelectorAll<HTMLElement>('[data-shortcut-keys]')].flatMap((el) => {
    const keys = el.dataset['shortcutKeys']
    const box = el.getBoundingClientRect()
    if (!keys || box.width === 0 || box.height === 0) return []
    if (box.bottom <= 0 || box.right <= 0 || box.top >= height || box.left >= width) return []
    if (el.closest('[inert], [aria-hidden="true"], [hidden]')) return []
    const hit = document.elementFromPoint?.(box.left + box.width / 2, box.top + box.height / 2)
    if (hit && !el.contains(hit) && !hit.contains(el)) return []
    // Au coin bas-droit du bouton, gardée dans la fenêtre.
    return [
      {
        keys,
        top: Math.min(Math.max(box.bottom - 4, 8), height - 8),
        left: Math.min(Math.max(box.right - 4, 8), width - 8)
      }
    ]
  })
}

/**
 * Maintenir ⌘ (Ctrl hors macOS) montre les raccourcis des boutons qui en ont un (fiche 306) :
 * après `HOLD_MS` d'appui sur la seule touche, de petites pastilles ; elles s'en vont au
 * relâchement, à toute autre touche (un raccourci se tape), au clic, quand la fenêtre change de
 * taille ou perd le focus. Elles n'avalent aucune touche (rien n'est empêché ni arrêté), ne prennent
 * pas le pointeur ni le focus, et sont cachées aux lecteurs d'écran : chaque bouton annonce déjà
 * son raccourci (`aria-keyshortcuts`).
 */
export function ShortcutBadges() {
  const [badges, setBadges] = useState<Badge[] | null>(null)
  useEffect(() => {
    const mac = platformFeatures().commandKey
    const modifier = mac ? 'Meta' : 'Control'
    let timer: ReturnType<typeof setTimeout> | undefined
    const hide = () => {
      clearTimeout(timer)
      timer = undefined
      setBadges(null)
    }
    // La touche seule : ni ⇧, ni ⌥, ni l'autre modificateur tenus avec elle.
    const alone = (event: KeyboardEvent) =>
      !event.shiftKey && !event.altKey && (mac ? !event.ctrlKey : !event.metaKey)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === modifier && alone(event)) {
        if (event.repeat) return
        clearTimeout(timer)
        timer = setTimeout(() => {
          timer = undefined
          setBadges(shortcutBadges())
        }, HOLD_MS)
        return
      }
      hide()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === modifier) hide()
    }
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') hide()
    }
    const options = { capture: true, passive: true } as const
    window.addEventListener('keydown', onKeyDown, options)
    window.addEventListener('keyup', onKeyUp, options)
    window.addEventListener('blur', hide)
    window.addEventListener('pointerdown', hide, options)
    window.addEventListener('resize', hide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown, options)
      window.removeEventListener('keyup', onKeyUp, options)
      window.removeEventListener('blur', hide)
      window.removeEventListener('pointerdown', hide, options)
      window.removeEventListener('resize', hide)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  if (!badges || badges.length === 0) return null
  return createPortal(
    <div className="shortcut-badges" aria-hidden="true" data-testid="shortcut-badges">
      {badges.map((badge, i) => (
        <span
          key={`${badge.keys}-${i}`}
          className="shortcut-badge"
          style={{ top: badge.top, left: badge.left }}
          data-testid="shortcut-badge"
        >
          {badge.keys}
        </span>
      ))}
    </div>,
    document.body
  )
}
