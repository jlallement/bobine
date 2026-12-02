import { describe, expect, it } from 'vitest'
import { commandParts, deniedPart } from './approval-rules'
import { readShell, shellParts } from './shell-parts'

/**
 * Commandes légitimes courantes (fiche 302) et leurs parties telles que Bob les compare
 * (`commandParts`), relevées sur le code d'avant la fiche : elles doivent passer exactement
 * comme avant, et aucune n'est refusée par des règles qui ne les nomment pas.
 */
const LEGIT: [string, string[]][] = [
  ['npm test', ['npm test']],
  ['npm run build && npm test', ['npm run build', 'npm test']],
  ['npm ci || npm install', ['npm ci', 'npm install']],
  ['pnpm install --frozen-lockfile', ['pnpm install --frozen-lockfile']],
  ['pnpm vitest run src/shared', ['pnpm vitest run src/shared']],
  ['npx tsc --noEmit 2>&1 | head -50', ['npx tsc --noEmit 2>&1', 'head -50']],
  ['npm run lint -- --fix', ['npm run lint -- --fix']],
  ['yarn build > build.log 2>&1', ['yarn build > build.log 2>&1']],
  ['node script.js &> out.log', ['node script.js &> out.log']],
  ['make 2>&1 | tee make.log', ['make 2>&1', 'tee make.log']],
  ['cargo build --release 2> err.txt', ['cargo build --release 2> err.txt']],
  [
    'python3 -m pytest -q >/dev/null 2>&1 && echo ok',
    ['python3 -m pytest -q >/dev/null 2>&1', 'echo ok']
  ],
  ['go test ./... |& tee test.log', ['go test ./...', '& tee test.log']],
  ['echo error >&2', ['echo error >&2']],
  ['cat < input.txt > output.txt', ['cat < input.txt > output.txt']],
  ['exec 3<&0', ['exec 3<&0']],
  ['git status', ['git status']],
  ['git status --short && git diff --stat', ['git status --short', 'git diff --stat']],
  [
    'git add -A && git commit -m "feat: add login & logout"',
    ['git add -A', 'git commit -m "feat: add login & logout"']
  ],
  ["git commit -m 'fix: a & b'", ["git commit -m 'fix: a & b'"]],
  ['git log --oneline -20 | cat', ['git log --oneline -20', 'cat']],
  ["git log --format='%h %s' -n 5", ["git log --format='%h %s' -n 5"]],
  ['git push origin HEAD', ['git push origin HEAD']],
  [
    'git checkout -b feature/x && git push -u origin feature/x',
    ['git checkout -b feature/x', 'git push -u origin feature/x']
  ],
  [
    'git stash && git pull --rebase && git stash pop',
    ['git stash', 'git pull --rebase', 'git stash pop']
  ],
  [
    "git diff HEAD~1 -- src/ | grep '^+' | wc -l",
    ['git diff HEAD~1 -- src/', "grep '^+'", 'wc -l']
  ],
  ['git grep -n "TODO" -- \'*.ts\'', ['git grep -n "TODO" -- \'*.ts\'']],
  ['ls -la', ['ls -la']],
  ['ls -la | grep "\\.ts$"', ['ls -la', 'grep "\\.ts$"']],
  ["find . -name '*.log' -mtime +7", ["find . -name '*.log' -mtime +7"]],
  [
    "find . -name '*.ts' -exec grep -l foo {} \\;",
    ["find . -name '*.ts' -exec grep -l foo {} \\;"]
  ],
  [
    'find src -type f | xargs wc -l | sort -n | tail -5',
    ['find src -type f', 'xargs wc -l', 'sort -n', 'tail -5']
  ],
  ['grep -rn "a && b" src', ['grep -rn "a && b" src']],
  ["grep -E 'foo|bar' file.txt", ["grep -E 'foo|bar' file.txt"]],
  [
    "awk '{print $1}' access.log | sort | uniq -c",
    ["awk '{print $1}' access.log", 'sort', 'uniq -c']
  ],
  ["sed -i '' 's/foo/bar/g' file.txt", ["sed -i '' 's/foo/bar/g' file.txt"]],
  ['echo "$HOME" && echo ${PATH}', ['echo "$HOME"', 'echo ${PATH}']],
  ['echo {a,b,c}.txt', ['echo {a,b,c}.txt']],
  ['echo $((1 + 2))', ['echo $((1 + 2))']],
  ['echo "Done: $(date)"', ['echo "Done: $(date)"']],
  ['cp -r src/{a,b} dest/', ['cp -r src/{a,b} dest/']],
  ['mkdir -p build && cd build && cmake ..', ['mkdir -p build', 'cd build', 'cmake ..']],
  ['curl -s https://example.com/api?a=1&b=2', ['curl -s https://example.com/api?a=1&b=2']],
  [
    "curl -s 'https://example.com/api?a=1&b=2' | jq '.items[]'",
    ["curl -s 'https://example.com/api?a=1&b=2'", "jq '.items[]'"]
  ],
  [
    'docker compose up -d && docker compose logs -f',
    ['docker compose up -d', 'docker compose logs -f']
  ],
  ['export NODE_ENV=production && npm run build', ['export NODE_ENV=production', 'npm run build']],
  ['NODE_ENV=test npm test', ['NODE_ENV=test npm test']],
  ['for f in *.ts; do echo $f; done', ['for f in *.ts', 'do echo $f', 'done']],
  [
    'if [ -f package.json ]; then npm install; fi',
    ['if [ -f package.json ]', 'then npm install', 'fi']
  ],
  [
    'while read line; do echo "$line"; done < list.txt',
    ['while read line', 'do echo "$line"', 'done < list.txt']
  ],
  ['test -d node_modules || npm install', ['test -d node_modules', 'npm install']],
  ['[ -z "$CI" ] && echo local', ['[ -z "$CI" ]', 'echo local']],
  ['npm run dev &', ['npm run dev &']],
  ['sleep 1; echo ready', ['sleep 1', 'echo ready']],
  ['cat <<EOF > notes.txt\nbonjour\nEOF', ['cat <<EOF > notes.txt', 'bonjour', 'EOF']],
  ["python3 - <<'PY'\nprint('ok')\nPY", ["python3 - <<'PY'\nprint('ok')\nPY"]],
  ['npm test \\\n  --coverage', ['npm test \\ --coverage']],
  ['tar -czf archive.tar.gz dist/', ['tar -czf archive.tar.gz dist/']],
  ['chmod +x scripts/verify && ./scripts/verify', ['chmod +x scripts/verify', './scripts/verify']],
  ['time npm test', ['time npm test']],
  ['! grep -q secret config.json', ['! grep -q secret config.json']],
  ["echo 'it''s'", ["echo 'it''s'"]],
  ["printf '%s\\n' \"a;b\" 'c|d'", ["printf '%s\\n' \"a;b\" 'c|d'"]],
  ["jq -r '.scripts | keys[]' package.json", ["jq -r '.scripts | keys[]' package.json"]],
  ['diff <(sort a) <(sort b)', ['diff <(sort a) <(sort b)']],
  ['(cd sub && make)', ['(cd sub && make)']],
  ['{ echo a; echo b; } > out.txt', ['{ echo a', 'echo b', '} > out.txt']]
]

