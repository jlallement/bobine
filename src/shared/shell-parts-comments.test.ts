import { describe, expect, it } from 'vitest'
import { deniedPart } from './approval-rules'
import { shellParts } from './shell-parts'

/**
 * Commentaires de shell et règles « refusé partout » (fiche 302, revue d'intégration du
 * 2026-11-30). Un `#` en début de mot commence un commentaire jusqu'à la fin de la ligne : une
 * apostrophe dedans (`# it's`) n'ouvre aucun guillemet pour bash ou `sh -c`. Mais zsh interactif
 * (sans `interactive_comments`, le défaut) prend `#` à la lettre : les deux lectures comptent.
 */
const lists = { allowed: [], denied: ['rm'] }

describe('commentaires : caractérisation (déjà vrai avant)', () => {
  it.each([
    'npm test # then rm',
    '# rm -rf build',
    'echo $# args',
    'echo ${#x}',
    'echo "# it\'s" && npm test',
    "echo '# rm x'",
    'echo a#b',
    'git log --format="%h #%s"',
    'curl https://x.test/#rm',
    'echo \\# rm',
    'echo $(( $# + 1 ))'
  ])('pas de faux refus : %j', (command) => {
    expect(deniedPart(command, lists, '/w')).toBeUndefined()
  })

  it.each([
    ['echo done # cleanup; rm later', 'rm later'],
    ['rm x # it is fine', 'rm x # it is fine'],
    ['# note\nrm -rf build', 'rm -rf build'],
    ['echo $# ; rm x', 'rm x']
  ])('refus trouvé comme avant : %j → %j', (command, part) => {
    expect(deniedPart(command, lists, '/w')).toBe(part)
  })
})

describe('bug : apostrophe dans un commentaire, la suite échappait aux règles', () => {
  it.each([
    ["# it's fine\nrm -rf build", 'rm -rf build'],
    ["npm test # it's ok\nrm -rf build", 'rm -rf build'],
    ["npm test  # don't worry\r\nrm -rf build", 'rm -rf build'],
    ["echo a;# it's\nrm -rf build", 'rm -rf build'],
    ["echo a &# it's\nrm -rf build", 'rm -rf build'],
    ["echo a |# it's\nrm -rf build", 'rm -rf build'],
    ['# say "hi\nrm -rf build', 'rm -rf build'],
    ["# it's\n# l'autre\nnpm test && rm -rf build", 'rm -rf build'],
    ["\t# it's\nrm -rf build", 'rm -rf build'],
    ["echo $(\n# it's\nrm -rf build\n)", 'rm -rf build'],
    ["(\n# it's\nrm -rf build\n)", 'rm -rf build'],
    ["{ # it's\nrm -rf build; }", 'rm -rf build'],
    ["if true; then # it's\nrm -rf build; fi", 'rm -rf build'],
    ["echo `# it's` ; rm -rf build", 'rm -rf build'],
    ["cat <<EOF # it's\nbody\nEOF\nrm -rf build", 'rm -rf build']
  ])('%j → %j', (command, part) => {
    expect(deniedPart(command, lists, '/w')).toBe(part)
  })

  it('zsh interactif lit `#` à la lettre : ce qui suit sur la ligne compte encore', () => {
    // `echo # ; rm x` : bash n'exécute que `echo`, zsh interactif aussi `rm x`.
    expect(deniedPart('echo # ; rm x', lists, '/w')).toBe('rm x')
    expect(deniedPart('echo # & rm x', lists, '/w')).toBe('rm x')
  })
})

describe('commentaires : pas de faux refus nouveau', () => {
  it.each([
    "# it's the build\nnpm run build",
    "npm test # it's fine",
    "# l'essai\nnpm test && npm run lint",
    'git commit -m "fix: it\'s done" # don\'t push',
    "echo ${#x} # it's\nls",
    "echo $# # it's\nls",
    'for f in *.ts; do # each file\n  echo "$f"\ndone'
  ])('%j', (command) => {
    expect(deniedPart(command, lists, '/w')).toBeUndefined()
  })

  it('les parties sans `#` sont exactement celles d’avant', () => {
    expect(shellParts('{ a; b; }')).toEqual(['{ a', 'a', 'b', '}'])
    expect(shellParts('npm test 2>&1 | tee x')).toEqual(['npm test 2>&1', 'tee x'])
  })

  it('commentaire : la partie lue sans lui, et la lecture littérale en plus', () => {
    expect(shellParts("npm test # it's\nls")).toEqual([
      "npm test # it's\nls".replace(/\s+/g, ' '),
      'npm test',
      'ls'
    ])
  })
})

describe('commentaires tirés au hasard (graine fixe)', () => {
  it('un commentaire quelconque avant une ligne refusée ne la cache jamais', () => {
    const PIECES = ["it's", 'a "b', '`', '$(', '(', ')', '{', "l'", '\\', ';', '&', '|', 'rm', '#']
    const BEFORE = ['', 'npm test ', 'echo a;', 'ls |', '\t', 'echo $(', 'if true; then ']
    let seed = 1302
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648)
    for (let round = 0; round < 2000; round++) {
      const words = Array.from({ length: 1 + (next() % 5) }, () => PIECES[next() % PIECES.length])
      const before = BEFORE[next() % BEFORE.length] ?? ''
      const command = `${before}# ${words.join(' ')}\nrm -rf build`
      expect(deniedPart(command, lists, '/w'), JSON.stringify(command)).toBeDefined()
    }
  })
})
