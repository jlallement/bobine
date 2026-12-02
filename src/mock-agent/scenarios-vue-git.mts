/**
 * Scénarios de la vue Git de Modifications (fiche 312) : un par état de la vue. Ils écrivent pour
 * de vrai dans le dossier de la session, sans carte ni diff (`write-file`, `remove-file`), comme une
 * commande de l'agent : la vue Git les lit dans `git status`, pas dans le fil.
 */
import type { Scenario, Step } from './scenario.mts'

const write = (path: string, content: string): Step => ({ kind: 'write-file', path, content })

/** Un monorepo comme celui de la maquette (mode Dossier, coupe au milieu) : douze changements. */
const MONOREPO: Step[] = [
  write('packages/core/src/parser.ts', 'export const parse = (s: string) => s.split(" ")\n'),
  write('packages/core/src/tokens.ts', 'export const TOKENS = ["a", "b"]\n'),
  write('packages/core/src/index.ts', 'export * from "./parser"\n'),
  write('packages/core/test/parser.test.ts', 'import { parse } from "../src/parser"\n'),
  write('packages/core/test/tokens.test.ts', 'import { TOKENS } from "../src/tokens"\n'),
  write('apps/desktop/src/renderer/components/Toolbar.tsx', 'export const Toolbar = () => null\n'),
  write(
    'apps/desktop/src/renderer/components/SearchBox.tsx',
    'export const SearchBox = () => null\n'
  ),
  write('apps/desktop/src/main/ipc.ts', 'export const ipc = {}\n'),
  write('docs/search.md', '# Recherche\n\nLa boîte de recherche.\n'),
  write('NOTES.md', '- relire la recherche\n'),
  write('.env.local', 'API_TOKEN=essai-factice\n'),
  write('tmp/out.json', '{}\n')
]

export const gitViewScenarios: Record<string, Scenario> = {
  'git-etats': {
    description:
      'Vue Git (fiche 312) : un fichier modifié (`README.md`), des nouveaux (`src/calc.js`, `notes.md`, `docs/guide.md`), un « secret ? » (`.env.local`) et un supprimé (`old.js` s’il existe) : les trois sections, l’étiquette, le message proposé',
    steps: [
      write('README.md', '# Projet\n\nModifié par l’agent factice.\n'),
      write('src/calc.js', 'export const add = (a, b) => a + b\n'),
      write('notes.md', '# Notes\n\n- calculatrice\n'),
      write('docs/guide.md', '# Guide\n'),
      write('.env.local', 'API_TOKEN=essai-factice\n'),
      { kind: 'remove-file', path: 'old.js' },
      { kind: 'text', text: 'Fait : un fichier modifié, quatre nouveaux, un supprimé.' }
    ]
  },
  'git-monorepo': {
    description:
      'Vue Git (fiche 312) : douze changements dans un monorepo (`packages/core/…`, `apps/desktop/src/renderer/components/…`) : dossier coupé au milieu, bascule « État | Dossier », « dont n nouveaux »',
    steps: [...MONOREPO, { kind: 'text', text: 'Fait : douze changements dans le monorepo.' }]
  },
  'git-apparu': {
    description:
      'Vue Git (fiche 312) : écrit `tmp/essai-2.txt` pendant un tour ; écrit par le tour, il est « vu » à sa fin (R2), et un fichier déjà « apparu depuis » le reste (R9)',
    steps: [
      write('tmp/essai-2.txt', 'brouillon\n'),
      { kind: 'text', text: 'J’ai laissé un brouillon dans tmp/.' }
    ]
  },
  'git-500': {
    description:
      'Vue Git (fiche 312, E4) : 534 nouveaux fichiers dans `gen/` : « 500 premiers fichiers sur 534 », section repliée d’office ; plus de case de section ni de « cocher les N »',
    steps: [
      // En parallèle : 534 écritures à la suite dépasseraient le délai des essais.
      {
        kind: 'parallel',
        branches: Array.from({ length: 534 }, (_, i) => [
          write(`gen/fichier-${String(i).padStart(3, '0')}.txt`, `${i}\n`)
        ])
      },
      { kind: 'text', text: 'Fait : 534 fichiers générés.' }
    ]
  },
  'diff-du-tour': {
    description:
      'Diff du tour (fiche 320) : réécrit `README.md` par l’outil d’édition (avec son diff), puis lance une commande (`npm test`, sans rien écrire) : « Ce tour » montre README.md seul et la ligne des commandes',
    steps: [
      { kind: 'edit-file', path: 'README.md', content: '# Démo\n\nRéécrit au dernier tour.\n' },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 'call_diff_du_tour_cmd',
          title: 'npm test',
          kind: 'execute',
          status: 'completed',
          rawInput: { command: 'npm test' }
        }
      },
      { kind: 'text', text: 'README réécrit, essais lancés.' }
    ]
  },
  'git-tour-long': {
    description:
      'Vue Git (fiche 312, E1) : écrit `src/encore.js`, puis garde son tour (verrou `--verrou-fin-de-tour`, sinon 4 s) : « Committer » et « Pousser » grisés, la raison dessous',
    steps: [
      write('src/encore.js', 'export const encore = true\n'),
      { kind: 'hold' },
      { kind: 'pause', ticks: 100 },
      { kind: 'text', text: 'Tour fini.' }
    ]
  }
}
