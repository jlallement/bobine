/**
 * Commande de `terminal_run` (fiche 302) : ce qui sera tapé dans le terminal, ligne par ligne, et
 * comment la carte d'accord le montre. Plusieurs lignes sont permises (comme Claude Code) : chacune
 * est validée par Entrée, et la carte les montre toutes, numérotées. Seuls les caractères de
 * contrôle autres que tabulation et fins de ligne sont refusés : des séquences d'échappement du
 * terminal, sans usage dans une commande, qui pourraient effacer ou masquer ce qui s'affiche.
 *
 * Exception : Ctrl+D (fin de saisie : clore un `cat > f`, quitter un REPL), seul sur sa ligne et
 * montré « Ctrl+D » sur la carte. Jamais au milieu d'une ligne : readline l'y avale (effacement d'un
 * caractère) et `rm\x04 -rf x` taperait `rm -rf x` sous les yeux de règles qui voient `rm\x04`.
 * Restent refusés (revue d'intégration, 2026-11-30) : Ctrl+C a `terminal_stop` ; Ctrl+L efface
 * l'écran sous les yeux de l'utilisateur, `clear` fait pareil et se lit sur la carte ; Ctrl+Z
 * suspend le programme (un éditeur arrêté perd son travail si l'onglet se ferme) ; Échap et les
 * séquences d'échappement.
 */

/** Caractères de contrôle C0 (sauf `\t`, `\n`, `\r`), DEL et C1. */
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/

/** Ctrl+D (fin de saisie), permis seul sur sa ligne. */
const END_OF_INPUT = '\u0004'

export type TerminalCommand =
  { ok: true; lines: string[]; command: string } | { ok: false; error: 'empty' | 'control' }

/**
 * Lignes de la commande, sans blancs autour du tout. `command` : les lignes jointes par `\n`, ce
 * que les règles vérifient et ce qu'un accord retient ; `\r`, `\r\n` et `\n` comptent pareil (le
 * terminal valide la ligne à chacun).
 */
export function terminalCommand(raw: string): TerminalCommand {
  // Sur le texte brut : `trim` enlèverait des contrôles (saut de page, tabulation verticale).
  if (CONTROL.test(raw.replaceAll(END_OF_INPUT, ''))) return { ok: false, error: 'control' }
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false, error: 'empty' }
  const lines = trimmed.split(/\r\n|\r|\n/)
  if (lines.some((line) => line !== END_OF_INPUT && line.includes(END_OF_INPUT))) {
    return { ok: false, error: 'control' }
  }
  return { ok: true, lines, command: lines.join('\n') }
}

/** Ce qui est écrit dans le terminal : les lignes séparées par Entrée (`run` ajoute la dernière). */
export function typedText(lines: readonly string[]): string {
  return lines.join('\r')
}

/**
 * Une ligne telle que la carte la montre : la tabulation visible (`⇥`), jamais une espace ; Ctrl+D
 * (seul sur sa ligne) en toutes lettres.
 */
export function visibleLine(line: string): string {
  if (line === END_OF_INPUT) return 'Ctrl+D'
  return line.replaceAll('\t', '⇥')
}

/** Lignes numérotées pour la carte d'accord. */
export function numberedLines(lines: readonly string[]): string {
  const width = String(lines.length).length
  return lines
    .map((line, i) => `${String(i + 1).padStart(width)} │ ${visibleLine(line)}`)
    .join('\n')
}
