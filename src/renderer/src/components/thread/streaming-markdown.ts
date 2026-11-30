/**
 * Réponse en cours d'écriture (seconde revue UI de la fiche 311) : une mise en forme ouverte mais
 * pas encore fermée (`**en`, `` `cod``, `~~bar`) s'affichait telle quelle, astérisques comprises,
 * jusqu'au morceau qui la ferme. Ce n'est pas le fondu du premier bloc (fiche 311, 6) : le rendu
 * Markdown faisait déjà ainsi sur `8be63f2b` (Markdown.tsx inchangé). Pendant l'écriture seulement,
 * la fin du dernier paragraphe est refermée : un marqueur sans rien derrière est retiré, un
 * marqueur suivi de texte est fermé à la fin. Les blocs de code (ouverts ou fermés) et le texte des
 * codes en ligne ne sont pas touchés.
 */

const MARKERS = ['**', '__', '~~'] as const

/** Bloc de code clôturé encore ouvert dans tout le texte ? */
function insideFence(text: string): boolean {
  const fences = text.match(/^ {0,3}(```|~~~)/gm) ?? []
  return fences.length % 2 === 1
}

/** Ferme la mise en forme laissée ouverte à la fin d'un texte en cours d'écriture. */
export function closeOpenInline(text: string): string {
  if (!text || insideFence(text)) return text
  const cut = Math.max(text.lastIndexOf('\n\n'), -1)
  const head = text.slice(0, cut + 1)
  let tail = text.slice(cut + 1)
  // Bloc de code en retrait, ligne de tableau ou bloc clos : rien à fermer.
  if (/^( {4}|\t)/.test(tail) || /```|~~~/.test(tail)) return text
  // Code en ligne d'abord : un accent grave seul ouvre un code.
  const ticks = tail.match(/`/g)?.length ?? 0
  const closers: { at: number; marker: string }[] = []
  if (ticks % 2 === 1) {
    const at = tail.lastIndexOf('`')
    if (at === tail.length - 1) tail = tail.slice(0, -1)
    else closers.push({ at, marker: '`' })
  }
  // Hors des codes en ligne : les doubles marqueurs.
  const plain = tail.replace(/`[^`]*`?/g, (span) => ' '.repeat(span.length))
  for (const marker of MARKERS) {
    const positions: number[] = []
    for (let i = plain.indexOf(marker); i >= 0; i = plain.indexOf(marker, i + marker.length)) {
      positions.push(i)
    }
    if (positions.length % 2 === 0) continue
    const at = positions[positions.length - 1] ?? 0
    if (at === tail.trimEnd().length - marker.length)
      tail = tail.slice(0, at) + tail.slice(at + marker.length)
    else closers.push({ at, marker })
  }
  // Italique simple (`*…*`, `_…_`, troisième revue) : un ouvrant est précédé d'un début de ligne,
  // d'une espace ou d'une ponctuation et suivi d'autre chose qu'une espace ; jamais une puce de
  // liste (`* ` suivi d'une espace), jamais un `_` au milieu d'un mot (`snake_case`). Les doubles
  // marqueurs et les codes en ligne sont masqués avant.
  const masked = tail
    .replace(/`[^`]*`?/g, (span) => ' '.repeat(span.length))
    .replace(/\*\*|__|~~/g, '  ')
  const word = (c: string) => /[\p{L}\p{N}]/u.test(c)
  for (const marker of ['*', '_'] as const) {
    let open = -1
    for (let i = 0; i < masked.length; i++) {
      if (masked[i] !== marker) continue
      const prev = i > 0 ? (masked[i - 1] ?? '') : ''
      const next = masked[i + 1] ?? ''
      if (open >= 0 && prev && !/\s/.test(prev) && !(marker === '_' && word(next))) {
        open = -1
        continue
      }
      if (next && !/\s/.test(next) && !word(prev)) open = i
    }
    // Marqueur seul en toute fin, après une espace : un ouvrant dont la suite n'est pas arrivée.
    const last = tail.trimEnd().length - 1
    if (open < 0 && masked[last] === marker && (last === 0 || /\s/.test(masked[last - 1] ?? ''))) {
      open = last
    }
    if (open < 0) continue
    if (open === tail.trimEnd().length - 1) tail = tail.slice(0, open) + tail.slice(open + 1)
    else closers.push({ at: open, marker })
  }
  // Fermés dans l'ordre inverse de leur ouverture : `**gras ~~barré` → `**gras ~~barré~~**`.
  closers.sort((a, b) => b.at - a.at)
  const end = tail.trimEnd()
  return head + end + closers.map((c) => c.marker).join('') + tail.slice(end.length)
}
