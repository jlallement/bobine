import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Repli de la barre de saisie quand la place manque (fiche 092) : une étape après l'autre, au lieu
 * de puces qui rétrécissent toutes ensemble jusqu'à « c… », « GP… ».
 *
 * Étapes, de la moins utile à la plus utile (chasse 1.4, n° 9, revue UI) : la capture passe dans le
 * menu de 📎 (`capture`) ; la consommation ne garde que son anneau (`percent`) ; les réglages de la
 * session et le tour de table passent dans le menu de 📎 (`options`, fiche 276, T10 ; sans capture
 * d'écran, 📎 reste un bouton simple et les réglages gardent le leur) ; l'agent ne garde que son
 * icône (`agent`, fiche 185, D26 : jamais un bout de nom) ; le mode ne garde que son icône
 * (`mode`). Le modèle, le plus utile, ne se coupe qu'en dernier (jusqu'à 56 px) ; si même cela ne
 * suffit pas, la barre passe sur deux lignes (`wrapped`).
 *
 * Tout se mesure à la place réelle, sans seuil : une étape n'est prise que si la barre ne tient
 * pas sans elle, et une étape prise est rendue dès que la barre tient sans elle (une icône d'agent
 * peut libérer la place de la capture, par exemple).
 */
export const FOLD_STEPS = ['capture', 'percent', 'options', 'agent', 'mode'] as const
export type FoldStep = (typeof FOLD_STEPS)[number]

export interface Fold {
  steps: ReadonlySet<FoldStep>
  wrapped: boolean
}

const NO_FOLD: Fold = { steps: new Set(), wrapped: false }

/** Largeur au plus serré du modèle. */
const MODEL_TIGHT = 56

/**
 * Étapes à prendre : dans l'ordre, tant que la barre ne tient pas (`fits`, avec ces étapes) ; puis
 * chaque étape prise est rendue, de la plus utile à la moins utile, si la barre tient sans elle.
 */
export function planFold(fits: (steps: ReadonlySet<FoldStep>) => boolean): Set<FoldStep> {
  const steps = new Set<FoldStep>()
  for (const step of FOLD_STEPS) {
    if (fits(steps)) break
    steps.add(step)
  }
  for (const step of [...steps].reverse()) {
    steps.delete(step)
    if (!fits(steps)) steps.add(step)
  }
  return steps
}

/**
 * Largeur minimale du modèle pour que la barre tienne : `overflow`, ce qui dépasse encore, le
 * modèle à sa largeur entière. `fits` faux : même au plus serré, rien ne tient (deux lignes).
 */
export function modelMin(model: number, overflow: number): { min: number; fits: boolean } {
  const tight = Math.min(MODEL_TIGHT, model)
  const min = model - Math.max(0, overflow)
  return { min: Math.max(tight, min), fits: min >= tight }
}

/** Les étapes posées sur la barre (`data-fold`, mots séparés par des espaces) ; vide : aucune. */
export const foldText = (steps: ReadonlySet<FoldStep>) =>
  FOLD_STEPS.filter((s) => steps.has(s)).join(' ')

/**
 * Repli de la barre (à poser sur elle avec la référence rendue). Mesuré quand sa largeur change et
 * quand son contenu change (nom du modèle, du mode, de l'agent, bouton Arrêter…). La mesure se fait
 * dans le DOM, sans rendu : `data-measure` empêche tout rétrécissement, `data-fold` prend les
 * étapes essayées. Le CSS fait le reste, avec la largeur minimale du modèle (`--model-min`).
 */
export function useBarFold() {
  const bar = useRef<HTMLDivElement>(null)
  const [fold, setFold] = useState<Fold>(NO_FOLD)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // Largeur arrondie au pixel supérieur : `offsetWidth` arrondit au plus proche, et un modèle
    // de 137,4 px bloqué à 137 se coupait d'une fraction (« … » sans raison, e2e `composer`).
    const width = (selector: string) =>
      Math.ceil(el.querySelector<HTMLElement>(selector)?.getBoundingClientRect().width ?? 0)
    const pose = (steps: ReadonlySet<FoldStep>) => {
      el.dataset.fold = foldText(steps)
      if (steps.has('agent')) el.dataset.agentIcon = ''
      else delete el.dataset.agentIcon
    }
    const measure = () => {
      el.dataset.measure = ''
      delete el.dataset.wrapped
      const steps = planFold((candidate) => {
        pose(candidate)
        return el.scrollWidth <= el.clientWidth
      })
      pose(steps)
      // Le modèle cède en dernier ; même au plus serré, rien ne tient : deux lignes, où la seconde
      // (consommation, modèle, agent, envoi) se calcule seule.
      let model = modelMin(width('.model-chip'), el.scrollWidth - el.clientWidth)
      const wrapped = !model.fits
      if (wrapped) {
        model = modelMin(width('.model-chip'), width('.composer-bar-end') - el.clientWidth)
      }
      el.style.setProperty('--model-min', `${model.min}px`)
      el.style.setProperty('--agent-min', `${width('.agent-chip')}px`)
      delete el.dataset.measure
      // L'état mesuré reste posé : le CSS replie la barre dans l'image même où sa largeur change
      // (l'observateur passe avant la peinture). Laissé au rendu de React, qui vient après, une
      // machine chargée peignait plusieurs images où l'envoi sortait de la zone de saisie (fiche
      // 250, runner macOS). React pose ensuite la même valeur.
      if (wrapped) el.dataset.wrapped = ''
      setFold((previous) =>
        previous.wrapped === wrapped && foldText(previous.steps) === foldText(steps)
          ? previous
          : { steps, wrapped }
      )
    }
    // Largeur de la barre (fenêtre, panneau), avec une première mesure à l'observation.
    const resize = new ResizeObserver(measure)
    resize.observe(el)
    // Contenu : les attributs ne comptent pas (ceux de la mesure, entre autres). Mesuré à la
    // prochaine livraison de l'observateur de taille (observation reprise : il rend la taille
    // courante), après la mise en page de l'image et avant sa peinture : mesurer dans le rappel de
    // mutation, au milieu du rendu de React, forçait une mise en page de tout le document, long
    // fil en cours d'écriture compris (≈ 100 ms par fin de tour sur 5 000 éléments, e2e `perf`,
    // chasse 1.4). Plusieurs mutations dans la même image : une seule mesure.
    const content = new MutationObserver(() => {
      resize.unobserve(el)
      resize.observe(el)
    })
    content.observe(el, { childList: true, characterData: true, subtree: true })
    // Polices chargées après coup : les noms changent de largeur sans que la barre change.
    void document.fonts?.ready.then(measure)
    return () => {
      resize.disconnect()
      content.disconnect()
    }
  }, [])
  return [bar, fold] as const
}
