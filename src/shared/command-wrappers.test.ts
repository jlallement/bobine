import { describe, expect, it } from 'vitest'
import { commandCoverage, commandParts, commandRuleVerdict, deniedPart } from './approval-rules'
import { shellParts } from './shell-parts'
import { MAX_COMMAND_LENGTH } from './command-wrappers'
import { growth, MAX_GROWTH, MAX_MS, repeated } from './linear-time.testing'

/**
 * Fiche 318 (F8 de la fiche 302) : une commande refusée partout ne passe plus cachée dans une
 * enveloppe (`sudo`, `env`, `xargs`, `sh -c`, `nice`, `time`, `nohup`, `command`, `exec`…), ni
 * derrière un chemin ou des guillemets. Ce qui ne s'analyse pas est demandé à chaque fois
 * (« unsure »), jamais laissé passer. On analyse le texte : rien n'est exécuté.
 */
const lists = { allowed: ['git', 'npm test', 'ls'], denied: ['rm', 'git push --force', 'curl'] }

/** Contournements prouvés sur le code d'avant la fiche : la partie refusée doit être trouvée. */
const BYPASSES: [string, string][] = [
  // sudo
  ['sudo rm -rf build', 'rm -rf build'],
  ['sudo -u root rm -rf build', 'rm -rf build'],
  ['sudo -E -- rm x', 'rm x'],
  ['sudo -nu root rm x', 'rm x'],
  ['sudo --user=root rm x', 'rm x'],
  ['sudo FOO=1 rm x', 'rm x'],
  ['doas rm x', 'rm x'],
  // env
  ['env FOO=1 rm x', 'rm x'],
  ['env -i PATH=/bin rm x', 'rm x'],
  ['env -u HOME rm x', 'rm x'],
  ['env -- rm x', 'rm x'],
  ["env -S 'rm -rf x'", 'rm -rf x'],
  // xargs
  ['xargs rm', 'rm'],
  ["find . -name '*.o' -print0 | xargs -0 -n 1 rm -f", 'rm -f'],
  ['xargs -I {} rm {}', 'rm {}'],
  ['xargs -P4 -L 1 rm', 'rm'],
  // sh -c, bash -c
  ['sh -c "rm -rf x"', 'rm -rf x'],
  ["bash -c 'rm -rf x'", 'rm -rf x'],
  ['bash -lc "cd a && rm x"', 'rm x'],
  ["zsh -c 'rm x'", 'rm x'],
  ["bash -o pipefail -c 'ls | rm x'", 'rm x'],
  ["bash -c 'rm x' arg0", 'rm x'],
  ["/bin/sh -c 'rm x'", 'rm x'],
  ["eval 'rm x'", 'rm x'],
  ["su root -c 'rm x'", 'rm x'],
  // nice, time, nohup, command, exec, timeout, stdbuf
  ['nice rm x', 'rm x'],
  ['nice -n 10 rm x', 'rm x'],
  ['nice -10 rm x', 'rm x'],
  ['/usr/bin/time -p rm x', 'rm x'],
  ['nohup rm x &', 'rm x'],
  ['command rm x', 'rm x'],
  ['command -p rm x', 'rm x'],
  ['exec rm x', 'rm x'],
  ['exec -a nom rm x', 'rm x'],
  ['timeout 5 rm x', 'rm x'],
  ['timeout -s KILL 5s rm x', 'rm x'],
  ['stdbuf -oL rm x', 'rm x'],
  ['noglob rm *', 'rm *'],
  // find -exec
  ['find . -name x -exec rm {} \\;', 'rm {}'],
  ["find . -execdir rm -f {} ';'", 'rm -f {}'],
  ['find . -ok rm {} +', 'rm {}'],
  // chemin, guillemets, échappement
  ['/bin/rm -rf x', 'rm -rf x'],
  ['\\rm -rf x', 'rm -rf x'],
  ["'rm' -rf x", 'rm -rf x'],
  ["r''m -rf x", 'rm -rf x'],
  ['"r"m -rf x', 'rm -rf x'],
  ["$'\\x72m' -rf x", 'rm -rf x'],
  ['./rm x', 'rm x'],
  ['rm>/dev/null -rf x', 'rm -rf x'],
  ['rm<in -rf x', 'rm -rf x'],
  ['>/dev/null rm -rf x', 'rm -rf x'],
  ['2>/dev/null sudo rm x', 'rm x'],
  ['$"rm" -rf x', 'rm -rf x'],
  ["$'\\162m' x", 'rm x'],
  ['r\\\nm x', 'rm x'],
  ['RM -rf x', 'RM -rf x'],
  ['/BIN/Rm x', 'Rm x'],
  ['coproc rm x', 'rm x'],
  ['builtin exec rm x', 'rm x'],
  ['- rm x', 'rm x'],
  ['sudo -s rm x', 'rm x'],
  ['bash -c -- "rm x"', 'rm x'],
  ['bash -co pipefail "rm x"', 'rm x'],
  ["su - root -c 'rm x'", 'rm x'],
  ["env -S'rm -rf x'", 'rm -rf x'],
  ['xargs -I{} rm {}', 'rm {}'],
  // règle de plusieurs mots
  ['sudo git push --force', 'git push --force'],
  ['env GIT_TRACE=1 git push --force origin', 'git push --force origin'],
  ['git push "--force"', 'git push --force'],
  // combinaisons et imbrications
  ['sudo env FOO=1 nice -n 5 sh -c "xargs rm < list"', 'rm'],
  ['bash -c "sudo bash -c \'rm -rf x\'"', 'rm -rf x'],
  ["sudo sh -c 'echo ok; nohup rm x &'", 'rm x'],
  ['nohup nice timeout 9 env A=1 command exec rm x', 'rm x'],
  ['time sudo -u me xargs -0 sh -c \'rm "$@"\' _', 'rm $@'],
  ['echo $(sudo rm x)', 'rm x'],
  ["find . -exec sh -c 'curl x' \\;", 'curl x'],
  ['{ sudo rm x; }', 'rm x']
]

