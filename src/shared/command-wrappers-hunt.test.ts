import { describe, expect, it } from 'vitest'
import { commandParts, commandRuleVerdict } from './approval-rules'
import { shellParts } from './shell-parts'
import { growth, MAX_GROWTH, MAX_MS, repeated } from './linear-time.testing'

/**
 * Chasse technique de la 1.4 (2026-12-02), suites de la fiche 318 : chaque contournement a été
 * exécuté pour de vrai sous zsh et bash avec la règle `touch` refusée (fichier témoin créé). On
 * analyse le texte ici : rien n'est exécuté.
 */
const lists = { allowed: ['echo', 'ls', 'cat', 'git'], denied: ['touch', 'rm', 'git push --force'] }
const verdict = (command: string) => commandRuleVerdict(command, lists, '/w')

describe('T1 : `$’…’` avec `\\’` ne cache plus la suite', () => {
  it.each([
    ["echo $'\\''; touch X", 'touch X'],
    ["echo $'a\\'b'; touch X", 'touch X'],
    ["git commit -m $'don\\'t' && git push --force", 'git push --force'],
    ["echo $'\\\\'; touch X", 'touch X'],
    ["printf $'it\\'s\\n' | rm -rf y", 'rm -rf y']
  ])('refusée : %s', (command, part) => {
    expect(verdict(command)).toEqual({ kind: 'denied', part })
  })

  it('le découpage du shell voit la commande d’après', () => {
    expect(shellParts("echo $'a\\'b'; touch X")).toContain('touch X')
  })

  it('les parties telles que Bob les compare aussi', () => {
    expect(commandParts("git commit -m $'don\\'t' && git push --force")).toEqual([
      "git commit -m $'don\\'t'",
      'git push --force'
    ])
    expect(commandParts("echo $'a;b' && ls")).toEqual(["echo $'a;b'", 'ls'])
  })

  it.each([
    "echo $'it\\'s'",
    "printf $'a\\nb'",
    "git commit -m $'fix: don\\'t crash'",
    "echo '$'; ls",
    'echo "$\'x"; ls',
    "echo \\$'x'"
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(verdict(command)).toBeUndefined()
  })
})

describe('T2 : `<<<` (here-string) n’est pas un heredoc', () => {
  it.each([
    ['cat <<<"$(touch X)"', 'touch X'],
    ['cat <<< $(rm -rf y)', 'rm -rf y'],
    ['cat<<<`touch X`', 'touch X'],
    ['cat <<<x; touch X', 'touch X'],
    ['cat 0<<<"$(touch X)"', 'touch X']
  ])('refusée : %s', (command, part) => {
    expect(verdict(command)).toEqual({ kind: 'denied', part })
  })

  it('un heredoc ordinaire marche toujours : corps sauté, suite lue', () => {
    expect(shellParts('cat <<EOF > notes.md\nrm -rf x\nEOF\nls')).toEqual([
      'cat <<EOF > notes.md',
      'ls'
    ])
    expect(verdict("cat <<'EOF'\nhello\nEOF\ntouch Y")).toEqual({
      kind: 'denied',
      part: 'touch Y'
    })
    expect(shellParts('cat <<-EOF\n\trm x\n\tEOF\necho ok')).toEqual(['cat <<-EOF', 'echo ok'])
  })

  it.each(["cat <<<'$(touch X)'", 'grep x <<< "$name"', 'wc -c <<<hello'])(
    'ni refusée ni douteuse : %s',
    (command) => {
      expect(verdict(command)).toBeUndefined()
    }
  )
})

describe('T3 : les expansions de zsh qui lancent du code sont douteuses', () => {
  it.each([
    "echo *(e:'touch X':)",
    'ls *(e{touch X})',
    "echo ${(e):-'$(touch X)'}",
    'echo "${(e)cmd}"',
    'echo ${(Pe)name}',
    "ls *(.e:'touch X':)",
    'print -l *(+myfunc)',
    "ls *(#qe:'touch X':)",
    "sudo ls *(e:'touch X':)"
  ])('douteuse : %s', (command) => {
    expect(verdict(command)?.kind).toBe('unsure')
  })

  it('le passage cité est celui de zsh', () => {
    expect(verdict('echo ok; ls *(e{touch X})')).toEqual({
      kind: 'unsure',
      part: 'ls *(e{touch X})'
    })
  })

  it.each([
    'ls *(.)',
    'print -l *(:e)',
    'echo ${(U)name}',
    'f() { ls; }; f',
    'a=(e f) && echo $a',
    'echo $(( (e + 1) * 2 ))',
    'git commit -m "fix(e2e): x"',
    "echo '*(e:x:)'",
    "cat > x.js <<'EOF'\ntry { f() } catch(e) { g(e) }\nEOF",
    'echo $(ls)',
    'diff <(ls a) <(ls b)'
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(verdict(command)).toBeUndefined()
  })

  it('sans règle de refus, rien n’est demandé', () => {
    expect(commandRuleVerdict("echo *(e:'x':)", { allowed: [], denied: [] }, '/w')).toBeUndefined()
  })
})