const DENY = {
  allowed: ['npm', 'git status'],
  denied: ['rm', 'sudo', 'git push --force', 'shutdown', 'dd', 'git reset --hard']
}

describe('commandes légitimes courantes : rien ne change (fiche 302, caractérisation)', () => {
  it.each(LEGIT)('parties de Bob inchangées : %j', (command, parts) => {
    expect(commandParts(command, '/w')).toEqual(parts)
  })
  it.each(LEGIT)('pas refusée par des règles qui ne la nomment pas : %j', (command) => {
    expect(deniedPart(command, DENY, '/w')).toBeUndefined()
  })
})

describe('refus « partout » : plus de contournement (fiche 302, chasse 1.3)', () => {
  const lists = { allowed: [], denied: ['rm'] }
  it.each([
    ['true & rm -rf build', 'rm -rf build'],
    ['true &rm -rf build', 'rm -rf build'],
    ['npm run dev & rm -rf build &', 'rm -rf build'],
    ['true\rrm -rf build', 'rm -rf build'],
    ['true\r\nrm -rf build', 'rm -rf build'],
    ['{ rm -rf build; }', 'rm -rf build'],
    ['{ echo a; rm -rf build; } > out', 'rm -rf build'],
    ['(rm -rf build)', 'rm -rf build'],
    ['(cd sub && rm -rf build)', 'rm -rf build'],
    ['echo $(rm -rf build)', 'rm -rf build'],
    ['echo "$(rm -rf build)"', 'rm -rf build'],
    ['echo `rm -rf build`', 'rm -rf build'],
    ['echo "`rm -rf build`"', 'rm -rf build'],
    ['echo $(echo $(rm -rf build))', 'rm -rf build'],
    ['echo $(( $(rm -rf build) + 1 ))', 'rm -rf build'],
    ['echo $(( `rm -rf build` ))', 'rm -rf build'],
    ['diff <(rm -rf build) b', 'rm -rf build'],
    ['if true; then rm -rf build; fi', 'rm -rf build'],
    ['for f in *; do rm $f; done', 'rm $f'],
    ['while true; do rm x; done', 'rm x'],
    ['! rm x', 'rm x'],
    ['time rm x', 'rm x'],
    ['FOO=1 rm x', 'rm x'],
    ['A=1 B=2 rm x', 'rm x'],
    ['true |& rm x', 'rm x'],
    // Guillemet resté ouvert : la commande entière (parties de Bob, comme avant), refusée.
    ['rm x; echo "pas fermé', 'rm x; echo "pas fermé'],
    ['ls; rm x; echo "pas fermé', 'rm x'],
    ['case $x in a) rm y;; esac', 'rm y']
  ])('%j → %j', (command, part) => {
    expect(deniedPart(command, lists, '/w')).toBe(part)
  })

  it.each([
    'git commit -m "fix (rm old files)"',
    "git commit -m 'fix: a & rm x'",
    'echo "a & rm x"',
    "echo 'a ; rm x'",
    'grep -n "rm -rf" scripts/*.sh',
    'echo a\\&rm',
    'npm test 2>&1',
    'npm test &> log',
    'npm test >&2',
    'exec 3<&0',
    'echo {a,b}rm',
    'echo ${rm}',
    'echo $((rm + 1))x',
    'cat <<<"rm x"',
    'confirm x',
    'rmdir build'
  ])('pas de faux refus : %j', (command) => {
    expect(deniedPart(command, lists, '/w')).toBeUndefined()
  })

  it('un cd vers le dossier de la conversation reste ignoré, comme avant', () => {
    const cd = { allowed: [], denied: ['cd'] }
    expect(deniedPart('cd /w && ls', cd, '/w')).toBeUndefined()
    expect(deniedPart('{ cd /w; ls; }', cd, '/w')).toBeUndefined()
    expect(deniedPart('cd /w', cd, '/w')).toBe('cd /w')
    expect(deniedPart('ls & cd /ailleurs', cd, '/w')).toBe('cd /ailleurs')
  })

  it('règle de plusieurs mots : la plus longue gagne toujours, partie par partie', () => {
    const multi = { allowed: ['git push'], denied: ['git push --force'] }
    expect(deniedPart('true & git push origin', multi, '/w')).toBeUndefined()
    expect(deniedPart('true & git push --force origin', multi, '/w')).toBe(
      'git push --force origin'
    )
    expect(deniedPart('{ git push --force; }', multi, '/w')).toBe('git push --force')
  })

  it('vide, espaces, séparateurs seuls : rien de refusé, aucune erreur', () => {
    for (const command of ['', '   ', ';', '&&', '&', '\r\n', '{ }', '()', '$()', '``', '"', "'"]) {
      expect(deniedPart(command, lists, '/w')).toBeUndefined()
    }
  })
})

