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

const letter = (c: string) => /\p{L}/u.test(c)
const alnum = (c: string) => /[\p{L}\p{N}]/u.test(c)

/**
 * Un ouvrant précède une lettre ; un double précède aussi son propre caractère puis une lettre
 * (`***gras-ita`, `___x` : gras et italique ouverts ensemble, refermés par `***`, `___`).
 */
function opens(masked: string, i: number, marker: string): boolean {
  const next = masked[i + marker.length] ?? ''
  if (letter(next)) return true
  return marker.length === 2 && next === marker[0] && letter(masked[i + 3] ?? '')
}

/** Position du dernier ouvrant `marker` resté sans fermant dans `masked`, ou -1. */
function unclosed(masked: string, marker: string): number {
  let open = -1
  for (let i = 0; i < masked.length;) {
    if (!masked.startsWith(marker, i)) {
      i++
      continue
    }
    const prev = masked[i - 1] ?? ''
    const next = masked[i + marker.length] ?? ''
    if (open >= 0 && prev && !/\s/.test(prev) && !(marker[0] === '_' && alnum(next))) open = -1
    else if (opens(masked, i, marker) && !alnum(prev) && (marker.length === 2 || prev !== marker))
      open = i
    i += marker.length
  }
  return open
}

/** Ferme la mise en forme laissée ouverte à la fin d'un texte en cours d'écriture. */
export function closeOpenInline(text: string): string {
  if (!text || insideFence(text)) return text
  const cut = Math.max(text.lastIndexOf('\n\n'), -1)
  const head = text.slice(0, cut + 1)
  let tail = text.slice(cut + 1)
  // Bloc de code en retrait, ligne de tableau ou bloc clos : rien à fermer.
  if (/^( {4}|\t)/.test(tail) || /```|~~~/.test(tail)) return text
  // Marqueur échappé, simple ou double (`\*`, `\**`, `\_`, `\~~`, `\``) : jamais un ouvrant ni
  // un fermant (cinquième revue UI). Un `\\` est un antislash échappé : le marqueur qui le suit
  // (`\\*vrai`) reste un vrai marqueur. Masqués pour l'analyse par un signe neutre (ni espace ni
  // lettre) ; le texte, lui, reste tel quel.
  let escaped = tail.replace(/\\(?:\\|([*_~`])\1*)/g, (run) => '\u0001'.repeat(run.length))
  // Suite de marqueurs seule en toute fin, après une espace ou en début (`Voici **`, `un *`,
  // `***`) : des ouvrants dont la suite n'est pas arrivée, retirés le temps qu'elle arrive.
  const bare = /(?:[*_]|~~)+\s*$/.exec(escaped)
  if (bare && (bare.index === 0 || /\s/.test(tail[bare.index - 1] ?? ''))) {
    const kept = bare[0].length - bare[0].trimEnd().length
    tail = tail.slice(0, bare.index) + tail.slice(tail.length - kept)
    escaped = escaped.slice(0, bare.index) + escaped.slice(escaped.length - kept)
  }
  // Code en ligne d'abord : un accent grave seul ouvre un code.
  const ticks = escaped.match(/`/g)?.length ?? 0
  const closers: { at: number; marker: string }[] = []
  if (ticks % 2 === 1) {
    const at = escaped.lastIndexOf('`')
    if (at === tail.length - 1) tail = tail.slice(0, -1)
    else closers.push({ at, marker: '`' })
  }
  // Ligne de tableau (`| a | *b |`) : jamais touchée (quatrième revue UI).
  const lastLine = tail.trimEnd().split('\n').at(-1) ?? ''
  if (/^\s*\|/.test(lastLine)) return text
  // Hors des codes en ligne : doubles marqueurs (`**`, `__`, `~~`), puis italique simple (`*`, `_`,
  // les doubles masqués). Un ouvrant suit autre chose qu'une lettre ou un chiffre et précède une
  // **lettre** (« left-flanking » de CommonMark, resserré) : un motif `*.ts`, un chemin `/usr/*/bin`,
  // `2**10`, `a*b*c` ou une URL à `_` n'ouvrent rien. Une puce (`* `) non plus. Un fermant suit
  // autre chose qu'une espace ; un `_` dans un mot (`snake_case`) ne ferme pas.
  const code = escaped.replace(/`[^`]*`?/g, (span) => ' '.repeat(span.length))
  // Doubles masqués par un signe neutre (ni espace ni lettre) : dans `***a***`, le `*` final suit
  // un `**` et ferme bien l'italique.
  const singles = code.replace(/\*\*|__|~~/g, '\u0001\u0001')
  const runs: [string, string][] = [
    ...MARKERS.map((m) => [m, code] as [string, string]),
    ['*', singles],
    ['_', singles]
  ]
  for (const [marker, masked] of runs) {
    const open = unclosed(masked, marker)
    if (open >= 0) closers.push({ at: open, marker })
  }
  // Fermés dans l'ordre inverse de leur ouverture : `**gras ~~barré` → `**gras ~~barré~~**`.
  closers.sort((a, b) => b.at - a.at)
  const end = tail.trimEnd()
  return head + end + closers.map((c) => c.marker).join('') + tail.slice(end.length)
}