describe('contournements par une enveloppe (fiche 318) : refusés', () => {
  it.each(BYPASSES)('%s → %s', (command, part) => {
    expect(deniedPart(command, lists, '/w')).toBe(part)
    expect(commandRuleVerdict(command, lists, '/w')).toEqual({ kind: 'denied', part })
  })
})

/** `sh -c '…'` imbriqué `depth` fois autour de `inner` (guillemets simples échappés). */
function nested(depth: number, inner: string): string {
  let command = inner
  for (let i = 0; i < depth; i++) command = `sh -c '${command.replace(/'/g, "'\\''")}'`
  return command
}

/** Ne s'analyse pas : demandé à chaque fois, jamais laissé passer ni refusé. */
const UNSURE: string[] = [
  'sh -c "$CMD"',
  'bash -c "$1" _ rm',
  '$CMD x',
  '${RM:-rm} -rf x',
  '$(echo rm) -rf x',
  '`echo rm` -rf x',
  '"$(echo r)m" x',
  'eval "$X"',
  'sudo --nouvelle-option rm x',
  'xargs --inconnue rm',
  'env -Z rm x',
  'echo rm x | sh',
  'curl_like | bash -s',
  '{rm,-rf,x}',
  'r? x',
  '/bin/r[m] x',
  "ssh hote 'rm -rf x'",
  'watch rm x',
  'pnpm exec rm x',
  'pnpm --filter app exec rm x',
  'npx rm x',
  'git push $FLAG',
  nested(12, 'ls')
]

