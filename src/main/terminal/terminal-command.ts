/**
 * Commande de `terminal_run` (fiche 302) : ce qui sera tapé dans le terminal, ligne par ligne, et
 * comment la carte d'accord le montre. Plusieurs lignes sont permises (comme Claude Code) : chacune
 * est validée par Entrée, et la carte les montre toutes, numérotées. Seuls les caractères de
 * contrôle autres que tabulation et fins de ligne sont refusés : des séquences d'échappement du
 * terminal, sans usage dans une commande, qui pourraient effacer ou masquer ce qui s'affiche.
 */

/** Caractères de contrôle C0 (sauf `\t`, `\n`, `\r`), DEL et C1. */
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/

export type TerminalCommand =
  { ok: true; lines: string[]; command: string } | { ok: false; error: 'empty' | 'control' }

/**
 * Lignes de la commande, sans blancs autour du tout. `command` : les lignes jointes par `\n`, ce
 * que les règles vérifient et ce qu'un accord retient ; `\r`, `\r\n` et `\n` comptent pareil (le
 * terminal valide la ligne à chacun).
 */
export function terminalCommand(raw: string): TerminalCommand {
  if (CONTROL.test(raw)) return { ok: false, error: 'control' }
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false, error: 'empty' }
  const lines = trimmed.split(/\r\n|\r|\n/)
  return { ok: true, lines, command: lines.join('\n') }
}

/** Ce qui est écrit dans le terminal : les lignes séparées par Entrée (`run` ajoute la dernière). */
export function typedText(lines: readonly string[]): string {
  return lines.join('\r')
}

/** Une ligne telle que la carte la montre : la tabulation visible (`⇥`), jamais une espace. */
export function visibleLine(line: string): string {
  return line.replaceAll('\t', '⇥')
}

/** Lignes numérotées pour la carte d'accord. */
export function numberedLines(lines: readonly string[]): string {
  const width = String(lines.length).length
  return lines
    .map((line, i) => `${String(i + 1).padStart(width)} │ ${visibleLine(line)}`)
    .join('\n')
}
