import { useLayoutEffect, useRef, useState } from 'react'
import { middleCut } from '@shared/git-sections'

/** Contexte de mesure du texte, partagé (un seul canevas pour toute la vue). */
let measurer: CanvasRenderingContext2D | null | undefined

function textWidth(text: string, font: string): number | undefined {
  if (measurer === undefined) {
    try {
      measurer = document.createElement('canvas').getContext('2d')
    } catch {
      measurer = null
    }
  }
  if (!measurer) return undefined
  measurer.font = font
  return measurer.measureText(text).width
}

/**
 * La police d'un élément pour le canevas. Le raccourci `font` calculé vaut `""` dès qu'une
 * propriété qu'il ne sait pas écrire est posée (`font-variant-ligatures`, ici sur les chemins en
 * monospace) : le canevas mesurait alors en police par défaut, plus étroite, et le chemin était
 * rogné sans « … » (seconde revue C, A). Recomposée à partir des propriétés détaillées.
 */
export function fontOf(
  style: Pick<CSSStyleDeclaration, 'font' | 'fontStyle' | 'fontWeight' | 'fontSize' | 'fontFamily'>
): string {
  if (style.font) return style.font
  return [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily]
    .filter(Boolean)
    .join(' ')
}

/**
 * Place libre autour d'un élément qui prend sa taille de son contenu (titre du mode Dossier, dans
 * un bouton lui-même à sa taille) : ce que ses rangées flexibles, sur deux niveaux, laissent
 * vide. Sans elle, le titre coupé se mesurait lui-même et tombait à « … ». Un élément qui prend
 * déjà la place libre (`flex: 1`, la ligne d'un fichier) n'en trouve aucune de plus.
 */
function freeAround(el: HTMLElement): number {
  let free = 0
  let node: HTMLElement = el
  for (let level = 0; level < 2; level++) {
    const parent = node.parentElement
    if (!parent) break
    const style = getComputedStyle(parent)
    if (!style.display.includes('flex') || style.flexDirection.startsWith('column')) break
    const children = [...parent.children] as HTMLElement[]
    const used = children.reduce((n, c) => n + c.getBoundingClientRect().width, 0)
    const gap = (parseFloat(style.columnGap) || 0) * Math.max(0, children.length - 1)
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    free += Math.max(0, parent.clientWidth - padding - used - gap)
    node = parent
  }
  return free
}

/**
 * Un chemin de dossier coupé **au milieu** d'après la largeur réellement mesurée (fiche 312, S1) :
 * « packages/…/src/ », entier au survol. Le conteneur prend toute la place libre de la ligne ; un
 * chemin qui tient reste entier, rien n'est coupé d'avance. Sans mesure possible (essais), entier.
 */
export function MiddleCut({
  text,
  className,
  testid,
  drop = false
}: {
  text: string
  className?: string
  testid?: string
  /** Rien ne tient : rien plutôt qu'un « … » orphelin (le dossier d'une ligne, revue UX 2b, 3). */
  drop?: boolean
}) {
  const box = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(text)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => {
      const room = el.clientWidth + freeAround(el)
      const font = fontOf(getComputedStyle(el))
      // Pas encore de place connue (onglet caché) : entier, comme sans mesure.
      if (room <= 0) {
        setShown(text)
        return
      }
      // 2 px de marge : la mesure au canevas est un peu courte (seconde revue C, A).
      const fits = (candidate: string) => {
        const width = textWidth(candidate, font)
        return width === undefined || width <= room - 2
      }
      const cut = middleCut(text, fits)
      // Même « …/dernier/ » ne tient pas : « … » seul (le chemin reste en infobulle).
      setShown(fits(cut) ? cut : drop ? '' : '…')
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    // Un titre à sa taille (mode Dossier) ne change pas quand la rangée s'élargit : elle aussi.
    const row = el.parentElement?.parentElement
    if (row) observer.observe(row)
    return () => observer.disconnect()
  }, [text, drop])
  return (
    <span
      ref={box}
      className={className}
      title={text}
      data-full={text}
      {...(testid ? { 'data-testid': testid } : {})}
    >
      {shown}
    </span>
  )
}
