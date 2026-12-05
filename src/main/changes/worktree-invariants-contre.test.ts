/**
 * Fiche 316, contre-essais du harnais des invariants (diagnostic « fichier disparu sans annonce »
 * sous Windows, 2026-12-04 ; revue indépendante, M3). Chaque graine nettoie, après confirmation,
 * un worktree qui contient ce que le produit doit annoncer :
 * - 16986, en 8 tirages : deux dépôts imbriqués (`depot3`, `depot4`) et des fichiers ignorés ;
 * - 30, en 12 tirages : un fichier ignoré dans le sous-module (`sub/cle4.local`).
 * Avec l'annonce du produit : vert. Le harnais privé d'une part de l'annonce (`forget`) doit voir
 * la perte : rouge. Avant `trackedUnchanged` (`ls-files --error-unmatch`), ces trois contre-essais
 * restaient verts : `copiesOf` prenait ces fichiers pour suivis et inchangés.
 * Joué aux clés de chemins du système, et à celles de Windows partout (sur Mac et Linux,
 * `path.win32` rejoue les comparaisons de Windows).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { launchSystem, type ProcessSystem } from '../process-launch'
import { isolatedGit, playSeed, type Forgotten } from './worktree-invariants.harness'

/** Tirages joués par graine : jusqu'au nettoyage confirmé. */
const STEPS: Readonly<Record<number, number>> = { 16986: 8, 30: 12 }
const keys = [...new Set<ProcessSystem>([launchSystem(), 'windows'])]

const cases: ReadonlyArray<{ seed: number; forget: Forgotten; lost: RegExp[] }> = [
  {
    seed: 16986,
    forget: 'repos',
    lost: [/^nettoyer c2 : fichier .*depot3.a\.txt /, /^nettoyer c2 : fichier .*depot4.a\.txt /]
  },
  {
    seed: 16986,
    forget: 'ignored',
    lost: [/^nettoyer c2 : fichier .*secret3\.local /, /^nettoyer c2 : fichier .*base3\.sqlite /]
  },
  { seed: 30, forget: 'submodules', lost: [/^nettoyer c1 : fichier .*sub.cle4\.local /] }
]

beforeAll(() => {
  isolatedGit()
})

describe('contre-essais du harnais des invariants git (fiche 316)', () => {
  for (const paths of keys) {
    for (const seed of new Set(cases.map((c) => c.seed))) {
      it(`clés ${paths}, graine ${seed} : l'annonce du produit couvre le nettoyage`, async () => {
        const outcome = await playSeed(seed, STEPS[seed] ?? 45, { paths })
        expect(outcome.done['nettoyer']).toBeGreaterThan(0)
        expect(outcome.errors).toEqual([])
      }, 120_000)
    }
    for (const { seed, forget, lost } of cases) {
      it(`clés ${paths}, graine ${seed}, sans ${forget} : le harnais voit la perte`, async () => {
        const outcome = await playSeed(seed, STEPS[seed] ?? 45, { paths, forget: [forget] })
        for (const file of lost) {
          expect(outcome.errors).toContainEqual(
            expect.stringMatching(new RegExp(`${file.source}disparu sans annonce$`))
          )
        }
      }, 120_000)
    }
  }
})