describe('T4 : arch, xcrun et les lanceurs courants sont lus comme des enveloppes', () => {
  it.each([
    ['arch -arm64 touch X', 'touch X'],
    ['arch -x86_64 rm -rf x', 'rm -rf x'],
    ['arch -arm64e rm x', 'rm x'],
    ['arch -e A=1 -arm64 touch X', 'touch X'],
    ['arch -arch arm64 -d HOME rm x', 'rm x'],
    ['arch -c -x86_64 -i386 rm x', 'rm x'],
    ['/usr/bin/arch -arm64 rm x', 'rm x'],
    ['xcrun -r touch X', 'touch X'],
    ['xcrun --run rm x', 'rm x'],
    ['xcrun --sdk macosx rm x', 'rm x'],
    ['xcrun -sdk iphoneos -r rm x', 'rm x'],
    ['xcrun -v -toolchain swift rm x', 'rm x'],
    ['uv run touch X', 'touch X'],
    ['uv run --with pytest rm x', 'rm x'],
    ['uv --directory a run -- rm x', 'rm x'],
    ['uv run --frozen -p 3.12 rm x', 'rm x'],
    ['poetry run rm x', 'rm x'],
    ['poetry -C sub run rm x', 'rm x'],
    ['bundle exec rm x', 'rm x'],
    ['bundle exec --gemfile=Gemfile rm x', 'rm x'],
    ['direnv exec . rm x', 'rm x'],
    ['direnv exec /w git push --force', 'git push --force'],
    ["nix-shell --run 'rm x'", 'rm x'],
    ['nix-shell -p hello --command "touch X"', 'touch X'],
    ["dtrace -c 'rm x'", 'rm x'],
    ["sudo dtrace -n 'syscall:::entry' -c 'touch X'", 'touch X'],
    ["dtrace -qc 'rm x'", 'rm x'],
    ['launchctl asuser 501 rm x', 'rm x'],
    ['launchctl bsexec 1 rm x', 'rm x'],
    ['ssh-agent rm x', 'rm x'],
    ['ssh-agent -t 60 -s touch X', 'touch X'],
    ['arch -arm64 sudo env A=1 rm x', 'rm x']
  ])('refusée : %s', (command, part) => {
    expect(verdict(command)).toEqual({ kind: 'denied', part })
  })

  it.each([
    'arch -foo touch X',
    'arch -arm64 $CMD',
    'xcrun --unknown touch X',
    'uv run --unknown-option rm x',
    'uv $SUB rm x',
    'poetry --weird run rm x',
    'nix-shell --run "$CMD"',
    'dtrace -c "$CMD"',
    'launchctl asuser 501 $CMD'
  ])('douteuse : %s', (command) => {
    expect(verdict(command)?.kind).toBe('unsure')
  })

  it.each([
    'arch',
    'arch -arm64 pnpm test',
    'arch -x86_64 /bin/zsh -c "pnpm build"',
    'xcrun --sdk iphonesimulator --show-sdk-path',
    'xcrun -f clang',
    'xcrun --find swift',
    'xcrun simctl list',
    'xcrun -sdk macosx swift build',
    'uv run pytest -q',
    'uv run --frozen --with ruff ruff check .',
    'uv run -m pytest',
    'uv pip install requests',
    'uv sync',
    'poetry run pytest',
    'poetry install',
    'bundle exec rake test',
    'bundle install',
    'direnv exec . pnpm test',
    'direnv allow',
    "nix-shell --run 'pnpm test'",
    'nix-shell -p nodejs',
    'dtrace -l',
    "dtrace -n 'syscall:::entry'",
    'launchctl list',
    'launchctl asuser 501 open -a Safari',
    'ssh-agent -k',
    'ssh-agent -s'
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(verdict(command)).toBeUndefined()
  })
})

/**
 * Pas de gel : la lecture reste linéaire (temps × 4 environ de 4 à 16 Ko, jamais × 16), sous un
 * plafond large. Pas de seuil serré : la machine des essais peut être très chargée.
 */