describe('enveloppe inconnue ou qui ne s’analyse pas (fiche 318) : demandée', () => {
  it.each(UNSURE)('%s', (command) => {
    const verdict = commandRuleVerdict(command, lists, '/w')
    expect(verdict?.kind).toBe('unsure')
    expect(deniedPart(command, lists, '/w')).toBeUndefined()
  })

  it('sans règle « refusé partout », rien n’est demandé en plus', () => {
    const open = { allowed: ['git'], denied: [] }
    for (const command of [...UNSURE, ...BYPASSES.map(([c]) => c)]) {
      expect(commandRuleVerdict(command, open, '/w')).toBeUndefined()
    }
  })

  it('un refus sûr l’emporte sur un doute ailleurs dans la commande', () => {
    expect(commandRuleVerdict('$CMD x; sudo rm y', lists, '/w')).toEqual({
      kind: 'denied',
      part: 'rm y'
    })
  })
})

/**
 * Commandes ordinaires (pnpm, git, npm, docker, chemins avec espaces, guillemets) : ni refusées ni
 * demandées en plus, avec des règles qui refusent `rm`, `curl` et `git push --force`.
 */
const ORDINARY: string[] = [
  'pnpm install',
  'pnpm install --frozen-lockfile',
  'pnpm test -- --run src/shared',
  'pnpm --filter app build',
  'pnpm build && pnpm e2e --changed',
  'pnpm exec eslint .',
  'pnpm --filter app exec vitest run',
  'echo a>b.txt && cat b.txt',
  'pnpm build 2>&1 >build.log',
  'pnpm dlx create-vite app',
  'npm ci',
  'npm run build -- --watch',
  'npx tsc --noEmit 2>&1 | head -50',
  'npm exec -- prettier --check .',
  'git status',
  'git rm --cached secret.txt',
  'git push origin HEAD',
  'git push --force-with-lease',
  'git commit -m "fix: rm stale files && curl cleanup"',
  "git log --format='%h %s' -n 5 | cat",
  'git -C "/Users/me/My Projects/app" status',
  'docker compose up -d',
  'docker run --rm -it node:20 bash',
  'docker exec -it web sh -c "ls /app"',
  'docker build -t app:dev .',
  'ls "/Users/me/My Projects/x"',
  "cd 'dir with spaces' && pnpm test",
  'cd /w && pnpm test',
  'cat "notes (copie).txt"',
  'echo "a; b && c"',
  "cat 'it'\"'\"'s'",
  'grep -rn "rm -rf" src',
  'NODE_ENV=test pnpm vitest',
  'sh -c "pnpm test"',
  "bash -lc 'nvm use && pnpm build'",
  'bash scripts/verify',
  './scripts/verify',
  '"$(git rev-parse --show-toplevel)/scripts/verify"',
  '$HOME/.local/bin/tool --version',
  'sudo ls /var/log',
  'env | sort',
  'env NODE_OPTIONS=--max-old-space-size=4096 pnpm build',
  'xargs -n1 echo < list.txt',
  "find . -name '*.ts' -exec grep -l foo {} +",
  'find . -type f -name "*.log" -print',
  'nohup pnpm dev > dev.log 2>&1 &',
  'command -v rm',
  'command -V curl',
  'type rm',
  'which curl',
  'time pnpm build',
  'nice -n 10 pnpm test',
  'timeout 60 pnpm e2e terminal',
  'exec 3<&0',
  'exec >log 2>&1',
  'echo $HOME && ls $DIR',
  'for f in *.ts; do wc -l "$f"; done',
  'if [ -f x ]; then cat x; fi',
  "cat <<'EOF' > notes.md\n# Titre (1)\nEOF",
  'echo $((1 + 2))',
  'make -j4 2>&1 | tee build.log',
  'python3 -m http.server 8000',
  "node -e 'console.log(1)'",
  'brew install jq',
  'open "Mon fichier.pdf"',
  'tar -czf "archive 2026.tgz" dist'
]

describe('commandes ordinaires (fiche 318) : inchangées', () => {
  it.each(ORDINARY)('%s', (command) => {
    expect(commandRuleVerdict(command, lists, '/w')).toBeUndefined()
    expect(deniedPart(command, lists, '/w')).toBeUndefined()
  })
})