describe('découpage au plus large (shellParts, fiche 302)', () => {
  it.each([
    ['npm test 2>&1 | tee x', ['npm test 2>&1', 'tee x']],
    ['npm test &> log && echo ok', ['npm test &> log', 'echo ok']],
    ['a & b', ['a', 'b']],
    ['a\rb\nc\r\nd', ['a', 'b', 'c', 'd']],
    ['npm test \\\n --coverage', ['npm test \\ --coverage']],
    ['echo "a\nb"', ['echo "a\nb"'.replace(/\s+/g, ' ')]],
    ['{ a; b; }', ['{ a', 'a', 'b', '}']],
    ['NODE_ENV=test npm test', ['NODE_ENV=test npm test', 'npm test']],
    ['git commit -m "x (y) & z"', ['git commit -m "x (y) & z"']]
  ])('%j → %j', (command, parts) => {
    expect(shellParts(command)).toEqual(parts)
  })

  it('corps de heredoc : jamais une commande (délimiteur nu, entre guillemets, <<-)', () => {
    expect(shellParts('cat <<EOF > a.sh\nrm -rf x\nEOF\nls')).toEqual(['cat <<EOF > a.sh', 'ls'])
    expect(shellParts("cat <<'EOF'\nrm -rf x\nEOF")).toEqual(["cat <<'EOF'"])
    expect(shellParts('cat <<"EOF" && ls\nrm\nEOF')).toEqual(['cat <<"EOF"', 'ls'])
    expect(shellParts('cat <<-EOF\n\trm\n\tEOF\nls')).toEqual(['cat <<-EOF', 'ls'])
    expect(shellParts('cat <<A <<B\nx\nA\ny\nB\nls')).toEqual(['cat <<A <<B', 'ls'])
    // Délimiteur jamais atteint : le reste est du corps.
    expect(shellParts('cat <<EOF\nrm x')).toEqual(['cat <<EOF'])
  })
})

