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
 * Un chemin de dossier coupé **au milieu** d'après la largeur réellement mesurée (fiche 312, S1) :
 * « packages/…/src/ », entier au survol. Le conteneur prend toute la place libre de la ligne ; un
 * chemin qui tient reste entier, rien n'est coupé d'avance. Sans mesure possible (essais), entier.
 */
export function MiddleCut({
  text,
  className,
  testid
}: {
  text: string
  className?: string
  testid?: string
}) {
  const box = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(text)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => {
      const room = el.clientWidth
      const font = getComputedStyle(el).font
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
      setShown(fits(cut) ? cut : '…')
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text])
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
