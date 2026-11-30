import { describe, expect, it } from 'vitest'
import { numberedLines, terminalCommand, typedText, visibleLine } from './terminal-command'

describe('terminalCommand : caractérisation (fiche 302)', () => {
  it.each([
    ['ls', ['ls']],
    ['  npm test  ', ['npm test']],
    ['a\nb', ['a', 'b']],
    ['a\r\nb\rc', ['a', 'b', 'c']],
    ['printf "a\tb"', ['printf "a\tb"']],
    ['echo café 🎉', ['echo café 🎉']]
  ])('%j → lignes', (raw, lines) => {
    expect(terminalCommand(raw)).toEqual({ ok: true, lines, command: lines.join('\n') })
  })

  it.each(['', '   ', '\n\n', '\t'])('vide (%j) : refusé', (raw) => {
    expect(terminalCommand(raw)).toEqual({ ok: false, error: 'empty' })
  })

  it.each([
    'ls\x07',
    'ls\x00rm x',
    'rm x\x08\x08ls',
    'ls\x7f',
    'ls\x03',
    '\x03',
    'ls\x15rm x',
    'ls\u009b2K',
    'ls\x0c',
    '\x0c',
    'ls\x0b',
    '\x1a',
    '\x1b',
    '\x1b:wq',
    'echo ok\x1b[2K\x1b[1Gnpm test'
  ])('contrôle %j : refusé', (raw) => {
    expect(terminalCommand(raw)).toEqual({ ok: false, error: 'control' })
  })
})

describe('terminalCommand : Ctrl+D (B3, revue d’intégration)', () => {
  it('Ctrl+D seul : une ligne, tapée telle quelle (fin de saisie, quitter un REPL)', () => {
    expect(terminalCommand('\x04')).toEqual({ ok: true, lines: ['\x04'], command: '\x04' })
    expect(typedText(['\x04'])).toBe('\x04')
  })

  it('Ctrl+D sur sa propre ligne, avant ou après d’autres lignes', () => {
    expect(terminalCommand('cat > notes.txt\nbonjour\n\x04')).toEqual({
      ok: true,
      lines: ['cat > notes.txt', 'bonjour', '\x04'],
      command: 'cat > notes.txt\nbonjour\n\x04'
    })
    expect(terminalCommand('\x04\nls')).toMatchObject({ ok: true, lines: ['\x04', 'ls'] })
    expect(terminalCommand('\x04\r\n\x04')).toMatchObject({ ok: true, lines: ['\x04', '\x04'] })
    // Blancs autour du tout : enlevés comme pour toute commande.
    expect(terminalCommand('  \x04\n')).toMatchObject({ ok: true, lines: ['\x04'] })
  })

  it.each([
    // Au milieu d'une ligne, readline l'avale (effacement d'un caractère) : `rm\x04 -rf x` taperait
    // `rm -rf x` sous les yeux de règles qui voient `rm\x04`. Refusé.
    'rm\x04 -rf x',
    'ls\x04',
    '\x04ls',
    'a\n \x04',
    '\x04\x04',
    '\x04\x03',
    '\x04\x1b'
  ])('Ctrl+D dans une ligne avec autre chose (%j) : refusé', (raw) => {
    expect(terminalCommand(raw)).toEqual({ ok: false, error: 'control' })
  })

  it('la carte le montre lisiblement : « Ctrl+D », jamais un caractère invisible', () => {
    expect(visibleLine('\x04')).toBe('Ctrl+D')
    expect(numberedLines(['cat > f', 'x', '\x04'])).toBe('1 │ cat > f\n2 │ x\n3 │ Ctrl+D')
    // Tabulation toujours visible ; texte ordinaire inchangé.
    expect(visibleLine('a\tb')).toBe('a⇥b')
    expect(visibleLine('echo Ctrl+D')).toBe('echo Ctrl+D')
  })
})

describe('terminalCommand : entrées tirées au hasard (graine fixe)', () => {
  it('jamais un contrôle hors Ctrl+D seul sur sa ligne, jamais Ctrl+D collé à autre chose', () => {
    const alphabet = ['a', ' ', '-', '\t', '\n', '\r', '\x04', '\x03', '\x0c', '\x1b', '\x7f', 'é']
    let seed = 302
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648)
    for (let i = 0; i < 2000; i++) {
      const raw = Array.from({ length: next() % 8 }, () => alphabet[next() % alphabet.length]).join(
        ''
      )
      const parsed = terminalCommand(raw)
      if (!parsed.ok) continue
      for (const line of parsed.lines) {
        if (line === '\x04') continue
        expect(line, JSON.stringify(raw)).not.toMatch(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/)
      }
    }
  })
})