/** Générateur pseudo-aléatoire à graine fixe (mulberry32) : essais rejouables. */
function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Enveloppes, chacune avec des options réalistes ; `{}` : la commande enveloppée. */
const WRAPPED = [
  'sudo {}',
  'sudo -u root -E {}',
  'doas {}',
  'env {}',
  'env -i A=1 {}',
  'env -u HOME -- {}',
  'xargs {}',
  'xargs -0 -n 1 {}',
  'nice {}',
  'nice -n 5 {}',
  'time {}',
  'time -p {}',
  '/usr/bin/time -v {}',
  'nohup {}',
  'command {}',
  'command -p {}',
  'exec {}',
  'exec -a x {}',
  'timeout 5 {}',
  'stdbuf -oL {}',
  'B=2 {}',
  'find . -exec {} \;'
]
const SHELLED = ['sh -c', 'bash -c', 'bash -lc', 'zsh -c', 'eval']

/** `text` en un seul mot entre guillemets simples (`'` → `'\''`). */
const quote = (text: string) => `'${text.replace(/'/g, "'\\''")}'`

describe('combinaisons tirées au hasard (fiche 318, graine fixe)', () => {
  it('2000 imbrications d’enveloppes et de shells autour de `rm -rf x` : toujours refusées', () => {
    const next = random(318)
    const pick = <T>(items: readonly T[]) => items[Math.floor(next() * items.length)] as T
    for (let n = 0; n < 2000; n++) {
      let command = 'rm -rf x'
      const levels = 1 + Math.floor(next() * 4)
      for (let l = 0; l < levels; l++) {
        command =
          next() < 0.3 ? `${pick(SHELLED)} ${quote(command)}` : pick(WRAPPED).replace('{}', command)
      }
      expect(commandRuleVerdict(command, lists, '/w'), command).toMatchObject({ kind: 'denied' })
    }
  })

  it('les mêmes autour de commandes ordinaires : ni refusées ni douteuses', () => {
    const next = random(1318)
    const pick = <T>(items: readonly T[]) => items[Math.floor(next() * items.length)] as T
    const inner = ['pnpm test', 'git status', 'npm run build', 'ls -la "My Dir"', 'echo "rm x"']
    for (let n = 0; n < 1000; n++) {
      let command = pick(inner)
      const levels = 1 + Math.floor(next() * 3)
      for (let l = 0; l < levels; l++) {
        command =
          next() < 0.3 ? `${pick(SHELLED)} ${quote(command)}` : pick(WRAPPED).replace('{}', command)
      }
      expect(commandRuleVerdict(command, lists, '/w'), command).toBeUndefined()
    }
  })

  it('5000 textes quelconques : l’analyse finit, ne lève rien, et ne refuse pas moins qu’avant', () => {
    const next = random(42)
    const alphabet = [
      ...'abcrm -\'"\\$`(){}[]*?;&|<>#=/\n\t',
      'sudo ',
      'sh -c ',
      'env ',
      'xargs ',
      '$(',
      '<<EOF\n',
      'EOF\n',
      "$'\\x72'"
    ]
    for (let n = 0; n < 5000; n++) {
      let text = ''
      const length = Math.floor(next() * 40)
      for (let i = 0; i < length; i++) text += alphabet[Math.floor(next() * alphabet.length)]
      const verdict = commandRuleVerdict(text, lists, '/w')
      if (verdict) expect(['denied', 'unsure']).toContain(verdict.kind)
      // Ce que refusait la fiche 302 (parties de Bob et du shell) reste refusé.
      const before = [...commandParts(text, '/w'), ...shellParts(text)].some(
        (part) => commandCoverage(part, lists.allowed, lists.denied) === 'denied'
      )
      if (before) expect(verdict?.kind, JSON.stringify(text)).toBe('denied')
    }
  })
})

