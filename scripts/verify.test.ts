import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// `scripts/verify` (fiche 322) joué pour de vrai dans un faux dépôt : `pnpm` et `node` remplacés par
// des scripts qui réussissent (ou échouent sur demande) sans rien lancer. On vérifie le témoin des
// caches chauds : les tests partent après les étapes statiques tant qu'un passage vert n'a pas
// suivi le dernier changement de configuration, même quand ESLint et Prettier n'ont pas réécrit
// leur cache (cas d'un pull). Hors Windows : le faux `pnpm` est un script bash.
const verify = join(import.meta.dirname, 'verify')
const COLD = 'caches froids'

let root: string
let bin: string
let tmp: string

function write(path: string, content = ''): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, content)
}

function run(env: Record<string, string> = {}): { status: number | null; out: string } {
  const result = spawnSync('bash', [join(root, 'scripts', 'verify')], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      CI: '',
      GITHUB_ACTIONS: '',
      TMPDIR: tmp,
      PATH: `${bin}:${process.env.PATH}`,
      ...env
    }
  })
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}

/** Date en secondes, relative à maintenant. */
function ago(seconds: number): Date {
  return new Date(Date.now() - seconds * 1000)
}

const marker = (): string => join(root, 'node_modules', '.cache', 'verify-static-ok')

describe.skipIf(process.platform === 'win32')('scripts/verify : témoin des caches chauds', () => {
  beforeEach(() => {
    const base = mkdtempSync(join(tmpdir(), 'bobine-verify-test-'))
    root = join(base, 'repo')
    bin = join(base, 'bin')
    tmp = join(base, 'tmp')
    mkdirSync(tmp, { recursive: true })
    for (const f of [
      'AGENTS.md',
      'CLAUDE.md',
      'docs/README.md',
      'docs/architecture.md',
      'docs/adr/README.md',
      'docs/features/README.md',
      'package.json',
      'eslint.config.mjs',
      'pnpm-lock.yaml',
      '.prettierrc',
      'tsconfig.node.tsbuildinfo',
      'tsconfig.web.tsbuildinfo',
      'node_modules/.cache/eslint/.cache_abc',
      'node_modules/.cache/prettier/cache.json'
    ]) {
      write(join(root, f))
    }
    mkdirSync(join(root, 'scripts'), { recursive: true })
    copyFileSync(verify, join(root, 'scripts', 'verify'))
    // FAKE_FAIL : morceau de la commande qui doit échouer (« lint:eslint »…).
    write(
      join(bin, 'pnpm'),
      '#!/usr/bin/env bash\ncase " $* " in *"${FAKE_FAIL:-@@}"*) echo "échec : $*"; exit 3;; esac\necho "ok : $*"\n'
    )
    write(join(bin, 'node'), '#!/usr/bin/env bash\nexit 0\n')
    chmodSync(join(bin, 'pnpm'), 0o755)
    chmodSync(join(bin, 'node'), 0o755)
    // Fichiers d'origine : un peu dans le passé, pour comparer les dates sans dépendre de la
    // précision du système de fichiers.
    for (const f of ['package.json', 'eslint.config.mjs', 'pnpm-lock.yaml', '.prettierrc']) {
      utimesSync(join(root, f), ago(300), ago(300))
    }
  })

  afterEach(() => {
    rmSync(join(root, '..'), { recursive: true, force: true })
  })

  it('sans témoin : tests après le statique, puis témoin posé et passage suivant en parallèle', () => {
    const first = run()
    expect(first.status).toBe(0)
    expect(first.out).toContain(COLD)
    expect(existsSync(marker())).toBe(true)

    const second = run()
    expect(second.status).toBe(0)
    expect(second.out).not.toContain(COLD)
  })

  it('configuration plus récente que le témoin (pull) : froid une fois, chaud après un passage vert, cache inchangé', () => {
    expect(run().status).toBe(0)
    utimesSync(marker(), ago(200), ago(200))
    utimesSync(join(root, 'eslint.config.mjs'), ago(100), ago(100))
    // Le cache d'ESLint reste plus vieux que la configuration : seul le témoin fait foi.
    utimesSync(join(root, 'node_modules/.cache/eslint/.cache_abc'), ago(250), ago(250))

    const pulled = run()
    expect(pulled.status).toBe(0)
    expect(pulled.out).toContain(COLD)

    const next = run()
    expect(next.status).toBe(0)
    expect(next.out).not.toContain(COLD)
  })

  it('étape statique en échec : témoin pas posé, le passage suivant reste froid', () => {
    const failed = run({ FAKE_FAIL: 'lint:eslint' })
    expect(failed.status).toBe(1)
    expect(failed.out).toContain('✗ Lint (ESLint)')
    expect(existsSync(marker())).toBe(false)
    expect(run({ FAKE_FAIL: 'lint:eslint' }).out).toContain(COLD)
  })

  it('tsbuildinfo absent : froid même avec un témoin récent', () => {
    expect(run().status).toBe(0)
    rmSync(join(root, 'tsconfig.web.tsbuildinfo'))
    expect(run().out).toContain(COLD)
  })

  it('types des traductions en échec : ligne ✗ et ligne au récapitulatif', () => {
    write(
      join(bin, 'node'),
      '#!/usr/bin/env bash\ncase "$*" in *i18n-types*) exit 3;; esac\nexit 0\n'
    )
    const result = run()
    expect(result.status).toBe(1)
    expect(result.out).toContain('✗ Types des traductions : échec, code 3')
    expect(result.out).toMatch(/Durées[\s\S]*✗ Types des traductions/)
  })
})
