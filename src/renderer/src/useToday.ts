import { useSyncExternalStore } from 'react'

/**
 * Jour du calendrier local (« Wed Dec 09 2026 »), pour ce qui l'affiche relativement à aujourd'hui :
 * l'heure d'un message (« 23:50 » aujourd'hui, « 9 déc., 23:50 » ensuite). Les heures sont
 * mémoïsées (fiche 347) : sans ce jour, un message d'hier restait « 23:50 » après minuit.
 *
 * Une seule minuterie pour toute la fenêtre, posée tant qu'un composant écoute : elle sonne au
 * minuit local suivant. Une veille de l'ordinateur la retarde : le jour est aussi relu quand la
 * fenêtre revient au premier plan.
 */
const dayOf = (date: Date) => date.toDateString()

let day = dayOf(new Date())
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined

/** Relit le jour ; prévient les composants s'il a changé. */
function refresh() {
  const now = dayOf(new Date())
  if (now === day) return
  day = now
  for (const listen of listeners) listen()
}

/** Minuterie jusqu'au prochain minuit local, relancée à chaque sonnerie. */
function arm() {
  const now = new Date()
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  timer = setTimeout(() => {
    refresh()
    arm()
  }, midnight.getTime() - now.getTime())
}

function subscribe(listen: () => void): () => void {
  listeners.add(listen)
  if (listeners.size === 1) {
    refresh()
    arm()
    window.addEventListener('focus', refresh)
  }
  return () => {
    listeners.delete(listen)
    if (listeners.size === 0) {
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
    }
  }
}

/** Jour du calendrier local ; le composant refait son rendu quand il change. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => day)
}
