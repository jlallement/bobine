/**
 * Avant un commit de la vue Git (chasse dev 1.4, F2) : les fichiers non fusionnés du dépôt, et les
 * marqueurs de conflit dans les fichiers cochés. Pur : le main lit, le renderer montre.
 */

/** Ce que le main a trouvé. */
export interface CommitCheck {
  /** Fichiers non fusionnés (`UU`, `AA`, `DU`…), relatifs au dossier : le commit est refusé. */
  unmerged: string[]
  /** Fichiers cochés avec des marqueurs : le commit attend « Committer quand même ». */
  markers: { path: string; lines: number[] }[]
}

/** `git status` : les deux colonnes d'un fichier non fusionné. */
export const isUnmerged = (x: string, y: string): boolean =>
  x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D')

/** Lignes (1, 2…) des `<<<<<<< ` suivis d'un `=======` puis d'un `>>>>>>> ` ; au plus `max`. */
export function markerLines(text: string, max = 5): number[] {
  const found: number[] = []
  let open = 0
  let middle = false
  const lines = text.split('\n')
  for (let i = 0; i < lines.length && found.length < max; i++) {
    const line = (lines[i] ?? '').replace(/\r$/, '')
    if (line.startsWith('<<<<<<< ') || line === '<<<<<<<') {
      open = i + 1
      middle = false
    } else if (open && line === '=======') middle = true
    else if (open && middle && (line.startsWith('>>>>>>> ') || line === '>>>>>>>')) {
      found.push(open)
      open = 0
      middle = false
    }
  }
  return found
}
