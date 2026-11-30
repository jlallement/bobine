import { useEffect } from 'react'

/** Sélecteurs segmentés de l'app (fiche 311, 11). */
const SEGMENTED = '.segmented'

/**
 * Pose la pastille du choix actif d'un sélecteur segmenté (fiche 311, 11) : sa place et sa taille
 * (`--seg-x`, `--seg-y`, `--seg-w`, `--seg-h`), mesurées en mise en page (`offset*` : insensibles
 * aux animations qui transforment un parent, comme une fenêtre qui s'ouvre). La première pose n'a
 * pas de transition (`data-pill="placed"`), les suivantes glissent (`ready`). Sans choix actif ou
 * caché (largeur nulle) : rien, le bouton actif garde son fond comme avant.
 */
export function placePill(
  seg: HTMLElement,
  frame: (cb: () => void) => void = requestAnimationFrame
): void {
  const active = seg.querySelector<HTMLElement>('button.active')
  if (!active || active.offsetWidth === 0) {
    delete seg.dataset['pill']
    return
  }
  seg.style.setProperty('--seg-x', `${active.offsetLeft}px`)
  seg.style.setProperty('--seg-y', `${active.offsetTop}px`)
  seg.style.setProperty('--seg-w', `${active.offsetWidth}px`)
  seg.style.setProperty('--seg-h', `${active.offsetHeight}px`)
  if (!seg.dataset['pill']) {
    seg.dataset['pill'] = 'placed'
    frame(() => {
      if (seg.dataset['pill'] === 'placed') seg.dataset['pill'] = 'ready'
    })
  }
}

/** Sélecteurs segmentés touchés par ces changements du DOM (sans rien mesurer). */
export function touchedSegments(records: readonly MutationRecord[]): Set<HTMLElement> {
  const out = new Set<HTMLElement>()
  const add = (node: Node | null) => {
    if (!(node instanceof Element)) return
    const own = node.closest<HTMLElement>(SEGMENTED)
    if (own) out.add(own)
    node.querySelectorAll<HTMLElement>(SEGMENTED).forEach((seg) => out.add(seg))
  }
  for (const record of records) {
    if (record.type === 'attributes') {
      const seg = (record.target as Element).closest?.<HTMLElement>(SEGMENTED)
      if (seg) out.add(seg)
    } else record.addedNodes.forEach(add)
  }
  return out
}

/**
 * Une seule pastille qui glisse sous le choix des sélecteurs segmentés (fiche 311, 11), pour toute
 * la fenêtre : montée une fois (main.tsx), comme les pastilles de raccourci. Un observateur du DOM
 * repère les sélecteurs dont le choix change (classe `active`) ou qui arrivent ; leur taille suivie
 * (police chargée, langue, fenêtre étroite) les replace. Aucune mesure hors des sélecteurs touchés,
 * au plus une fois par image.
 */
export function SegmentPills() {
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return
    const pending = new Set<HTMLElement>()
    let frame = 0
    const sizes =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver((entries) => {
            for (const entry of entries) pending.add(entry.target as HTMLElement)
            schedule()
          })
    const watched = new WeakSet<HTMLElement>()
    function schedule() {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        for (const seg of pending) {
          if (!seg.isConnected) continue
          if (!watched.has(seg)) {
            watched.add(seg)
            sizes?.observe(seg)
          }
          placePill(seg)
        }
        pending.clear()
      })
    }
    const mutations = new MutationObserver((records) => {
      for (const seg of touchedSegments(records)) pending.add(seg)
      if (pending.size) schedule()
    })
    mutations.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class']
    })
    document.querySelectorAll<HTMLElement>(SEGMENTED).forEach((seg) => pending.add(seg))
    schedule()
    return () => {
      mutations.disconnect()
      sizes?.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return null
}