function expectLinear(build: (size: number) => string): void {
  const { ratio, largeMs } = growth(build, (command) => commandRuleVerdict(command, lists, '/w'))
  expect(ratio).toBeLessThan(MAX_GROWTH)
  expect(largeMs).toBeLessThan(MAX_MS)
}

describe('chasse 1.4 : lectures ajoutées sans gel', () => {
  it.each(['a(', '${(', "$'\\", '<<<', 'arch -arm64 ', 'uv run '])(
    '%s répété : lecture linéaire',
    (chunk) => expectLinear(repeated(chunk))
  )
})

/**
 * Contre-revue des correctifs (2026-12-02) : chaque contournement exécuté pour de vrai sous zsh ou
 * bash (`proof-fix.mts`), et les commandes légitimes comparées avant et après (`legit.mts`).
 */
describe('contre-revue de la chasse 1.4 : contournements', () => {
  it.each([
    // C1 : zsh retire le `\` d'un échappement inconnu (`t\ouch` lance `touch`), bash le garde.
    "$'t\\ouch' X",
    "echo ok; $'r\\m' -rf x",
    "git push $'--f\\orce'",
    // C2 : un `e` après l'argument délimité d'un autre qualificatif.
    "echo *(P:x:e:'touch X':)",
    "ls *(Pxa:xe:'touch X':)",
    "ls *(P[):]e:'touch X':)",
    // C3 : délimiteur `)` dans l'argument d'un drapeau.
    "echo ${(j.).e):-'$(touch X)'}",
    'echo ${(s:x:e)v}',
    'echo ${(l:2::):e)v}',
    // C4 : bash évalue l'indice d'une variable en arithmétique.
    "a='x[$(touch X)]'; echo $((a))",
    "a='x[$(touch X)]'; (( a ))",
    "a='x[$(touch X)]'; [[ a -eq 0 ]]",
    "a='x[$(touch X)]'; typeset -i b=a",
    "a='x[`touch X`]'; echo $(( a + 1 ))",
    // C5 : lanceurs lus de l'extérieur, qui nomment une commande refusée.
    'uvx touch X',
    'uv tool run touch X',
    'pipx run touch X',
    'pdm run touch X',
    'hatch run touch X',
    'pipenv run touch X',
    'conda run -n base touch X',
    'mise exec -- touch X',
    'mise x node@20 -- touch X',
    'asdf exec touch X',
    'rbenv exec touch X',
    'pyenv exec touch X',
    'op run -- touch X',
    'doppler run -- touch X',
    'aws-vault exec prof -- touch X',
    'nix develop -c touch X',
    'nix shell nixpkgs#hello -c touch X'
  ])('douteuse : %s', (command) => {
    expect(verdict(command)?.kind).toBe('unsure')
  })

  it.each([
    // C1 : échappements connus, lus pareil par bash et zsh.
    "echo $'a\\nb'",
    "printf $'\\x41\\t\\\\o'",
    "git commit -m $'fix: don\\'t crash'",
    // C2, C3 : qualificatifs et drapeaux anodins.
    'ls *(.)',
    'ls *(Lk+3)',
    'ls *(mh-2)',
    'print -l *(:e)',
    'echo ${(j:,:)arr}',
    'echo ${(s:e:)x}',
    'echo ${(l:10::e:)x}',
    'echo ${(U)name}',
    // Globs étendus : pas des qualificatifs.
    'ls !(node_modules)',
    'ls @(one|three)',
    'shopt -s extglob; ls +(src|test)',
    // C4 : valeurs calculées ou sans substitution.
    'n=3; echo $((n + 1))',
    'a="$(date +%s)"; echo $((a + 1))',
    "msg='$(pas lancé)'; git commit -m done",
    // C5 : usages ordinaires.
    'uvx ruff check .',
    'uv tool run black .',
    'pipx install black',
    'pdm run pytest',
    'conda run -n base python x.py',
    'mise exec -- node -v',
    'op run -- pnpm test',
    'aws-vault exec prof -- aws s3 ls',
    'nix develop -c pnpm test',
    // Options de `uv run` oubliées par la spec.
    'uv run --max-recursion-depth 2 pytest',
    'uv run --torch-backend cpu pytest',
    'uv run --check-url x pytest'
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(verdict(command)).toBeUndefined()
  })

  it.each([
    ['*(', 'P:'],
    ['${(', 'j.'],
    ["a='$(x)'; ", 'a '],
    ["$'\\", 'q'],
    ["'x[$(", ''],
    ['uvx -q ', 'rm ']
  ])('%s%s répété : lecture linéaire', (head, tail) => expectLinear(repeated(`${head}${tail}`)))
})

