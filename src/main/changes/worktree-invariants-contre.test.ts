/**
 * Fiche 316, contre-essai du harnais des invariants (diagnostic « fichier disparu sans annonce »
 * sous Windows, 2026-12-04). La graine 16986 tire deux dépôts imbriqués (`depot3`, `depot4`) dans
 * un worktree, puis le nettoie après confirmation (6e tirage). Le produit les annonce (`repos` et
 * `?? depot3/`) : vert. Le harnais privé de cette annonce (`dropRepos`) doit voir leurs fichiers
 * perdus : rouge. Joué avec les clés de chemins du système, et avec celles de Windows partout
 * (sur Mac et Linux, `path.win32` rejoue les comparaisons de Windows).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { launchSystem, type ProcessSystem } from '../process-launch'
import { isolatedGit, playSeed } from './worktree-invariants.harness'

const SEED = 16986
const STEPS = 8
const keys = [...new Set<ProcessSystem>([launchSystem(), 'windows'])]

beforeAll(() => {
  isolatedGit()
})

describe('contre-essai du harnais des invariants git (fiche 316)', () => {
  for (const paths of keys) {
    it(`clés ${paths} : l'annonce des dépôts imbriqués couvre leur nettoyage`, async () => {
      const outcome = await playSeed(SEED, STEPS, { paths })
      expect(outcome.done['nettoyer']).toBeGreaterThan(0)
      expect(outcome.errors).toEqual([])
    }, 120_000)

    it(`clés ${paths} : sans cette annonce, le harnais voit les fichiers perdus`, async () => {
      const outcome = await playSeed(SEED, STEPS, { paths, dropRepos: true })
      for (const repo of ['depot3', 'depot4']) {
        expect(outcome.errors).toContainEqual(
          expect.stringMatching(
            new RegExp(`^nettoyer c2 : fichier .*${repo}.a\\.txt disparu sans annonce$`)
          )
        )
      }
    }, 120_000)
  }
})
