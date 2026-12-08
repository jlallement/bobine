/**
 * Attente déterministe des essais de composants : dans `act`, les réponses de toutes les
 * fonctions moquées données déjà appelées, puis de celles que leurs suites (rendu, effets) ont
 * appelées à leur tour, jusqu'à ce qu'aucun appel nouveau ne parte. L'écran montre alors l'état
 * chargé, sans délai ni sondage.
 *
 * Remplace `waitFor` / `findBy…` quand ce qu'on attend est la réponse d'une API moquée : leur
 * délai (1 s par défaut) court en temps réel, et une machine de CI qui cale plus d'une seconde
 * entre la réponse et le rendu qu'elle déclenche le fait expirer avant (Réglages › Rôles sur la
 * CI macOS, run 48041782891).
 */
import { act } from '@testing-library/react'

/** Ce que l'attente lit d'une fonction moquée de vitest (`vi.fn()`) : ses résultats. */
interface MockResults {
  mock: { results: readonly { value: unknown }[] }
}

export async function settleMocks(mocks: Iterable<MockResults>): Promise<void> {
  const fns = [...mocks]
  let seen = -1
  for (;;) {
    const pending = fns.flatMap((fn) => fn.mock.results.map((r) => r.value))
    if (pending.length === seen) return
    seen = pending.length
    await act(async () => {
      await Promise.allSettled(pending)
    })
  }
}