/** Revue de sécurité de la fiche 318 : chaque point prouvé (rouge sur `1e1851c8`), puis fermé. */
describe('revue 318 : casse des enveloppes (C1)', () => {
  it.each([
    ['SUDO rm -rf x', 'rm -rf x'],
    ['ENV rm x', 'rm x'],
    ['XARGS rm', 'rm'],
    ['NOHUP rm x', 'rm x'],
    ["BASH -c 'rm x'", 'rm x'],
    ["/bin/SH -c 'rm x'", 'rm x'],
    ['FIND . -exec rm {} \;', 'rm {}'],
    ['Sudo Env A=1 Nice rm x', 'rm x']
  ])('%s → %s', (command, part) => {
    expect(commandRuleVerdict(command, lists, '/w')).toEqual({ kind: 'denied', part })
  })

  it('chaque enveloppe des tirages, en majuscules, autour de `rm -rf x` : refusée', () => {
    for (const wrapper of [...WRAPPED, ...SHELLED.map((s) => `${s} {}`)]) {
      const upper = wrapper.replace(/^[a-z/]+/, (w) => w.toUpperCase())
      const command =
        wrapper.includes(' -c') || wrapper.startsWith('eval')
          ? upper.replace('{}', quote('rm -rf x'))
          : upper.replace('{}', 'rm -rf x')
      expect(commandRuleVerdict(command, lists, '/w')?.kind, command).toBe('denied')
    }
  })
})

describe('revue 318 : affectations entre guillemets lues par env, sudo, doas (C2)', () => {
  it.each([
    ["env 'A=1' rm x", 'rm x'],
    ['sudo "A=1" rm x', 'rm x'],
    ['env A\\=1 rm x', 'rm x'],
    ["doas 'A=1' 'B=2' rm x", 'rm x'],
    ["env -i 'PATH=/bin' rm x", 'rm x']
  ])('%s → %s', (command, part) => {
    expect(commandRuleVerdict(command, lists, '/w')).toEqual({ kind: 'denied', part })
  })

  it('pour le shell, une affectation entre guillemets reste une commande (pas de faux refus)', () => {
    expect(commandRuleVerdict("'A=1' ls", lists, '/w')).toBeUndefined()
  })
})

describe('revue 318 : quelques tournures simples en plus', () => {
  it.each([
    ["csh -c 'rm x'", 'rm x'],
    ["tcsh -c 'rm x'", 'rm x'],
    ['busybox rm x', 'rm x'],
    ['pkexec --user root rm x', 'rm x'],
    ["fish --command='rm x'", 'rm x'],
    ["su -lc 'rm x'", 'rm x'],
    ['=rm -rf x', 'rm -rf x'],
    ['repeat 2 rm x', 'rm x'],
    ["trap 'rm x' EXIT", 'rm x'],
    ['function f { rm x; }; f', 'rm x']
  ])('refusée : %s', (command, part) => {
    expect(commandRuleVerdict(command, lists, '/w')).toEqual({ kind: 'denied', part })
  })

  it.each(["pwsh -c 'rm x'", "sandbox-exec -p '(version 1)' rm x", 'prlimit -- rm x'])(
    'douteuse : %s',
    (command) => {
      expect(commandRuleVerdict(command, lists, '/w')?.kind).toBe('unsure')
    }
  )

  it.each([
    'bash --version',
    'zsh --version',
    'sh --help',
    "pwsh -c 'Get-Date'",
    'xcrun simctl list',
    'prlimit --nofile=1024 pnpm test',
    "trap 'echo bye' EXIT",
    'trap - EXIT',
    'repeat 3 pnpm test'
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(commandRuleVerdict(command, lists, '/w')).toBeUndefined()
  })
})

