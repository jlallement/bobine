import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

const alias = { '@shared': resolve(__dirname, 'src/shared') }

/**
 * Parcours `concurrent` joués en même temps dans un fichier : les grilles de conformité (fiche 139)
 * et `limits.test.ts`, seuls à s'en servir. Chacun lance de 1 à 3 agents node ; avec le défaut de
 * vitest (5) et les trois grilles en même temps, une machine de 4 cœurs en avait jusqu'à 15
 * parcours (45 agents) à la fois. Relevé sur `windows-latest` (fiche 229, lot 7a) : sur un passage
 * lent (43784163592), les grilles prenaient 26 à 32 s contre 10 à 13 s (43783452672), 13 tours sur
 * 62 dépassaient 2 s (jusqu'à 10,8 s), et « reprise après redémarrage » dépassait ses 20 s. Une
 * file d'attente, pas un délai : un parcours ne compte son délai qu'à son départ. Mêmes valeurs
 * sur les trois systèmes.
 */
const CONCURRENT_JOURNEYS = 2

/**
 * Workers de vitest : `BOBINE_TEST_WORKERS` (entier), posé par `ci.yml` sous Windows seulement (un
 * worker pour deux cœurs, fiche 250 : sur `windows-2025`, le défaut de vitest, cœurs − 1, faisait
 * caler des essais de 1 à 2 s jusqu'au délai de 15 s). Absent ou invalide : défaut de vitest.
 */
const workers = Number(process.env.BOBINE_TEST_WORKERS)
const maxWorkers = Number.isInteger(workers) && workers > 0 ? workers : undefined

/**
 * Délai par essai : 15 s, ou `BOBINE_TEST_TIMEOUT_MS` (entier, au moins 15 s) posé par `ci.yml`
 * sous Windows (30 s, fiche 250 : le runner y cale par moments ; un essai bloqué échoue quand même).
 */
const timeout = Number(process.env.BOBINE_TEST_TIMEOUT_MS)
const testTimeout = Number.isInteger(timeout) && timeout >= 15_000 ? timeout : 15_000

/**
 * Essais du renderer en `vmThreads` (fiche 322) : un jsdom par worker, et non plus un par fichier
 * (308 créations, un tiers du temps des tests) ; chaque fichier garde son propre contexte et ses
 * propres modules, donc l'isolation entre fichiers ne change pas. Exception : un fichier qui
 * remplace `window`, `document`, `location`, `top` ou `self` par `vi.stubGlobal` (propriétés non
 * reconfigurables dans un contexte VM, « Cannot redefine property ») reste en `forks`, dans son
 * projet à lui. La liste se relit à chaque passage : un nouvel essai de ce genre y va seul.
 */
const RENDERER_DIR = 'src/renderer'
const RENDERER_TEST = /\.test\.tsx?$/
const STUBS_VM_GLOBAL = /stubGlobal\(\s*['"`](window|document|location|top|self)['"`]/
const forkedRendererTests = (
  readdirSync(resolve(__dirname, RENDERER_DIR), { recursive: true }) as string[]
)
  .map((f) => join(RENDERER_DIR, f).split('\\').join('/'))
  .filter((f) => RENDERER_TEST.test(f))
  .filter((f) => STUBS_VM_GLOBAL.test(readFileSync(resolve(__dirname, f), 'utf8')))

/**
 * Un projet du renderer (jsdom + Testing Library), dans le pool donné.
 */
function rendererProject(
  name: string,
  pool: 'vmThreads' | 'forks',
  include: string[],
  exclude: string[]
) {
  return {
    extends: true,
    plugins: [react()],
    test: {
      name,
      pool,
      include,
      exclude: [...configDefaults.exclude, ...exclude],
      environment: 'jsdom',
      // La feuille de style de l'app, lisible par `?raw` (cascade des règles d'une carte,
      // fiche 124), et celle du tour de table (formes courtes en saisie étroite, fiche 285) ;
      // celles des petits détails (« réduire les animations », fiche 306) ; celle de « Mon
      // activité » (libellé de période qui passe à la ligne, fiche 144) ; celle de la
      // coloration du code, celles des cartes de travaux, des rôles et des plafonds (fiche 311) ; les autres CSS
      // restent vides, comme par défaut.
      css: {
        include: [
          /src\/renderer\/src\/(styles|roundtable|motion|shortcut-badges|work-group-fold|usage-board|syntax|work-card|roles|turn-guards)\.css/
        ]
      },
      setupFiles: ['src/renderer/src/test-setup.ts'],
      // Crochets « après » dans l'ordre où ils sont écrits (QUA-1/2, fiche 250) : le
      // `cleanup()` de Testing Library (test-setup.ts, posé en premier) démonte les composants
      // AVANT que l'`afterEach` d'un fichier ne rende `window.api` d'origine. Avec l'ordre par
      // défaut (« stack », le plus récent d'abord), 120 essais de 20 fichiers démontaient
      // leurs composants avec l'API déjà restaurée : leurs effets de fin appelaient la mauvaise.
      sequence: { hooks: 'list' as const }
    }
  }
}

/**
 * Trois projets (fiches 043, 322) : « node » pour le main, le preload, le partagé et l'agent factice ;
 * « renderer » (jsdom + Testing Library, en `vmThreads`) pour les composants React, et
 * « renderer-forks » pour ceux qui remplacent `window` ou `document` (voir plus haut). `pnpm coverage` ajoute le
 * rapport de couverture (texte, et `coverage/` en HTML, ignoré par git).
 */
export default defineConfig({
  resolve: { alias },
  test: {
    globalSetup: ['scripts/vitest-tmp.ts'],
    testTimeout,
    ...(maxWorkers ? { maxWorkers } : {}),
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.d.ts',
        'src/mock-agent/**',
        'src/renderer/src/main.tsx',
        'src/renderer/src/test-setup.ts',
        'src/shared/i18n/test-setup.ts',
        'src/main/test-setup.ts'
      ],
      reporter: ['text-summary', 'html']
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          // Scripts du dépôt aussi (installation hors ligne, fiche 065 ; pilote en .mjs, fiche 206).
          include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'scripts/**/*.test.mjs'],
          exclude: ['src/renderer/**', '**/node_modules/**'],
          environment: 'node',
          maxConcurrency: CONCURRENT_JOURNEYS,
          setupFiles: ['src/shared/i18n/test-setup.ts', 'src/main/test-setup.ts']
        }
      },
      rendererProject(
        'renderer',
        'vmThreads',
        ['src/renderer/**/*.test.{ts,tsx}'],
        forkedRendererTests
      ),
      ...(forkedRendererTests.length > 0
        ? [rendererProject('renderer-forks', 'forks', forkedRendererTests, [])]
        : [])
    ]
  }
})