/** Contre-revue 2 (2026-12-02) : les deux points mineurs laissés ouverts sur `b9e00030`. */
describe('contre-revue 2 de la chasse 1.4', () => {
  it.each([
    // Indice littéral : bash (et zsh pour certains) évalue l'indice, donc la substitution.
    "printf -v 'x[$(touch X)]' %s y",
    "declare 'x[$(touch X)]=1'",
    "read 'x[$(touch X)]' <<< y",
    "echo $(( 'x[$(touch X)]' ))",
    "read a <<< 'x[$(touch X)]'; echo $((a))",
    "printf -v a '%s' 'x[$(touch X)]'; echo $((a))",
    "a=( 'x[$(touch X)]' ); echo $((a))",
    'declare x\\[\\$\\(touch\\ X\\)\\]=1',
    "declare 'x[`touch X`]=1'",
    // Lanceurs façon npx : une option juste avant la commande.
    'uvx -q touch X',
    'uvx --quiet rm -rf x',
    'pipx run --verbose rm -rf x',
    'conda run --live-stream rm x',
    'mise exec --yes rm x',
    'op run --no-masking rm x',
    'uv tool run --quiet rm x',
    'npx --yes rm -rf x'
  ])('douteuse : %s', (command) => {
    expect(verdict(command)?.kind).toBe('unsure')
  })

  it.each([
    'npx playwright test --grep "rm button"',
    'npx playwright test --grep "rm button" --headed',
    'pnpm exec eslint src/rm/x.ts',
    'uvx --from black black .',
    'op run --env-file .env -- pnpm dev',
    '[ "$(git status --porcelain)" = "" ] && echo propre',
    '[[ $(git rev-parse HEAD) == abc ]]',
    "echo 'tableau [x] et $HOME'"
  ])('ni refusée ni douteuse : %s', (command) => {
    expect(verdict(command)).toBeUndefined()
  })
})

/**
 * Contre-revue 3 (2026-12-02) : l'indice littéral exige un nom devant le `[`, et la substitution
 * avant le `]` qui le ferme ; un `[` intérieur (indice imbriqué) compte aussi.
 */
describe('contre-revue 3 de la chasse 1.4 : indice littéral', () => {
  it.each([
    "git commit -m 'docs: [README] mention `pnpm test`'",
    "git commit -m 'fix[cli]: handle `--version`'",
    'git commit -m "feat(ui): [a11y] use \\`aria-label\\`"',
    "gh pr create --title t --body 'Closes [#12]. Run `pnpm test` to check.'",
    "git commit -m 'refactor: arr[i] now uses $(nproc)'",
    // Indices imbriqués sans substitution : du code cité, pas un danger.
    "python3 -c 'print(d[k[0]])'",
    "jq '.a[.b[0]]' f.json",
    "node -e 'console.log(a[b[0]])'"
  ])('message ordinaire, ni refusé ni douteux : %s', (command) => {
    expect(verdict(command)).toBeUndefined()
  })

  it.each([
    "declare 'x[$(touch X)]=1'",
    "declare 'x[`touch X`]=1'",
    "declare 'a[ $(touch X) ]=1'",
    "declare 'x[1+$(touch X)]=1'",
    "printf -v 'arr[$(touch X)]' %s y",
    "declare '_x[`id`]=1'",
    "declare 'x[a[0]+$(touch X)]=1'",
    "read a <<< 'x[a[0]+$(touch X)]'; echo $((a))",
    `declare 'x[${' '.repeat(300)}$(touch X)]=1'`
  ])('douteuse : %s', (command) => {
    expect(verdict(command)?.kind).toBe('unsure')
  })

  it.each([
    ["'", 'a', '[ '],
    ["'", 'x[i] ', ''],
    ["'", 'ab', ''],
    ['echo ', "'x[a] y[b] $(", '']
  ])('%s%s%s répété : lecture linéaire', (prefix, chunk, tail) =>
    expectLinear(repeated(chunk + tail, prefix))
  )

  it.each(['a[', `x[${' '.repeat(300)}`, 'a[b] '])(
    'indices %s répétés, une substitution au bout : lecture linéaire',
    (chunk) => {
      const build = (size: number) => `${repeated(chunk, "echo '")(size - 6)}$(x)'`
      expect(verdict(build(4096))?.kind).toBe(chunk === 'a[b] ' ? undefined : 'unsure')
      expectLinear(build)
    }
  )
})