describe('revue 318 : la carte cite le texte d’origine, borné (Q1)', () => {
  it('nom calculé : le passage tapé, sans marque interne', () => {
    expect(commandRuleVerdict('`which rm` x', lists, '/w')).toEqual({
      kind: 'unsure',
      part: '`which rm` x'
    })
    expect(commandRuleVerdict('ls; "$(which rm)" -rf x', lists, '/w')).toEqual({
      kind: 'unsure',
      part: '"$(which rm)" -rf x'
    })
    const evalPart = commandRuleVerdict('eval "$(fnm env)"', lists, '/w')?.part ?? ''
    expect(evalPart).not.toContain('…')
    expect(evalPart).toContain('fnm env')
  })

  it('passage long : borné à 160 caractères', () => {
    const command = `$CMD ${'argument '.repeat(100)}`
    const part = commandRuleVerdict(command, lists, '/w')?.part ?? ''
    expect(part.length).toBeLessThanOrEqual(160)
    expect(part.startsWith('$CMD argument')).toBe(true)
  })
})

describe('revue 318 : pas de gel du main (déni de service)', () => {
  /**
   * Pas de gel : temps × 4 environ quand l'entrée est quatre fois plus longue (linéaire), jamais
   * × 16 (quadratique), sous un plafond large ; pas de seuil serré, la machine des essais peut
   * être très chargée (chasse 1.4).
   */
  const expectLinear = (build: (size: number) => string, sizes?: [number, number]) => {
    const run = (command: string) => commandRuleVerdict(command, lists, '/w')
    const { ratio, largeMs } = growth(build, run, sizes)
    expect(ratio).toBeLessThan(MAX_GROWTH)
    expect(largeMs).toBeLessThan(MAX_MS)
  }

  // Une mesure de croissance par essai (chasse 1.4) : plusieurs à la suite dans un même essai
  // additionnaient leur temps écoulé, qui s'étire sous la charge (7,5 s sur 15 à une charge de
  // 61), alors que la vérification elle-même se fait en temps processeur. Mêmes vérifications.
  it.each([
    ['ssh et mots', repeated('a ', 'ssh h ')],
    ['find -exec', repeated('-exec ', 'find . ')],
    ['accolades', repeated('{', 'echo ')],
    ['$((', repeated('$((')]
  ])(
    'au-delà de 16 Ko (%s) : douteuse sans être analysée, citée bornée, en temps linéaire',
    (_name, build) => {
      const verdict = commandRuleVerdict(build(40_000), lists, '/w')
      expect(verdict?.kind).toBe('unsure')
      expect(verdict?.part.length).toBeLessThanOrEqual(160)
      expectLinear(build, [20_000, 80_000])
    }
  )

  it.each([
    ['ssh et mots', repeated('a ', 'ssh h ')],
    ['pnpm exec', repeated('a ', 'pnpm exec ')],
    ['find -exec', repeated('-exec ', 'find . ')],
    ['accolades', repeated('{', 'echo ')]
  ])('juste sous la borne (%s), un cas qui était lent reste linéaire', (_name, build) => {
    expect(build(MAX_COMMAND_LENGTH).length).toBeLessThanOrEqual(MAX_COMMAND_LENGTH)
    expectLinear(build)
  })

  it('`find -exec` imbriqué au-delà de MAX_DEPTH : douteux, sans débordement de pile', () => {
    expect(
      commandRuleVerdict(`find . ${'-exec find . '.repeat(20)}-exec ls ;`, lists, '/w')?.kind
    ).toBe('unsure')
  })
})

describe('revue 318 : tirages plus longs (Q4)', () => {
  it('500 textes de 200 à 2000 caractères : finissent, et refusent tout ce que refusait la 302', () => {
    const next = random(3180)
    const alphabet = [
      ...'abcrm -\'"\\$`(){}[]*?;&|<>#=/\n\t',
      'sudo ',
      'SUDO ',
      'sh -c ',
      'env A=1 ',
      'xargs ',
      'find . -exec ',
      'ssh h ',
      '$(',
      '<<EOF\n',
      'EOF\n'
    ]
    for (let n = 0; n < 500; n++) {
      let text = ''
      const length = 200 + Math.floor(next() * 1800)
      while (text.length < length) text += alphabet[Math.floor(next() * alphabet.length)]
      const verdict = commandRuleVerdict(text, lists, '/w')
      const before = [...commandParts(text, '/w'), ...shellParts(text)].some(
        (part) => commandCoverage(part, lists.allowed, lists.denied) === 'denied'
      )
      if (before) expect(verdict?.kind, JSON.stringify(text.slice(0, 80))).toBe('denied')
    }
  })
})

