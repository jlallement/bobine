/**
 * Fiche 316 : essai d'invariants au hasard, part 1 sur 4 (lancées en parallèle par vitest).
 * Le monde, les opérations et les vérifications : `worktree-invariants.harness.ts`. Graines :
 * `seedsFor` (une tournante par part à chaque `verify`, écrite dans le journal, plus la graine 3 ;
 * les 16 avec `BOBINE_INVARIANTS=all`, la nuit et avant un tag). Délai : 600 s par graine (revue finale A,
 * H-final : la graine 6 prend jusqu'à 265 s seule, plus sous charge).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  isolatedGit,
  notExercised,
  playSeed,
  seedsFor,
  type Outcome
} from './worktree-invariants.harness'

const STEPS = 45
const outcomes: Outcome[] = []
beforeAll(() => {
  isolatedGit()
})
afterAll(() => {
  // Pas vert à vide : des opérations de Bobine, dont des suppressions, ont vraiment réussi.
  expect(notExercised(outcomes)).toBeUndefined()
})

describe('invariants de git au hasard (fiche 316), part 1', () => {
  const seeds = seedsFor(0)
  // `BOBINE_INVARIANT_SEED` rejoue une graine dans la part 1 : les autres parts n'ont rien à jouer.
  if (seeds.length === 0) it.skip('aucune graine pour cette part', () => {})
  for (const seed of seeds) {
    it(`graine ${seed} : ${STEPS} tirages, rien de perdu ni d’effacé au distant sans annonce`, async () => {
      const outcome = await playSeed(seed, STEPS)
      outcomes.push(outcome)
      if (outcome.errors.length > 0) {
        throw new Error(
          `${outcome.errors.join('\n')}\n--- suite jouée ---\n${outcome.log.join('\n')}`
        )
      }
    }, 600_000)
  }
})