/** Générateur pseudo-aléatoire à graine fixe (mulberry32). */
function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('tirages au hasard, graine fixe (fiche 302)', () => {
  const SAFE = [
    'npm test',
    'git status',
    'ls -la',
    'echo "a & b"',
    "grep 'x|y' f",
    'make 2>&1',
    'cat f'
  ]
  const SEPARATORS = [' && ', ' || ', '; ', ' | ', ' & ', '\n', '\r', '\r\n']
  const WRAP = [
    (c: string) => c,
    (c: string) => `{ ${c}; }`,
    (c: string) => `(${c})`,
    (c: string) => `echo $(${c})`,
    (c: string) => `echo "\`${c}\`"`,
    (c: string) => `if true; then ${c}; fi`,
    (c: string) => `X=1 ${c}`
  ]
  const lists = { allowed: ['npm'], denied: ['rm'] }

  it('une commande refusée cachée n’importe où est trouvée ; sans elle, rien', () => {
    const next = random(302)
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] as T
    for (let round = 0; round < 2000; round++) {
      const pieces = Array.from({ length: 1 + Math.floor(next() * 4) }, () => pick(SAFE))
      const safe = pieces.map((p, i) => (i === 0 ? p : pick(SEPARATORS) + p)).join('')
      expect(deniedPart(safe, lists, '/w')).toBeUndefined()
      const at = Math.floor(next() * (pieces.length + 1))
      const hidden = [...pieces]
      hidden.splice(at, 0, pick(WRAP)('rm -rf build'))
      const command = hidden.map((p, i) => (i === 0 ? p : pick(SEPARATORS) + p)).join('')
      expect(deniedPart(command, lists, '/w'), JSON.stringify(command)).toBeDefined()
    }
  })

  it('jamais moins strict qu’avant : ce que les parties de Bob refusaient l’est encore', () => {
    const next = random(1302)
    const ALPHABET = [
      'rm',
      'x',
      ' ',
      '&',
      '|',
      ';',
      '(',
      ')',
      '{',
      '}',
      '"',
      "'",
      '`',
      '$',
      '\\',
      '\n',
      '\r',
      '<',
      '>',
      '2',
      'cd',
      '/w'
    ]
    for (let round = 0; round < 5000; round++) {
      const command = Array.from(
        { length: Math.floor(next() * 14) },
        () => ALPHABET[Math.floor(next() * ALPHABET.length)]
      ).join('')
      const before = commandParts(command, '/w').find((p) => /^rm( |$)/.test(p))
      expect(() => shellParts(command)).not.toThrow()
      if (before !== undefined)
        expect(deniedPart(command, lists, '/w'), JSON.stringify(command)).toBeDefined()
    }
  })
})

/**
 * Passage cité de chaque partie borné (CI macOS, chasse 1.4) : des milliers de substitutions non
 * fermées (`'x[$(` répété) copiaient chacune la fin du texte, en temps quadratique. Compté, pas
 * chronométré : rien ne dépend de la machine.
 */
describe('parties d’un long texte : passages cités bornés', () => {
  it("'x[$( répété sur 16 Ko : chaque passage court, le total linéaire", () => {
    const command = "'x[$(".repeat(3300)
    const { parts } = readShell(command)
    // Parties au même texte et au même passage cité : gardées une fois (même analyse).
    expect(parts.length).toBeGreaterThan(50)
    expect(Math.max(...parts.map((p) => p.source.length))).toBeLessThanOrEqual(1024)
    const total = parts.reduce((sum, p) => sum + p.source.length, 0)
    expect(total).toBeLessThan(1100 * parts.length)
  })

  it('une commande ordinaire est citée en entier', () => {
    const command = `echo ${'a'.repeat(300)} && rm x`
    expect(readShell(command).parts.map((p) => p.source)).toContain('rm x')
    expect(readShell(command).parts[0]?.source).toBe(`echo ${'a'.repeat(300)}`)
  })
})
