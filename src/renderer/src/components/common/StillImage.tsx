import type { ImgHTMLAttributes } from 'react'
import { pendingStyle, useStillSource } from '../../animated-images'

/**
 * Image qui respecte « images animées en pause » du système (fiche 321) : figée sur sa première
 * image tant que `play` est faux, sa place gardée pendant qu'elle se fige. Pour les vignettes de
 * pièces jointes, l'aperçu d'un fichier, les documents d'une Discussion.
 */
export function StillImage({
  src,
  mimeTypeOrName,
  play = false,
  style,
  ...img
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string
  /** Type de l'image, ou nom du fichier (son extension) quand le type n'est pas connu. */
  mimeTypeOrName: string
  /** L'utilisateur a choisi de la voir jouer (taille réelle, grand format). */
  play?: boolean
}) {
  const still = useStillSource(src, mimeTypeOrName, play)
  return (
    <img
      {...img}
      src={still.src}
      style={{ ...style, ...pendingStyle(still.pending) }}
      data-still={still.still || undefined}
    />
  )
}