/** Seconde revue de la fiche 318 : rouge sur `45a3261d`, puis vert. */
describe('seconde revue 318 : tout mot avec `=` après env, sudo, doas est une affectation (R1)', () => {
  it.each([
    ['env a-b=1 rm x', 'rm x'],
    ["env 'a b=1' rm x", 'rm x'],
    ['env 1=1 rm x', 'rm x'],
    ['env .=1 rm x', 'rm x'],
    ['env A=1 B-C=2 rm x', 'rm x'],
    ['env -i a.b=1 rm x', 'rm x'],
    ['sudo a-b=1 rm x', 'rm x'],
    ['doas a-b=1 rm x', 'rm x']
  ])('%s → %s', (command, part) => {
    expect(commandRuleVerdict(command, lists, '/w')).toEqual({ kind: 'denied', part })
  })
})

describe('seconde revue 318 : pires entrées juste sous la borne, sans gel (R2)', () => {
  it.each([
    ['$(( non fermés', repeated('$((')],
    ['$(( fermés', repeated('$((1))')],
    ['$(( puis $(', repeated('$(( $(')],
    ['eval répétés', repeated('eval ')],
    ['find -exec imbriqués', repeated('-exec find . ', 'find . ')],
    ['accolades', repeated('{a,', 'echo ')],
    ['ssh et mots', repeated('rm ', 'ssh h ')]
  ])('%s : lecture linéaire jusqu’à la borne', (_name, build) => {
    expect(build(MAX_COMMAND_LENGTH).length).toBeLessThanOrEqual(MAX_COMMAND_LENGTH)
    // Croissance de 4 à 16 Ko (linéaire : × 4, quadratique : × 16), plafond large : la machine
    // des essais peut être très chargée (chasse 1.4) ; coût réel mesuré : 5 à 18 ms.
    const run = (command: string) => commandRuleVerdict(command, lists, '/w')
    const { ratio, largeMs } = growth(build, run)
    expect(ratio).toBeLessThan(MAX_GROWTH)
    expect(largeMs).toBeLessThan(MAX_MS)
  })
})

describe('seconde revue 318 : chemins et textes cités ne sont pas des commandes (R3)', () => {
  it.each([
    'pnpm exec eslint src/rm/x.ts',
    'npx playwright test --grep "rm button"',
    'pnpm exec vitest -t "git push --force is refused"',
    'ssh host cat /etc/curl/x',
    'watch -n1 "ls -la /tmp/rm"'
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(commandRuleVerdict(command, lists, '/w')).toBeUndefined()
  })

  it.each([
    "ssh hote 'rm -rf x'",
    'ssh hote /bin/rm -rf x',
    'ssh hote "cd a && rm x"',
    'watch rm x',
    'npx rm x',
    'pnpm --filter app exec rm x',
    'prlimit -- rm x'
  ])('toujours douteuse : %s', (command) => {
    expect(commandRuleVerdict(command, lists, '/w')?.kind).toBe('unsure')
  })
})

describe('seconde revue 318 : commande trop longue, la raison est dite', () => {
  it('au-delà de la borne : douteuse, marquée trop longue', () => {
    const verdict = commandRuleVerdict(`echo ${'a'.repeat(MAX_COMMAND_LENGTH)}`, lists, '/w')
    expect(verdict).toMatchObject({ kind: 'unsure', tooLong: true })
  })

  it('sous la borne : pas marquée', () => {
    expect(commandRuleVerdict('$CMD x', lists, '/w')).not.toHaveProperty('tooLong')
  })
})
