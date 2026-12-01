import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

// Table des lignes de publication (ADR-0080) : `main` porte la dernière stable (`v1.3.*`, depuis la
// fusion de `1.3` pour la 1.3.0), `1.4` les préversions de la suivante ; lignes 1.0, 1.1 et 1.2
// closes. On joue le vrai script du job `guard` de `release.yml` avec bash, `git` remplacé par une
// fonction qui dit sur quelles branches est le commit tagué ; et on lit les déclencheurs des autres
// workflows.
const root = join(import.meta.dirname, '..')

interface Step {
  name?: string
  uses?: string
  run?: string
  with?: Record<string, unknown>
}
interface Workflow {
  on: Record<string, { branches?: string[] } | null>
  jobs: Record<string, { steps: Step[] }>
}

function workflow(file: string): Workflow {
  return parse(readFileSync(join(root, '.github', 'workflows', file), 'utf8')) as Workflow
}

function steps(file: string, job: string): Step[] {
  const found = workflow(file).jobs[job]
  if (!found) throw new Error(`${file} : job ${job} introuvable`)
  return found.steps
}

function step(file: string, job: string, name: string): Step {
  const found = steps(file, job).find((s) => s.name === name)
  if (!found) throw new Error(`${file} : étape « ${name} » introuvable dans ${job}`)
  return found
}

const lineScript = step(
  'release.yml',
  'guard',
  'Le commit tagué est sur la branche de sa ligne'
).run

/** Lance le contrôle de ligne pour ce tag ; `onBranches` : branches qui contiennent le commit. */
function guard(tag: string, onBranches: string[]): { status: number | null; out: string } {
  const fakeGit = `git() {
  [[ "$1 $2" == "merge-base --is-ancestor" ]] || { echo "git inattendu : $*" >&2; return 99; }
  for b in $ON_BRANCHES; do [[ "$4" == "origin/$b" ]] && return 0; done
  return 1
}
`
  const run = spawnSync('bash', ['-c', `${fakeGit}${lineScript}`], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_REF_NAME: tag,
      GITHUB_SHA: 'abc123',
      ON_BRANCHES: onBranches.join(' ')
    }
  })
  return { status: run.status, out: `${run.stdout}${run.stderr}` }
}

describe('table des lignes de release.yml (ADR-0080)', () => {
  it('v1.3.* (finale, correctif, préversion d’un correctif) part de main', () => {
    for (const tag of ['v1.3.0', 'v1.3.1', 'v1.3.1-rc.1']) {
      expect(guard(tag, ['main', '1.4']), tag).toMatchObject({ status: 0 })
      expect(guard(tag, ['main']).out, tag).toContain('sur main')
      const off = guard(tag, ['1.3', '1.4'])
      expect(off.status, tag).toBe(1)
      expect(off.out).toContain('absent de main')
    }
  })

  it('v1.3.0 posé sur main après la fusion (avance rapide) de 1.3 : accepté', () => {
    // Le commit de la 1.3.0 est à la fois sur `1.3` et sur `main` après la fusion.
    expect(guard('v1.3.0', ['main', '1.3'])).toMatchObject({ status: 0 })
  })

  it('préversions v1.4.* depuis 1.4 seulement', () => {
    for (const tag of ['v1.4.0-beta.1', 'v1.4.0-rc.2']) {
      expect(guard(tag, ['1.4']), tag).toMatchObject({ status: 0 })
      const off = guard(tag, ['main', '1.3'])
      expect(off.status, tag).toBe(1)
      expect(off.out).toContain('absent de 1.4')
    }
  })

  it('finale v1.4.* refusée depuis 1.4 : elle se fusionne dans main d’abord', () => {
    const r = guard('v1.4.0', ['main', '1.4'])
    expect(r.status).toBe(1)
    expect(r.out).toContain('ADR-0080')
    expect(r.out).toContain('fusionner 1.4 dans main')
  })

  it('lignes 1.0, 1.1 et 1.2 closes, quel que soit le commit', () => {
    for (const tag of [
      'v1.0.2',
      'v1.0.1',
      'v1.1.0',
      'v1.1.0-rc.2',
      'v1.2.0',
      'v1.2.1',
      'v1.2.1-rc.1'
    ]) {
      const r = guard(tag, ['main', '1.1', '1.2', '1.3', '1.4'])
      expect(r.status, tag).toBe(1)
      expect(r.out, tag).toContain('closes')
      expect(r.out, tag).toContain('ADR-0080')
    }
  })

  it('toute autre ligne refusée (v1.30 n’est pas v1.3)', () => {
    for (const tag of ['v1.5.0-beta.1', 'v1.30.0', 'v1.40.0-beta.1', 'v2.0.0', 'v1.3', 'vX']) {
      const r = guard(tag, ['main', '1.3', '1.4'])
      expect(r.status, tag).toBe(1)
      expect(r.out, tag).toContain('ligne sans branche de publication')
    }
  })

  it('préversion jamais « Latest », finale toujours « Latest »', () => {
    const release = step('release.yml', 'publish', 'Release').run ?? ''
    expect(release).toContain(
      'if [[ "$version" == *-* ]]; then kind=(--prerelease --latest=false); else kind=(--latest); fi'
    )
  })
})

describe('branches des autres workflows (ADR-0080)', () => {
  it('ci.yml : poussées de main et de 1.4, et les pull requests', () => {
    const on = workflow('ci.yml').on
    expect(on.push?.branches).toEqual(['main', '1.4'])
    expect(on).toHaveProperty('pull_request')
  })

  it('e2e.yml : poussées de main ; la nuit, la branche par défaut', () => {
    expect(workflow('e2e.yml').on.push?.branches).toEqual(['main'])
  })

  it('electron-floor.yml : la nuit sur main (aucune branche en dur)', () => {
    const checkout = steps('electron-floor.yml', 'floor').find((s) =>
      s.uses?.startsWith('actions/checkout@')
    )
    expect(checkout?.with).toEqual({ 'persist-credentials': false })
    expect(readFileSync(join(root, '.github/workflows/electron-floor.yml'), 'utf8')).not.toMatch(
      /'1\.[0-9]'/
    )
  })
})
